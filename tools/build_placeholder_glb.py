#!/usr/bin/env python3
"""Build a dependency-free, clearly non-production GLB placeholder.

This is the Blender-independent escape hatch for testing the Three.js rig,
morph and LOD loading paths. It generates a single glTF mesh per LOD from
closed ellipsoid components. Components overlap and are not a sculpted,
watertight production animal; the report is permanently marked NOT RELEASE READY.
Replace this output with the human-reviewed Blender source export before ship.
"""
from __future__ import annotations

import json
import math
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'assets/base_pet.glb'
REPORT = ROOT / 'assets/base_pet.placeholder-report.json'
MORPHS = (
    'snout_length', 'snout_width', 'ear_length', 'ear_width', 'ear_droop',
    'tail_length', 'tail_puff', 'cheek_puff', 'body_bulk', 'blink_L', 'blink_R',
    'mouth_open', 'brows_happy', 'brows_sad', 'nose_twitch', 'whisker_twitch',
)

# Coordinates use glTF convention directly: +Y up, +X forward, +Z pet-left.
# Each component is a closed quad-dominant ellipsoid surface, assigned to a bone.
COMPONENTS = [
    ('body', 'body', (0.00, 0.82, 0.00), (0.82, 0.42, 0.39), (0.70, 0.47, 0.29, 1), 'Hips'),
    ('rump', 'body', (-0.53, 0.88, 0.00), (0.47, 0.42, 0.39), (0.70, 0.47, 0.29, 1), 'Hips'),
    ('chest', 'body', (0.45, 0.94, 0.00), (0.48, 0.45, 0.41), (0.74, 0.51, 0.32, 1), 'Spine02'),
    ('head', 'head', (1.03, 1.34, 0.00), (0.38, 0.35, 0.34), (0.77, 0.54, 0.34, 1), 'Head'),
    ('muzzle', 'muzzle', (1.38, 1.20, 0.00), (0.30, 0.22, 0.24), (0.91, 0.79, 0.62, 1), 'Nose'),
    ('jaw', 'jaw', (1.31, 1.04, 0.00), (0.23, 0.11, 0.19), (0.85, 0.70, 0.53, 1), 'Jaw'),
    ('nose', 'nose', (1.65, 1.25, 0.00), (0.085, 0.075, 0.105), (0.12, 0.075, 0.065, 1), 'Nose'),
    ('ear_left', 'ear', (0.94, 1.78, 0.23), (0.13, 0.36, 0.12), (0.71, 0.45, 0.28, 1), 'Ear_L'),
    ('ear_right', 'ear', (0.94, 1.78, -0.23), (0.13, 0.36, 0.12), (0.71, 0.45, 0.28, 1), 'Ear_R'),
    ('eye_left', 'eye_left', (1.18, 1.46, 0.285), (0.065, 0.060, 0.045), (0.055, 0.035, 0.03, 1), 'Eye_L'),
    ('eye_right', 'eye_right', (1.18, 1.46, -0.285), (0.065, 0.060, 0.045), (0.055, 0.035, 0.03, 1), 'Eye_R'),
    ('brow_left', 'brow', (1.12, 1.55, 0.27), (0.12, 0.035, 0.065), (0.42, 0.25, 0.15, 1), 'Head'),
    ('brow_right', 'brow', (1.12, 1.55, -0.27), (0.12, 0.035, 0.065), (0.42, 0.25, 0.15, 1), 'Head'),
    ('front_leg_left', 'leg', (0.44, 0.43, 0.28), (0.16, 0.34, 0.15), (0.70, 0.47, 0.29, 1), 'LegFL_Upper'),
    ('front_leg_right', 'leg', (0.44, 0.43, -0.28), (0.16, 0.34, 0.15), (0.70, 0.47, 0.29, 1), 'LegFR_Upper'),
    ('back_leg_left', 'leg', (-0.58, 0.43, 0.28), (0.19, 0.35, 0.17), (0.66, 0.43, 0.26, 1), 'LegBL_Upper'),
    ('back_leg_right', 'leg', (-0.58, 0.43, -0.28), (0.19, 0.35, 0.17), (0.66, 0.43, 0.26, 1), 'LegBR_Upper'),
    ('front_paw_left', 'paw', (0.54, 0.12, 0.29), (0.22, 0.11, 0.17), (0.84, 0.70, 0.53, 1), 'LegFL_Paw'),
    ('front_paw_right', 'paw', (0.54, 0.12, -0.29), (0.22, 0.11, 0.17), (0.84, 0.70, 0.53, 1), 'LegFR_Paw'),
    ('back_paw_left', 'paw', (-0.48, 0.12, 0.29), (0.23, 0.11, 0.18), (0.84, 0.70, 0.53, 1), 'LegBL_Paw'),
    ('back_paw_right', 'paw', (-0.48, 0.12, -0.29), (0.23, 0.11, 0.18), (0.84, 0.70, 0.53, 1), 'LegBR_Paw'),
    ('tail_base', 'tail_base', (-0.98, 1.06, 0.00), (0.16, 0.20, 0.15), (0.70, 0.47, 0.29, 1), 'Tail01'),
    ('tail_mid', 'tail_mid', (-1.19, 1.18, 0.00), (0.13, 0.19, 0.13), (0.73, 0.51, 0.33, 1), 'Tail02'),
    ('tail_tip', 'tail_tip', (-1.36, 1.28, 0.00), (0.12, 0.14, 0.12), (0.91, 0.79, 0.62, 1), 'Tail03'),
    ('whisker_left_a', 'whisker', (1.30, 1.20, 0.32), (0.16, 0.020, 0.025), (0.22, 0.16, 0.12, 1), 'Whisker_L'),
    ('whisker_left_b', 'whisker', (1.26, 1.16, 0.34), (0.13, 0.018, 0.022), (0.22, 0.16, 0.12, 1), 'Whisker_L'),
    ('whisker_right_a', 'whisker', (1.30, 1.20, -0.32), (0.16, 0.020, 0.025), (0.22, 0.16, 0.12, 1), 'Whisker_R'),
    ('whisker_right_b', 'whisker', (1.26, 1.16, -0.34), (0.13, 0.018, 0.022), (0.22, 0.16, 0.12, 1), 'Whisker_R'),
]

BONES = [
    ('Root', None, (0.0, 0.0, 0.0)),
    ('Hips', 'Root', (0.0, 0.82, 0.0)),
    ('Spine01', 'Hips', (0.18, 0.90, 0.0)),
    ('Spine02', 'Spine01', (0.52, 1.00, 0.0)),
    ('Neck', 'Spine02', (0.82, 1.17, 0.0)),
    ('Head', 'Neck', (1.05, 1.32, 0.0)),
    ('Offset_Jaw', 'Head', (1.30, 1.12, 0.0)),
    ('Jaw', 'Offset_Jaw', (1.34, 1.06, 0.0)),
    ('Offset_Nose', 'Head', (1.53, 1.26, 0.0)),
    ('Nose', 'Offset_Nose', (1.62, 1.26, 0.0)),
    ('Offset_Ear_L', 'Head', (0.95, 1.61, 0.22)),
    ('Ear_L', 'Offset_Ear_L', (0.95, 1.80, 0.23)),
    ('Offset_Ear_R', 'Head', (0.95, 1.61, -0.22)),
    ('Ear_R', 'Offset_Ear_R', (0.95, 1.80, -0.23)),
    ('Eye_L', 'Head', (1.18, 1.45, 0.28)),
    ('Eye_R', 'Head', (1.18, 1.45, -0.28)),
    ('Whisker_L', 'Head', (1.28, 1.19, 0.30)),
    ('Whisker_R', 'Head', (1.28, 1.19, -0.30)),
    ('Offset_Tail01', 'Hips', (-0.85, 1.02, 0.0)),
    ('Tail01', 'Offset_Tail01', (-1.02, 1.08, 0.0)),
    ('Tail02', 'Tail01', (-1.20, 1.18, 0.0)),
    ('Tail03', 'Tail02', (-1.37, 1.28, 0.0)),
]
for side, z in [('FL', 0.28), ('FR', -0.28), ('BL', 0.28), ('BR', -0.28)]:
    x = 0.45 if side.startswith('F') else -0.58
    parent = 'Spine02' if side.startswith('F') else 'Hips'
    BONES.extend([
        (f'Leg{side}_Upper', parent, (x, 0.68, z)),
        (f'Leg{side}_Lower', f'Leg{side}_Upper', (x, 0.34, z)),
        (f'Leg{side}_Paw', f'Leg{side}_Lower', (x + 0.08, 0.13, z)),
    ])
BONE_INDEX = {bone[0]: i for i, bone in enumerate(BONES)}
BONE_POS = {name: pos for name, _parent, pos in BONES}
BONE_PARENT = {name: parent for name, parent, _pos in BONES}


def clamp(value, lo=0.0, hi=1.0):
    return max(lo, min(hi, value))


def align4(data: bytearray):
    while len(data) % 4:
        data.append(0)


def write_accessor(binary: bytearray, views: list, accessors: list, values, component_type: int, accessor_type: str, target: int | None = None, bounds: bool = False):
    align4(binary)
    offset = len(binary)
    flat = [component for row in values for component in (row if isinstance(row, (tuple, list)) else (row,))]
    fmt = {5123: 'H', 5125: 'I', 5126: 'f'}[component_type]
    binary.extend(struct.pack('<' + fmt * len(flat), *flat))
    count = len(values)
    item_size = len(values[0]) if count and isinstance(values[0], (tuple, list)) else 1
    view = {'buffer': 0, 'byteOffset': offset, 'byteLength': len(binary) - offset}
    if target is not None:
        view['target'] = target
    view_index = len(views); views.append(view)
    accessor = {'bufferView': view_index, 'componentType': component_type, 'count': count, 'type': accessor_type}
    if bounds and count:
        rows = values
        accessor['min'] = [min(row[i] for row in rows) for i in range(item_size)]
        accessor['max'] = [max(row[i] for row in rows) for i in range(item_size)]
    accessor_index = len(accessors); accessors.append(accessor)
    return accessor_index


def png_chunk(kind: bytes, data: bytes) -> bytes:
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff)


def white_png() -> bytes:
    return (b'\x89PNG\r\n\x1a\n'
            + png_chunk(b'IHDR', struct.pack('>IIBBBBB', 1, 1, 8, 6, 0, 0, 0))
            + png_chunk(b'IDAT', zlib.compress(b'\x00\xff\xff\xff\xff'))
            + png_chunk(b'IEND', b''))


def normalize(v):
    length = math.sqrt(sum(a * a for a in v)) or 1.0
    return tuple(a / length for a in v)


def sphere(component, segments, rings, vertex_start):
    name, kind, center, radius, color, bone = component
    cx, cy, cz = center; rx, ry, rz = radius
    positions, normals, uvs, colors, joints, weights, component_ids, local_positions = [], [], [], [], [], [], [], []
    for ring in range(1, rings + 1):
        theta = math.pi * ring / (rings + 1)
        for segment in range(segments):
            phi = 2 * math.pi * segment / segments
            unit = (math.sin(theta) * math.cos(phi), math.cos(theta), math.sin(theta) * math.sin(phi))
            local = (unit[0] * rx, unit[1] * ry, unit[2] * rz)
            positions.append((cx + local[0], cy + local[1], cz + local[2]))
            normals.append(normalize((unit[0] / rx, unit[1] / ry, unit[2] / rz)))
            uvs.append((segment / segments, ring / (rings + 1)))
            colors.append(color)
            joint = BONE_INDEX[bone]; joints.append((joint, 0, 0, 0)); weights.append((1.0, 0.0, 0.0, 0.0))
            component_ids.append(kind); local_positions.append(local)
    top = len(positions); positions.append((cx, cy + ry, cz)); normals.append((0, 1, 0)); uvs.append((0.5, 0)); colors.append(color)
    joint = BONE_INDEX[bone]; joints.append((joint, 0, 0, 0)); weights.append((1.0, 0.0, 0.0, 0.0)); component_ids.append(kind); local_positions.append((0, ry, 0))
    bottom = len(positions); positions.append((cx, cy - ry, cz)); normals.append((0, -1, 0)); uvs.append((0.5, 1)); colors.append(color)
    joints.append((joint, 0, 0, 0)); weights.append((1.0, 0.0, 0.0, 0.0)); component_ids.append(kind); local_positions.append((0, -ry, 0))
    faces = []
    for segment in range(segments):
        nxt = (segment + 1) % segments
        faces.append((top, segment, nxt))
    for ring in range(rings - 1):
        a0 = ring * segments; b0 = (ring + 1) * segments
        for segment in range(segments):
            nxt = (segment + 1) % segments
            faces.append((a0 + segment, b0 + segment, b0 + nxt, a0 + nxt))
    last = (rings - 1) * segments
    for segment in range(segments):
        nxt = (segment + 1) % segments
        faces.append((bottom, last + nxt, last + segment))
    # Normalize face winding by comparing its geometric normal to the ellipsoid center.
    indices = []
    for face in faces:
        pts = [positions[i] for i in face]
        e1 = tuple(pts[1][axis] - pts[0][axis] for axis in range(3))
        e2 = tuple(pts[2][axis] - pts[0][axis] for axis in range(3))
        n = (e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0])
        centroid = tuple(sum(positions[i][axis] for i in face) / len(face) - center[axis] for axis in range(3))
        oriented = face if sum(n[i] * centroid[i] for i in range(3)) > 0 else tuple(reversed(face))
        if len(oriented) == 3:
            indices.extend(vertex_start + i for i in oriented)
        else:
            indices.extend((vertex_start + oriented[0], vertex_start + oriented[1], vertex_start + oriented[2], vertex_start + oriented[0], vertex_start + oriented[2], vertex_start + oriented[3]))
    return positions, normals, uvs, colors, joints, weights, component_ids, local_positions, indices


def morph_delta(morph, kind, local, center):
    x, y, z = local
    if morph == 'snout_length' and kind in ('muzzle', 'nose', 'jaw'):
        return ({'muzzle': 0.24, 'nose': 0.30, 'jaw': 0.16}[kind] + max(0.0, x) * 0.18, 0, 0)
    if morph == 'snout_width' and kind in ('muzzle', 'nose', 'jaw'):
        return (0, 0, z * 0.48)
    if morph == 'ear_length' and kind == 'ear':
        return (0, y * 0.92, 0)
    if morph == 'ear_width' and kind == 'ear':
        return (0, 0, z * 0.38)
    if morph == 'ear_droop' and kind == 'ear':
        return (-max(0, y) * 0.44, -max(0, y) * 0.20, 0)
    if morph == 'tail_length' and kind.startswith('tail_'):
        return (x * 0.55 - {'tail_base': 0.015, 'tail_mid': 0.055, 'tail_tip': 0.10}.get(kind, 0), 0, 0)
    if morph == 'tail_puff' and kind.startswith('tail_'):
        center_shift = {'tail_base': 0.00, 'tail_mid': 0.075, 'tail_tip': 0.14}.get(kind, 0)
        return (-x * 0.28 + center_shift, y * 0.52, z * 0.52)
    if morph == 'cheek_puff' and kind in ('head', 'muzzle'):
        return (0, 0, z * 0.40)
    if morph == 'body_bulk' and kind in ('body', 'head', 'muzzle', 'leg', 'paw'):
        return (x * 0.16, y * 0.12, z * 0.16)
    if morph == 'blink_L' and kind == 'eye_left':
        return (0, -y * 0.92, 0)
    if morph == 'blink_R' and kind == 'eye_right':
        return (0, -y * 0.92, 0)
    if morph == 'mouth_open' and kind == 'jaw':
        return (0, -0.11, 0)
    if morph == 'brows_happy' and kind == 'brow':
        return (0, 0.055, 0)
    if morph == 'brows_sad' and kind == 'brow':
        return (0, -0.05, 0)
    if morph == 'nose_twitch' and kind == 'nose':
        return (0.06, 0, 0)
    if morph == 'whisker_twitch' and kind == 'whisker':
        return (0, 0, math.copysign(0.045, center[2] or z))
    return (0, 0, 0)


def make_lod(segments, rings, binary, views, accessors):
    arrays = {key: [] for key in ('positions', 'normals', 'uvs', 'colors', 'joints', 'weights', 'kinds', 'locals', 'centers', 'indices')}
    quads = triangles = 0
    for component in COMPONENTS:
        start = len(arrays['positions'])
        values = sphere(component, segments, rings, start)
        pos, norm, uv, col, joint, weight, kinds, local, indices = values
        arrays['positions'].extend(pos); arrays['normals'].extend(norm); arrays['uvs'].extend(uv); arrays['colors'].extend(col)
        arrays['joints'].extend(joint); arrays['weights'].extend(weight); arrays['kinds'].extend(kinds); arrays['locals'].extend(local)
        arrays['centers'].extend([component[2]] * len(pos)); arrays['indices'].extend(indices)
        quads += segments * max(0, rings - 1); triangles += 2 * segments
    target_accessors = []
    for morph in MORPHS:
        delta = [morph_delta(morph, kind, local, center) for kind, local, center in zip(arrays['kinds'], arrays['locals'], arrays['centers'])]
        target_accessors.append({'POSITION': write_accessor(binary, views, accessors, delta, 5126, 'VEC3', 34962, True)})
    attrs = {
        'POSITION': write_accessor(binary, views, accessors, arrays['positions'], 5126, 'VEC3', 34962, True),
        'NORMAL': write_accessor(binary, views, accessors, arrays['normals'], 5126, 'VEC3', 34962),
        'TEXCOORD_0': write_accessor(binary, views, accessors, arrays['uvs'], 5126, 'VEC2', 34962),
        'COLOR_0': write_accessor(binary, views, accessors, arrays['colors'], 5126, 'VEC4', 34962),
        'JOINTS_0': write_accessor(binary, views, accessors, arrays['joints'], 5123, 'VEC4', 34962),
        'WEIGHTS_0': write_accessor(binary, views, accessors, arrays['weights'], 5126, 'VEC4', 34962),
    }
    index_accessor = write_accessor(binary, views, accessors, arrays['indices'], 5123, 'SCALAR', 34963)
    return {'primitives': [{'attributes': attrs, 'indices': index_accessor, 'material': 0, 'mode': 4, 'targets': target_accessors}], 'extras': {'targetNames': list(MORPHS)}}, {'triangles': len(arrays['indices']) // 3, 'quadFacesBeforeTriangulation': quads, 'triangleFacesBeforeTriangulation': triangles, 'quadFaceRatio': quads / max(1, quads + triangles)}


def build():
    binary = bytearray(); views = []; accessors = []; meshes = []; mesh_metrics = {}
    for lod, (segments, rings) in enumerate(((16, 14), (10, 10), (6, 5))):
        mesh, metrics = make_lod(segments, rings, binary, views, accessors)
        mesh['name'] = f'Pet_LOD{lod}'
        meshes.append(mesh); mesh_metrics[f'LOD{lod}'] = metrics
    # Nodes are topologically ordered, with local translations relative to parents.
    mesh_nodes = [{'name': f'Pet_LOD{i}', 'mesh': i, 'skin': 0, 'weights': [0.0] * len(MORPHS), 'extras': {'pet_lod': i, 'placeholder': True}} for i in range(3)]
    nodes = mesh_nodes + [{'name': name, 'translation': [BONE_POS[name][i] - (BONE_POS[parent][i] if parent else 0.0) for i in range(3)]} for name, parent, _position in BONES]
    node_index = {node['name']: i for i, node in enumerate(nodes)}
    for name, parent, _position in BONES:
        if parent:
            nodes[node_index[parent]].setdefault('children', []).append(node_index[name])
    inverse_bind = []
    for name, _parent, _pos in BONES:
        x, y, z = BONE_POS[name]
        inverse_bind.append((1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1))
    ibm_accessor = write_accessor(binary, views, accessors, inverse_bind, 5126, 'MAT4')
    align4(binary)
    image_bytes = white_png()
    image_view = len(views)
    views.append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(image_bytes)})
    binary.extend(image_bytes)
    gltf = {
        'asset': {'version': '2.0', 'generator': 'Pet temporary GLB placeholder builder'},
        'scene': 0, 'scenes': [{'nodes': [0, 1, 2, node_index['Root']], 'extras': {'pet_placeholder': True, 'releaseReady': False}}],
        'nodes': nodes, 'meshes': meshes,
        'skins': [{'name': 'PetRig', 'skeleton': node_index['Root'], 'joints': [node_index[name] for name, _parent, _pos in BONES], 'inverseBindMatrices': ibm_accessor}],
        'materials': [{'name': 'Temporary plush vertex-color material', 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'baseColorTexture': {'index': 0, 'texCoord': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.88}, 'doubleSided': False}],
        'images': [{'name': 'Temporary white base-color texel', 'bufferView': image_view, 'mimeType': 'image/png'}],
        'samplers': [{'magFilter': 9729, 'minFilter': 9729, 'wrapS': 10497, 'wrapT': 10497}],
        'textures': [{'sampler': 0, 'source': 0}],
        'buffers': [{'byteLength': len(binary)}], 'bufferViews': views, 'accessors': accessors,
        'extras': {'placeholder': True, 'releaseReady': False, 'warning': 'Overlapping ellipsoid components are only for animator/behavior development.'},
    }
    align4(binary)
    json_bytes = json.dumps(gltf, separators=(',', ':'), ensure_ascii=True).encode('utf-8')
    while len(json_bytes) % 4: json_bytes += b' '
    total_length = 12 + 8 + len(json_bytes) + 8 + len(binary)
    glb = struct.pack('<4sII', b'glTF', 2, total_length)
    glb += struct.pack('<I4s', len(json_bytes), b'JSON') + json_bytes
    glb += struct.pack('<I4s', len(binary), b'BIN\x00') + binary
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_bytes(glb)
    report = {'ok': True, 'releaseReady': False, 'placeholder': True, 'format': 'glTF 2.0 binary', 'source': 'tools/build_placeholder_glb.py', 'lods': mesh_metrics, 'morphTargets': list(MORPHS), 'boneCount': len(BONES), 'meshObjects': 3, 'limitations': ['Generated procedural stand-in, not hand modeled.', 'Ellipsoid pieces intersect and are not a unified sculpted surface.', 'No production PBR texture maps, animation clips, or compression extensions.', 'Must be replaced after human review before release.'], 'outputBytes': len(glb)}
    REPORT.write_text(json.dumps(report, indent=2, sort_keys=True) + '\n', encoding='utf-8')
    print(f'Wrote {OUTPUT} ({len(glb):,} bytes) — temporary only; releaseReady=false')
    print(f'Wrote {REPORT}')


if __name__ == '__main__':
    build()
