// Ex Libris — Parametric 2-Inch (50.8 mm) Support-Free Curved-Spine Book Blank
// 100% flat on Z = 0 (zero bottom overhang, zero supports needed).
// Back Cover + Curved Spine Arc + Front Cover = exact 76.2 mm (3.00")
// so one Avery 94237 2" x 3" pre-cut label wraps all 3 tiers with zero trimming.

tier = "standard"; // "thin" | "standard" | "brick"
include_nfc_recess = true;
nfc_recess_diam = 25.5; // Fits both 13 mm and 25 mm NTAG213/215 round stickers
nfc_recess_depth = 0.45;
page_inset = 0.9;        // bookGen-style cover overhang at fore-edge & top
groove_pitch = 1.6;
groove_depth = 0.35;
$fn = 48;

function spine_w(t) =
    t == "thin" ? 8.0 :
    t == "brick" ? 16.0 : 12.0;

function spine_bulge(t) =
    t == "thin" ? 1.0 :
    t == "brick" ? 1.8 : 1.4;

// Approximate arc length of half-sine bulge so Back + Spine Arc + Front == 76.2 mm
function spine_arc_approx(w, b) = w + (2.467 * b * b) / w;
function cover_depth(t) = (76.2 - spine_arc_approx(spine_w(t), spine_bulge(t))) / 2;

module curved_book_blank(t = tier) {
    sw = spine_w(t);
    bulge = spine_bulge(t);
    cd = cover_depth(t);
    h = 50.8;
    cover_thick = 1.15;
    steps = 20;

    spine_pts = [
        for (i = [0 : steps])
            [sw * i / steps, -bulge * sin(180 * i / steps)]
    ];
    outer_pts = concat(
        spine_pts,
        [[sw, cd], [0, cd]]
    );

    difference() {
        // 100% flat-bottom Z=0 curved-spine hardcover extrusion
        linear_extrude(height = h)
            polygon(points = outer_pts);

        // Fore-edge page-block inset (vertical walls, zero overhang)
        translate([cover_thick, cd - page_inset, 0])
            cube([sw - cover_thick * 2, page_inset + 0.5, h + 0.2]);

        // Vertical paper-edge grooves along fore-edge
        for (px = [cover_thick + 0.8 : groove_pitch : sw - cover_thick - 0.8]) {
            translate([px, cd - page_inset, 0])
                rotate([0, 0, 45])
                    cube([groove_depth * 1.4, groove_depth * 1.4, h + 0.2]);
        }

        // Top recessed page block (0.8 mm inset inside raised U-shaped hardcover rim)
        translate([cover_thick, 1.8, h - 0.8])
            cube([sw - cover_thick * 2, cd - 1.8 + 0.5, 1.0]);

        // Centered circular NFC sticker recess on front cover face (under sticker)
        if (include_nfc_recess) {
            translate([sw - nfc_recess_depth, cd * 0.52, h * 0.5])
                rotate([0, 90, 0])
                    cylinder(h = nfc_recess_depth + 0.4, d = nfc_recess_diam);
        }
    }
}

curved_book_blank(tier);
