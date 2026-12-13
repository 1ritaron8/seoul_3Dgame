"""Batch a static GLB while retaining all oriented geometry and readable sign artwork.

Run after export_web_scene.py and bake_web_ambient.py. Requires local Pillow/numpy
only during asset authoring; browsers need neither. No external downloads.
"""
import hashlib
import io
import json
import math
from collections import defaultdict
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from web_gltf import read_glb, accessor, geometry_signature, Writer

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / 'work/miniature'
doc, binary = read_glb(WORK / 'source.glb')
ao = np.load(WORK / 'ambient.npz')
writer = Writer()
out = writer.doc
out['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071},
                   {'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]
before_signature, triangles = geometry_signature(doc, binary)


def image_for(material):
    tex = material['pbrMetallicRoughness']['baseColorTexture']
    assert tex.get('texCoord', 0) == 0 and 'extensions' not in tex
    image = doc['images'][doc['textures'][tex['index']]['source']]
    view = doc['bufferViews'][image['bufferView']]
    start = view.get('byteOffset', 0)
    return Image.open(io.BytesIO(binary[start:start + view['byteLength']])).convert('RGBA')


def add_texture(image, repeat=False):
    data = io.BytesIO()
    image.save(data, format='PNG', optimize=True)
    out['images'].append({'name': f'miniature_texture_{len(out["images"])}',
                          'bufferView': writer.view(data.getvalue()), 'mimeType': 'image/png'})
    out['textures'].append({'sampler': int(repeat), 'source': len(out['images']) - 1})
    return len(out['textures']) - 1


def material(name, texture=None, alpha='OPAQUE'):
    pbr = {'metallicFactor': 0, 'roughnessFactor': .88}
    if texture is not None:
        pbr['baseColorTexture'] = {'index': texture}
    result = {'name': name, 'doubleSided': True, 'pbrMetallicRoughness': pbr}
    if alpha != 'OPAQUE':
        result['alphaMode'] = alpha
    out['materials'].append(result)
    return len(out['materials']) - 1


# Repeating surfaces must retain their original UVs; they never enter an atlas.
repeat_ids = set()
for mesh in doc['meshes']:
    for p in mesh['primitives']:
        if 'TEXCOORD_0' in p['attributes']:
            uv = accessor(doc, binary, p['attributes']['TEXCOORD_0'])
            if uv.min() < -.00001 or uv.max() > 1.00001:
                repeat_ids.add(p['material'])

mapping, images, source_pixels = {}, {}, 0
opaque = material('Miniature_matte_vertex_color')
# Small, reusable ceramic pattern for the existing wall-shell material. The .64m
# repeat is an art choice, not a newly measured facade dimension.
ceramic = Image.new('RGBA', (128, 128), (249, 245, 234, 255))
draw = ImageDraw.Draw(ceramic)
for row in range(4):
    for col in range(4):
        shade = [253, 249, 245, 251][(row * 3 + col) % 4]
        draw.rectangle((col * 32 + 1, row * 32 + 1, col * 32 + 30, row * 32 + 30), fill=(shade, shade, shade - 4, 255))
        draw.line((col * 32, row * 32, col * 32 + 31, row * 32), fill=(226, 222, 212, 255))
        draw.line((col * 32, row * 32, col * 32, row * 32 + 31), fill=(226, 222, 212, 255))
wall_material = material('Miniature_ceramic_shell', add_texture(ceramic, True))
for mid, m in enumerate(doc['materials']):
    pbr = m.get('pbrMetallicRoughness', {})
    if 'baseColorTexture' not in pbr:
        # Keep each transparent pane separate so its depth order remains correct.
        target_material = material(m['name'], alpha='BLEND') if m.get('alphaMode') == 'BLEND' else opaque
        if m['name'] == 'Material_74':
            target_material = wall_material
        mapping[mid] = (target_material, None)
        continue
    pic = image_for(m)
    source_pixels += pic.width * pic.height
    factor_alpha = pbr.get('baseColorFactor', [1, 1, 1, 1])[3]
    transparent = pic.getextrema()[3][0] < 255 or factor_alpha < 1
    if mid in repeat_ids or transparent:
        mapping[mid] = (material(m['name'], add_texture(pic, mid in repeat_ids), 'BLEND' if transparent else 'OPAQUE'), None)
    else:
        # 768px preserves lettering at walking distance, without full-size texture bloat.
        pic.thumbnail((768, 768), Image.Resampling.LANCZOS)
        images[mid] = pic

# Deterministic free-rectangle packing, 8px extruded borders against mipmap leaks.
PAGE, PAD = 2048, 8
pages, placements, free, used_heights = [], {}, [], []
for mid in sorted(images, key=lambda i: (-max(images[i].size), -images[i].width * images[i].height, i)):
    pic = images[mid]
    w, h = pic.width + PAD * 2, pic.height + PAD * 2
    choices = [(min(rw - w, rh - h), max(rw - w, rh - h), pi, x, y)
               for pi, rects in enumerate(free) for x, y, rw, rh in rects if rw >= w and rh >= h]
    if choices:
        _, _, pi, x, y = min(choices)
    else:
        pi, x, y = len(pages), 0, 0
        pages.append(Image.new('RGBA', (PAGE, PAGE), (235, 227, 207, 255)))
        free.append([(0, 0, PAGE, PAGE)])
        used_heights.append(0)
    padded = Image.fromarray(np.pad(np.asarray(pic), ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge'))
    pages[pi].paste(padded, (x, y))
    placements[mid] = (pi, x + PAD, y + PAD, pic.width, pic.height)
    used_heights[pi] = max(used_heights[pi], y + h)
    remaining = []
    for rx, ry, rw, rh in free[pi]:
        if x >= rx + rw or x + w <= rx or y >= ry + rh or y + h <= ry:
            remaining.append((rx, ry, rw, rh)); continue
        if x > rx: remaining.append((rx, ry, x - rx, rh))
        if x + w < rx + rw: remaining.append((x + w, ry, rx + rw - x - w, rh))
        if y > ry: remaining.append((rx, ry, rw, y - ry))
        if y + h < ry + rh: remaining.append((rx, y + h, rw, ry + rh - y - h))
    free[pi] = [r for i, r in enumerate(remaining) if not any(
        i != k and r[0] >= t[0] and r[1] >= t[1] and r[0] + r[2] <= t[0] + t[2]
        and r[1] + r[3] <= t[1] + t[3] and (r != t or i > k)
        for k, t in enumerate(remaining))]
atlas_materials, atlas_sizes = [], []
for mid, (pi, x, y, w, h) in placements.items():
    assert pages[pi].crop((x, y, x + w, y + h)).tobytes() == images[mid].tobytes(), 'Overlapping atlas artwork'
for page, used in zip(pages, used_heights):
    height = min(PAGE, 2 ** math.ceil(math.log2(used)))
    pic = page.crop((0, 0, PAGE, height))
    atlas_sizes.append(pic.size)
    atlas_materials.append(material('Miniature_sign_atlas', add_texture(pic)))
for mid, (page, x, y, w, h) in placements.items():
    mapping[mid] = (atlas_materials[page], (x, y, w, h, *atlas_sizes[page]))

for source_node in doc['nodes']:
    mesh = doc['meshes'][source_node['mesh']]
    groups = defaultdict(list)
    for p in mesh['primitives']:
        at = p['attributes']; mid = p['material']
        target, rect = mapping[mid]
        positions = accessor(doc, binary, at['POSITION'])
        normals = accessor(doc, binary, at['NORMAL'])
        uv = accessor(doc, binary, at['TEXCOORD_0']) if 'TEXCOORD_0' in at else np.zeros((len(positions), 2))
        if target == wall_material:
            # Dominant-axis projection follows each unchanged face, including the roof.
            axis = np.argmax(np.abs(normals), axis=1)
            uv = np.asarray([([p[2], -p[1]] if a == 0 else [p[0], p[2]] if a == 1 else [p[0], -p[1]])
                             for p, a in zip(positions, axis)]) / .64
        if rect:
            x, y, w, h, aw, ah = rect
            uv = uv * [w / aw, h / ah] + [x / aw, y / ah]
        factor = doc['materials'][mid]['pbrMetallicRoughness'].get('baseColorFactor', [1, 1, 1, 1])
        colors = np.tile(factor, (len(positions), 1)).astype(np.float32)
        colors[:, :3] *= ao[str(at['POSITION'])][:, None]
        # Gentle warm clay palette for solid trim; keep the sign artwork's own colours.
        if 'baseColorTexture' not in doc['materials'][mid]['pbrMetallicRoughness']:
            grey = colors[:, :3].mean(axis=1, keepdims=True)
            colors[:, :3] = colors[:, :3] * .88 + grey * .12
            colors[:, :3] *= [1.04, 1.0, .94]
        colors = np.clip(colors, 0, 1)
        indices = accessor(doc, binary, p['indices']).ravel()
        groups[target].append((positions, normals, uv, colors, indices))
    primitives = []
    for mat, parts in groups.items():
        positions, normals, uv, colors, indices = [], [], [], [], []
        offset = 0
        for pos, norm, tex, col, idx in parts:
            positions.append(pos); normals.append(norm); uv.append(tex); colors.append(col)
            indices.append(idx.astype(np.uint32) + offset); offset += len(pos)
        primitives.append({'attributes': {
            'POSITION': writer.array(np.concatenate(positions), 'VEC3'),
            'NORMAL': writer.array(np.concatenate(normals), 'VEC3'),
            'TEXCOORD_0': writer.array(np.concatenate(uv), 'VEC2'),
            'COLOR_0': writer.array(np.concatenate(colors), 'VEC4')},
            'indices': writer.array(np.concatenate(indices), 'SCALAR', 5125 if offset > 65535 else 5123),
            'material': mat})
    out['scenes'][0]['nodes'].append(len(out['nodes']))
    out['nodes'].append({'mesh': len(out['meshes']), 'name': source_node['name']})
    out['meshes'].append({'name': source_node['name'], 'primitives': primitives})

target = ROOT / 'web/assets/shinyeong.glb'
candidate = WORK / 'optimized-candidate.glb'
writer.save(candidate)
after_doc, after_bin = read_glb(candidate)
after_signature, after_triangles = geometry_signature(after_doc, after_bin)
assert before_signature == after_signature and triangles == after_triangles, 'Geometry changed during batching'
target.write_bytes(candidate.read_bytes())
report = json.loads((WORK / 'source-report.json').read_text(encoding='utf-8'))
report.update(glb_bytes=target.stat().st_size, glb_sha256=hashlib.sha256(target.read_bytes()).hexdigest())
report['optimization'] = {
    'status': 'PASS_EXACT_TRIANGLES_AND_NORMALS', 'triangle_signature': after_signature,
    'triangles': triangles, 'primitives_before': sum(len(m['primitives']) for m in doc['meshes']),
    'primitives_after': sum(len(m['primitives']) for m in out['meshes']),
    'materials_before': len(doc['materials']), 'materials_after': len(out['materials']),
    'textures_before': len(doc['textures']), 'textures_after': len(out['textures']),
    'atlas_pages': atlas_sizes, 'sign_max_edge_px': 768, 'gutter_px': PAD,
    'atlas_artwork_pixel_checks': len(placements),
    'ambient': {'method': 'offline_vertex_hemisphere_rays', 'rays': 12, 'radius_m': 2.4},
    'source_glb_sha256': hashlib.sha256((WORK / 'source.glb').read_bytes()).hexdigest(),
    'source_glb_bytes': (WORK / 'source.glb').stat().st_size,
    'source_used_texture_pixels': source_pixels,
    'ceramic_pattern': {'material': 'Material_74', 'repeat_m': .64, 'status': 'stylized_not_surveyed'},
    'note': 'No geometry removed or rescaled. Printed signs made matte/opaque after alpha inspection; transparent/repeating surfaces stay separate.'}
(ROOT / 'web/assets/build-report.json').write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
print(json.dumps(report['optimization'], indent=2))
