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
    import app.services.bambu as bambu

    importlib.reload(config)
    monkeypatch.setattr(config, "DEFAULT_PLATES_DIR", tmp_path / "default_plates")
    bambu.bambu_manager._telemetry_cache.clear()
    for pid in list(bambu.bambu_manager._printers):
        bambu.bambu_manager.finish_demo(pid)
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
    # Sending 10 book IDs must print & mark ONLY 6 books, and auto-reset the full sheet.
    all_ids = [b["id"] for b in client.get("/api/books").json()]
    resp = client.post(
        "/api/print/inkjet",
        json={"bookIds": all_ids[:10], "mode": "avery-94237"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["printedBookIds"]) == 6
    assert body["usedSlots"] == []
    assert body["sheetAutoReset"] is True
    assert client.get("/api/print/slots").json()["usedSlots"] == []


def test_full_sheet_auto_reset_confirm_partial_and_get_slots(client: TestClient):
    all_ids = [b["id"] for b in client.get("/api/books").json()]

    # 1) Partial /api/print/confirm keeps used slots intact and sheetAutoReset is False
    # Seeded DB starts with usedSlots=[0, 1] on avery-94237; confirming 2 books fills 2 and 3.
    partial = client.post(
        "/api/print/confirm",
        json={"bookIds": all_ids[:2], "mode": "avery-94237"},
    )
    assert partial.status_code == 200
    partial_body = partial.json()
    assert partial_body["usedSlots"] == [0, 1, 2, 3]
    assert partial_body["sheetAutoReset"] is False
    assert client.get("/api/print/slots").json()["usedSlots"] == [0, 1, 2, 3]

    # 2) Filling remaining 4 spots on avery-94237 (8-up) via /api/print/confirm auto-resets to []
    fill_8 = client.post(
        "/api/print/confirm",
        json={"bookIds": all_ids[2:6], "mode": "avery-94237"},
    )
    assert fill_8.status_code == 200
    fill_8_body = fill_8.json()
    assert fill_8_body["committedBookIds"] == all_ids[2:6]
    assert fill_8_body["usedSlots"] == []
    assert fill_8_body["sheetAutoReset"] is True
    assert client.get("/api/print/slots").json()["usedSlots"] == []

    # 3) Filling all 10 spots on letter-10up via /api/print/confirm auto-resets to []
    client.put("/api/print/slots", json={"usedSlots": [0, 1], "mode": "letter-10up"})
    fill_10 = client.post(
        "/api/print/confirm",
        json={"bookIds": all_ids[:8], "mode": "letter-10up"},
    )
    assert fill_10.status_code == 200
    fill_10_body = fill_10.json()
    assert len(fill_10_body["committedBookIds"]) == 8
    assert fill_10_body["usedSlots"] == []
    assert fill_10_body["sheetAutoReset"] is True
    slots_after_10 = client.get("/api/print/slots").json()
    assert slots_after_10["usedSlots"] == []
    assert slots_after_10["mode"] == "letter-10up"

    # 4) GET /api/print/slots auto-resets when DB already has all 8 slots used for avery-94237
    client.put(
        "/api/print/slots",
        json={"usedSlots": [0, 1, 2, 3, 4, 5, 6, 7], "mode": "avery-94237"},
    )
    healed_slots = client.get("/api/print/slots")
    assert healed_slots.status_code == 200
    assert healed_slots.json() == {"usedSlots": [], "mode": "avery-94237"}
    # Confirm persistence in DB as well
    assert client.get("/api/print/slots").json()["usedSlots"] == []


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


def test_stl_generator_manifold_and_endpoints(client: TestClient):
    import collections
    import struct
    import zipfile
    from app.services.stl_generator import BOOK_TIER_SPECS, get_tier_geometry

    def assert_valid_2_manifold_stl(data: bytes, expected_bounds: tuple[tuple[float, float], ...]):
        count = struct.unpack("<I", data[80:84])[0]
        assert count > 20
        assert len(data) == 84 + count * 50
        edges: collections.Counter = collections.Counter()
        xs, ys, zs = [], [], []
        signed_vol_6 = 0.0
        for idx in range(count):
            off = 84 + idx * 50
            vals = struct.unpack("<12fH", data[off : off + 50])
            p0, p1, p2 = vals[3:6], vals[6:9], vals[9:12]
            cx = p1[1] * p2[2] - p1[2] * p2[1]
            cy = p1[2] * p2[0] - p1[0] * p2[2]
            cz = p1[0] * p2[1] - p1[1] * p2[0]
            signed_vol_6 += p0[0] * cx + p0[1] * cy + p0[2] * cz
            v0 = tuple(round(x, 4) for x in p0)
            v1 = tuple(round(x, 4) for x in p1)
            v2 = tuple(round(x, 4) for x in p2)
            for v in (v0, v1, v2):
                xs.append(v[0])
                ys.append(v[1])
                zs.append(v[2])
            for a, b in ((v0, v1), (v1, v2), (v2, v0)):
                assert a != b
                edges[(a, b)] += 1
        bad = [e for e, c in edges.items() if c != 1 or edges[(e[1], e[0])] != 1]
        assert not bad
        assert signed_vol_6 / 6.0 > 0.0
        actual_bounds = (
            (round(min(xs), 2), round(max(xs), 2)),
            (round(min(ys), 2), round(max(ys), 2)),
            (round(min(zs), 2), round(max(zs), 2)),
        )
        assert actual_bounds == expected_bounds

    for tier in BOOK_TIER_SPECS:
        geom = get_tier_geometry(tier)
        assert round(2 * geom["cover_flat_mm"] + geom["arc_length"], 3) == 76.2
        w_tot = round(geom["total_width_mm"], 2)
        h = round(geom["height_mm"], 2)
        t = round(geom["spine_mm"], 2)
        for orientation in ("upright", "flat"):
            expected = (
                ((0.0, w_tot), (0.0, t), (0.0, h))
                if orientation == "upright"
                else ((0.0, w_tot), (0.0, h), (0.0, t))
            )
            for nfc_recess in (False, True):
                resp = client.get(
                    f"/api/workshop/stl?tier={tier}&orientation={orientation}&nfcRecess={'true' if nfc_recess else 'false'}"
                )
                assert resp.status_code == 200
                assert_valid_2_manifold_stl(resp.content, expected)

    zresp = client.get("/api/workshop/stl?tier=all&orientation=upright&nfcRecess=true")
    assert zresp.status_code == 200
    with zipfile.ZipFile(io.BytesIO(zresp.content), "r") as zf:
        names = zf.namelist()
        assert len(names) == 3
        assert any("thin" in n for n in names)
        assert any("standard" in n for n in names)
        assert any("brick" in n for n in names)

    # Full-bed pre-arranged STL plates stay strict 2-manifold and fit inside safe bed limits
    for printer_model, max_limit in (("a1-mini", 168.0), ("p1s", 244.0)):
        for cat in ("mixed-jar", "standard-only", "brick-only"):
            presp = client.get(
                f"/api/workshop/stl-plate?printerModel={printer_model}&plateCategory={cat}&orientation=upright&nfcRecess=true"
            )
            assert presp.status_code == 200
            data = presp.content
            count = struct.unpack("<I", data[80:84])[0]
            assert len(data) == 84 + count * 50
            edges: collections.Counter = collections.Counter()
            pxs, pys = [], []
            for idx in range(count):
                off = 84 + idx * 50
                vals = struct.unpack("<12fH", data[off : off + 50])
                v0 = tuple(round(x, 4) for x in vals[3:6])
                v1 = tuple(round(x, 4) for x in vals[6:9])
                v2 = tuple(round(x, 4) for x in vals[9:12])
                for v in (v0, v1, v2):
                    pxs.append(v[0])
                    pys.append(v[1])
                for a, b in ((v0, v1), (v1, v2), (v2, v0)):
                    edges[(a, b)] += 1
            assert not [e for e, c in edges.items() if c != 1 or edges[(e[1], e[0])] != 1]
            assert max(pxs) <= max_limit
            assert max(pys) <= max_limit


def test_3mf_plate_upload_parsing_and_ams_safety_interlocks(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    import zipfile
    import app.config as config
    from app.services.bambu import bambu_manager

    def make_sliced_3mf(
        printer_model_id: str,
        nozzle: str,
        filament_type: str,
        prediction_sec: int,
        weight_g: float,
    ) -> bytes:
        slice_info = f'''<?xml version="1.0" encoding="UTF-8"?>
<config>
  <plate>
    <metadata key="printer_model_id" value="{printer_model_id}"/>
    <metadata key="nozzle_diameters" value="{nozzle}"/>
    <metadata key="prediction" value="{prediction_sec}"/>
    <metadata key="weight" value="{weight_g}"/>
    <filament id="1" type="{filament_type}" color="#F4EFE6"/>
  </plate>
</config>'''
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("Metadata/slice_info.config", slice_info)
            zf.writestr("Metadata/plate_1.gcode", "; Bambu Studio sliced gcode\nG28\n")
        return buf.getvalue()

    # Reject unsliced .3mf without Metadata/plate_*.gcode
    unsliced_buf = io.BytesIO()
    with zipfile.ZipFile(unsliced_buf, "w") as zf:
        zf.writestr("3D/3dmodel.model", "<model/>")
    bad_upload = client.post(
        "/api/workshop/plates/upload",
        data={"plateCategory": "mixed-jar"},
        files={"file": ("raw_model.3mf", unsliced_buf.getvalue(), "application/octet-stream")},
    )
    assert bad_upload.status_code == 400
    assert "not pre-sliced" in bad_upload.json()["detail"]

    # Upload valid A1 Mini 0.4mm PLA plate
    pla_bytes = make_sliced_3mf("N1", "0.4", "PLA", 13200, 98.0)
    up_pla = client.post(
        "/api/workshop/plates/upload",
        data={"plateCategory": "mixed-jar", "title": "Mixed Jar PLA"},
        files={"file": ("mixed_pla_a1mini.gcode.3mf", pla_bytes, "application/octet-stream")},
    )
    assert up_pla.status_code == 200
    pla_plate = up_pla.json()
    assert pla_plate["printerModel"] == "a1-mini"
    assert pla_plate["nozzleDiameter"] == "0.4"
    assert pla_plate["filamentType"] == "PLA"
    assert pla_plate["estHours"] == "~3h 40m"
    assert pla_plate["weightGrams"] == 98.0

    # Configure a real A1 Mini entry in Workshop config
    cfg = client.get("/api/workshop/config").json()
    cfg["configured3dPrinters"] = [
        {
            "id": "a1-mini",
            "model": "a1-mini",
            "name": "Bambu A1 Mini",
            "ip": "192.168.2.12",
            "accessCode": "759ac8b0",
            "serial": "0309CA3A1900698",
            "filamentLabel": "Matte Ivory PLA",
        }
    ]
    client.put("/api/workshop/config", json=cfg)

    # Switch to real hardware checks with mocked telemetry and mocked FTPS/MQTT dispatch
    monkeypatch.setattr(config, "SIMULATE_HARDWARE", False)

    fake_telemetry = {
        "reachable": True,
        "telemetryLive": True,
        "gcodeState": "IDLE",
        "status": "ready",
        "nozzleDiameter": "0.4",
        "amsTrays": [
            {"trayIndex": 3, "amsId": 0, "slotId": 3, "label": "A4", "material": "PLA", "subBrand": "Charcoal PLA", "colorHex": "#202020", "remainPercent": 80, "isExternal": False},
            {"trayIndex": 2, "amsId": 0, "slotId": 2, "material": "PETG", "subBrand": "Clear PETG", "colorHex": "#DCE8F0", "remainPercent": 90, "isExternal": False},
            {"trayIndex": 0, "amsId": 0, "slotId": 0, "material": "PLA", "subBrand": "Ivory PLA", "colorHex": "#F5EFE6", "remainPercent": 85, "isExternal": False},
        ],
    }
    monkeypatch.setattr(bambu_manager, "poll_live_telemetry", lambda *args, **kwargs: dict(fake_telemetry))

    dispatched: list[dict] = []
    monkeypatch.setattr(
        bambu_manager,
        "_dispatch_real_lan_job",
        lambda ip, code, serial, filename, plate_param="Metadata/plate_1.gcode", ams_tray_index=None, **kwargs: dispatched.append(
            {
                "filename": filename,
                "plate_param": plate_param,
                "ams_tray_index": ams_tray_index,
                "printer_model": kwargs.get("printer_model"),
            }
        ),
    )

    from app.services.bambu import ImplicitFTP_TLS
    assert "ntransfercmd" in ImplicitFTP_TLS.__dict__
    assert "storbinary" in ImplicitFTP_TLS.__dict__

    # 1) Smart auto-pick chooses Ivory PLA (tray 0) over Charcoal PLA (tray 3) and skips PETG (tray 2)
    printers = client.get("/api/workshop/printers").json()
    mixed_ready = printers[0]["plateReadiness"]["mixed-jar"]
    assert mixed_ready["compatible"] is True
    assert mixed_ready["recommendedTrayIndex"] == 0
    assert [t["trayIndex"] for t in mixed_ready["compatibleTrays"]] == [0, 3]

    # 2) Wrong nozzle (0.2 mm installed) blocks start with HTTP 400
    fake_telemetry["nozzleDiameter"] = "0.2"
    blocked_nozzle = client.post(
        "/api/workshop/restock",
        json={"printerId": "a1-mini", "plateId": "mixed-jar", "plateClearConfirmed": True},
    )
    assert blocked_nozzle.status_code == 400
    assert "0.2 mm nozzle installed" in blocked_nozzle.json()["detail"]

    # 3) Mismatched plastic (only ABS in AMS) blocks start with HTTP 400
    fake_telemetry["nozzleDiameter"] = "0.4"
    fake_telemetry["amsTrays"] = [
        {"trayIndex": 1, "amsId": 0, "slotId": 1, "label": "A2", "material": "ABS", "subBrand": "Black ABS", "colorHex": "#1A1A1A", "remainPercent": 70, "isExternal": False},
    ]
    blocked_mat = client.post(
        "/api/workshop/restock",
        json={"printerId": "a1-mini", "plateId": "mixed-jar", "plateClearConfirmed": True},
    )
    assert blocked_mat.status_code == 400
    assert "ABS" in blocked_mat.json()["detail"]

    # 4) Upload PETG plate + load PETG in AMS slot A3 -> automatically switches to PETG plate and dispatches ams_tray_index=2
    petg_bytes = make_sliced_3mf("N1", "0.4", "PETG", 14400, 102.0)
    up_petg = client.post(
        "/api/workshop/plates/upload",
        data={"plateCategory": "mixed-jar", "title": "Mixed Jar PETG"},
        files={"file": ("mixed_petg_a1mini.gcode.3mf", petg_bytes, "application/octet-stream")},
    )
    assert up_petg.status_code == 200
    petg_plate = up_petg.json()

    fake_telemetry["amsTrays"] = [
        {"trayIndex": 2, "amsId": 0, "slotId": 2, "label": "A3", "material": "PETG", "subBrand": "Clear PETG", "colorHex": "#DCE8F0", "remainPercent": 90, "isExternal": False},
    ]
    ok_petg = client.post(
        "/api/workshop/restock",
        json={"printerId": "a1-mini", "plateId": "mixed-jar", "plateClearConfirmed": True},
    )
    assert ok_petg.status_code == 200
    assert len(dispatched) == 1
    assert dispatched[0]["filename"] == petg_plate["filename"]
    assert dispatched[0]["ams_tray_index"] == 2

    # Clean up uploaded test plates
    assert client.delete(f"/api/workshop/plates/{pla_plate['id']}").status_code == 200
    assert client.delete(f"/api/workshop/plates/{petg_plate['id']}").status_code == 200
    assert client.get("/api/workshop/plates").json() == []

    # Bundled DEFAULT_PLATES_DIR seeding auto-discovers .3mf plates into live PLATES_DIR
    import tempfile
    from pathlib import Path
    with tempfile.TemporaryDirectory() as td:
        default_dir = Path(td)
        (default_dir / "plate_standard_blanks_a1mini.gcode.3mf").write_bytes(pla_bytes)
        monkeypatch.setattr(config, "DEFAULT_PLATES_DIR", default_dir)
        seeded = client.get("/api/workshop/plates").json()
        assert len(seeded) == 1
        assert seeded[0]["plateCategory"] == "standard-only"
        assert seeded[0]["printerModel"] == "a1-mini"
        assert client.delete(f"/api/workshop/plates/{seeded[0]['id']}").status_code == 200

    bambu_manager.finish_demo("a1-mini")


def test_bundled_default_plates_and_nfc_auto_match():
    from app.services.bambu import bambu_manager, evaluate_plate_readiness, parse_3mf_metadata

    default_dir = BACKEND_DIR / "default_plates"
    files = sorted(default_dir.glob("*.3mf"))
    assert len(files) == 12

    plates: list[dict] = []
    for f in files:
        meta = parse_3mf_metadata(f)
        assert meta["filamentType"] == "PLA"
        plates.append(
            {
                "id": f.name,
                "plateCategory": bambu_manager._infer_category_from_filename(f.name),
                "filename": f.name,
                "printerModel": meta["printerModel"],
                "nozzleDiameter": meta["nozzleDiameter"],
                "filamentType": meta["filamentType"],
                "estHours": meta["estHours"],
                "hasNfcRecess": bambu_manager._infer_nfc_recess_from_filename(f.name),
            }
        )

    assert sum(1 for p in plates if p["printerModel"] == "a1-mini" and p["nozzleDiameter"] == "0.4") == 6
    assert sum(1 for p in plates if p["printerModel"] == "p1s" and p["nozzleDiameter"] == "0.6") == 6

    pla_tray = [
        {"trayIndex": 1, "amsId": 0, "slotId": 1, "label": "A2", "material": "PLA", "subBrand": "PLA Basic", "colorHex": "#F4EFE6", "remainPercent": 90, "isExternal": False}
    ]
    a1_state = {"id": "a1-mini", "model": "a1-mini", "name": "Bambu A1 Mini", "status": "ready", "nozzleDiameter": "0.4", "amsTrays": pla_tray}
    p1s_state = {"id": "p1s", "model": "p1s", "name": "Bambu P1S", "status": "ready", "nozzleDiameter": "0.6", "amsTrays": pla_tray}

    r_a1_nfc = evaluate_plate_readiness(a1_state, plates, require_uploaded=True, nfc_enabled=True)
    assert r_a1_nfc["mixed-jar"]["compatible"] is True
    assert r_a1_nfc["mixed-jar"]["matchedPlateFilename"] == "plate_mixed-jar_a1-mini_nfc25.gcode.3mf"
    assert r_a1_nfc["mixed-jar"]["matchedHasNfcRecess"] is True

    r_a1_solid = evaluate_plate_readiness(a1_state, plates, require_uploaded=True, nfc_enabled=False)
    assert r_a1_solid["mixed-jar"]["matchedPlateFilename"] == "plate_mixed-jar_a1-mini_solid.gcode.3mf"
    assert r_a1_solid["mixed-jar"]["matchedHasNfcRecess"] is False

    r_p1s_nfc = evaluate_plate_readiness(p1s_state, plates, require_uploaded=True, nfc_enabled=True)
    assert r_p1s_nfc["mixed-jar"]["matchedPlateFilename"] == "plate_mixed-jar_p1s_nfc25.gcode.3mf"
    assert r_p1s_nfc["mixed-jar"]["matchedNozzle"] == "0.6"

    r_p1s_solid = evaluate_plate_readiness(p1s_state, plates, require_uploaded=True, nfc_enabled=False)
    assert r_p1s_solid["mixed-jar"]["matchedPlateFilename"] == "plate_mixed-jar_p1s_solid.gcode.3mf"


def test_search_books_live_itunes_fallback(monkeypatch: pytest.MonkeyPatch):
    import asyncio
    import app.services.intake as intake

    class FakeResp:
        def __init__(self, status_code: int, payload: dict):
            self.status_code = status_code
            self._payload = payload

        def json(self) -> dict:
            return self._payload

    class FakeAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url: str, params=None, **kwargs):
            if "openlibrary.org" in url:
                raise intake.httpx.ReadTimeout("Open Library timed out")
            if "googleapis.com" in url:
                return FakeResp(429, {"error": {"code": 429, "message": "Rate Limit Exceeded"}})
            if "itunes.apple.com" in url:
                return FakeResp(
                    200,
                    {
                        "resultCount": 1,
                        "results": [
                            {
                                "trackName": "1984",
                                "artistName": "George Orwell",
                                "artworkUrl100": "https://is1-ssl.mzstatic.com/image/thumb/Publication114/v4/1984/100x100bb.jpg",
                                "primaryGenreName": "Classics",
                                "trackViewUrl": "https://books.apple.com/us/book/1984/id123456",
                            }
                        ],
                    },
                )
            return FakeResp(404, {})

    monkeypatch.setattr(intake.httpx, "AsyncClient", FakeAsyncClient)

    results = asyncio.run(intake.search_books_live("1984"))
    assert len(results) >= 1
    assert results[0]["title"] == "1984"
    assert results[0]["author"] == "George Orwell"
    assert results[0]["author"] != "Added by Hand"
    assert results[0]["coverUrl"]


def test_bambu_mqtt_qos0_dispatch_and_rejection(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    import json
    import sys
    import types
    import app.services.bambu as bambu

    plate_name = "test_mixed.gcode.3mf"
    plate_data = b"mock-gcode-3mf-bytes"
    (tmp_path / plate_name).write_bytes(plate_data)
    monkeypatch.setattr(bambu, "PLATES_DIR", tmp_path)
    monkeypatch.setattr(bambu, "ensure_data_dirs", lambda: None)

    class FakeFTP:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def connect(self, ip: str, port: int, timeout: int = 25):
            return "220 Ready"

        def login(self, user: str, passwd: str):
            return "230 Logged in"

        def prot_p(self):
            return "200 PROT P"

        def voidcmd(self, cmd: str):
            return "200 OK"

        def size(self, path: str) -> int:
            return len(plate_data)

        def storbinary(self, cmd: str, fh, blocksize: int = 65536, callback=None):
            if callback:
                callback(fh.read())
            return "226 Transfer complete"

    monkeypatch.setattr(bambu, "ImplicitFTP_TLS", FakeFTP)

    scenario = {"mode": "success"}
    published_calls: list[dict] = []
    subscribed_topics: list[str] = []

    class FakePubInfo:
        def __init__(self, rc: int = 0, published: bool = True):
            self.rc = rc
            self._published = published

        def is_published(self) -> bool:
            return self._published

    class FakeMsg:
        def __init__(self, topic: str, payload: bytes):
            self.topic = topic
            self.payload = payload

    class FakeMqttClient:
        def __init__(self, *args, **kwargs):
            self.on_connect = None
            self.on_message = None
            self._connected = False
            self._published_sent = False
            self._report_sent = False

        def username_pw_set(self, user: str, passwd: str):
            pass

        def tls_set_context(self, ctx):
            pass

        def connect(self, host: str, port: int = 8883, keepalive: int = 15):
            return 0

        def subscribe(self, topic: str, qos: int = 0):
            subscribed_topics.append(topic)
            return (0, 1)

        def publish(self, topic: str, payload: str, qos: int = 0):
            published_calls.append(
                {
                    "topic": topic,
                    "payload": json.loads(payload),
                    "qos": qos,
                }
            )
            self._published_sent = True
            return FakePubInfo(rc=0, published=True)

        def loop(self, timeout: float = 0.1):
            if not self._connected and self.on_connect:
                self._connected = True
                self.on_connect(self, None, None, 0, None)
                return 0
            if self._published_sent and not self._report_sent and self.on_message:
                self._report_sent = True
                if scenario["mode"] == "reject":
                    msg_payload = {
                        "print": {
                            "command": "project_file",
                            "result": "failed",
                            "err_code": 83935240,
                        }
                    }
                else:
                    msg_payload = {"print": {"gcode_state": "PREPARE"}}
                self.on_message(
                    self,
                    None,
                    FakeMsg("device/0309CA3A1900698/report", json.dumps(msg_payload).encode("utf-8")),
                )
            return 0

        def disconnect(self):
            return 0

    fake_mqtt_mod = types.ModuleType("paho.mqtt.client")
    fake_mqtt_mod.CallbackAPIVersion = types.SimpleNamespace(VERSION2=2)
    fake_mqtt_mod.MQTT_ERR_SUCCESS = 0
    fake_mqtt_mod.Client = FakeMqttClient
    fake_paho_mqtt = types.ModuleType("paho.mqtt")
    fake_paho_mqtt.client = fake_mqtt_mod
    fake_paho = types.ModuleType("paho")
    fake_paho.mqtt = fake_paho_mqtt

    monkeypatch.setitem(sys.modules, "paho", fake_paho)
    monkeypatch.setitem(sys.modules, "paho.mqtt", fake_paho_mqtt)
    monkeypatch.setitem(sys.modules, "paho.mqtt.client", fake_mqtt_mod)

    manager = bambu.BambuWorkshopManager()
    manager._telemetry_cache[("192.168.2.12", "0309CA3A1900698")] = (0.0, {"status": "ready"})

    # 1) QoS 0 dispatch succeeds cleanly without waiting for PUBACK and clears telemetry cache
    manager._dispatch_real_lan_job(
        "192.168.2.12",
        "759ac8b0",
        "0309CA3A1900698",
        plate_name,
        ams_tray_index=0,
        printer_model="a1-mini",
    )
    assert "device/0309CA3A1900698/report" in subscribed_topics
    assert len(published_calls) == 1
    assert published_calls[0]["topic"] == "device/0309CA3A1900698/request"
    assert published_calls[0]["qos"] == 0
    assert ("192.168.2.12", "0309CA3A1900698") not in manager._telemetry_cache

    # 2) Explicit project_file failure on device/{serial}/report raises RuntimeError
    scenario["mode"] = "reject"
    with pytest.raises(RuntimeError):
        manager._dispatch_real_lan_job(
            "192.168.2.12",
            "759ac8b0",
            "0309CA3A1900698",
            plate_name,
            ams_tray_index=0,
            printer_model="a1-mini",
        )


def test_wrap_bleed_mm_and_inkjet_quality_finish_dispatch(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    import struct
    import types
    import app.config as config
    import app.services.inkjet as inkjet

    # 1) wrapBleedMm persists 0.0, 0.75, 1.5, syncs wrapBleedEnabled, and builds valid PDFs
    cfg = client.get("/api/workshop/config").json()
    assert cfg["wrapBleedMm"] == 0.0
    assert cfg["wrapBleedEnabled"] is False
    assert cfg["printQuality"] == "best"
    assert cfg["labelFinish"] == "plain"

    for mm_val, expected_enabled in ((0.75, True), (1.5, True), (0.0, False)):
        cfg["wrapBleedMm"] = mm_val
        cfg["wrapBleedEnabled"] = False
        saved = client.put("/api/workshop/config", json=cfg).json()
        assert saved["wrapBleedMm"] == mm_val
        assert saved["wrapBleedEnabled"] is expected_enabled

        pdf_resp = client.post("/api/print/pdf", json={"bookIds": ["bk-11"], "mode": "avery-94237"})
        assert pdf_resp.status_code == 200
        assert pdf_resp.content.startswith(b"%PDF-")

    # 2) printQuality and labelFinish persist in /api/workshop/config
    for qual in ("normal", "best"):
        for finish in ("plain", "matte", "glossy"):
            cfg["printQuality"] = qual
            cfg["labelFinish"] = finish
            saved = client.put("/api/workshop/config", json=cfg).json()
            assert saved["printQuality"] == qual
            assert saved["labelFinish"] == finish

    # 3) CUPS lp command includes print-quality=5/4 and conditional media-type
    monkeypatch.setattr(config, "SIMULATE_HARDWARE", False)
    monkeypatch.setattr(inkjet.shutil, "which", lambda name: "/usr/bin/lp" if name == "lp" else None)
    lp_cmds: list[list[str]] = []

    def fake_run(cmd, capture_output=True, text=True, timeout=10):
        lp_cmds.append(list(cmd))
        return types.SimpleNamespace(returncode=0, stdout="", stderr="")

    monkeypatch.setattr(inkjet.subprocess, "run", fake_run)

    for qual, finish, expected_q, expected_media in (
        ("best", "plain", "print-quality=5", None),
        ("normal", "matte", "print-quality=4", "media-type=stationery-coated"),
        ("best", "glossy", "print-quality=5", "media-type=photographic-glossy"),
    ):
        res = inkjet.dispatch_pdf_to_inkjet(
            b"%PDF-1.4\n",
            "Canon_PIXMA",
            "avery-94237",
            f"job-{qual}-{finish}",
            print_quality=qual,
            label_finish=finish,
        )
        assert res["ok"] is True
        assert res["dispatchMode"] == "cups"
        cmd = lp_cmds[-1]
        assert expected_q in cmd
        if expected_media:
            assert expected_media in cmd
        else:
            assert not any(arg.startswith("media-type=") for arg in cmd)

    # 4) _build_ipp_request includes job-attributes group 0x02 with print-quality & optional media-type
    ipp_plain = inkjet._build_ipp_request(
        0x0002,
        "ipp://192.168.1.50:631/ipp/print",
        [(0x49, "document-format", b"application/pdf")],
        payload=b"%PDF-1.4\n",
        job_attrs=[(0x23, "print-quality", struct.pack(">I", 5))],
    )
    assert b"\x02\x23\x00\x0dprint-quality\x00\x04\x00\x00\x00\x05\x03" in ipp_plain
    assert b"media-type" not in ipp_plain

    ipp_glossy = inkjet._build_ipp_request(
        0x0002,
        "ipp://192.168.1.50:631/ipp/print",
        [(0x49, "document-format", b"application/pdf")],
        payload=b"%PDF-1.4\n",
        job_attrs=[
            (0x23, "print-quality", struct.pack(">I", 4)),
            (0x44, "media-type", b"photographic-glossy"),
        ],
    )
    assert b"\x02\x23\x00\x0dprint-quality\x00\x04\x00\x00\x00\x04" in ipp_glossy
    assert b"media-type" in ipp_glossy
    assert b"photographic-glossy" in ipp_glossy




