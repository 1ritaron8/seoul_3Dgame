"""Small, deliberately restricted GLB reader for our static Blender export."""
import json
import struct
from pathlib import Path
import numpy as np

TYPES = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}
WIDTHS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def read_glb(path):
    raw = Path(path).read_bytes()
    magic, version, length = struct.unpack_from('<III', raw)
    assert magic == 0x46546c67 and version == 2 and length == len(raw)
    size, kind = struct.unpack_from('<II', raw, 12)
    assert kind == 0x4e4f534a
    doc = json.loads(raw[20:20 + size])
    size2, kind2 = struct.unpack_from('<II', raw, 20 + size)
    assert kind2 == 0x004e4942
    return doc, raw[28 + size:28 + size + size2]


def accessor(doc, binary, index):
    a = doc['accessors'][index]
    assert 'sparse' not in a and not a.get('normalized', False)
    v = doc['bufferViews'][a['bufferView']]
    dtype = np.dtype(TYPES[a['componentType']])
    width = WIDTHS[a['type']]
    offset = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = v.get('byteStride', width * dtype.itemsize)
    return np.ndarray((a['count'], width), dtype, buffer=binary, offset=offset,
                      strides=(stride, dtype.itemsize)).copy()


def geometry_signature(doc, binary):
    """Compare every oriented triangle's positions AND normals, independent of batching."""
    import hashlib
    records = []
    for node in doc['nodes']:
        assert not any(k in node for k in ('translation', 'rotation', 'scale', 'matrix', 'children'))
        for p in doc['meshes'][node['mesh']]['primitives']:
            assert p.get('mode', 4) == 4
            pos = accessor(doc, binary, p['attributes']['POSITION'])
            norm = accessor(doc, binary, p['attributes']['NORMAL'])
            idx = accessor(doc, binary, p['indices']).ravel().reshape(-1, 3)
            for triangle in idx:
                records.append(np.concatenate([pos[triangle], norm[triangle]], axis=1).tobytes())
    return hashlib.sha256(b''.join(sorted(records))).hexdigest(), len(records)


class Writer:
    def __init__(self):
        self.binary = bytearray()
        self.doc = {'asset': {'version': '2.0', 'generator': 'Guil static miniature optimizer'},
                    'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [],
                    'materials': [], 'images': [], 'textures': [], 'samplers': [],
                    'accessors': [], 'bufferViews': []}

    def view(self, raw):
        self.binary.extend(b'\x00' * (-len(self.binary) % 4))
        self.doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(self.binary), 'byteLength': len(raw)})
        self.binary.extend(raw)
        return len(self.doc['bufferViews']) - 1

    def array(self, values, kind, component=5126):
        values = np.asarray(values, dtype=TYPES[component])
        a = {'bufferView': self.view(values.tobytes()), 'componentType': component,
             'count': len(values), 'type': kind}
        if kind == 'VEC3':
            a['min'] = values.min(axis=0).tolist()
            a['max'] = values.max(axis=0).tolist()
        self.doc['accessors'].append(a)
        return len(self.doc['accessors']) - 1

    def save(self, path):
        self.doc['buffers'] = [{'byteLength': len(self.binary)}]
        raw = json.dumps(self.doc, separators=(',', ':')).encode()
        raw += b' ' * (-len(raw) % 4)
        self.binary.extend(b'\x00' * (-len(self.binary) % 4))
        total = 12 + 8 + len(raw) + 8 + len(self.binary)
        Path(path).write_bytes(struct.pack('<III', 0x46546c67, 2, total)
                              + struct.pack('<II', len(raw), 0x4e4f534a) + raw
                              + struct.pack('<II', len(self.binary), 0x004e4942) + self.binary)
