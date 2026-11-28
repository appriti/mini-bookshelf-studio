// Ex Libris — Bulk Restock Build Plate Layout
// Export pre-sliced .gcode.3mf plates from Bambu Studio for A1 Mini (180x180) & P1S (256x256)

use <book_blank.scad>

printer = "a1-mini";    // "a1-mini" | "p1s"
plate_mode = "mixed";   // "mixed" | "standard" | "brick"

spacing_x = 19.5;
spacing_y = 38.0;

module render_plate() {
    if (printer == "a1-mini" && plate_mode == "mixed") {
        // 18 blanks: 10 Standard, 4 Thin, 4 Brick (6 cols x 3 rows)
        tiers = [
            "thin", "thin", "standard", "standard", "standard", "standard",
            "standard", "standard", "standard", "standard", "standard", "standard",
            "thin", "thin", "brick", "brick", "brick", "brick"
        ];
        for (i = [0 : len(tiers) - 1]) {
            col = i % 6;
            row = floor(i / 6);
            translate([col * spacing_x, row * spacing_y, 0])
                rounded_book_blank(tiers[i]);
        }
    } else if (printer == "a1-mini" && plate_mode == "standard") {
        // 20 Standard blanks (5 cols x 4 rows)
        for (i = [0 : 19]) {
            col = i % 5;
            row = floor(i / 5);
            translate([col * 22.0, row * 37.0, 0])
                rounded_book_blank("standard");
        }
    } else if (printer == "a1-mini" && plate_mode == "brick") {
        // 14 Brick blanks
        for (i = [0 : 13]) {
            col = i % 5;
            row = floor(i / 5);
            translate([col * 24.0, row * 37.0, 0])
                rounded_book_blank("brick");
        }
    } else {
        // P1S 30 Mixed blanks (6 cols x 5 rows)
        for (i = [0 : 29]) {
            col = i % 6;
            row = floor(i / 6);
            t = (i < 7) ? "thin" : (i < 23) ? "standard" : "brick";
            translate([col * 28.0, row * 40.0, 0])
                rounded_book_blank(t);
        }
    }
}

render_plate();
