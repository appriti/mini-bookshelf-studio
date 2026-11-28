// Ex Libris — Modular Stackable Yearly Mini-Shelf Cubby
// Designed for 50.8 mm tall mini books (~110-125 books per 3-tier cubby)

year_label = "2026";
cubby_width = 460;   // ~18.1 inches wide (approx 4.5 linear feet across 3 tiers)
tier_height = 60;    // 50.8 mm book + ~9 mm clearance
shelf_depth = 48;
wall_thick = 5.0;

module yearly_cubby() {
    total_h = wall_thick * 4 + tier_height * 3;

    difference() {
        // Outer box frame
        cube([cubby_width, shelf_depth, total_h]);

        // 3 interior book tiers
        for (tier = [0 : 2]) {
            z_pos = wall_thick + tier * (tier_height + wall_thick);
            translate([wall_thick, -1, z_pos])
                cube([cubby_width - wall_thick * 2, shelf_depth - wall_thick + 1, tier_height]);
        }
    }

    // Swappable front year plaque at top center
    translate([cubby_width / 2 - 22, -2.5, total_h - wall_thick - 1])
        cube([44, 3, 7]);
}

yearly_cubby();
