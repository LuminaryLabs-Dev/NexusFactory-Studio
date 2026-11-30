# Creator Hub / Forge — R03 candidate

Studio remains a generic registry-driven consumer. Forge presents actual artifact statistics, local variant history, saved recipes, missions and discovery progress. No Kit is gated by XP. A validated artifact hash earns XP once; technical validation is not visual acceptance or rarity. No external account, currency, purchase or telemetry.

Batch Forge consumes the registry's production module, generates up to 100 candidates in-browser, stores bounded thumbnails and recipes/receipts, supports cooperative cancellation and replays the recorded request for individual exports. It rejects a replay with a different deterministic artifact hash. The CLI in Kits supports up to 1,000 candidates. Generate Gallery requests real artifacts and thumbnails from the registered Kits; unavailable previews are reported rather than invented.

The existing Three.js provider is retained; the enhanced display stage and lighting are presentation-only. No stage objects enter exported artifacts. 2D and sprite contracts are preserved. NexusEngine migration remains separate. Local recipes require matching manifest version and fingerprint; they are not immutable source-commit guarantees.

Validation: 35 focused offline browser checks (18 R02 regression, 17 R03) with real 2D generator output and test-only local transport/storage plus 3D/sprite stubs. Run the full npm validation suites, live registry validation, gallery checks for all 13 generators, actual WebGL stage/frame/pan/grid/wire/light and disposal checks, and the existing Pages deployment verification before promotion. No workflow changes are required. The test fixture registry is not the production registry.
