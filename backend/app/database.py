from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Iterator

from . import config
from .config import COVERS_DIR, DB_PATH, SPOOL_DIR, ensure_data_dirs

SEED_BOOKS_DATA = [
    {
        "id": "bk-01",
        "title": "Piranesi",
        "author": "Susanna Clarke",
        "pageCount": 245,
        "thicknessTier": "thin",
        "spineStyle": "classic-serif",
        "spineColor": "#2B4240",
        "paletteSwatches": ["#2B4240", "#5E7C76", "#D9C8A9", "#8B5A3C"],
        "coverAccent": "#EADBC0",
        "coverPattern": "arch",
        "coverMode": "studio",
        "status": "shelved",
        "rating": 5.0,
        "finishDate": "2026-10-18",
        "finishYear": 2026,
        "isKindleUnlimited": False,
        "genre": "Fantasy",
        "isbn": "9781635575637",
        "goodreadsUrl": "https://www.goodreads.com/book/show/50202953-piranesi",
        "goodreadsReview": "Pure quiet magic. Wandering the endless marble halls with the tides felt like stepping inside an ivory daydream.",
        "quotes": [
            {"id": "q-01", "text": "The Beauty of the House is immeasurable; its Kindness infinite.", "createdAt": "2026-10-18"},
            {"id": "q-02", "text": "Read this curled up during an October rainstorm with cinnamon tea.", "createdAt": "2026-10-19"},
        ],
        "shelfLocation": "2026 Top Ledge",
        "nfcTagId": "007",
        "printedAt": "2026-10-19T19:10:00Z",
        "shelfOrder": 1,
    },
    {
        "id": "bk-02",
        "title": "The Midnight Library",
        "author": "Matt Haig",
        "pageCount": 304,
        "thicknessTier": "standard",
        "spineStyle": "modern-bold",
        "spineColor": "#1E2D40",
        "paletteSwatches": ["#1E2D40", "#385A7C", "#E4C37A", "#B85D3B"],
        "coverAccent": "#F0D794",
        "coverPattern": "celestial",
        "coverMode": "studio",
        "status": "shelved",
        "rating": 4.5,
        "finishDate": "2026-09-29",
        "finishYear": 2026,
        "isKindleUnlimited": False,
        "genre": "Contemporary Fiction",
        "isbn": "9780525559474",
        "goodreadsUrl": "https://www.goodreads.com/book/show/52578297-the-midnight-library",
        "goodreadsReview": "Made me hug my own quiet life a little tighter afterward. Loved the warmth beneath the melancholy.",
        "quotes": [{"id": "q-03", "text": "Never underestimate the big importance of small things.", "createdAt": "2026-09-29"}],
        "shelfLocation": "2026 Top Ledge",
        "nfcTagId": "002",
        "printedAt": "2026-09-30T14:20:00Z",
        "shelfOrder": 2,
    },
    {
        "id": "bk-03",
        "title": "The Housemaid",
        "author": "Freida McFadden",
        "pageCount": 336,
        "thicknessTier": "standard",
        "spineStyle": "modern-bold",
        "spineColor": "#8B3A2B",
        "paletteSwatches": ["#8B3A2B", "#C96F4B", "#F2DFCE", "#2A1D1B"],
        "coverAccent": "#F5E6D3",
        "coverPattern": "editorial",
        "coverMode": "studio",
        "status": "shelved",
        "rating": 4.5,
        "finishDate": "2026-09-12",
        "finishYear": 2026,
        "isKindleUnlimited": True,
        "genre": "Thriller",
        "isbn": "9781538742570",
        "goodreadsUrl": "https://www.goodreads.com/book/show/60556912-the-housemaid",
        "goodreadsReview": "Finished in two sittings on Kindle Unlimited! Did not see that twist coming in the attic.",
        "quotes": [{"id": "q-04", "text": "Weekend page-turner—kept me awake past 1 AM!", "createdAt": "2026-09-12"}],
        "shelfLocation": "2026 Top Ledge",
        "nfcTagId": "003",
        "printedAt": "2026-09-14T11:00:00Z",
        "shelfOrder": 3,
    },
    {
        "id": "bk-04",
        "title": "Fourth Wing",
        "author": "Rebecca Yarros",
        "pageCount": 528,
        "thicknessTier": "brick",
        "spineStyle": "classic-serif",
        "spineColor": "#26211F",
        "paletteSwatches": ["#26211F", "#8E5A2B", "#D9B166", "#5A3A28"],
        "coverAccent": "#E7C87D",
        "coverPattern": "emblem",
        "coverMode": "studio",
        "status": "shelved",
        "rating": 5.0,
        "finishDate": "2026-08-22",
        "finishYear": 2026,
        "isKindleUnlimited": True,
        "genre": "Fantasy",
        "isbn": "9781649374042",
        "goodreadsUrl": "https://www.goodreads.com/book/show/61431922-fourth-wing",
        "goodreadsReview": "Total adrenaline rush. Tairn and Andarna stole every single scene.",
        "quotes": [{"id": "q-05", "text": "A dragon without its rider is a tragedy. A rider without their dragon is dead.", "createdAt": "2026-08-22"}],
        "shelfLocation": "2026 Top Ledge",
        "nfcTagId": "004",
        "printedAt": "2026-08-24T17:45:00Z",
        "shelfOrder": 4,
    },
    {
        "id": "bk-05",
        "title": "Book Lovers",
        "author": "Emily Henry",
        "pageCount": 384,
        "thicknessTier": "standard",
        "spineStyle": "minimalist-clean",
        "spineColor": "#D67B5A",
        "paletteSwatches": ["#D67B5A", "#F1C5A8", "#3F5D50", "#FFF6EA"],
        "coverAccent": "#FFF8EE",
        "coverPattern": "botanical",
        "coverMode": "studio",
        "status": "shelved",
        "rating": 4.5,
        "finishDate": "2026-07-19",
        "finishYear": 2026,
        "isKindleUnlimited": False,
        "genre": "Romance",
        "isbn": "9780593334836",
        "goodreadsUrl": "https://www.goodreads.com/book/show/58690308-book-lovers",
        "goodreadsReview": "Nora and Charlie’s banter is unmatched. A love letter to small-town bookshops and sisters.",
        "quotes": [],
        "shelfLocation": "2026 Top Ledge",
        "nfcTagId": "005",
        "printedAt": "2026-07-21T16:15:00Z",
        "shelfOrder": 5,
    },
    {
        "id": "bk-06",
        "title": "Legends & Lattes",
        "author": "Travis Baldree",
        "pageCount": 318,
        "thicknessTier": "standard",
        "spineStyle": "classic-serif",
        "spineColor": "#6E4C36",
        "paletteSwatches": ["#6E4C36", "#B37A4C", "#EAD9BF", "#4E624F"],
        "coverAccent": "#F5E7CE",
        "coverPattern": "botanical",
        "coverMode": "studio",
        "status": "shelved",
        "rating": 5.0,
        "finishDate": "2026-06-14",
        "finishYear": 2026,
        "isKindleUnlimited": False,
        "genre": "Cozy Fantasy",
        "isbn": "9781250886088",
        "goodreadsUrl": "https://www.goodreads.com/book/show/61242426-legends-lattes",
        "goodreadsReview": "Warm cinnamon rolls in book form. Zero stress, pure cozy café comfort.",
        "quotes": [],
        "shelfLocation": "2026 Top Ledge",
        "nfcTagId": "006",
        "printedAt": "2026-06-15T10:30:00Z",
        "shelfOrder": 6,
    },
    {
        "id": "bk-07",
        "title": "Project Hail Mary",
        "author": "Andy Weir",
        "pageCount": 496,
        "thicknessTier": "brick",
        "spineStyle": "modern-bold",
        "spineColor": "#35495E",
        "paletteSwatches": ["#35495E", "#D8834B", "#EAE1D0", "#1E2833"],
        "coverAccent": "#F2E5CE",
        "coverPattern": "celestial",
        "coverMode": "studio",
        "status": "shelved",
        "rating": 5.0,
        "finishDate": "2026-05-03",
        "finishYear": 2026,
        "isKindleUnlimited": False,
        "genre": "Sci-Fi",
        "isbn": "9780593135204",
        "goodreadsUrl": "https://www.goodreads.com/book/show/54493401-project-hail-mary",
        "goodreadsReview": "Amaze! Rocky is one of the best fictional friendships ever written.",
        "quotes": [{"id": "q-06", "text": "Fist my bump!", "createdAt": "2026-05-03"}],
        "shelfLocation": "2026 Second Ledge",
        "nfcTagId": "008",
        "printedAt": "2026-05-05T20:00:00Z",
        "shelfOrder": 7,
    },
    {
        "id": "bk-08",
        "title": "A Psalm for the Wild-Built",
        "author": "Becky Chambers",
        "pageCount": 160,
        "thicknessTier": "thin",
        "spineStyle": "minimalist-clean",
        "spineColor": "#5B7358",
        "paletteSwatches": ["#5B7358", "#90A882", "#F0E6CE", "#8F6242"],
        "coverAccent": "#F4ECDA",
        "coverPattern": "botanical",
        "coverMode": "studio",
        "status": "shelved",
        "rating": 4.5,
        "finishDate": "2026-04-08",
        "finishYear": 2026,
        "isKindleUnlimited": False,
        "genre": "Sci-Fi",
        "isbn": "9781250236210",
        "goodreadsUrl": "https://www.goodreads.com/book/show/40864002-a-psalm-for-the-wild-built",
        "goodreadsReview": "A gentle cup of tea for the soul. Tiny book, huge heart.",
        "quotes": [],
        "shelfLocation": "2026 Second Ledge",
        "nfcTagId": "009",
        "printedAt": "2026-04-09T13:15:00Z",
        "shelfOrder": 8,
    },
    {
        "id": "bk-09",
        "title": "The Spellshop",
        "author": "Sarah Beth Durst",
        "pageCount": 384,
        "thicknessTier": "standard",
        "spineStyle": "classic-serif",
        "spineColor": "#48686B",
        "paletteSwatches": ["#48686B", "#C9895B", "#EFE2C9", "#2F4649"],
        "coverAccent": "#F5E7CE",
        "coverPattern": "botanical",
        "coverMode": "studio",
        "status": "printed",
        "rating": 5.0,
        "finishDate": "2026-11-23",
        "finishYear": 2026,
        "isKindleUnlimited": True,
        "genre": "Cozy Fantasy",
        "isbn": "9781250333971",
        "goodreadsUrl": "https://www.goodreads.com/book/show/199269577-the-spellshop",
        "goodreadsReview": "Talking spider plants, blackberry jam, and island magic. Instant 5 stars.",
        "quotes": [{"id": "q-07", "text": "Every shelf holds a small mercy if you know where to reach.", "createdAt": "2026-11-23"}],
        "shelfLocation": "Waiting to Pair",
        "nfcTagId": None,
        "printedAt": "2026-11-25T15:30:00Z",
        "shelfOrder": 9,
    },
    {
        "id": "bk-10",
        "title": "Never Lie",
        "author": "Freida McFadden",
        "pageCount": 288,
        "thicknessTier": "standard",
        "spineStyle": "modern-bold",
        "spineColor": "#36323B",
        "paletteSwatches": ["#36323B", "#A3483A", "#E7D8C9", "#675D6E"],
        "coverAccent": "#F2E5D7",
        "coverPattern": "editorial",
        "coverMode": "studio",
        "status": "printed",
        "rating": 4.0,
        "finishDate": "2026-11-16",
        "finishYear": 2026,
        "isKindleUnlimited": True,
        "genre": "Thriller",
        "isbn": "9781464221361",
        "goodreadsUrl": "https://www.goodreads.com/book/show/62080187-never-lie",
        "goodreadsReview": "Snowed-in manor cassette tapes—eerie and compulsive KU thriller.",
        "quotes": [],
        "shelfLocation": "Waiting to Pair",
        "nfcTagId": None,
        "printedAt": "2026-11-25T15:30:00Z",
        "shelfOrder": 10,
    },
    {
        "id": "bk-11",
        "title": "Yours Truly",
        "author": "Abby Jimenez",
        "pageCount": 416,
        "thicknessTier": "standard",
        "spineStyle": "minimalist-clean",
        "spineColor": "#C57D6D",
        "paletteSwatches": ["#C57D6D", "#5F7768", "#F6E7D4", "#8A4E43"],
        "coverAccent": "#FAF0E2",
        "coverPattern": "waves",
        "coverMode": "studio",
        "status": "queued",
        "rating": 4.5,
        "finishDate": "2026-11-09",
        "finishYear": 2026,
        "isKindleUnlimited": False,
        "genre": "Romance",
        "isbn": "9781538704394",
        "goodreadsUrl": "https://www.goodreads.com/book/show/61918816-yours-truly",
        "goodreadsReview": "Jacob Maddox writing letters is peak soft romance.",
        "quotes": [],
        "shelfLocation": "Print Queue",
        "nfcTagId": None,
        "printedAt": "2026-11-20T18:00:00Z",
        "shelfOrder": 11,
    },
    {
        "id": "bk-12",
        "title": "Things We Never Got Over",
        "author": "Lucy Score",
        "pageCount": 572,
        "thicknessTier": "brick",
        "spineStyle": "modern-bold",
        "spineColor": "#4A607A",
        "paletteSwatches": ["#4A607A", "#D6895E", "#F2E6D5", "#2E3C4E"],
        "coverAccent": "#F8EFE0",
        "coverPattern": "arch",
        "coverMode": "studio",
        "status": "queued",
        "rating": 4.0,
        "finishDate": "2026-10-30",
        "finishYear": 2026,
        "isKindleUnlimited": True,
        "genre": "Romance",
        "isbn": "9781728276113",
        "goodreadsUrl": "https://www.goodreads.com/book/show/60060431-things-we-never-got-over",
        "goodreadsReview": "Chunky small-town comfort read on KU. Knox grew on me fast!",
        "quotes": [],
        "shelfLocation": "Print Queue",
        "nfcTagId": None,
        "printedAt": "2026-11-18T12:00:00Z",
        "shelfOrder": 12,
    },
    {
        "id": "bk-13",
        "title": "The Night Circus",
        "author": "Erin Morgenstern",
        "pageCount": 516,
        "thicknessTier": "brick",
        "spineStyle": "classic-serif",
        "spineColor": "#221E1D",
        "paletteSwatches": ["#221E1D", "#A63A2B", "#F0E6D6", "#72655C"],
        "coverAccent": "#F5EDE0",
        "coverPattern": "celestial",
        "coverMode": "studio",
        "status": "shelved",
        "rating": 5.0,
        "finishDate": "2025-11-21",
        "finishYear": 2025,
        "isKindleUnlimited": False,
        "genre": "Fantasy",
        "isbn": "9780307744432",
        "goodreadsUrl": "https://www.goodreads.com/book/show/9361589-the-night-circus",
        "goodreadsReview": "The circus arrives without warning. Lush, sensory, unforgettable.",
        "quotes": [{"id": "q-08", "text": "Secrets have power. And that power diminishes when they are shared.", "createdAt": "2025-11-21"}],
        "shelfLocation": "2025 Archive Ledge",
        "nfcTagId": "010",
        "printedAt": "2025-11-23T19:00:00Z",
        "shelfOrder": 13,
    },
    {
        "id": "bk-14",
        "title": "Before the Coffee Gets Cold",
        "author": "Toshikazu Kawaguchi",
        "pageCount": 213,
        "thicknessTier": "thin",
        "spineStyle": "classic-serif",
        "spineColor": "#DFD2BD",
        "paletteSwatches": ["#DFD2BD", "#8C5E3C", "#3A322C", "#B85D3B"],
        "coverAccent": "#322923",
        "coverPattern": "editorial",
        "coverMode": "studio",
        "status": "shelved",
        "rating": 4.5,
        "finishDate": "2025-09-14",
        "finishYear": 2025,
        "isKindleUnlimited": False,
        "genre": "Magical Realism",
        "isbn": "9781335430991",
        "goodreadsUrl": "https://www.goodreads.com/book/show/44421460-before-the-coffee-gets-cold",
        "goodreadsReview": "Quietly devastating in the best way. Keep tissues nearby for the last chapter.",
        "quotes": [],
        "shelfLocation": "2025 Archive Ledge",
        "nfcTagId": "011",
        "printedAt": "2025-09-16T15:00:00Z",
        "shelfOrder": 14,
    },
    {
        "id": "bk-15",
        "title": "Verity",
        "author": "Colleen Hoover",
        "pageCount": 336,
        "thicknessTier": "standard",
        "spineStyle": "modern-bold",
        "spineColor": "#5B6B5C",
        "paletteSwatches": ["#5B6B5C", "#9C4D3B", "#EFE3D1", "#2B332C"],
        "coverAccent": "#F3EAE0",
        "coverPattern": "emblem",
        "coverMode": "studio",
        "status": "shelved",
        "rating": 3.5,
        "finishDate": "2025-06-02",
        "finishYear": 2025,
        "isKindleUnlimited": True,
        "genre": "Thriller",
        "isbn": "9781538724736",
        "goodreadsUrl": "https://www.goodreads.com/book/show/59344312-verity",
        "goodreadsReview": "Wild, unhinged, and impossible to put down. Team Letter or Team Manuscript?",
        "quotes": [],
        "shelfLocation": "2025 Archive Ledge",
        "nfcTagId": "012",
        "printedAt": "2025-06-05T11:30:00Z",
        "shelfOrder": 15,
    },
    {
        "id": "bk-16",
        "title": "The Very Secret Society of Irregular Witches",
        "author": "Sangu Mandanna",
        "pageCount": 336,
        "thicknessTier": "thin",
        "spineStyle": "classic-serif",
        "spineColor": "#764B5E",
        "paletteSwatches": ["#764B5E", "#D38A5C", "#F2E5CE", "#445C50"],
        "coverAccent": "#F6EBD8",
        "coverPattern": "botanical",
        "coverMode": "studio",
        "status": "shelved",
        "rating": 5.0,
        "finishDate": "2025-03-19",
        "finishYear": 2025,
        "isKindleUnlimited": True,
        "genre": "Cozy Fantasy",
        "isbn": "9780593439357",
        "goodreadsUrl": "https://www.goodreads.com/book/show/60018635-the-very-secret-society-of-irregular-witches",
        "goodreadsReview": "Found family perfection at Nowhere House. Like wrapping up in a quilted blanket.",
        "quotes": [],
        "shelfLocation": "2025 Archive Ledge",
        "nfcTagId": "001",
        "printedAt": "2025-03-21T16:40:00Z",
        "shelfOrder": 16,
    },
]

DEFAULT_ADMIN_CONFIG = {
    "a1MiniIp": "192.168.1.44",
    "a1MiniAccessCode": "84920173",
    "a1MiniSerial": "0309BA481200491",
    "p1sIp": "192.168.1.48",
    "p1sAccessCode": "51903382",
    "p1sSerial": "01P00A391800712",
    "cupsPrinterName": "Canon_PIXMA_Craft_Inkjet",
    "inkjetIp": "",
    "nfcPoolTotal": 100,
    "nfcPoolPaired": 12,
    "bookSizeMode": "dimensional",
    "nfcEnabled": True,
    "defaultBackCoverStyle": "quote",
    "wrapBleedEnabled": False,
    "wrapBleedMm": 0.0,
    "printQuality": "best",
    "labelFinish": "plain",
    "plsTopMarginMm": 6.35,
    "plsLeftMarginMm": 30.16,
    "plsColGapMm": 3.18,
    "plsRowGapMm": 3.18,
    "configured3dPrinters": [],
}


def get_connection() -> sqlite3.Connection:
    ensure_data_dirs()
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


@contextmanager
def db_session() -> Iterator[sqlite3.Connection]:
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def _seed_starter_books(conn: sqlite3.Connection) -> None:
    now_iso = datetime.now(timezone.utc).isoformat()
    for b in SEED_BOOKS_DATA:
        pub_url = (
            f"https://covers.openlibrary.org/b/isbn/{b['isbn']}-L.jpg?default=false"
            if b["isbn"]
            else None
        )
        conn.execute(
            """
            INSERT INTO books (
                id, title, author, page_count, thickness_tier, spine_style,
                spine_color, palette_swatches_json, cover_accent, cover_pattern,
                cover_mode, publisher_cover_url, custom_cover_path, status,
                rating, finish_date, finish_year, is_kindle_unlimited,
                genre, isbn, goodreads_url, goodreads_review, shelf_location,
                nfc_tag_id, printed_at, shelf_order, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                b["id"],
                b["title"],
                b["author"],
                b["pageCount"],
                b["thicknessTier"],
                b["spineStyle"],
                b["spineColor"],
                json.dumps(b["paletteSwatches"]),
                b["coverAccent"],
                b["coverPattern"],
                b["coverMode"],
                pub_url,
                None,
                b["status"],
                b["rating"],
                b["finishDate"],
                b["finishYear"],
                1 if b["isKindleUnlimited"] else 0,
                b["genre"],
                b["isbn"],
                b["goodreadsUrl"],
                b["goodreadsReview"],
                b["shelfLocation"],
                b["nfcTagId"],
                b["printedAt"],
                b["shelfOrder"],
                now_iso,
            ),
        )
        for q in b["quotes"]:
            conn.execute(
                "INSERT INTO book_quotes (id, book_id, text, created_at) VALUES (?, ?, ?, ?)",
                (q["id"], b["id"], q["text"], q["createdAt"]),
            )
        if b["nfcTagId"]:
            conn.execute(
                "INSERT OR REPLACE INTO nfc_tags (tag_id, book_id, claimed_at) VALUES (?, ?, ?)",
                (b["nfcTagId"], b["id"], now_iso),
            )


def reset_library(mode: str = "empty") -> int:
    ensure_data_dirs()
    with db_session() as conn:
        conn.execute("DELETE FROM book_quotes")
        conn.execute("DELETE FROM nfc_tags")
        conn.execute("DELETE FROM print_jobs")
        conn.execute("DELETE FROM books")
        conn.execute(
            "INSERT OR REPLACE INTO studio_settings (key, value_json) VALUES ('used_slots', '[]')"
        )
        conn.execute(
            "INSERT OR REPLACE INTO studio_settings (key, value_json) VALUES ('library_initialized', 'true')"
        )
        if mode == "starter":
            _seed_starter_books(conn)
        count = int(conn.execute("SELECT COUNT(*) FROM books").fetchone()[0])

    for folder in (COVERS_DIR, SPOOL_DIR):
        if folder.exists():
            for child in folder.iterdir():
                if child.is_file():
                    try:
                        child.unlink(missing_ok=True)
                    except Exception:
                        pass

    return count


def init_db() -> None:
    with db_session() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS books (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                author TEXT NOT NULL,
                page_count INTEGER NOT NULL DEFAULT 320,
                thickness_tier TEXT NOT NULL DEFAULT 'standard',
                spine_style TEXT NOT NULL DEFAULT 'classic-serif',
                spine_layout TEXT NOT NULL DEFAULT 'fit',
                spine_color TEXT NOT NULL DEFAULT '#2B4240',
                palette_swatches_json TEXT NOT NULL,
                cover_accent TEXT NOT NULL DEFAULT '#EADBC0',
                cover_pattern TEXT NOT NULL DEFAULT 'editorial',
                cover_mode TEXT NOT NULL DEFAULT 'studio',
                publisher_cover_url TEXT,
                custom_cover_path TEXT,
                status TEXT NOT NULL DEFAULT 'queued',
                rating REAL NOT NULL DEFAULT 4.5,
                finish_date TEXT NOT NULL,
                finish_year INTEGER NOT NULL,
                is_kindle_unlimited INTEGER NOT NULL DEFAULT 0,
                genre TEXT NOT NULL DEFAULT 'Fiction',
                isbn TEXT NOT NULL DEFAULT '',
                goodreads_url TEXT NOT NULL DEFAULT '',
                goodreads_review TEXT NOT NULL DEFAULT '',
                shelf_location TEXT NOT NULL DEFAULT 'Print Queue',
                nfc_tag_id TEXT,
                printed_at TEXT,
                shelf_order INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                back_cover_style TEXT,
                back_cover_text TEXT
            );

            CREATE TABLE IF NOT EXISTS book_quotes (
                id TEXT PRIMARY KEY,
                book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
                text TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS nfc_tags (
                tag_id TEXT PRIMARY KEY,
                book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
                claimed_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS studio_settings (
                key TEXT PRIMARY KEY,
                value_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS print_jobs (
                job_id TEXT PRIMARY KEY,
                mode TEXT NOT NULL,
                book_ids_json TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )

        existing_cols = {
            r[1] for r in conn.execute("PRAGMA table_info(books)").fetchall()
        }
        if "spine_layout" not in existing_cols:
            conn.execute(
                "ALTER TABLE books ADD COLUMN spine_layout TEXT NOT NULL DEFAULT 'fit'"
            )
        if "back_cover_style" not in existing_cols:
            conn.execute("ALTER TABLE books ADD COLUMN back_cover_style TEXT")
        if "back_cover_text" not in existing_cols:
            conn.execute("ALTER TABLE books ADD COLUMN back_cover_text TEXT")

        init_row = conn.execute(
            "SELECT value_json FROM studio_settings WHERE key = 'library_initialized'"
        ).fetchone()
        library_initialized = bool(json.loads(init_row[0])) if init_row else False

        existing_count = conn.execute("SELECT COUNT(*) FROM books").fetchone()[0]
        if existing_count == 0 and not library_initialized and config.SEED_DEMO_BOOKS:
            _seed_starter_books(conn)

        defaults = {
            "used_slots": [0, 1] if (existing_count > 0 or config.SEED_DEMO_BOOKS) else [],
            "sheet_mode": "avery-94237",
            "admin_config": DEFAULT_ADMIN_CONFIG,
            "library_initialized": True,
        }
        for key, val in defaults.items():
            conn.execute(
                "INSERT OR IGNORE INTO studio_settings (key, value_json) VALUES (?, ?)",
                (key, json.dumps(val)),
            )


def row_to_book_dict(conn: sqlite3.Connection, row: sqlite3.Row) -> dict:
    quotes_rows = conn.execute(
        "SELECT id, text, created_at FROM book_quotes WHERE book_id = ? ORDER BY rowid ASC",
        (row["id"],),
    ).fetchall()
    quotes = [
        {"id": q["id"], "text": q["text"], "createdAt": q["created_at"]}
        for q in quotes_rows
    ]

    cover_mode = row["cover_mode"] or "studio"
    custom_url = None
    if row["custom_cover_path"]:
        custom_url = f"/api/books/{row['id']}/cover-image?kind=custom&v={abs(hash(row['custom_cover_path'])) % 100000}"

    pub_url = row["publisher_cover_url"]
    if cover_mode == "publisher" and not pub_url and row["isbn"]:
        pub_url = f"https://covers.openlibrary.org/b/isbn/{row['isbn']}-L.jpg?default=false"

    return {
        "id": row["id"],
        "title": row["title"],
        "author": row["author"],
        "pageCount": row["page_count"],
        "thicknessTier": row["thickness_tier"],
        "spineStyle": row["spine_style"],
        "spineLayout": row["spine_layout"] if "spine_layout" in row.keys() and row["spine_layout"] else "fit",
        "spineColor": row["spine_color"],
        "paletteSwatches": json.loads(row["palette_swatches_json"]),
        "coverAccent": row["cover_accent"],
        "coverPattern": row["cover_pattern"],
        "coverMode": cover_mode,
        "publisherCoverUrl": pub_url,
        "customCoverUrl": custom_url,
        "status": row["status"],
        "rating": float(row["rating"]),
        "finishDate": row["finish_date"],
        "finishYear": int(row["finish_year"]),
        "isKindleUnlimited": bool(row["is_kindle_unlimited"]),
        "genre": row["genre"],
        "isbn": row["isbn"],
        "goodreadsUrl": row["goodreads_url"],
        "goodreadsReview": row["goodreads_review"],
        "quotes": quotes,
        "shelfLocation": row["shelf_location"],
        "nfcTagId": row["nfc_tag_id"],
        "printedAt": row["printed_at"],
        "shelfOrder": int(row["shelf_order"]),
        "backCoverStyle": row["back_cover_style"] if "back_cover_style" in row.keys() else None,
        "backCoverText": row["back_cover_text"] if "back_cover_text" in row.keys() else None,
    }
