import { createHub } from "./hub.js";
import {
  stages,
  stageOf,
  preview,
  production,
  pinnedRegistry,
} from "./release-policy.js";
import { createNexusHost, ENGINE_REVISION } from "./nexus-host.js";
import { createBatchUI, artifactThumbnail } from "./batch-ui.js";
import { createForge } from "./forge-ui.js";
import { RegistryHost } from "./registry-host.js";
import { RuntimeHost } from "./runtime-host.js";
import { deriveEditorModel } from "./editor-contract.js";

import { choiceOptions, isChoiceParameter } from "./control-value.js";
import { ViewerHost } from "./viewer-host.js";
import { Mesh3DViewer } from "./viewers/mesh-3d.js";
import { Image2DViewer } from "./viewers/image-2d.js";
import { Sprite2DViewer } from "./viewers/sprite-2d.js";
import { createGenerationGate, generationDelay } from "./generation-policy.js";

const DEFAULT_REGISTRY = new URL("../library/registry.json", import.meta.url)
  .href;
const STORAGE = {
  recent: "nexusfactory.recent",
  favorites: "nexusfactory.favorites",
};
const registry = new RegistryHost();
const runtime = new RuntimeHost(registry);
const gate = createGenerationGate();
const nexus = createNexusHost();
const $ = (id) => document.getElementById(id);
let catalog = [],
  byId = new Map();

for (const stage of stages)
  $("release-stage").add(new Option(stage.replace("-", " "), stage));

$("load-release").addEventListener("click", async () => {
  try {
    elements["registry-url"].value = pinnedRegistry($("release-ref").value);
    await loadRegistry();
  } catch (e) {
    showError(e);
  }
});
$("download-producer").addEventListener("click", async () => {
  try {
    const id = currentManifest.id;
    const doc = await runtime.invoke(id, "document");
    triggerDownload(
      new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" }),
      id + ".nexus",
    );
  } catch (e) {
    showError(e);
  }
});
function showRelease(m) {
  $("release-info").hidden = !m.lifecycle;
  $("forge-batch").disabled = !production(m);
  if (!m.lifecycle) return;
  $("release-label").textContent = [
    stageOf(m),
    m.version,
    m.metadata.family,
  ].join(" · ");
  const affected = catalog.filter((k) =>
    k.metadata?.dependencies?.includes(m.id),
  ).length;
  $("release-description").textContent = [
    production(m)
      ? "Available for production"
      : preview(m)
        ? "Preview only · Batch disabled"
        : "Inspection only",
    "Uses " + (m.metadata.dependencies.join(", ") || "Engine operations"),
    affected + " direct dependents",
    m.lifecycle.evidence
      ? "Evidence " + m.lifecycle.evidence
      : "Evidence pending",
    m.lifecycle.review,
    m.lifecycle.limitations,
  ]
    .filter(Boolean)
    .join("\n");
}
const elementIds = [
  "search",
  "developer-toggle",
  "catalog",
  "viewport",
  "artifact-bar",
  "kit-title",
  "favorite",
  "controls",
  "advanced",
  "advanced-controls",
  "actions",
  "randomize",
  "randomize-group",
  "reroll-seed",
  "snapshot",
  "export",
  "export-format",
  "developer-panel",
  "registry-url",
  "load-registry",
  "phase-inspector",
  "phase-actions",
  "phase-state",
  "kit-meta",
  "diagnostics",
];
const elements = Object.fromEntries(elementIds.map((id) => [id, $(id)]));
const viewerHost = new ViewerHost(elements.viewport, {
  "mesh-3d": (container) =>
    new Mesh3DViewer(container, { externalClock: true }),
  "image-2d": (container) => new Image2DViewer(container),
  "sprite-2d": (container) =>
    new Sprite2DViewer(container, { externalClock: true }),
});

let currentManifest = null;
let currentModel = null;
let currentArtifact = null;
let currentPhaseState = null;
let controls = new Map();
let controlLabels = new Map();

let generateTimer = null;
let generating = false;
let pendingGenerate = false;
let recent = readList(STORAGE.recent);
let favorites = readList(STORAGE.favorites);
let selectionRevision = 0;
const thumbnails = new Map();
const forge = createForge({
  catalog: () => catalog,

  restore: async (record) => {
    const available = registry.getKit(record.kitId);
    if (
      !available ||
      String(available.version ?? "") !== record.version ||
      (record.fingerprint &&
        record.fingerprint !== available.contentFingerprint)
    )
      throw new Error("Saved recipe requires its original Kit version.");
    await hub.open(record.kitId, record);
  },
  viewer: () => viewerHost.viewer,
});

async function renderThumbnail(m, a) {
  const image = artifactThumbnail(a);
  if (image) return image;
  if (m.editor?.preview !== "mesh-3d") return null;
  const host = document.createElement("div");
  host.style.cssText =
    "position:fixed;left:-9999px;width:256px;height:192px;pointer-events:none";
  document.body.append(host);
  let view;
  try {
    view = new Mesh3DViewer(host);
    view.show(a);
    const blob = await view.snapshot("image/png");
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } finally {
    view?.dispose();
    host.remove();
  }
}
const hub = createHub({
  registry,
  forge,
  openVisual: selectKit,
  chooseSubject(kitId, id, value) {
    if (kitId !== currentManifest?.id) return;
    const field = controls.get(id);
    if (!field || field.disabled) return;
    field.value = value;
    field.dispatchEvent(new Event("change"));
    hub.reflectParams(kitId, collectParams());
  },
  currentInputs: () =>
    currentManifest ? { seed: currentSeed(), params: collectParams() } : {},
  download: triggerDownload,
  thumbnails,
  getRecent: () => recent,
  getFavorites: () => favorites,
  touchRecent,
  favorite(id) {
    favorites = favorites.includes(id)
      ? favorites.filter((k) => k !== id)
      : [id, ...favorites];
    saveList(STORAGE.favorites, favorites);
    updateFavorite();
  },
  leave() {
    selectionRevision++;
    gate.invalidate();
    clearTimeout(generateTimer);
    pendingGenerate = false;
    batch.cancel();
    currentManifest = null;
    currentArtifact = null;
    currentModel = null;
    viewerHost.dispose();
    nexus.clear().catch(showError);
  },
});
const batch = createBatchUI({
  registry,
  context: () =>
    currentManifest && currentModel && production(currentManifest)
      ? {
          manifest: currentManifest,
          params: collectParams(),
          seed: currentSeed(),
          formats: [...currentModel.exportFormats],
        }
      : null,
  restore: (record) => selectKit(record.kitId, record),
  download: triggerDownload,
  record: (m, a, v) => forge.recordBatch(m, a, v),
  renderMeshThumbnail: renderThumbnail,
});
let galleryRevision = 0;
async function generateGallery() {
  const token = ++galleryRevision,
    button = $("forge-gallery"),
    status = $("gallery-status");
  button.disabled = true;
  let passed = 0,
    failed = 0;
  let entries = [];
  try {
    entries = hub.visible().filter((m) => !m.provider && production(m));
    for (const m of entries) {
      if (token !== galleryRevision) return;
      try {
        const artifact = await runtime.generate(m.id, {
          seed: `${m.id}:gallery`,
          params: {},
        });
        const validation = await runtime.validate(m.id, artifact);
        if (!validation.valid) throw Error("Invalid artifact");
        const thumb = await renderThumbnail(m, artifact);
        if (token !== galleryRevision) return;
        if (!thumb) throw Error("Preview not supported");
        thumbnails.set(m.id, thumb);
        passed++;
        renderCatalog();
      } catch {
        failed++;
      }
      status.textContent = `${passed}/${entries.length} previews · ${failed} unavailable`;
      await new Promise((r) => setTimeout(r, 0));
    }
  } finally {
    button.disabled = false;
  }
}
$("forge-gallery").addEventListener("click", () =>
  generateGallery().catch(showError),
);

elements["registry-url"].value =
  new URLSearchParams(location.search).get("registry") ?? DEFAULT_REGISTRY;

function readList(key) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "[]").filter(Boolean);
  } catch {
    return [];
  }
}
function saveList(key, values) {
  try {
    localStorage.setItem(key, JSON.stringify(values));
  } catch {}
}
function setStatus(text, error = false) {
  elements["artifact-bar"].textContent = text;
  elements["artifact-bar"].classList.toggle("error", error);
}
function diagnostics(value) {
  elements.diagnostics.textContent =
    typeof value === "string"
      ? value
      : JSON.stringify(
          {
            ...value,
            engineRevision: ENGINE_REVISION,
            enginePreview: nexus.active,
          },
          null,
          2,
        );
}
function uniqueExisting(ids) {
  const existing = byId;
  return ids.filter(
    (id, index) => existing.has(id) && ids.indexOf(id) === index,
  );
}
function supports(service) {
  return currentManifest?.services?.includes(service) === true;
}
function phaseOrder() {
  return Array.isArray(currentManifest?.metadata?.phaseOrder)
    ? currentManifest.metadata.phaseOrder
    : [];
}
function now() {
  return globalThis.performance?.now?.() ?? Date.now();
}

function touchRecent(id) {
  recent = [id, ...recent.filter((entry) => entry !== id)].slice(0, 12);
  saveList(STORAGE.recent, recent);
}
function toggleFavorite() {
  if (currentManifest) hub.favorite(currentManifest.id);
}
function updateFavorite() {
  if (!currentManifest) {
    elements.favorite.hidden = true;
    return;
  }
  const active = favorites.includes(currentManifest.id);
  elements.favorite.hidden = false;
  elements.favorite.textContent = active ? "★" : "☆";
  elements.favorite.title = active ? "Remove favorite" : "Add favorite";
}

function renderCatalog() {
  hub.redraw();
}
function collectParams() {
  return Object.fromEntries(
    [...controls.entries()]
      .filter(([id]) => id !== "seed")
      .map(([id, input]) => [
        id,
        input.type === "range" ? Number(input.value) : input.value,
      ]),
  );
}
function currentSeed() {
  return String(
    controls.get("seed")?.value ?? `${currentManifest?.id ?? "factory"}:001`,
  );
}
function labelForValue(param, input) {
  return isChoiceParameter(param)
    ? (input.selectedOptions[0]?.textContent ?? input.value)
    : input.value;
}
function applyParams(params = {}) {
  const schema = new Map(
    currentModel.parameters.map((entry) => [entry.id, entry]),
  );
  for (const [id, value] of Object.entries(params)) {
    const input = controls.get(id),
      param = schema.get(id);
    if (!input || !param) continue;
    input.value = String(value);
    const label = controlLabels.get(id);
    if (label) label.textContent = labelForValue(param, input);
  }
}
function makeField(param, container) {
  const field = document.createElement("div");
  field.className = "field";
  const label = document.createElement("label");
  const name = document.createElement("span");
  name.textContent = param.label ?? param.id;
  const value = document.createElement("span");
  label.append(name, value);
  let input;
  if (isChoiceParameter(param)) {
    input = document.createElement("select");
    for (const option of choiceOptions(param)) {
      const node = document.createElement("option");
      node.value = option.value;
      node.textContent = option.label;
      input.appendChild(node);
    }
    input.value = String(param.default ?? input.options[0]?.value ?? "");
    const update = () => {
      value.textContent = labelForValue(param, input);
      scheduleGenerate();
    };
    input.addEventListener("change", update);
  } else {
    input = document.createElement("input");
    input.type = "range";
    input.min = param.minimum;
    input.max = param.maximum;
    input.step = param.step ?? (param.type === "integer" ? 1 : 0.01);
    input.value = param.default;
    input.addEventListener("input", () => {
      value.textContent = input.value;
      scheduleGenerate();
    });
  }
  input.id = `parameter-${param.id}`;
  label.htmlFor = input.id;
  value.textContent = labelForValue(param, input);
  field.append(label, input);
  container.appendChild(field);
  controls.set(param.id, input);
  controlLabels.set(param.id, value);
}
function renderFields(parameters, container) {
  const sectionFor = new Map();
  for (const section of currentModel.sections ?? [])
    for (const parameter of section.parameters)
      sectionFor.set(parameter.id, section);
  let previous = null;
  for (const param of parameters) {
    const section = sectionFor.get(param.id);
    if (section && section.id !== previous) {
      const heading = document.createElement("div");
      heading.className = "control-section";
      heading.textContent = section.label;
      container.appendChild(heading);
      previous = section.id;
    }
    makeField(param, container);
  }
}

function renderPhaseInspector() {
  currentPhaseState = null;
  elements["phase-actions"].replaceChildren();
  elements["phase-state"].textContent = "No phase state.";
  const phases = phaseOrder();
  const available =
    supports("createState") &&
    supports("inspectState") &&
    supports("runPhase") &&
    phases.length > 0;
  elements["phase-inspector"].hidden = !available;
  if (!available) return;
  for (const phase of phases) {
    const button = document.createElement("button");
    button.textContent = phase;
    button.addEventListener("click", () =>
      runDebugThrough(phase).catch(showError),
    );
    elements["phase-actions"].appendChild(button);
  }
}
function renderInspector(manifest) {
  currentModel = deriveEditorModel(manifest);
  controls = new Map();
  controlLabels = new Map();
  elements["kit-title"].textContent = currentModel.title;
  elements.controls.replaceChildren();
  elements["advanced-controls"].replaceChildren();
  renderFields(currentModel.primaryParameters, elements.controls);
  renderFields(currentModel.advancedParameters, elements["advanced-controls"]);
  if (currentModel.showSeed) {
    const field = document.createElement("div");
    field.className = "field";
    const label = document.createElement("label");
    label.textContent = "Seed";
    const input = document.createElement("input");
    input.id = "forge-seed";
    label.htmlFor = input.id;
    input.value = `${manifest.id}:001`;
    input.addEventListener("change", scheduleGenerate);
    field.append(label, input);
    elements["advanced-controls"].appendChild(field);
    controls.set("seed", input);
  }
  elements.advanced.hidden =
    elements["advanced-controls"].childElementCount === 0;
  elements.actions.hidden = false;
  $("quick-actions").hidden = !preview(manifest);
  elements["randomize-group"].replaceChildren();
  for (const group of currentModel.randomizationGroups) {
    const option = document.createElement("option");
    option.value = group.id;
    option.textContent = group.label;
    elements["randomize-group"].appendChild(option);
  }
  const canRandomize = supports("randomize");
  elements.randomize.disabled = !canRandomize;
  elements["randomize-group"].disabled = !canRandomize;
  elements.randomize.title = canRandomize
    ? "Randomize parameters using the Kit policy"
    : "This Kit does not expose randomize().";
  elements["reroll-seed"].disabled = !supports("reroll");
  elements.export.hidden = !currentModel.showExport;
  elements.snapshot.hidden = false;
  elements["export-format"].replaceChildren();
  for (const format of currentModel.exportFormats) {
    const option = document.createElement("option");
    option.value = format;
    option.textContent = format.toUpperCase();
    elements["export-format"].appendChild(option);
  }
  elements["export-format"].hidden =
    !currentModel.showExport || currentModel.exportFormats.length < 2;
  elements["kit-meta"].textContent = JSON.stringify(
    {
      id: manifest.id,
      domainPath: manifest.domainPath,
      version: manifest.version,
      provides: manifest.provides,
      services: manifest.services,
      source: manifest.source,
      editor: manifest.editor,
      metadata: manifest.metadata,
    },
    null,
    2,
  );
  renderPhaseInspector();
  updateFavorite();
}

async function selectKit(id, recipe = null) {
  const selection = ++selectionRevision;
  setStatus("Loading generator…");
  gate.invalidate();
  clearTimeout(generateTimer);
  try {
    const described = await runtime.describe(id);
    if (selection !== selectionRevision) return;
    gate.invalidate();
    clearTimeout(generateTimer);
    if (
      recipe &&
      (String(described.version ?? "") !== recipe.version ||
        (recipe.fingerprint &&
          recipe.fingerprint !== described.contentFingerprint))
    )
      throw new Error("Saved recipe requires its original Kit version.");
    currentManifest = described;
    currentArtifact = null;
    currentPhaseState = null;
    forge.discover(id);
    renderInspector(described);
    forge.select(described);
    showRelease(described);
    if (!preview(described)) {
      elements.actions.hidden = true;
      for (const field of controls.values()) field.disabled = true;
      await nexus.clear();
      if (selection !== selectionRevision) return;
      viewerHost.dispose();
      elements.viewport.replaceChildren();
      setStatus("Inspection only · " + stageOf(described));
      return;
    }
    if (recipe) {
      applyParams(recipe.params);
      if (controls.has("seed")) controls.get("seed").value = recipe.seed;
    }
    diagnostics({ selected: id });
    await generate();
  } catch (error) {
    if (selection === selectionRevision) showError(error);
    if (recipe) throw error;
  }
}
function unsupportedPreview(preview) {
  const empty = document.createElement("div");
  empty.className = "empty-state";
  const title = document.createElement("strong");
  title.textContent = "Preview unavailable";
  const detail = document.createElement("span");
  detail.textContent = `Preview type "${preview ?? "none"}" is not supported by this Studio build.`;
  empty.append(title, detail);
  elements.viewport.replaceChildren(empty);
}
async function showArtifact(artifact, token = gate.begin()) {
  const manifest = currentManifest,
    model = currentModel;
  const isCurrent = () => gate.isCurrent(token) && currentManifest === manifest;
  const receipt = await nexus.present(
    manifest,
    artifact,
    model.preview,
    (value) => viewerHost.show(model.preview, value),
    { isCurrent },
  );
  if (!receipt || !isCurrent()) return false;
  currentArtifact = artifact;
  setStatus("Ready · NexusEngine");
  const kitId = currentManifest?.id;
  try {
    const thumb = artifactThumbnail(artifact);
    if (thumb && kitId) {
      thumbnails.set(kitId, thumb);
      renderCatalog();
    } else if (kitId && currentModel.preview === "mesh-3d") {
      const blob = await viewerHost.snapshot("image/png");
      if (currentArtifact !== artifact) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (currentArtifact === artifact) {
          thumbnails.set(kitId, reader.result);
          renderCatalog();
        }
      };
      reader.readAsDataURL(blob);
    }
  } catch {}
  return true;
}

async function generate() {
  if (!currentManifest || !preview(currentManifest)) return;
  if (generating) {
    pendingGenerate = true;
    gate.invalidate();
    return;
  }
  generating = true;
  const token = gate.begin();
  const kitId = currentManifest.id;
  const seed = currentSeed();
  const params = collectParams();
  hub.reflectParams(kitId, params);
  const started = now();
  setStatus("Generating…");
  try {
    const artifact = await runtime.generate(kitId, { seed, params });
    const validation = await runtime.validate(kitId, artifact);
    if (!validation.valid)
      throw new Error(
        `Generated artifact failed validation (${validation.checks
          .filter((check) => !check.pass)
          .map((check) => check.id)
          .join(", ")})`,
      );
    if (!gate.isCurrent(token) || currentManifest?.id !== kitId) return;
    currentPhaseState = null;
    if (!(await showArtifact(artifact, token))) return;
    if (gate.isCurrent(token) && currentManifest?.id === kitId)
      forge.accept(currentManifest, artifact, validation, now() - started);
    diagnostics({
      valid: true,
      seed,
      params,
      generationMs: Number((now() - started).toFixed(2)),
      statistics: artifact.statistics,
      hash: artifact.deterministicHash,
      validation,
    });
  } catch (error) {
    if (gate.isCurrent(token)) showError(error);
  } finally {
    generating = false;
    if (pendingGenerate) {
      pendingGenerate = false;
      queueMicrotask(generate);
    }
  }
}
function scheduleGenerate() {
  clearTimeout(generateTimer);
  gate.invalidate();
  generateTimer = setTimeout(generate, generationDelay(currentModel));
}

async function randomizeCurrent() {
  if (!currentManifest || !supports("randomize")) return;
  clearTimeout(generateTimer);
  const token = gate.begin();
  const kitId = currentManifest.id,
    groupId = elements["randomize-group"].value,
    started = now();
  const result = await runtime.randomize(kitId, {
    seed: currentSeed(),
    params: collectParams(),
    groupId,
  });
  if (!gate.isCurrent(token) || currentManifest?.id !== kitId) return;
  if (!result?.artifact || !result?.params)
    throw new TypeError(
      "Kit randomize() must return { seed, params, artifact }.",
    );
  const validation = await runtime.validate(kitId, result.artifact);
  if (!gate.isCurrent(token) || currentManifest?.id !== kitId) return;
  if (!validation.valid)
    throw new Error("Randomized artifact failed validation.");
  applyParams(result.params);
  hub.reflectParams(kitId, result.params);
  if (controls.has("seed")) controls.get("seed").value = result.seed;
  if (!(await showArtifact(result.artifact, token))) return;
  if (gate.isCurrent(token) && currentManifest?.id === kitId)
    forge.accept(currentManifest, result.artifact, validation, now() - started);
  diagnostics({
    randomized: groupId,
    valid: true,
    seed: result.seed,
    params: result.params,
    generationMs: Number((now() - started).toFixed(2)),
    statistics: result.artifact.statistics,
    validation,
  });
}
async function rerollCurrent() {
  if (!currentManifest || !supports("reroll")) return;
  clearTimeout(generateTimer);
  const token = gate.begin();
  const kitId = currentManifest.id,
    started = now();
  const result = await runtime.reroll(kitId, {
    seed: currentSeed(),
    params: collectParams(),
  });
  if (!gate.isCurrent(token) || currentManifest?.id !== kitId) return;
  if (!result?.artifact || !result?.seed)
    throw new TypeError("Kit reroll() must return { seed, artifact }.");
  const validation = await runtime.validate(kitId, result.artifact);
  if (!gate.isCurrent(token) || currentManifest?.id !== kitId) return;
  if (!validation.valid)
    throw new Error("Rerolled artifact failed validation.");
  if (result.params) {
    applyParams(result.params);
    hub.reflectParams(kitId, result.params);
  }
  if (controls.has("seed")) controls.get("seed").value = result.seed;
  if (!(await showArtifact(result.artifact, token))) return;
  if (gate.isCurrent(token) && currentManifest?.id === kitId)
    forge.accept(currentManifest, result.artifact, validation, now() - started);
  diagnostics({
    rerolled: true,
    valid: true,
    seed: result.seed,
    generationMs: Number((now() - started).toFixed(2)),
    statistics: result.artifact.statistics,
    validation,
  });
}

function triggerDownload(blob, fileName) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
async function snapshotCurrent() {
  if (!currentArtifact) await generate();
  if (!currentArtifact) return;
  const blob = await viewerHost.snapshot("image/png");
  const suffix = currentArtifact.deterministicHash?.slice(-8) ?? "snapshot";
  triggerDownload(blob, `${currentManifest.id}-${suffix}.png`);
  setStatus("Snapshot saved.");
}
async function exportCurrent() {
  if (!currentArtifact) await generate();
  if (!currentArtifact) return;
  const validation = await runtime.validate(
    currentManifest.id,
    currentArtifact,
  );
  if (!validation.valid) throw new Error("Cannot export an invalid artifact.");
  const format =
    elements["export-format"].value || currentModel.exportFormats[0] || "glb";
  const output = await runtime.exportArtifact(
    currentManifest.id,
    currentArtifact,
    format,
  );
  if (
    output?.schemaVersion !== "nexusfactory.export-result/1" ||
    !output.mimeType ||
    !output.fileName
  )
    throw new TypeError(
      `Kit ${currentManifest.id} must return nexusfactory.export-result/1 from export().`,
    );
  const blob =
    output.bytes instanceof Uint8Array
      ? new Blob([output.bytes], { type: output.mimeType })
      : new Blob([String(output.text ?? "")], { type: output.mimeType });
  triggerDownload(blob, output.fileName);
  hub.remember(currentManifest, currentArtifact, format);
  setStatus(`Exported ${String(output.format).toUpperCase()}.`);
}

async function runDebugThrough(targetPhase) {
  if (!currentManifest || !supports("createState") || !supports("runPhase"))
    return;
  const token = gate.begin();
  const manifest = currentManifest;
  setStatus(`Running through ${targetPhase}…`);
  let state = await runtime.createState(currentManifest.id, {
    seed: currentSeed(),
    params: collectParams(),
  });
  for (const phase of phaseOrder()) {
    state = await runtime.runPhase(currentManifest.id, state, phase);
    if (phase === targetPhase) break;
  }
  if (!gate.isCurrent(token) || manifest !== currentManifest) return;
  currentPhaseState = state;
  const inspected = await runtime.inspectState(currentManifest.id, state);
  const output =
    state.outputs?.[targetPhase] ??
    (targetPhase === "artifact"
      ? state.artifact
      : targetPhase === "validate"
        ? state.validation
        : null);
  elements["phase-state"].textContent = JSON.stringify(
    { inspected, output },
    null,
    2,
  );
  if (state.artifact && gate.isCurrent(token) && manifest === currentManifest) {
    const validation = await runtime.validate(manifest.id, state.artifact);
    if (!validation.valid) throw Error("Phase artifact failed validation");
    await showArtifact(state.artifact, token);
  } else setStatus(`${targetPhase} state ready.`);
  diagnostics({ phase: targetPhase, inspected });
}

async function loadRegistry() {
  batch.cancel();
  ++galleryRevision;
  thumbnails.clear();
  ++selectionRevision;
  gate.invalidate();
  await nexus.clear();
  viewerHost.dispose();
  forge.select(null);
  elements.viewport.replaceChildren();
  const url = elements["registry-url"].value.trim();
  setStatus("Loading generator library…");
  const snapshot = await registry.load(url);
  catalog = [...snapshot.kits, ...(snapshot.recipes ?? [])];
  byId = new Map(catalog.map((m) => [m.id, m]));
  currentManifest = null;
  currentArtifact = null;
  currentPhaseState = null;
  forge.refresh();
  diagnostics({
    registry: snapshot.integrity,
    domains: snapshot.domains.length,
    kits: snapshot.kits.length,
    recipes: snapshot.recipes?.length ?? 0,
  });
  if ($("settings").open) $("settings").close();
  await hub.populate(catalog, snapshot.experiences ?? {});
}
function toggleDeveloper() {
  document.body.classList.add("developer");
  elements["developer-toggle"].setAttribute("aria-pressed", "true");
  elements["developer-panel"].hidden = false;
  $("settings").showModal();
}
$("settings").addEventListener("close", () => {
  document.body.classList.remove("developer");
  elements["developer-toggle"].setAttribute("aria-pressed", "false");
});
function showError(error) {
  setStatus(error.message, true);
  hub.notify(error.message);
  diagnostics({ error: error.message, stack: error.stack });
}
elements["developer-toggle"].addEventListener("click", toggleDeveloper);
elements.favorite.addEventListener("click", toggleFavorite);
elements.randomize.addEventListener("click", () =>
  randomizeCurrent().catch(showError),
);
elements["reroll-seed"].addEventListener("click", () =>
  rerollCurrent().catch(showError),
);
elements.snapshot.addEventListener("click", () =>
  snapshotCurrent().catch(showError),
);
elements.export.addEventListener("click", () =>
  exportCurrent().catch(showError),
);
elements["load-registry"].addEventListener("click", () =>
  loadRegistry().catch(showError),
);
document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    hub.go("discover");
    elements.search.focus();
    elements.search.select();
  }
});
let frame = 0,
  last = null;
const engineFrame = (t) => {
  const delta = last === null ? 0 : (t - last) / 1000;
  last = t;
  try {
    nexus.tick(delta, viewerHost.viewer);
    frame = requestAnimationFrame(engineFrame);
  } catch (e) {
    showError(e);
  }
};
frame = requestAnimationFrame(engineFrame);
globalThis.addEventListener?.("beforeunload", () => {
  cancelAnimationFrame(frame);
  viewerHost.dispose();
  nexus.dispose();
});

loadRegistry().catch((error) => {
  $("loading").textContent =
    "Unable to open the registry. Check developer settings.";
  showError(error);
});
