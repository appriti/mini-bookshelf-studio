from __future__ import annotations

import csv
import io
from typing import Any
from urllib.parse import quote_plus
import httpx

CURATED_FALLBACK_CATALOG = [
    {
        "tempId": "cat-1",
        "title": "Assistant to the Villain",
        "author": "Hannah Nicole Maehrer",
        "pageCount": 352,
        "genre": "Romantasy",
        "isbn": "9781649374172",
        "coverPattern": "emblem",
        "paletteSwatches": ["#3B4E44", "#B85D3B", "#E9D6B5", "#212C26"],
        "coverAccent": "#F4E6CC",
        "goodreadsUrl": "https://www.goodreads.com/book/show/123257687-assistant-to-the-villain",
    },
    {
        "tempId": "cat-2",
        "title": "Bride",
        "author": "Ali Hazelwood",
        "pageCount": 416,
        "genre": "Paranormal Romance",
        "isbn": "9780593550403",
        "coverPattern": "celestial",
        "paletteSwatches": ["#2F2536", "#8F4F5A", "#EAD5CA", "#594266"],
        "coverAccent": "#F5E4DA",
        "goodreadsUrl": "https://www.goodreads.com/book/show/181344829-bride",
    },
    {
        "tempId": "cat-3",
        "title": "Funny Story",
        "author": "Emily Henry",
        "pageCount": 400,
        "genre": "Romance",
        "isbn": "9780593441282",
        "coverPattern": "waves",
        "paletteSwatches": ["#3B6770", "#E0875E", "#F7EAD7", "#5E8A7D"],
        "coverAccent": "#FFF5E6",
        "goodreadsUrl": "https://www.goodreads.com/book/show/194802722-funny-story",
    },
    {
        "tempId": "cat-4",
        "title": "The God of the Woods",
        "author": "Liz Moore",
        "pageCount": 496,
        "genre": "Mystery Thriller",
        "isbn": "9780593418918",
        "coverPattern": "botanical",
        "paletteSwatches": ["#2A3C31", "#677C5E", "#E3D4B4", "#8A5236"],
        "coverAccent": "#EFE2C6",
        "goodreadsUrl": "https://www.goodreads.com/book/show/199798179-the-god-of-the-woods",
    },
    {
        "tempId": "cat-5",
        "title": "A Court of Thorns and Roses",
        "author": "Sarah J. Maas",
        "pageCount": 432,
        "genre": "Fantasy",
        "isbn": "9781635575569",
        "coverPattern": "botanical",
        "paletteSwatches": ["#9A3E36", "#D18258", "#F2DFCA", "#2D2120"],
        "coverAccent": "#F7E7D5",
        "goodreadsUrl": "https://www.goodreads.com/book/show/50659467-a-court-of-thorns-and-roses",
    },
    {
        "tempId": "cat-6",
        "title": "Small Things Like These",
        "author": "Claire Keegan",
        "pageCount": 128,
        "genre": "Literary Fiction",
        "isbn": "9780802158741",
        "coverPattern": "editorial",
        "paletteSwatches": ["#354454", "#7C93A6", "#EFE7D8", "#B66E4C"],
        "coverAccent": "#F5EDE0",
        "goodreadsUrl": "https://www.goodreads.com/book/show/58662236-small-things-like-these",
    },
]

PATTERNS = ["botanical", "celestial", "editorial", "arch", "waves", "emblem"]
PALETTES = [
    ["#2E4A44", "#B85D3B", "#EFE2C9", "#5E7261"],
    ["#36495E", "#D8834B", "#F0E4D0", "#1E2833"],
    ["#6F423B", "#C98A5B", "#F5E7CE", "#2D211F"],
    ["#48686B", "#C9895B", "#EFE2C9", "#2F4649"],
]


def infer_thickness_tier(page_count: int) -> str:
    if page_count < 250:
        return "thin"
    if page_count <= 450:
        return "standard"
    return "brick"


async def search_books_live(query: str) -> list[dict[str, Any]]:
    q = query.strip()
    if not q:
        return []

    remote_results: list[dict[str, Any]] = []
    seen_titles: set[str] = set()
    clean_q_digits = "".join(ch for ch in q if ch.isdigit() or ch.upper() == "X")
    is_isbn_query = len(clean_q_digits) in (10, 13) and clean_q_digits.isdigit()

    async with httpx.AsyncClient(timeout=5.5) as client:
        # 1. Open Library Search
        try:
            ol_params = (
                {
                    "isbn": clean_q_digits,
                    "limit": 4,
                    "fields": "key,title,author_name,isbn,number_of_pages_median,subject,cover_i",
                }
                if is_isbn_query
                else {
                    "q": q,
                    "limit": 8,
                    "fields": "key,title,author_name,isbn,number_of_pages_median,subject,cover_i",
                }
            )
            resp = await client.get("https://openlibrary.org/search.json", params=ol_params)
            if resp.status_code == 200:
                docs = resp.json().get("docs") or []
                for idx, doc in enumerate(docs):
                    title = doc.get("title")
                    authors = doc.get("author_name") or []
                    if not title or not authors:
                        continue
                    norm_key = f"{title.lower().strip()}::{authors[0].lower().strip()}"
                    if norm_key in seen_titles:
                        continue
                    seen_titles.add(norm_key)
                    isbns = [i for i in (doc.get("isbn") or []) if len(i) in (10, 13)]
                    isbn = clean_q_digits if is_isbn_query else next(
                        (i for i in isbns if len(i) == 13), isbns[0] if isbns else ""
                    )
                    pages = int(doc.get("number_of_pages_median") or 320)
                    subjects = doc.get("subject") or []
                    genre = subjects[0] if subjects else "Fiction"
                    cover_i = doc.get("cover_i")
                    cover_url = (
                        f"https://covers.openlibrary.org/b/id/{cover_i}-M.jpg?default=false"
                        if cover_i
                        else (
                            f"https://covers.openlibrary.org/b/isbn/{isbn}-M.jpg?default=false"
                            if isbn
                            else None
                        )
                    )
                    pal = PALETTES[idx % len(PALETTES)]
                    remote_results.append(
                        {
                            "tempId": f"ol-{idx}-{isbn or title[:6]}",
                            "title": title,
                            "author": authors[0],
                            "pageCount": max(110, pages),
                            "genre": str(genre)[:28],
                            "isbn": isbn,
                            "coverPattern": PATTERNS[idx % len(PATTERNS)],
                            "paletteSwatches": pal,
                            "coverAccent": pal[2],
                            "coverUrl": cover_url,
                            "goodreadsUrl": f"https://www.goodreads.com/search?q={quote_plus(title + ' ' + authors[0])}",
                        }
                    )
        except Exception:
            pass

        # 2. Google Books fallback / enrichment (especially reliable for ISBN scans & KU indies)
        if len(remote_results) < 4:
            try:
                gb_q = f"isbn:{clean_q_digits}" if is_isbn_query else q
                gb = await client.get(
                    "https://www.googleapis.com/books/v1/volumes",
                    params={"q": gb_q, "maxResults": 6},
                )
                if gb.status_code == 200:
                    for idx, item in enumerate(gb.json().get("items") or []):
                        info = item.get("volumeInfo") or {}
                        title = info.get("title")
                        authors = info.get("authors") or []
                        if not title or not authors:
                            continue
                        norm_key = f"{title.lower().strip()}::{authors[0].lower().strip()}"
                        if norm_key in seen_titles:
                            continue
                        seen_titles.add(norm_key)
                        ids = info.get("industryIdentifiers") or []
                        isbn13 = next(
                            (x.get("identifier", "") for x in ids if x.get("type") == "ISBN_13"),
                            "",
                        )
                        isbn10 = next(
                            (x.get("identifier", "") for x in ids if x.get("type") == "ISBN_10"),
                            "",
                        )
                        isbn = clean_q_digits if is_isbn_query else (isbn13 or isbn10)
                        pages = int(info.get("pageCount") or 320)
                        cats = info.get("categories") or []
                        genre = cats[0] if cats else "Fiction"
                        links = info.get("imageLinks") or {}
                        cover_url = (links.get("thumbnail") or links.get("smallThumbnail") or "").replace(
                            "http://", "https://"
                        ) or None
                        pal = PALETTES[(len(remote_results) + idx) % len(PALETTES)]
                        remote_results.append(
                            {
                                "tempId": f"gb-{idx}-{isbn or title[:6]}",
                                "title": title,
                                "author": authors[0],
                                "pageCount": max(110, pages),
                                "genre": str(genre)[:28],
                                "isbn": isbn,
                                "coverPattern": PATTERNS[(len(remote_results) + idx) % len(PATTERNS)],
                                "paletteSwatches": pal,
                                "coverAccent": pal[2],
                                "coverUrl": cover_url,
                                "goodreadsUrl": f"https://www.goodreads.com/search?q={quote_plus(title + ' ' + authors[0])}",
                            }
                        )
            except Exception:
                pass

    if remote_results:
        return remote_results[:8]

    return [
        {
            "tempId": f"custom-{abs(hash(q)) % 99999}",
            "title": q,
            "author": "Added by Hand",
            "pageCount": 328,
            "genre": "Fiction",
            "isbn": clean_q_digits if is_isbn_query else "",
            "coverPattern": "editorial",
            "paletteSwatches": ["#4B5E54", "#B85D3B", "#EFE3CE", "#29322D"],
            "coverAccent": "#F6EBD8",
            "goodreadsUrl": f"https://www.goodreads.com/search?q={quote_plus(q)}",
        }
    ]


def _clean_goodreads_isbn(raw: str) -> str:
    # Goodreads CSV wraps ISBNs as ="978..." to keep Excel from stripping leading zeros
    cleaned = raw.replace("=", "").replace('"', "").strip()
    return "".join(ch for ch in cleaned if ch.isdigit() or ch.upper() == "X")


def parse_goodreads_csv(csv_text: str, existing_books: list[dict]) -> dict[str, Any]:
    reader = csv.DictReader(io.StringIO(csv_text.strip()))
    if not reader.fieldnames:
        return {"added": 0, "updated": 0, "skipped": 0, "newDrafts": [], "duplicateTitles": []}

    new_drafts: list[dict[str, Any]] = []
    duplicate_titles: list[str] = []
    updated = 0

    for row_idx, raw_row in enumerate(reader):
        row = {(k or "").strip().lower(): (v or "").strip() for k, v in raw_row.items()}
        title = row.get("title", "")
        author = row.get("author", "") or row.get("author l-f", "")
        if not title:
            continue

        shelf = row.get("exclusive shelf", "read").lower()
        if shelf and shelf != "read":
            continue

        isbn13 = _clean_goodreads_isbn(row.get("isbn13", ""))
        isbn10 = _clean_goodreads_isbn(row.get("isbn", ""))
        isbn = isbn13 or isbn10
        norm_key = f"{title.lower()}::{author.lower()}"

        existing = next(
            (
                b
                for b in existing_books
                if (isbn and b.get("isbn") == isbn)
                or f"{b.get('title', '').lower().strip()}::{b.get('author', '').lower().strip()}" == norm_key
            ),
            None,
        )

        review = row.get("my review", "")
        if existing:
            duplicate_titles.append(title)
            if review and not existing.get("goodreadsReview"):
                updated += 1
            continue

        try:
            pages = max(120, int(row.get("number of pages") or 320))
        except ValueError:
            pages = 320

        try:
            rating = float(row.get("my rating") or 4.5)
        except ValueError:
            rating = 4.5
        if rating <= 0:
            rating = 4.5

        date_read = (row.get("date read") or row.get("date added") or "2026-11-20").replace("/", "-")
        if len(date_read) < 8:
            date_read = "2026-11-20"

        is_ku = "kindle unlimited" in review.lower() or "ku" in row.get("bookshelves", "").lower()
        pal = PALETTES[row_idx % len(PALETTES)]
        new_drafts.append(
            {
                "title": title,
                "author": author or "Unknown Author",
                "pageCount": pages,
                "genre": "Imported",
                "isbn": isbn,
                "coverMode": "publisher",
                "isKindleUnlimited": is_ku,
                "coverPattern": PATTERNS[row_idx % len(PATTERNS)],
                "paletteSwatches": pal,
                "coverAccent": pal[2],
                "goodreadsUrl": f"https://www.goodreads.com/search?q={quote_plus(title)}",
                "goodreadsReview": review,
                "rating": rating,
                "finishDate": date_read[:10],
            }
        )

    return {
        "added": len(new_drafts),
        "updated": updated,
        "skipped": max(0, len(duplicate_titles) - updated),
        "newDrafts": new_drafts,
        "duplicateTitles": duplicate_titles,
    }


async def parse_share_payload(title: str | None, text: str | None, url: str | None) -> dict[str, Any]:
    raw_title = (title or text or "Funny Story").strip()
    clean_title = (
        raw_title.replace("Just finished reading ", "")
        .replace("I just finished reading ", "")
        .split(" on Kindle")[0]
        .strip()
    )
    matches = await search_books_live(clean_title)
    best = matches[0]
    combined_text = f"{title or ''} {text or ''} {url or ''}".lower()
    is_ku = "kindle unlimited" in combined_text or "kindle" in combined_text
    return {
        "title": best["title"],
        "author": best["author"],
        "pageCount": best["pageCount"],
        "genre": best["genre"],
        "isbn": best["isbn"],
        "isKindleUnlimited": is_ku,
        "coverPattern": best["coverPattern"],
        "paletteSwatches": best["paletteSwatches"],
        "coverAccent": best["coverAccent"],
        "goodreadsUrl": url or best["goodreadsUrl"],
        "rating": 4.5,
        "finishDate": "2026-11-27",
    }
