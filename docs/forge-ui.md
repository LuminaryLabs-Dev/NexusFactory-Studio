# Studio 0.3.0 release spine

Studio serves the same [Kits revision](https://github.com/LuminaryLabs-Dev/NexusFactory-Kits/tree/ba7aa0464b0ba16e7f4049b697b6cfd329ca72dd) for discovery, generation and the specialist tools. The package lock and shared bundler supply the registry, SDK, Three.js and Engine. The [Kits inventory, provider checks and decisions](https://github.com/LuminaryLabs-Dev/NexusFactory-Kits/blob/ba7aa0464b0ba16e7f4049b697b6cfd329ca72dd/evidence/0.3.0/README.md) cover passes 1–5.

## Pass 6. Navigation and editors

Only Discover, Create, Collection and Progress are primary destinations. A link such as `?kit=everyday-dining-chair` opens a selected factory. The former tab URLs still work directly and from Tools.

| Tool | Existing route | Capability |
| --- | --- | --- |
| XR Lab | `src/xr/lab.html` | 15 interactive stations, gravity and controller probes |
| Kestrel | `src/kestrel.html` | 20 components and assemblies, sheets and inspection |
| Nexus Sequences | `src/sequence.html` | Open an encounter, edit and replay choices |
| Environments | `environments/#shrine` | Ten reference views, procedural layouts and local Blender controls |
| Living Atlas | `src/atlas.html` | Worlds, biomes, agents and growth |
| Orrery | `src/solar.html` | Orbits and terrain |
| Production | `src/production.html` | Existing producer inspection, step, replay and export |
| Factory Lab | `src/workspace.html` | Search, generate, compose, simulate, repair and reopen evidence |

The home page initially renders 24 cards. Sixteen WebP sheets contain 1,020 previews rendered by the existing mesh viewer from the reviewed GLBs. The index maps the producer ID to the zero-based 192 px cell in an 8 by 8 sheet. Use the source registry order for regeneration and update the index and sheets together. Ten existing environment illustrations depict final renders. The live layout GLB is a separate output. Other cards use category symbols until a rendered preview is available. The batch and gallery actions reuse the same services.

Workflow outputs remain JSON. Geometry receives a preview using the existing mesh viewer. Presentation transformations never change the export. The Triceratops provider needs Node for local files. Studio exposes its pinned document and local command. It does not evaluate arbitrary uploaded code. Only open registries whose JavaScript you trust.

## Pass 7. Progress and recovery

A new discovery pays 10 XP. Each unique validated factory and artifact digest pays 25 XP once. Creating five variations of one factory pays 100 XP once. Finishing a family or a collection pays 250 or 500 XP respectively. Levels increase every 250 XP. No level restricts availability.

`nexusfactory.forge.v2` separates permanent IDs, validated hashes and awards from recent inputs. All saved creations and the latest 150 unsaved variations remain accessible. The exported recipe history retains up to 150 entries. Files stay with the user. Favorites and recent selections keep their original keys. The v1 importer preserves prior XP without retroactive bonuses. Storage is local to the browser and origin. Quota or private browsing restrictions can prevent persistence. Export important inputs and back up both keys before switching versions.

## Pass 8. Advanced tools

Open the selected factory's disclosure for its version, dependencies, technical review and limitations. Use the gear to select an exact trusted registry, inspect phases or return to the pinned release by reopening the base URL. Studio checks fingerprints and versions on restore. Use Factory Lab for full SDK envelopes that include extra operations or translations. Kestrel also accepts `?kits=4334d1f2e72a21c606773a9819ac9bf925545767` for the prior Pages renderer. The local sheet renderer retains its sibling checkout mode.

## Passes 9–10. Verify and release

Use the [agent workflow](https://github.com/LuminaryLabs-Dev/NexusFactory-Kits/blob/ba7aa0464b0ba16e7f4049b697b6cfd329ca72dd/docs/unified.md) before proposing a provider. To change the release pin, update the Kits dependency to a full codeload revision and commit the generated lockfile. Validate with a clean install. `FACTORY_SOURCE` can point at an explicit local candidate during integration. Omit it for release testing.

```sh
npm ci
npm run validate
npm run serve
```

With that server running, use another terminal with Python Playwright and its Chromium installed. Set `CHROMIUM` for a custom executable.

```sh
python3 tests/release-browser.py http://127.0.0.1:4173
npm run validate:live-registry -- --registry http://127.0.0.1:4173/library/registry.json
```

The release checks cover both the bundled and development-server paths. The first browser run exposed a missing Three.js utility and the wrong relative featured image. A local directory response then used a download MIME type. Both hosts now resolve the local library and send the environment page as HTML. The browser receipt comparison uses the exact example input, seed and host context from the Kits proof.

- 48 Studio tests passed. The storage test recorded 1,177 discoveries and one validated variation each, preserved a prior save, checked duplicate rewards and reloaded the ledger. The XR probes use the locked dependencies.
- 1,069 visual registrations imported and passed the module validator. All 107 browser workflow examples matched their Node receipts. The local Node-only producer passed its moved package test in Kits.
- Verified desktop and 390 px mobile layout, a GLB download, texture and effects PNG downloads, Kestrel GLB, component JSON, a two-candidate batch, saved variations, imports, favorites, XP, reload and settings. Browser probes exercise all eight specialist routes. These checks cover the screen-based XR lab. They do not certify physical headset tracking or rerender the ten Blender reference scenes.
- A local Chromium sample reached card availability in 1,098 ms. Twenty search updates measured 7.9 ms median and 26.9 ms maximum including synchronous layout. Chromium reported approximately 27.6 MB of JavaScript heap after the queries. These local measurements depend on the browser, hardware and load.

**Rollback rehearsal.** A saved dining chair, favorite and 25 XP round-tripped from Studio `83e16ab03690a81ad4dfe43b2d5e37df768454d1` and Kits `02beb811a9ddf1aa0534f771e5096c92379540b7` to 0.3.0 and back on one test origin. Restore those revisions together for a rollback, retaining both storage keys. The old client reads its original records. Only 0.3.0 understands the new recipe types and later awards.
