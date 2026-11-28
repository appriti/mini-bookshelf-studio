from __future__ import annotations

import importlib
import io
import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("STUDIO_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("SIMULATE_HARDWARE", "true")

    import app.config as config
    import app.database as database
    import app.main as main

    importlib.reload(config)
    importlib.reload(database)
    importlib.reload(main)

    with TestClient(main.app) as c:
        yield c


def test_seeded_books_and_quotes(client: TestClient):
    resp = client.get("/api/books")
    assert resp.status_code == 200
    books = resp.json()
    assert len(books) == 16
    assert any(b["title"] == "Piranesi" and b["nfcTagId"] == "007" for b in books)

    quote_resp = client.post("/api/books/bk-01/quotes", json={"text": "Tides and statues."})
    assert quote_resp.status_code == 200
    assert any(q["text"] == "Tides and statues." for q in quote_resp.json()["quotes"])


def test_custom_cover_upload_and_palette_extraction(client: TestClient):
    img = Image.new("RGB", (120, 180), color=(31, 58, 95))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)

    resp = client.post(
        "/api/books/bk-09/cover",
        files={"file": ("custom.png", buf.getvalue(), "image/png")},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["coverMode"] == "custom"
    assert body["customCoverUrl"]
    assert len(body["paletteSwatches"]) == 4

    img_resp = client.get("/api/books/bk-09/cover-image?kind=custom")
    assert img_resp.status_code == 200
    assert img_resp.headers["content-type"].startswith("image/")


def test_goodreads_csv_dedup_including_excel_isbn(client: TestClient):
    csv_text = (
        'Book Id,Title,Author,ISBN13,My Rating,Number of Pages,Date Read,Exclusive Shelf,My Review\n'
        '50202953,"Piranesi","Susanna Clarke","=""9781635575637""",5,245,2026/10/18,read,"Pure quiet magic."\n'
        '194802722,"Funny Story","Emily Henry","=""9780593441282""",4.5,400,2026/11/24,read,"Warm banter."\n'
    )
    resp = client.post("/api/intake/goodreads-csv/preview", json={"csvText": csv_text})
    assert resp.status_code == 200
    data = resp.json()
    assert data["added"] == 1
    assert data["skipped"] == 1
    assert data["newDrafts"][0]["title"] == "Funny Story"


def test_300dpi_pdf_generation_all_modes_and_calibration(client: TestClient):
    for mode in ("avery-94237", "letter-10up", "4x6"):
        resp = client.post("/api/print/pdf", json={"bookIds": ["bk-09", "bk-10"], "mode": mode})
        assert resp.status_code == 200
        assert resp.headers["content-type"] == "application/pdf"
        assert resp.content.startswith(b"%PDF-")
        assert len(resp.content) > 1500

    calib = client.get("/api/print/calibration-pdf")
    assert calib.status_code == 200
    assert calib.content.startswith(b"%PDF-")


def test_nfc_claim_flow(client: TestClient):
    unclaimed = client.get("/api/nfc/042")
    assert unclaimed.status_code == 200
    assert unclaimed.json()["status"] == "unclaimed"

    claim = client.post("/api/nfc/042/claim", json={"bookId": "bk-09"})
    assert claim.status_code == 200
    assert claim.json()["status"] == "claimed"

    resolved = client.get("/api/nfc/042")
    assert resolved.json() == {"status": "claimed", "bookId": "bk-09"}

    book = client.get("/api/books/bk-09").json()
    assert book["status"] == "shelved"
    assert book["nfcTagId"] == "042"


def test_bambu_restock_safety_guard(client: TestClient):
    unsafe = client.post(
        "/api/workshop/restock",
        json={"printerId": "a1-mini", "plateId": "mixed-jar", "plateClearConfirmed": False},
    )
    assert unsafe.status_code == 400

    safe = client.post(
        "/api/workshop/restock",
        json={"printerId": "a1-mini", "plateId": "mixed-jar", "plateClearConfirmed": True},
    )
    assert safe.status_code == 200
    assert safe.json()["jobId"].startswith("bambu-")


def test_sheet_capacity_enforcement_on_inkjet_print(client: TestClient):
    # Initial sheet has 2 used slots [0, 1] out of 8 -> capacity is 6.
    # Sending 10 book IDs must print & mark ONLY 6 books, leaving the rest queued.
    all_ids = [b["id"] for b in client.get("/api/books").json()]
    resp = client.post(
        "/api/print/inkjet",
        json={"bookIds": all_ids[:10], "mode": "avery-94237"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["printedBookIds"]) == 6
    assert body["usedSlots"] == [0, 1, 2, 3, 4, 5, 6, 7]


def test_goodreads_import_destination_and_bulk_status(client: TestClient):
    csv_text = (
        'Book Id,Title,Author,ISBN13,My Rating,Number of Pages,Date Read,Exclusive Shelf,My Review\n'
        '999001,"Club Dead (Sookie Stackhouse, #3)","Charlaine Harris","",4,296,2011/06/10,read,""\n'
    )
    preview = client.post("/api/intake/goodreads-csv/preview", json={"csvText": csv_text}).json()
    assert preview["added"] == 1
    assert preview["newDrafts"][0]["isbn"] == ""
    assert preview["newDrafts"][0]["coverMode"] == "publisher"

    imported = client.post(
        "/api/intake/goodreads-csv/import",
        json={"drafts": preview["newDrafts"], "destination": "shelved"},
    )
    assert imported.status_code == 200
    book = imported.json()["books"][0]
    assert book["status"] == "shelved"

    bulk = client.post(
        "/api/books/bulk-status",
        json={"bookIds": [book["id"]], "status": "queued"},
    )
    assert bulk.status_code == 200
    assert client.get(f"/api/books/{book['id']}").json()["status"] == "queued"

    status_resp = client.get("/api/books/cover-fetch-status")
    assert status_resp.status_code == 200
    assert "running" in status_resp.json()

    del_resp = client.delete(f"/api/books/{book['id']}")
    assert del_resp.status_code == 200
    assert client.get(f"/api/books/{book['id']}").status_code == 404


def test_spine_layout_balanced_split_and_preferences(client: TestClient):
    from app.services.pdf_engine import split_title_balanced

    l1, l2 = split_title_balanced("The Very Secret Society of Irregular Witches")
    assert l1 == "The Very Secret Society"
    assert l2 == "of Irregular Witches"

    # Update book spineLayout to stacked
    patched = client.patch("/api/books/bk-16", json={"spineLayout": "stacked"})
    assert patched.status_code == 200
    assert patched.json()["spineLayout"] == "stacked"

    # Switch workshop preferences: standard-only + nfcEnabled=False
    cfg = client.get("/api/workshop/config").json()
    cfg["bookSizeMode"] = "standard-only"
    cfg["nfcEnabled"] = False
    saved_cfg = client.put("/api/workshop/config", json=cfg)
    assert saved_cfg.status_code == 200
    assert saved_cfg.json()["bookSizeMode"] == "standard-only"
    assert saved_cfg.json()["nfcEnabled"] is False

    # PDF generation in standard-only + stacked mode produces valid PDF
    pdf = client.post("/api/print/pdf", json={"bookIds": ["bk-16"], "mode": "avery-94237"})
    assert pdf.status_code == 200
    assert pdf.content.startswith(b"%PDF-")

    # Printing when nfcEnabled=False marks book directly as shelved
    ink = client.post("/api/print/inkjet", json={"bookIds": ["bk-11"], "mode": "avery-94237"})
    assert ink.status_code == 200
    assert client.get("/api/books/bk-11").json()["status"] == "shelved"


def test_inkjet_printer_discovery_and_env_relay(client: TestClient, monkeypatch: pytest.MonkeyPatch):
    import app.config as config

    monkeypatch.setattr(config, "CUPS_PRINTER_NAME", "EPSON_ET_3600")
    cfg = client.get("/api/workshop/config").json()
    assert cfg["cupsPrinterName"] == "EPSON_ET_3600"

    printers_resp = client.get("/api/workshop/inkjet-printers")
    assert printers_resp.status_code == 200
    body = printers_resp.json()
    assert "EPSON_ET_3600" in body["printers"]
    assert body["envPrinterName"] == "EPSON_ET_3600"


def test_back_cover_styles_and_custom_text(client: TestClient):
    from app.services.pdf_engine import _clean_back_genre, _resolve_back_cover

    assert _clean_back_genre("Imported") == ""
    assert _clean_back_genre("Cozy Fantasy") == "Cozy Fantasy"

    cfg = client.get("/api/workshop/config").json()
    assert cfg["defaultBackCoverStyle"] == "quote"

    for style in ("bookplate", "minimal", "quote"):
        cfg["defaultBackCoverStyle"] = style
        saved = client.put("/api/workshop/config", json=cfg)
        assert saved.status_code == 200
        assert saved.json()["defaultBackCoverStyle"] == style

    # Per-book style + custom back cover text override
    patched = client.patch(
        "/api/books/bk-11",
        json={"backCoverStyle": "minimal", "backCoverText": "Best autumn read."},
    )
    assert patched.status_code == 200
    assert patched.json()["backCoverStyle"] == "minimal"
    assert patched.json()["backCoverText"] == "Best autumn read."

    # Verify fallback to bookplate when a quote book has no text
    empty_book = {
        "id": "bk-empty",
        "genre": "Imported",
        "goodreadsReview": "",
        "quotes": [],
        "finishDate": "2026-10-18",
        "finishYear": 2026,
    }
    resolved_fallback = _resolve_back_cover(empty_book, "quote")
    assert resolved_fallback["resolved_style"] == "bookplate"
    assert resolved_fallback["used_bookplate_fallback"] is True
    assert resolved_fallback["genre_label"] == ""
    assert resolved_fallback["finish_label"] == "OCT 2026"

    # Generate PDF covering custom quote, bookplate, and minimal styles
    client.patch("/api/books/bk-10", json={"backCoverStyle": "bookplate"})
    client.patch("/api/books/bk-09", json={"backCoverStyle": "quote", "backCoverText": "Tea & magic."})
    pdf = client.post(
        "/api/print/pdf",
        json={"bookIds": ["bk-09", "bk-10", "bk-11"], "mode": "avery-94237"},
    )
    assert pdf.status_code == 200
    assert pdf.content.startswith(b"%PDF-")
    assert len(pdf.content) > 1500

    # Clearing style & note restores None
    reset = client.patch("/api/books/bk-11", json={"backCoverStyle": None, "backCoverText": ""})
    assert reset.status_code == 200
    assert reset.json()["backCoverStyle"] is None
    assert reset.json()["backCoverText"] is None


def test_failed_inkjet_print_keeps_sheet_and_books_intact(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    import app.config as config
    import app.services.inkjet as inkjet
    from app.services.pdf_engine import generate_calibration_pdf_bytes

    monkeypatch.setattr(config, "SIMULATE_HARDWARE", False)

    # Verify 300 DPI PDF rasterization produces exact US Letter 2550x3300 px PNG
    calib_pngs = inkjet._render_pdf_pages_to_pngs(
        generate_calibration_pdf_bytes(), config.SPOOL_DIR, "test-calib", dpi=300
    )
    assert len(calib_pngs) == 1
    with Image.open(calib_pngs[0]) as rendered:
        assert 2548 <= rendered.size[0] <= 2552
        assert 3298 <= rendered.size[1] <= 3302
    calib_pngs[0].unlink(missing_ok=True)

    # Save an unreachable Inkjet IP
    cfg = client.get("/api/workshop/config").json()
    cfg["inkjetIp"] = "192.168.250.250"
    saved_cfg = client.put("/api/workshop/config", json=cfg)
    assert saved_cfg.status_code == 200
    assert saved_cfg.json()["inkjetIp"] == "192.168.250.250"

    # Simulate an unreachable printer on that IP and no CUPS `lp` binary
    monkeypatch.setattr(inkjet.shutil, "which", lambda name: None)
    monkeypatch.setattr(
        inkjet,
        "probe_ipp_printer",
        lambda ip: {
            "ok": False,
            "reachable": False,
            "ippUri": f"ipp://{ip}:631/ipp/print",
            "supportsPdf": False,
            "message": f"Could not reach printer at {ip}",
        },
    )

    before_slots = client.get("/api/print/slots").json()["usedSlots"]
    before_bk11 = client.get("/api/books/bk-11").json()["status"]
    assert before_bk11 == "queued"

    # Attempt to print -> MUST return 502 and keep slots + books untouched!
    fail_resp = client.post(
        "/api/print/inkjet",
        json={"bookIds": ["bk-11"], "mode": "avery-94237", "commitImmediately": False},
    )
    assert fail_resp.status_code == 502
    assert client.get("/api/print/slots").json()["usedSlots"] == before_slots
    assert client.get("/api/books/bk-11").json()["status"] == "queued"

    # Test workshop inkjet probe endpoint
    probe_resp = client.post(
        "/api/workshop/inkjet-test",
        json={"inkjetIp": "192.168.250.250", "cupsPrinterName": ""},
    )
    assert probe_resp.status_code == 200
    assert probe_resp.json()["ok"] is False

    # Test native Windows spooler dispatch (silent print without browser popup)
    cfg["inkjetIp"] = ""
    cfg["cupsPrinterName"] = "EPSON7E11EA (ET-3600 Series)"
    client.put("/api/workshop/config", json=cfg)
    monkeypatch.setattr(inkjet.os, "name", "nt")
    monkeypatch.setattr(
        inkjet,
        "_dispatch_via_windows_spooler",
        lambda pdf_bytes, printer_name, mode, job_id, spool_path: {
            "ok": True,
            "jobId": job_id,
            "status": "sent",
            "dispatchMode": "windows-spooler",
            "needsBrowserPrint": False,
            "spoolPath": spool_path,
        },
    )
    win_resp = client.post(
        "/api/print/inkjet",
        json={"bookIds": ["bk-11"], "mode": "avery-94237", "commitImmediately": False},
    )
    assert win_resp.status_code == 200
    win_body = win_resp.json()
    assert win_body["dispatchMode"] == "windows-spooler"
    assert win_body["needsBrowserPrint"] is False
    assert win_body["pendingCommit"] is True
    assert client.get("/api/print/slots").json()["usedSlots"] == before_slots
    assert client.get("/api/books/bk-11").json()["status"] == "queued"

    # Clear printer name -> manual PDF fallback when no printer is configured
    cfg["cupsPrinterName"] = ""
    client.put("/api/workshop/config", json=cfg)
    manual_resp = client.post(
        "/api/print/inkjet",
        json={"bookIds": ["bk-11"], "mode": "avery-94237", "commitImmediately": False},
    )
    assert manual_resp.status_code == 200
    manual_body = manual_resp.json()
    assert manual_body["status"] == "manual-required"
    assert manual_body["needsBrowserPrint"] is True
    assert client.get("/api/print/slots").json()["usedSlots"] == before_slots
    assert client.get("/api/books/bk-11").json()["status"] == "queued"

    # Explicit confirmation commits sheet slot and book status
    confirm_resp = client.post(
        "/api/print/confirm",
        json={"bookIds": ["bk-11"], "mode": "avery-94237", "jobId": manual_body["jobId"]},
    )
    assert confirm_resp.status_code == 200
    assert confirm_resp.json()["committedBookIds"] == ["bk-11"]
    assert len(client.get("/api/print/slots").json()["usedSlots"]) == len(before_slots) + 1
    assert client.get("/api/books/bk-11").json()["status"] == "printed"


def test_reset_library_preserves_config_and_stays_empty(client: TestClient):
    from app.database import init_db

    # Customize printer IP before reset
    cfg = client.get("/api/workshop/config").json()
    cfg["a1MiniIp"] = "192.168.2.99"
    client.put("/api/workshop/config", json=cfg)

    # Clear library
    res = client.post("/api/workshop/reset-library", json={"mode": "empty"})
    assert res.status_code == 200
    assert res.json()["bookCount"] == 0
    assert client.get("/api/books").json() == []
    assert client.get("/api/print/slots").json()["usedSlots"] == []

    # Config is preserved
    assert client.get("/api/workshop/config").json()["a1MiniIp"] == "192.168.2.99"

    # Re-running init_db() must NOT re-seed starter demo books
    init_db()
    assert client.get("/api/books").json() == []

    # Can optionally reload starter pack
    starter = client.post("/api/workshop/reset-library", json={"mode": "starter"})
    assert starter.status_code == 200
    assert starter.json()["bookCount"] == 16
    assert len(client.get("/api/books").json()) == 16


def test_clean_search_ipp_426_fallback_cover_heal_and_bambu_test(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    import app.services.covers as covers
    import app.services.inkjet as inkjet
    import app.config as config

    # Empty search returns [] (no hardcoded random test books)
    empty_search = client.get("/api/intake/search?q=")
    assert empty_search.status_code == 200
    assert empty_search.json() == []

    # Configured 3D printers list + Bambu LAN test endpoint
    bambu_test = client.post(
        "/api/workshop/bambu-test",
        json={"ip": "192.168.2.12", "accessCode": "759ac8b0", "serial": "0309CA"},
    )
    assert bambu_test.status_code == 200
    assert bambu_test.json()["ok"] is True

    # IPP HTTP 426 automatically upgrades to HTTPS/IPPS
    calls: list[str] = []

    class FakeResp:
        def __init__(self, code: int, content: bytes):
            self.status_code = code
            self.content = content

    def fake_post(url, content=b"", headers=None, timeout=4.0):
        calls.append(url)
        return FakeResp(426, b"")

    class FakeHttpsClient:
        def __init__(self, verify=False, timeout=4.0):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, content=b"", headers=None):
            calls.append(url)
            return FakeResp(200, b"\x02\x00\x00\x00\x00\x00\x00\x01application/pdf")

    monkeypatch.setattr(inkjet.httpx, "post", fake_post)
    monkeypatch.setattr(inkjet.httpx, "Client", FakeHttpsClient)
    probe = inkjet.probe_ipp_printer("192.168.2.20")
    assert probe["ok"] is True
    assert probe["ippUri"] == "ipps://192.168.2.20:631/ipp/print"
    assert calls[0].startswith("http://") and calls[1].startswith("https://")

    # Cached cover on disk automatically heals DB row when start_bulk_fetch runs
    img = Image.new("RGB", (240, 360))
    for y in range(360):
        for x in range(240):
            img.putpixel((x, y), ((x * 3) % 255, (y * 2) % 255, ((x + y) * 5) % 255))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=92)
    assert len(buf.getvalue()) > 1200
    cached_path = covers.get_cached_cover_path("bk-11", "publisher")
    cached_path.parent.mkdir(parents=True, exist_ok=True)
    cached_path.write_bytes(buf.getvalue())

    fetch_status = client.post("/api/books/fetch-missing-covers")
    assert fetch_status.status_code == 200
    healed = client.get("/api/books/bk-11").json()
    assert healed["coverMode"] == "publisher"
    assert healed["publisherCoverUrl"] == "/api/books/bk-11/cover-image?kind=publisher"

    # Wrap bleed toggle (False default vs True) + PLS504 custom margins produce valid PDFs
    cfg = client.get("/api/workshop/config").json()
    assert cfg["wrapBleedEnabled"] is False
    assert cfg["plsTopMarginMm"] == 6.35
    assert cfg["plsLeftMarginMm"] == 30.16
    assert cfg["plsColGapMm"] == 3.18
    assert cfg["plsRowGapMm"] == 3.18

    cfg["wrapBleedEnabled"] = True
    cfg["plsTopMarginMm"] = 12.7
    cfg["plsColGapMm"] = 0.0
    saved = client.put("/api/workshop/config", json=cfg).json()
    assert saved["wrapBleedEnabled"] is True
    assert saved["plsTopMarginMm"] == 12.7

    pdf = client.post("/api/print/pdf", json={"bookIds": ["bk-11"], "mode": "letter-10up"})
    assert pdf.status_code == 200
    assert pdf.content.startswith(b"%PDF-")

    cal = client.get("/api/print/calibration-pdf")
    assert cal.status_code == 200
    assert cal.content.startswith(b"%PDF-")

    assert config.SIMULATE_HARDWARE is True
