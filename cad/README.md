# Mini Bookshelf Studio — 3D Blank & Shelf CAD Files

All three miniature book blank tiers sit **100% flat on `Z = 0`** (zero bottom overhang, zero supports needed) with a **gently curved spine** and exact **76.20 mm (3.00") wrapped perimeter** (`Back Cover + Curved Spine Arc + Front Cover = 76.20 mm`), so one pre-cut **2" × 3" Avery 94237** label wraps every book with zero trimming.

## Standardized Blank Dimensions
| Tier | Page Count | Spine Chord | Spine Curve | Height | Wrap Total | Ready STL |
| --- | --- | --- | --- | --- | --- | --- |
| Thin | Under 250 pp | 8.0 mm | 1.0 mm arc | 50.8 mm | 76.20 mm | `stl/blank_thin_8mm.stl` |
| Standard | 250–450 pp | 12.0 mm | 1.4 mm arc | 50.8 mm | 76.20 mm | `stl/blank_standard_12mm.stl` |
| Brick | 450+ pp | 16.0 mm | 1.8 mm arc | 50.8 mm | 76.20 mm | `stl/blank_brick_16mm.stl` |

## Files
- `book_blank.scad` — Parametric OpenSCAD model with flat `Z = 0` base, curved spine, `bookGen`-inspired cover overhang, vertical fore-edge page-edge grooves, top recessed page block (`0.8 mm`), and centered 25.5 mm circular NFC tag recess.
- `restock_plate.scad` — Bulk plate arranger for Bambu Lab A1 Mini (180×180 mm) and P1S (256×256 mm).
- `yearly_shelf_cubby.scad` — Modular 3-tier yearly mini-shelf cubby (~110–125 books/year).
- `generate_stls.py` — Pure-Python manifold STL generator creating `cad/stl/*.stl` (verified watertight with zero open edges).

## Printing Tips
- **Filament:** Matte Ivory or Warm Bone White PLA.
- **Orientation:** Print standing upright (`Z = 0` flat on the build plate) — **no supports needed** and **no brim needed** on clean textured PEI.
- **Pre-sliced Restock Plates:** Export `.gcode.3mf` plates from Bambu Studio into `backend/data/plates/` as:
  - `plate_mixed_jar_restock.gcode.3mf`
  - `plate_standard_blanks.gcode.3mf`
  - `plate_brick_blanks.gcode.3mf`
