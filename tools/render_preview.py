#!/usr/bin/env python3
"""離線投影預覽渲染器：讀 hologram 幾何與 render controller 形狀開關，
等角投影畫出每個 shape_index 的形狀，交付前目視檢查形狀與方向。"""
import json, math, pathlib, sys
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent
geo = json.loads((ROOT / 'BlockCounter_RP/models/entity/hologram_cube.geo.json').read_text())
bones = geo['minecraft:geometry'][0]['bones']
rc = json.loads((ROOT / 'BlockCounter_RP/render_controllers/hologram_block.render_controllers.json').read_text())
ctrl = list(rc['render_controllers'].values())[0]
visibility = {}
for entry in ctrl.get('part_visibility', []):
    for name, cond in entry.items():
        visibility.setdefault(name, []).append(cond)

def bone_visible(name, shape, connections):
    conds = visibility.get(name)
    if not conds:
        return True
    for cond in conds:
        expr = cond.replace("query.property('custom:shape_index')", str(shape))
        expr = expr.replace("query.property('custom:multi_face')", '0')
        for d, v in connections.items():
            expr = expr.replace(f"query.property('custom:connection_{d}')", str(v))
        expr = expr.replace('&&', ' and ').replace('||', ' or ')
        try:
            if eval(expr, {'__builtins__': {}}, {}):
                return True
        except Exception:
            pass
    return False

def render(shape, yaw_deg=0, connections=None, size=180):
    connections = connections or {'north': 1, 'south': 1, 'east': 1, 'west': 1}
    img = Image.new('RGB', (size, size), (135, 206, 235))
    d = ImageDraw.Draw(img)
    yaw = math.radians(yaw_deg)
    cubes = []
    for bone in bones:
        if bone['name'].startswith('face_') or not bone_visible(bone['name'], shape, connections):
            continue
        rot = bone.get('rotation', [0, 0, 0])
        pivot = bone.get('pivot', [0, 0, 0])
        for cube in bone.get('cubes', []):
            o, s = cube['origin'], cube['size']
            pts = []
            for dx in (0, s[0]):
                for dy in (0, s[1]):
                    for dz in (0, s[2]):
                        x, y, z = o[0] + dx, o[1] + dy, o[2] + dz
                        # bone rotation (x axis tilt for wall torch etc.)
                        if rot[0]:
                            a = math.radians(rot[0])
                            y, z = pivot[1] + (y - pivot[1]) * math.cos(a) - (z - pivot[2]) * math.sin(a), \
                                   pivot[2] + (y - pivot[1]) * math.sin(a) + (z - pivot[2]) * math.cos(a)
                        # entity yaw
                        x, z = x * math.cos(yaw) - z * math.sin(yaw), x * math.sin(yaw) + z * math.cos(yaw)
                        pts.append((x, y, z))
            cubes.append(pts)
    # isometric project, painter sort by depth
    def proj(p):
        x, y, z = p
        return (size / 2 + (x - z) * 3.2, size * 0.72 + (x + z) * 1.85 - y * 3.7)
    faces = [(0, 1, 3, 2), (4, 5, 7, 6), (0, 1, 5, 4), (2, 3, 7, 6), (0, 2, 6, 4), (1, 3, 7, 5)]
    shades = [(200, 160, 90), (170, 130, 70), (150, 115, 60), (130, 100, 55), (220, 180, 110), (110, 85, 45)]
    all_faces = []
    for pts in cubes:
        for fi, f in enumerate(faces):
            depth = sum(pts[i][0] + pts[i][2] for i in f)
            all_faces.append((depth, [proj(pts[i]) for i in f], shades[fi]))
    for _, poly, col in sorted(all_faces, key=lambda t: t[0]):
        d.polygon(poly, fill=col, outline=(60, 45, 25))
    return img

SHAPE_NAMES = ['FULL','SLAB_B','SLAB_T','THIN','STAIRS_B','STAIRS_T','WALL','FENCE','PANE','DOOR',
 'TRAP_B','TRAP_T','TRAP_OPEN','BUTTON','TORCH','RAIL','SIGN','CHAIN','GATE','LANTERN','PLANT',
 'SCAFFOLD','WALL_SIGN','WALL_TORCH','PRESSURE','BUSH','CHEST']

if __name__ == '__main__':
    cols, cell = 7, 180
    rows = math.ceil(len(SHAPE_NAMES) / cols)
    sheet = Image.new('RGB', (cols * cell, rows * (cell + 18)), (240, 240, 240))
    d = ImageDraw.Draw(sheet)
    for i, name in enumerate(SHAPE_NAMES):
        x, y = (i % cols) * cell, (i // cols) * (cell + 18)
        sheet.paste(render(i), (x, y + 18))
        d.text((x + 6, y + 4), f'{i} {name}', fill=(0, 0, 0))
    out = sys.argv[1] if len(sys.argv) > 1 else 'preview.png'
    sheet.save(out)
    print('saved', out, len(SHAPE_NAMES), 'shapes')
