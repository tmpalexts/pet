# Pet

Local-first, web-based virtual pet prototype. The app separates deterministic
behavior, emotion, audio, 3D presentation, local memory, and an optional local AI
proxy. Its default AI provider is a deterministic mock.

## Run

- `npm ci`
- `npm run dev` — Vite web app at the printed address
- Optional: `npm run dev:ai` in a second terminal to enable the local mock AI
- `npm test`, `npm run typecheck`, `npm run build`

The AI proxy listens on port 8787 and is reached by the browser through Vite's
relative `/api` proxy. No browser code calls localhost directly. The static
website works without the AI proxy.

## Asset status

The shared production `assets/source/base_pet.blend` is still not supplied. The
project owner has now provided separate Blender 2.79 sources for Penny, Nina
and Buddy under `assets/source/original-blends/`; these are preserved unchanged,
but need a Blender-based GLB export before they can be loaded by the web app.
The live species picker currently loads bundled, attributed GLB previews from
`assets/external/`: the dog, cat and rabbit silhouettes, plus a distinct CC0
Corgi model. The picker offers additional coat-color looks and offline quick
actions (snack, nap, wellbeing
tips), a persistent local profile name, saved needs and circadian behavior. These
features bring selected ideas from the original Penny & Friends project into
this web prototype; the coat presets are not new breed geometry. The meshes are
not a shared mesh, not cross-species morphs, and not production-approved. Their
attribution, source links, validation and hashes are in `CREDITS.md` and
`assets/external/manifest.json`.

If a prototype cannot load, the app falls back to `assets/base_pet.glb`, generated
by the dependency-free `tools/build_placeholder_glb.py`. That separate
procedural stand-in uses intersecting ellipsoid parts and is not a continuous,
reviewed sculpt. The Blender processing path remains available for the eventual
human-modeled shared source. Replace all prototypes with a human-reviewed
`base_pet.blend` and validated export before release. See
[architecture](docs/ARCHITECTURE.md) and [milestones](docs/MILESTONES.md).
