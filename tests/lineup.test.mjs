import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { indexLibrary } from "../node_modules/@luminarylabs/nexusfactory-kits/remix/discovery.js";
import {
  familyIndex,
  partsFor,
  recipeChoices,
  subjectChoices,
  stepName,
} from "../src/lineup.js";

const url = new URL(
  "../node_modules/@luminarylabs/nexusfactory-kits/registry.json",
  import.meta.url,
);
const registry = JSON.parse(readFileSync(url, "utf8"));
const all = [...registry.kits, ...registry.recipes];
const { entries } = indexLibrary(all);
const kit = (id) => all.find((m) => m.id === id);

test("the pinned library lists all 1,177 factories once under 39 families", () => {
  const { families, groups } = familyIndex(all);
  assert.equal(families.size, 39);
  assert.equal(families.get("Furniture").length, 65);
  assert.equal(families.get("Components").length, 15);
  const flat = groups.flatMap((g) =>
    g.names.flatMap((n) => families.get(n).map((m) => m.id)),
  );
  assert.equal(flat.length, 1177);
  assert.deepEqual(new Set(flat), new Set(entries.keys()));
  assert.equal(
    familyIndex([
      { id: "new", displayName: "Example", family: "Example family" },
    ]).groups[0].names[0],
    "Example family",
  );
});

test("the full lineup exposes every real dependency, and every local build step", () => {
  for (const [id, p] of entries) {
    const rows = partsFor(id, entries);
    assert.ok(!rows.some((x) => x.kind === "missing"), id);
    for (const dep of p.dependencies)
      assert.ok(
        rows.some((r) => r.key === dep),
        id + " -> " + dep,
      );
    if (p.forms.length) assert.equal(rows.length, p.forms.length, id);
  }
  const prefix = "factory-object-vehicle-kestrel-";
  const cockpit = partsFor(prefix + "cockpit", entries);
  assert.equal(cockpit.length, 17);
  assert.equal(new Set(cockpit.map((x) => x.key)).size, 17);
  assert.ok(
    cockpit.some(
      (x) => x.key === prefix + "switch" && x.via === prefix + "panel",
    ),
  );
  assert.equal(partsFor("environment-layout", entries).length, 10);
  assert.deepEqual(
    partsFor("everyday-dining-chair", entries).map((x) => stepName(x.form)),
    ["Seat with legs", "Slatted back × 4"],
  );
});

test("local edits follow the edited order, including private and repeated parts", () => {
  const doc = {
    design: { forms: ["panel", "legs", "legs"] },
    studio: { privateParts: { panel: { id: "local" } } },
    steps: [{ use: "local" }, { use: "part-leg-set" }, { use: "part-leg-set" }],
  };
  const parts = partsFor("everyday-armoire", entries, doc);
  assert.deepEqual(
    parts.map((p) => p.key ?? p.kind),
    ["private", "part-leg-set", "part-leg-set"],
  );
  assert.equal(parts[0].step, 0);
  const cycle = new Map([
    ["a", { dependencies: ["b", "x"], forms: [] }],
    ["b", { dependencies: ["a"], forms: [] }],
  ]);
  assert.deepEqual(
    partsFor("a", cycle).map((p) => p.kind),
    ["factory", "missing"],
  );
});

test("subject choices use Kits metadata and preserve typed IDs", async () => {
  const coral = subjectChoices(kit("factory-texture-coral"));
  assert.equal(coral.field, "species");
  assert.equal(coral.items.length, 7);
  assert.equal(subjectChoices(kit("everyday-armoire")), undefined);
  const fixtures = await recipeChoices(kit("xr-fixture"), url);
  assert.equal(fixtures.items.length, 27);
  assert.ok(fixtures.items.find((x) => x.value === "lever"));
  const designs = await recipeChoices(kit("atlas-design"), url);
  assert.equal(designs.items.length, 512);
  assert.deepEqual(designs.items.at(-1), { label: "Solar Hive", value: 511 });
});
