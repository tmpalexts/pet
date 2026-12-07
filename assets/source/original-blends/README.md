# User-provided Penny & Friends Blender sources

The three files in this folder were supplied by the user in `penny-friends-3d-blend.zip` and preserved as editable source files. They identify the original project and MIT license in their Blender metadata. The uploaded archive stored each `.blend` payload gzip-compressed; the copies here have been decompressed and retain their original Blender file bytes.

| Character | Blender file | Blender version | Mesh vertices | Polygons | Armature bones | Shape keys | Actions |
|---|---|---:|---:|---:|---:|---:|---:|
| Penny | [`penny.blend`](penny.blend) | 2.79 | 3,068 | 2,848 | 3 | none | none |
| Nina | [`nina.blend`](nina.blend) | 2.79 | 13,051 | 12,680 | 3 | none | none |
| Buddy | [`buddy.blend`](buddy.blend) | 2.79 | 15,548 | 15,116 | 3 | none | none |

SHA-256:

- Penny: `c4205708fa83b190fc079fe551e7b268152485fcbe5ffa9fa19dbe5b0240e439`
- Nina: `8fad1477be19f0840c9eb2c300e5da14050dc4f5d39d5bbbed54e21f248689b4`
- Buddy: `7b74ba444c20ef9f594efa01ac2082178b98f8b7398ac6b2fef6f5ec26740573`

Structural inspection found one mesh and one armature in each file. These are the original, editable models—not approved common-topology/morph-compatible meshes. They have no embedded animation actions or shape keys. A quick Assimp conversion test generated static GLBs without textures or skinning, so those lossy exports were deliberately rejected and are not shipped. A Blender-based export and visual review are still needed before these models can replace the runtime previews.

The original project is [tmpalexts/penny](https://github.com/tmpalexts/penny), licensed MIT. Each file also contains project/license metadata. These source assets were not modified during import.
