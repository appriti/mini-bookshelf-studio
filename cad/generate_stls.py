"""Generate support-free, curved-spine, watertight binary STL files for the 3 book blank tiers.

Every blank sits 100% flat on Z = 0 (zero bottom overhangs) and has a gently curved
spine whose arc length + front cover + back cover equals an exact 76.20 mm (3.00")
perimeter for zero-cutting 2" x 3" Avery 94237 labels:
  - Thin     (<250 pp):  8.0 mm width (1.0 mm spine curve) x 50.8 mm height
  - Standard (250-450): 12.0 mm width (1.4 mm spine curve) x 50.8 mm height
  - Brick    (450+ pp): 16.0 mm width (1.8 mm spine curve) x 50.8 mm height
"""

from __future__ import annotations

import math
import struct
from collections import Counter
from pathlib import Path

OUT_DIR = Path(__file__).resolve().parent / "stl"

# (tier_name, spine_chord_mm, spine_bulge_mm, height_mm)
TIERS = [
    ("thin", 8.0, 1.0, 50.8),
    ("standard", 12.0, 1.4, 50.8),
    ("brick", 16.0, 1.8, 50.8),
]


def _spine_curve_points(sw: float, bulge: float, segments: int = 16) -> list[tuple[float, float]]:
    return [
        (sw * i / segments, -bulge * math.sin(math.pi * i / segments))
        for i in range(segments + 1)
    ]


def _polyline_length(pts: list[tuple[float, float]]) -> float:
    return sum(
        math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])
        for i in range(len(pts) - 1)
    )


def _normal(p1, p2, p3):
    ux, uy, uz = p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]
    vx, vy, vz = p3[0] - p1[0], p3[1] - p1[1], p3[2] - p1[2]
    nx = uy * vz - uz * vy
    ny = uz * vx - ux * vz
    nz = ux * vy - uy * vx
    mag = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
    return (nx / mag, ny / mag, nz / mag)


def _signed_volume(tris: list[tuple[tuple[float, float, float], ...]]) -> float:
    vol = 0.0
    for p1, p2, p3 in tris:
        vol += (
            p1[0] * (p2[1] * p3[2] - p2[2] * p3[1])
            - p1[1] * (p2[0] * p3[2] - p2[2] * p3[0])
            + p1[2] * (p2[0] * p3[1] - p2[1] * p3[0])
        ) / 6.0
    return vol


def _verify_manifold(tris: list[tuple[tuple[float, float, float], ...]], label: str) -> None:
    def _q(p):
        return (round(p[0], 5), round(p[1], 5), round(p[2], 5))

    directed = Counter()
    undirected = Counter()
    for a, b, c in tris:
        qa, qb, qc = _q(a), _q(b), _q(c)
        for u, v in ((qa, qb), (qb, qc), (qc, qa)):
            directed[(u, v)] += 1
            undirected[tuple(sorted((u, v)))] += 1

    bad_undirected = sum(1 for cnt in undirected.values() if cnt != 2)
    bad_directed = sum(1 for (u, v), cnt in directed.items() if cnt != 1 or directed[(v, u)] != 1)
    vol = _signed_volume(tris)
    if bad_undirected or bad_directed or vol <= 0:
        bad_u = [(k, v) for k, v in undirected.items() if v != 2][:8]
        raise AssertionError(
            f"Non-manifold STL ({label}): bad_undirected={bad_undirected}, "
            f"bad_directed={bad_directed}, signed_vol={vol:.2f}, sample={bad_u}"
        )


def _add_quad(tris: list, p0, p1, p2, p3) -> None:
    """Emit two CCW triangles for quad (p0 -> p1 -> p2 -> p3)."""
    tris.append((p0, p1, p2))
    tris.append((p0, p2, p3))


def build_curved_blank_stl(
    sw: float,
    bulge: float,
    height: float,
    label: str,
) -> tuple[bytes, float, float]:
    """Builds a pure outer-skin watertight curved-spine blank flat on Z=0."""
    spine_pts = _spine_curve_points(sw, bulge, segments=16)
    spine_arc = _polyline_length(spine_pts)
    cover_depth = (76.2 - spine_arc) / 2.0

    cover_t = 1.15
    y_hinge = 2.0
    y_page = cover_depth - 0.9
    z_page = height - 0.8

    inner_x_list: list[float] = [cover_t]
    pitch = 1.4
    x_cur = cover_t + 0.7
    while x_cur + 0.6 < sw - cover_t:
        inner_x_list.append(x_cur)
        inner_x_list.append(x_cur + 0.3)
        inner_x_list.append(x_cur + 0.6)
        x_cur += pitch
    inner_x_list.append(sw - cover_t)

    fore_y_by_x: dict[float, float] = {}
    for idx, ix in enumerate(inner_x_list):
        if 0 < idx < len(inner_x_list) - 1 and idx % 3 == 2:
            fore_y_by_x[ix] = y_page - 0.32
        else:
            fore_y_by_x[ix] = y_page

    all_x = sorted({0.0, cover_t, *inner_x_list, sw - cover_t, sw})

    def _y_spine(x: float) -> float:
        return -bulge * math.sin(math.pi * x / sw)

    def _y_fore(x: float) -> float:
        return fore_y_by_x.get(x, y_page)

    def _is_inner_col(x0: float, x1: float) -> bool:
        mid = (x0 + x1) / 2.0
        return cover_t < mid < sw - cover_t

    tris: list = []

    # 1. Spine Band (y_spine -> y_hinge) + Body Band (y_hinge -> y_fore) bottom & top caps
    for i in range(len(all_x) - 1):
        x0, x1 = all_x[i], all_x[i + 1]
        ys0, ys1 = _y_spine(x0), _y_spine(x1)
        yf0, yf1 = _y_fore(x0), _y_fore(x1)
        tz = z_page if _is_inner_col(x0, x1) else height

        # Spine Band: Bottom (normal -Z), Top (normal +Z), Curved Front Wall (normal ~ -Y)
        _add_quad(tris, (x0, ys0, 0.0), (x0, y_hinge, 0.0), (x1, y_hinge, 0.0), (x1, ys1, 0.0))
        _add_quad(tris, (x0, ys0, height), (x1, ys1, height), (x1, y_hinge, height), (x0, y_hinge, height))
        _add_quad(tris, (x0, ys0, 0.0), (x1, ys1, 0.0), (x1, ys1, height), (x0, ys0, height))

        # Body Band: Bottom (normal -Z), Top (normal +Z)
        _add_quad(tris, (x0, y_hinge, 0.0), (x0, yf0, 0.0), (x1, yf1, 0.0), (x1, y_hinge, 0.0))
        _add_quad(tris, (x0, y_hinge, tz), (x1, y_hinge, tz), (x1, yf1, tz), (x0, yf0, tz))

        if _is_inner_col(x0, x1):
            # Step wall at y = y_hinge (normal +Y, z_page -> height)
            _add_quad(
                tris,
                (x1, y_hinge, z_page),
                (x0, y_hinge, z_page),
                (x0, y_hinge, height),
                (x1, y_hinge, height),
            )
            # Fore-edge page wall (normal +Y, 0 -> z_page)
            _add_quad(tris, (x1, yf1, 0.0), (x0, yf0, 0.0), (x0, yf0, z_page), (x1, yf1, z_page))

    # 2. Projecting Left & Right Cover Boards (y_page -> cover_depth, z = 0..height)
    for bx0, bx1 in ((0.0, cover_t), (sw - cover_t, sw)):
        # Bottom (normal -Z) & Top (normal +Z)
        _add_quad(tris, (bx0, y_page, 0.0), (bx0, cover_depth, 0.0), (bx1, cover_depth, 0.0), (bx1, y_page, 0.0))
        _add_quad(tris, (bx0, y_page, height), (bx1, y_page, height), (bx1, cover_depth, height), (bx0, cover_depth, height))
        # Fore-edge board tip (normal +Y, single quad 0..height)
        _add_quad(tris, (bx1, cover_depth, 0.0), (bx0, cover_depth, 0.0), (bx0, cover_depth, height), (bx1, cover_depth, height))

    # 3. Outer Left Wall (x = 0, normal -X) and Outer Right Wall (x = sw, normal +X)
    for y_a, y_b in ((0.0, y_hinge), (y_hinge, y_page), (y_page, cover_depth)):
        _add_quad(tris, (0.0, y_b, 0.0), (0.0, y_a, 0.0), (0.0, y_a, height), (0.0, y_b, height))
        _add_quad(tris, (sw, y_a, 0.0), (sw, y_b, 0.0), (sw, y_b, height), (sw, y_a, height))

    # 4. Inner Board Step Walls at x = cover_t (normal +X) and x = sw - cover_t (normal -X)
    # Exposed above pages along y_hinge -> y_page (z_page -> height)
    _add_quad(
        tris,
        (cover_t, y_hinge, z_page),
        (cover_t, y_page, z_page),
        (cover_t, y_page, height),
        (cover_t, y_hinge, height),
    )
    _add_quad(
        tris,
        (sw - cover_t, y_page, z_page),
        (sw - cover_t, y_hinge, z_page),
        (sw - cover_t, y_hinge, height),
        (sw - cover_t, y_page, height),
    )
    # Full height inner walls along projecting boards y_page -> cover_depth:
    # 3-triangle fan sharing (x, y_page, z_page) on the y_page edge without splitting cover_depth
    tris.append(((cover_t, y_page, 0.0), (cover_t, cover_depth, 0.0), (cover_t, y_page, z_page)))
    tris.append(((cover_t, cover_depth, 0.0), (cover_t, cover_depth, height), (cover_t, y_page, z_page)))
    tris.append(((cover_t, y_page, z_page), (cover_t, cover_depth, height), (cover_t, y_page, height)))

    tris.append(((sw - cover_t, cover_depth, 0.0), (sw - cover_t, y_page, 0.0), (sw - cover_t, y_page, z_page)))
    tris.append(((sw - cover_t, cover_depth, height), (sw - cover_t, cover_depth, 0.0), (sw - cover_t, y_page, z_page)))
    tris.append(((sw - cover_t, y_page, height), (sw - cover_t, cover_depth, height), (sw - cover_t, y_page, z_page)))

    _verify_manifold(tris, label)

    header = f"Ex Libris 50.8mm Support-Free Curved-Spine {label}".encode("ascii").ljust(80, b" ")
    chunks = [header, struct.pack("<I", len(tris))]
    for p1, p2, p3 in tris:
        n = _normal(p1, p2, p3)
        chunks.append(
            struct.pack(
                "<12fH",
                n[0],
                n[1],
                n[2],
                p1[0],
                p1[1],
                p1[2],
                p2[0],
                p2[1],
                p2[2],
                p3[0],
                p3[1],
                p3[2],
                0,
            )
        )
    return b"".join(chunks), spine_arc, cover_depth


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for tier, sw, bulge, height in TIERS:
        stl_bytes, arc, cd = build_curved_blank_stl(sw, bulge, height, tier)
        out_path = OUT_DIR / f"blank_{tier}_{int(sw)}mm.stl"
        out_path.write_bytes(stl_bytes)
        wrap_total = cd + arc + cd
        print(
            f"Generated {out_path} ({len(stl_bytes)} bytes) | "
            f"spine_arc={arc:.2f}mm, depth={cd:.2f}mm, wrap={wrap_total:.2f}mm | MANIFOLD OK"
        )


if __name__ == "__main__":
    main()
