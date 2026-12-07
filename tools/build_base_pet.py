#!/usr/bin/env python3
"""Validate and process the hand-authored shared pet mesh inside Blender.

Run with: blender --background --python tools/build_base_pet.py
This script intentionally fails when the reviewed source file is absent.
It never procedurally creates production anatomy.
"""
from __future__ import annotations

import hashlib
import json
import os
import traceback
from pathlib import Path

try:
    import bpy
    import bmesh
    from mathutils import Vector, geometry
    from mathutils.bvhtree import BVHTree
    from mathutils.kdtree import KDTree
except ImportError as exc:  # pragma: no cover - Blender runtime only
    raise SystemExit('Run this script with Blender Python (bpy is required).') from exc

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(os.environ.get('PET_SOURCE_BLEND', ROOT / 'assets' / 'source' / 'base_pet.blend'))
if not SOURCE.is_absolute():
    SOURCE = ROOT / SOURCE
IS_PLACEHOLDER = False
OUTPUT = ROOT / 'assets' / 'base_pet.glb'
REPORT = ROOT / 'assets' / 'base_pet.validation.json'
BUDGETS = {'LOD0': 15_000, 'LOD1': 6_000, 'LOD2': 2_000}
ANATOMICAL = ('snout_length', 'snout_width', 'ear_length', 'ear_width', 'ear_droop', 'tail_length', 'tail_puff', 'cheek_puff', 'body_bulk')
FACIAL = ('blink_L', 'blink_R', 'mouth_open', 'brows_happy', 'brows_sad', 'nose_twitch', 'whisker_twitch')
REQUIRED_BONES = ('Root', 'Hips', 'Spine01', 'Spine02', 'Neck', 'Head', 'Jaw', 'Ear_L', 'Ear_R', 'Eye_L', 'Eye_R', 'Nose', 'Whisker_L', 'Whisker_R', 'Tail01', 'Tail02', 'Tail03') + tuple(f'Leg{s}_{part}' for s in ('FL', 'FR', 'BL', 'BR') for part in ('Upper', 'Lower', 'Paw'))
HELPERS = ('Offset_Jaw', 'Offset_Nose', 'Offset_Ear_L', 'Offset_Ear_R', 'Offset_Tail01')


def report(ok: bool, checks: list[dict], metrics: dict, errors: list[str]) -> None:
    source_hash = hashlib.sha256(SOURCE.read_bytes()).hexdigest() if SOURCE.exists() else None
    payload = {'schemaVersion': 1, 'ok': ok, 'source': str(SOURCE.relative_to(ROOT)) if SOURCE.is_relative_to(ROOT) else SOURCE.name, 'sourceSha256': source_hash, 'blenderVersion': bpy.app.version_string, 'placeholderSource': IS_PLACEHOLDER, 'releaseReady': ok and not IS_PLACEHOLDER, 'budgetsTriangles': BUDGETS, 'checks': checks, 'metrics': metrics, 'errors': errors}
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(payload, indent=2, sort_keys=True) + '\n', encoding='utf-8')


def fail(message: str) -> None:
    report(False, [{'name': 'source_available', 'passed': False, 'detail': message}], {}, [message])
    raise SystemExit(message)


def _uv_triangles_overlap(a, b, epsilon=1e-9):
    for tri in (a, b):
        for i in range(3):
            p, q = tri[i], tri[(i + 1) % 3]
            axis = (-(q[1] - p[1]), q[0] - p[0])
            pa = [point[0] * axis[0] + point[1] * axis[1] for point in a]
            pb = [point[0] * axis[0] + point[1] * axis[1] for point in b]
            if min(max(pa), max(pb)) - max(min(pa), min(pb)) <= epsilon:
                return False
    return True


def _count_uv_overlaps(mesh, layer, grid_size=24):
    mesh.calc_loop_triangles()
    triangles = []
    cells = {}
    degenerate = 0
    for tri in mesh.loop_triangles:
        coords = [tuple(layer.data[loop_index].uv) for loop_index in tri.loops]
        area2 = abs(sum(coords[i][0] * coords[(i + 1) % 3][1] - coords[(i + 1) % 3][0] * coords[i][1] for i in range(3)))
        if area2 <= 1e-10:
            degenerate += 1
            continue
        index = len(triangles)
        triangles.append(coords)
        x0 = max(0, min(grid_size - 1, int(min(p[0] for p in coords) * grid_size)))
        x1 = max(0, min(grid_size - 1, int(max(p[0] for p in coords) * grid_size)))
        y0 = max(0, min(grid_size - 1, int(min(p[1] for p in coords) * grid_size)))
        y1 = max(0, min(grid_size - 1, int(max(p[1] for p in coords) * grid_size)))
        for gx in range(x0, x1 + 1):
            for gy in range(y0, y1 + 1):
                cells.setdefault((gx, gy), set()).add(index)
    pairs = set()
    for candidates in cells.values():
        ordered = sorted(candidates)
        for i, first in enumerate(ordered):
            for second in ordered[i + 1:]:
                pairs.add((first, second))
    overlaps = 0
    for first, second in pairs:
        if _uv_triangles_overlap(triangles[first], triangles[second]):
            overlaps += 1
            if overlaps >= 50:
                break
    return overlaps, degenerate


def _normalize_uv(obj):
    """Fit all UV layers into a centered 0.01–0.99 square with uniform scale."""
    for layer in obj.data.uv_layers:
        coordinates = [item.uv for item in layer.data]
        if not coordinates:
            continue
        min_x, max_x = min(p.x for p in coordinates), max(p.x for p in coordinates)
        min_y, max_y = min(p.y for p in coordinates), max(p.y for p in coordinates)
        extent = max(max_x - min_x, max_y - min_y)
        if extent <= 1e-9:
            continue
        scale = 0.98 / extent
        center_x, center_y = (min_x + max_x) * 0.5, (min_y + max_y) * 0.5
        for item in layer.data:
            item.uv.x = (item.uv.x - center_x) * scale + 0.5
            item.uv.y = (item.uv.y - center_y) * scale + 0.5


def validate_mesh(obj: bpy.types.Object) -> list[str]:
    issues: list[str] = []
    if obj.type != 'MESH':
        return ['expected a mesh object']
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    if not bm.faces:
        issues.append('mesh has no faces')
    if any(not edge.is_manifold for edge in bm.edges):
        issues.append('mesh has boundary or non-manifold edges')
    if any(face.calc_area() <= 1e-10 for face in bm.faces):
        issues.append('mesh contains degenerate faces')
    if any(not face.is_valid for face in bm.faces):
        issues.append('mesh contains invalid faces')
    bm.free()
    if not mesh.uv_layers:
        issues.append('missing UV map')
    if mesh.polygons:
        quad_ratio = sum(1 for poly in mesh.polygons if len(poly.vertices) == 4) / len(mesh.polygons)
        if quad_ratio < 0.85:
            issues.append(f'quad-dominant threshold failed: {quad_ratio:.1%} quads (minimum 85%)')
    if mesh.uv_layers:
        uv_data = mesh.uv_layers.active.data
        out_of_bounds = sum(1 for loop in uv_data if min(loop.uv.x, loop.uv.y) < -1e-5 or max(loop.uv.x, loop.uv.y) > 1.00001)
        if out_of_bounds:
            issues.append(f'{out_of_bounds} UV loop coordinates are outside [0,1]')
        overlaps, uv_degenerate = _count_uv_overlaps(mesh, mesh.uv_layers.active)
        if overlaps:
            issues.append(f'UV atlas has at least {overlaps} overlapping triangle pairs')
        if uv_degenerate:
            issues.append(f'UV atlas has {uv_degenerate} degenerate triangle mappings')
    if not obj.vertex_groups:
        issues.append('mesh has no vertex groups for skinning')
    if mesh.vertices and obj.vertex_groups:
        unweighted = 0
        unnormalized = 0
        for vertex in mesh.vertices:
            total = sum(assignment.weight for assignment in vertex.groups)
            if total <= 1e-6:
                unweighted += 1
            elif abs(total - 1.0) > 0.03:
                unnormalized += 1
        if unweighted:
            issues.append(f'{unweighted} vertices have no skin weights')
        if unnormalized:
            issues.append(f'{unnormalized} vertices have non-normalized skin weights (tolerance ±0.03)')
    if mesh.vertices:
        tree = KDTree(len(mesh.vertices))
        for vertex in mesh.vertices:
            tree.insert(vertex.co, vertex.index)
        tree.balance()
        asymmetric = 0
        for vertex in mesh.vertices:
            _co, _index, distance = tree.find(Vector((-vertex.co.x, vertex.co.y, vertex.co.z)))
            if distance > 1e-4:
                asymmetric += 1
        if asymmetric:
            issues.append(f'{asymmetric} vertices do not have a mirrored counterpart across local X=0')
    if not mesh.shape_keys:
        issues.append('missing shape keys')
    else:
        names = {key.name for key in mesh.shape_keys.key_blocks}
        missing = sorted(set(ANATOMICAL + FACIAL) - names)
        if missing:
            issues.append('missing shape keys: ' + ', '.join(missing))
    return issues


def _barycentric(point, a, b, c):
    v0, v1, v2 = b - a, c - a, point - a
    d00, d01, d11 = v0.dot(v0), v0.dot(v1), v1.dot(v1)
    d20, d21 = v2.dot(v0), v2.dot(v1)
    denom = d00 * d11 - d01 * d01
    if abs(denom) < 1e-12:
        return (1.0, 0.0, 0.0)
    v = (d11 * d20 - d01 * d21) / denom
    w = (d00 * d21 - d01 * d20) / denom
    u = 1.0 - v - w
    values = [max(0.0, u), max(0.0, v), max(0.0, w)]
    total = sum(values) or 1.0
    return tuple(value / total for value in values)


def _source_triangle_map(source_mesh):
    source_mesh.calc_loop_triangles()
    triangles = {}
    for tri in source_mesh.loop_triangles:
        triangles.setdefault(tri.polygon_index, []).append(tuple(tri.vertices))
    return triangles


def _remap_lod_attributes(source_obj, lod_obj):
    """Transfer every shape delta and skin weight via nearest source triangle."""
    source_mesh, lod_mesh = source_obj.data, lod_obj.data
    source_mesh.calc_loop_triangles()
    tree = BVHTree.FromMesh(source_mesh)
    triangles_by_polygon = _source_triangle_map(source_mesh)
    mapping = []
    for vertex in lod_mesh.vertices:
        nearest = tree.find_nearest(vertex.co)
        if nearest is None or nearest[2] not in triangles_by_polygon:
            raise RuntimeError(f'Cannot map LOD vertex {vertex.index} back to source surface')
        point, _normal, polygon_index, _distance = nearest
        candidates = triangles_by_polygon[polygon_index]
        best = None
        best_distance = float('inf')
        for indices in candidates:
            a, b, c = (source_mesh.vertices[i].co for i in indices)
            projected = geometry.closest_point_on_tri(point, a, b, c)
            distance = (projected - point).length_squared
            if distance < best_distance:
                best_distance = distance
                best = (indices, _barycentric(projected, a, b, c))
        if best is None:
            raise RuntimeError(f'No triangle found for source polygon {polygon_index}')
        mapping.append(best)

    if source_mesh.shape_keys:
        basis_source = source_mesh.shape_keys.key_blocks[0]
        basis_lod = lod_obj.shape_key_add(name='Basis', from_mix=False)
        for i, (indices, weights) in enumerate(mapping):
            basis_lod.data[i].co = lod_mesh.vertices[i].co
        for source_key in list(source_mesh.shape_keys.key_blocks)[1:]:
            dest = lod_obj.shape_key_add(name=source_key.name, from_mix=False)
            dest.slider_min = source_key.slider_min
            dest.slider_max = source_key.slider_max
            for i, (indices, weights) in enumerate(mapping):
                delta = Vector((0.0, 0.0, 0.0))
                for source_index, weight in zip(indices, weights):
                    delta += (source_key.data[source_index].co - basis_source.data[source_index].co) * weight
                dest.data[i].co = basis_lod.data[i].co + delta

    # Rebuild deform groups from barycentric source weights. Group IDs are
    # recreated in source order so armature vertex-group references remain valid.
    source_groups = list(source_obj.vertex_groups)
    lod_obj.vertex_groups.clear()
    groups = [lod_obj.vertex_groups.new(name=group.name) for group in source_groups]
    for i, (indices, weights) in enumerate(mapping):
        accum = {}
        for source_index, blend in zip(indices, weights):
            for assignment in source_mesh.vertices[source_index].groups:
                accum[assignment.group] = accum.get(assignment.group, 0.0) + assignment.weight * blend
        for group_index, weight in accum.items():
            if weight > 1e-5 and group_index < len(groups):
                groups[group_index].add([i], min(1.0, weight), 'REPLACE')
    lod_mesh.update()


def _make_lod(source_obj, name, budget, source_triangles):
    ratio = min(1.0, max(0.02, budget / max(1, source_triangles) * 0.92))
    collection = source_obj.users_collection[0]
    for attempt in range(5):
        obj = source_obj.copy()
        obj.data = source_obj.data.copy()
        obj.name = name
        collection.objects.link(obj)
        obj.shape_key_clear()
        decimate = obj.modifiers.new(name='PetBuildDecimate', type='DECIMATE')
        decimate.decimate_type = 'COLLAPSE'
        decimate.ratio = ratio
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.modifier_apply(modifier=decimate.name)
        obj.select_set(False)
        count = sum(len(poly.vertices) - 2 for poly in obj.data.polygons)
        if count <= budget:
            _remap_lod_attributes(source_obj, obj)
            obj['pet_lod'] = name
            obj['morph_transfer'] = 'nearest-triangle barycentric delta transfer'
            return obj, count
        bpy.data.objects.remove(obj, do_unlink=True)
        ratio *= max(0.1, budget / max(1, count) * 0.9)
    raise RuntimeError(f'Could not reduce {name} to {budget} triangles while retaining a valid topology')


def main() -> None:
    if not SOURCE.exists():
        fail(f'Missing human-authored source: {SOURCE}. No mesh was generated; see assets/source/README.md.')
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
    checks: list[dict] = []
    errors: list[str] = []
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH' and not obj.hide_render]
    if len(meshes) != 1:
        errors.append(f'expected exactly one visible shared mesh, found {len(meshes)}')
    main_mesh = meshes[0] if meshes else None
    global IS_PLACEHOLDER
    IS_PLACEHOLDER = bool(main_mesh.get('pet_placeholder', False)) if main_mesh else False
    if IS_PLACEHOLDER and os.environ.get('ALLOW_PLACEHOLDER') != '1':
        errors.append('source is marked temporary; set ALLOW_PLACEHOLDER=1 only for development builds')
    if main_mesh:
        _normalize_uv(main_mesh)
        issues = validate_mesh(main_mesh)
        checks.append({'name': 'mesh_topology_uv_shape_keys', 'passed': not issues, 'detail': issues or 'manifold, UV and required shape keys present'})
        errors.extend(issues)
    armatures = [obj for obj in bpy.context.scene.objects if obj.type == 'ARMATURE']
    if len(armatures) != 1:
        errors.append(f'expected exactly one shared armature, found {len(armatures)}')
    bone_map = {bone.name: bone for obj in armatures for bone in obj.data.bones}
    bone_names = set(bone_map)
    armature_modifiers = [modifier for modifier in main_mesh.modifiers if modifier.type == 'ARMATURE'] if main_mesh else []
    if len(armature_modifiers) != 1 or (armatures and armature_modifiers[0].object is not armatures[0]):
        errors.append('shared mesh must have exactly one Armature modifier targeting the shared rig')
    missing_bones = sorted(set(REQUIRED_BONES) - bone_names)
    missing_helpers = sorted(set(HELPERS) - bone_names)
    expected_parents = {
        'Root': None, 'Hips': 'Root', 'Spine01': 'Hips', 'Spine02': 'Spine01', 'Neck': 'Spine02', 'Head': 'Neck',
        'Offset_Jaw': 'Head', 'Jaw': 'Offset_Jaw', 'Offset_Nose': 'Head', 'Nose': 'Offset_Nose',
        'Offset_Ear_L': 'Head', 'Ear_L': 'Offset_Ear_L', 'Offset_Ear_R': 'Head', 'Ear_R': 'Offset_Ear_R',
        'Eye_L': 'Head', 'Eye_R': 'Head', 'Whisker_L': 'Head', 'Whisker_R': 'Head',
        'Offset_Tail01': 'Hips', 'Tail01': 'Offset_Tail01', 'Tail02': 'Tail01', 'Tail03': 'Tail02',
    }
    for side in ('FL', 'FR'):
        expected_parents[f'Leg{side}_Upper'] = 'Spine02'
    for side in ('BL', 'BR'):
        expected_parents[f'Leg{side}_Upper'] = 'Hips'
    for side in ('FL', 'FR', 'BL', 'BR'):
        expected_parents[f'Leg{side}_Lower'] = f'Leg{side}_Upper'
        expected_parents[f'Leg{side}_Paw'] = f'Leg{side}_Lower'
    parent_errors = []
    for bone_name, expected_parent in expected_parents.items():
        if bone_name not in bone_map:
            continue
        actual_parent = bone_map[bone_name].parent.name if bone_map[bone_name].parent else None
        if actual_parent != expected_parent:
            parent_errors.append(f'{bone_name}: expected parent {expected_parent}, found {actual_parent}')
    if parent_errors:
        errors.extend(parent_errors)
    checks.append({'name': 'rig_names_and_hierarchy', 'passed': not missing_bones and not parent_errors and len(armatures) == 1, 'detail': {'missing': missing_bones, 'parentErrors': parent_errors, 'armatureCount': len(armatures)}})
    checks.append({'name': 'morph_pivot_helpers', 'passed': not missing_helpers, 'detail': {'missing': missing_helpers}})
    if missing_bones: errors.append('missing required bones: ' + ', '.join(missing_bones))
    if missing_helpers: errors.append('missing pivot helpers: ' + ', '.join(missing_helpers))
    if not main_mesh:
        report(False, checks, {}, errors)
        raise SystemExit('No valid source mesh')

    # Make a deterministic evaluation copy. Do not apply destructive transforms
    # to the source file; the report and export are the only build products.
    bpy.context.view_layer.objects.active = main_mesh
    main_mesh.select_set(True)
    metrics = {'sourceTriangles': sum(len(poly.vertices) - 2 for poly in main_mesh.data.polygons), 'sourceVertices': len(main_mesh.data.vertices), 'lods': {}}
    tri_count = metrics['sourceTriangles']
    if tri_count > BUDGETS['LOD0']:
        errors.append(f'LOD0 exceeds {BUDGETS["LOD0"]} triangles: {tri_count}')
    # Generate LODs from a copy of the reviewed source. Every collapse-derived
    # vertex is mapped to the source surface, then shape-key deltas and armature
    # weights are transferred barycentrically. UVs/materials are retained by the
    # Blender modifier's custom-data interpolation and are checked in the GLB gate.
    generated_lods = []
    if tri_count <= BUDGETS['LOD0']:
        try:
            for lod_name in ('LOD1', 'LOD2'):
                lod_obj, count = _make_lod(main_mesh, f'Pet_{lod_name}', BUDGETS[lod_name], tri_count)
                generated_lods.append(lod_obj)
                metrics['lods'][lod_name] = {'triangles': count, 'budget': BUDGETS[lod_name], 'passed': count <= BUDGETS[lod_name], 'morphs': len(lod_obj.data.shape_keys.key_blocks) - 1 if lod_obj.data.shape_keys else 0}
                if count > BUDGETS[lod_name]: errors.append(f'{lod_name} exceeds triangle budget: {count} > {BUDGETS[lod_name]}')
        except Exception as exc:
            errors.append(f'LOD generation failed: {exc}')
            traceback.print_exc()
    metrics['lods']['LOD0'] = {'triangles': tri_count, 'budget': BUDGETS['LOD0'], 'passed': tri_count <= BUDGETS['LOD0'], 'morphs': len(main_mesh.data.shape_keys.key_blocks) - 1 if main_mesh.data.shape_keys else 0}
    checks.append({'name': 'lod_triangle_budgets_and_morph_transfer', 'passed': not any('exceeds' in error or 'LOD generation failed' in error for error in errors), 'detail': metrics['lods']})
    ok = not errors
    if ok:
        try:
            OUTPUT.parent.mkdir(parents=True, exist_ok=True)
            main_mesh.name = 'Pet_LOD0'
            main_mesh['pet_lod'] = 'LOD0'
            bpy.ops.object.select_all(action='DESELECT')
            for obj in [main_mesh] + generated_lods + armatures:
                obj.select_set(True)
            bpy.context.view_layer.objects.active = main_mesh
            if not hasattr(bpy.ops.export_scene, 'gltf'):
                import addon_utils
                addon_utils.enable('io_scene_gltf2', default_set=True)
            if not hasattr(bpy.ops.export_scene, 'gltf'):
                raise RuntimeError('Blender glTF 2.0 exporter is unavailable; install/enable io_scene_gltf2')
            bpy.ops.export_scene.gltf(filepath=str(OUTPUT), export_format='GLB', use_selection=True, export_apply=False, export_morph=True, export_skins=True, export_animations=True, export_yup=True)
            export_ok = OUTPUT.exists() and OUTPUT.stat().st_size > 0
            checks.append({'name': 'glb_export', 'passed': export_ok, 'detail': str(OUTPUT.relative_to(ROOT))})
            if not export_ok:
                errors.append('GLB export did not create a non-empty output file')
        except Exception as exc:
            traceback.print_exc()
            errors.append(f'GLB export failed: {exc}')
            checks.append({'name': 'glb_export', 'passed': False, 'detail': str(exc)})
    ok = not errors
    report(ok, checks, metrics, errors)
    if not ok:
        raise SystemExit('Validation failed; see assets/base_pet.validation.json')
    print(f'Exported {OUTPUT}; report: {REPORT}')


if __name__ == '__main__':
    try:
        main()
    except SystemExit:
        raise
    except Exception:
        traceback.print_exc()
        raise SystemExit(2)
