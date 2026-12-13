"""Offline ambient contact shading; Blender Python, no runtime AO/postprocessing."""
import math
import sys
from pathlib import Path
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from web_gltf import read_glb, accessor

doc, binary = read_glb(ROOT / 'work/miniature/source.glb')
points, triangles, attributes = [], [], {}
for mesh in doc['meshes']:
    for p in mesh['primitives']:
        at = p['attributes']
        pos = accessor(doc, binary, at['POSITION'])
        normals = accessor(doc, binary, at['NORMAL'])
        offset = len(points)
        points.extend(pos.tolist())
        triangles.extend((accessor(doc, binary, p['indices']).reshape(-1, 3) + offset).tolist())
        attributes[at['POSITION']] = (pos, normals)
tree = BVHTree.FromPolygons(points, triangles, all_triangles=True)
cache, result = {}, {}
for aid, (pos, normals) in attributes.items():
    shades = []
    for p, n in zip(pos, normals):
        key = tuple(np.round(np.concatenate([p, n]), 5))
        if key not in cache:
            normal = Vector(n).normalized()
            tangent = normal.cross(Vector((0, 1, 0)) if abs(normal.y) < .9 else Vector((1, 0, 0))).normalized()
            bitangent = normal.cross(tangent)
            origin = Vector(p) + normal * .018
            covered = 0
            for i in range(12):
                radius = math.sqrt((i + .5) / 12)
                phi = i * 2.399963229728653
                direction = tangent * (radius * math.cos(phi)) + bitangent * (radius * math.sin(phi)) + normal * math.sqrt(1 - radius * radius)
                hit, _, _, distance = tree.ray_cast(origin, direction, 2.4)
                if hit is not None:
                    covered += 1 - .5 * distance / 2.4
            cache[key] = 1 - .48 * covered / 12
        shades.append(cache[key])
    result[str(aid)] = np.asarray(shades, dtype=np.float32)
np.savez_compressed(ROOT / 'work/miniature/ambient.npz', **result)
print('AMBIENT_BAKED', len(cache), 'unique position/normal pairs; 12 rays; radius 2.4m')
