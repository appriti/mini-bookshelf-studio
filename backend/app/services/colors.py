from __future__ import annotations

import io
import math
from PIL import Image


def parse_hex(hex_str: str) -> tuple[int, int, int]:
    clean = hex_str.strip().lstrip("#")
    if len(clean) == 3:
        clean = "".join(c * 2 for c in clean)
    clean = (clean + "000000")[:6]
    val = int(clean, 16)
    return (val >> 16) & 255, (val >> 8) & 255, val & 255


def to_hex(r: int, g: int, b: int) -> str:
    return f"#{max(0, min(255, round(r))):02x}{max(0, min(255, round(g))):02x}{max(0, min(255, round(b))):02x}"


def get_relative_luminance(hex_str: str) -> float:
    r, g, b = parse_hex(hex_str)
    channels = []
    for c in (r, g, b):
        srgb = c / 255.0
        channels.append(srgb / 12.92 if srgb <= 0.03928 else ((srgb + 0.055) / 1.055) ** 2.4)
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]


def get_spine_ink_color(bg_hex: str) -> str:
    lum = get_relative_luminance(bg_hex)
    contrast_white = (1.0 + 0.05) / (lum + 0.05)
    contrast_charcoal = (lum + 0.05) / (0.011 + 0.05)
    return "#F9F6F0" if contrast_white >= contrast_charcoal else "#1C1917"


def _color_distance(a: tuple[float, float, float], b: tuple[float, float, float]) -> float:
    return math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)


def _saturation(rgb: tuple[float, float, float]) -> float:
    mx = max(rgb)
    mn = min(rgb)
    return 0.0 if mx == 0 else (mx - mn) / mx


def extract_palette_from_bytes(image_bytes: bytes) -> list[str] | None:
    try:
        with Image.open(io.BytesIO(image_bytes)) as img:
            rgba = img.convert("RGBA").resize((32, 32), Image.Resampling.BILINEAR)
            buckets: dict[tuple[int, int, int], list[float]] = {}
            pixels = (
                rgba.get_flattened_data()
                if hasattr(rgba, "get_flattened_data")
                else rgba.getdata()
            )
            for r, g, b, a in pixels:
                if a < 128:
                    continue
                qr = round(r / 24) * 24
                qg = round(g / 24) * 24
                qb = round(b / 24) * 24
                key = (qr, qg, qb)
                if key not in buckets:
                    buckets[key] = [float(r), float(g), float(b), 1.0]
                else:
                    buckets[key][0] += r
                    buckets[key][1] += g
                    buckets[key][2] += b
                    buckets[key][3] += 1.0

            if not buckets:
                return None

            ranked = []
            for r_sum, g_sum, b_sum, count in buckets.values():
                rgb = (r_sum / count, g_sum / count, b_sum / count)
                score = count * (1.0 + _saturation(rgb) * 1.4)
                ranked.append((score, rgb))
            ranked.sort(key=lambda item: item[0], reverse=True)

            chosen: list[tuple[float, float, float]] = []
            for _, rgb in ranked:
                if all(_color_distance(prev, rgb) > 46.0 for prev in chosen):
                    chosen.append(rgb)
                    if len(chosen) == 4:
                        break

            for _, rgb in ranked:
                if len(chosen) >= 4:
                    break
                if rgb not in chosen:
                    chosen.append(rgb)

            fallbacks = [
                (44.0, 66.0, 63.0),
                (184.0, 93.0, 59.0),
                (232.0, 216.0, 190.0),
                (94.0, 114.0, 97.0),
            ]
            while len(chosen) < 4:
                chosen.append(fallbacks[len(chosen)])

            return [to_hex(int(c[0]), int(c[1]), int(c[2])) for c in chosen[:4]]
    except Exception:
        return None
