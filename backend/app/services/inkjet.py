from __future__ import annotations

import inspect
import os
import re
import shutil
import struct
import subprocess
from datetime import datetime, timezone
from pathlib import Path

import httpx

from .. import config
from ..config import SPOOL_DIR, ensure_data_dirs


def _normalize_ipp_urls(inkjet_ip: str) -> tuple[str, str]:
    raw = (inkjet_ip or "").strip()
    if not raw:
        return "", ""
    if raw.startswith("ipp://"):
        rest = raw[len("ipp://") :]
        host_port, _, path = rest.partition("/")
        path = f"/{path}" if path else "/ipp/print"
        if ":" not in host_port:
            host_port = f"{host_port}:631"
        return f"ipp://{host_port}{path}", f"http://{host_port}{path}"
    if raw.startswith("ipps://"):
        rest = raw[len("ipps://") :]
        host_port, _, path = rest.partition("/")
        path = f"/{path}" if path else "/ipp/print"
        if ":" not in host_port:
            host_port = f"{host_port}:631"
        return f"ipps://{host_port}{path}", f"https://{host_port}{path}"
    if raw.startswith("http://") or raw.startswith("https://"):
        scheme, _, rest = raw.partition("://")
        host_port, _, path = rest.partition("/")
        path = f"/{path}" if path else "/ipp/print"
        if ":" not in host_port:
            host_port = f"{host_port}:631"
        ipp_scheme = "ipps" if scheme == "https" else "ipp"
        return f"{ipp_scheme}://{host_port}{path}", f"{scheme}://{host_port}{path}"

    host_port = raw.rstrip("/")
    if ":" not in host_port:
        host_port = f"{host_port}:631"
    return f"ipp://{host_port}/ipp/print", f"http://{host_port}/ipp/print"


def _ipp_attr(tag: int, name: str, value: bytes) -> bytes:
    nb = name.encode("utf-8")
    return struct.pack(">BH", tag, len(nb)) + nb + struct.pack(">H", len(value)) + value


def _build_ipp_request(
    operation_id: int,
    ipp_uri: str,
    extra_attrs: list[tuple[int, str, bytes]],
    payload: bytes = b"",
    request_id: int = 1,
    job_attrs: list[tuple[int, str, bytes]] | None = None,
) -> bytes:
    buf = bytearray()
    # IPP 2.0, operation_id, request_id
    buf.extend(struct.pack(">BBHI", 2, 0, operation_id, request_id))
    # Operation attributes group (tag 0x01)
    buf.append(0x01)
    buf.extend(_ipp_attr(0x47, "attributes-charset", b"utf-8"))
    buf.extend(_ipp_attr(0x48, "attributes-natural-language", b"en"))
    buf.extend(_ipp_attr(0x45, "printer-uri", ipp_uri.encode("utf-8")))
    for tag, name, val in extra_attrs:
        buf.extend(_ipp_attr(tag, name, val))
    if job_attrs:
        # Job attributes group (tag 0x02)
        buf.append(0x02)
        for tag, name, val in job_attrs:
            buf.extend(_ipp_attr(tag, name, val))
    # End of attributes (tag 0x03)
    buf.append(0x03)
    if payload:
        buf.extend(payload)
    return bytes(buf)


def _parse_ipp_status(resp_bytes: bytes) -> tuple[int, str]:
    if len(resp_bytes) < 4:
        return -1, "Empty IPP response"
    status_code = struct.unpack(">H", resp_bytes[2:4])[0]
    if status_code < 0x0100:
        return status_code, "successful"
    if status_code == 0x040A:
        return status_code, "document-format-not-supported"
    return status_code, f"IPP error 0x{status_code:04x}"


def _post_ipp_with_tls_fallback(http_url: str, ipp_uri: str, req_body: bytes, timeout: float = 4.0) -> tuple[httpx.Response, str]:
    """Posts an IPP payload to http_url, retrying over HTTPS/IPPS if the printer returns HTTP 426 Upgrade Required."""
    resp = httpx.post(
        http_url,
        content=req_body,
        headers={"Content-Type": "application/ipp"},
        timeout=timeout,
    )
    used_uri = ipp_uri
    if resp.status_code == 426 and http_url.startswith("http://"):
        https_url = "https://" + http_url[len("http://") :]
        used_uri = "ipps://" + ipp_uri[len("ipp://") :] if ipp_uri.startswith("ipp://") else ipp_uri
        # Update printer-uri attribute inside request when upgrading ipp:// -> ipps://
        upgraded_body = req_body.replace(ipp_uri.encode("utf-8"), used_uri.encode("utf-8"))
        if len(upgraded_body) == len(req_body):
            req_send = upgraded_body
        else:
            # Length changed by 1 byte ('ipps://' vs 'ipp://'); patch uint16 length prefix before URI
            idx = req_body.find(ipp_uri.encode("utf-8"))
            if idx >= 2:
                prefix = req_body[: idx - 2]
                suffix = req_body[idx + len(ipp_uri) :]
                ub = used_uri.encode("utf-8")
                req_send = prefix + struct.pack(">H", len(ub)) + ub + suffix
            else:
                req_send = req_body
        with httpx.Client(verify=False, timeout=timeout) as client:
            resp = client.post(
                https_url,
                content=req_send,
                headers={"Content-Type": "application/ipp"},
            )
    return resp, used_uri


def probe_ipp_printer(inkjet_ip: str) -> dict:
    ipp_uri, http_url = _normalize_ipp_urls(inkjet_ip)
    if not http_url:
        return {
            "ok": False,
            "reachable": False,
            "ippUri": "",
            "supportsPdf": False,
            "message": "Enter an Inkjet IP address first.",
        }

    req_body = _build_ipp_request(
        0x000B,  # Get-Printer-Attributes
        ipp_uri,
        [
            (0x44, "requested-attributes", b"printer-state"),
            (0x44, "requested-attributes", b"document-format-supported"),
        ],
    )
    try:
        resp, effective_uri = _post_ipp_with_tls_fallback(http_url, ipp_uri, req_body, timeout=4.0)
    except Exception:
        return {
            "ok": False,
            "reachable": False,
            "ippUri": ipp_uri,
            "supportsPdf": False,
            "message": (
                f"Could not reach printer at {inkjet_ip.strip()} (port 631) — "
                "check its IP address and make sure it is powered on."
            ),
        }

    if resp.status_code >= 400:
        return {
            "ok": False,
            "reachable": False,
            "ippUri": effective_uri,
            "supportsPdf": False,
            "message": f"Printer at {inkjet_ip.strip()} returned HTTP {resp.status_code} on IPP port 631.",
        }

    status_code, status_label = _parse_ipp_status(resp.content)
    supports_pdf = b"application/pdf" in resp.content
    if status_code < 0 or status_code >= 0x0100:
        return {
            "ok": False,
            "reachable": True,
            "ippUri": effective_uri,
            "supportsPdf": supports_pdf,
            "message": f"Printer at {inkjet_ip.strip()} responded with {status_label}.",
        }

    return {
        "ok": True,
        "reachable": True,
        "ippUri": effective_uri,
        "supportsPdf": supports_pdf,
        "message": (
            f"Connected to inkjet at {inkjet_ip.strip()} ({effective_uri}, PDF ready)."
            if supports_pdf
            else f"Reached inkjet at {inkjet_ip.strip()} ({effective_uri}) — CUPS will rasterize wraps for this printer."
        ),
    }


def _dispatch_via_ipp(
    pdf_bytes: bytes,
    inkjet_ip: str,
    job_id: str,
    spool_path: str,
    print_quality: str = "best",
    label_finish: str = "plain",
) -> dict:
    probe = probe_ipp_printer(inkjet_ip)
    if not probe["reachable"]:
        return {
            "ok": False,
            "jobId": job_id,
            "status": "failed",
            "dispatchMode": "ipp",
            "needsBrowserPrint": False,
            "spoolPath": spool_path,
            "error": probe["message"],
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

    if not probe["supportsPdf"]:
        return {
            "ok": False,
            "jobId": job_id,
            "status": "manual-required",
            "dispatchMode": "browser-print",
            "needsBrowserPrint": True,
            "spoolPath": spool_path,
            "error": (
                f"Reached printer at {inkjet_ip.strip()}, which needs CUPS (Unraid Docker) or "
                "your browser's print dialog to rasterize PDFs. Opening 100%-scale PDF now."
            ),
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

    effective_uri = probe.get("ippUri") or _normalize_ipp_urls(inkjet_ip)[0]
    http_url = (
        "https://" + effective_uri[len("ipps://") :]
        if effective_uri.startswith("ipps://")
        else "http://" + effective_uri[len("ipp://") :]
    )
    quality_code = 5 if print_quality == "best" else 4
    job_attrs: list[tuple[int, str, bytes]] = [
        (0x23, "print-quality", struct.pack(">I", quality_code)),
    ]
    if label_finish == "matte":
        job_attrs.append((0x44, "media-type", b"stationery-coated"))
    elif label_finish == "glossy":
        job_attrs.append((0x44, "media-type", b"photographic-glossy"))

    def _send_print_job(attrs: list[tuple[int, str, bytes]] | None) -> tuple[httpx.Response, str]:
        req_body = _build_ipp_request(
            0x0002,  # Print-Job
            effective_uri,
            [
                (0x42, "job-name", f"Ex Libris {job_id}".encode("utf-8")),
                (0x49, "document-format", b"application/pdf"),
            ],
            payload=pdf_bytes,
            job_attrs=attrs,
        )
        if http_url.startswith("https://"):
            with httpx.Client(verify=False, timeout=10.0) as client:
                r = client.post(
                    http_url,
                    content=req_body,
                    headers={"Content-Type": "application/ipp"},
                )
            return r, effective_uri
        return _post_ipp_with_tls_fallback(http_url, effective_uri, req_body, timeout=10.0)

    try:
        resp, effective_uri = _send_print_job(job_attrs)
        status_code, status_label = _parse_ipp_status(resp.content)
        # Retry once without job attributes if printer firmware rejects print-quality/media-type
        if status_code == 0x040B:
            resp, effective_uri = _send_print_job(None)
            status_code, status_label = _parse_ipp_status(resp.content)
        if resp.status_code < 400 and 0 <= status_code < 0x0100:
            return {
                "ok": True,
                "jobId": job_id,
                "status": "sent",
                "dispatchMode": "ipp",
                "ippUri": effective_uri,
                "spoolPath": spool_path,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
        err_msg = f"Printer rejected Print-Job ({status_label})."
    except Exception as exc:
        err_msg = f"Failed sending PDF to printer at {inkjet_ip.strip()}: {exc}"

    return {
        "ok": False,
        "jobId": job_id,
        "status": "failed",
        "dispatchMode": "ipp",
        "needsBrowserPrint": False,
        "spoolPath": spool_path,
        "error": err_msg,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


def sync_cups_queue_uri(queue_name: str, inkjet_ip: str) -> bool:
    """When running inside Linux/Unraid Docker with CUPS, update/create the queue using working ipp/ipps URI."""
    lpadmin_bin = shutil.which("lpadmin")
    clean_q = (queue_name or "").strip().replace(" ", "_")
    if not lpadmin_bin or not clean_q or not (inkjet_ip or "").strip():
        return False
    probe = probe_ipp_printer(inkjet_ip)
    ipp_uri = probe.get("ippUri") or _normalize_ipp_urls(inkjet_ip)[0]
    if not ipp_uri:
        return False
    try:
        cmd = [lpadmin_bin, "-p", clean_q, "-E", "-v", ipp_uri, "-m", "everywhere"]
        if config.CUPS_SERVER:
            cmd[1:1] = ["-h", config.CUPS_SERVER]
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=6)
        if proc.returncode == 0:
            subprocess.run([lpadmin_bin, "-d", clean_q], capture_output=True, text=True, timeout=4)
        return proc.returncode == 0
    except Exception:
        return False


def discover_available_printers() -> dict:
    """Discovers active CUPS queues (Linux/Docker) or local Windows printers."""
    printers: list[str] = []
    default_printer: str | None = None
    discovered_uris: list[str] = []
    source = "none"

    lpstat_bin = shutil.which("lpstat")
    if lpstat_bin:
        source = "cups"
        try:
            cmd_p = [lpstat_bin, "-p"]
            if config.CUPS_SERVER:
                cmd_p[1:1] = ["-h", config.CUPS_SERVER]
            proc = subprocess.run(cmd_p, capture_output=True, text=True, timeout=4)
            for line in proc.stdout.splitlines():
                m = re.match(r"^printer\s+(\S+)\s+", line.strip())
                if m:
                    printers.append(m.group(1))
        except Exception:
            pass

        try:
            cmd_d = [lpstat_bin, "-d"]
            if config.CUPS_SERVER:
                cmd_d[1:1] = ["-h", config.CUPS_SERVER]
            proc_d = subprocess.run(cmd_d, capture_output=True, text=True, timeout=4)
            m_d = re.search(r"system default destination:\s*(\S+)", proc_d.stdout)
            if m_d:
                default_printer = m_d.group(1)
        except Exception:
            pass

        lpinfo_bin = shutil.which("lpinfo")
        if lpinfo_bin:
            try:
                proc_i = subprocess.run([lpinfo_bin, "-v"], capture_output=True, text=True, timeout=4)
                for line in proc_i.stdout.splitlines():
                    parts = line.strip().split(None, 1)
                    if len(parts) == 2 and (
                        parts[1].startswith("ipp://")
                        or parts[1].startswith("ipps://")
                        or parts[1].startswith("dnssd://")
                    ):
                        discovered_uris.append(parts[1])
            except Exception:
                pass
    elif os.name == "nt":
        source = "windows"
        try:
            proc = subprocess.run(
                [
                    "powershell",
                    "-NoProfile",
                    "-Command",
                    "Get-Printer | Select-Object -ExpandProperty Name",
                ],
                capture_output=True,
                text=True,
                timeout=5,
            )
            if proc.returncode == 0:
                printers = [line.strip() for line in proc.stdout.splitlines() if line.strip()]
                if printers:
                    default_printer = next(
                        (p for p in printers if "pdf" not in p.lower() and "rustdesk" not in p.lower()),
                        printers[0],
                    )
        except Exception:
            pass

    if source != "cups" and config.CUPS_PRINTER_NAME and config.CUPS_PRINTER_NAME not in printers:
        printers.insert(0, config.CUPS_PRINTER_NAME)

    return {
        "printers": printers,
        "defaultPrinter": default_printer or (config.CUPS_PRINTER_NAME or None),
        "discoveredNetworkUris": discovered_uris,
        "source": source,
        "envPrinterName": config.CUPS_PRINTER_NAME,
    }


def _render_pdf_pages_to_pngs(
    pdf_bytes: bytes, out_dir: Path, job_id: str, dpi: int = 300
) -> list[Path]:
    """Rasterizes PDF bytes at 300 DPI PNGs using pypdfium2 for native Windows GDI printing."""
    import pypdfium2 as pdfium  # type: ignore

    out_paths: list[Path] = []
    scale = dpi / 72.0
    pdf_doc = pdfium.PdfDocument(pdf_bytes)
    try:
        for page_idx in range(len(pdf_doc)):
            page = pdf_doc[page_idx]
            try:
                bitmap = page.render(scale=scale)
                pil_img = bitmap.to_pil().convert("RGB")
                out_path = out_dir / f"{job_id}_p{page_idx + 1}.png"
                pil_img.save(out_path, format="PNG")
                out_paths.append(out_path)
            finally:
                page.close()
    finally:
        pdf_doc.close()
    return out_paths


def _dispatch_via_windows_spooler(
    pdf_bytes: bytes,
    printer_name: str,
    mode: str,
    job_id: str,
    spool_path: str,
    print_quality: str = "best",
    label_finish: str = "plain",
) -> dict:
    """Silently prints 100%-scale 300 DPI pages to a Windows printer via StandardPrintController."""
    clean_printer = (printer_name or "").strip()
    if not clean_printer:
        return {
            "ok": False,
            "jobId": job_id,
            "status": "failed",
            "dispatchMode": "windows-spooler",
            "needsBrowserPrint": False,
            "spoolPath": spool_path,
            "error": "No Windows printer selected. Pick your printer in Workshop -> Studio Setup.",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

    script_path = Path(__file__).resolve().with_name("win_print.ps1")
    rendered_paths: list[Path] = []
    try:
        rendered_paths = _render_pdf_pages_to_pngs(pdf_bytes, SPOOL_DIR, job_id, dpi=300)
        if not rendered_paths:
            raise RuntimeError("Rendered PDF contained zero pages.")

        width_100, height_100 = (400, 600) if mode == "4x6" else (850, 1100)
        joined_paths = "|".join(str(p) for p in rendered_paths)
        proc = subprocess.run(
            [
                "powershell",
                "-NoProfile",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
                str(script_path),
                "-PrinterName",
                clean_printer,
                "-ImagePaths",
                joined_paths,
                "-WidthHundredths",
                str(width_100),
                "-HeightHundredths",
                str(height_100),
                "-JobName",
                f"Ex Libris {job_id}",
                "-PrintQuality",
                print_quality,
                "-LabelFinish",
                label_finish,
            ],
            capture_output=True,
            text=True,
            timeout=25,
        )
        if proc.returncode == 0:
            return {
                "ok": True,
                "jobId": job_id,
                "status": "sent",
                "dispatchMode": "windows-spooler",
                "needsBrowserPrint": False,
                "spoolPath": spool_path,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
        err_msg = (proc.stderr or proc.stdout or f"Windows print helper exited {proc.returncode}").strip()
        return {
            "ok": False,
            "jobId": job_id,
            "status": "failed",
            "dispatchMode": "windows-spooler",
            "needsBrowserPrint": False,
            "spoolPath": spool_path,
            "error": err_msg,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
    except Exception as exc:
        return {
            "ok": False,
            "jobId": job_id,
            "status": "failed",
            "dispatchMode": "windows-spooler",
            "needsBrowserPrint": False,
            "spoolPath": spool_path,
            "error": f"Windows direct print failed for '{clean_printer}': {exc}",
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
    finally:
        for img_p in rendered_paths:
            try:
                img_p.unlink(missing_ok=True)
            except Exception:
                pass


def test_inkjet_connection(cups_printer_name: str, inkjet_ip: str = "") -> dict:
    clean_ip = (inkjet_ip or "").strip()
    clean_queue = (cups_printer_name or config.CUPS_PRINTER_NAME or "").strip()

    if clean_ip:
        return probe_ipp_printer(clean_ip)

    lpstat_bin = shutil.which("lpstat")
    if lpstat_bin and clean_queue:
        try:
            cmd = [lpstat_bin, "-p", clean_queue]
            if config.CUPS_SERVER:
                cmd[1:1] = ["-h", config.CUPS_SERVER]
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=4)
            out = (proc.stdout or proc.stderr or "").strip()
            if proc.returncode == 0:
                is_paused = "disabled" in out.lower()
                return {
                    "ok": not is_paused,
                    "reachable": True,
                    "source": "cups",
                    "supportsPdf": True,
                    "message": out or f"CUPS queue '{clean_queue}' is ready.",
                }
            return {
                "ok": False,
                "reachable": False,
                "source": "cups",
                "supportsPdf": False,
                "message": out or f"CUPS queue '{clean_queue}' not found.",
            }
        except Exception as exc:
            return {
                "ok": False,
                "reachable": False,
                "source": "cups",
                "supportsPdf": False,
                "message": f"CUPS check failed: {exc}",
            }

    if os.name == "nt":
        if not clean_queue:
            return {
                "ok": False,
                "reachable": False,
                "source": "windows",
                "supportsPdf": False,
                "message": "Select a printer or enter your Inkjet IP address to test.",
            }
        try:
            safe_q = clean_queue.replace("'", "''")
            proc = subprocess.run(
                [
                    "powershell",
                    "-NoProfile",
                    "-Command",
                    f"Get-Printer -Name '{safe_q}' | Select-Object -ExpandProperty PrinterStatus",
                ],
                capture_output=True,
                text=True,
                timeout=5,
            )
            status_txt = proc.stdout.strip()
            if proc.returncode == 0 and status_txt:
                offline = "offline" in status_txt.lower() or "error" in status_txt.lower()
                has_pdfium = False
                try:
                    import pypdfium2  # noqa: F401

                    has_pdfium = True
                except Exception:
                    has_pdfium = False
                return {
                    "ok": not offline,
                    "reachable": not offline,
                    "source": "windows",
                    "supportsPdf": has_pdfium,
                    "message": (
                        f"Windows printer '{clean_queue}' is {status_txt} — ready for direct 1-tap 100%-scale printing."
                        if not offline and has_pdfium
                        else f"Windows queue '{clean_queue}' is {status_txt}."
                    ),
                }
            return {
                "ok": False,
                "reachable": False,
                "source": "windows",
                "supportsPdf": False,
                "message": f"Windows printer '{clean_queue}' not found. Tap Detect Printers or enter its new IP.",
            }
        except Exception as exc:
            return {
                "ok": False,
                "reachable": False,
                "source": "windows",
                "supportsPdf": False,
                "message": f"Could not query Windows printer: {exc}",
            }

    return {
        "ok": False,
        "reachable": False,
        "source": "none",
        "supportsPdf": False,
        "message": "No CUPS daemon found and no Inkjet IP configured.",
    }


def _call_windows_spooler(
    pdf_bytes: bytes,
    printer_name: str,
    mode: str,
    job_id: str,
    spool_path: str,
    print_quality: str,
    label_finish: str,
) -> dict:
    sig = inspect.signature(_dispatch_via_windows_spooler)
    if "print_quality" in sig.parameters or any(
        p.kind == inspect.Parameter.VAR_KEYWORD for p in sig.parameters.values()
    ):
        return _dispatch_via_windows_spooler(
            pdf_bytes,
            printer_name,
            mode,
            job_id,
            spool_path,
            print_quality=print_quality,
            label_finish=label_finish,
        )
    return _dispatch_via_windows_spooler(pdf_bytes, printer_name, mode, job_id, spool_path)


def dispatch_pdf_to_inkjet(
    pdf_bytes: bytes,
    cups_printer_name: str,
    mode: str,
    job_id: str,
    inkjet_ip: str = "",
    print_quality: str = "best",
    label_finish: str = "plain",
) -> dict:
    ensure_data_dirs()
    spool_file = SPOOL_DIR / f"{job_id}.pdf"
    spool_file.write_bytes(pdf_bytes)

    if config.SIMULATE_HARDWARE:
        return {
            "ok": True,
            "jobId": job_id,
            "status": "sent",
            "dispatchMode": "simulated",
            "needsBrowserPrint": False,
            "spoolPath": str(spool_file),
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

    target_queue = (cups_printer_name or config.CUPS_PRINTER_NAME or "").strip()
    lp_bin = shutil.which("lp")
    if lp_bin and target_queue:
        media = "na_index-4x6_4x6in" if mode == "4x6" else "na_letter_8.5x11in"
        cups_quality = "5" if print_quality == "best" else "4"
        cmd = [
            lp_bin,
            "-d",
            target_queue,
            "-o",
            "fit-to-page=false",
            "-o",
            "print-scaling=none",
            "-o",
            f"media={media}",
            "-o",
            f"print-quality={cups_quality}",
        ]
        if label_finish == "matte":
            cmd.extend(["-o", "media-type=stationery-coated"])
        elif label_finish == "glossy":
            cmd.extend(["-o", "media-type=photographic-glossy"])
        cmd.append(str(spool_file))
        if config.CUPS_SERVER:
            cmd[1:1] = ["-h", config.CUPS_SERVER]

        try:
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
            if proc.returncode == 0:
                return {
                    "ok": True,
                    "jobId": job_id,
                    "status": "sent",
                    "dispatchMode": "cups",
                    "needsBrowserPrint": False,
                    "spoolPath": str(spool_file),
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
            err_detail = (proc.stderr or proc.stdout or f"lp exited with code {proc.returncode}").strip()
            return {
                "ok": False,
                "jobId": job_id,
                "status": "failed",
                "dispatchMode": "cups",
                "needsBrowserPrint": False,
                "spoolPath": str(spool_file),
                "error": f"CUPS queue '{target_queue}' failed: {err_detail}",
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
        except Exception as exc:
            return {
                "ok": False,
                "jobId": job_id,
                "status": "failed",
                "dispatchMode": "cups",
                "needsBrowserPrint": False,
                "spoolPath": str(spool_file),
                "error": f"CUPS print command failed: {exc}",
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }

    if (inkjet_ip or "").strip():
        ipp_result = _dispatch_via_ipp(
            pdf_bytes,
            inkjet_ip,
            job_id,
            str(spool_file),
            print_quality=print_quality,
            label_finish=label_finish,
        )
        # If printer was reachable over IPP but raster-only on Windows, print natively via Windows spooler
        if (
            not ipp_result.get("ok")
            and ipp_result.get("needsBrowserPrint")
            and os.name == "nt"
            and target_queue
        ):
            return _call_windows_spooler(
                pdf_bytes,
                target_queue,
                mode,
                job_id,
                str(spool_file),
                print_quality=print_quality,
                label_finish=label_finish,
            )
        return ipp_result

    if os.name == "nt" and target_queue:
        return _call_windows_spooler(
            pdf_bytes,
            target_queue,
            mode,
            job_id,
            str(spool_file),
            print_quality=print_quality,
            label_finish=label_finish,
        )

    return {
        "ok": False,
        "jobId": job_id,
        "status": "manual-required",
        "dispatchMode": "browser-print",
        "needsBrowserPrint": True,
        "spoolPath": str(spool_file),
        "error": (
            "No Inkjet printer queue selected. Choose your printer in Workshop -> Studio Setup, "
            "or opening the 100%-scale PDF so you can print manually."
        ),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
