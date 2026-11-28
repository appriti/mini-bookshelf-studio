from __future__ import annotations

import io
import math
import struct
import zipfile
from typing import Callable, Literal

TierType = Literal["thin", "standard", "brick"]
OrientationType = Literal["spine-down", "flat"]

# Exact dimensions matching src/utils/bookGeometry.ts & pdf_engine.py
BOOK_TIER_SPECS: dict[TierType, dict[str, float]] = {
    "thin": {"spine_mm": 8.3, "cover_mm": 33.95, "height_mm": 50.8},
    "standard": {"spine_mm": 12.4, "cover_mm": 31.90, "height_mm": 50.8},
    "brick": {"spine_mm": 16.5, "cover_mm": 29.85, "height_mm": 50.8},
}

BOARD_THICKNESS_MM = 1.4
PAGE_INSET_MM = 1.0
NFC_RECESS_RADIUS_MM = 12.8  # 25.6 mm diameter for 25 mm NFC tag clearance
NFC_RECESS_DEPTH_MM = 0.7    # Leaves 0.7 mm solid cover wall behind the pocket

Vec3 = tuple[float, float, float]
Tri = tuple[Vec3, Vec3, Vec3]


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
    Triangulate a flat polygonal outer loop in a local 2D (u, v) plane
    whose outward normal is (u x v), replacing the interior with a watertight
    cylindrical pocket of depth `depth` into the solid (`+depth` in to_3d).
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

    # Map each outer perimeter vertex monotonically onto the circle vertices
    angles = [math.atan2(v - cv, u - cu) % (2.0 * math.pi) for u, v in outer_loop_uv]
    raw_idx = [round(ang / (2.0 * math.pi) * n_seg) % n_seg for ang in angles]

    # Ensure strictly monotonic non-colliding indices in CCW loop order
    c_idx: list[int] = []
    for pos, idx in enumerate(raw_idx):
        if pos == 0:
            c_idx.append(idx)
        else:
            prev = c_idx[-1]
            # Step forward monotonically in modular ring
            diff = (idx - prev) % n_seg
            if diff == 0 or diff > n_seg // 2:
                idx = (prev + 1) % n_seg
            c_idx.append(idx)

    # Top face ring bridging outer_loop_uv -> circle_uv (depth = 0)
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

    # Cylindrical pocket walls & pocket floor disk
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


def _build_spine_down_mesh(
    height_mm: float,
    spine_mm: float,
    cover_mm: float,
    nfc_recess: bool,
) -> list[Tri]:
    """
    Build a 0-overhang upright book blank resting on its spine (Z=0):
    X = height_mm (50.8), Y = spine_mm (8.3/12.4/16.5), Z = cover_mm.
    """
    h = height_mm
    t = spine_mm
    w = cover_mm
    b = BOARD_THICKNESS_MM
    ins = PAGE_INSET_MM

    xs = [0.0, ins, h - ins, h]
    ys = [0.0, b, t - b, t]
    zs = [0.0, b, w - ins, w]

    def pt(ix: int, iy: int, iz: int) -> Vec3:
        return (xs[ix], ys[iy], zs[iz])

    def is_solid(ix: int, iy: int, iz: int) -> bool:
        if not (0 <= ix < 3 and 0 <= iy < 3 and 0 <= iz < 3):
            return False
        if iy in (0, 2):  # Front & back cover boards
            return True
        if iz == 0:       # Spine resting flat on Z=0 bed
            return True
        return ix == 1 and iz == 1  # Recessed inner page block

    tris: list[Tri] = []

    for ix in range(3):
        for iy in range(3):
            for iz in range(3):
                if not is_solid(ix, iy, iz):
                    continue

                # -X face
                if not is_solid(ix - 1, iy, iz):
                    _add_quad(tris, pt(ix, iy, iz), pt(ix, iy, iz + 1), pt(ix, iy + 1, iz + 1), pt(ix, iy + 1, iz))
                # +X face
                if not is_solid(ix + 1, iy, iz):
                    _add_quad(tris, pt(ix + 1, iy, iz), pt(ix + 1, iy + 1, iz), pt(ix + 1, iy + 1, iz + 1), pt(ix + 1, iy, iz + 1))
                # -Y face
                if not is_solid(ix, iy - 1, iz):
                    _add_quad(tris, pt(ix, iy, iz), pt(ix + 1, iy, iz), pt(ix + 1, iy, iz + 1), pt(ix, iy, iz + 1))
                # +Y face (defer iy==2 outer face if cutting circular NFC recess)
                if not is_solid(ix, iy + 1, iz):
                    if not (nfc_recess and iy == 2):
                        _add_quad(tris, pt(ix, iy + 1, iz), pt(ix, iy + 1, iz + 1), pt(ix + 1, iy + 1, iz + 1), pt(ix + 1, iy + 1, iz))
                # -Z face
                if not is_solid(ix, iy, iz - 1):
                    _add_quad(tris, pt(ix, iy, iz), pt(ix, iy + 1, iz), pt(ix + 1, iy + 1, iz), pt(ix + 1, iy, iz))
                # +Z face
                if not is_solid(ix, iy, iz + 1):
                    _add_quad(tris, pt(ix, iy, iz + 1), pt(ix + 1, iy, iz + 1), pt(ix + 1, iy + 1, iz + 1), pt(ix, iy + 1, iz + 1))

    if nfc_recess:
        # Outer Y=t perimeter in (u=z, v=x) order so (u x v) = +Z x +X = +Y
        # CCW loop around +Y boundary:
        outer_uv: list[tuple[float, float]] = [
            (zs[0], xs[0]), (zs[1], xs[0]), (zs[2], xs[0]), (zs[3], xs[0]),
            (zs[3], xs[1]), (zs[3], xs[2]), (zs[3], xs[3]),
            (zs[2], xs[3]), (zs[1], xs[3]), (zs[0], xs[3]),
            (zs[0], xs[2]), (zs[0], xs[1]),
        ]
        tris.extend(
            _build_rect_with_circle_pocket(
                outer_loop_uv=outer_uv,
                cu=w / 2.0,
                cv=h / 2.0,
                radius=NFC_RECESS_RADIUS_MM,
                depth=NFC_RECESS_DEPTH_MM,
                to_3d=lambda u, v, d: (v, t - d, u),
            )
        )

    return tris


def _build_flat_bevel_mesh(
    height_mm: float,
    spine_mm: float,
    cover_mm: float,
    nfc_recess: bool,
) -> list[Tri]:
    """
    Build a flat back-cover-down book blank resting on Z=0:
    X = cover_mm, Y = height_mm (50.8), Z = spine_mm (8.3/12.4/16.5).
    Uses a 45-degree bevel flare under the top cover board so page overhangs need zero supports.
    """
    w = cover_mm
    h = height_mm
    t = spine_mm
    b = BOARD_THICKNESS_MM
    ins = PAGE_INSET_MM

    z0 = 0.0
    z1 = b
    z2 = t - b - ins
    z3 = t - b
    z4 = t

    xs = [0.0, w - ins, w]       # ix = 0, 1
    ys = [0.0, ins, h - ins, h]  # iy = 0, 1, 2

    def p(ix: int, iy: int, z: float) -> Vec3:
        return (xs[ix], ys[iy], z)

    tris: list[Tri] = []

    # 1. Bottom base Z=0 (-Z outward) across all 6 cells (matches rim vertices cleanly)
    for ix in range(2):
        for iy in range(3):
            a = p(ix, iy, z0)
            b_pt = p(ix, iy + 1, z0)
            c = p(ix + 1, iy + 1, z0)
            d = p(ix + 1, iy, z0)
            _add_quad(tris, a, b_pt, c, d)

    # 2. Inner shelf step at Z=z1 (+Z outward) on the 5 outer rim cells (excluding center cell (0,1))
    for ix in range(2):
        for iy in range(3):
            if ix == 0 and iy == 1:
                continue
            a = p(ix, iy, z1)
            b_pt = p(ix + 1, iy, z1)
            c = p(ix + 1, iy + 1, z1)
            d = p(ix, iy + 1, z1)
            _add_quad(tris, a, b_pt, c, d)

    # 3. Outer side walls of bottom cover Z=z0..z1 walking the 10-point perimeter CCW in XY
    perim_base: list[tuple[int, int]] = [
        (0, 0), (1, 0), (2, 0),
        (2, 1), (2, 2), (2, 3),
        (1, 3), (0, 3),
        (0, 2), (0, 1),
    ]
    for idx in range(len(perim_base)):
        i0, j0 = perim_base[idx]
        i1, j1 = perim_base[(idx + 1) % len(perim_base)]
        _add_quad(tris, p(i0, j0, z0), p(i1, j1, z0), p(i1, j1, z1), p(i0, j0, z1))

    # 4. Recessed vertical page block walls Z=z1..z2 (cell (0,1) corners: [0, w-ins] x [ins, h-ins])
    inner_ring = [(0, 1), (1, 1), (1, 2), (0, 2)]
    for idx in range(4):
        i0, j0 = inner_ring[idx]
        i1, j1 = inner_ring[(idx + 1) % 4]
        _add_quad(tris, p(i0, j0, z1), p(i1, j1, z1), p(i1, j1, z2), p(i0, j0, z2))

    # 5. 45-degree self-supporting bevel walls Z=z2..z3 lofting inner_ring -> outer 4 corners
    outer_corners_uv: list[tuple[float, float]] = [(0.0, 0.0), (w, 0.0), (w, h), (0.0, h)]
    inner_corners_xy: list[tuple[float, float]] = [(xs[i], ys[j]) for i, j in inner_ring]
    for idx in range(4):
        nxt = (idx + 1) % 4
        ax, ay = inner_corners_xy[idx]
        bx, by = inner_corners_xy[nxt]
        cx, cy = outer_corners_uv[nxt]
        dx, dy = outer_corners_uv[idx]
        _add_quad(tris, (ax, ay, z2), (bx, by, z2), (cx, cy, z3), (dx, dy, z3))

    # 6. Top cover straight outer walls Z=z3..z4
    for idx in range(4):
        nxt = (idx + 1) % 4
        ax, ay = outer_corners_uv[idx]
        bx, by = outer_corners_uv[nxt]
        _add_quad(tris, (ax, ay, z3), (bx, by, z3), (bx, by, z4), (ax, ay, z4))

    # 7. Top surface Z=z4 (+Z outward), plain or with 25 mm NFC pocket
    if nfc_recess:
        tris.extend(
            _build_rect_with_circle_pocket(
                outer_loop_uv=outer_corners_uv,
                cu=w / 2.0,
                cv=h / 2.0,
                radius=NFC_RECESS_RADIUS_MM,
                depth=NFC_RECESS_DEPTH_MM,
                to_3d=lambda u, v, d: (u, v, z4 - d),
            )
        )
    else:
        _add_quad(tris, (0.0, 0.0, z4), (w, 0.0, z4), (w, h, z4), (0.0, h, z4))

    return tris


def generate_book_blank_stl(
    tier: TierType = "standard",
    orientation: OrientationType = "spine-down",
    nfc_recess: bool = False,
) -> bytes:
    """Generate a watertight, support-free binary STL for a mini book blank."""
    spec = BOOK_TIER_SPECS[tier]
    if orientation == "flat":
        tris = _build_flat_bevel_mesh(
            height_mm=spec["height_mm"],
            spine_mm=spec["spine_mm"],
            cover_mm=spec["cover_mm"],
            nfc_recess=nfc_recess,
        )
    else:
        tris = _build_spine_down_mesh(
            height_mm=spec["height_mm"],
            spine_mm=spec["spine_mm"],
            cover_mm=spec["cover_mm"],
            nfc_recess=nfc_recess,
        )
    recess_tag = "nfc25" if nfc_recess else "solid"
    header = f"MiniBookshelf {tier} {orientation} {recess_tag} mm"
    return _pack_binary_stl(header, tris)


def generate_all_tiers_zip(
    orientation: OrientationType = "spine-down",
    nfc_recess: bool = False,
) -> bytes:
    """Package Thin, Standard, and Brick exact-fit STLs into one ZIP archive."""
    suffix = "nfc25" if nfc_recess else "solid"
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for tier in ("thin", "standard", "brick"):
            stl_bytes = generate_book_blank_stl(
                tier=tier,
                orientation=orientation,
                nfc_recess=nfc_recess,
            )
            zf.writestr(f"book_blank_{tier}_{orientation}_{suffix}.stl", stl_bytes)
    return buf.getvalue()
