#!/usr/bin/env python3
"""階段2：由官方 blocks.json + terrain_texture.json + mojang-blocks.json
自動產生材質對照並做覆蓋率測試。用法: generate_texture_map.py <bc_data路徑>"""
import json, pathlib, re, sys

def load_jsonc(path):
    text = re.sub(r'//.*', '', path.read_text())
    return json.loads(text)

data = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '~/workspace/bc_data').expanduser()
blocks = load_jsonc(data / 'resource_pack/blocks.json')
terrain = load_jsonc(data / 'resource_pack/textures/terrain_texture.json')['texture_data']
mojang = load_jsonc(data / 'metadata/vanilladata_modules/mojang-blocks.json')

def tex_path(key):
    entry = terrain.get(key)
    if not entry:
        return None
    t = entry['textures']
    if isinstance(t, list):
        t = t[0]
    if isinstance(t, dict):
        t = t.get('path')
    return t

result, unknown = {}, []
all_ids = [d['name'] for d in mojang['data_items']] if mojang.get('data_items') else list(blocks)
for bid in all_ids:
    short = bid.replace('minecraft:', '')
    info = blocks.get(short) or blocks.get(bid)
    if not info or 'textures' not in info:
        unknown.append(bid)
        continue
    tex = info['textures']
    if isinstance(tex, str):
        side = top = bottom = tex_path(tex)
    else:
        side = tex_path(tex.get('side') or tex.get('up') or next(iter(tex.values())))
        top = tex_path(tex.get('up') or tex.get('side'))
        bottom = tex_path(tex.get('down') or tex.get('side'))
    if not side:
        unknown.append(bid)
        continue
    result[bid] = {'tex_side': side, 'tex_top': top, 'tex_bottom': bottom}

out = pathlib.Path(__file__).parent / 'generated_texture_map.json'
out.write_text(json.dumps(result, indent=1, ensure_ascii=False))
print(f'總方塊數 {len(all_ids)} / 有材質數 {len(result)} / 未知數 {len(unknown)}')
print('未知清單:', ', '.join(unknown))
