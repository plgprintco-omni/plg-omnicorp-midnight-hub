// ============================================================================
// PLG OMNIcorp Inc. • Midnight City Phygital NFC Trigger & Badge Suite
// Tuned for Anycubic Kobra X / Kobra 3 Max (ACE Pro) @ 0.20mm Layer Height
// ============================================================================

/* [Select Model & Render Part] */
// Which phygital reward to generate:
model_type = "magnetic_badge"; // [trigger_coin:Ø40mm NFC Trigger Coin, magnetic_badge:56mm Hex Magnetic Kobra/Desk Badge, hex_recipe_chip:36mm Stackable Recipe Hex-Chip, cardputer_dock:M5Stack Cardputer-Adv 25-Deg NFC Desk Dock]

// Export all parts assembled, or isolate individual color bodies for ACE Pro multi-color:
render_part = "all"; // [all:Preview Full Assembly, base_body:Color 1 - Base Body (Black PLA), accent_rim:Color 2 - Rim / Bezel (Cyan or Purple PETG), emblem_text:Color 3 - Raised Crest & Custom Text (Gold Silk PLA)]

/* [Custom Engraving Text] */
top_label    = "OMNICORP";
center_icon  = "10,37";
bottom_label = "ZERO IDLE";

/* [NTAG215 & Neodymium Magnet Tolerances] */
// Standard Ø25mm NTAG215 coin/sticker -> 25.6mm pocket gives 0.3mm radial clearance
nfc_tag_diameter = 25.6;
nfc_tag_thickness = 0.80; // 4 layers @ 0.20mm (Pause print right at top of cavity!)

// Rear press-fit neodymium magnets (for magnetic_badge & cardputer_dock):
magnet_diameter  = 8.25; // Fits 8x2mm magnets cleanly
magnet_thickness = 2.10;

$fn = 96;

// ============================================================================
// HELPER MODULES
// ============================================================================
module hex_prism(radius, height, chamfer = 0.8) {
    hull() {
        translate([0, 0, chamfer])
            cylinder(r = radius, h = height - 2 * chamfer, $fn = 6);
        cylinder(r = radius - chamfer, h = height, $fn = 6);
    }
}

module ntag215_cavity(z_floor) {
    translate([0, 0, z_floor])
        cylinder(d = nfc_tag_diameter, h = nfc_tag_thickness + 0.02);
}

module embossed_badge_labels(z_base, z_height, scale_factor = 1.0) {
    linear_extrude(height = z_height) {
        translate([0, 10.5 * scale_factor, 0])
            text(top_label, size = 3.3 * scale_factor, font = "Consolas:style=Bold", halign = "center", valign = "center");
        translate([0, 0, 0])
            text(center_icon, size = 4.6 * scale_factor, font = "Consolas:style=Bold", halign = "center", valign = "center");
        translate([0, -10.5 * scale_factor, 0])
            text(bottom_label, size = 3.0 * scale_factor, font = "Consolas:style=Bold", halign = "center", valign = "center");
    }
}

// ============================================================================
// 1. Ø40mm × 4.0mm NFC TRIGGER COIN (Pause @ Z = 2.20mm / Start of Layer 12)
// ============================================================================
module build_trigger_coin() {
    coin_d = 40.0;
    base_h = 3.40;
    emb_h  = 0.60;

    if (render_part == "all" || render_part == "base_body") {
        color("#111827")
        difference() {
            cylinder(d = coin_d, h = base_h);
            // Internal sealed NTAG215 cavity from Z = 1.40mm to Z = 2.20mm
            ntag215_cavity(1.40);
            // Bottom alignment ring groove
            translate([0, 0, -0.05])
                difference() {
                    cylinder(d = 34.0, h = 0.45);
                    cylinder(d = 31.6, h = 0.50);
                }
        }
    }

    if (render_part == "all" || render_part == "accent_rim") {
        color("#06b6d4")
        translate([0, 0, base_h]) {
            difference() {
                cylinder(d = coin_d - 0.8, h = emb_h);
                translate([0, 0, -0.05]) cylinder(d = coin_d - 4.4, h = emb_h + 0.1);
            }
            // 4 Tile-Lock Crosshair ticks
            for (a = [0, 90, 180, 270])
                rotate([0, 0, a])
                    translate([coin_d/2 - 4.4, -1.0, 0])
                        cube([2.6, 2.0, emb_h]);
        }
    }

    if (render_part == "all" || render_part == "emblem_text") {
        color("#fbbf24")
        translate([0, 0, base_h])
            embossed_badge_labels(0, emb_h, 0.86);
    }
}

// ============================================================================
// 2. 56mm HEX MAGNETIC DESK & KOBRA-X BADGE (Pause @ Z = 3.20mm / Layer 17)
// ============================================================================
module build_magnetic_badge() {
    hex_r  = 28.0;
    base_h = 4.00;
    emb_h  = 0.60;

    if (render_part == "all" || render_part == "base_body") {
        color("#0f172a")
        difference() {
            hex_prism(hex_r, base_h, 0.8);
            // Dual rear 8x2mm neodymium magnet pockets (spaced left & right of center)
            for (mx = [-13.5, 13.5])
                translate([mx, 0, -0.05])
                    cylinder(d = magnet_diameter, h = magnet_thickness + 0.05);
            // Centered internal NTAG215 cavity at Z = 2.40mm -> 3.20mm (zero overlap with rear magnets!)
            ntag215_cavity(2.40);
            // Top lanyard / keychain slot
            translate([0, hex_r - 5.2, -0.1])
                hull() {
                    translate([-3.0, 0, 0]) cylinder(d = 3.2, h = base_h + 1.0);
                    translate([ 3.0, 0, 0]) cylinder(d = 3.2, h = base_h + 1.0);
                }
        }
    }

    if (render_part == "all" || render_part == "accent_rim") {
        color("#a855f7")
        translate([0, 0, base_h])
        difference() {
            cylinder(r = hex_r - 0.9, h = emb_h, $fn = 6);
            translate([0, 0, -0.05]) cylinder(r = hex_r - 3.8, h = emb_h + 0.1, $fn = 6);
            translate([0, hex_r - 5.2, -0.1])
                hull() {
                    translate([-4.2, 0, 0]) cylinder(d = 5.0, h = emb_h + 0.3);
                    translate([ 4.2, 0, 0]) cylinder(d = 5.0, h = emb_h + 0.3);
                }
        }
    }

    if (render_part == "all" || render_part == "emblem_text") {
        color("#fbbf24")
        translate([0, -1.2, base_h])
            embossed_badge_labels(0, emb_h, 1.05);
    }
}

// ============================================================================
// 3. 36mm STACKABLE RECIPE HEX-CHIP (Pause @ Z = 2.00mm / Start of Layer 11)
// ============================================================================
module build_hex_recipe_chip() {
    r_hex  = 19.5;
    base_h = 3.20;
    emb_h  = 0.60;

    if (render_part == "all" || render_part == "base_body") {
        color("#1e293b")
        difference() {
            cylinder(r = r_hex, h = base_h, $fn = 6);
            ntag215_cavity(1.20);
            // Stackable bottom recess matching top hex rim!
            translate([0, 0, -0.05])
                difference() {
                    cylinder(r = r_hex - 1.0, h = 0.65, $fn = 6);
                    cylinder(r = r_hex - 3.4, h = 0.70, $fn = 6);
                }
        }
    }

    if (render_part == "all" || render_part == "accent_rim") {
        color("#06b6d4")
        translate([0, 0, base_h])
        difference() {
            cylinder(r = r_hex - 1.2, h = emb_h, $fn = 6);
            translate([0, 0, -0.05]) cylinder(r = r_hex - 3.2, h = emb_h + 0.1, $fn = 6);
        }
    }

    if (render_part == "all" || render_part == "emblem_text") {
        color("#fbbf24")
        translate([0, 0, base_h])
            embossed_badge_labels(0, emb_h, 0.72);
    }
}

// ============================================================================
// 4. M5STACK CARDPUTER-ADV 25° MAGNETIC DESK & KOBRA-X NFC DOCK
//    Chassis: 84.0 x 54.0 x 19.6 mm -> Slot: 85.4 x 20.8 mm @ 25° tilt
//    Left wall opened for HY2.0-4P Grove NFC cable + USB-C + Power switch!
// ============================================================================
module build_cardputer_dock() {
    slot_w = 85.4;
    slot_d = 20.8;

    if (render_part == "all" || render_part == "base_body") {
        color("#090d16")
        difference() {
            union() {
                // Base apron + front NFC tap stage
                translate([-46, -34, 0]) cube([92, 68, 5.0]);
                // Angled cradle block
                translate([-46, -10, 4.8]) cube([92, 42, 33.0]);
            }
            // 25-degree tilted Cardputer-Adv pocket
            translate([0, 4.0, 9.5])
                rotate([-25, 0, 0])
                    translate([-slot_w/2, -slot_d/2, 0])
                        cube([slot_w, slot_d, 65.0]);

            // Front screen & 56-key keyboard cutout (keeps full keyboard accessible while docked!)
            translate([-40.5, -25.0, 11.5])
                cube([81.0, 26.0, 40.0]);

            // Left-side open cable channel for HY2.0-4P Grove I2C NFC unit + USB-C port
            translate([-48.0, -14.0, 8.2])
                cube([10.0, 38.0, 35.0]);

            // Front apron sealed NTAG215 cavity (Pause @ Z = 3.20mm!)
            translate([0, -22.5, 2.40])
                cylinder(d = nfc_tag_diameter, h = nfc_tag_thickness + 0.02);

            // 4 Rear/Bottom 8x2mm magnet pockets for steel desk / printer frame mounting
            for (mx = [-32, 32], my = [-24, 22])
                translate([mx, my, -0.05])
                    cylinder(d = magnet_diameter, h = magnet_thickness + 0.05);
        }
    }

    if (render_part == "all" || render_part == "accent_rim") {
        color("#06b6d4")
        translate([0, -22.5, 5.0])
            difference() {
                cylinder(d = 29.0, h = 0.8);
                translate([0, 0, -0.05]) cylinder(d = 25.0, h = 0.9);
            }
    }

    if (render_part == "all" || render_part == "emblem_text") {
        color("#fbbf24")
        translate([0, -22.5, 5.0])
            linear_extrude(height = 0.8) {
                translate([0, 3.2, 0]) text("TAP NFC", size = 3.2, font = "Consolas:style=Bold", halign = "center", valign = "center");
                translate([0, -3.2, 0]) text(top_label, size = 2.8, font = "Consolas:style=Bold", halign = "center", valign = "center");
            }
    }
}

// ============================================================================
// DISPATCHER
// ============================================================================
if (model_type == "trigger_coin")      build_trigger_coin();
else if (model_type == "magnetic_badge") build_magnetic_badge();
else if (model_type == "hex_recipe_chip") build_hex_recipe_chip();
else if (model_type == "cardputer_dock") build_cardputer_dock();