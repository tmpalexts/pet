#!/usr/bin/env python3
"""Create a deliberately temporary Blender mannequin for runtime plumbing.

This is NOT the approved artistic source and must not ship as the final pet.
It creates one simple voxel-unioned, symmetric quadruped mesh with the required
rig and shape-key names so the GLB/animator path can be exercised. Replace the
result with a human-modeled and reviewed source before release.

Run with: blender --background --python tools/create_placeholder_pet.py
"""
from __future__ import annotations

from pathlib import Path
import math
import bpy
import bmesh
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'assets/source/placeholder_pet.blend'
ANATOMICAL = ('snout_length', 'snout_width', 'ear_length', 'ear_width', 'ear_droop', 'tail_length', 'tail_puff', 'cheek_puff', 'body_bulk')
FACIAL = ('blink_L', 'blink_R', 'mouth_open', 'brows_happy', 'brows_sad', 'nose_twitch', 'whisker_twitch')


def smooth(value: float) -> float:
    t = max(0.0, min(1.0, value))
    return t * t * (3.0 - 2.0 * t)


def add_ellipsoid(location, scale, segments=20, rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=location)
    obj = bpy.context.object
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return obj


def make_mesh():
    # Axes: +Y forward, +Z up, +X pet-left; bilateral symmetry is X=0.
    parts = [
        ((0, -0.22, 0.83), (0.43, 0.78, 0.43)),
        ((0, 0.30, 0.96), (0.44, 0.54, 0.46)),
        ((0, 0.83, 1.34), (0.40, 0.42, 0.38)),
        ((0, 1.16, 1.21), (0.27, 0.36, 0.22)),
        ((0, -1.06, 1.00), (0.13, 0.27, 0.14)),
        ((0, -1.26, 1.02), (0.17, 0.18, 0.17)),
    ]
    for side in (-1, 1):
        parts.extend([
            ((side * 0.25, 0.78, 1.78), (0.15, 0.15, 0.43)),
            ((side * 0.22, 1.07, 1.43), (0.055, 0.045, 0.055)),
            ((side * 0.29, 0.27, 0.43), (0.15, 0.21, 0.39)),
            ((side * 0.29, -0.65, 0.43), (0.18, 0.23, 0.40)),
        ])
    objects = [add_ellipsoid(*part) for part in parts]
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    mesh_obj = bpy.context.object
    mesh_obj.name = 'Pet_LOD0'
    mesh_obj.data.name = 'TemporarySharedPetMesh'
    mesh_obj.data.remesh_voxel_size = 0.045
    bpy.ops.object.voxel_remesh()
    # Recalculate normals and smooth lightly; voxel union keeps the placeholder closed.
    bm = bmesh.new(); bm.from_mesh(mesh_obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh_obj.data); bm.free(); mesh_obj.data.update()
    modifier = mesh_obj.modifiers.new('PlaceholderSmooth', 'SMOOTH')
    modifier.factor = 0.65; modifier.iterations = 2
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    for polygon in mesh_obj.data.polygons: polygon.use_smooth = True
    material = bpy.data.materials.new('Temporary warm plush')
    material.diffuse_color = (0.68, 0.43, 0.25, 1.0)
    material.use_nodes = True
    principled = material.node_tree.nodes.get('Principled BSDF')
    if principled:
        principled.inputs['Base Color'].default_value = (0.68, 0.43, 0.25, 1.0)
        principled.inputs['Roughness'].default_value = 0.88
    mesh_obj.data.materials.append(material)
    mesh_obj['pet_placeholder'] = True
    mesh_obj['release_status'] = 'TEMPORARY - replace with reviewed human-authored source'
    return mesh_obj


def add_shape_keys(mesh_obj):
    basis = mesh_obj.shape_key_add(name='Basis', from_mix=False)
    def add(name, transform):
        key = mesh_obj.shape_key_add(name=name, from_mix=False)
        for i, point in enumerate(basis.data):
            key.data[i].co = transform(point.co.copy())
    def snout_length(p):
        p.y += 0.22 * smooth((p.y - 0.82) / 0.42) * smooth((1.72 - p.z) / 0.35)
        return p
    def snout_width(p):
        p.x *= 1.0 + 0.14 * smooth((p.y - 0.72) / 0.5) * smooth((p.z - 1.0) / 0.25)
        return p
    def ear_length(p):
        p.z += 0.28 * smooth((p.z - 1.58) / 0.22)
        return p
    def ear_width(p):
        p.x *= 1.0 + 0.12 * smooth((p.z - 1.55) / 0.2)
        return p
    def ear_droop(p):
        if abs(p.x) > 1e-5:
            p.x += math.copysign(0.04, p.x) * smooth((p.z - 1.58) / 0.22)
        p.z -= 0.24 * max(0.0, p.z - 1.58)
        return p
    def tail_length(p):
        p.y -= 0.28 * smooth((-p.y - 0.9) / 0.42)
        return p
    def tail_puff(p):
        factor = 1.0 + 0.15 * smooth((-p.y - 0.95) / 0.25)
        p.x *= factor
        p.z = 1.02 + (p.z - 1.02) * factor
        return p
    def cheek_puff(p):
        p.x *= 1.0 + 0.12 * smooth((p.z - 1.08) / 0.18) * smooth((1.63 - p.z) / 0.2)
        return p
    def body_bulk(p):
        factor = 1.0 + 0.09 * smooth((p.z - 0.45) / 0.25) * smooth((1.35 - p.z) / 0.25)
        p.x *= factor
        p.z = 0.83 + (p.z - 0.83) * (1.0 + 0.06 * smooth((p.z - 0.45) / 0.25))
        return p
    transforms = {'snout_length': snout_length, 'snout_width': snout_width, 'ear_length': ear_length,
                  'ear_width': ear_width, 'ear_droop': ear_droop, 'tail_length': tail_length,
                  'tail_puff': tail_puff, 'cheek_puff': cheek_puff, 'body_bulk': body_bulk}
    for name in ANATOMICAL:
        add(name, transforms[name])

    def blink_left(p):
        if p.x > 0.04 and p.y > 1.0 and p.z > 1.34:
            p.z -= 0.035
        return p
    def blink_right(p):
        if p.x < -0.04 and p.y > 1.0 and p.z > 1.34:
            p.z -= 0.035
        return p
    def mouth_open(p):
        if p.y > 1.25 and p.z < 1.35:
            p.y += 0.045; p.z -= 0.035
        return p
    def brows_happy(p):
        if p.z > 1.55:
            p.z += 0.025 * smooth((1.3 - abs(p.x)) / 0.2)
        return p
    def brows_sad(p):
        if p.z > 1.55:
            p.z -= 0.025 * smooth((1.3 - abs(p.x)) / 0.2)
        return p
    def nose_twitch(p):
        if p.y > 1.24:
            p.y += 0.025 * smooth((1.5 - p.z) / 0.15)
        return p
    def whisker_twitch(p):
        if abs(p.x) > 1e-5:
            p.x += math.copysign(0.025, p.x) * smooth((abs(p.x) - 0.28) / 0.08)
        return p
    facial_transforms = {'blink_L': blink_left, 'blink_R': blink_right, 'mouth_open': mouth_open,
                         'brows_happy': brows_happy, 'brows_sad': brows_sad, 'nose_twitch': nose_twitch,
                         'whisker_twitch': whisker_twitch}
    for name in FACIAL:
        add(name, facial_transforms[name])


def make_armature(mesh_obj):
    arm_data = bpy.data.armatures.new('PetRig')
    arm = bpy.data.objects.new('PetRig', arm_data)
    bpy.context.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    mesh_obj.select_set(False); arm.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    edit = arm.data.edit_bones
    specs = {
        'Root': ((0, -0.3, 0.04), (0, -0.3, 0.18), None),
        'Hips': ((0, -0.5, 0.70), (0, -0.1, 0.86), 'Root'),
        'Spine01': ((0, -0.1, 0.86), (0, 0.24, 0.98), 'Hips'),
        'Spine02': ((0, 0.24, 0.98), (0, 0.56, 1.13), 'Spine01'),
        'Neck': ((0, 0.56, 1.13), (0, 0.78, 1.30), 'Spine02'),
        'Head': ((0, 0.78, 1.30), (0, 1.04, 1.34), 'Neck'),
        'Offset_Jaw': ((0, 1.00, 1.22), (0, 1.08, 1.22), 'Head'),
        'Jaw': ((0, 1.08, 1.22), (0, 1.16, 1.22), 'Offset_Jaw'),
        'Offset_Nose': ((0, 1.04, 1.35), (0, 1.10, 1.35), 'Head'),
        'Nose': ((0, 1.10, 1.35), (0, 1.16, 1.35), 'Offset_Nose'),
        'Offset_Ear_L': ((0.23, 0.78, 1.60), (0.25, 0.78, 1.70), 'Head'),
        'Ear_L': ((0.25, 0.78, 1.70), (0.25, 0.78, 2.05), 'Offset_Ear_L'),
        'Offset_Ear_R': ((-0.23, 0.78, 1.60), (-0.25, 0.78, 1.70), 'Head'),
        'Ear_R': ((-0.25, 0.78, 1.70), (-0.25, 0.78, 2.05), 'Offset_Ear_R'),
        'Eye_L': ((0.16, 1.02, 1.42), (0.20, 1.08, 1.42), 'Head'),
        'Eye_R': ((-0.16, 1.02, 1.42), (-0.20, 1.08, 1.42), 'Head'),
        'Whisker_L': ((0.22, 1.04, 1.30), (0.35, 1.10, 1.30), 'Head'),
        'Whisker_R': ((-0.22, 1.04, 1.30), (-0.35, 1.10, 1.30), 'Head'),
        'Offset_Tail01': ((0, -0.66, 0.96), (0, -0.78, 0.98), 'Hips'),
        'Tail01': ((0, -0.78, 0.98), (0, -1.00, 1.00), 'Offset_Tail01'),
        'Tail02': ((0, -1.00, 1.00), (0, -1.20, 1.02), 'Tail01'),
        'Tail03': ((0, -1.20, 1.02), (0, -1.40, 1.02), 'Tail02'),
    }
    for side in ('FL', 'FR', 'BL', 'BR'):
        x = 0.28 if side.endswith('L') else -0.28
        y = 0.24 if side.startswith('F') else -0.65
        parent = 'Spine02' if side.startswith('F') else 'Hips'
        specs[f'Leg{side}_Upper'] = ((x, y, 0.70), (x, y, 0.40), parent)
        specs[f'Leg{side}_Lower'] = ((x, y, 0.40), (x, y + 0.06, 0.16), f'Leg{side}_Upper')
        specs[f'Leg{side}_Paw'] = ((x, y + 0.06, 0.16), (x, y + 0.20, 0.12), f'Leg{side}_Lower')
    for name, (head, tail, parent_name) in specs.items():
        bone = edit.new(name); bone.head = head; bone.tail = tail
        if parent_name: bone.parent = edit[parent_name]
        if name.startswith('Offset_') or name == 'Root': bone.use_deform = False
    bpy.ops.object.mode_set(mode='OBJECT')
    deform_names = [name for name in specs if name not in ('Root',) and not name.startswith('Offset_')]
    groups = {name: mesh_obj.vertex_groups.new(name=name) for name in deform_names}
    segments = {name: (Vector(specs[name][0]), Vector(specs[name][1])) for name in deform_names}
    def dist_to_segment(point, a, b):
        direction = b - a
        t = max(0.0, min(1.0, (point - a).dot(direction) / max(1e-10, direction.length_squared)))
        return (point - (a + t * direction)).length
    for vertex in mesh_obj.data.vertices:
        distances = sorted((dist_to_segment(vertex.co, a, b), name) for name, (a, b) in segments.items())[:2]
        inv = [1.0 / max(0.03, distance) for distance, _name in distances]
        total = sum(inv)
        for weight, (_distance, name) in zip(inv, distances):
            groups[name].add([vertex.index], weight / total, 'REPLACE')
    arm_mod = mesh_obj.modifiers.new('PetArmature', 'ARMATURE'); arm_mod.object = arm
    mesh_obj.parent = arm
    return arm


def main():
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
    mesh_obj = make_mesh()
    add_shape_keys(mesh_obj)
    # Smart UV projection gives a temporary non-overlapping atlas for the joined volume.
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(island_margin=0.02)
    bpy.ops.object.mode_set(mode='OBJECT')
    make_armature(mesh_obj)
    scene = bpy.context.scene
    scene['pet_placeholder'] = True
    scene['release_status'] = 'TEMPORARY - replace with reviewed human-authored source'
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT))
    print(f'Created temporary placeholder source: {OUTPUT}')


if __name__ == '__main__':
    main()
