from __future__ import annotations

import json
import time
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from ..database import db_session, row_to_book_dict
from ..models import ConfirmPrintRequest, PrintRequest, SlotsUpdateRequest
from ..services.inkjet import dispatch_pdf_to_inkjet
from ..services.pdf_engine import generate_calibration_pdf_bytes, generate_wraps_pdf_bytes

router = APIRouter(prefix="/api/print", tags=["print"])


def _get_setting(conn, key: str, fallback):
    row = conn.execute("SELECT value_json FROM studio_settings WHERE key = ?", (key,)).fetchone()
    return json.loads(row["value_json"]) if row else fallback


def _set_setting(conn, key: str, value) -> None:
    conn.execute(
        "INSERT OR REPLACE INTO studio_settings (key, value_json) VALUES (?, ?)",
        (key, json.dumps(value)),
    )


@router.get("/slots")
def get_slots():
    with db_session() as conn:
        used_slots = _get_setting(conn, "used_slots", [0, 1])
        mode = _get_setting(conn, "sheet_mode", "avery-94237")
        if _is_sheet_full(mode, used_slots):
            used_slots = []
            _set_setting(conn, "used_slots", used_slots)
        return {
            "usedSlots": used_slots,
            "mode": mode,
        }


@router.put("/slots")
def update_slots(payload: SlotsUpdateRequest):
    with db_session() as conn:
        cleaned = sorted(set(payload.usedSlots))
        _set_setting(conn, "used_slots", cleaned)
        if payload.mode:
            _set_setting(conn, "sheet_mode", payload.mode)
        return {
            "usedSlots": cleaned,
            "mode": _get_setting(conn, "sheet_mode", "avery-94237"),
        }


@router.post("/slots/reset")
def reset_slots():
    with db_session() as conn:
        _set_setting(conn, "used_slots", [])
    return {"usedSlots": []}


def _load_ordered_books(conn, book_ids: list[str]) -> list[dict]:
    if not book_ids:
        rows = conn.execute("SELECT * FROM books ORDER BY shelf_order ASC LIMIT 2").fetchall()
        return [row_to_book_dict(conn, r) for r in rows]

    placeholders = ",".join("?" for _ in book_ids)
    rows = conn.execute(f"SELECT * FROM books WHERE id IN ({placeholders})", book_ids).fetchall()
    by_id = {r["id"]: row_to_book_dict(conn, r) for r in rows}
    return [by_id[bid] for bid in book_ids if bid in by_id]


def _is_sheet_full(mode: str, used_slots: list[int]) -> bool:
    if mode == "4x6":
        return False
    cap = 10 if mode == "letter-10up" else 8
    return len({idx for idx in used_slots if 0 <= idx < cap}) >= cap


def _sheet_capacity(mode: str, used_slots: list[int]) -> int:
    if mode == "4x6":
        return 2
    cap = 10 if mode == "letter-10up" else 8
    used_set = set(used_slots)
    return len([idx for idx in range(cap) if idx not in used_set])


@router.post("/pdf")
def build_wrap_pdf(payload: PrintRequest):
    with db_session() as conn:
        books = _load_ordered_books(conn, payload.bookIds)
        used_slots = _get_setting(conn, "used_slots", [])
        admin_config = _get_setting(conn, "admin_config", {})

    sheet_cap = _sheet_capacity(payload.mode, used_slots)
    sheet_books = books[:sheet_cap] if sheet_cap > 0 else []
    wrap_bleed_mm = float(admin_config.get("wrapBleedMm", 1.5 if admin_config.get("wrapBleedEnabled") else 0.0))
    pdf_bytes = generate_wraps_pdf_bytes(
        sheet_books,
        payload.mode,
        used_slots=used_slots,
        book_size_mode=admin_config.get("bookSizeMode", "dimensional"),
        default_back_cover_style=admin_config.get("defaultBackCoverStyle", "quote"),
        wrap_bleed_enabled=bool(admin_config.get("wrapBleedEnabled", False)),
        sheet_layout_config=admin_config,
        wrap_bleed_mm=wrap_bleed_mm,
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="ex-libris-wraps-{payload.mode}.pdf"'
        },
    )


def _commit_printed_sheet(
    conn,
    sheet_books: list[dict],
    mode: str,
    used_slots: list[int],
    nfc_enabled: bool,
    now_iso: str,
) -> tuple[list[int], list[str], bool]:
    next_slots = list(used_slots)
    sheet_auto_reset = False
    if mode != "4x6":
        cap = 10 if mode == "letter-10up" else 8
        remaining = len(sheet_books)
        for idx in range(cap):
            if remaining <= 0:
                break
            if idx not in next_slots:
                next_slots.append(idx)
                remaining -= 1
        next_slots = sorted(next_slots)
        if _is_sheet_full(mode, next_slots):
            next_slots = []
            sheet_auto_reset = True
        _set_setting(conn, "used_slots", next_slots)

    committed_ids: list[str] = []
    for book in sheet_books:
        if not nfc_enabled or book["status"] == "shelved":
            next_status = "shelved"
            shelf_loc = (
                book["shelfLocation"]
                if book["status"] == "shelved"
                else f"{book['finishYear']} Top Ledge"
            )
        else:
            next_status = "printed"
            shelf_loc = "Waiting to Pair"
        conn.execute(
            "UPDATE books SET status = ?, printed_at = ?, shelf_location = ? WHERE id = ?",
            (next_status, now_iso, shelf_loc, book["id"]),
        )
        committed_ids.append(book["id"])

    return next_slots, committed_ids, sheet_auto_reset


@router.post("/inkjet")
def send_to_inkjet(payload: PrintRequest):
    job_id = f"inkjet-{int(time.time() * 1000) % 100000}"
    now_iso = datetime.now(timezone.utc).isoformat()

    with db_session() as conn:
        books = _load_ordered_books(conn, payload.bookIds)
        used_slots: list[int] = _get_setting(conn, "used_slots", [])
        admin_config = _get_setting(conn, "admin_config", {})
        book_size_mode = admin_config.get("bookSizeMode", "dimensional")
        nfc_enabled = admin_config.get("nfcEnabled", True)

        sheet_cap = _sheet_capacity(payload.mode, used_slots)
        sheet_books = books[:sheet_cap] if sheet_cap > 0 else []
        candidate_ids = [b["id"] for b in sheet_books]
        wrap_bleed_mm = float(admin_config.get("wrapBleedMm", 1.5 if admin_config.get("wrapBleedEnabled") else 0.0))
        print_quality = payload.printQuality or admin_config.get("printQuality", "best")
        label_finish = payload.labelFinish or admin_config.get("labelFinish", "plain")

        pdf_bytes = generate_wraps_pdf_bytes(
            sheet_books,
            payload.mode,
            used_slots=used_slots,
            book_size_mode=book_size_mode,
            default_back_cover_style=admin_config.get("defaultBackCoverStyle", "quote"),
            wrap_bleed_enabled=bool(admin_config.get("wrapBleedEnabled", False)),
            sheet_layout_config=admin_config,
            wrap_bleed_mm=wrap_bleed_mm,
        )

    # Always attempt real hardware dispatch BEFORE modifying slots or book statuses
    result = dispatch_pdf_to_inkjet(
        pdf_bytes,
        admin_config.get("cupsPrinterName", ""),
        payload.mode,
        job_id,
        inkjet_ip=admin_config.get("inkjetIp", ""),
        print_quality=print_quality,
        label_finish=label_finish,
    )

    if not result.get("ok"):
        with db_session() as conn:
            conn.execute(
                "INSERT INTO print_jobs (job_id, mode, book_ids_json, status, created_at) VALUES (?, ?, ?, ?, ?)",
                (job_id, payload.mode, json.dumps(candidate_ids), result.get("status", "failed"), now_iso),
            )
        if result.get("needsBrowserPrint"):
            return {
                **result,
                "usedSlots": used_slots,
                "sheetAutoReset": False,
                "printedBookIds": [],
                "pendingBookIds": candidate_ids,
                "pendingCommit": True,
                "message": result.get("error", "Open the 100%-scale PDF to print."),
            }
        raise HTTPException(
            status_code=502,
            detail=result.get("error")
            or "Printer did not accept the print job. Your sheet and books were kept in To Print.",
        )

    with db_session() as conn:
        if payload.commitImmediately:
            next_slots, committed_ids, sheet_auto_reset = _commit_printed_sheet(
                conn, sheet_books, payload.mode, used_slots, nfc_enabled, now_iso
            )
            pending_ids: list[str] = []
            pending_commit = False
        else:
            next_slots = used_slots
            committed_ids = []
            pending_ids = candidate_ids
            pending_commit = True
            sheet_auto_reset = False

        conn.execute(
            "INSERT INTO print_jobs (job_id, mode, book_ids_json, status, created_at) VALUES (?, ?, ?, ?, ?)",
            (job_id, payload.mode, json.dumps(candidate_ids), "sent", now_iso),
        )

    result["usedSlots"] = next_slots
    result["sheetAutoReset"] = sheet_auto_reset
    result["printedBookIds"] = committed_ids
    result["pendingBookIds"] = pending_ids
    result["pendingCommit"] = pending_commit
    return result


@router.post("/confirm")
def confirm_printed_sheet(payload: ConfirmPrintRequest):
    now_iso = datetime.now(timezone.utc).isoformat()
    with db_session() as conn:
        books = _load_ordered_books(conn, payload.bookIds) if payload.bookIds else []
        used_slots: list[int] = _get_setting(conn, "used_slots", [])
        admin_config = _get_setting(conn, "admin_config", {})
        nfc_enabled = admin_config.get("nfcEnabled", True)

        sheet_cap = _sheet_capacity(payload.mode, used_slots)
        sheet_books = books[:sheet_cap] if sheet_cap > 0 else []
        next_slots, committed_ids, sheet_auto_reset = _commit_printed_sheet(
            conn, sheet_books, payload.mode, used_slots, nfc_enabled, now_iso
        )
        if payload.jobId:
            conn.execute(
                "UPDATE print_jobs SET status = 'confirmed' WHERE job_id = ?",
                (payload.jobId,),
            )

    return {
        "ok": True,
        "usedSlots": next_slots,
        "committedBookIds": committed_ids,
        "sheetAutoReset": sheet_auto_reset,
    }


@router.get("/calibration-pdf")
def get_calibration_pdf():
    with db_session() as conn:
        admin_config = _get_setting(conn, "admin_config", {})
        active_mode = _get_setting(conn, "sheet_mode", "letter-10up")
    cal_mode = "avery-94237" if active_mode == "avery-94237" else "letter-10up"
    pdf_bytes = generate_calibration_pdf_bytes(mode=cal_mode, sheet_layout_config=admin_config)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="ex-libris-100pct-calibration.pdf"'},
    )


@router.post("/calibration-inkjet")
def print_calibration_sheet():
    job_id = f"calib-{int(time.time() * 1000) % 100000}"
    with db_session() as conn:
        admin_config = _get_setting(conn, "admin_config", {})
        active_mode = _get_setting(conn, "sheet_mode", "letter-10up")
    cal_mode = "avery-94237" if active_mode == "avery-94237" else "letter-10up"
    pdf_bytes = generate_calibration_pdf_bytes(mode=cal_mode, sheet_layout_config=admin_config)
    result = dispatch_pdf_to_inkjet(
        pdf_bytes,
        admin_config.get("cupsPrinterName", ""),
        cal_mode,
        job_id,
        inkjet_ip=admin_config.get("inkjetIp", ""),
    )
    if not result.get("ok") and not result.get("needsBrowserPrint"):
        raise HTTPException(
            status_code=502,
            detail=result.get("error") or "Could not send calibration sheet to printer.",
        )
    return result
