# Milestones and acceptance gates

Estimates are person-days, excluding external approval wait time. They are planning estimates, not a claim that art inputs exist.

| Milestone | Estimate | Acceptance |
|---|---:|---|
| M1 — Hand-authored source mesh and shared rig | 8–15 | Reviewed Blender source; one manifold quad-dominant shared mesh; required bone and morph names; posed/morph extreme review. **Blocked until the human-authored source is supplied.** |
| M2 — Deterministic asset processing and skin schema | 5–8 | Headless source validation and JSON report; LOD budgets satisfied; skin weights/morphs retained; PBR maps and UVs checked. |
| M3 — Procedural audio | 4–6 | Three profile timbres work without samples; audio starts after user gesture; scheduling and hardware onset measurements documented. |
| M4 — Behavior and emotion core | 5–7 | Deterministic tests for Markov-style transitions, anti-repeat, needs and circadian weighting; idle life signs continue offline; reduced motion honored. |
| M5 — AI bridge, local proxy and IndexedDB | 5–7 | Mock default; provider adapters isolated; schema rejection and timeout tests; no external request without explicit opt-in; one-click local memory wipe. |
| M6 — Species skin integration and accessible demo | 7–12 | Same reviewed GLB used for all skins; UI and keyboard/touch interactions work; screen reader labels and AA contrast review; Pages deploy excludes proxy. |
| M7 — Release candidate optimization | 4–8 | Bundle, frame-time, texture and memory budgets measured on named desktop/mobile targets; regression checks and credits/license audit complete. |

## Current implementation status

The web scaffold, behavior/emotion modules, procedural audio starter, relative-path mock AI proxy, IndexedDB helper and three JSON skin recipes exist. Four locally bundled, attributed GLB previews (dog, Corgi, cat and rabbit) are available; the picker adds color-only coat looks for additional variety. The user supplied 2.79 Blender sources for Penny, Nina and Buddy are preserved with hashes, but not connected to the runtime until they can be exported to GLB without loss and visually reviewed. Selected original-project ideas are ported to the web demo: offline snack/nap/tip quick actions, a local profile name and saved wellbeing needs alongside circadian behavior. These are development previews, not M6 acceptance. The shared human-authored Blender file, approved common mesh with rig/morphs/LODs and species PBR textures remain outstanding. The dependency-free procedural GLB remains the fallback and is separately Khronos-validator tested. Blender itself is not executable in this environment because required system X/GL libraries are absent. No production-quality claims are made for the externally sourced prototype anatomy, audio timbre realism, end-to-end output latency, frame budget, texture budgets or external provider adapters until measured and reviewed.
