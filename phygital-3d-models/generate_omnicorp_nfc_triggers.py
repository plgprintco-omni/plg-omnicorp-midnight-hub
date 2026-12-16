import math
import os
import zipfile

OUT_DIR = os.path.dirname(os.path.abspath(__file__))

# ==============================================================================
# WATERTIGHT CSG / PRISM MESH BUILDER FOR NATIVE MULTI-OBJECT .3MF EXPORT
# (Zero external dependencies — loads directly into Anycubic Slicer Next!)
# ==============================================================================
class MeshPart:
    def __init__(self, name, color_hex="#111827"):
        self.name = name
        self.color_hex = color_hex
        self.vertices = []
        self.triangles = []
        self._vmap = {}

    def add_vertex(self, x, y, z):
        key = (round(x, 4), round(y, 4), round(z, 4))
        if key not in self._vmap:
            self._vmap[key] = len(self.vertices)
            self.vertices.append(key)
        return self._vmap[key]

    def add_tri(self, p1, p2, p3):
        i1 = self.add_vertex(*p1)
        i2 = self.add_vertex(*p2)
        i3 = self.add_vertex(*p3)
        if i1 != i2 and i2 != i3 and i1 != i3:
            self.triangles.append((i1, i2, i3))

    def add_quad(self, p1, p2, p3, p4):
        # CCW quad p1 -> p2 -> p3 -> p4
        self.add_tri(p1, p2, p3)
        self.add_tri(p1, p3, p4)

    def add_cylinder(self, cx, cy, z0, z1, r, segments=64):
        pts_bot = []
        pts_top = []
        for i in range(segments):
            ang = 2.0 * math.pi * i / segments
            px = cx + r * math.cos(ang)
            py = cy + r * math.sin(ang)
            pts_bot.append((px, py, z0))
            pts_top.append((px, py, z1))
        c_bot = (cx, cy, z0)
        c_top = (cx, cy, z1)
        for i in range(segments):
            nxt = (i + 1) % segments
            # Bottom cap (normal -Z)
            self.add_tri(c_bot, pts_bot[nxt], pts_bot[i])
            # Top cap (normal +Z)
            self.add_tri(c_top, pts_top[i], pts_top[nxt])
            # Outer wall
            self.add_quad(pts_bot[i], pts_bot[nxt], pts_top[nxt], pts_top[i])

    def add_ring(self, cx, cy, z0, z1, r_inner, r_outer, segments=64, rot_deg=0.0):
        """Watertight annular ring / hollow hex prism (used around NTAG215 & magnet cavities!)."""
        rot = math.radians(rot_deg)
        in_b, in_t, out_b, out_t = [], [], [], []
        for i in range(segments):
            ang = rot + 2.0 * math.pi * i / segments
            ca, sa = math.cos(ang), math.sin(ang)
            in_b.append((cx + r_inner * ca, cy + r_inner * sa, z0))
            in_t.append((cx + r_inner * ca, cy + r_inner * sa, z1))
            out_b.append((cx + r_outer * ca, cy + r_outer * sa, z0))
            out_t.append((cx + r_outer * ca, cy + r_outer * sa, z1))
        for i in range(segments):
            nxt = (i + 1) % segments
            # Bottom annular face (-Z)
            self.add_quad(in_b[i], out_b[i], out_b[nxt], in_b[nxt])
            # Top annular face (+Z)
            self.add_quad(out_t[i], in_t[i], in_t[nxt], out_t[nxt])
            # Outer wall (+R)
            self.add_quad(out_b[i], out_b[nxt], out_t[nxt], out_t[i])
            # Inner cavity wall (-R)
            self.add_quad(in_b[nxt], in_b[i], in_t[i], in_t[nxt])

    def add_box(self, x0, y0, z0, x1, y1, z1):
        b00 = (x0, y0, z0); b10 = (x1, y0, z0); b11 = (x1, y1, z0); b01 = (x0, y1, z0)
        t00 = (x0, y0, z1); t10 = (x1, y0, z1); t11 = (x1, y1, z1); t01 = (x0, y1, z1)
        self.add_quad(b00, b01, b11, b10)  # Bottom (-Z)
        self.add_quad(t00, t10, t11, t01)  # Top (+Z)
        self.add_quad(b00, b10, t10, t00)  # Front (-Y)
        self.add_quad(b11, b01, t01, t11)  # Back (+Y)
        self.add_quad(b01, b00, t00, t01)  # Left (-X)
        self.add_quad(b10, b11, t11, t10)  # Right (+X)


def write_3mf(filepath, title, parts):
    content_types = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>'
        '</Types>'
    )
    rels = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>'
        '</Relationships>'
    )

    xml_lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">',
        f'  <metadata name="Title">{title}</metadata>',
        '  <metadata name="Designer">PLG OMNIcorp Inc. (Rondu Bethea)</metadata>',
        '  <resources>'
    ]

    obj_ids = []
    for idx, part in enumerate(parts, start=1):
        obj_ids.append(idx)
        xml_lines.append(f'    <object id="{idx}" name="{part.name}" type="model">')
        xml_lines.append('      <mesh>')
        xml_lines.append('        <vertices>')
        for vx, vy, vz in part.vertices:
            xml_lines.append(f'          <vertex x="{vx:.4f}" y="{vy:.4f}" z="{vz:.4f}"/>')
        xml_lines.append('        </vertices>')
        xml_lines.append('        <triangles>')
        for v1, v2, v3 in part.triangles:
            xml_lines.append(f'          <triangle v1="{v1}" v2="{v2}" v3="{v3}"/>')
        xml_lines.append('        </triangles>')
        xml_lines.append('      </mesh>')
        xml_lines.append('    </object>')

    # Assemble all color parts into a single locked parent assembly so Anycubic Slicer Next keeps exact alignment!
    assy_id = len(parts) + 1
    xml_lines.append(f'    <object id="{assy_id}" name="{title}" type="model">')
    xml_lines.append('      <components>')
    for oid in obj_ids:
        xml_lines.append(f'        <component objectid="{oid}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>')
    xml_lines.append('      </components>')
    xml_lines.append('    </object>')
    xml_lines.append('  </resources>')
    xml_lines.append('  <build>')
    xml_lines.append(f'    <item objectid="{assy_id}"/>')
    xml_lines.append('  </build>')
    xml_lines.append('</model>')

    with zipfile.ZipFile(filepath, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", content_types)
        zf.writestr("_rels/.rels", rels)
        zf.writestr("3D/3dmodel.model", "\n".join(xml_lines))
    print(f"  + Exported multi-color .3MF: {os.path.basename(filepath)} ({len(parts)} color parts)")


# ==============================================================================
# MODEL 1: OMNI_NFC_Trigger_Coin.3mf (Ø40mm × 4.0mm + Internal Ø25.6×0.8mm NTAG215)
# Pause at Z = 2.20mm (Start of Layer 12 @ 0.20mm) -> Drop NTAG215 -> Resume!
# ==============================================================================
def build_trigger_coin():
    base = MeshPart("1_Coin_Body_Deeplee_Black_PLA", "#111827")
    # Solid floor: Z = 0.0 -> 1.40 mm
    base.add_cylinder(0, 0, 0.0, 1.40, 20.0, segments=72)
    # NTAG215 Cavity Wall: Z = 1.40 -> 2.20 mm (inner radius 12.8mm = Ø25.6mm pocket!)
    base.add_ring(0, 0, 1.40, 2.20, 12.8, 20.0, segments=72)
    # Top Sealing Roof: Z = 2.20 -> 3.40 mm
    base.add_cylinder(0, 0, 2.20, 3.40, 20.0, segments=72)

    rim = MeshPart("2_Outer_Halo_Rim_Cyan_PETG", "#06b6d4")
    rim.add_ring(0, 0, 3.40, 4.00, 16.8, 19.6, segments=72)
    rim.add_ring(0, 0, 3.40, 4.00, 9.5, 11.2, segments=6)  # Inner HexHolomap Ring

    crest = MeshPart("3_OMNI_Core_Emblem_Gold_PLA", "#fbbf24")
    # Raised Diamond / Sovereign Core + 4 Cardinal Crosshair Bars ("<=2 Tile Lock")
    crest.add_cylinder(0, 0, 3.40, 4.00, 4.8, segments=4)
    crest.add_box(-15.0, -1.1, 3.40, -11.6, 1.1, 4.00)
    crest.add_box(11.6, -1.1, 3.40, 15.0, 1.1, 4.00)
    crest.add_box(-1.1, -15.0, 3.40, 1.1, -11.6, 4.00)
    crest.add_box(-1.1, 11.6, 3.40, 1.1, 15.0, 4.00)

    write_3mf(os.path.join(OUT_DIR, "OMNI_NFC_Trigger_Coin.3mf"), "OMNI_NFC_Trigger_Coin", [base, rim, crest])


# ==============================================================================
# MODEL 2: OMNI_Magnetic_Desk_Kobra_Badge.3mf (Hex Shield Ø56mm × 4.6mm)
# - Bottom face: Central Ø8.3mm × 2.1mm Neodymium Magnet press-fit pocket
#   OR clean outer ring + sealed NTAG215 cavity at Z = 2.20..3.00mm (Pause @ Z=3.00mm!)
# ==============================================================================
def build_magnetic_badge():
    body = MeshPart("1_Hex_Shield_Body_Black_PLA", "#0f172a")
    # Bottom magnet collar: Z = 0.0 -> 2.10 mm (leaves central Ø8.3mm magnet pocket!)
    body.add_ring(0, 0, 0.0, 2.10, 4.15, 28.0, segments=6, rot_deg=30.0)
    # Mid bridge above magnet: Z = 2.10 -> 2.30 mm
    body.add_cylinder(0, 0, 2.10, 2.30, 28.0, segments=6)
    # Sealed NTAG215 Pocket layer: Z = 2.30 -> 3.10 mm (Ø25.6mm internal cavity; Pause @ Z=3.10mm!)
    body.add_ring(0, 0, 2.30, 3.10, 12.8, 28.0, segments=36)
    # Top Sealing Plate: Z = 3.10 -> 4.00 mm
    body.add_cylinder(0, 0, 3.10, 4.00, 28.0, segments=6)

    border = MeshPart("2_Hex_Armor_Bezel_iSanmate_Purple_PETG", "#a855f7")
    border.add_ring(0, 0, 4.00, 4.60, 23.2, 27.5, segments=6)

    sigil = MeshPart("3_Sovereign_Citadel_Crest_Cyan_PLA", "#22d3ee")
    # 3 Concentric stepped Holomap Citadels + Vertical Spire
    sigil.add_ring(0, 0, 4.00, 4.60, 13.0, 16.0, segments=6)
    sigil.add_cylinder(0, 0, 4.00, 4.60, 7.2, segments=6)
    sigil.add_box(-1.6, -19.5, 4.00, 1.6, 19.5, 4.60)

    write_3mf(os.path.join(OUT_DIR, "OMNI_Magnetic_Desk_Kobra_Badge.3mf"), "OMNI_Magnetic_Desk_Kobra_Badge", [body, border, sigil])


# ==============================================================================
# MODEL 3: OMNI_5x_Hex_Recipe_Chip.3mf (36mm Stackable Batch Token + NTAG215)
# Pause at Z = 2.00mm (Start of Layer 11 @ 0.20mm) -> Drop NTAG215 -> Resume!
# ==============================================================================
def build_recipe_hex_chip():
    chip = MeshPart("1_Hex_Chip_Base_Black_PLA", "#1e293b")
    chip.add_cylinder(0, 0, 0.0, 1.20, 19.5, segments=6)
    chip.add_ring(0, 0, 1.20, 2.00, 12.8, 19.5, segments=36)
    chip.add_cylinder(0, 0, 2.00, 3.20, 19.5, segments=6)

    accent = MeshPart("2_Batch_Ring_Gold_PLA", "#f59e0b")
    accent.add_ring(0, 0, 3.20, 3.80, 15.2, 18.8, segments=6)
    # "5X" / Roman V Bars on top face
    accent.add_box(-5.2, -7.0, 3.20, -2.4, 7.0, 3.80)
    accent.add_box(2.4, -7.0, 3.20, 5.2, 7.0, 3.80)
    accent.add_box(-2.4, -7.0, 3.20, 2.4, -4.0, 3.80)

    write_3mf(os.path.join(OUT_DIR, "OMNI_5x_Hex_Recipe_Chip.3mf"), "OMNI_5x_Hex_Recipe_Chip", [chip, accent])


# ==============================================================================
# MODEL 4: OMNI_Cardputer_Adv_NFC_Dock.3mf
# Fits M5Stack Cardputer-Adv (84.0 × 54.0 × 19.6 mm -> 85.4 × 20.8 mm cradle slot)
# + Left-side clearance for HY2.0-4P Grove NFC cable & USB-C charging
# + Front NTAG215 Tap Pedestal (tap phone right on the front lip of the dock!)
# ==============================================================================
def build_cardputer_dock():
    # Overall footprint: X = -46..+46 (92mm), Y = -34..+32 (66mm)
    dock = MeshPart("1_Cardputer_Adv_Dock_Body_Black_PLA", "#090d16")
    # Heavy stable baseplate (Z = 0 -> 5.0mm)
    dock.add_box(-46.0, -34.0, 0.0, 46.0, 32.0, 5.0)
    # Front lip retainer wall (holds Cardputer bottom edge, leaves keyboard & screen 100% clear: Z = 5.0 -> 13.0mm)
    dock.add_box(-46.0, -12.0, 5.0, 46.0, -7.0, 13.0)
    # Rear high angled backrest tower (supports 84mm wide chassis: Z = 5.0 -> 38.0mm)
    dock.add_box(-46.0, 14.2, 5.0, 46.0, 28.0, 38.0)
    dock.add_box(-46.0, 20.0, 5.0, 46.0, 32.0, 24.0)  # Rear anti-tip buttress
    # Right side cheek wall (X = +42.7..+46.0, Z = 5.0 -> 26.0mm)
    dock.add_box(42.7, -12.0, 5.0, 46.0, 20.0, 26.0)
    # Left side low guide ONLY (Z = 5.0 -> 8.5mm) -> leaves 100% open clearance for left-side USB-C, Power switch & HY2.0-4P Grove port!
    dock.add_box(-46.0, -12.0, 5.0, -42.7, 20.0, 8.5)

    nfc_pad = MeshPart("2_Front_NFC_Tap_Pedestal_Cyan_PETG", "#06b6d4")
    # Raised front tap puck on the dock apron (-34.. -13 Y) with internal Ø25.6mm NTAG215 pocket (Pause @ Z=6.4mm!)
    nfc_pad.add_ring(0.0, -23.0, 5.0, 6.0, 12.8, 15.5, segments=48)
    nfc_pad.add_cylinder(0.0, -23.0, 6.0, 6.8, 15.5, segments=48)

    trim = MeshPart("3_OMNIcorp_Trim_Bars_Gold_PLA", "#fbbf24")
    trim.add_box(-38.0, -12.2, 8.0, 38.0, -11.4, 10.5)
    trim.add_cylinder(0.0, -23.0, 6.8, 7.3, 6.0, segments=6)

    write_3mf(os.path.join(OUT_DIR, "OMNI_Cardputer_Adv_NFC_Dock.3mf"), "OMNI_Cardputer_Adv_NFC_Dock", [dock, nfc_pad, trim])


if __name__ == "__main__":
    print("\nGenerating PLG OMNIcorp Multi-Color .3MF Phygital Models...")
    build_trigger_coin()
    build_magnetic_badge()
    build_recipe_hex_chip()
    build_cardputer_dock()
    print(f"\n>>> ALL 4 MULTI-COLOR .3MF FILES READY IN: {OUT_DIR} <<<")