from __future__ import annotations

import io
import math
import struct
import zipfile
from typing import Callable, Literal

TierType = Literal["thin", "standard", "brick"]
OrientationType = Literal["upright", "flat", "spine-down"]

# Exact dimensions matching src/utils/bookGeometry.ts & pdf_engine.py (76.2 mm / 3.00" total wrap)
BOOK_TIER_SPECS: dict[TierType, dict[str, float]] = {
    "thin": {"spine_mm": 8.3, "bulge_mm": 0.9, "cover_mm": 33.95, "height_mm": 50.8},
    "standard": {"spine_mm": 12.4, "bulge_mm": 1.2, "cover_mm": 31.90, "height_mm": 50.8},
    "brick": {"spine_mm": 16.5, "bulge_mm": 1.5, "cover_mm": 29.85, "height_mm": 50.8},
}

TOTAL_WRAP_MM = 76.2
BOARD_THICKNESS_MM = 1.4
PAGE_INSET_MM = 1.0
NFC_RECESS_RADIUS_MM = 12.8  # 25.6 mm diameter for 25 mm NFC tag clearance
NFC_RECESS_DEPTH_MM = 0.7    # Leaves 0.7 mm solid cover wall behind the pocket

Vec3 = tuple[float, float, float]
Tri = tuple[Vec3, Vec3, Vec3]


def get_tier_geometry(tier: TierType) -> dict[str, float]:
    """
    Compute exact curved-spine circular arc geometry so that:
      cover_flat_mm + spine_arc_length_mm + cover_flat_mm == 76.200 mm (3.00").
    """
    spec = BOOK_TIER_SPECS[tier]
    spine_mm = spec["spine_mm"]
    bulge_mm = spec["bulge_mm"]
    height_mm = spec["height_mm"]

    half_t = spine_mm / 2.0
    arc_radius = (half_t ** 2 + bulge_mm ** 2) / (2.0 * bulge_mm)
    half_angle = math.asin(half_t / arc_radius)
    arc_length = 2.0 * arc_radius * half_angle
    cover_flat_mm = (TOTAL_WRAP_MM - arc_length) / 2.0
    total_width_mm = bulge_mm + cover_flat_mm

    return {
        "spine_mm": spine_mm,
        "bulge_mm": bulge_mm,
        "height_mm": height_mm,
        "half_t": half_t,
        "arc_radius": arc_radius,
        "arc_length": arc_length,
        "cover_flat_mm": cover_flat_mm,
        "total_width_mm": total_width_mm,
    }


def _sub(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _cross(a: Vec3, b: Vec3) -> Vec3:
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def _norm(v: Vec3) -> Vec3:
    mag = math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
    if mag < 1e-12:
        return (0.0, 0.0, 0.0)
    return (v[0] / mag, v[1] / mag, v[2] / mag)


def _pack_binary_stl(header_label: str, tris: list[Tri]) -> bytes:
    header = header_label.encode("ascii", errors="ignore")[:80].ljust(80, b"\x00")
    buf = bytearray()
    buf.extend(header)
    buf.extend(struct.pack("<I", len(tris)))
    for v0, v1, v2 in tris:
        n = _norm(_cross(_sub(v1, v0), _sub(v2, v0)))
        buf.extend(
            struct.pack(
                "<12fH",
                n[0], n[1], n[2],
                v0[0], v0[1], v0[2],
                v1[0], v1[1], v1[2],
                v2[0], v2[1], v2[2],
                0,
            )
        )
    return bytes(buf)


def _add_quad(tris: list[Tri], a: Vec3, b: Vec3, c: Vec3, d: Vec3) -> None:
    """Emit quad (a, b, c, d) in CCW outward order."""
    tris.append((a, b, c))
    tris.append((a, c, d))


def _y_samples(spine_mm: float) -> tuple[list[float], int, int]:
    """Monotonic Y breaks across [0, spine_mm] splitting exactly at BOARD_THICKNESS_MM."""
    b = BOARD_THICKNESS_MM
    bot_n, mid_n, top_n = 4, 16, 4
    ys: list[float] = []
    for i in range(bot_n):
        ys.append(b * i / bot_n)
    idx_bot = len(ys)
    for i in range(mid_n):
        ys.append(b + (spine_mm - 2.0 * b) * i / mid_n)
    idx_top = len(ys)
    for i in range(top_n + 1):
        ys.append((spine_mm - b) + b * i / top_n)
    return ys, idx_bot, idx_top


def _x_outer_arc(y: float, geom: dict[str, float]) -> float:
    dy = min(max(y - geom["half_t"], -geom["half_t"]), geom["half_t"])
    dx = math.sqrt(max(0.0, geom["arc_radius"] ** 2 - dy ** 2)) - (
        geom["arc_radius"] - geom["bulge_mm"]
    )
    return geom["bulge_mm"] - dx


def _build_rect_with_circle_pocket(
    outer_loop_uv: list[tuple[float, float]],
    cu: float,
    cv: float,
    radius: float,
    depth: float,
    to_3d: Callable[[float, float, float], Vec3],
    n_seg: int = 64,
) -> list[Tri]:
    """
    Triangulate a flat convex outer loop in local (u, v) plane (u x v == outward normal)
    around a centered circular pocket of depth `depth` into the solid.
    """
    tris: list[Tri] = []
    m_len = len(outer_loop_uv)

    circle_uv: list[tuple[float, float]] = [
        (
            cu + radius * math.cos(2.0 * math.pi * k / n_seg),
            cv + radius * math.sin(2.0 * math.pi * k / n_seg),
        )
        for k in range(n_seg)
    ]

    angles = [math.atan2(v - cv, u - cu) % (2.0 * math.pi) for u, v in outer_loop_uv]
    raw_idx = [round(ang / (2.0 * math.pi) * n_seg) % n_seg for ang in angles]

    c_idx: list[int] = []
    for pos, idx in enumerate(raw_idx):
        if pos == 0:
            c_idx.append(idx)
        else:
            prev = c_idx[-1]
            diff = (idx - prev) % n_seg
            if diff == 0 or diff > n_seg // 2:
                idx = (prev + 1) % n_seg
            c_idx.append(idx)

    for m in range(m_len):
        next_m = (m + 1) % m_len
        u0, v0 = outer_loop_uv[m]
        u1, v1 = outer_loop_uv[next_m]
        l0 = to_3d(u0, v0, 0.0)
        l1 = to_3d(u1, v1, 0.0)

        k_start = c_idx[m]
        k_end = c_idx[next_m]
        steps = (k_end - k_start) % n_seg

        cu_end, cv_end = circle_uv[k_end]
        tris.append((l0, l1, to_3d(cu_end, cv_end, 0.0)))

        for s in range(steps):
            k0 = (k_start + s) % n_seg
            k1 = (k0 + 1) % n_seg
            c0 = to_3d(circle_uv[k0][0], circle_uv[k0][1], 0.0)
            c1 = to_3d(circle_uv[k1][0], circle_uv[k1][1], 0.0)
            tris.append((l0, c1, c0))

    center_bot = to_3d(cu, cv, depth)
    for k in range(n_seg):
        kn = (k + 1) % n_seg
        u0, v0 = circle_uv[k]
        u1, v1 = circle_uv[kn]
        top0 = to_3d(u0, v0, 0.0)
        top1 = to_3d(u1, v1, 0.0)
        bot0 = to_3d(u0, v0, depth)
        bot1 = to_3d(u1, v1, depth)

        _add_quad(tris, top0, top1, bot1, bot0)
        tris.append((center_bot, bot0, bot1))

    return tris


def _build_upright_curved_mesh(
    geom: dict[str, float],
    nfc_recess: bool,
) -> list[Tri]:
    """
    Winning #1 / #1b geometry: standing upright on Z=0 -> height_mm (50.8),
    smooth vertical circular curved spine (0-deg overhang), 1.0 mm cover overhangs
    on top, bottom, and fore-edge, optional 25.6 x 0.7 mm NFC pocket on outer back cover.
    """
    h = geom["height_mm"]
    t = geom["spine_mm"]
    x_hinge = geom["bulge_mm"]
    x_fore_cover = geom["total_width_mm"]
    x_fore_pages = x_fore_cover - PAGE_INSET_MM
    b = BOARD_THICKNESS_MM
    ins = PAGE_INSET_MM

    ys, idx_bot, idx_top = _y_samples(t)
    ny = len(ys) - 1
    zs = [0.0, ins, h - ins, h]
    nz = len(zs) - 1

    def vx(ix: int, iy: int) -> float:
        y = ys[iy]
        if ix == 0:
            return _x_outer_arc(y, geom)
        if ix == 1:
            return _x_outer_arc(y, geom) + b
        if ix == 2:
            return x_fore_pages
        return x_fore_cover

    def pt(ix: int, iy: int, iz: int) -> Vec3:
        return (vx(ix, iy), ys[iy], zs[iz])

    def is_board_y(iy: int) -> bool:
        return iy < idx_bot or iy >= idx_top

    def is_solid(ix: int, iy: int, iz: int) -> bool:
        if not (0 <= ix < 3 and 0 <= iy < ny and 0 <= iz < nz):
            return False
        if ix == 0 or is_board_y(iy):
            return True
        return ix == 1 and iz == 1

    tris: list[Tri] = []
    for ix in range(3):
        for iy in range(ny):
            for iz in range(nz):
                if not is_solid(ix, iy, iz):
                    continue

                if not is_solid(ix - 1, iy, iz):
                    _add_quad(tris, pt(ix, iy, iz), pt(ix, iy, iz + 1), pt(ix, iy + 1, iz + 1), pt(ix, iy + 1, iz))
                if not is_solid(ix + 1, iy, iz):
                    _add_quad(tris, pt(ix + 1, iy, iz), pt(ix + 1, iy + 1, iz), pt(ix + 1, iy + 1, iz + 1), pt(ix + 1, iy, iz + 1))
                if not is_solid(ix, iy - 1, iz):
                    if not (nfc_recess and iy == 0):
                        _add_quad(tris, pt(ix, iy, iz), pt(ix + 1, iy, iz), pt(ix + 1, iy, iz + 1), pt(ix, iy, iz + 1))
                if not is_solid(ix, iy + 1, iz):
                    _add_quad(tris, pt(ix, iy + 1, iz), pt(ix, iy + 1, iz + 1), pt(ix + 1, iy + 1, iz + 1), pt(ix + 1, iy + 1, iz))
                if not is_solid(ix, iy, iz - 1):
                    _add_quad(tris, pt(ix, iy, iz), pt(ix, iy + 1, iz), pt(ix + 1, iy + 1, iz), pt(ix + 1, iy, iz))
                if not is_solid(ix, iy, iz + 1):
                    _add_quad(tris, pt(ix, iy, iz + 1), pt(ix + 1, iy, iz + 1), pt(ix + 1, iy + 1, iz + 1), pt(ix, iy + 1, iz + 1))

    if nfc_recess:
        outer_uv: list[tuple[float, float]] = [
            (vx(0, 0), zs[0]), (vx(1, 0), zs[0]), (vx(2, 0), zs[0]), (vx(3, 0), zs[0]),
            (vx(3, 0), zs[1]), (vx(3, 0), zs[2]), (vx(3, 0), zs[3]),
            (vx(2, 0), zs[3]), (vx(1, 0), zs[3]), (vx(0, 0), zs[3]),
            (vx(0, 0), zs[2]), (vx(0, 0), zs[1]),
        ]
        cu = (x_hinge + x_fore_cover) / 2.0
        tris.extend(
            _build_rect_with_circle_pocket(
                outer_loop_uv=outer_uv,
                cu=cu,
                cv=h / 2.0,
                radius=NFC_RECESS_RADIUS_MM,
                depth=NFC_RECESS_DEPTH_MM,
                to_3d=lambda u, v, d: (u, d, v),
            )
        )

    return tris


def _build_flat_curved_mesh(
    geom: dict[str, float],
    nfc_recess: bool,
) -> list[Tri]:
    """
    Flat back-cover-down curved-spine geometry (Z = 0..spine_mm):
    - Circular curved spine along X_min (max ~22-25 deg overhang, support-free)
    - Crisp 90-deg bottom recess + 45-deg self-supporting top cover flare
    - Optional face-up 25.6 mm NFC pocket at Z=spine_mm
    """
    h = geom["height_mm"]
    t = geom["spine_mm"]
    x_hinge = geom["bulge_mm"]
    x_fore_cover = geom["total_width_mm"]
    x_fore_pages = x_fore_cover - PAGE_INSET_MM
    b = BOARD_THICKNESS_MM
    ins = PAGE_INSET_MM

    zs_all, _, _ = _y_samples(t)
    z_flare_bot = t - b - ins
    z_flare_top = t - b
    zs_set = sorted(set(zs_all + [z_flare_bot, z_flare_top]))

    tris: list[Tri] = []
    y_grid = [0.0, ins, h - ins, h]

    def x_bot_grid(ix: int, z: float) -> float:
        if ix == 0:
            return _x_outer_arc(z, geom)
        if ix == 1:
            return x_fore_pages
        return x_fore_cover

    bot_zs = [z for z in zs_set if z <= b + 1e-9]
    for iz in range(len(bot_zs) - 1):
        z0, z1 = bot_zs[iz], bot_zs[iz + 1]
        for iy in range(3):
            y0, y1 = y_grid[iy], y_grid[iy + 1]
            _add_quad(
                tris,
                (_x_outer_arc(z0, geom), y0, z0),
                (_x_outer_arc(z1, geom), y0, z1),
                (_x_outer_arc(z1, geom), y1, z1),
                (_x_outer_arc(z0, geom), y1, z0),
            )
            _add_quad(
                tris,
                (x_fore_cover, y0, z0),
                (x_fore_cover, y1, z0),
                (x_fore_cover, y1, z1),
                (x_fore_cover, y0, z1),
            )
        for ix in range(2):
            xa0, xb0 = x_bot_grid(ix, z0), x_bot_grid(ix + 1, z0)
            xa1, xb1 = x_bot_grid(ix, z1), x_bot_grid(ix + 1, z1)
            _add_quad(tris, (xa0, 0.0, z0), (xb0, 0.0, z0), (xb1, 0.0, z1), (xa1, 0.0, z1))
            _add_quad(tris, (xa0, h, z0), (xa1, h, z1), (xb1, h, z1), (xb0, h, z0))

    for ix in range(2):
        for iy in range(3):
            y0, y1 = y_grid[iy], y_grid[iy + 1]
            _add_quad(
                tris,
                (x_bot_grid(ix, 0.0), y0, 0.0),
                (x_bot_grid(ix, 0.0), y1, 0.0),
                (x_bot_grid(ix + 1, 0.0), y1, 0.0),
                (x_bot_grid(ix + 1, 0.0), y0, 0.0),
            )
            if not (ix == 0 and iy == 1):
                _add_quad(
                    tris,
                    (x_bot_grid(ix, b), y0, b),
                    (x_bot_grid(ix + 1, b), y0, b),
                    (x_bot_grid(ix + 1, b), y1, b),
                    (x_bot_grid(ix, b), y1, b),
                )

    upper_zs = [z for z in zs_set if z >= b - 1e-9]

    def bounds_at_z(z: float) -> tuple[float, float, float, float]:
        if z <= z_flare_bot + 1e-9:
            return (_x_outer_arc(z, geom), x_fore_pages, ins, h - ins)
        if z < z_flare_top - 1e-9:
            ratio = (z - z_flare_bot) / (z_flare_top - z_flare_bot)
            return (
                _x_outer_arc(z, geom),
                x_fore_pages + ratio * ins,
                ins * (1.0 - ratio),
                h - ins * (1.0 - ratio),
            )
        return (_x_outer_arc(z, geom), x_fore_cover, 0.0, h)

    for iz in range(len(upper_zs) - 1):
        z0, z1 = upper_zs[iz], upper_zs[iz + 1]
        x0a, x0b, y0a, y0b = bounds_at_z(z0)
        x1a, x1b, y1a, y1b = bounds_at_z(z1)
        _add_quad(tris, (x0a, y0a, z0), (x1a, y1a, z1), (x1a, y1b, z1), (x0a, y0b, z0))
        _add_quad(tris, (x0b, y0a, z0), (x0b, y0b, z0), (x1b, y1b, z1), (x1b, y1a, z1))
        _add_quad(tris, (x0a, y0a, z0), (x0b, y0a, z0), (x1b, y1a, z1), (x1a, y1a, z1))
        _add_quad(tris, (x0a, y0b, z0), (x1a, y1b, z1), (x1b, y1b, z1), (x0b, y0b, z0))

    top_rect = [(x_hinge, 0.0), (x_fore_cover, 0.0), (x_fore_cover, h), (x_hinge, h)]
    if nfc_recess:
        cu = (x_hinge + x_fore_cover) / 2.0
        tris.extend(
            _build_rect_with_circle_pocket(
                outer_loop_uv=top_rect,
                cu=cu,
                cv=h / 2.0,
                radius=NFC_RECESS_RADIUS_MM,
                depth=NFC_RECESS_DEPTH_MM,
                to_3d=lambda u, v, d: (u, v, t - d),
            )
        )
    else:
        _add_quad(
            tris,
            (*top_rect[0], t),
            (*top_rect[1], t),
            (*top_rect[2], t),
            (*top_rect[3], t),
        )

    return tris


def generate_book_blank_stl(
    tier: TierType = "standard",
    orientation: OrientationType = "upright",
    nfc_recess: bool = False,
) -> bytes:
    """Generate a watertight, support-free curved-spine binary STL for a mini book blank."""
    geom = get_tier_geometry(tier)
    norm_ori = "flat" if orientation == "flat" else "upright"
    if norm_ori == "flat":
        tris = _build_flat_curved_mesh(geom, nfc_recess=nfc_recess)
    else:
        tris = _build_upright_curved_mesh(geom, nfc_recess=nfc_recess)
    recess_tag = "nfc25" if nfc_recess else "solid"
    header = f"MiniBookshelf curved {tier} {norm_ori} {recess_tag} mm"
    return _pack_binary_stl(header, tris)


def generate_all_tiers_zip(
    orientation: OrientationType = "upright",
    nfc_recess: bool = False,
) -> bytes:
    """Package Thin, Standard, and Brick curved-spine STLs into one ZIP archive."""
    norm_ori = "flat" if orientation == "flat" else "upright"
    suffix = "nfc25" if nfc_recess else "solid"
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for tier in ("thin", "standard", "brick"):
            stl_bytes = generate_book_blank_stl(
                tier=tier,
                orientation=norm_ori,
                nfc_recess=nfc_recess,
            )
            zf.writestr(f"book_blank_{tier}_{norm_ori}_{suffix}.stl", stl_bytes)
    return buf.getvalue()


PLATE_LAYOUT_SPECS: dict[str, dict] = {
    "a1-mini": {
        "bed_mm": 180.0,
        "cols": 4,
        "plates": {
            "mixed-jar": {"thin": 4, "standard": 10, "brick": 4},
            "standard-only": {"standard": 20},
            "brick-only": {"brick": 14},
        },
    },
    "p1s": {
        "bed_mm": 256.0,
        "cols": 5,
        "plates": {
            "mixed-jar": {"thin": 7, "standard": 16, "brick": 7},
            "standard-only": {"standard": 32},
            "brick-only": {"brick": 22},
        },
    },
}


def generate_arranged_plate_stl(
    printer_model: str = "a1-mini",
    plate_category: str = "mixed-jar",
    orientation: OrientationType = "upright",
    nfc_recess: bool = False,
) -> bytes:
    """
    Arrange an entire batch of mini book blanks cleanly onto a single build-plate STL
    matching RESTOCK_PLATES counts for A1 Mini (180 mm) or P1S (256 mm).
    """
    model_key = "p1s" if printer_model == "p1s" else "a1-mini"
    layout = PLATE_LAYOUT_SPECS[model_key]
    counts = layout["plates"].get(plate_category) or layout["plates"]["mixed-jar"]
    bed_mm = float(layout["bed_mm"])
    cols = int(layout["cols"])
    norm_ori: OrientationType = "flat" if orientation == "flat" else "upright"
    gap_mm = 5.0
    safe_limit = bed_mm - 12.0

    tiers_ordered: list[TierType] = []
    for tier_name in ("thin", "standard", "brick"):
        tiers_ordered.extend([tier_name] * int(counts.get(tier_name, 0)))

    # Cache single-mesh triangles per tier so assembly is fast and crisp
    mesh_cache: dict[TierType, tuple[list[Tri], float, float]] = {}
    for tier_name in set(tiers_ordered):
        geom = get_tier_geometry(tier_name)
        if norm_ori == "flat":
            t_tris = _build_flat_curved_mesh(geom, nfc_recess=nfc_recess)
            dx, dy = geom["total_width_mm"], geom["height_mm"]
        else:
            t_tris = _build_upright_curved_mesh(geom, nfc_recess=nfc_recess)
            dx, dy = geom["total_width_mm"], geom["spine_mm"]
        mesh_cache[tier_name] = (t_tris, dx, dy)

    all_tris: list[Tri] = []
    rows = [tiers_ordered[i : i + cols] for i in range(0, len(tiers_ordered), cols)]
    cur_y = 0.0
    max_x = 0.0

    for row in rows:
        row_h = max(mesh_cache[t][2] for t in row)
        if norm_ori == "flat" and cur_y + row_h > safe_limit:
            break
        cur_x = 0.0
        for tier_name in row:
            base_tris, dx, _ = mesh_cache[tier_name]
            for (v0, v1, v2) in base_tris:
                all_tris.append(
                    (
                        (v0[0] + cur_x, v0[1] + cur_y, v0[2]),
                        (v1[0] + cur_x, v1[1] + cur_y, v1[2]),
                        (v2[0] + cur_x, v2[1] + cur_y, v2[2]),
                    )
                )
            cur_x += dx + gap_mm
            max_x = max(max_x, cur_x - gap_mm)
        cur_y += row_h + gap_mm

    total_y = max(0.0, cur_y - gap_mm)
    assert max_x <= safe_limit and total_y <= safe_limit, (
        f"Arranged plate ({max_x:.1f}x{total_y:.1f} mm) exceeds safe bed limit {safe_limit:.1f} mm"
    )

    recess_tag = "nfc25" if nfc_recess else "solid"
    header = f"MiniBookshelf {model_key} {plate_category} {norm_ori} {recess_tag}"
    return _pack_binary_stl(header, all_tris)
