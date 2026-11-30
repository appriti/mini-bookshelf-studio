from __future__ import annotations

import hashlib
import io
import math
from datetime import datetime
from pathlib import Path
from typing import Iterable

from reportlab.lib.colors import Color, HexColor
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfgen import canvas

from .colors import get_spine_ink_color, parse_hex
from .covers import resolve_local_cover_file

BLANK_HEIGHT_MM = 50.8
TOTAL_WRAP_MM = 76.2
BLEED_MM = 1.5

TIER_MM = {
    "thin": (33.95, 8.30, 33.95),
    "standard": (31.90, 12.40, 31.90),
    "brick": (29.85, 16.50, 29.85),
}

US_LETTER_W = 215.9 * mm
US_LETTER_H = 279.4 * mm
CARD_4X6_W = 101.6 * mm
CARD_4X6_H = 152.4 * mm


def _rgba_hex(hex_str: str, alpha: float = 1.0) -> Color:
    r, g, b = parse_hex(hex_str)
    return Color(r / 255.0, g / 255.0, b / 255.0, alpha=alpha)


def _draw_studio_cover_vector(
    c: canvas.Canvas,
    x: float,
    y: float,
    w: float,
    h: float,
    book: dict,
) -> None:
    pal = book.get("paletteSwatches") or ["#2B4240", "#5E7C76", "#D9C8A9", "#8B5A3C"]
    base_hex = pal[0]
    sec_hex = pal[1] if len(pal) > 1 else "#B85D3B"
    acc_hex = book.get("coverAccent") or (pal[2] if len(pal) > 2 else "#EADBC0")
    ink_hex = get_spine_ink_color(base_hex)
    pattern = book.get("coverPattern") or "editorial"

    c.saveState()
    c.rect(x, y, w, h, fill=1, stroke=0)
    c.setFillColor(HexColor(base_hex))
    c.rect(x, y, w, h, fill=1, stroke=0)

    # Subtle decorative geometric/botanical motif
    cx = x + w / 2.0
    cy = y + h * 0.44
    c.setStrokeColor(_rgba_hex(acc_hex, 0.5))
    c.setFillColor(_rgba_hex(sec_hex, 0.65))
    c.setLineWidth(0.6)

    if pattern == "celestial":
        c.circle(cx, cy, w * 0.28, fill=1, stroke=1)
        c.setFillColor(_rgba_hex(acc_hex, 0.85))
        c.circle(cx + w * 0.05, cy + w * 0.04, w * 0.14, fill=1, stroke=0)
    elif pattern == "arch":
        c.roundRect(x + w * 0.18, y + h * 0.08, w * 0.64, h * 0.56, w * 0.25, fill=1, stroke=1)
        c.setFillColor(_rgba_hex(acc_hex, 0.85))
        c.circle(cx, cy + h * 0.04, w * 0.11, fill=1, stroke=0)
    elif pattern == "waves":
        c.rect(x, y, w, h * 0.36, fill=1, stroke=0)
        c.setFillColor(_rgba_hex(acc_hex, 0.7))
        c.circle(x + w * 0.72, y + h * 0.65, w * 0.09, fill=1, stroke=0)
    elif pattern == "emblem":
        p = c.beginPath()
        p.moveTo(cx, cy + h * 0.16)
        p.lineTo(cx + w * 0.22, cy)
        p.lineTo(cx, cy - h * 0.16)
        p.lineTo(cx - w * 0.22, cy)
        p.close()
        c.drawPath(p, fill=1, stroke=1)
    else:
        # botanical / editorial inner border
        c.rect(x + 2.4 * mm, y + 2.4 * mm, w - 4.8 * mm, h - 4.8 * mm, fill=0, stroke=1)
        c.setFillColor(_rgba_hex(acc_hex, 0.72))
        c.circle(cx, cy + 2 * mm, w * 0.09, fill=1, stroke=0)
        c.setLineWidth(0.9)
        c.line(cx, y + h * 0.14, cx, cy)

    # Title + Author typography
    c.setFillColor(HexColor(ink_hex))
    c.setFont("Times-Bold", 7.8)
    title_words = (book.get("title") or "").split()
    lines: list[str] = []
    cur = ""
    for word in title_words:
        cand = f"{cur} {word}".strip()
        if len(cand) <= 16:
            cur = cand
        else:
            if cur:
                lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)

    ty = y + h - 6.2 * mm
    for line in lines[:3]:
        c.drawString(x + 3.2 * mm, ty, line)
        ty -= 3.2 * mm

    c.setFont("Helvetica", 5.2)
    c.drawString(x + 3.2 * mm, y + 3.2 * mm, (book.get("author") or "")[:24].upper())
    c.restoreState()


def split_title_balanced(title: str) -> tuple[str, str]:
    """Splits a book title across 2 lines minimizing length imbalance between top and bottom."""
    words = [w for w in (title or "").strip().split() if w]
    if len(words) <= 1:
        if len(words) == 1 and len(words[0]) >= 10:
            mid = len(words[0]) // 2
            return words[0][:mid], words[0][mid:]
        return (words[0] if words else "", "")

    best_idx = 1
    best_diff = float("inf")
    for idx in range(1, len(words)):
        line1 = " ".join(words[:idx])
        line2 = " ".join(words[idx:])
        diff = abs(len(line1) - len(line2))
        if diff < best_diff:
            best_diff = diff
            best_idx = idx
    return " ".join(words[:best_idx]), " ".join(words[best_idx:])


def _clean_back_genre(genre: str | None) -> str:
    cleaned = (genre or "").strip()
    if cleaned.lower() in {"", "imported", "unknown", "none", "n/a"}:
        return ""
    return cleaned


def _format_finish_month_year(finish_date: str | None, finish_year: int | None) -> str:
    raw = (finish_date or "").strip()
    if len(raw) >= 10:
        try:
            dt = datetime.strptime(raw[:10], "%Y-%m-%d")
            return dt.strftime("%b %Y").upper()
        except ValueError:
            pass
    if len(raw) >= 7:
        try:
            dt = datetime.strptime(raw[:7], "%Y-%m")
            return dt.strftime("%b %Y").upper()
        except ValueError:
            pass
    return str(finish_year or 2026)


def _resolve_back_cover(book: dict, default_style: str = "quote") -> dict:
    requested = book.get("backCoverStyle") or default_style or "quote"
    if requested not in {"quote", "bookplate", "minimal"}:
        requested = "quote"

    custom_text = (book.get("backCoverText") or "").strip()
    first_quote = ""
    for q in book.get("quotes") or []:
        t = (q.get("text") or "").strip() if isinstance(q, dict) else ""
        if t:
            first_quote = t
            break
    review = (book.get("goodreadsReview") or "").strip()

    text = ""
    source = "none"
    if custom_text:
        text = custom_text
        source = "custom"
    elif first_quote:
        text = first_quote
        source = "quote"
    elif review:
        text = review
        source = "review"

    resolved = requested
    fallback = False
    if requested == "quote" and not text:
        resolved = "bookplate"
        fallback = True

    return {
        "requested_style": requested,
        "resolved_style": resolved,
        "text": text,
        "source": source,
        "used_bookplate_fallback": fallback,
        "genre_label": _clean_back_genre(book.get("genre")),
        "finish_label": _format_finish_month_year(book.get("finishDate"), book.get("finishYear")),
    }


def _draw_vector_star(
    c: canvas.Canvas,
    cx: float,
    cy: float,
    outer_r: float,
    fill: bool,
    stroke: bool = True,
) -> None:
    inner_r = outer_r * 0.44
    p = c.beginPath()
    for idx in range(10):
        angle = math.radians(90 + idx * 36)
        r = outer_r if idx % 2 == 0 else inner_r
        px = cx + r * math.cos(angle)
        py = cy + r * math.sin(angle)
        if idx == 0:
            p.moveTo(px, py)
        else:
            p.lineTo(px, py)
    p.close()
    c.drawPath(p, fill=1 if fill else 0, stroke=1 if stroke else 0)


def _draw_star_row(
    c: canvas.Canvas,
    cx: float,
    cy: float,
    rating: float,
    star_r: float,
    ink_hex: str,
) -> None:
    filled_count = max(0, min(5, int(round(rating))))
    gap = star_r * 2.55
    start_x = cx - 2.0 * gap
    c.saveState()
    c.setLineWidth(0.35)
    for idx in range(5):
        sx = start_x + idx * gap
        is_filled = idx < filled_count
        c.setFillColor(_rgba_hex(ink_hex, 0.88 if is_filled else 0.0))
        c.setStrokeColor(_rgba_hex(ink_hex, 0.88 if is_filled else 0.4))
        _draw_vector_star(c, sx, cy, star_r, fill=is_filled, stroke=True)
    c.restoreState()


def _draw_mini_barcode(
    c: canvas.Canvas,
    cx: float,
    y: float,
    total_w: float,
    total_h: float,
    seed_str: str,
    ink_hex: str,
) -> None:
    digest = hashlib.sha256((seed_str or "ex-libris").encode("utf-8")).digest()
    x0 = cx - total_w / 2.0
    c.saveState()
    c.setFillColor(_rgba_hex(ink_hex, 0.72))
    # Outer guard bars
    bar_count = 16
    slot_w = total_w / bar_count
    for idx in range(bar_count):
        if idx in (0, 1, bar_count - 2, bar_count - 1):
            bw = slot_w * 0.56
            bh = total_h
        else:
            val = digest[idx % len(digest)]
            bw = slot_w * (0.28 + ((val % 4) * 0.14))
            bh = total_h * 0.86
        bx = x0 + idx * slot_w
        c.rect(bx, y + (total_h - bh), bw, bh, fill=1, stroke=0)
    c.restoreState()


def _wrap_pdf_lines(text: str, font_name: str, font_size: float, max_w: float, max_lines: int) -> list[str]:
    words = text.split()
    lines: list[str] = []
    cur = ""
    for w in words:
        cand = f"{cur} {w}".strip()
        if pdfmetrics.stringWidth(cand, font_name, font_size) <= max_w:
            cur = cand
        else:
            if cur:
                lines.append(cur)
                if len(lines) >= max_lines:
                    cur = ""
                    break
            cur = w
    if cur and len(lines) < max_lines:
        lines.append(cur)
    return lines


def _draw_back_cover(
    c: canvas.Canvas,
    x: float,
    y: float,
    back_w: float,
    wrap_h: float,
    book: dict,
    ink_hex: str,
    default_back_cover_style: str = "quote",
) -> None:
    resolved = _resolve_back_cover(book, default_back_cover_style)
    style = resolved["resolved_style"]
    cx = x + back_w / 2.0
    rating = float(book.get("rating", 4.5))
    page_count = int(book.get("pageCount", 320))
    is_ku = bool(book.get("isKindleUnlimited"))
    seed_str = str(book.get("isbn") or book.get("id") or book.get("title") or "ex-libris")

    if style == "bookplate":
        # Vintage Ex Libris double-rule bookplate frame
        mx = 3.2 * mm
        my_bottom = 8.4 * mm
        my_top = 4.0 * mm
        fw = back_w - 2 * mx
        fh = wrap_h - my_bottom - my_top
        fy = y + my_bottom

        c.saveState()
        c.setStrokeColor(_rgba_hex(ink_hex, 0.48))
        c.setLineWidth(0.55)
        c.rect(x + mx, fy, fw, fh, fill=0, stroke=1)
        c.setStrokeColor(_rgba_hex(ink_hex, 0.24))
        c.setLineWidth(0.35)
        c.rect(x + mx + 1.0 * mm, fy + 1.0 * mm, fw - 2.0 * mm, fh - 2.0 * mm, fill=0, stroke=1)

        # Header + diamond ornament
        c.setFillColor(_rgba_hex(ink_hex, 0.84))
        c.setFont("Courier", 5.2)
        c.drawCentredString(cx, fy + fh - 5.2 * mm, "EX LIBRIS")

        rule_y = fy + fh - 7.8 * mm
        c.setStrokeColor(_rgba_hex(ink_hex, 0.35))
        c.line(x + mx + 4.2 * mm, rule_y, cx - 2.2 * mm, rule_y)
        c.line(cx + 2.2 * mm, rule_y, x + back_w - mx - 4.2 * mm, rule_y)
        dp = c.beginPath()
        dr = 0.9 * mm
        dp.moveTo(cx, rule_y + dr)
        dp.lineTo(cx + dr, rule_y)
        dp.lineTo(cx, rule_y - dr)
        dp.lineTo(cx - dr, rule_y)
        dp.close()
        c.setFillColor(_rgba_hex(ink_hex, 0.72))
        c.drawPath(dp, fill=1, stroke=0)

        # Finish Month + Year
        c.setFillColor(HexColor(ink_hex))
        c.setFont("Times-Bold", 8.2)
        c.drawCentredString(cx, fy + fh * 0.52, resolved["finish_label"])

        # 5-star rating row
        _draw_star_row(c, cx, fy + fh * 0.35, rating, 1.15 * mm, ink_hex)

        # Page count & optional KU stamp
        meta = f"{page_count} PAGES" + (" · KU" if is_ku else "")
        c.setFillColor(_rgba_hex(ink_hex, 0.72))
        c.setFont("Courier", 4.6)
        c.drawCentredString(cx, fy + 3.6 * mm, meta)

        # Crisp miniature barcode beneath frame
        _draw_mini_barcode(c, cx, y + 3.0 * mm, 12.5 * mm, 3.2 * mm, seed_str, ink_hex)
        c.restoreState()
        return

    if style == "minimal":
        c.saveState()
        # Small centered colophon diamond emblem
        ey = y + wrap_h * 0.56
        c.setStrokeColor(_rgba_hex(ink_hex, 0.35))
        c.setLineWidth(0.45)
        c.line(cx - 6.5 * mm, ey, cx - 2.4 * mm, ey)
        c.line(cx + 2.4 * mm, ey, cx + 6.5 * mm, ey)
        dp = c.beginPath()
        dr = 1.6 * mm
        dp.moveTo(cx, ey + dr)
        dp.lineTo(cx + dr, ey)
        dp.lineTo(cx, ey - dr)
        dp.lineTo(cx - dr, ey)
        dp.close()
        c.setFillColor(_rgba_hex(ink_hex, 0.72))
        c.drawPath(dp, fill=1, stroke=0)

        c.setFillColor(_rgba_hex(ink_hex, 0.72))
        c.setFont("Courier", 4.8)
        yr = str(book.get("finishYear", 2026))
        c.drawCentredString(cx, ey - 5.2 * mm, f"EX LIBRIS · {yr}")

        _draw_mini_barcode(c, cx, y + 3.4 * mm, 12.0 * mm, 3.0 * mm, seed_str, ink_hex)
        c.restoreState()
        return

    # Quote / Note style
    c.saveState()
    top_label = (resolved["genre_label"] or "EX LIBRIS").upper()[:20]
    c.setFillColor(_rgba_hex(ink_hex, 0.74))
    c.setFont("Courier", 5.0)
    c.drawString(x + 3.0 * mm, y + wrap_h - 5.2 * mm, top_label)

    display_text = resolved["text"]
    if resolved["source"] == "quote":
        display_text = f'"{display_text}"'
        quote_font = "Times-Italic"
    else:
        quote_font = "Times-Roman"

    c.setFillColor(_rgba_hex(ink_hex, 0.92))
    c.setFont(quote_font, 6.2)
    blurb_lines = _wrap_pdf_lines(display_text, quote_font, 6.2, back_w - 6.0 * mm, 6)
    by = y + wrap_h - 10.2 * mm
    for line in blurb_lines:
        c.drawString(x + 3.0 * mm, by, line)
        by -= 3.1 * mm

    # Subtle hairline footer + stamps
    c.setStrokeColor(_rgba_hex(ink_hex, 0.2))
    c.setLineWidth(0.35)
    c.line(x + 3.0 * mm, y + 6.4 * mm, x + back_w - 3.0 * mm, y + 6.4 * mm)

    c.setFillColor(_rgba_hex(ink_hex, 0.78))
    c.setFont("Courier", 4.8)
    stamp = "KU EDITION" if is_ku else "EX LIBRIS"
    c.drawString(x + 3.0 * mm, y + 3.1 * mm, stamp)
    c.drawRightString(x + back_w - 3.0 * mm, y + 3.1 * mm, f"{rating:.1f}/5")
    c.restoreState()


def _draw_single_wrap(
    c: canvas.Canvas,
    x: float,
    y: float,
    book: dict,
    bleed_mm: float = BLEED_MM,
    crop_marks: bool = False,
    book_size_mode: str = "dimensional",
    default_back_cover_style: str = "quote",
) -> None:
    tier = "standard" if book_size_mode == "standard-only" else (book.get("thicknessTier") or "standard")
    back_mm, spine_mm, front_mm = TIER_MM.get(tier, TIER_MM["standard"])
    wrap_w = TOTAL_WRAP_MM * mm
    wrap_h = BLANK_HEIGHT_MM * mm
    bleed = bleed_mm * mm

    spine_hex = book.get("spineColor") or "#2B4240"
    ink_hex = get_spine_ink_color(spine_hex)

    # 1.5 mm full bleed extending into die-cut gutters
    c.saveState()
    if bleed > 0:
        c.setFillColor(HexColor(spine_hex))
        c.rect(x - bleed, y - bleed, wrap_w + 2 * bleed, wrap_h + 2 * bleed, fill=1, stroke=0)

    back_w = back_mm * mm
    spine_w = spine_mm * mm
    front_w = front_mm * mm
    spine_x = x + back_w
    front_x = spine_x + spine_w

    # Back cover base + 3-way style renderer (Quote / Bookplate / Minimal)
    c.setFillColor(HexColor(spine_hex))
    c.rect(x, y, back_w, wrap_h, fill=1, stroke=0)
    _draw_back_cover(c, x, y, back_w, wrap_h, book, ink_hex, default_back_cover_style)

    # Spine background
    c.setFillColor(HexColor(spine_hex))
    c.rect(spine_x, y, spine_w, wrap_h, fill=1, stroke=0)

    # Spine typography (Normal / Fit / Stacked balanced 2-line + colophon year/star at base)
    spine_style = book.get("spineStyle") or "classic-serif"
    spine_layout = book.get("spineLayout") or "fit"
    font_name = (
        "Times-Bold"
        if spine_style == "classic-serif"
        else "Helvetica-Bold"
        if spine_style == "modern-bold"
        else "Helvetica"
    )
    base_size = 9.0 if tier == "thin" else 10.5 if tier == "standard" else 11.5
    title_text = (book.get("title") or "").strip()
    if spine_style == "modern-bold":
        title_text = title_text.upper()

    max_text_len = wrap_h - 14.5 * mm
    c.saveState()
    c.setFillColor(HexColor(ink_hex))

    if spine_layout == "stacked":
        line1, line2 = split_title_balanced(title_text)
        lines = [ln for ln in (line1, line2) if ln]
        max_line_w = max((pdfmetrics.stringWidth(ln, font_name, base_size) for ln in lines), default=1.0)
        # Fit length along spine and thickness across spine width
        scale_len = min(1.0, max_text_len / max(max_line_w, 1.0))
        max_across = (spine_w - 1.6 * mm) / max(len(lines) * 1.18, 1.0)
        font_size = max(5.2, min(base_size * 0.86 * scale_len, max_across))
        line_gap = font_size * 1.15
        c.setFont(font_name, font_size)
        for idx, ln in enumerate(lines):
            # Line 1 sits left of center, Line 2 sits right of center when rotated 90 deg
            offset_x = (idx - (len(lines) - 1) / 2.0) * line_gap
            c.saveState()
            c.translate(spine_x + spine_w / 2.0 + font_size * 0.32 + offset_x, y + wrap_h / 2.0 + 2.0 * mm)
            c.rotate(90)
            c.drawCentredString(0, 0, ln)
            c.restoreState()
    elif spine_layout == "fit":
        measured = pdfmetrics.stringWidth(title_text, font_name, base_size)
        scale_len = min(1.0, max_text_len / max(measured, 1.0))
        font_size = max(5.6, base_size * scale_len)
        c.setFont(font_name, font_size)
        c.translate(spine_x + spine_w / 2.0 + font_size * 0.34, y + wrap_h / 2.0 + 2.0 * mm)
        c.rotate(90)
        c.drawCentredString(0, 0, title_text)
    else:
        font_size = base_size
        c.setFont(font_name, font_size)
        c.translate(spine_x + spine_w / 2.0 + font_size * 0.34, y + wrap_h / 2.0 + 2.0 * mm)
        c.rotate(90)
        c.drawCentredString(0, 0, title_text[:34])

    c.restoreState()

    # Publisher-style year/star colophon at spine base
    c.setFillColor(_rgba_hex(ink_hex, 0.85))
    c.setFont("Courier", 5.0)
    yr_short = str(book.get("finishYear", 2026))[-2:]
    star_mark = "*" if float(book.get("rating", 0)) >= 4.5 else ""
    c.drawCentredString(spine_x + spine_w / 2.0, y + 3.0 * mm, f"{yr_short}{star_mark}")

    # Front Cover (local cached/uploaded image if available, else Studio Cloth vector)
    cover_file: Path | None = resolve_local_cover_file(book)
    if cover_file and cover_file.exists():
        try:
            reader = ImageReader(str(cover_file))
            c.drawImage(
                reader,
                front_x,
                y - bleed if bleed > 0 else y,
                width=front_w + bleed if bleed > 0 else front_w,
                height=wrap_h + 2 * bleed if bleed > 0 else wrap_h,
                preserveAspectRatio=False,
                mask="auto",
            )
        except Exception:
            _draw_studio_cover_vector(c, front_x, y, front_w, wrap_h, book)
    else:
        _draw_studio_cover_vector(c, front_x, y, front_w, wrap_h, book)

    # Whisper-thin 10%-opacity vertical hinge crease guides
    c.setStrokeColor(_rgba_hex(ink_hex, 0.12))
    c.setLineWidth(0.35)
    c.line(spine_x, y, spine_x, y + wrap_h)
    c.line(front_x, y, front_x, y + wrap_h)

    # Subtle outer boundary frame when printing exact 0mm trim so cuts are crisp
    if not crop_marks and bleed == 0:
        c.setStrokeColor(_rgba_hex(ink_hex, 0.14))
        c.setLineWidth(0.25)
        c.rect(x, y, wrap_w, wrap_h, fill=0, stroke=1)

    # Exterior crop marks (used in 4x6 uncut backup mode)
    if crop_marks:
        c.setStrokeColor(_rgba_hex("#241F1C", 0.55))
        c.setLineWidth(0.4)
        mk = 3.2 * mm
        gap = 1.2 * mm
        for cx_pt in (x, x + wrap_w):
            dx = -1 if cx_pt == x else 1
            c.line(cx_pt + dx * gap, y, cx_pt + dx * (gap + mk), y)
            c.line(cx_pt + dx * gap, y + wrap_h, cx_pt + dx * (gap + mk), y + wrap_h)
        for cy_pt in (y, y + wrap_h):
            dy = -1 if cy_pt == y else 1
            c.line(x, cy_pt + dy * gap, x, cy_pt + dy * (gap + mk))
            c.line(x + wrap_w, cy_pt + dy * gap, x + wrap_w, cy_pt + dy * (gap + mk))

    c.restoreState()


def _get_letter_grid(mode: str, sheet_layout_config: dict | None = None) -> tuple[int, int, float, float, float, float]:
    """Returns (cols, rows, left_margin_pt, top_margin_pt, col_pitch_pt, row_pitch_pt)."""
    cfg = sheet_layout_config or {}
    if mode == "letter-10up":
        cols, rows = 2, 5
        top_mm = float(cfg.get("plsTopMarginMm", 6.35))
        left_mm = float(cfg.get("plsLeftMarginMm", 30.16))
        col_gap_mm = float(cfg.get("plsColGapMm", 3.18))
        row_gap_mm = float(cfg.get("plsRowGapMm", 3.18))
        return (
            cols,
            rows,
            left_mm * mm,
            top_mm * mm,
            (TOTAL_WRAP_MM + col_gap_mm) * mm,
            (BLANK_HEIGHT_MM + row_gap_mm) * mm,
        )

    # Avery 94237 2x4 Print-to-the-Edge 2" x 3" labels
    return (2, 4, 22.225 * mm, 12.7 * mm, 95.25 * mm, 63.5 * mm)


def generate_wraps_pdf_bytes(
    books: Iterable[dict],
    mode: str,
    used_slots: list[int] | None = None,
    book_size_mode: str = "dimensional",
    default_back_cover_style: str = "quote",
    wrap_bleed_enabled: bool = False,
    sheet_layout_config: dict | None = None,
    wrap_bleed_mm: float | None = None,
) -> bytes:
    book_list = list(books)
    buf = io.BytesIO()

    if mode == "4x6":
        c = canvas.Canvas(buf, pagesize=(CARD_4X6_W, CARD_4X6_H))
        x = (CARD_4X6_W - TOTAL_WRAP_MM * mm) / 2.0
        # Pack up to 2 books vertically on 4x6 portrait card with one straight center cut
        slots_y = [CARD_4X6_H - 18.0 * mm - BLANK_HEIGHT_MM * mm, 18.0 * mm]
        for idx, book in enumerate(book_list[:2]):
            _draw_single_wrap(
                c,
                x,
                slots_y[idx],
                book,
                bleed_mm=0.0,
                crop_marks=True,
                book_size_mode=book_size_mode,
                default_back_cover_style=default_back_cover_style,
            )

        # Straight center cut line
        c.saveState()
        c.setStrokeColor(_rgba_hex("#6B6259", 0.5))
        c.setDash(3, 3)
        c.setLineWidth(0.5)
        c.line(8 * mm, CARD_4X6_H / 2.0, CARD_4X6_W - 8 * mm, CARD_4X6_H / 2.0)
        c.restoreState()
        c.showPage()
        c.save()
        return buf.getvalue()

    c = canvas.Canvas(buf, pagesize=(US_LETTER_W, US_LETTER_H))
    used_set = set(used_slots or [])
    cols, rows, left_margin, top_margin, col_pitch, row_pitch = _get_letter_grid(
        mode, sheet_layout_config
    )

    sheet_bleed_mm = (
        max(0.0, min(1.5, float(wrap_bleed_mm)))
        if wrap_bleed_mm is not None
        else (BLEED_MM if wrap_bleed_enabled else 0.0)
    )
    open_slots = [idx for idx in range(cols * rows) if idx not in used_set]
    for book_idx, book in enumerate(book_list):
        if book_idx >= len(open_slots):
            break
        slot = open_slots[book_idx]
        col = slot % cols
        row = slot // cols
        x = left_margin + col * col_pitch
        y = US_LETTER_H - top_margin - (row + 1) * BLANK_HEIGHT_MM * mm - row * (row_pitch - BLANK_HEIGHT_MM * mm)
        _draw_single_wrap(
            c,
            x,
            y,
            book,
            bleed_mm=sheet_bleed_mm,
            crop_marks=False,
            book_size_mode=book_size_mode,
            default_back_cover_style=default_back_cover_style,
        )

    c.showPage()
    c.save()
    return buf.getvalue()


def generate_calibration_pdf_bytes(
    mode: str = "letter-10up",
    sheet_layout_config: dict | None = None,
) -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=(US_LETTER_W, US_LETTER_H))

    grid_mode = "avery-94237" if mode == "avery-94237" else "letter-10up"
    cols, rows, left_margin, top_margin, col_pitch, row_pitch = _get_letter_grid(
        grid_mode, sheet_layout_config
    )
    sheet_title = "PLS504 / OL996 (2x5 10-Up)" if grid_mode == "letter-10up" else "Avery 94237 (2x4 8-Up)"

    # Full-sheet label outline grid so plain-paper test print can be held behind sticker sheet
    for slot in range(cols * rows):
        col = slot % cols
        row = slot // cols
        x = left_margin + col * col_pitch
        y = US_LETTER_H - top_margin - (row + 1) * BLANK_HEIGHT_MM * mm - row * (row_pitch - BLANK_HEIGHT_MM * mm)
        c.setStrokeColor(HexColor("#B85D3B"))
        c.setLineWidth(0.75)
        c.rect(x, y, TOTAL_WRAP_MM * mm, BLANK_HEIGHT_MM * mm, fill=0, stroke=1)

        # Spine crease centerline + slot number inside box #1..N
        cx = x + (TOTAL_WRAP_MM * mm) / 2.0
        cy = y + (BLANK_HEIGHT_MM * mm) / 2.0
        c.setStrokeColor(_rgba_hex("#5E7261", 0.45))
        c.setLineWidth(0.4)
        c.line(cx - 4 * mm, cy, cx + 4 * mm, cy)
        c.line(cx, cy - 4 * mm, cx, cy + 4 * mm)

        c.setFillColor(HexColor("#241F1C"))
        c.setFont("Courier-Bold", 7.5)
        c.drawCentredString(cx, cy + 5.5 * mm, f"#{slot + 1}  (76.2 x 50.8 mm)")

        if slot == 0:
            # Place compact header & 100mm ruler cleanly centered inside slot #1/#2 so outer sheet area stays uncluttered
            c.setFont("Times-Bold", 8.5)
            c.drawCentredString(cx, cy - 8.5 * mm, f"{sheet_title} Alignment Grid")
            c.setFont("Helvetica", 6.5)
            c.setFillColor(HexColor("#6B6259"))
            c.drawCentredString(cx, cy - 13.0 * mm, "Hold behind sticker sheet • Actual Size / 100%")
        elif slot == 1:
            ruler_w = 60 * mm
            rx = cx - ruler_w / 2.0
            ry = cy - 10 * mm
            c.setStrokeColor(HexColor("#241F1C"))
            c.setLineWidth(0.6)
            c.line(rx, ry, rx + ruler_w, ry)
            for tick_mm in range(0, 61, 10):
                tx = rx + tick_mm * mm
                c.line(tx, ry, tx, ry + 3.0 * mm)
                c.setFont("Courier", 5.5)
                c.drawCentredString(tx, ry - 3.2 * mm, f"{tick_mm}")

    c.showPage()
    c.save()
    return buf.getvalue()
