import {
  advance,
  awardRemix,
  readProgress,
  persistProgress,
  recordValidated,
  toggleSaved,
  summarizeProgress,
  artifactMetrics,
} from "./forge-state.js";
const $ = (id) => document.getElementById(id);
const node = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
};
const iconFor = {
  All: "▦",
  Recent: "◷",
  Favorites: "☆",
  Creatures: "◈",
  Materials: "▱",
  Nature: "♧",
  Scenes: "▧",
  Structures: "▥",
  Textures: "▩",
  VFX: "✧",
  Weapons: "⌁",
  Vehicles: "◫",
  Animation: "▷",
  Props: "◇",
};
export function decorateCard(item, category) {
  const art = node("span", "kit-emblem", iconFor[category] ?? "◇");
  art.setAttribute("aria-hidden", "true");
  item.prepend(art);
}
export function decorateCategory(item, category) {
  const art = node("span", "nav-emblem", iconFor[category] ?? "◇");
  art.setAttribute("aria-hidden", "true");
  item.prepend(art);
}
export function createForge({ catalog, restore, viewer }) {
  let storage;
  try {
    storage = globalThis.localStorage;
  } catch {}
  let progress = readProgress(storage),
    manifest = null,
    artifact = null,
    tab = "parameters";
  let status = "";
  const save = () => {
    if (!persistProgress(storage, progress))
      status = "Progress is session-only (storage unavailable).";
  };
  const activeCatalog = () => {
    try {
      return catalog();
    } catch {
      return [];
    }
  };
  function updateProgress() {
    const s = summarizeProgress(progress, activeCatalog(), manifest?.id);
    $("forge-level").textContent = `LV ${s.level}`;
    $("forge-xp").textContent = `${s.levelXp} / ${s.levelTarget} XP`;
    $("forge-xp-bar").value = s.levelXp;
    $("forge-discovery").textContent = `${s.discovered} / ${s.total}`;
    $("forge-discovery-bar").max = Math.max(1, s.total);
    $("forge-discovery-bar").value = s.discovered;
    $("forge-count").textContent = `${s.unique} validated · ${s.saved} saved`;
    $("forge-challenge-name").textContent = manifest
      ? `Create 5 unique ${manifest.displayName ?? manifest.id} variations`
      : "Select a generator to begin.";
    $("forge-challenge-bar").value = s.challenge;
    $("forge-challenge-count").textContent = `${s.challenge} / 5`;
    $("forge-challenge-status").textContent =
      status ||
      (s.challenge === 5
        ? "Challenge complete"
        : "+25 XP per unique validated variant");
    const entry =
      artifact &&
      manifest &&
      progress.variants.find(
        (r) => r.kitId === manifest.id && r.hash === artifact.deterministicHash,
      );
    $("forge-save-variant").disabled = !entry;
    $("forge-save-variant").textContent = entry?.saved ? "Saved ✓" : "Save";
    if (tab !== "parameters") renderList();
  }
  function selectTab(value) {
    tab = value;
    for (const b of document.querySelectorAll("[data-forge-tab]"))
      b.setAttribute("aria-pressed", String(b.dataset.forgeTab === value));
    $("forge-parameters").hidden = value !== "parameters";
    $("forge-list").hidden = value === "parameters";
    if (value !== "parameters") renderList();
  }
  function recipeRow(r) {
    const row = node("div", "variant-row");
    const name =
      activeCatalog().find((m) => m.id === r.kitId)?.displayName ?? r.kitId;
    const label = node("div", "variant-label");
    label.append(
      node("strong", "", name),
      node("small", "", `${r.hash.slice(-8)} · ${r.seed}`),
    );
    const button = node("button", "quiet", "Load recipe");
    button.type = "button";
    button.addEventListener("click", async () => {
      try {
        await restore(structuredClone(r));
        selectTab("parameters");
        if ($("forge-dialog").open) $("forge-dialog").close();
      } catch (e) {
        status = String(e?.message ?? e);
        updateProgress();
      }
    });
    row.append(label, button);
    return row;
  }
  function renderList() {
    const root = $("forge-list");
    const entries = progress.variants
      .filter(
        (r) => r.kitId === manifest?.id && (tab !== "loadouts" || r.saved),
      )
      .slice()
      .reverse();
    root.replaceChildren(...entries.slice(0, 50).map(recipeRow));
    if (!entries.length)
      root.append(
        node(
          "p",
          "forge-muted",
          tab === "loadouts"
            ? "Save a validated variant to create a loadout."
            : "Generate and validate a variant to begin.",
        ),
      );
  }
  for (const b of document.querySelectorAll("[data-forge-tab]"))
    b.addEventListener("click", () => selectTab(b.dataset.forgeTab));
  for (const b of document.querySelectorAll("[data-view-command]"))
    b.addEventListener("click", () => {
      const v = viewer();
      if (typeof v?.viewCommand !== "function") return;
      const active = v.viewCommand(b.dataset.viewCommand);
      if (typeof active === "boolean")
        b.setAttribute("aria-pressed", String(active));
      syncViewer();
    });
  $("forge-save-variant").addEventListener("click", () => {
    if (!manifest || !artifact) return;
    progress = toggleSaved(progress, manifest.id, artifact.deterministicHash);
    save();
    updateProgress();
  });
  function syncViewer() {
    const enabled =
      Boolean(artifact) && typeof viewer()?.viewCommand === "function";
    for (const b of document.querySelectorAll("[data-view-command]")) {
      b.disabled = !enabled;
      if (b.dataset.viewCommand === "interior") {
        b.hidden = !enabled || !viewer()?.interior;
        if (!b.hidden)
          b.setAttribute("aria-pressed", String(!!viewer().interiorMode));
      }
      if (
        enabled &&
        ["grid", "wireframe", "stage", "lighting", "pan", "orbit"].includes(
          b.dataset.viewCommand,
        )
      ) {
        const state = viewer().viewState?.();
        if (state && b.dataset.viewCommand in state)
          b.setAttribute("aria-pressed", String(state[b.dataset.viewCommand]));
      }
    }
  }
  function discover(id) {
    progress = advance(progress, activeCatalog(), id);
    save();
    updateProgress();
  }
  function select(m) {
    manifest = m;
    artifact = null;
    status = "";
    $("forge-title").textContent = m?.displayName ?? "Choose a generator";
    $("forge-subtitle").textContent = m
      ? `${m.editor?.category ?? m.domainPath}  /  v${m.version ?? "—"}`
      : "PROCEDURAL WORKSHOP";
    $("forge-inspector-icon").textContent = iconFor[m?.editor?.category] ?? "◇";
    $("forge-metrics").replaceChildren();
    selectTab("parameters");
    updateProgress();
    syncViewer();
  }
  function accept(m, a, validation, elapsed) {
    if (!manifest || m.id !== manifest.id) return;
    artifact = a;
    const recorded = recordValidated(progress, m, a, validation);
    progress = advance(recorded.progress, activeCatalog(), m.id);
    save();
    if (recorded.added) {
      status = "+25 XP · new validated variant";
    } else {
      status = "Validated · existing variation";
    }
    const metrics = artifactMetrics(a, validation, elapsed);
    $("forge-metrics").replaceChildren(
      ...metrics.map(([label, value]) => {
        const card = node("div", "metric");
        card.append(node("span", "", label), node("strong", "", String(value)));
        return card;
      }),
    );
    updateProgress();
    syncViewer();
  }
  updateProgress();
  syncViewer();
  function recordBatch(m, a, validation) {
    const r = recordValidated(progress, m, a, validation);
    progress = advance(r.progress, activeCatalog(), m.id);
    save();
    updateProgress();
  }
  return Object.freeze({
    select,
    accept,
    recordBatch,
    discover,
    refresh: updateProgress,
    reward(record) {
      const xp = summarizeProgress(progress).xp;
      progress = awardRemix(progress, record);
      const delta = summarizeProgress(progress).xp - xp;
      if (delta) {
        save();
        updateProgress();
      }
      return delta;
    },
    syncViewer,
    get progress() {
      return progress;
    },
    toggle(id, hash) {
      progress = toggleSaved(progress, id, hash);
      save();
      updateProgress();
    },
  });
}
