#!/usr/bin/env python3
"""Canonicalize unused JOINTS_0 slots in locally vendored GLBs.

When a corresponding WEIGHTS_0 value is exactly zero, the joint index is
semantically unused; setting it to zero avoids validator warnings without
changing any deformation. Writes in place and preserves all other GLB bytes.
"""
from __future__ import annotations

import json
import struct
import sys
from pathlib import Path

GLB_MAGIC = b"glTF"
JSON_CHUNK = 0x4E4F534A
BIN_CHUNK = 0x004E4942


def sanitize(path: Path) -> int:
    data = bytearray(path.read_bytes())
    if len(data) < 20 or data[:4] != GLB_MAGIC:
        raise ValueError(f"{path}: not a GLB file")
    version, total_length = struct.unpack_from("<II", data, 4)
    if version != 2 or total_length != len(data):
        raise ValueError(f"{path}: unsupported or truncated GLB")

    json_length, json_type = struct.unpack_from("<II", data, 12)
    if json_type != JSON_CHUNK:
        raise ValueError(f"{path}: JSON chunk is missing")
    document = json.loads(data[20:20 + json_length].decode("utf-8").rstrip(" \t\r\n\0"))
    bin_header = 20 + json_length
    bin_length, bin_type = struct.unpack_from("<II", data, bin_header)
    if bin_type != BIN_CHUNK:
        raise ValueError(f"{path}: BIN chunk is missing")
    bin_start = bin_header + 8
    binary = memoryview(data)[bin_start:bin_start + bin_length]

    changed = 0
    for mesh in document.get("meshes", []):
        for primitive in mesh.get("primitives", []):
            attributes = primitive.get("attributes", {})
            if "JOINTS_0" not in attributes or "WEIGHTS_0" not in attributes:
                continue
            joints = document["accessors"][attributes["JOINTS_0"]]
            weights = document["accessors"][attributes["WEIGHTS_0"]]
            if joints.get("type") != "VEC4" or weights.get("type") != "VEC4":
                raise ValueError(f"{path}: expected VEC4 skin attributes")
            j_view = document["bufferViews"][joints["bufferView"]]
            w_view = document["bufferViews"][weights["bufferView"]]
            if j_view.get("buffer", 0) != 0 or w_view.get("buffer", 0) != 0:
                raise ValueError(f"{path}: only embedded GLB buffers are supported")
            j_component = joints["componentType"]
            if j_component == 5121:
                j_size, j_format = 1, "<B"
            elif j_component == 5123:
                j_size, j_format = 2, "<H"
            else:
                raise ValueError(f"{path}: unsupported joint component type {j_component}")
            w_component = weights["componentType"]
            if w_component == 5126:
                w_size, w_format = 4, "<f"
            elif w_component == 5121 and weights.get("normalized"):
                w_size, w_format = 1, "<B"
            elif w_component == 5123 and weights.get("normalized"):
                w_size, w_format = 2, "<H"
            else:
                raise ValueError(f"{path}: unsupported weight component type {w_component}")

            j_stride = j_view.get("byteStride", 4 * j_size)
            w_stride = w_view.get("byteStride", 4 * w_size)
            j_base = j_view.get("byteOffset", 0) + joints.get("byteOffset", 0)
            w_base = w_view.get("byteOffset", 0) + weights.get("byteOffset", 0)
            if joints["count"] != weights["count"]:
                raise ValueError(f"{path}: joint and weight counts differ")
            for vertex in range(joints["count"]):
                for slot in range(4):
                    w_offset = w_base + vertex * w_stride + slot * w_size
                    weight = struct.unpack_from(w_format, binary, w_offset)[0]
                    if weight != 0:
                        continue
                    j_offset = j_base + vertex * j_stride + slot * j_size
                    old_joint = struct.unpack_from(j_format, binary, j_offset)[0]
                    if old_joint:
                        struct.pack_into(j_format, binary, j_offset, 0)
                        changed += 1
    path.write_bytes(data)
    return changed


if __name__ == "__main__":
    files = [Path(arg) for arg in sys.argv[1:]]
    if not files:
        raise SystemExit("usage: sanitize_external_glb.py FILE.glb [...]")
    for file in files:
        print(f"{file}: canonicalized {sanitize(file)} unused joint slots")
