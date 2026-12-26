// One key per factory. Keep previous Studio progress and model saves completely separate.
export const prefix = "nexusfactory.remixes.v1.";
export const backupType = "nexusfactory.remix-library/1";
const clone = structuredClone;
export const fresh = (doc) => ({ doc, versions: [], updated: Date.now() });
export function workspace(initial, revise) {
  let current = clone(initial),
    undo = [],
    redo = [];
  const saved = () =>
    current.versions.some((v) => v.revision === current.doc.revision);
  const bump = () => {
    const latest = current.versions.at(-1);
    if (!latest) return current.doc.version;
    const [major, minor, patch] = latest.version.split(".").map(Number);
    return [major, minor, patch + 1].join(".");
  };
  function apply(doc) {
    if (doc.id !== current.doc.id) throw Error("Select another factory first");
    if (current.doc.revision === doc.revision) return;
    undo = [...undo.slice(-39), current.doc];
    redo = [];
    current.doc = revise(doc, { version: bump() });
  }
  return {
    get value() {
      return current;
    },
    get saved() {
      return saved();
    },
    get canUndo() {
      return undo.length > 0;
    },
    get canRedo() {
      return redo.length > 0;
    },
    apply,
    undo() {
      if (!undo.length) return;
      redo.push(current.doc);
      current.doc = undo.pop();
    },
    redo() {
      if (!redo.length) return;
      undo.push(current.doc);
      current.doc = redo.pop();
    },
    save() {
      if (saved()) return false;
      current.versions.push(clone(current.doc));
      undo = [];
      redo = [];
      return true;
    },
    restore(index) {
      const version = current.versions[index];
      if (!version) throw Error("Missing revision");
      apply(version);
    },
  };
}
export function createVault(storage, warn) {
  const memory = new Map();
  let broken = 0;
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith(prefix)) continue;
      try {
        const v = JSON.parse(storage.getItem(key));
        if (
          !v?.doc?.studio?.title ||
          !Array.isArray(v.versions) ||
          key !== prefix + v.doc.id
        )
          throw Error();
        memory.set(v.doc.id, v);
      } catch {
        broken++;
      }
    }
  } catch {
    warn("Storage is unavailable. Download a backup before leaving.");
  }
  if (broken)
    warn(
      "Some local factory records could not be loaded. Original data retained.",
    );
  const get = (id) => clone(memory.get(id));
  function put(row) {
    const id = row.doc.id,
      previous = memory.get(id);
    const next = clone({ ...row, updated: Date.now() });
    memory.set(id, next);
    try {
      if (!storage) throw Error();
      const key = prefix + id,
        existing = storage.getItem(key);
      if (existing && JSON.parse(existing).updated !== previous?.updated) {
        warn(
          "Another tab changed this copy. Download your version to avoid overwriting it.",
        );
        return false;
      }
      storage.setItem(key, JSON.stringify(next));
      return true;
    } catch {
      warn("Storage unavailable or full. Download a backup before leaving.");
      return false;
    }
  }
  const list = () =>
    Array.from(memory.values(), (v) => clone(v)).sort(
      (a, b) => b.updated - a.updated,
    );
  function restore(input, sdk) {
    const records =
      input.schema === backupType ? input.factories : [fresh(input)];
    if (!Array.isArray(records) || !records.length)
      throw Error("No factories in this backup");
    const planned = records.map((row) => {
      const doc = sdk.verify(row.doc),
        versions = row.versions.map(sdk.verify);
      if (
        versions.some(
          (d, i) =>
            d.id !== doc.id ||
            d.studio.origin.digest !== doc.studio.origin.digest ||
            versions.slice(0, i).some((v) => v.version === d.version),
        )
      )
        throw Error("Invalid version history");
      return { doc, versions };
    });
    for (const row of planned) {
      const prior = get(row.doc.id);
      if (prior) {
        if (
          prior.doc.revision === row.doc.revision &&
          row.versions.every((v) =>
            prior.versions.some((p) => p.revision === v.revision),
          )
        )
          continue;
        // Keep both histories. Branch every imported version under a fresh ID.
        const branch = sdk.duplicate(row.doc, { title: row.doc.studio.title });
        const copy = (d) =>
          sdk.edit(branch, {
            title: d.studio.title,
            ...d.studio.defaults,
            version: d.version,
            ...(d.design
              ? { forms: d.design.forms, privateParts: d.studio.privateParts }
              : {}),
          });
        row.versions = row.versions.map(copy);
        row.doc = copy(row.doc);
      }
      put(row);
    }
    return planned[0].doc.id;
  }
  return {
    get,
    list,
    put,
    restore,
    backup: () => ({ schema: backupType, factories: list() }),
  };
}
