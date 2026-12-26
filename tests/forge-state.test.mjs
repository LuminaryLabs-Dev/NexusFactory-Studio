import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyProgress,
  readProgress,
  persistProgress,
  recordValidated,
  toggleSaved,
  summarizeProgress,
  artifactMetrics,
  MAX_VARIANTS,
  STORAGE_KEY,
} from "../src/forge-state.js";
const manifest = { id: "test", version: "1", contentFingerprint: "fp" };
const report = { valid: true, checks: [{ pass: true }] };
const artifact = (n = 1, kitId = "test") => ({
  kitId,
  deterministicHash: "sha256:" + n.toString(16).padStart(64, "0"),
  seed: `seed-${n}`,
  params: { size: 2 },
  statistics: { triangleCount: 1024, meshCount: 1 },
});
const record = (p, n) =>
  recordValidated(p, manifest, artifact(n), report).progress;
test("a validated artifact earns XP once; exact repeats do not", () => {
  let p = record(emptyProgress(), 1);
  assert.equal(summarizeProgress(p, [manifest], "test").xp, 25);
  assert.equal(recordValidated(p, manifest, artifact(), report).added, false);
  assert.equal(p.variants.length, 1);
});
test("failed, missing, inconsistent and wrong-Kit validations cannot earn XP", () => {
  for (const [a, r] of [
    [artifact(), { valid: false, checks: [{ pass: false }] }],
    [artifact(), { valid: true, checks: [] }],
    [artifact(), { valid: true, checks: [{ pass: false }] }],
    [artifact(1, "wrong"), report],
    [{ ...artifact(), deterministicHash: "fake" }, report],
  ])
    assert.equal(recordValidated(emptyProgress(), manifest, a, r).added, false);
});
test("challenge, level, discovery use actual records", () => {
  let p = emptyProgress();
  for (let i = 1; i <= 10; i++) p = record(p, i);
  assert.deepEqual(summarizeProgress(p, [manifest, { id: "other" }], "test"), {
    xp: 250,
    level: 2,
    levelXp: 0,
    levelTarget: 250,
    discovered: 1,
    total: 2,
    unique: 10,
    saved: 0,
    current: 10,
    challenge: 5,
    challengeTarget: 5,
  });
});
test("saved loadout toggle and removal preserve XP", () => {
  const p = record(emptyProgress(), 1),
    next = toggleSaved(p, "test", artifact().deterministicHash);
  assert.equal(next.variants[0].saved, true);
  assert.equal(p.variants[0].saved, false);
  assert.equal(summarizeProgress(next, [manifest], "test").xp, 25);
  assert.equal(
    toggleSaved(next, "test", artifact().deterministicHash).variants[0].saved,
    false,
  );
});
test("storage round trip preserves seed, params, fingerprint and saved state", () => {
  let map = new Map();
  const store = {
    getItem: (k) => map.get(k),
    setItem: (k, v) => map.set(k, v),
  };
  let p = toggleSaved(
    record(emptyProgress(), 1),
    "test",
    artifact().deterministicHash,
  );
  assert.equal(persistProgress(store, p), true);
  assert.deepEqual(readProgress(store), p);
  assert.equal(readProgress(store).variants[0].fingerprint, "fp");
});
test("corrupt and unavailable storage recover safely", () => {
  assert.deepEqual(readProgress({ getItem: () => "{broken" }), emptyProgress());
  assert.equal(
    persistProgress(
      {
        setItem: () => {
          throw Error("quota");
        },
      },
      emptyProgress(),
    ),
    false,
  );
  assert.equal(persistProgress(undefined, emptyProgress()), false);
});
test("storage deduplicates and rejects malformed entries", () => {
  let p = record(emptyProgress(), 1);
  const data = {
    version: 1,
    variants: [...p.variants, ...p.variants, { ...p.variants[0], hash: "bad" }],
  };
  assert.equal(
    readProgress({ getItem: () => JSON.stringify(data) }).variants.length,
    1,
  );
});
import { advance } from "../src/forge-state.js";
test("migrate v1, keep saved entries and award 1,177 discoveries across a bounded history", () => {
  const store = new Map();
  const old = toggleSaved(
    record(emptyProgress(), 1),
    "test",
    artifact().deterministicHash,
  );
  store.set(
    "nexusfactory.forge.v1",
    JSON.stringify({ version: 1, variants: old.variants }),
  );
  const storage = {
    getItem: (k) => store.get(k),
    setItem: (k, v) => store.set(k, v),
  };
  let p = readProgress(storage);
  const all = Array.from({ length: 1177 }, (_, i) => ({
    id: "id-" + i,
    family: "Set",
  }));
  for (const m of all) {
    p = advance(p, all, m.id);
    p = recordValidated(p, m, artifact(1, m.id), report).progress;
  }
  assert.equal(p.variants.length, MAX_VARIANTS + 1);
  assert.equal(p.variants[0].saved, true);
  assert.equal(summarizeProgress(p, all).discovered, 1177);
  assert.equal(summarizeProgress(p, all).xp, 25 + 1177 * 35 + 250 + 500);
  assert.equal(
    recordValidated(p, all[0], artifact(1, all[0].id), report).added,
    false,
  );
  assert.deepEqual(advance(p, all, all[0].id), p);
  assert.ok(persistProgress(storage, p));
  assert.deepEqual(readProgress(storage), p);
  assert.ok(store.has("nexusfactory.forge.v1"));
});
test("a five-variation challenge pays once", () => {
  let p = emptyProgress();
  for (let i = 1; i <= 6; i++)
    p = advance(record(p, i), [manifest], manifest.id);
  assert.deepEqual(
    p.awards.filter((k) => k.startsWith("challenge:")),
    ["challenge:test"],
  );
});
test("metrics use artifact statistics, not fictional gameplay values", () => {
  const m = artifactMetrics(artifact(), report, 5);
  assert.deepEqual(m, [
    ["Meshes", "1"],
    ["Triangles", "1,024"],
    ["Generation", "5.0 ms"],
    ["Validation", "1/1"],
  ]);
});
