# Blender source assets

## Original character files supplied by the user

`original-blends/` contains the original editable Blender 2.79 files for Penny, Nina and Buddy. Their checksums, mesh/rig inventory and conversion status are recorded in [`original-blends/README.md`](original-blends/README.md) and [`original-blends/manifest.json`](original-blends/manifest.json). They are preserved unchanged. The models are separate meshes with three-bone rigs; they do not contain shape keys or animation actions, and are not the reviewed shared-topology production mesh.

The browser demo currently loads GLB files, not `.blend` files. A test conversion with Assimp lost textures and skinning, so it was rejected. Do not use that lossy output. A Blender-based GLB export plus visual review is required before wiring these sources into the runtime.

## Production gate

`base_pet.blend` remains the required reviewed source for the shared production mesh, rig and shape keys. The user-provided models are valid character-specific sources, but they do not satisfy that common-mesh acceptance gate.
