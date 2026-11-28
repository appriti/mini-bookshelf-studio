from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException

from ..database import db_session
from ..models import NfcClaimRequest

router = APIRouter(prefix="/api/nfc", tags=["nfc"])


@router.get("")
def list_nfc_bindings():
    with db_session() as conn:
        rows = conn.execute("SELECT tag_id, book_id FROM nfc_tags ORDER BY tag_id ASC").fetchall()
        return {r["tag_id"]: r["book_id"] for r in rows}


@router.get("/{tag_id}")
def resolve_nfc_tag(tag_id: str):
    clean = tag_id.lstrip("#").strip()
    with db_session() as conn:
        row = conn.execute("SELECT book_id FROM nfc_tags WHERE tag_id = ?", (clean,)).fetchone()
        if row:
            return {"status": "claimed", "bookId": row["book_id"]}
        return {"status": "unclaimed"}


@router.post("/{tag_id}/claim")
def claim_nfc_tag(tag_id: str, payload: NfcClaimRequest):
    clean = tag_id.lstrip("#").strip()
    now_iso = datetime.now(timezone.utc).isoformat()
    with db_session() as conn:
        book_row = conn.execute("SELECT * FROM books WHERE id = ?", (payload.bookId,)).fetchone()
        if not book_row:
            raise HTTPException(status_code=404, detail="Book not found")

        conn.execute(
            "INSERT OR REPLACE INTO nfc_tags (tag_id, book_id, claimed_at) VALUES (?, ?, ?)",
            (clean, payload.bookId, now_iso),
        )
        conn.execute(
            """
            UPDATE books
            SET status = 'shelved', nfc_tag_id = ?, shelf_location = ?
            WHERE id = ?
            """,
            (clean, f"{book_row['finish_year']} Top Ledge", payload.bookId),
        )
    return {"status": "claimed", "tagId": clean, "bookId": payload.bookId}
