from __future__ import annotations

import json
import time
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse

from ..database import db_session, row_to_book_dict
from ..models import (
    BookCreate,
    BookPatch,
    BookResponse,
    BulkStatusRequest,
    QuoteCreate,
    ReorderRequest,
)
from ..services.covers import (
    cover_fetch_manager,
    fetch_and_cache_publisher_cover,
    get_cached_cover_path,
    save_custom_cover,
)
from ..services.intake import infer_thickness_tier

router = APIRouter(prefix="/api/books", tags=["books"])


def _insert_book_record(payload: BookCreate, status_override: str | None = None) -> dict:
    now_iso = datetime.now(timezone.utc).isoformat()
    finish_date = payload.finishDate or now_iso[:10]
    try:
        finish_year = int(finish_date[:4])
    except ValueError:
        finish_year = 2026

    book_id = f"bk-{uuid.uuid4().hex[:8]}"
    clean_isbn = payload.isbn if payload.isbn and not payload.isbn.startswith("97800000") else ""
    pub_url = payload.publisherCoverUrl or (
        f"https://covers.openlibrary.org/b/isbn/{clean_isbn}-L.jpg?default=false"
        if clean_isbn
        else None
    )
    status = status_override or payload.initialStatus or "queued"
    shelf_location = f"{finish_year} Archive Ledge" if status == "shelved" else "Print Queue"

    with db_session() as conn:
        max_order_row = conn.execute("SELECT COALESCE(MAX(shelf_order), 0) FROM books").fetchone()
        next_order = int(max_order_row[0]) + 1

        clean_back_text = (payload.backCoverText or "").strip() or None

        conn.execute(
            """
            INSERT INTO books (
                id, title, author, page_count, thickness_tier, spine_style,
                spine_layout, spine_color, palette_swatches_json, cover_accent, cover_pattern,
                cover_mode, publisher_cover_url, custom_cover_path, status,
                rating, finish_date, finish_year, is_kindle_unlimited,
                genre, isbn, goodreads_url, goodreads_review, shelf_location,
                nfc_tag_id, printed_at, shelf_order, created_at,
                back_cover_style, back_cover_text
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                book_id,
                payload.title,
                payload.author,
                payload.pageCount,
                infer_thickness_tier(payload.pageCount),
                "classic-serif",
                payload.spineLayout,
                payload.paletteSwatches[0] if payload.paletteSwatches else "#2B4240",
                json.dumps(payload.paletteSwatches),
                payload.coverAccent,
                payload.coverPattern,
                payload.coverMode,
                pub_url,
                None,
                status,
                payload.rating,
                finish_date,
                finish_year,
                1 if payload.isKindleUnlimited else 0,
                payload.genre,
                clean_isbn,
                payload.goodreadsUrl,
                payload.goodreadsReview,
                shelf_location,
                None,
                None,
                next_order,
                now_iso,
                payload.backCoverStyle,
                clean_back_text,
            ),
        )
        row = conn.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
        return row_to_book_dict(conn, row)


@router.get("", response_model=list[BookResponse])
def list_books():
    with db_session() as conn:
        rows = conn.execute("SELECT * FROM books ORDER BY shelf_order ASC, created_at DESC").fetchall()
        return [row_to_book_dict(conn, r) for r in rows]


@router.post("", response_model=BookResponse)
async def create_book(payload: BookCreate):
    created = _insert_book_record(payload)
    if created["coverMode"] == "publisher":
        cover_fetch_manager.start_bulk_fetch([created["id"]])
    return created


@router.post("/fetch-missing-covers")
async def fetch_missing_covers():
    return cover_fetch_manager.start_bulk_fetch()


@router.get("/cover-fetch-status")
def get_cover_fetch_status():
    return cover_fetch_manager.get_status()


@router.post("/bulk-status")
def bulk_update_status(payload: BulkStatusRequest):
    if not payload.bookIds:
        return {"updated": 0}
    with db_session() as conn:
        placeholders = ",".join("?" for _ in payload.bookIds)
        conn.execute(
            f"UPDATE books SET status = ? WHERE id IN ({placeholders})",
            [payload.status, *payload.bookIds],
        )
    return {"updated": len(payload.bookIds), "status": payload.status}


@router.put("/reorder")
def reorder_books(payload: ReorderRequest):
    with db_session() as conn:
        for idx, book_id in enumerate(payload.orderedIds, start=1):
            conn.execute("UPDATE books SET shelf_order = ? WHERE id = ?", (idx, book_id))
    return {"ok": True}


@router.get("/{book_id}", response_model=BookResponse)
def get_book(book_id: str):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Book not found")
        return row_to_book_dict(conn, row)


@router.patch("/{book_id}", response_model=BookResponse)
def patch_book(book_id: str, payload: BookPatch):
    col_map = {
        "title": "title",
        "author": "author",
        "pageCount": "page_count",
        "thicknessTier": "thickness_tier",
        "spineStyle": "spine_style",
        "spineLayout": "spine_layout",
        "spineColor": "spine_color",
        "coverAccent": "cover_accent",
        "coverPattern": "cover_pattern",
        "coverMode": "cover_mode",
        "publisherCoverUrl": "publisher_cover_url",
        "status": "status",
        "rating": "rating",
        "finishDate": "finish_date",
        "finishYear": "finish_year",
        "genre": "genre",
        "goodreadsReview": "goodreads_review",
        "shelfLocation": "shelf_location",
        "backCoverStyle": "back_cover_style",
    }

    data = payload.model_dump(exclude_unset=True)
    with db_session() as conn:
        row = conn.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Book not found")

        updates: list[str] = []
        params: list[object] = []

        for field, val in data.items():
            if field == "paletteSwatches" and val is not None:
                updates.append("palette_swatches_json = ?")
                params.append(json.dumps(val))
            elif field == "isKindleUnlimited" and val is not None:
                updates.append("is_kindle_unlimited = ?")
                params.append(1 if val else 0)
            elif field == "customCoverUrl" and val is None:
                updates.append("custom_cover_path = NULL")
            elif field == "backCoverText":
                updates.append("back_cover_text = ?")
                cleaned_text = val.strip() if isinstance(val, str) else None
                params.append(cleaned_text or None)
            elif field in col_map:
                updates.append(f"{col_map[field]} = ?")
                params.append(val)

        if updates:
            params.append(book_id)
            conn.execute(f"UPDATE books SET {', '.join(updates)} WHERE id = ?", params)

        updated = conn.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
        return row_to_book_dict(conn, updated)


@router.delete("/{book_id}")
def delete_book(book_id: str):
    with db_session() as conn:
        conn.execute("DELETE FROM books WHERE id = ?", (book_id,))
    return {"ok": True}


@router.post("/{book_id}/quotes", response_model=BookResponse)
def add_quote(book_id: str, payload: QuoteCreate):
    text = payload.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Quote text is required")

    quote_id = f"q-{int(time.time() * 1000) % 1000000}"
    created_at = datetime.now(timezone.utc).date().isoformat()
    with db_session() as conn:
        row = conn.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Book not found")
        conn.execute(
            "INSERT INTO book_quotes (id, book_id, text, created_at) VALUES (?, ?, ?, ?)",
            (quote_id, book_id, text, created_at),
        )
        updated = conn.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
        return row_to_book_dict(conn, updated)


@router.post("/{book_id}/cover", response_model=BookResponse)
async def upload_custom_cover(book_id: str, file: UploadFile = File(...)):
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Empty cover file")

    try:
        dest_path, palette = save_custom_cover(book_id, content)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Unsupported cover image: {exc}") from exc

    with db_session() as conn:
        row = conn.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Book not found")

        if palette:
            conn.execute(
                """
                UPDATE books
                SET custom_cover_path = ?, cover_mode = 'custom',
                    palette_swatches_json = ?, spine_color = ?
                WHERE id = ?
                """,
                (str(dest_path), json.dumps(palette), palette[0], book_id),
            )
        else:
            conn.execute(
                "UPDATE books SET custom_cover_path = ?, cover_mode = 'custom' WHERE id = ?",
                (str(dest_path), book_id),
            )

        updated = conn.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
        return row_to_book_dict(conn, updated)


@router.post("/{book_id}/fetch-cover", response_model=BookResponse)
async def fetch_publisher_cover(book_id: str):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Book not found")
        isbn = row["isbn"]
        title = row["title"]
        author = row["author"]

    dest_path, palette, local_url = await fetch_and_cache_publisher_cover(book_id, isbn, title, author)

    with db_session() as conn:
        if dest_path and local_url:
            if palette:
                conn.execute(
                    """
                    UPDATE books
                    SET cover_mode = 'publisher', publisher_cover_url = ?,
                        palette_swatches_json = ?, spine_color = ?
                    WHERE id = ?
                    """,
                    (local_url, json.dumps(palette), palette[0], book_id),
                )
            else:
                conn.execute(
                    "UPDATE books SET cover_mode = 'publisher', publisher_cover_url = ? WHERE id = ?",
                    (local_url, book_id),
                )
        else:
            conn.execute("UPDATE books SET cover_mode = 'publisher' WHERE id = ?", (book_id,))

        updated = conn.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
        return row_to_book_dict(conn, updated)


@router.get("/{book_id}/cover-image")
def serve_cover_image(book_id: str, kind: str = Query("custom")):
    path = get_cached_cover_path(book_id, kind)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Cached cover not found")
    return FileResponse(path, media_type="image/jpeg", headers={"Cache-Control": "public, max-age=3600"})
