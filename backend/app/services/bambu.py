from __future__ import annotations

import ftplib
import hashlib
import json
import re
import shutil
import socket
import ssl
import time
import traceback
import uuid
import xml.etree.ElementTree as ET
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

from .. import config
from ..config import PLATES_DIR, ensure_data_dirs

RESTOCK_PLATES = {
    "mixed-jar": {
        "title": "Mixed Jar Restock",
        "filename": "plate_mixed_jar_restock.gcode.3mf",
    },
    "standard-only": {
        "title": "Standard Blanks Only",
        "filename": "plate_standard_blanks.gcode.3mf",
    },
    "brick-only": {
        "title": 'Thick "Brick" Blanks',
        "filename": "plate_brick_blanks.gcode.3mf",
    },
}

DEFAULT_PRINTER_BED = {
    "a1-mini": "180 × 180 mm",
    "p1s": "256 × 256 mm",
}

DEFAULT_PRINTER_NAME = {
    "a1-mini": "Bambu A1 Mini",
    "p1s": "Bambu P1S",
}

TELEMETRY_TTL_SECONDS = 10.0

SIMULATED_AMS_TRAYS: list[dict[str, Any]] = [
    {
        "trayIndex": 0,
        "amsId": 0,
        "slotId": 0,
        "label": "A1",
        "material": "PLA",
        "subBrand": "Matte Ivory PLA",
        "colorHex": "#F4EFE6",
        "remainPercent": 88,
        "isExternal": False,
    },
    {
        "trayIndex": 1,
        "amsId": 0,
        "slotId": 1,
        "label": "A2",
        "material": "PLA",
        "subBrand": "Matte Forest PLA",
        "colorHex": "#2F4F3E",
        "remainPercent": 72,
        "isExternal": False,
    },
    {
        "trayIndex": 2,
        "amsId": 0,
        "slotId": 2,
        "label": "A3",
        "material": "PETG",
        "subBrand": "Translucent PETG",
        "colorHex": "#DCE8F0",
        "remainPercent": 95,
        "isExternal": False,
    },
    {
        "trayIndex": 3,
        "amsId": 0,
        "slotId": 3,
        "label": "A4",
        "material": "PLA",
        "subBrand": "Matte Charcoal PLA",
        "colorHex": "#2E2C2A",
        "remainPercent": 64,
        "isExternal": False,
    },
]


def _normalize_material(raw: str | None) -> str:
    text = (raw or "").strip().upper()
    if not text:
        return ""
    if "SUPPORT" in text:
        return "SUPPORT"
    if "PLA" in text:
        return "PLA"
    if "PETG" in text:
        return "PETG"
    if "ABS" in text:
        return "ABS"
    if "ASA" in text:
        return "ASA"
    if "TPU" in text:
        return "TPU"
    if text.startswith("PA") or "NYLON" in text:
        return "PA"
    return text.split()[0]


def _normalize_nozzle(raw: Any) -> str:
    text = str(raw or "").strip().lower().replace("mm", "").strip()
    if not text:
        return ""
    # Handle comma-separated nozzles like "0.4,0.4"
    first = text.split(",")[0].strip()
    try:
        val = float(first)
        return f"{val:g}"
    except ValueError:
        return first


def _normalize_hex(raw: str | None) -> str:
    clean = re.sub(r"[^0-9A-Fa-f]", "", raw or "")
    if len(clean) >= 6:
        return f"#{clean[:6].upper()}"
    return "#E6DEC8"


def _paper_color_score(color_hex: str, remain_percent: int | None = None) -> float:
    """Rank light/neutral paper-like colors (Ivory/Cream/White/Bone) highest."""
    if remain_percent == 0:
        return -1000.0
    clean = color_hex.lstrip("#")
    if len(clean) != 6:
        return 0.5
    r = int(clean[0:2], 16)
    g = int(clean[2:4], 16)
    b = int(clean[4:6], 16)
    lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
    chroma = (max(r, g, b) - min(r, g, b)) / 255.0
    neutral_bonus = 0.45 if (lum >= 0.72 and chroma <= 0.25) else 0.0
    return lum * 2.0 - chroma * 0.9 + neutral_bonus


def _format_duration(seconds: int | float | None) -> str:
    if not seconds or seconds <= 0:
        return "~4h"
    mins = max(1, round(float(seconds) / 60.0))
    hours = mins // 60
    rem_mins = mins % 60
    if hours > 0:
        return f"~{hours}h {rem_mins:02d}m"
    return f"~{rem_mins}m"


def _map_printer_model(raw: str | None) -> str:
    s = (raw or "").strip().lower()
    if not s:
        return ""
    if "n1" == s or "a1 mini" in s or "a1-mini" in s or "a1mini" in s:
        return "a1-mini"
    if "c12" == s or "c11" == s or "p1s" in s or "p1p" in s or "x1" in s or "a1" in s or "256" in s:
        return "p1s"
    return ""


def parse_3mf_metadata(path: Path) -> dict[str, Any]:
    """
    Validate a Bambu Studio pre-sliced .gcode.3mf archive and extract
    printer model, nozzle diameter, filament type, duration, and weight.
    """
    if not path.exists():
        raise ValueError("Plate file missing on disk.")

    try:
        zf = zipfile.ZipFile(path, "r")
    except zipfile.BadZipFile as exc:
        raise ValueError("Invalid .3mf archive (file is corrupted or not a zip).") from exc

    with zf:
        names = zf.namelist()
        gcode_entries = sorted(
            n for n in names if re.match(r"^Metadata/plate_\d+\.gcode$", n, re.IGNORECASE)
        )
        if not gcode_entries:
            raise ValueError(
                "This .3mf is not pre-sliced (missing Metadata/plate_*.gcode). "
                "Slice the plate in Bambu Studio and use Export -> Export plate sliced file (.gcode.3mf)."
            )

        plate_param = (
            "Metadata/plate_1.gcode"
            if "Metadata/plate_1.gcode" in gcode_entries
            else gcode_entries[0]
        )

        printer_model = ""
        nozzle_diameter = ""
        filament_type = ""
        prediction_seconds = 0
        weight_grams = 0.0

        slice_cfg_name = next(
            (n for n in names if n.lower() == "metadata/slice_info.config"),
            None,
        )
        if slice_cfg_name:
            try:
                xml_bytes = zf.read(slice_cfg_name)
                root = ET.fromstring(xml_bytes)
                plate_el = root.find("plate")
                targets = plate_el if plate_el is not None else root
                for meta in targets.findall("metadata"):
                    key = (meta.attrib.get("key") or "").strip().lower()
                    val = (meta.attrib.get("value") or "").strip()
                    if key == "printer_model_id" and not printer_model:
                        printer_model = _map_printer_model(val)
                    elif key in ("nozzle_diameters", "nozzle_diameter") and not nozzle_diameter:
                        nozzle_diameter = _normalize_nozzle(val)
                    elif key == "prediction" and val:
                        try:
                            prediction_seconds = int(float(val))
                        except ValueError:
                            pass
                    elif key == "weight" and val:
                        try:
                            weight_grams = round(float(val), 1)
                        except ValueError:
                            pass

                for fil in (targets.findall("filament") or root.findall(".//filament")):
                    ftype = _normalize_material(fil.attrib.get("type"))
                    if ftype and ftype != "SUPPORT" and not filament_type:
                        filament_type = ftype
            except ET.ParseError:
                pass

        # Scan header comments in the plate gcode for any missing fields
        try:
            with zf.open(plate_param, "r") as gfh:
                head_text = gfh.read(24000).decode("utf-8", errors="ignore")
            for line in head_text.splitlines()[:220]:
                low = line.strip()
                if not low.startswith(";"):
                    continue
                if "printer_model" in low and not printer_model:
                    val = low.split("=", 1)[-1].split(":", 1)[-1].strip()
                    printer_model = _map_printer_model(val)
                elif "nozzle_diameter" in low and not nozzle_diameter:
                    val = low.split("=", 1)[-1].split(":", 1)[-1].strip()
                    nozzle_diameter = _normalize_nozzle(val)
                elif "filament_type" in low and not filament_type:
                    val = low.split("=", 1)[-1].split(":", 1)[-1].split(";")[0].strip()
                    filament_type = _normalize_material(val)
                elif "total estimated time" in low.lower() and prediction_seconds == 0:
                    m_h = re.search(r"(\d+)\s*h", low, re.IGNORECASE)
                    m_m = re.search(r"(\d+)\s*m", low, re.IGNORECASE)
                    m_s = re.search(r"(\d+)\s*s", low, re.IGNORECASE)
                    secs = (
                        (int(m_h.group(1)) * 3600 if m_h else 0)
                        + (int(m_m.group(1)) * 60 if m_m else 0)
                        + (int(m_s.group(1)) if m_s else 0)
                    )
                    if secs > 0:
                        prediction_seconds = secs
        except Exception:
            pass

    return {
        "plateParam": plate_param,
        "printerModel": printer_model or "a1-mini",
        "nozzleDiameter": nozzle_diameter or "0.4",
        "filamentType": filament_type or "PLA",
        "predictionSeconds": prediction_seconds,
        "estHours": _format_duration(prediction_seconds),
        "weightGrams": weight_grams,
    }


class ImplicitFTP_TLS(ftplib.FTP_TLS):
    """
    FTP over implicit TLS on port 990 as required by Bambu Lab LAN printers.
    Reuses the control channel's TLS session on data sockets and tolerates
    abrupt data-socket EOF on close (vsftpd behavior on Bambu firmware).
    """

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        self._sock = None

    @property
    def sock(self):
        return self._sock

    @sock.setter
    def sock(self, value):
        if value is not None and not isinstance(value, ssl.SSLSocket):
            value = self.context.wrap_socket(value)
        self._sock = value

    def ntransfercmd(self, cmd, rest=None):
        conn, size = ftplib.FTP.ntransfercmd(self, cmd, rest)
        if self._prot_p:
            conn = self.context.wrap_socket(
                conn,
                server_hostname=self.host,
                session=self.sock.session,
            )
        return conn, size

    def storbinary(self, cmd, fp, blocksize=65536, callback=None, rest=None):
        self.voidcmd("TYPE I")
        conn = self.transfercmd(cmd, rest)
        try:
            while buf := fp.read(blocksize):
                conn.sendall(buf)
                if callback:
                    callback(buf)
        finally:
            try:
                conn.close()
            except OSError:
                pass
        try:
            return self.voidresp()
        except (ssl.SSLError, OSError):
            return "226 Transfer complete"


def evaluate_plate_readiness(
    printer_state: dict[str, Any],
    uploaded_plates: list[dict[str, Any]],
    *,
    require_uploaded: bool = True,
    nfc_enabled: bool = True,
) -> dict[str, dict[str, Any]]:
    """
    Compute per-restock-category compatibility, block reason, matched .gcode.3mf plate,
    and best paper-like AMS tray for one printer based on live telemetry.
    """
    model = printer_state.get("model") or (
        "p1s" if "p1s" in str(printer_state.get("id", "")).lower() else "a1-mini"
    )
    printer_name = printer_state.get("name") or DEFAULT_PRINTER_NAME.get(model, "Printer")
    status = printer_state.get("status", "ready")
    installed_nozzle = _normalize_nozzle(printer_state.get("nozzleDiameter")) or "0.4"
    ams_trays: list[dict[str, Any]] = printer_state.get("amsTrays") or []

    readiness_map: dict[str, dict[str, Any]] = {}

    for category_id in RESTOCK_PLATES:
        if status == "offline":
            readiness_map[category_id] = {
                "compatible": False,
                "blockReason": f"{printer_name} is offline — check power & LAN mode.",
                "matchedPlateId": None,
                "matchedPlateFilename": None,
                "matchedMaterial": None,
                "matchedNozzle": installed_nozzle,
                "matchedEstHours": None,
                "recommendedTrayIndex": None,
                "compatibleTrays": [],
            }
            continue

        if status == "printing":
            readiness_map[category_id] = {
                "compatible": False,
                "blockReason": f"Printing now ({printer_state.get('progressPercent') or 0}%) — wait until done.",
                "matchedPlateId": None,
                "matchedPlateFilename": None,
                "matchedMaterial": None,
                "matchedNozzle": installed_nozzle,
                "matchedEstHours": None,
                "recommendedTrayIndex": None,
                "compatibleTrays": [],
            }
            continue

        cat_plates = [
            p
            for p in uploaded_plates
            if p.get("plateCategory") == category_id and p.get("printerModel") == model
        ]

        if not cat_plates:
            if not require_uploaded:
                # Simulated preview fallback when no real .gcode.3mf files are uploaded yet
                pla_trays = [
                    t
                    for t in ams_trays
                    if _normalize_material(t.get("material")) == "PLA" and t.get("remainPercent") != 0
                ]
                sorted_trays = sorted(
                    pla_trays,
                    key=lambda t: _paper_color_score(str(t.get("colorHex") or ""), t.get("remainPercent")),
                    reverse=True,
                )
                rec = sorted_trays[0]["trayIndex"] if sorted_trays else None
                readiness_map[category_id] = {
                    "compatible": True if sorted_trays or not ams_trays else False,
                    "blockReason": (
                        None
                        if (sorted_trays or not ams_trays)
                        else f"Load a PLA spool in {printer_name}'s AMS to match this plate."
                    ),
                    "matchedPlateId": None,
                    "matchedPlateFilename": RESTOCK_PLATES[category_id]["filename"],
                    "matchedMaterial": "PLA",
                    "matchedNozzle": installed_nozzle,
                    "matchedEstHours": None,
                    "recommendedTrayIndex": rec,
                    "compatibleTrays": sorted_trays,
                }
            else:
                other_model = [p for p in uploaded_plates if p.get("plateCategory") == category_id]
                hint = (
                    f"Only sliced for {'P1S' if other_model[0].get('printerModel') == 'p1s' else 'A1 Mini'} — "
                    f"upload a {DEFAULT_PRINTER_NAME.get(model, model)} .gcode.3mf below."
                    if other_model
                    else f"Upload a sliced {DEFAULT_PRINTER_NAME.get(model, model)} .gcode.3mf plate below first."
                )
                readiness_map[category_id] = {
                    "compatible": False,
                    "blockReason": hint,
                    "matchedPlateId": None,
                    "matchedPlateFilename": None,
                    "matchedMaterial": None,
                    "matchedNozzle": installed_nozzle,
                    "matchedEstHours": None,
                    "recommendedTrayIndex": None,
                    "compatibleTrays": [],
                }
            continue

        # 1. Check installed nozzle match
        nozzle_plates = [
            p
            for p in cat_plates
            if _normalize_nozzle(p.get("nozzleDiameter")) == installed_nozzle
        ]
        if not nozzle_plates:
            avail_nozzles = ", ".join(
                sorted({_normalize_nozzle(p.get("nozzleDiameter")) or "0.4" for p in cat_plates})
            )
            readiness_map[category_id] = {
                "compatible": False,
                "blockReason": f"{installed_nozzle} mm nozzle installed — uploaded plate requires {avail_nozzles} mm.",
                "matchedPlateId": None,
                "matchedPlateFilename": None,
                "matchedMaterial": None,
                "matchedNozzle": avail_nozzles,
                "matchedEstHours": None,
                "recommendedTrayIndex": None,
                "compatibleTrays": [],
            }
            continue

        # 2. Match AMS / external spool plastic against uploaded plates
        # (prefer PLA first, then match NFC recess preference matching nfcEnabled)
        ordered_plates = sorted(
            nozzle_plates,
            key=lambda p: (
                0 if _normalize_material(p.get("filamentType")) == "PLA" else 1,
                0 if bool(p.get("hasNfcRecess")) == bool(nfc_enabled) else 1,
                str(p.get("uploadedAt") or ""),
            ),
        )

        if not ams_trays:
            preferred = ordered_plates[0]
            readiness_map[category_id] = {
                "compatible": False,
                "blockReason": f"No filament loaded in AMS (needs {preferred.get('filamentType', 'PLA')}).",
                "matchedPlateId": preferred.get("id"),
                "matchedPlateFilename": preferred.get("filename"),
                "matchedMaterial": preferred.get("filamentType"),
                "matchedNozzle": preferred.get("nozzleDiameter"),
                "matchedEstHours": preferred.get("estHours"),
                "recommendedTrayIndex": None,
                "compatibleTrays": [],
            }
            continue

        chosen_plate: dict[str, Any] | None = None
        chosen_trays: list[dict[str, Any]] = []
        for candidate in ordered_plates:
            need_mat = _normalize_material(candidate.get("filamentType"))
            matching = [
                t
                for t in ams_trays
                if _normalize_material(t.get("material")) == need_mat and t.get("remainPercent") != 0
            ]
            if matching:
                chosen_plate = candidate
                chosen_trays = sorted(
                    matching,
                    key=lambda t: _paper_color_score(str(t.get("colorHex") or ""), t.get("remainPercent")),
                    reverse=True,
                )
                break

        if not chosen_plate:
            loaded_mats = ", ".join(sorted({t.get("material") or "?" for t in ams_trays}))
            needed_mats = " or ".join(
                sorted({_normalize_material(p.get("filamentType")) or "PLA" for p in nozzle_plates})
            )
            readiness_map[category_id] = {
                "compatible": False,
                "blockReason": f"AMS has {loaded_mats} loaded, but this plate is sliced for {needed_mats}.",
                "matchedPlateId": nozzle_plates[0].get("id"),
                "matchedPlateFilename": nozzle_plates[0].get("filename"),
                "matchedMaterial": nozzle_plates[0].get("filamentType"),
                "matchedNozzle": nozzle_plates[0].get("nozzleDiameter"),
                "matchedEstHours": nozzle_plates[0].get("estHours"),
                "recommendedTrayIndex": None,
                "compatibleTrays": [],
            }
            continue

        readiness_map[category_id] = {
            "compatible": True,
            "blockReason": None,
            "matchedPlateId": chosen_plate.get("id"),
            "matchedPlateFilename": chosen_plate.get("filename"),
            "matchedMaterial": chosen_plate.get("filamentType"),
            "matchedNozzle": chosen_plate.get("nozzleDiameter"),
            "matchedEstHours": chosen_plate.get("estHours"),
            "matchedHasNfcRecess": bool(chosen_plate.get("hasNfcRecess")),
            "recommendedTrayIndex": chosen_trays[0]["trayIndex"],
            "compatibleTrays": chosen_trays,
        }

    return readiness_map


class BambuWorkshopManager:
    def __init__(self) -> None:
        self._telemetry_cache: dict[tuple[str, str], tuple[float, dict[str, Any]]] = {}
        self._printers: dict[str, dict[str, Any]] = {
            "a1-mini": {
                "id": "a1-mini",
                "model": "a1-mini",
                "name": "Bambu A1 Mini",
                "roleLabel": "Primary Desk Printer",
                "bedSizeLabel": "180 × 180 mm",
                "status": "ready",
                "statusLabel": "A1 Mini is ready",
                "filamentLabel": "Matte Ivory PLA",
                "nozzleDiameter": "0.4",
                "gcodeState": "IDLE",
                "amsTrays": [dict(t) for t in SIMULATED_AMS_TRAYS],
                "telemetryLive": False,
                "progressPercent": None,
                "activePlateTitle": None,
                "etaMinutes": None,
                "_startedAt": None,
            },
            "p1s": {
                "id": "p1s",
                "model": "p1s",
                "name": "Bambu P1S",
                "roleLabel": "Secondary High-Capacity",
                "bedSizeLabel": "256 × 256 mm",
                "status": "ready",
                "statusLabel": "P1S is ready",
                "filamentLabel": "Warm Bone PLA",
                "nozzleDiameter": "0.4",
                "gcodeState": "IDLE",
                "amsTrays": [dict(t) for t in SIMULATED_AMS_TRAYS],
                "telemetryLive": False,
                "progressPercent": None,
                "activePlateTitle": None,
                "etaMinutes": None,
                "_startedAt": None,
            },
        }

    def _manifest_path(self) -> Path:
        ensure_data_dirs()
        return PLATES_DIR / "manifest.json"

    def _infer_category_from_filename(self, filename: str) -> str:
        low = filename.lower()
        if "mixed" in low:
            return "mixed-jar"
        if "standard" in low or "std" in low:
            return "standard-only"
        if "brick" in low or "thick" in low:
            return "brick-only"
        return "custom"

    def _infer_nfc_recess_from_filename(self, filename: str) -> bool:
        return "nfc" in filename.lower()

    def list_plates(self) -> list[dict[str, Any]]:
        ensure_data_dirs()
        default_dir = getattr(config, "DEFAULT_PLATES_DIR", None)
        if default_dir and Path(default_dir).exists():
            for default_item in sorted(Path(default_dir).glob("*.3mf")):
                dest_item = PLATES_DIR / default_item.name
                if not dest_item.exists():
                    try:
                        shutil.copy2(default_item, dest_item)
                    except Exception:
                        pass

        manifest_path = self._manifest_path()
        records: list[dict[str, Any]] = []
        changed = False
        if manifest_path.exists():
            try:
                loaded = json.loads(manifest_path.read_text(encoding="utf-8"))
                if isinstance(loaded, list):
                    for r in loaded:
                        fname = str(r.get("filename", ""))
                        if not (PLATES_DIR / fname).exists():
                            changed = True
                            continue
                        if "hasNfcRecess" not in r:
                            r["hasNfcRecess"] = self._infer_nfc_recess_from_filename(fname)
                            changed = True
                        records.append(r)
            except Exception:
                records = []

        known_files = {r.get("filename") for r in records}
        if len(records) == 0 and manifest_path.exists():
            changed = True

        # Discover any .gcode.3mf files manually placed in PLATES_DIR
        for item in sorted(PLATES_DIR.glob("*.3mf")):
            if item.name in known_files:
                continue
            try:
                meta = parse_3mf_metadata(item)
                cat = self._infer_category_from_filename(item.name)
                title = RESTOCK_PLATES.get(cat, {}).get("title") or item.stem.replace(".gcode", "")
                records.append(
                    {
                        "id": f"plate-{uuid.uuid4().hex[:8]}",
                        "plateCategory": cat,
                        "title": title,
                        "filename": item.name,
                        "plateParam": meta["plateParam"],
                        "printerModel": meta["printerModel"],
                        "nozzleDiameter": meta["nozzleDiameter"],
                        "filamentType": meta["filamentType"],
                        "predictionSeconds": meta["predictionSeconds"],
                        "estHours": meta["estHours"],
                        "weightGrams": meta["weightGrams"],
                        "hasNfcRecess": self._infer_nfc_recess_from_filename(item.name),
                        "uploadedAt": datetime.now(timezone.utc).isoformat(),
                    }
                )
                known_files.add(item.name)
                changed = True
            except Exception:
                continue

        if changed or (not manifest_path.exists() and records):
            manifest_path.write_text(json.dumps(records, indent=2), encoding="utf-8")

        return records

    def save_uploaded_plate(
        self,
        filename: str,
        content: bytes,
        *,
        plate_category: str = "mixed-jar",
        title: str = "",
        printer_model_override: str = "",
        nozzle_override: str = "",
        material_override: str = "",
    ) -> dict[str, Any]:
        ensure_data_dirs()
        clean_name = re.sub(r"[^A-Za-z0-9._-]+", "_", Path(filename or "plate.gcode.3mf").name)
        if not clean_name.lower().endswith(".3mf"):
            raise ValueError("Only sliced .gcode.3mf files from Bambu Studio are supported.")

        dest = PLATES_DIR / clean_name
        # Avoid silent clobber of a differently categorized file by appending a short id if needed
        records = self.list_plates()
        existing_same_file = next((r for r in records if r.get("filename") == clean_name), None)
        if existing_same_file and existing_same_file.get("plateCategory") != plate_category:
            stem = clean_name[:-4]
            clean_name = f"{stem}_{uuid.uuid4().hex[:4]}.3mf"
            dest = PLATES_DIR / clean_name

        dest.write_bytes(content)
        try:
            meta = parse_3mf_metadata(dest)
        except Exception:
            dest.unlink(missing_ok=True)
            raise

        printer_model = _map_printer_model(printer_model_override) or meta["printerModel"]
        nozzle = _normalize_nozzle(nozzle_override) or meta["nozzleDiameter"]
        filament = _normalize_material(material_override) or meta["filamentType"]
        cat = plate_category if plate_category in (*RESTOCK_PLATES.keys(), "custom") else "mixed-jar"
        final_title = title.strip() or RESTOCK_PLATES.get(cat, {}).get("title") or clean_name

        record = {
            "id": existing_same_file["id"] if existing_same_file else f"plate-{uuid.uuid4().hex[:8]}",
            "plateCategory": cat,
            "title": final_title,
            "filename": clean_name,
            "plateParam": meta["plateParam"],
            "printerModel": printer_model,
            "nozzleDiameter": nozzle,
            "filamentType": filament,
            "predictionSeconds": meta["predictionSeconds"],
            "estHours": meta["estHours"],
            "weightGrams": meta["weightGrams"],
            "hasNfcRecess": self._infer_nfc_recess_from_filename(clean_name),
            "uploadedAt": datetime.now(timezone.utc).isoformat(),
        }

        records = [r for r in records if r.get("id") != record["id"]]
        records.append(record)
        self._manifest_path().write_text(json.dumps(records, indent=2), encoding="utf-8")
        return record

    def delete_plate(self, plate_id: str) -> bool:
        records = self.list_plates()
        target = next((r for r in records if r.get("id") == plate_id), None)
        if not target:
            return False
        remaining = [r for r in records if r.get("id") != plate_id]
        self._manifest_path().write_text(json.dumps(remaining, indent=2), encoding="utf-8")
        still_used = any(r.get("filename") == target.get("filename") for r in remaining)
        if not still_used:
            (PLATES_DIR / str(target.get("filename", ""))).unlink(missing_ok=True)
        return True

    def _parse_telemetry_frame(self, merged: dict[str, Any]) -> dict[str, Any]:
        gcode_state = str(merged.get("gcode_state") or "IDLE").upper()
        if gcode_state in ("RUNNING", "PREPARE", "PAUSE"):
            status = "printing"
        else:
            status = "ready"

        pct = merged.get("mc_percent")
        eta = merged.get("mc_remaining_time")
        nozzle = _normalize_nozzle(merged.get("nozzle_diameter")) or "0.4"
        subtask = str(merged.get("subtask_name") or "").strip() or None

        trays: list[dict[str, Any]] = []
        ams_root = merged.get("ams")
        if isinstance(ams_root, dict):
            units = ams_root.get("ams") or []
            if isinstance(units, list):
                for unit in units:
                    if not isinstance(unit, dict):
                        continue
                    try:
                        ams_id = int(unit.get("id", 0))
                    except (TypeError, ValueError):
                        ams_id = 0
                    prefix = "ABCD"[ams_id] if 0 <= ams_id < 4 else f"U{ams_id + 1}-"
                    for raw_tray in unit.get("tray") or []:
                        if not isinstance(raw_tray, dict):
                            continue
                        raw_type = str(raw_tray.get("tray_type") or "").strip()
                        if not raw_type:
                            continue
                        try:
                            slot_id = int(raw_tray.get("id", 0))
                        except (TypeError, ValueError):
                            slot_id = 0
                        tray_index = ams_id * 4 + slot_id
                        remain_val = raw_tray.get("remain")
                        try:
                            remain_pct = int(remain_val) if remain_val is not None else -1
                        except (TypeError, ValueError):
                            remain_pct = -1
                        trays.append(
                            {
                                "trayIndex": tray_index,
                                "amsId": ams_id,
                                "slotId": slot_id,
                                "label": f"{prefix}{slot_id + 1}",
                                "material": _normalize_material(raw_type),
                                "subBrand": str(raw_tray.get("tray_sub_brands") or raw_type).strip(),
                                "colorHex": _normalize_hex(str(raw_tray.get("tray_color") or "")),
                                "remainPercent": remain_pct,
                                "isExternal": False,
                            }
                        )

        vt_tray = merged.get("vt_tray")
        if isinstance(vt_tray, dict) and str(vt_tray.get("tray_type") or "").strip():
            raw_vt = str(vt_tray.get("tray_type")).strip()
            remain_val = vt_tray.get("remain")
            try:
                remain_pct = int(remain_val) if remain_val is not None else -1
            except (TypeError, ValueError):
                remain_pct = -1
            trays.append(
                {
                    "trayIndex": 254,
                    "amsId": 254,
                    "slotId": 0,
                    "label": "Ext",
                    "material": _normalize_material(raw_vt),
                    "subBrand": str(vt_tray.get("tray_sub_brands") or raw_vt).strip(),
                    "colorHex": _normalize_hex(str(vt_tray.get("tray_color") or "")),
                    "remainPercent": remain_pct,
                    "isExternal": True,
                }
            )

        return {
            "reachable": True,
            "telemetryLive": True,
            "gcodeState": gcode_state,
            "status": status,
            "progressPercent": int(pct) if pct is not None and status == "printing" else None,
            "etaMinutes": int(eta) if eta is not None and status == "printing" else None,
            "activePlateTitle": subtask if status == "printing" else None,
            "nozzleDiameter": nozzle,
            "amsTrays": trays,
        }

    def poll_live_telemetry(
        self,
        ip: str,
        access_code: str,
        serial: str = "",
        *,
        force_refresh: bool = False,
    ) -> dict[str, Any]:
        clean_ip = (ip or "").strip()
        clean_code = (access_code or "").strip()
        clean_serial = (serial or "").strip()

        if config.SIMULATE_HARDWARE:
            return {
                "reachable": True,
                "telemetryLive": True,
                "gcodeState": "IDLE",
                "status": "ready",
                "progressPercent": None,
                "etaMinutes": None,
                "activePlateTitle": None,
                "nozzleDiameter": "0.4",
                "amsTrays": [dict(t) for t in SIMULATED_AMS_TRAYS],
            }

        if not clean_ip or not clean_code:
            return {
                "reachable": False,
                "telemetryLive": False,
                "gcodeState": "OFFLINE",
                "status": "offline",
                "nozzleDiameter": "0.4",
                "amsTrays": [],
            }

        cache_key = (clean_ip, clean_serial)
        now = time.time()
        cached = self._telemetry_cache.get(cache_key)
        if cached and not force_refresh and (now - cached[0]) < TELEMETRY_TTL_SECONDS:
            return dict(cached[1])

        offline_snap = {
            "reachable": False,
            "telemetryLive": False,
            "gcodeState": "OFFLINE",
            "status": "offline",
            "nozzleDiameter": "0.4",
            "amsTrays": [],
        }

        # Fast TCP preflight so a powered-off printer never stalls MQTT connect for 20s+
        try:
            with socket.create_connection((clean_ip, 8883), timeout=1.2):
                pass
        except Exception:
            self._telemetry_cache[cache_key] = (now, offline_snap)
            return dict(offline_snap)

        try:
            import paho.mqtt.client as mqtt

            ctx = ssl.create_default_context()
            ctx.check_hostname = False
            ctx.verify_mode = ssl.CERT_NONE

            merged_print: dict[str, Any] = {}
            connected_evt = {"ok": False, "rc": None}

            report_topic = f"device/{clean_serial}/report" if clean_serial else "device/+/report"
            request_topic = f"device/{clean_serial}/request" if clean_serial else ""

            client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
            client.username_pw_set("bblp", clean_code)
            client.tls_set_context(ctx)

            def _on_connect(cl, userdata, flags, reason_code, properties=None):
                val = getattr(reason_code, "value", reason_code)
                try:
                    rc_int = int(val)
                except Exception:
                    rc_int = 0 if str(reason_code) == "Success" else 1
                connected_evt["rc"] = rc_int
                if rc_int == 0:
                    connected_evt["ok"] = True
                    cl.subscribe(report_topic)
                    if request_topic:
                        cl.publish(
                            request_topic,
                            json.dumps({"pushing": {"command": "pushall", "sequence_id": "1"}}),
                            qos=1,
                        )

            def _on_message(cl, userdata, msg):
                try:
                    payload = json.loads(msg.payload.decode("utf-8", errors="ignore"))
                    if isinstance(payload, dict) and isinstance(payload.get("print"), dict):
                        for k, v in payload["print"].items():
                            merged_print[k] = v
                except Exception:
                    pass

            client.on_connect = _on_connect
            client.on_message = _on_message
            client.connect(clean_ip, 8883, keepalive=10)

            deadline = time.time() + 3.0
            while time.time() < deadline:
                client.loop(timeout=0.15)
                if connected_evt["rc"] is not None and not connected_evt["ok"]:
                    break
                if "gcode_state" in merged_print and "ams" in merged_print:
                    break

            try:
                client.disconnect()
            except Exception:
                pass

            if not connected_evt["ok"]:
                return {
                    "reachable": False,
                    "telemetryLive": False,
                    "gcodeState": "OFFLINE",
                    "status": "offline",
                    "nozzleDiameter": "0.4",
                    "amsTrays": [],
                }

            parsed = self._parse_telemetry_frame(merged_print)
            if not parsed.get("amsTrays") and cached and cached[1].get("amsTrays"):
                parsed["amsTrays"] = list(cached[1]["amsTrays"])
            self._telemetry_cache[cache_key] = (time.time(), parsed)
            return dict(parsed)
        except Exception:
            return {
                "reachable": False,
                "telemetryLive": False,
                "gcodeState": "OFFLINE",
                "status": "offline",
                "nozzleDiameter": "0.4",
                "amsTrays": [],
            }

    def get_printers(
        self,
        admin_config: dict | None = None,
        *,
        force_refresh: bool = False,
    ) -> list[dict[str, Any]]:
        now = time.time()
        for p in self._printers.values():
            if p["status"] == "printing" and p.get("_startedAt"):
                elapsed = now - float(p["_startedAt"])
                pct = min(100, 8 + int(elapsed * 4))
                if pct >= 100:
                    p["status"] = "ready"
                    p["statusLabel"] = f"{p.get('name', 'Printer')} is ready"
                    p["progressPercent"] = None
                    p["activePlateTitle"] = None
                    p["etaMinutes"] = None
                    p["_startedAt"] = None
                else:
                    p["progressPercent"] = pct
                    p["statusLabel"] = f"Printing • {pct}%"
                    p["etaMinutes"] = max(10, round(((100 - pct) / 100.0) * 320))

        uploaded_plates = self.list_plates()
        configured = (admin_config or {}).get("configured3dPrinters") or []

        if configured:
            result: list[dict[str, Any]] = []
            for entry in configured:
                pid = entry.get("id") or entry.get("model") or "a1-mini"
                model = entry.get("model") or ("p1s" if "p1s" in str(pid).lower() else "a1-mini")
                name = entry.get("name") or DEFAULT_PRINTER_NAME.get(model, "Bambu A1 Mini")
                bed = DEFAULT_PRINTER_BED.get(model, "180 × 180 mm")
                role = "High-Capacity Plate" if model == "p1s" else "Desk Printer"

                existing = self._printers.get(pid)
                if not existing:
                    existing = {
                        "id": pid,
                        "model": model,
                        "name": name,
                        "roleLabel": role,
                        "bedSizeLabel": bed,
                        "status": "ready",
                        "statusLabel": f"{name} is ready",
                        "filamentLabel": entry.get("filamentLabel") or "Matte Ivory PLA",
                        "nozzleDiameter": "0.4",
                        "gcodeState": "IDLE",
                        "amsTrays": [dict(t) for t in SIMULATED_AMS_TRAYS] if config.SIMULATE_HARDWARE else [],
                        "telemetryLive": False,
                        "progressPercent": None,
                        "activePlateTitle": None,
                        "etaMinutes": None,
                        "lastError": None,
                        "_startedAt": None,
                        "_dispatching": False,
                    }
                    self._printers[pid] = existing
                else:
                    existing["name"] = name
                    existing["model"] = model
                    existing["bedSizeLabel"] = bed
                    existing["filamentLabel"] = entry.get("filamentLabel") or "Matte Ivory PLA"

                if not config.SIMULATE_HARDWARE:
                    if existing.get("_dispatching"):
                        existing["status"] = "printing"
                    else:
                        live = self.poll_live_telemetry(
                            entry.get("ip", ""),
                            entry.get("accessCode", ""),
                            entry.get("serial", ""),
                            force_refresh=force_refresh,
                        )
                        existing["telemetryLive"] = live.get("telemetryLive", False)
                        existing["nozzleDiameter"] = live.get("nozzleDiameter", "0.4")
                        existing["gcodeState"] = live.get("gcodeState", "OFFLINE")
                        existing["amsTrays"] = live.get("amsTrays", [])
                        if live.get("reachable"):
                            if live["status"] == "printing":
                                existing["status"] = "printing"
                                existing["lastError"] = None
                                existing["progressPercent"] = live.get("progressPercent") or 5
                                existing["etaMinutes"] = live.get("etaMinutes")
                                existing["activePlateTitle"] = (
                                    live.get("activePlateTitle") or existing.get("activePlateTitle")
                                )
                                existing["statusLabel"] = f"Printing • {existing['progressPercent']}%"
                            else:
                                # Allow 45s transition while printer unzips, heats & homes after MQTT project_file
                                if not existing.get("_startedAt") or (now - float(existing["_startedAt"])) > 45.0:
                                    existing["status"] = "ready"
                                    existing["progressPercent"] = None
                                    existing["etaMinutes"] = None
                                    existing["activePlateTitle"] = None
                                    existing["_startedAt"] = None
                                    existing["statusLabel"] = f"{name} is ready"
                        else:
                            existing["status"] = "offline"
                            existing["statusLabel"] = f"{name} offline"

                snap = {k: v for k, v in existing.items() if not k.startswith("_")}
                snap["plateReadiness"] = evaluate_plate_readiness(
                    snap,
                    uploaded_plates,
                    require_uploaded=not config.SIMULATE_HARDWARE,
                    nfc_enabled=bool((admin_config or {}).get("nfcEnabled", True)),
                )
                result.append(snap)
            return result

        if config.SIMULATE_HARDWARE:
            result = []
            for pid in ("a1-mini", "p1s"):
                if pid not in self._printers:
                    continue
                snap = {k: v for k, v in self._printers[pid].items() if not k.startswith("_")}
                snap["telemetryLive"] = True
                snap["plateReadiness"] = evaluate_plate_readiness(
                    snap,
                    uploaded_plates,
                    require_uploaded=False,
                    nfc_enabled=bool((admin_config or {}).get("nfcEnabled", True)),
                )
                result.append(snap)
            return result
        return []

    def test_lan_connection(self, ip: str, access_code: str, serial: str = "") -> dict[str, Any]:
        clean_ip = (ip or "").strip()
        clean_code = (access_code or "").strip()
        if not clean_ip or not clean_code:
            return {
                "ok": False,
                "mqttConnected": False,
                "ftpsReachable": False,
                "message": "Enter both the printer IP address and LAN Access Code.",
            }

        if config.SIMULATE_HARDWARE:
            return {
                "ok": True,
                "mqttConnected": True,
                "ftpsReachable": True,
                "nozzleDiameter": "0.4",
                "amsTrayCount": len(SIMULATED_AMS_TRAYS),
                "message": f"Connected to Bambu printer at {clean_ip} (0.4 mm nozzle, {len(SIMULATED_AMS_TRAYS)} AMS trays — simulated).",
            }

        ftps_ok = False
        try:
            with socket.create_connection((clean_ip, 990), timeout=3.0):
                ftps_ok = True
        except Exception:
            ftps_ok = False

        mqtt_ok = False
        mqtt_err = ""
        live_nozzle = ""
        live_trays: list[dict[str, Any]] = []
        try:
            import paho.mqtt.client as mqtt

            ctx = ssl.create_default_context()
            ctx.check_hostname = False
            ctx.verify_mode = ssl.CERT_NONE

            connect_rc: list[int] = []
            merged_print: dict[str, Any] = {}
            clean_serial = (serial or "").strip()
            report_topic = f"device/{clean_serial}/report" if clean_serial else "device/+/report"
            request_topic = f"device/{clean_serial}/request" if clean_serial else ""

            client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
            client.username_pw_set("bblp", clean_code)
            client.tls_set_context(ctx)

            def _on_connect(cl, userdata, flags, reason_code, properties=None):
                val = getattr(reason_code, "value", reason_code)
                try:
                    rc_val = int(val)
                except Exception:
                    rc_val = 0 if str(reason_code) == "Success" else 1
                connect_rc.append(rc_val)
                if rc_val == 0:
                    cl.subscribe(report_topic)
                    if request_topic:
                        cl.publish(
                            request_topic,
                            json.dumps({"pushing": {"command": "pushall", "sequence_id": "1"}}),
                            qos=1,
                        )

            def _on_message(cl, userdata, msg):
                try:
                    payload = json.loads(msg.payload.decode("utf-8", errors="ignore"))
                    if isinstance(payload, dict) and isinstance(payload.get("print"), dict):
                        merged_print.update(payload["print"])
                except Exception:
                    pass

            client.on_connect = _on_connect
            client.on_message = _on_message
            with socket.create_connection((clean_ip, 8883), timeout=2.0):
                pass
            client.connect(clean_ip, 8883, keepalive=10)
            deadline = time.time() + 3.5
            while time.time() < deadline:
                client.loop(timeout=0.15)
                if connect_rc and connect_rc[0] != 0:
                    break
                if connect_rc and ("ams" in merged_print or "nozzle_diameter" in merged_print):
                    break
            try:
                client.disconnect()
            except Exception:
                pass

            if connect_rc and connect_rc[0] == 0:
                mqtt_ok = True
                if merged_print:
                    parsed = self._parse_telemetry_frame(merged_print)
                    live_nozzle = parsed.get("nozzleDiameter", "")
                    live_trays = parsed.get("amsTrays", [])
                    self._telemetry_cache[(clean_ip, clean_serial)] = (time.time(), parsed)
            elif connect_rc:
                mqtt_err = f"Access Code rejected (MQTT code {connect_rc[0]})."
            else:
                mqtt_err = "MQTT handshake timed out on port 8883."
        except Exception as exc:
            mqtt_err = str(exc)

        telemetry_bits: list[str] = []
        if live_nozzle:
            telemetry_bits.append(f"{live_nozzle} mm nozzle")
        if live_trays:
            telemetry_bits.append(f"{len(live_trays)} AMS slot{'s' if len(live_trays) != 1 else ''}")
        telem_suffix = f" — {', '.join(telemetry_bits)} detected" if telemetry_bits else ""

        if mqtt_ok and ftps_ok:
            return {
                "ok": True,
                "mqttConnected": True,
                "ftpsReachable": True,
                "nozzleDiameter": live_nozzle or None,
                "amsTrayCount": len(live_trays),
                "message": f"Connected to Bambu LAN at {clean_ip} (MQTT 8883 & FTPS 990 ready{telem_suffix}).",
            }
        if mqtt_ok:
            return {
                "ok": True,
                "mqttConnected": True,
                "ftpsReachable": False,
                "nozzleDiameter": live_nozzle or None,
                "amsTrayCount": len(live_trays),
                "message": f"MQTT ready at {clean_ip}{telem_suffix} (port 990 FTPS unreachable — check microSD / firewall).",
            }
        if ftps_ok:
            return {
                "ok": False,
                "mqttConnected": False,
                "ftpsReachable": True,
                "message": f"Reached {clean_ip} on FTPS 990, but MQTT failed: {mqtt_err}",
            }
        return {
            "ok": False,
            "mqttConnected": False,
            "ftpsReachable": False,
            "message": f"Could not reach Bambu printer at {clean_ip} (ports 8883/990). Ensure LAN Only Mode is on and same subnet.",
        }

    def _dispatch_real_lan_job(
        self,
        ip: str,
        access_code: str,
        serial: str,
        plate_filename: str,
        *,
        plate_param: str = "Metadata/plate_1.gcode",
        ams_tray_index: int | None = None,
        printer_model: str = "a1-mini",
        progress_cb: Callable[[int, str], None] | None = None,
    ) -> None:
        import paho.mqtt.client as mqtt

        ensure_data_dirs()
        local_plate = PLATES_DIR / plate_filename
        if not local_plate.exists():
            raise RuntimeError(f"Pre-sliced plate not placed in {PLATES_DIR}")

        plate_bytes = local_plate.read_bytes()
        local_size = len(plate_bytes)
        plate_md5 = hashlib.md5(plate_bytes).hexdigest()

        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE

        t0 = time.time()
        with ImplicitFTP_TLS(context=ctx) as ftp:
            ftp.connect(ip, 990, timeout=25)
            ftp.login("bblp", access_code)
            ftp.prot_p()

            remote_size: int | None = None
            try:
                ftp.voidcmd("TYPE I")
                remote_size = ftp.size(f"/{plate_filename}")
            except Exception:
                remote_size = None

            if remote_size is not None and int(remote_size) == local_size:
                print(
                    f"[bambu] Plate {plate_filename} already cached on SD ({local_size} bytes) — skipping upload",
                    flush=True,
                )
                if progress_cb:
                    progress_cb(90, "Plate ready on printer — starting...")
            else:
                print(
                    f"[bambu] Uploading {plate_filename} ({local_size} bytes) to {ip}:990...",
                    flush=True,
                )
                sent_bytes = 0
                last_pct = 5

                def _on_chunk(buf: bytes) -> None:
                    nonlocal sent_bytes, last_pct
                    sent_bytes += len(buf)
                    if progress_cb and local_size > 0:
                        pct = min(90, max(6, int((sent_bytes / local_size) * 84) + 6))
                        if pct >= last_pct + 4 or pct == 90:
                            last_pct = pct
                            progress_cb(pct, f"Sending plate • {pct}%")

                with local_plate.open("rb") as fh:
                    ftp.storbinary(f"STOR /{plate_filename}", fh, blocksize=65536, callback=_on_chunk)
                print(
                    f"[bambu] FTPS upload completed in {time.time() - t0:.1f}s for {plate_filename}",
                    flush=True,
                )

        use_ams = ams_tray_index is not None and int(ams_tray_index) != 254
        plate_url = (
            f"ftp:///{plate_filename}"
            if printer_model == "p1s"
            else f"file:///sdcard/{plate_filename}"
        )
        print_block: dict[str, Any] = {
            "sequence_id": str(int(time.time())),
            "command": "project_file",
            "project_id": "0",
            "profile_id": "0",
            "task_id": "0",
            "subtask_id": "0",
            "subtask_name": plate_filename,
            "file": "",
            "url": plate_url,
            "param": plate_param or "Metadata/plate_1.gcode",
            "md5": plate_md5,
            "bed_type": "auto",
            "timelapse": False,
            "bed_leveling": True,
            "flow_cali": True,
            "vibration_cali": True,
            "layer_inspect": False,
            "use_ams": use_ams,
        }
        if use_ams and ams_tray_index is not None:
            print_block["ams_mapping"] = [int(ams_tray_index)]

        print(
            f"[bambu] Sending MQTT project_file to {ip} ({serial}) url={plate_url} ams_mapping={print_block.get('ams_mapping')}",
            flush=True,
        )

        connect_rc: list[int] = []
        report_state: dict[str, Any] = {"ack": False, "started": False, "error": None}
        report_topic = f"device/{serial}/report"
        request_topic = f"device/{serial}/request"

        client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
        client.username_pw_set("bblp", access_code)
        client.tls_set_context(ctx)

        def _on_connect(cl, userdata, flags, reason_code, properties=None):
            val = getattr(reason_code, "value", reason_code)
            try:
                rc_val = int(val)
            except Exception:
                rc_val = 0 if str(reason_code) == "Success" else 1
            connect_rc.append(rc_val)
            if rc_val == 0:
                cl.subscribe(report_topic)

        def _on_message(cl, userdata, msg):
            try:
                payload = json.loads(msg.payload.decode("utf-8", errors="ignore"))
            except Exception:
                return
            if not isinstance(payload, dict):
                return
            print_payload = payload.get("print")
            if not isinstance(print_payload, dict):
                return

            gcode_state = str(print_payload.get("gcode_state") or "").upper()
            if gcode_state in ("PREPARE", "RUNNING"):
                report_state["started"] = True

            if print_payload.get("command") == "project_file":
                result_str = str(print_payload.get("result") or "").strip().lower()
                err_code = print_payload.get("err_code")
                has_nonzero_err = False
                if err_code is not None and err_code != "":
                    try:
                        has_nonzero_err = int(err_code) != 0
                    except (TypeError, ValueError):
                        has_nonzero_err = True
                if result_str in ("failed", "fail") or has_nonzero_err:
                    reason = (
                        print_payload.get("reason")
                        or print_payload.get("result")
                        or f"err_code={err_code}"
                    )
                    report_state["error"] = f"Printer rejected project_file ({reason})."
                else:
                    report_state["ack"] = True

        client.on_connect = _on_connect
        client.on_message = _on_message
        client.connect(ip, 8883, keepalive=15)

        conn_deadline = time.time() + 3.0
        while time.time() < conn_deadline and not connect_rc:
            client.loop(timeout=0.1)

        if not connect_rc or connect_rc[0] != 0:
            try:
                client.disconnect()
            except Exception:
                pass
            raise RuntimeError("Could not connect to printer MQTT to start the uploaded plate.")

        pub_info = client.publish(request_topic, json.dumps({"print": print_block}), qos=0)
        if pub_info.rc != mqtt.MQTT_ERR_SUCCESS:
            try:
                client.disconnect()
            except Exception:
                pass
            raise RuntimeError(f"MQTT publish failed (rc={pub_info.rc}).")

        pub_deadline = time.time() + 3.0
        while time.time() < pub_deadline and not pub_info.is_published():
            client.loop(timeout=0.1)

        if not pub_info.is_published():
            try:
                client.disconnect()
            except Exception:
                pass
            raise RuntimeError("Uploaded plate to printer, but MQTT start command timed out.")

        ack_deadline = time.time() + 0.8
        while (
            time.time() < ack_deadline
            and not report_state["error"]
            and not report_state["ack"]
            and not report_state["started"]
        ):
            client.loop(timeout=0.1)

        try:
            client.disconnect()
        except Exception:
            pass

        if report_state["error"]:
            raise RuntimeError(report_state["error"])

        self._telemetry_cache.pop((ip.strip(), serial.strip()), None)
        print(f"[bambu] MQTT start published cleanly ({time.time() - t0:.1f}s total)", flush=True)

    def execute_dispatch(self, printer_id: str, dispatch_args: dict[str, Any]) -> None:
        printer = self._printers.get(printer_id)
        if not printer:
            return

        def _on_progress(pct: int, label: str) -> None:
            printer["progressPercent"] = pct
            printer["statusLabel"] = label

        try:
            self._dispatch_real_lan_job(
                dispatch_args["ip"],
                dispatch_args["code"],
                dispatch_args["serial"],
                dispatch_args["filename"],
                plate_param=dispatch_args["plate_param"],
                ams_tray_index=dispatch_args["ams_tray_index"],
                printer_model=dispatch_args["printer_model"],
                progress_cb=_on_progress,
            )
            printer["_dispatching"] = False
            printer["_startedAt"] = time.time()
            printer["status"] = "printing"
            printer["progressPercent"] = 5
            printer["statusLabel"] = "Unzipping & starting print..."
            printer["lastError"] = None
        except Exception as exc:
            traceback.print_exc()
            print(f"[bambu] Dispatch failed for {printer_id}: {exc}", flush=True)
            printer["_dispatching"] = False
            printer["status"] = "ready"
            printer["statusLabel"] = f"{printer.get('name', 'Printer')} is ready"
            printer["progressPercent"] = None
            printer["activePlateTitle"] = None
            printer["etaMinutes"] = None
            printer["_startedAt"] = None
            printer["lastError"] = str(exc)

    def start_restock_plate(
        self,
        printer_id: str,
        plate_id: str,
        plate_clear_confirmed: bool,
        admin_config: dict,
        *,
        ams_tray_index: int | None = None,
        uploaded_plate_id: str | None = None,
        background_tasks: Any = None,
    ) -> dict[str, Any]:
        if not plate_clear_confirmed:
            raise ValueError("Please confirm the build plate is clear before starting.")

        configured = (admin_config or {}).get("configured3dPrinters") or []
        entry = next((c for c in configured if c.get("id") == printer_id), None)

        snaps = self.get_printers(admin_config)
        printer_snap = next((s for s in snaps if s.get("id") == printer_id), None)
        printer = self._printers.get(printer_id)
        if not printer or not printer_snap:
            raise ValueError("Unknown printer.")
        if printer.get("_dispatching"):
            raise ValueError(f"{printer_snap['name']} is already sending a plate.")
        if printer_snap["status"] != "ready":
            raise ValueError(f"{printer_snap['name']} is currently {printer_snap['status']}.")

        plate = RESTOCK_PLATES.get(plate_id)
        if not plate and not uploaded_plate_id:
            raise ValueError("Unknown restock plate.")

        if not config.SIMULATE_HARDWARE:
            uploaded_plates = self.list_plates()
            installed_nozzle = _normalize_nozzle(printer_snap.get("nozzleDiameter")) or "0.4"
            ams_trays: list[dict[str, Any]] = printer_snap.get("amsTrays") or []
            model = printer_snap.get("model") or ("p1s" if "p1s" in printer_id.lower() else "a1-mini")

            if uploaded_plate_id:
                chosen_plate = next((p for p in uploaded_plates if p.get("id") == uploaded_plate_id), None)
                if not chosen_plate:
                    raise ValueError("Selected .gcode.3mf plate could not be found.")
                if chosen_plate.get("printerModel") != model:
                    raise ValueError(
                        f"Plate is sliced for {chosen_plate.get('printerModel')}, not {printer_snap['name']}."
                    )
                plate_nozzle = _normalize_nozzle(chosen_plate.get("nozzleDiameter")) or "0.4"
                if plate_nozzle != installed_nozzle:
                    raise ValueError(
                        f"Safety block: {installed_nozzle} mm nozzle installed, but plate requires {plate_nozzle} mm."
                    )
            else:
                readiness = (printer_snap.get("plateReadiness") or {}).get(plate_id) or {}
                if not readiness.get("compatible"):
                    raise ValueError(
                        readiness.get("blockReason")
                        or "No compatible sliced plate and filament available for this printer."
                    )
                chosen_plate = next(
                    (p for p in uploaded_plates if p.get("id") == readiness.get("matchedPlateId")),
                    None,
                )
                if not chosen_plate:
                    raise ValueError("Upload a pre-sliced .gcode.3mf plate in Workshop before starting.")

            need_mat = _normalize_material(chosen_plate.get("filamentType"))
            if ams_tray_index is not None:
                chosen_tray = next(
                    (t for t in ams_trays if int(t.get("trayIndex", -1)) == int(ams_tray_index)),
                    None,
                )
                if not chosen_tray:
                    refreshed_snaps = self.get_printers(admin_config, force_refresh=True)
                    refreshed_snap = next((s for s in refreshed_snaps if s.get("id") == printer_id), None)
                    if refreshed_snap:
                        ams_trays = refreshed_snap.get("amsTrays") or []
                        chosen_tray = next(
                            (t for t in ams_trays if int(t.get("trayIndex", -1)) == int(ams_tray_index)),
                            None,
                        )
                if not chosen_tray:
                    raise ValueError("Selected AMS filament slot is not currently loaded.")
                tray_mat = _normalize_material(chosen_tray.get("material"))
                if tray_mat != need_mat:
                    raise ValueError(
                        f"Safety block: slot {chosen_tray.get('label')} has {tray_mat}, "
                        f"but this plate is sliced for {need_mat}."
                    )
                final_tray_index = int(ams_tray_index)
            else:
                readiness = (printer_snap.get("plateReadiness") or {}).get(plate_id) or {}
                rec = readiness.get("recommendedTrayIndex")
                if rec is None:
                    matching = [
                        t
                        for t in ams_trays
                        if _normalize_material(t.get("material")) == need_mat and t.get("remainPercent") != 0
                    ]
                    if not matching:
                        raise ValueError(
                            f"Safety block: no {need_mat} filament detected in {printer_snap['name']}'s AMS."
                        )
                    matching.sort(
                        key=lambda t: _paper_color_score(str(t.get("colorHex") or ""), t.get("remainPercent")),
                        reverse=True,
                    )
                    rec = int(matching[0]["trayIndex"])
                final_tray_index = int(rec)

            if entry:
                ip = entry.get("ip", "")
                code = entry.get("accessCode", "")
                serial = entry.get("serial", "")
            else:
                ip = admin_config["a1MiniIp"] if printer_id == "a1-mini" else admin_config["p1sIp"]
                code = (
                    admin_config["a1MiniAccessCode"]
                    if printer_id == "a1-mini"
                    else admin_config["p1sAccessCode"]
                )
                serial = (
                    admin_config["a1MiniSerial"]
                    if printer_id == "a1-mini"
                    else admin_config["p1sSerial"]
                )

            printer["status"] = "printing"
            printer["statusLabel"] = "Sending plate to printer..."
            printer["activePlateTitle"] = (plate or {}).get("title") or "Restock Plate"
            printer["progressPercent"] = 5
            printer["etaMinutes"] = None
            printer["lastError"] = None
            printer["_startedAt"] = time.time()
            printer["_dispatching"] = True

            dispatch_args = {
                "ip": ip,
                "code": code,
                "serial": serial,
                "filename": chosen_plate["filename"],
                "plate_param": chosen_plate.get("plateParam") or "Metadata/plate_1.gcode",
                "ams_tray_index": final_tray_index,
                "printer_model": model,
            }
            if background_tasks is not None:
                background_tasks.add_task(self.execute_dispatch, printer_id, dispatch_args)
            else:
                self.execute_dispatch(printer_id, dispatch_args)
        else:
            printer["status"] = "printing"
            printer["statusLabel"] = "Printing • 8%"
            printer["activePlateTitle"] = (plate or {}).get("title") or "Restock Plate"
            printer["progressPercent"] = 8
            printer["etaMinutes"] = 300
            printer["lastError"] = None
            printer["_startedAt"] = time.time()

        return {"jobId": f"bambu-{int(time.time()) % 100000}"}

    def finish_demo(self, printer_id: str) -> None:
        p = self._printers.get(printer_id)
        if p:
            p["status"] = "ready"
            p["statusLabel"] = f"{p.get('name', 'Printer')} is ready"
            p["progressPercent"] = None
            p["activePlateTitle"] = None
            p["etaMinutes"] = None
            p["lastError"] = None
            p["_startedAt"] = None
            p["_dispatching"] = False

    def toggle_offline_demo(self, printer_id: str) -> None:
        p = self._printers.get(printer_id)
        if not p:
            return
        going_offline = p["status"] != "offline"
        p["status"] = "offline" if going_offline else "ready"
        label_name = p.get("name", "Printer")
        p["statusLabel"] = f"{label_name} is offline" if going_offline else f"{label_name} is ready"
        p["progressPercent"] = None
        p["activePlateTitle"] = None
        p["etaMinutes"] = None
        p["_startedAt"] = None


bambu_manager = BambuWorkshopManager()
