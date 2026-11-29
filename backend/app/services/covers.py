from __future__ import annotations

import asyncio
import io
import json
import re
from pathlib import Path
from typing import Any

import httpx
from PIL import Image

from ..config import COVERS_DIR, ensure_data_dirs
from ..database import db_session
from .colors import extract_palette_from_bytes

USER_AGENT = "MiniBookshelfStudio/1.0 (https://github.com/appriti/mini-bookshelf-studio)"


def get_cached_cover_path(book_id: str, kind: str) -> Path:
    ensure_data_dirs()
    suffix = "custom" if kind == "custom" else "publisher"
    return COVERS_DIR / f"{book_id}_{suffix}.jpg"


def _normalize_image_bytes(raw_bytes: bytes) -> bytes:
    with Image.open(io.BytesIO(raw_bytes)) as img:
        rgb = img.convert("RGB")
        rgb.thumbnail((900, 1350), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        rgb.save(out, format="JPEG", quality=90)
        return out.getvalue()


def save_custom_cover(book_id: str, content: bytes) -> tuple[Path, list[str] | None]:
    ensure_data_dirs()
    dest = get_cached_cover_path(book_id, "custom")
    normalized = _normalize_image_bytes(content)
    dest.write_bytes(normalized)
    palette = extract_palette_from_bytes(normalized)
    return dest, palette


def _clean_title(title: str) -> str:
    # Strip Goodreads series suffixes e.g. "(The Passage, #1)" or "(Rot & Ruin #2)"
    cleaned = re.sub(r"\s*\([^)]*#\d+[^)]*\)\s*$", "", title or "").strip()
    return cleaned or (title or "").strip()


def _is_usable_isbn(isbn: str) -> str:
    clean = "".join(ch for ch in (isbn or "") if ch.isdigit() or ch.upper() == "X")
    if len(clean) not in (10, 13) or clean.startswith("97800000"):
        return ""
    return clean


async def _download_valid_cover(client: httpx.AsyncClient, url: str) -> bytes | None:
    try:
        resp = await client.get(url)
        if resp.status_code == 200 and len(resp.content) > 1500:
            return _normalize_image_bytes(resp.content)
    except Exception:
        return None
    return None


async def fetch_and_cache_publisher_cover(
    book_id: str,
    isbn: str,
    title: str,
    author: str,
    publisher_cover_url: str | None = None,
) -> tuple[Path | None, list[str] | None, str | None]:
    ensure_data_dirs()
    dest = get_cached_cover_path(book_id, "publisher")

    if dest.exists() and dest.stat().st_size > 1200:
        palette = extract_palette_from_bytes(dest.read_bytes())
        return dest, palette, f"/api/books/{book_id}/cover-image?kind=publisher"

    clean_isbn = _is_usable_isbn(isbn)
    clean_title = _clean_title(title)
    short_title = clean_title.split(":")[0].strip()

    async with httpx.AsyncClient(
        timeout=10.0,
        follow_redirects=True,
        headers={"User-Agent": USER_AGENT},
    ) as client:
        # Tier 0: Direct publisherCoverUrl supplied by intake search
        if publisher_cover_url and publisher_cover_url.startswith("http"):
            direct_url = (
                publisher_cover_url.replace("-M.jpg", "-L.jpg")
                if "covers.openlibrary.org" in publisher_cover_url
                else publisher_cover_url
            )
            raw = await _download_valid_cover(client, direct_url)
            if raw:
                dest.write_bytes(raw)
                return dest, extract_palette_from_bytes(raw), f"/api/books/{book_id}/cover-image?kind=publisher"

        # Tier 1: Direct Open Library ISBN lookup
        if clean_isbn:
            raw = await _download_valid_cover(
                client, f"https://covers.openlibrary.org/b/isbn/{clean_isbn}-L.jpg?default=false"
            )
            if raw:
                dest.write_bytes(raw)
                return dest, extract_palette_from_bytes(raw), f"/api/books/{book_id}/cover-image?kind=publisher"

        # Tier 2: Open Library title + author search -> cover_i
        for query_title in dict.fromkeys([clean_title, short_title]):
            if not query_title:
                continue
            try:
                sr = await client.get(
                    "https://openlibrary.org/search.json",
                    params={
                        "title": query_title,
                        "author": author,
                        "limit": 3,
                        "fields": "cover_i",
                    },
                )
                if sr.status_code == 200:
                    docs = sr.json().get("docs") or []
                    for doc in docs:
                        cover_id = doc.get("cover_i")
                        if cover_id:
                            raw = await _download_valid_cover(
                                client, f"https://covers.openlibrary.org/b/id/{cover_id}-L.jpg?default=false"
                            )
                            if raw:
                                dest.write_bytes(raw)
                                return (
                                    dest,
                                    extract_palette_from_bytes(raw),
                                    f"/api/books/{book_id}/cover-image?kind=publisher",
                                )
            except Exception:
                pass

        # Tier 3: Apple iTunes Books fallback (600x600bb artwork)
        for query_title in dict.fromkeys([clean_title, short_title]):
            if not query_title:
                continue
            try:
                it_term = f"{query_title} {author}".strip()
                it = await client.get(
                    "https://itunes.apple.com/search",
                    params={"term": it_term, "media": "ebook", "limit": 3},
                )
                if it.status_code == 200:
                    for item in it.json().get("results") or []:
                        art = item.get("artworkUrl100") or item.get("artworkUrl60") or ""
                        if art:
                            art_url = art.replace("100x100bb", "600x600bb").replace("60x60bb", "600x600bb")
                            raw = await _download_valid_cover(client, art_url)
                            if raw:
                                dest.write_bytes(raw)
                                return (
                                    dest,
                                    extract_palette_from_bytes(raw),
                                    f"/api/books/{book_id}/cover-image?kind=publisher",
                                )
            except Exception:
                pass

        # Tier 4: Google Books API fallback
        try:
            q = f"intitle:{clean_title}+inauthor:{author}"
            gb = await client.get(
                "https://www.googleapis.com/books/v1/volumes",
                params={"q": q, "maxResults": 2},
            )
            if gb.status_code == 200:
                for item in gb.json().get("items") or []:
                    links = item.get("volumeInfo", {}).get("imageLinks", {})
                    thumb = links.get("large") or links.get("medium") or links.get("thumbnail")
                    if thumb:
                        thumb = thumb.replace("http://", "https://")
                        raw = await _download_valid_cover(client, thumb)
                        if raw:
                            dest.write_bytes(raw)
                            return (
                                dest,
                                extract_palette_from_bytes(raw),
                                f"/api/books/{book_id}/cover-image?kind=publisher",
                            )
        except Exception:
            pass

    return None, None, None


def resolve_local_cover_file(book_row: dict) -> Path | None:
    mode = book_row.get("coverMode") or "studio"
    book_id = book_row["id"]
    if mode == "custom":
        path = get_cached_cover_path(book_id, "custom")
        return path if path.exists() else None
    if mode == "publisher":
        path = get_cached_cover_path(book_id, "publisher")
        return path if path.exists() else None
    return None


class CoverFetchJobManager:
    def __init__(self) -> None:
        self._running = False
        self._total = 0
        self._completed = 0
        self._found = 0
        self._task: asyncio.Task[None] | None = None

    def get_status(self) -> dict[str, Any]:
        return {
            "running": self._running,
            "total": self._total,
            "completed": self._completed,
            "found": self._found,
        }

    def start_bulk_fetch(self, book_ids: list[str] | None = None) -> dict[str, Any]:
        if self._running and self._task and not self._task.done():
            return self.get_status()

        with db_session() as conn:
            if book_ids:
                placeholders = ",".join("?" for _ in book_ids)
                rows = conn.execute(
                    f"SELECT id, isbn, title, author, cover_mode, publisher_cover_url, custom_cover_path FROM books WHERE id IN ({placeholders})",
                    book_ids,
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT id, isbn, title, author, cover_mode, publisher_cover_url, custom_cover_path FROM books"
                ).fetchall()

        targets = []
        for r in rows:
            if r["custom_cover_path"]:
                continue
            cached = get_cached_cover_path(r["id"], "publisher")
            if cached.exists() and cached.stat().st_size > 1200:
                local_url = f"/api/books/{r['id']}/cover-image?kind=publisher"
                if r["cover_mode"] != "publisher" or r["publisher_cover_url"] != local_url:
                    palette = extract_palette_from_bytes(cached.read_bytes())
                    with db_session() as conn:
                        if palette:
                            conn.execute(
                                """
                                UPDATE books
                                SET cover_mode = 'publisher',
                                    publisher_cover_url = ?,
                                    palette_swatches_json = ?,
                                    spine_color = ?
                                WHERE id = ?
                                """,
                                (local_url, json.dumps(palette), palette[0], r["id"]),
                            )
                        else:
                            conn.execute(
                                "UPDATE books SET cover_mode = 'publisher', publisher_cover_url = ? WHERE id = ?",
                                (local_url, r["id"]),
                            )
                continue
            targets.append(
                {
                    "id": r["id"],
                    "isbn": r["isbn"] or "",
                    "title": r["title"] or "",
                    "author": r["author"] or "",
                    "publisher_cover_url": r["publisher_cover_url"] or "",
                }
            )

        if not targets:
            self._running = False
            self._total = 0
            self._completed = 0
            self._found = 0
            return self.get_status()

        self._running = True
        self._total = len(targets)
        self._completed = 0
        self._found = 0
        try:
            loop = asyncio.get_running_loop()
            self._task = loop.create_task(self._run_batch(targets))
        except RuntimeError:
            import threading

            threading.Thread(
                target=lambda: asyncio.run(self._run_batch(targets)),
                daemon=True,
            ).start()
        return self.get_status()

    async def _run_batch(self, targets: list[dict[str, str]]) -> None:
        sem = asyncio.Semaphore(5)

        async def _worker(item: dict[str, str]) -> None:
            async with sem:
                try:
                    dest, palette, local_url = await fetch_and_cache_publisher_cover(
                        item["id"],
                        item["isbn"],
                        item["title"],
                        item["author"],
                        publisher_cover_url=item.get("publisher_cover_url") or None,
                    )
                    if dest and local_url:
                        with db_session() as conn:
                            if palette:
                                conn.execute(
                                    """
                                    UPDATE books
                                    SET cover_mode = 'publisher',
                                        publisher_cover_url = ?,
                                        palette_swatches_json = ?,
                                        spine_color = ?
                                    WHERE id = ?
                                    """,
                                    (local_url, json.dumps(palette), palette[0], item["id"]),
                                )
                            else:
                                conn.execute(
                                    """
                                    UPDATE books
                                    SET cover_mode = 'publisher', publisher_cover_url = ?
                                    WHERE id = ?
                                    """,
                                    (local_url, item["id"]),
                                )
                        self._found += 1
                except Exception:
                    pass
                finally:
                    self._completed += 1

        try:
            await asyncio.gather(*(_worker(t) for t in targets))
        finally:
            self._running = False


cover_fetch_manager = CoverFetchJobManager()
