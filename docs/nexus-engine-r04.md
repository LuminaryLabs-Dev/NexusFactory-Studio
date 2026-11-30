# R04 — NexusEngine preview integration and native review

Studio loads the actual public NexusEngine package entry points at Git commit `e26a7bc19cd8b91834ac7373fcd0fe6c1c27898e` using a pinned browser import map. The Three.js provider is pinned to r180, matching the approved sandbox renderer package. No Engine or legacy Factory repo changes are required. Factory procedural generation and export remain manifest-owned; Studio connects the real asset value to Engine asset loading, object registry, procedural scene, presentation configuration and typed Authoring project transaction. The selected recipe and asset receipt appear in Developer diagnostics. The central Engine tick advances the selected preview provider; the mesh and sprite viewers do not run a second animation loop in Studio. The isolated thumbnail provider retains its standalone mode.

The host serializes preview transactions, checks current generation/selection tokens before rendering, uses two stable asset slots, verifies resolved values and invalidates old runtime values. Authoring undo history is bounded to 32 entries; session receipts are not count-capped (the 64-receipt cap broke long sessions). Recipe persistence outside the active Engine session remains the existing Forge loadout/collection system. The Engine session is not a replacement for the asset generator registry, nor is the Three.js provider itself part of Engine Core. Native Unity import is a separate concern.

## Reproduce the qualification

Use the approved Luminary framework Three.js/NexusEngine sandbox recovery package and current pinned Engine source, according to GUIDE-010, 078 and 079. Supply exact `nexusengine` source at the above commit, Three.js `0.180.0`, and `@headless-three/renderer` `0.4.5` in the local Studio Node module resolution path. Use the package's task-local Mesa Vulkan environment wrapper; do not change machine-wide dependencies. The browser uses native WebGL; this native WGPU review path tests the same mesh scene, geometry, material, camera and stage code without claiming browser WebGL equivalence.

```sh
node scripts/validate-engine-host.mjs
# Under the recovered renderer's with-kit-env.sh environment:
node scripts/render-campaign.mjs --kits ../NexusFactory-Kits --campaign ../production-r04 --out ../mesh-review-r04
node scripts/render-campaign.mjs --kits ../NexusFactory-Kits --campaign ../production-r04 --out ../mesh-review-r04 --resume
```

Mesh review regenerates the exact receipt-bound artifact, checks the original exported file SHA-256 and artifact hash, and renders with the real Studio provider. Existing successful preview images are checked by SHA-256 on resume; failed/unrendered items can be retried. The renderer receipt binds each PNG to its exact artifact hash and campaign. The optional `--width` and `--height` values are bounded to 128–2048; maintain the same dimensions on resume. Use the independent Kits review script for every PNG/GLB export and the review gallery. Source-defined corridor entrances enable an interior camera, and actual vertex colors are preserved in material previews. Commercial art acceptance remains separate.
