# NexusFactory-Studio

A thin, registry-driven visual host for `NexusFactory-Kits`.

## Portable producers in 0.2.0

Creator Hub lists portable and existing JavaScript generators in the same registry. The **Maturity** selector can show all records, a single stage or the production selection. Legacy generators retain their previous behavior and are labelled separately. Select **curated** to restrict the list to reviewed releases.

Open a producer's disclosure above Parameters for the exact version, dependencies, review result, digest and limits. Use **Download .nexus** for the declarative document. Obtain its locked child documents with `npm run portable -- pack ID DIRECTORY` from the matching Kits checkout. GLB export is separate. A downloaded preview carries no production approval.

Scaffolded and archived records allow inspection only. Other candidates support isolated previews. Batch Forge and gallery production accept Curated and existing legacy generators. The gallery operates on the visible selection. The host checks identity, version, implementation fingerprint and stage at import. Reviewing a release leaves the implementation fingerprint unchanged.

In **Developer → Kits revision**, enter a full Kits Git commit and choose **Load version** before opening a saved recipe. Use `main` to return. Keep the original commit with a saved recipe. The existing registry URL override remains available for testing a trusted local checkout. Use a clean reload when changing mutable registry sources.

Creator Hub and Factory Lab bundle the same Engine revision as portable execution in Kits, `e092cc47bbd3c4856f3dbf2e020685f5f8dc4de1`. The local server and Pages build use `scripts/bundle-studio.mjs` to serve preview, factory and Three.js modules from the same site. Only the matching factory URL is remapped. Other Engine pins keep their original resolution. The catalog and implementations still load from the selected Kits registry. Run `npm ci --ignore-scripts`, `npm run validate` and `npm run validate:live-registry -- --registry URL`. The latter fetches and verifies the shared entry graph once and exercises each registered generator in order. Only use a trusted registry because modules execute locally.

## Boundary

Studio owns **loading, inspection, viewing, snapshots, and download UX** — not factory-generation semantics. It loads the registry, derives editor surfaces from manifests, invokes generic Kit services, selects generic viewers, inspects declared phases, and downloads Kit-provided exports.

Generation math, parameter/randomization policy, seed behavior, generation phases, geometry/raster construction, validation, artifact contracts, and export encoding remain inside `NexusFactory-Kits`.

No Studio code knows what a tree, ballista, coral, fish, reef, aquarium, or other generator subject is.

## Generic runtime

Studio can invoke `describe`, phased generation services, `generate`, `randomize`, `reroll`, `validate`, and `export`. Controls, sections, debounce policy, randomization groups, preview selection, and export formats come from each Kit manifest.

## Artifact previews

Current generic preview types:

- `mesh-3d` — Three.js viewer for mesh and textured-mesh artifacts
- `image-2d` — canvas viewer for RGBA image artifacts
- `sprite-2d` — generic animated RGBA atlas viewer with play, pause, stepping, one-shot completion and loop support

The 3D viewer supports positions, normals, indices, UVs, tangents, vertex colors, artifact textures, standard PBR maps, alpha modes, clearcoat, iridescence, transmission, render hints, ACES tone mapping, and artifact-owned sidedness. Snapshot and export remain separate: Studio owns viewport snapshots; Kits own artifact export encoding.

## Live registry

`main` is the live channel. Studio loads the current NexusFactory-Kits registry by default:

```text
https://cdn.jsdelivr.net/gh/LuminaryLabs-Dev/NexusFactory-Kits@main/registry.json
```

Registry fetches and dynamic module imports are cache-busted. Developer mode can load another compatible registry URL explicitly.

## Run

```bash
npm ci
npm run validate
npm run serve
```

Open `http://localhost:4173`.

The 3D preview uses Three.js `0.180.0`. The image preview preserves nearest-neighbor rendering for pixel-art artifacts.

## Validate the live Kit channel

The networked validator downloads each live Kit module and every relative dependency into a separate temporary ESM tree. It imports and exercises one Kit at a time, including deterministic generation, randomization, reroll, validation, declared phases, and export.

```bash
npm run validate:live-registry
npm run validate:live-registry -- --report validation/live-registry/module-report.json
```

The command does not use the local `NexusFactory-Kits` checkout. It requires network access to the configured registry and source-module host. The current module report, browser report, and exactly ten browser renders are documented in [`validation/live-registry/README.md`](validation/live-registry/README.md).

## Animated sprite previews

The [generic sprite viewer](docs/animated-sprite-viewer.md) reads animation metadata from any compatible Kit artifact. Generation logic remains in NexusFactory-Kits.

## Factory Lab

Open **Factory Lab** from Creator Hub. Start with the 100-year harbor, select Improve, raise one roof, repair and validate. Save a version to the local Library or download JSON and GLB. Inspect can isolate named meshes. The timeline slider reads annual simulation data while the preview displays the final assembly. Compose links two calculations. Create accepts the full recipe JSON for larger graphs.

Explore distinguishes available operators and generators from planned and experimental work. Missing goal requests generate task descriptions for review. No submitted code is executed. Existing generator parameters and mesh boundaries determine how finely an asset can be edited.

The deployed workspace imports the Kits API from its main channel. For local integration serve a common parent containing both checkouts and open /NexusFactory-Studio/src/workspace.html?kits=http://127.0.0.1:8080/NexusFactory-Kits/ from the same origin on port 8080. The engine and Three.js use the Creator Hub import map. See [agent interface documentation](https://github.com/LuminaryLabs-Dev/NexusFactory-Kits/blob/main/docs/universal.md).

## Environment gallery

Open [Environments](./environments/) from Creator Hub or Factory Lab. The ten reference renders are fixed. Change the seed, point spread and field relief, then choose Generate layout. Inspect the new height map and spanning tree or download the recipe, numerical layout and schematic GLB. Reference downloads always give the original image.

Static hosting uses Kits from the main channel. Local rendering requires Blender 4.3 on PATH and a trusted sibling checkout of NexusFactory-Kits. From the Studio root run the following in Bash.

```sh
KITS=../NexusFactory-Kits npm run serve
```

Visit http://127.0.0.1:4173/environments/ for Preview, Render PNG and Blender file. This opt-in server binds to loopback and runs one Blender job at a time. The preview uses four samples at 640 × 360. Final PNGs use twelve at 1600 × 900. The original references also received a separate denoising pass. Static hosting does not run Blender.

To exercise the sibling registry while this server runs, use `npm run validate:live-registry -- --registry http://127.0.0.1:4173/kits/registry.json`.

## Kestrel contact sheets

Follow **Kestrel** in Creator Hub. Choose a kit and its inputs, then set **First seed** and choose **Generate 100**. The ten rows run left to right in ascending order. Select a tile to reconstruct its model and compare its full SHA-256 with the saved record. Save both the 5120 × 5120 PNG and the seed JSON. Select both together in **Open manifest + optional PNG** to verify the image hash and recover the clickable sheet. The JSON alone opens a numbered seed list. Reopen against the same generator revision. A mismatch means the recorded model did not replay exactly.

**Pin for comparison** holds a reference while you change seed, actuation, wear, environment or detail. Drag to rotate, Shift drag to pan and scroll to zoom. Bounds are world-axis-aligned mesh extents. First person uses the seated pilot origin in the cockpit and interior. These previews inspect geometry and input response. They do not simulate collision or prove physical fit.

The Studio page uses the Kits model builder and Three.js 0.180.0. For local integration, serve the sibling checkouts on loopback at `/NexusFactory-Studio/`, `/NexusFactory-Kits/` and `/A-Ghost-Above/` with the game's Three.js dependency installed. The Pages build stages the required Kits files and the two Three.js modules with their licenses on the Studio origin. It verifies the Kits commit and the npm archive’s SHA-512 before publishing. Use the sibling layout for a local source checkout or serve the staged site at the loopback root. WebGL 2 and a secure context (HTTPS or loopback) are required.

For headless rendering install Python Playwright and Chromium. Set `BROWSER_PATH` to the executable if needed. Run from Studio with the same sibling checkouts. The script serves the required modules locally and uses the same sheet renderer as the browser.

```sh
python scripts/kestrel-sheets.py --out ../evidence --pass-name Pass-01 --start 1 --workers 2
python scripts/kestrel-sheets.py --out ../evidence --pass-name Pass-02 --start 1 --workers 2
python scripts/kestrel-sheets.py --out ../evidence --pass-name Independent-Seeds --start 101 --workers 2
python -B tests/kestrel-review.py ../evidence/gauge/Evidence/Pass-02/Seed-Manifest.json --out ../review/studio/ui
```

Use `--kits seat,gauge` to limit the run. Use `--smoke 3` for short tests. Compare the first two passes at the same seeds after changing the generator. Keep their source revisions with the output, especially for local sibling runs. A sheet manifest records the rendered seed inputs and artifact digests. It is independent of Factory Lab recipe files.

## XR Interaction Lab

Open **XR Lab** in the hub to try 15 Kestrel fixtures. Drag an object or press F to operate it, drag the background to orbit and scroll to zoom. Gamepad A operates the selected fixture. **Room** places the fixtures around a shared floor with WASD movement and drag-to-look. Choose a fixture in the library to reset and face its station. On narrow screens, open **Inspect** for tools.

- Try the lever with both anchor points and collider overlays. The bench inspects the manufacturing envelope and initial anchors at rest. Fixture controls and room geometry use the same generated models.
- Switch to zero gravity, select the orange and change gravity to 1 g. The loose object should settle on its support. The 120 Hz contact probe uses the Engine coupled solver for a single movable mass and level support. Other movements use generated stops and bounded displacement. The room is an interaction demonstrator, with no general environment collision simulation.
- Enable **Rig mirror** for a front projection of the head and hands. Drop tracking to cancel manipulation. Change eye height for seated and standing previews. **Replay** scrubs the recent fixture motion, and **Export report** saves the rig snapshot, interaction events, recorded poses and probe results locally.
- **Test 100** compares repeated generations and runs simulated hand and floor-contact probes over 100 consecutive seeds. This measures interaction logic independently of visual and headset acceptance.
- On supported HTTPS or localhost browsers, click **Enter VR**. The session needs local-floor and accepts optional hand tracking. Use a tracked ray or fingertip proximity to target a fixture and pinch or press a trigger to operate it. Exit through the headset session menu.

Build locally with sibling checkouts of NexusEngine and NexusFactory-Kits at the workflow revisions. Run `npm ci`, `XR_STRESS=1 npm run validate`, then `node scripts/bundle-xr.mjs`. Serve the generated dist directory over localhost and open /src/xr/lab.html. Pages stages the complete hub before running this bundler. No headset or network API is required to inspect or operate the flat lab after loading.
