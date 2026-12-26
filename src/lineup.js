import { familyOf, collectionOf } from "./forge-state.js";
import { choiceOptions } from "./control-value.js";

// Only the headings are editorial. Membership always comes from the loaded registry.
const shelves = [
  ["Home and interiors", "collection"],
  ["Kitchen and dining", "create"],
  ["Outdoors and leisure", "nature"],
  ["Personal and travel", "heart"],
  ["Work and maintenance", "tools"],
  ["Specialist kits", "worlds"],
  ["Building blocks", "sliders"],
];
const blocks = new Set([
  "Shared",
  "Components",
  "Operators",
  "Production",
  "Foundations",
]);

export function familyIndex(catalog) {
  const families = new Map();
  for (const kit of catalog) {
    const name = familyOf(kit);
    if (!families.has(name)) families.set(name, []);
    families.get(name).push(kit);
  }
  const groups = new Map(
    shelves.map(([title, symbol]) => [title, { title, symbol, names: [] }]),
  );
  for (const [name, items] of families) {
    items.sort((a, b) =>
      a.displayName.localeCompare(b.displayName, "en", { numeric: true }),
    );
    const heading = blocks.has(name)
      ? "Building blocks"
      : collectionOf(items[0]);
    (groups.get(heading) ?? groups.get("Specialist kits")).names.push(name);
  }
  for (const g of groups.values()) g.names.sort();
  return {
    families,
    groups: [...groups.values()].filter((g) => g.names.length),
  };
}

const labels = {
  seat: "Seat with legs",
  slatted: "Slatted back",
  back: "Backrest",
  arms: "Armrests",
  ringfoot: "Ring foot",
  sidehandles: "Side handles",
};
const pretty = (s) =>
  s
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_]/g, " ")
    .replace(/^./, (c) => c.toUpperCase());

export function stepName(form) {
  const [shape, count] = form.split("@")[0].split(":");
  return (
    (Object.hasOwn(labels, shape) ? labels[shape] : pretty(shape)) +
    (count ? " × " + count : "")
  );
}

// Preserve each fitted step, including repeats. Only follow real factory edges.
// A local component replaces its shared origin and must never link to the original.
export function partsFor(id, entries, doc) {
  const p = entries.get(id);
  if (!p) return [];
  const edited = doc?.design?.forms;
  const roots = edited ? [] : p.dependencies;
  const shown = new Set([id]);
  const rows = [];
  function visit(key, depth, via) {
    if (shown.has(key)) return;
    shown.add(key);
    const item = entries.get(key);
    rows.push({ key, depth, via, kind: item ? "factory" : "missing" });
    for (const child of item?.dependencies ?? [])
      if (!roots.includes(child)) visit(child, depth + 1, key);
  }
  for (const [step, form] of (edited ?? p.forms).entries()) {
    const local = doc?.studio?.privateParts?.[form];
    const key = edited
      ? doc.steps[step]?.use
      : roots.find((k) => entries.get(k)?.forms[0] === form);
    if (!local && key && entries.has(key) && key !== id) {
      if (shown.has(key)) rows.push({ key, depth: 0, kind: "factory", step });
      else visit(key, 0);
    } else
      rows.push({ kind: local ? "private" : "step", form, step, depth: 0 });
  }
  for (const key of roots) visit(key, 0);
  return rows;
}

// Use the named subject selector. Colors, resolution and other modifiers stay in Customize.
const subjects = new Set([
  "speciesFamily",
  "archetype",
  "species",
  "environment",
  "style",
  "bodyShape",
  "element",
  "mask",
]);
export function subjectChoices(m) {
  const field = m.parameterSchema?.find(
    (p) => subjects.has(p.id) && p.options?.length,
  );
  if (!field) return;
  const items = choiceOptions(field).map((o) => ({
    value: o.value,
    label: pretty(o.label),
  }));
  return { title: field.label ?? pretty(field.id), field: field.id, items };
}
export async function recipeChoices(m, registryUrl) {
  if (m.id === "xr-fixture" && m.provider === "fixture") {
    const { fixtureIds } = await import(
      new URL("src/kestrel/fixtures.js", registryUrl).href
    );
    return {
      title: "Fixtures",
      field: "id",
      items: fixtureIds.map((id) => ({ value: id, label: pretty(id) })),
    };
  }
  if (m.id === "atlas-design" && m.provider === "form") {
    const { designs } = await import(new URL("src/atlas.js", registryUrl).href);
    return {
      title: "Atlas designs",
      field: "design",
      items: designs.map((d) => ({ value: d.id, label: d.name })),
    };
  }
}
