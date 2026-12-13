"""Convert retained source FBXs to a self-contained browser GLB without reshaping buildings.
First stage of build-web-assets.ps1; writes the unoptimized intermediate under work/.
"""
import hashlib
import json
import tempfile
from pathlib import Path
import bpy

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'web/assets'
TEMP = ROOT / 'work/web-export-temp'
TEMP.mkdir(parents=True, exist_ok=True)
tempfile.tempdir = str(TEMP)
SOURCES = [ROOT / 'exports/guil-street-ue5/guil-street.fbx',
           ROOT / 'exports/shinyeong-ue5-transfer/shinyeong-v13-ue-groups.fbx']


def geometry():
    vertices, count = [], 0
    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH':
            continue
        vertices.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        obj.data.calc_loop_triangles()
        count += len(obj.data.loop_triangles)
    return {'triangles': count,
            'min': [min(v[i] for v in vertices) for i in range(3)],
            'max': [max(v[i] for v in vertices) for i in range(3)]}


OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
for source in SOURCES:
    bpy.ops.import_scene.fbx(filepath=str(source), use_image_search=False)
before = geometry()
WORK = ROOT / 'work/miniature'
WORK.mkdir(parents=True, exist_ok=True)
output = WORK / 'source.glb'
bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB', export_yup=True,
                         export_animations=False, export_cameras=False, export_lights=False)
image_count = len([im for im in bpy.data.images if im.type == 'IMAGE'])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(output))
after = geometry()
error = max(abs(before[key][i] - after[key][i]) for key in ('min', 'max') for i in range(3))
if before['triangles'] != after['triangles'] or error > 0.001:
    raise RuntimeError(f'GLB geometry changed: {before}, {after}, {error}')
route = json.loads((ROOT / 'exports/guil-street-ue5/shinyeong_walk.json').read_text(encoding='utf-8'))
# glTF uses a right-handed Y-up frame: Blender (east, north, up) -> (east, up, -north).
def convert(p):
    return [p[0], p[2], -p[1]]
route['coordinate_system'] = 'GLTF_METERS_X_EAST_Y_UP_Z_SOUTH_RIGHT_HANDED'
for point in route['waypoints']:
    point['position_m'] = convert(point['position_m'])
route['door_targets_m'] = {k: convert(v) for k, v in route['door_targets_m'].items()}
# Hazard bounds in the source are XY; retain the source separately, not misleading converted bounds.
route.pop('known_hazards', None)
route['limitations'] = ['Reference geometry, not a surveyed 2026 reconstruction.',
                        'Exterior only; storefront interactions and traffic are planned.',
                        'Road crossing is not a verified crosswalk.']
(OUT / 'walk.json').write_text(json.dumps(route, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
report = {'status': 'PASS_GLB_GEOMETRY_ROUNDTRIP', 'blender_version': bpy.app.version_string,
          'sources': [{'path': str(p.relative_to(ROOT)).replace('\\', '/'),
                       'sha256': hashlib.sha256(p.read_bytes()).hexdigest()} for p in SOURCES],
          'blender_before': before, 'blender_after': after, 'bounds_error_m': error,
          'source_image_count': image_count, 'glb_bytes': output.stat().st_size,
          'glb_sha256': hashlib.sha256(output.read_bytes()).hexdigest(),
          'axis_conversion': 'Blender (x,y,z) -> glTF (x,z,-y); metre scale preserved',
          'limitations': route['limitations']}
(WORK / 'source-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('WEB_EXPORT', json.dumps(report))
