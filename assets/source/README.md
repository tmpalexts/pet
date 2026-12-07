# Required human-authored Blender source

`base_pet.blend` is intentionally not synthesized by the build script. It must be
modeled and approved by a human before release. `tools/create_placeholder_pet.py`
can create a separate temporary `placeholder_pet.blend` for development only; it
is expressly not a substitute for the reviewed source. The source should contain the
single shared mesh, UVs, armature using the names in `docs/ARCHITECTURE.md`,
required shape keys, and helper pivots `Offset_Jaw`, `Offset_Nose`,
`Offset_Ear_L`, `Offset_Ear_R`, `Offset_Tail01`. Keep this README until the
reviewed source is supplied; the current application figure is a runtime-only
placeholder.
