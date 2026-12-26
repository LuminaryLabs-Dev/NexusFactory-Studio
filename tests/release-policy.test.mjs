import { test } from "node:test";
import { strict as assert } from "node:assert";
import { RegistryHost } from "../src/registry-host.js";
import { RuntimeHost } from "../src/runtime-host.js";
import {
  stages,
  selectStage,
  preview,
  production,
  pinnedRegistry,
} from "../src/release-policy.js";
const list = stages.map((stage) => ({
  id: stage,
  domainPath: "d",
  version: "1.0.0",
  contentFingerprint: "fingerprint",
  lifecycle: { stage },
  source: { module: "./producers.js" },
}));
test("All stages are inspectable, production keeps approved versions and legacy", () => {
  assert.equal(selectStage(list, "all").length, 9);
  assert.deepEqual(
    selectStage([...list, { id: "old" }], "production").map((m) => m.id),
    ["curated", "old"],
  );
  assert.equal(list.filter(preview).length, 7);
  assert.equal(list.filter(production).length, 1);
  assert.equal(preview({ lifecycle: { stage: "unknown" } }), false);
  assert.throws(() => pinnedRegistry("other/repo"));
  assert.match(pinnedRegistry("a".repeat(40)), /a{40}\/registry.json/);
});
test("Refuse stale module revisions and prevent scaffold generation", async () => {
  let called = false;
  const snapshot = {
    schemaVersion: "nexusfactory.registry/1",
    domains: [{ domainPath: "d" }],
    kits: list,
    capabilityGraph: { valid: true },
  };
  const host = new RegistryHost({
    importer: async () => ({
      kit: {
        manifest: list[0],
        services: {
          generate() {
            called = true;
          },
        },
      },
    }),
  });
  host.loadSnapshot(snapshot);
  await assert.rejects(
    new RuntimeHost(host).generate("scaffolded"),
    /Inspect only/,
  );
  assert.equal(called, false);
  const m = structuredClone(list[0]);
  m.version = "2.0.0";
  host.loadSnapshot({ ...snapshot, kits: [m] });
  await assert.rejects(host.loadKit("scaffolded"), /disagree/);
});
