import { test } from "node:test";
import assert from "node:assert/strict";
import { posix } from "node:path";
import { createFactoryService } from "nexusengine/domains/factory";
import { studioAssets } from "../scripts/bundle-studio.mjs";
import { ENGINE_REVISION } from "../src/nexus-host.js";

const importBytes = (bytes) =>
  import(
    "data:text/javascript;base64," + Buffer.from(bytes).toString("base64")
  );

test("Creator Hub and Factory Lab use the locked Engine locally and reproduce Node receipts", async () => {
  const assets = await studioAssets();
  const key = `https://cdn.jsdelivr.net/gh/LuminaryLabs-Dev/NexusEngine@${ENGINE_REVISION}/src/core-domains/factory/services.js`;
  const service = `vendor/nexusengine/${ENGINE_REVISION}/factory.js`;
  for (const name of ["index.html", "src/workspace.html"]) {
    const { imports } = JSON.parse(
      assets
        .get(name)
        .match(/<script type="importmap">([\s\S]*?)<\/script>/)[1],
    );
    const local = (ref) => posix.join(posix.dirname(name), ref);
    assert.equal(local(imports[key]), service);
    assert.ok(assets.has(local(imports.three)));
    assert.ok(imports.nexusengine.includes(ENGINE_REVISION));
  }
  const factory = await importBytes(assets.get(service));
  const { createNexusHost, ENGINE_REVISION: revision } = await importBytes(
    assets.get("src/nexus-host.js"),
  );
  assert.equal(revision, ENGINE_REVISION);
  const ports = { inputs: { state: "object" }, outputs: { state: "object" } };
  const op = {
    id: "increment",
    version: "1.0.0",
    fingerprint: "increment-1",
    ...ports,
    execute: ({ state }) => ({ state: { n: state.n + 1 } }),
  };
  const doc = {
    kind: "producer",
    id: "probe",
    version: "1.0.0",
    ...ports,
    steps: [
      {
        id: "step",
        use: op.id,
        version: op.version,
        bind: { state: "input.state" },
      },
    ],
    publish: { state: "step.state" },
  };
  const run = (create) =>
    create((id) => (id === op.id ? op : null))
      .openDocument(JSON.stringify(doc))
      .produce({ state: { n: 1 } });
  const browser = await run(factory.createFactoryService);
  assert.equal(browser.outputs.state.n, 2);
  assert.deepEqual(browser.receipt, (await run(createFactoryService)).receipt);

  const host = createNexusHost();
  try {
    const artifact = {
      kitId: "probe",
      deterministicHash: "sha256:" + "7".repeat(64),
      seed: "1",
      params: { n: 2 },
      bounds: { min: [0, 0, 0], max: [1, 2, 3] },
    };
    const active = await host.present(
      { id: "probe", version: "1.0.0" },
      artifact,
      "mesh-3d",
      (v) => assert.equal(v, artifact),
    );
    assert.equal(active.engineRevision, ENGINE_REVISION);
    assert.equal(host.recipe.content.artifactHash, artifact.deterministicHash);
    await host.clear();
    assert.equal(host.active, null);
  } finally {
    host.dispose();
  }
});
