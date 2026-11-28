from __future__ import annotations

from fastapi import APIRouter, Query, Request

from ..database import db_session, row_to_book_dict
from ..models import CsvImportConfirmRequest, SharePayload
from ..services.covers import cover_fetch_manager
from ..services.intake import parse_goodreads_csv, parse_share_payload, search_books_live
from .books import _insert_book_record

router = APIRouter(prefix="/api/intake", tags=["intake"])


@router.get("/search")
async def search_books(q: str = Query("")):
    return await search_books_live(q)


@router.post("/goodreads-csv/preview")
async def preview_goodreads_csv(request: Request):
    text = ""
    content_type = (request.headers.get("content-type") or "").lower()
    if "application/json" in content_type:
        body = await request.json()
        text = str(body.get("csvText") or "")
    else:
        form = await request.form()
        upload = form.get("file")
        if upload is not None and hasattr(upload, "read"):
            raw = await upload.read()
            text = raw.decode("utf-8-sig", errors="replace")
        elif form.get("csvText"):
            text = str(form.get("csvText"))

    with db_session() as conn:
        rows = conn.execute("SELECT * FROM books").fetchall()
        existing = [row_to_book_dict(conn, r) for r in rows]

    return parse_goodreads_csv(text, existing)


@router.post("/goodreads-csv/import")
async def import_goodreads_drafts(payload: CsvImportConfirmRequest):
    created = [_insert_book_record(draft, status_override=payload.destination) for draft in payload.drafts]
    if created:
        cover_fetch_manager.start_bulk_fetch([b["id"] for b in created])
    return {"added": len(created), "books": created}


@router.post("/share")
async def ingest_share(payload: SharePayload):
    return await parse_share_payload(payload.title, payload.text, payload.url)
