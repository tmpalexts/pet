# Animal model research and integration status

Four local GLB previews are now integrated into the development demo: the three species prototypes plus a separate Corgi model. They are distinct meshes (not common-topology morphs), which makes the species recognizable but does not satisfy the reviewed shared-mesh production gate. Other breed-like picker names are color-only previews, not additional breed geometry. Source provenance, licensing, hashes, clips, and validation are recorded in [`assets/external/manifest.json`](../assets/external/manifest.json) and [`CREDITS.md`](../CREDITS.md).

## Integrated prototypes

- **Dog:** German Shepherd, “Stylized Low Poly German Shepherd” by DreamNoms, CC BY 4.0. The GLB is the optimized derivative distributed in [StoryStage's public asset mirror](https://github.com/storystage/backstage-assets/tree/3fb6aceca39da733c38d5c5e2ec7ef142f059de1/models/sketchfab/Quadruped); original [Sketchfab source](https://sketchfab.com/3d-models/stylized-low-poly-german-shepherd-18d8fbe184c5448283762893b6ea9752). 852 triangles; idle, walk, run and jump.
- **Cat:** ginger cat by Popyca (Vuena), CC0 1.0, downloaded from [Vuena's public repository](https://github.com/Vuena/free-low-poly-animals-cc0). 7,188 triangles in LOD0 and 2,452 in LOD1; 12 clips. LOD1 is selected on tablet/mobile and is 452 triangles above the app's 2k narrow-mobile target.
- **Rabbit:** “Low poly rabbit” by Tin3D, CC BY 4.0. The GLB is the optimized derivative distributed in [StoryStage's public asset mirror](https://github.com/storystage/backstage-assets/tree/3fb6aceca39da733c38d5c5e2ec7ef142f059de1/models/sketchfab/Quadruped); original [Sketchfab source](https://sketchfab.com/3d-models/low-poly-rabbit-284412021a4c42879b894271c0bcc634). 502 triangles; idle and run.
- **Corgi dog variant:** Gobkit / Alsomind Tech Co., Ltd., CC0 1.0, from [`animal/Corgi.glb`](https://github.com/Ariescar/gobkit-free-assets/tree/0d654ab3306515b1b63621a5c6548554034482dc/animal). 508 triangles, skinned and animated; one clip named `clip`; 3 validator warnings, 0 errors.

Dog and rabbit files received a narrowly scoped cleanup of unused joint indices where the corresponding skinning weight was exactly zero. `tools/sanitize_external_glb.py` documents that deterministic operation. Khronos validator results: zero errors for all four; dog retains five source-structure warnings, rabbit one and Corgi three. The cat has zero warnings. The model files load locally; the browser does not request model data from a third party at runtime. The models load locally; the browser does not request model data from a third party at runtime.

## Vinish.dev collections

- [Dogs](https://vinish.dev/free-3d-models/dogs) lists 12 breeds; [cats](https://vinish.dev/free-3d-models/cats) lists 12 types; [rabbits, mice and squirrels](https://vinish.dev/free-3d-models/rabbits-mice-and-squirrels) includes three rabbits/hares. The pages advertise rigged GLBs and CC BY 4.0.
- The listed Vinish binaries are hosted outside the sandbox's permitted download hosts, and the direct page reader returns no binary bytes. Those exact GLBs were therefore not imported. The integrated models above are locally retrievable, licensed alternatives, not Vinish assets.

## Decision and remaining gate

The app remains offline-first and falls back to the procedural `assets/base_pet.glb` if a species prototype fails to load. Separate user-provided Blender 2.79 source scenes for Penny, Nina and Buddy are preserved under `assets/source/original-blends/`; they have not been used as runtime models because a trial conversion discarded skinning and textures. The three integrated models are temporary, individually sourced previews. They have separate skeletons and topology, and cannot be smoothly morphed into one another. They do not replace the hand-authored, human-reviewed `assets/source/base_pet.blend` requirement. Production still requires a continuous shared mesh, approved rig and shape keys, species morph validation, required LOD budgets, and human art review.
