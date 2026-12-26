import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { studioAssets } from "../scripts/bundle-studio.mjs";
import { RegistryHost } from "../src/registry-host.js";
import { stageOf, production } from "../src/release-policy.js";
import {
  executeDocument,
  getDocument,
} from "@luminarylabs/nexusfactory-kits/unified";
const assets = await studioAssets(),
  registry = JSON.parse(assets.get("library/registry.json"));
test("Studio ships every provider, deep link and thumbnail in the pinned catalog", async () => {
  const index = assets.get("index.html");
  assert.match(
    assets.get("src/kestrel.html"),
    /name="kits-revision" content="(?:[0-9a-f]{40}|local)"/,
  );
  assert.equal(Object.keys(registry.experiences).length, 8);
  assert.equal(
    (index.match(/data-page="(discover|create|collection|progress)"/g) || [])
      .length >= 4,
    true,
  );
  for (const route of Object.values(registry.experiences))
    assert.ok(index.includes('href="./' + route.path + '"'), route.path);
  for (const name of [
    "src/atlas.html",
    "src/production.html",
    "src/solar.html",
    "src/sequence.html",
    "environments/index.html",
  ]) {
    const html = assets.get(name);
    assert.ok(html.includes("../library/src/"), name);
    assert.ok(html.includes("factory.js"), name);
  }
  const thumbs = JSON.parse(await readFile("src/thumbs/index.json", "utf8"));
  const props = registry.kits.filter(
    (m) => m.lifecycle && m.metadata.collection !== "Extensions",
  );
  assert.deepEqual(
    new Set(props.map((m) => m.id)),
    new Set(Object.keys(thumbs)),
  );
  assert.equal(new Set(Object.values(thumbs)).size, 1020);
  for (const n of new Set(Object.values(thumbs).map((n) => Math.floor(n / 64))))
    assert.equal(
      (await readFile("src/thumbs/" + n + ".webp")).toString("ascii", 8, 12),
      "WEBP",
    );
  assert.equal(registry.kits.length + registry.recipes.length, 1177);
  assert.ok(assets.has("library/src/unified/bridge.js"));
  assert.equal(registry.recipes.filter((r) => r.runtime === "node").length, 1);
});
test("same provider identity, execution and replay from the Studio host", async () => {
  const host = new RegistryHost(),
    url = new URL(
      "../node_modules/@luminarylabs/nexusfactory-kits/registry.json",
      import.meta.url,
    );
  host.loadSnapshot(registry, url.href);
  const id = "factory-environment-shrine",
    k = await host.loadKit(id);
  assert.equal(stageOf(k.manifest), "curated");
  assert.equal(k.services.document().fingerprint, getDocument(id).fingerprint);
  const request = { seed: "42", params: {} };
  assert.equal(
    (await k.services.generate(request)).deterministicHash,
    (await executeDocument(getDocument(id), request)).artifact
      .deterministicHash,
  );
  const invalid = structuredClone(registry);
  invalid.kits.find((m) => m.id === id).producer.lifecycle.stage = "scaffolded";
  host.loadSnapshot(invalid, url.href);
  assert.equal(production(host.getKit(id)), false);
  await assert.rejects(host.loadKit(id), /drift/);
  invalid.recipes.push({ ...invalid.recipes[0] });
  assert.throws(() => host.loadSnapshot(invalid, url.href), /Duplicate/);
});
