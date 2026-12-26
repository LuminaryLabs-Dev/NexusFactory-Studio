import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createVault, workspace, fresh, prefix } from "../src/remix-vault.js";
import {
  awardRemix,
  readProgress,
  emptyProgress,
  persistProgress,
  summarizeProgress,
} from "../src/forge-state.js";
const path = resolve(
  process.env.FACTORY_SOURCE ?? "node_modules/@luminarylabs/nexusfactory-kits",
);
const sdk = await import(pathToFileURL(path + "/remix/index.js").href);
const registry = JSON.parse(await readFile(path + "/registry.json"));
const chair = () => sdk.duplicate("everyday-dining-chair");
function store() {
  const data = new Map();
  return {
    get length() {
      return data.size;
    },
    key: (i) => [...data.keys()][i],
    getItem: (k) => data.get(k),
    setItem: (k, v) => data.set(k, v),
  };
}
test("every visual factory has a real thumbnail or an environment reference", async () => {
  const thumbs = JSON.parse(await readFile("src/thumbs/index.json"));
  const native = JSON.parse(await readFile("src/thumbs/native.json"));
  assert.equal(
    (await readFile("src/thumbs/native.webp")).toString("ascii", 8, 12),
    "WEBP",
  );
  assert.equal(new Set(Object.values(native)).size, 39);
  for (const m of registry.kits) {
    if (m.id.startsWith("factory-environment-"))
      assert.ok(
        (await readFile("environments/images/" + m.id.slice(20) + ".webp"))
          .length,
      );
    else assert.ok(Number.isInteger(thumbs[m.id] ?? native[m.id]), m.id);
  }
});
test("working edits are reversible and snapshots survive restoration as a new version", () => {
  const d = chair(),
    w = workspace(fresh(d), sdk.edit);
  assert.ok(w.save());
  assert.equal(w.save(), false);
  w.apply(sdk.seatSupport(d, "Pedestal"));
  assert.equal(w.value.doc.version, "0.1.1");
  const next = w.value.doc;
  w.undo();
  assert.deepEqual(w.value.doc, d);
  w.redo();
  assert.deepEqual(w.value.doc, next);
  w.save();
  w.restore(0);
  assert.equal(w.value.doc.version, "0.1.2");
  assert.deepEqual(w.value.doc.design.forms, d.design.forms);
  assert.deepEqual(w.value.versions, [d, next]);
});
test("backup, reload, same-copy import, independent collision and malformed import", () => {
  const s = store(),
    vault = createVault(s, assert.fail),
    d = chair();
  const w = workspace(fresh(d), sdk.edit);
  w.save();
  w.apply(sdk.seatSupport(d, "Sled"));
  vault.put(w.value);
  const reloaded = createVault(s, assert.fail);
  assert.deepEqual(reloaded.get(d.id).doc, w.value.doc);
  const other = createVault(store(), assert.fail);
  other.restore(JSON.parse(JSON.stringify(vault.backup())), sdk);
  other.restore(w.value.doc, sdk);
  assert.equal(other.list().length, 1);
  const branch = other.restore(d, sdk);
  assert.notEqual(branch, d.id);
  assert.equal(other.get(branch).doc.studio.parent.id, d.id);
  const bad = other.backup();
  bad.factories.at(-1).doc.lock.engine = "wrong";
  const before = other.backup();
  assert.throws(() => other.restore(bad, sdk));
  assert.deepEqual(other.backup(), before);
});
test("storage failures retain session drafts without overwriting prior saves", () => {
  const s = store(),
    errors = [],
    vault = createVault(s, (x) => errors.push(x)),
    d = chair();
  vault.put(fresh(d));
  const old = s.getItem(prefix + d.id);
  s.setItem = () => {
    throw Error("quota");
  };
  const edited = sdk.seatSupport(d, "Trestle");
  assert.equal(vault.put(fresh(edited)), false);
  assert.deepEqual(vault.get(d.id).doc, edited);
  assert.equal(s.getItem(prefix + d.id), old);
  assert.equal(errors.length, 1);
});
test("awards survive reload and ignore repeated validation, renamed copies and version changes", () => {
  const s = store(),
    d = sdk.seatSupport(chair(), "Pedestal");
  const award = { fingerprint: sdk.contentKey(d) };
  const p = awardRemix(emptyProgress(), award);
  assert.equal(summarizeProgress(p).xp, 200);
  persistProgress(s, p);
  const legacy = JSON.parse(s.getItem("nexusfactory.forge.v2"));
  legacy.awards = [];
  s.setItem("nexusfactory.forge.v2", JSON.stringify(legacy));
  assert.deepEqual(readProgress(s), p);
  const fork = sdk.duplicate(d);
  let next = awardRemix(readProgress(s), { fingerprint: sdk.contentKey(fork) });
  assert.deepEqual(next, p);
  next = awardRemix(next, { publication: "chair@1.0.1" });
  next = awardRemix(next, { publication: "chair@1.0.1" });
  assert.equal(summarizeProgress(next).xp, 700);
  assert.equal(
    sdk.publication({ ...d, stage: "curated" }, registry.kits),
    null,
  );
});
