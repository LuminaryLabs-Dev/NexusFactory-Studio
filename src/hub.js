import { indexLibrary } from "../library/remix/discovery.js";
import { publication } from "../library/remix/curation.js";
import { fresh, createVault, backupType } from "./remix-vault.js";
import { createEditor } from "./remix-editor.js";
import { icon } from "./icons.js";
import {
  familyIndex,
  partsFor,
  stepName,
  subjectChoices,
  recipeChoices,
} from "./lineup.js";
import {
  familyOf,
  collectionOf,
  groups,
  summarizeProgress,
} from "./forge-state.js";
import { stageOf, preview, selectStage } from "./release-policy.js";
const $ = (id) => document.getElementById(id);
function el(tag, cls = "", label) {
  const o = document.createElement(tag);
  o.className = cls;
  if (label !== undefined) o.textContent = label;
  return o;
}
function button(label, fn, cls = "") {
  const b = el("button", cls, label);
  b.onclick = fn;
  return b;
}
const pages = ["discover", "create", "collection", "progress"];
const priority = [
  "everyday-digital-camera",
  "everyday-reading-chair",
  "factory-environment-spores",
  "everyday-headphones",
  "everyday-scooter",
  "everyday-radio",
  "everyday-task-lamp",
  "factory-environment-orbit",
  "everyday-dining-chair",
  "everyday-coffee-grinder",
  "everyday-roller-skate",
  "everyday-alarm-clock",
  "factory-environment-reef",
  "everyday-skateboard",
  "everyday-telescope",
  "everyday-toaster",
  "everyday-floor-lamp",
  "factory-environment-shrine",
];
const category = (m) =>
  m.id.startsWith("everyday-")
    ? "Everyday objects"
    : m.provider === "operator"
      ? "Operations"
      : m.id.startsWith("part-")
        ? "Components"
        : familyOf(m);
const symbols = {
  Worlds: "worlds",
  Sequences: "sequence",
  Nature: "nature",
  Technology: "tools",
  Effects: "star",
  Production: "sliders",
  Interactive: "play",
  Media: "collection",
};
const colors = ["lavender", "peach", "mint", "ice", "lemon", "rose"];
const featured = [
  ["mills", "Shape a landscape of windmills, farmsteads and winding lanes."],
  ["orbit", "Plot an orbital outpost above a distant planet."],
  ["shrine", "Arrange a garden of maple groves, stone paths and still water."],
  ["spores", "Explore a rolling forest of giant mushrooms."],
];
function loadList(key) {
  try {
    const v = JSON.parse(localStorage.getItem("nexusfactory." + key));
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
function saveList(key, value) {
  try {
    localStorage.setItem("nexusfactory." + key, JSON.stringify(value));
  } catch {
    notify("Storage full. This session is temporary.");
  }
}
let timer;
function notify(text) {
  $("feedback").textContent = text;
  $("feedback").hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($("feedback").hidden = true), 5200);
}
export function createHub({
  registry,
  forge,
  openVisual,
  currentInputs,
  chooseSubject,
  download,
  thumbnails,
  getRecent,
  getFavorites,
  favorite,
  touchRecent,
  leave,
}) {
  let modelView;
  function releasePreview() {
    modelView?.dispose();
    modelView = null;
    $("recipe-editor").replaceChildren();
  }
  let catalog = [],
    ordered = [],
    byId = new Map(),
    editors = {},
    thumbs = {},
    searchIndex = indexLibrary([]),
    nativeThumbs = {};
  let active = null,
    page = "discover",
    family = "",
    library = familyIndex([]),
    parents = [],
    discoverY = 0,
    limit = 24,
    world = 0,
    results = [],
    token = 0;
  let exports = loadList("exports"),
    imports = loadList("imports");
  const get = (id) => byId.get(id);
  const saveFile = (file, value) =>
    download(
      new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
      file,
    );
  const api = () =>
    import(new URL("src/unified/index.js", registry.registryUrl).href);
  const valid = (m) => (!m ? false : preview(m));
  let storage,
    editing,
    mixId,
    formInputs,
    mode = "all",
    mine = "all";
  try {
    storage = globalThis.localStorage;
  } catch {}
  const vault = createVault(storage, notify);
  const local = () => import("../library/remix/index.js");
  const title = (d) =>
    get(d.studio.origin.id)?.displayName ?? d.studio.origin.id;
  const write = (d) => saveFile(d.id + ".nexus", d);
  function showPersonal(root, rows) {
    const list = el("div", "personal-list");
    for (const row of rows) {
      const d = row.doc,
        saved = row.versions.some((v) => v.revision === d.revision);
      const tile = el("article", "personal-tile");
      const b = button("", () => openCopy(d.id), "personal-open");
      const m = get(d.studio.origin.id);
      const poster = m
        ? card(m, 0).querySelector(".illustration")
        : icon("create");
      const shot = loadList("remix-posters").find(
        (p) => p.id === d.id && p.digest === d.revision,
      );
      if (shot?.image?.startsWith?.("data:image/webp;base64,") && m) {
        const img = el("img");
        img.alt = "";
        img.src = shot.image;
        poster.replaceChildren(img);
      }
      const label = el("div", "personal-label");
      label.append(
        el("strong", "", d.studio.title),
        el("small", "", (saved ? "Saved" : "In progress") + " · v" + d.version),
        el("small", "", "From " + title(d)),
      );
      b.append(poster, label);
      const more = button("↓", () => write(d));
      more.title = "Download .nexus";
      more.setAttribute("aria-label", "Download " + d.studio.title);
      tile.append(b, more);
      list.append(tile);
    }
    root.append(list);
  }
  function myFactories() {
    const rows = vault.list(),
      root = $("mix-collection");
    root.replaceChildren();
    $("mix-backup").disabled = !rows.length;
    if (!rows.length) return;
    const strip = el("div", "strip");
    strip.append(el("h2", "", "My factories"), el("span", "", rows.length));
    const modes = el("div", "mix-tabs");
    for (const [key, label] of [
      ["all", "All remixes"],
      ["working", "In progress"],
      ["saved", "Saved"],
      ["published", "Published"],
    ]) {
      const b = button(label, () => {
        mine = key;
        myFactories();
      });
      b.setAttribute("aria-pressed", String(mine === key));
      modes.append(b);
    }
    const selected = rows.filter(
      ({ doc, versions }) =>
        mine === "all" ||
        (mine === "published"
          ? versions.some((v) => publication(v, catalog))
          : (mine === "saved") ===
            versions.some((v) => v.revision === doc.revision)),
    );
    strip.append(modes);
    root.append(strip);
    if (!selected.length)
      root.append(
        el(
          "p",
          "mix-muted",
          mine === "published"
            ? "Reviewed versions appear here after adoption into the curated library."
            : "No copies in this section yet.",
        ),
      );
    else showPersonal(root, selected);
  }
  function restoreStudio() {
    editing?.dispose();
    editing = null;
    mixId = null;
    formInputs = null;
    $("remix-editor").hidden = true;
    $("mix-how").hidden = $("mix-duplicate").hidden = false;
    $("mix-duplicate").textContent = "Duplicate factory";
    $("variation-strip").hidden = false;
    $("mix-related").replaceChildren();
    $("similar").hidden = true;
    $("similar").open = false;
  }
  function matches(sdk, m) {
    const source = sdk.manifest(m.id);
    if (
      source.version !== m.version ||
      source.contentFingerprint !== m.contentFingerprint ||
      (source.producer?.contentFingerprint ?? null) !==
        (m.producer?.contentFingerprint ?? null)
    )
      throw Error("Use the matching Studio registry to remix this version.");
  }
  async function openCopy(id, trail = []) {
    const stamp = ++token;
    try {
      const sdk = await local(),
        row = vault.get(id);
      if (!row)
        throw Error(
          "This local copy is missing. Import your .nexus backup in Collection.",
        );
      const doc = sdk.verify(row.doc),
        m = get(doc.studio.origin.id);
      if (!m) throw Error("Open the original registry first.");
      matches(sdk, m);
      if (stamp !== token) return;
      releasePreview();
      restoreStudio();
      leave();
      active = m.id;
      mixId = doc.id;
      parents = trail;
      for (const key of [
        "visual-editor",
        "recipe-editor",
        "specialist",
        "forge-batch",
        "quick-actions",
        "variation-strip",
      ])
        $(key).hidden = true;
      $("mix-duplicate").textContent = "Duplicate copy";
      $("remix-editor").hidden = false;
      go("create");
      showLineup(m, doc);
      editing = createEditor({
        sdk,
        initial: row,
        m,
        vault,
        forge,
        notify,
        open,
        saveFile,
        download,
        duplicate: fork,
        onChange: (value) => {
          if (value.design) renderParts(m, value);
          else
            $("lineup-active").querySelector(
              ".lineup-item",
            ).lastElementChild.textContent = value.studio.title;
          syncChoices?.(value.studio.defaults.params);
        },
      });
      document.title = doc.studio.title + " · Studio";
      forge.discover(m.id);
      const options =
        subjectChoices(m) ?? (await recipeChoices(m, registry.registryUrl));
      if (stamp === token && options)
        showChoices(
          options,
          editing.choose,
          editing.doc().studio.defaults.params,
        );
    } catch (e) {
      if (stamp === token) notify(e.message);
    }
  }
  async function fork(source, inputs = {}) {
    const stamp = token;
    try {
      notify("Opening the editable factory…");
      const sdk = await local();
      if (stamp !== token) return;
      const m = get(
        typeof source === "string" ? source : source.studio.origin.id,
      );
      matches(sdk, m);
      const copy = sdk.duplicate(source, inputs);
      vault.put(fresh(copy));
      await openCopy(copy.id, page === "create" ? parents : []);
      notify("Private copy created · the original stays unchanged");
    } catch (e) {
      notify(e.message);
    }
  }
  function duplicateActive() {
    try {
      if (editing) return fork(editing.doc());
      return fork(active, formInputs ? formInputs() : currentInputs());
    } catch (e) {
      notify(e.message);
    }
  }
  function how(step) {
    const doc = editing?.doc(),
      m = get(active),
      p = searchIndex.entries.get(active);
    const body = $("mix-inspect-body");
    const link = (id) =>
      button(get(id)?.displayName ?? id, () => {
        $("mix-inspect").close();
        open(id);
      });
    body.replaceChildren(
      el("h2", "", doc?.studio.title ?? m.displayName),
      el("p", "", p.description + " · v" + (doc?.version ?? m.version)),
    );
    if (doc) {
      body.append(
        el(
          "p",
          "",
          "Original " + m.displayName + " v" + doc.studio.origin.version,
        ),
      );
      if (doc.studio.parent) {
        const parent = doc.studio.parent;
        body.append(
          el(
            "p",
            "",
            "Copied from " +
              (vault.get(parent.id)?.doc.studio.title ?? parent.id) +
              " v" +
              parent.version,
          ),
        );
      }
    }
    const forms = doc?.design?.forms ?? p.forms;
    if (forms.length) {
      body.append(el("h3", "", "Construction order"));
      const steps = el("ol");
      for (const [i, form] of forms.entries()) {
        const line = el("li");
        const child =
          doc?.steps?.[i].use ??
          p.dependencies.find(
            (id) => searchIndex.entries.get(id)?.forms[0] === form,
          );
        line.append(el("strong", "", stepName(form) + " · " + form));
        if (step === i) line.classList.add("focused-step");
        if (get(child)) line.append(link(child));
        else
          line.append(
            el(
              "span",
              "mix-muted",
              doc?.studio.privateParts?.[form]
                ? "Private component"
                : "Shape operation",
            ),
          );
        steps.append(line);
      }
      body.append(steps);
    } else {
      body.append(
        el(
          "p",
          "",
          "Runs the pinned " +
            m.displayName +
            " provider and checks the output. " +
            (p.node ? "Requires local Node." : "Provider code stays locked."),
        ),
      );
      if (p.controls.length)
        body.append(el("p", "", "Inputs · " + p.controls.join(", ")));
      if (p.dependencies.length) {
        body.append(el("h3", "", "Dependencies"));
        for (const id of p.dependencies) body.append(link(id));
      }
    }
    const users = searchIndex.consumers(m.id);
    if (users.length) {
      body.append(el("h3", "", "Used by " + users.length + " factories"));
      const links = el("div", "mix-users");
      for (const id of users) links.append(link(id));
      body.append(links);
    }
    body.append(btnDuplicate());
    function btnDuplicate() {
      return button(
        doc ? "Duplicate copy" : "Duplicate factory",
        () => {
          $("mix-inspect").close();
          duplicateActive();
        },
        "mint",
      );
    }
    $("mix-inspect").showModal();
    body.querySelector(".focused-step")?.scrollIntoView({ block: "nearest" });
  }
  $("mix-how").onclick = () => how();
  $("mix-duplicate").onclick = duplicateActive;
  $("mix-backup").onclick = () =>
    saveFile("NexusFactory-backup.json", vault.backup());
  $("surprise").onclick = () => {
    const candidates = results.filter(valid),
      fresh = candidates.filter(
        (m) => !forge.progress.discoveries.includes(m.id),
      );
    const pool = fresh.length ? fresh : candidates;
    if (!pool.length) return notify("Try clearing the filters first.");
    open(pool[Math.floor(Math.random() * pool.length)].id);
  };
  for (const b of document.querySelectorAll("[data-browse]"))
    b.onclick = () => {
      mode = b.dataset.browse;
      limit = 24;
      draw();
    };

  function lineupArt(m) {
    const art = illustration(m, true);
    art.classList.add(
      colors[library.families.get(familyOf(m)).indexOf(m) % colors.length],
    );
    return art;
  }
  function refreshThumbs() {
    draw();
    for (const row of $("lineup-tree").querySelectorAll(".lineup-item")) {
      const m = get(row.dataset.kit);
      if (m) row.firstElementChild.replaceWith(lineupArt(m));
    }
  }
  function lineupButton(m, action, name = m.displayName) {
    const row = button("", action, "lineup-item");
    row.dataset.kit = m.id;
    row.append(lineupArt(m), el("span", "", name));
    return row;
  }

  function renderVersions(m) {
    const panel = $("lineup-versions");
    const saved = forge.progress.variants.filter(
      (r) => r.kitId === m.id && r.saved,
    );
    const copies = vault
      .list()
      .filter((r) => r.doc.studio.origin.id === m.id && r.doc.id !== mixId);
    const buttons = [];
    if (mixId)
      buttons.push(
        button("Original · " + m.displayName, () => open(m.id, null, parents)),
      );
    for (const { doc } of copies)
      buttons.push(button(doc.studio.title, () => openCopy(doc.id, parents)));
    for (const [i, r] of saved.entries())
      buttons.push(
        button("Saved " + (i + 1) + " · " + r.seed, () =>
          open(m.id, r, parents),
        ),
      );
    panel.replaceChildren();
    if (!buttons.length) return;
    const versions = el("details");
    versions.append(
      el("summary", "", "Your versions · " + buttons.length),
      ...buttons,
    );
    panel.append(versions);
  }

  let syncChoices;
  function showChoices({ title, items, field }, select, params) {
    const section = el("div", "lineup-section"),
      list = el("div", "part-list choices");
    section.append(el("h3", "", title + " · " + items.length));
    if (items.length > 20) {
      const input = el("input");
      input.type = "search";
      input.placeholder = "Search " + title.toLowerCase();
      input.setAttribute("aria-label", input.placeholder);
      input.oninput = () => {
        let hits = 0;
        for (const b of list.children) {
          b.hidden = !b.textContent
            .toLowerCase()
            .includes(input.value.trim().toLowerCase());
          if (!b.hidden) hits++;
        }
        list.scrollTop = list.scrollLeft = 0;
        empty.hidden = !!hits;
      };
      const empty = el("p", "empty-family", "No matching items");
      empty.hidden = true;
      section.append(input, empty);
    }
    for (const item of items) {
      const b = button(item.label, () => select(field, item.value));
      b.dataset.choice = item.value;
      list.append(b);
    }
    section.append(list);
    $("lineup-choices").replaceChildren(section);
    const buttons = new Map(
      [...list.children].map((b) => [b.dataset.choice, b]),
    );
    let selected;
    syncChoices = (inputs) => {
      selected?.removeAttribute("aria-current");
      selected = buttons.get(String(inputs?.[field]));
      selected?.setAttribute("aria-current", "true");
    };
    syncChoices(params);
  }

  function renderParts(m, doc) {
    const panel = $("lineup-parts");
    panel.replaceChildren();
    const steps = partsFor(m.id, searchIndex.entries, doc);
    const activeName = $("lineup-active").querySelector(
      ".lineup-item > span:last-child",
    );
    if (doc && activeName) activeName.textContent = doc.studio.title;
    if (steps.length) {
      const section = el("div", "lineup-section"),
        list = el("div", "part-list");
      const count = steps.filter((s) => s.kind === "factory").length;
      section.append(
        el(
          "h3",
          "",
          (count === steps.length
            ? "Sub-assets"
            : count
              ? "Parts & steps"
              : "Build steps") +
            " · " +
            steps.length,
        ),
      );
      for (const step of steps) {
        const part = get(step.key);
        if (part) {
          const b = lineupButton(
            part,
            () => {
              let record;
              if (!mixId) {
                try {
                  const inputs = formInputs ? formInputs() : currentInputs();
                  if (inputs.seed && inputs.params)
                    record = {
                      ...inputs,
                      version: m.version,
                      fingerprint: m.contentFingerprint,
                    };
                } catch {
                  return notify("Fix the recipe inputs before opening a part.");
                }
              }
              open(part.id, null, [
                ...parents,
                { id: m.id, copy: mixId, record },
              ]);
            },
            part.displayName.replace(/^Kestrel · /, ""),
          );
          if (step.via) {
            b.classList.add("nested");
            b.title = "Part of " + get(step.via).displayName;
            b.lastElementChild.append(
              el("small", "", b.title.replace("Kestrel · ", "")),
            );
          }
          list.append(b);
        } else if (step.kind === "missing") {
          list.append(el("span", "missing-part", step.key + " · unavailable"));
        } else {
          const b = button(
            "",
            () => {
              if (!doc) return how(step.step);
              document.querySelector('[data-mix-tab="parts"]').click();
              const field =
                $("mix-fields").querySelectorAll(".mix-step select")[step.step];
              field?.focus();
            },
            "step-link",
          );
          b.append(
            el("small", "", String(step.step + 1).padStart(2, "0")),
            el(
              "span",
              "",
              stepName(step.form) +
                (step.kind === "private" ? " · Private" : ""),
            ),
          );
          list.append(b);
        }
      }
      section.append(list);
      panel.append(section);
    }
    return new Set(steps.filter((s) => s.kind === "factory").map((s) => s.key));
  }

  function showLineup(m, doc) {
    const name = familyOf(m),
      kits = library.families.get(name);
    $("family-link").replaceChildren(
      icon("collection"),
      el("span", "", name),
      el("small", "", String(kits.length)),
    );
    $("family-link").onclick = () => chooseFamily(name);
    $("lineup-toggle").setAttribute("aria-expanded", "false");
    $("lineup-parent").replaceChildren();
    const prev = parents.at(-1);
    if (prev) {
      const back = button(
        "Back to " +
          (prev.copy
            ? vault.get(prev.copy)?.doc.studio.title
            : get(prev.id).displayName),
        () =>
          prev.copy
            ? openCopy(prev.copy, parents.slice(0, -1))
            : open(prev.id, prev.record, parents.slice(0, -1)),
      );
      back.prepend(icon("back"));
      $("lineup-parent").append(back);
    }
    const current = lineupButton(m, () => how(), doc?.studio.title);
    current.setAttribute("aria-current", "true");
    current.title = "How it's made";
    $("lineup-active").replaceChildren(current);
    syncChoices = null;
    $("lineup-choices").replaceChildren();
    const listed = renderParts(m, doc);
    renderVersions(m);
    const siblings = $("siblings");
    siblings.replaceChildren();
    const others = kits.filter((k) => k.id !== m.id && !listed.has(k.id));
    $("lineup-toggle").hidden = !others.length && !listed.size;
    if (others.length) {
      siblings.append(el("h3", "", "More in this family · " + others.length));
      const seen = new Set(forge.progress.discoveries);
      for (const kit of others) {
        const b = lineupButton(kit, () => open(kit.id));
        if (seen.has(kit.id)) b.append(el("small", "seen", "✓"));
        siblings.append(b);
      }
    }
    $("lineup-tree").scrollTop = 0;
  }

  $("forge-save-variant").addEventListener("click", () => {
    queueMicrotask(() => {
      if (active && !mixId) renderVersions(get(active));
    });
  });

  function mark(b, id) {
    const saved = getFavorites().includes(id);
    b.classList.toggle("liked", saved);
    b.setAttribute(
      "aria-label",
      (saved ? "Unfavorite " : "Favorite ") + get(id).displayName,
    );
    b.setAttribute("aria-pressed", String(saved));
  }
  function illustration(m, compact = false) {
    const art = el("span", "illustration"),
      n = thumbs[m.id] ?? nativeThumbs[m.id],
      s = el("span", "sprite");
    const image = thumbnails.get(m.id);
    if (
      image ||
      (m.id.startsWith("factory-environment-") &&
        /^[a-z]+$/.test(m.id.slice(20)))
    ) {
      const img = el("img");
      img.loading = "lazy";
      img.alt = "";
      img.src = image ?? "./environments/images/" + m.id.slice(20) + ".webp";
      art.append(img);
    } else if (Number.isInteger(n)) {
      s.style.backgroundImage =
        'url("./src/thumbs/' +
        (m.id in nativeThumbs ? "native" : Math.floor(n / 64)) +
        '.webp")';
      s.style.backgroundPosition =
        ((n % 8) * 100) / 7 + "% " + (Math.floor((n % 64) / 8) * 100) / 7 + "%";
      if (m.id in nativeThumbs) art.classList.add("native-art");
      art.append(s);
    } else {
      art.append(icon(symbols[category(m)] ?? "create"));
      if (m.provider && !compact)
        art.append(
          el(
            "small",
            "recipe-tag",
            m.runtime === "node"
              ? "LOCAL NODE"
              : m.provider.replaceAll("-", " ").toUpperCase() + " · JSON",
          ),
        );
    }
    return art;
  }
  function card(m, i, r) {
    const box = el("article", "tile " + colors[i % colors.length]),
      main = button("", () => open(m.id, r), "choose"),
      art = illustration(m);
    main.dataset.id = m.id;
    const info = el("span", "caption"),
      p = searchIndex.entries.get(m.id);
    main.title = p.description;
    function subtitle() {
      if (r) return "v" + r.version + " · " + (r.format ?? r.seed);
      if (page !== "discover" || !family || mode === "models")
        return familyOf(m);
      if (p.dependencies.length) {
        const count = partsFor(m.id, searchIndex.entries).filter(
          (s) => s.kind === "factory",
        ).length;
        if (count) return count + (count === 1 ? " sub-asset" : " sub-assets");
      }
      if (p.forms.length)
        return p.forms.length + (p.forms.length === 1 ? " step" : " steps");
      if (m.provider) return "Recipe";
      return p.output === "mesh-3d"
        ? "3D model"
        : p.output === "sprite-2d"
          ? "Sprite"
          : "Image";
    }
    info.append(el("strong", "", m.displayName), el("span", "", subtitle()));
    main.append(art, info);
    box.append(main);
    if (r) {
      box.append(
        button(
          "Recipe",
          () => saveFile(m.id + ".recipe.json", r),
          "download-mini",
        ),
      );
    } else {
      const b = button(
        "",
        () => {
          favorite(m.id);
          mark(b, m.id);
          if (page === "collection") collection();
        },
        "heart",
      );
      b.append(icon("heart"));
      mark(b, m.id);
      box.append(b);
      if (valid(m) && mode === "all") {
        const remix = button("Remix", () => fork(m.id), "quick-mix");
        remix.setAttribute(
          "aria-label",
          "Duplicate " + m.displayName + " factory",
        );
        remix.prepend(icon("remix"));
        box.append(remix);
      }
      if (forge.progress.discoveries.includes(m.id))
        art.append(el("span", "explored", "✓"));
    }
    return box;
  }
  function feature() {
    const [key, text] = featured[world],
      m = get("factory-environment-" + key);
    $("feature").hidden = !m;
    if (!m) return;
    $("feature").style.setProperty(
      "--landscape",
      'url("' +
        new URL("../environments/images/" + key + ".webp", import.meta.url)
          .href +
        '")',
    );
    $("featured-title").textContent = m.displayName;
    $("featured-description").textContent = text;
    $("launch").onclick = () => open(m.id);
    $("world-no").textContent = "0" + (world + 1) + " / 0" + featured.length;
  }
  function section(root, title, items, records = false) {
    if (!items.length) return;
    const strip = el("div", "strip"),
      list = el("div", "tiles");
    strip.append(el("h2", "", title), el("span", "", String(items.length)));
    let count = 0;
    function append() {
      for (const r of items.slice(count, count + 24)) {
        const m = get(records ? r.kitId : r);
        if (m) list.append(card(m, count, records ? r : null));
        else
          list.append(
            el(
              "p",
              "",
              String(records ? r.kitId : r) +
                " · load the original registry in settings",
            ),
          );
        count++;
      }
      more.hidden = count >= items.length;
    }
    const more = button("Show more", append, "more");
    append();
    root.append(strip, list, more);
  }
  function resume() {
    const root = $("resume");
    root.replaceChildren();
    const ids = getRecent().filter(get).slice(0, 6);
    if (ids.length) {
      const b = button(
        "Resume",
        () => {
          const m = ids[0];
          open(
            m,
            forge.progress.variants.findLast((r) => r.kitId === m),
          );
        },
        "continue",
      );
      b.prepend(icon("clock"));
      b.append(el("strong", "", get(ids[0]).displayName), icon("arrow"));
      root.append(b);
      if (ids.length > 1) {
        const recent = el("details", "recent-list");
        recent.append(el("summary", "", "Recent · " + ids.length));
        for (const id of ids)
          recent.append(button(get(id).displayName, () => open(id)));
        root.append(recent);
      }
    }
  }
  function mountFamilies() {
    const root = $("family-groups");
    root.replaceChildren();
    $("family-total").textContent = library.families.size;
    $("find-family").value = "";
    function option(name, count) {
      const b = button("", () => chooseFamily(name), "family-option");
      b.dataset.family = name;
      b.append(
        el("span", "", name || "All families"),
        el("small", "", count.toLocaleString("en-US")),
      );
      return b;
    }
    root.append(option("", catalog.length));
    for (const group of library.groups) {
      const shelf = el("details", "family-group"),
        label = el("summary", "", group.title);
      label.prepend(icon(group.symbol));
      shelf.append(label);
      shelf.open = true;
      for (const name of group.names)
        shelf.append(option(name, library.families.get(name).length));
      root.append(shelf);
    }
    const empty = el("p", "empty-family", "No matching family");
    empty.hidden = true;
    root.append(empty);
    $("find-family").oninput = () => {
      const term = $("find-family").value.toLowerCase().trim();
      let matches = 0;
      for (const shelf of root.querySelectorAll("details")) {
        const group = shelf.querySelector("summary").textContent.toLowerCase();
        let visible = 0;
        for (const b of shelf.querySelectorAll("button")) {
          b.hidden = !(
            group.includes(term) ||
            b.dataset.family.toLowerCase().includes(term) ||
            library.families
              .get(b.dataset.family)
              .some((m) => m.displayName.toLowerCase().includes(term))
          );
          if (!b.hidden) visible++;
        }
        shelf.hidden = !visible;
        if (visible) shelf.open = true;
        matches += visible;
      }
      empty.hidden = !!matches;
      root.scrollTop = 0;
    };
  }

  function updateFamilies() {
    for (const b of $("family-groups").querySelectorAll("[data-family]")) {
      b.setAttribute("aria-pressed", String(b.dataset.family === family));
      if (family && b.dataset.family === family) b.parentElement.open = true;
    }
    $("family-toggle").querySelector("span").textContent = family
      ? "Change family"
      : "Browse families";
    revealFamily();
    const panel = $("family-progress");
    panel.hidden = !family;
    if (!family) return;
    const items = library.families.get(family),
      found = new Set(forge.progress.discoveries);
    const count = items.filter((m) => found.has(m.id)).length;
    const bar = el("progress");
    bar.setAttribute("aria-label", family + " explored");
    bar.max = items.length;
    bar.value = count;
    panel.replaceChildren(
      icon("progress"),
      el("span", "", count + " of " + items.length + " explored"),
      bar,
      button("All families", () => chooseFamily("")),
    );
  }

  function chooseFamily(name) {
    family = name;
    if ($("find-family").value) {
      $("find-family").value = "";
      $("find-family").oninput();
    }
    $("family-toggle").setAttribute("aria-expanded", "false");
    mode = "all";
    reset();
    discoverY = 0;
    go("discover");
    if ($("family-toggle").offsetHeight)
      $("family-toggle").focus({ preventScroll: true });
  }
  function revealFamily() {
    const activeButton = $("family-groups").querySelector(
      '[aria-pressed="true"]',
    );
    if (activeButton?.offsetHeight) {
      const menu = $("family-groups");
      const offset =
        activeButton.getBoundingClientRect().top -
        menu.getBoundingClientRect().top;
      if (offset < 0 || offset + activeButton.offsetHeight > menu.clientHeight)
        menu.scrollTop += offset - menu.clientHeight / 3;
    }
  }

  for (const id of ["family-toggle", "lineup-toggle"]) {
    const toggle = $(id);
    toggle.onclick = () => {
      const expanded = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!expanded));
      if (id === "family-toggle" && !expanded) {
        revealFamily();
        $("find-family").focus({ preventScroll: true });
      }
    };
    toggle.closest("aside").onkeydown = (e) => {
      if (
        e.key === "Escape" &&
        toggle.offsetHeight &&
        toggle.getAttribute("aria-expanded") === "true"
      ) {
        toggle.click();
        toggle.focus();
      }
    };
  }

  function reset() {
    $("category-filter").value =
      $("edit-filter").value =
      $("type-filter").value =
        "";
    $("search").value = "";
    $("release-stage").value = "all";
    limit = 24;
  }
  function clearFilters() {
    reset();
    mode = "all";
    draw();
  }
  function draw() {
    if (page !== "discover") return;
    const q = $("search").value.trim().toLowerCase(),
      categoryFilter = $("category-filter").value;
    const list = selectStage(
      library.families.get(family) ?? ordered,
      $("release-stage").value,
    );
    const edit = $("edit-filter").value,
      type = $("type-filter").value;
    const quick = $("mix-recent");
    quick.replaceChildren();
    if (mode === "all" && !categoryFilter && !edit && !type && !family) {
      const rows = vault
        .list()
        .filter(
          (r) =>
            !q ||
            (r.doc.studio.title + " " + title(r.doc)).toLowerCase().includes(q),
        );
      if (rows.length) {
        quick.append(
          button(
            (q ? "My remixes" : "Continue remixing") +
              " · " +
              rows[0].doc.studio.title,
            () => openCopy(rows[0].doc.id),
            "continue",
          ),
        );
        if (q && rows.length > 1) showPersonal(quick, rows.slice(1, 4));
      }
    }
    for (const b of document.querySelectorAll("[data-browse]"))
      b.setAttribute("aria-pressed", String(mode === b.dataset.browse));
    const selected =
      q ||
      edit ||
      type ||
      family ||
      categoryFilter ||
      mode !== "all" ||
      $("release-stage").value !== "all";
    $("spotlight").hidden = !!selected;
    $("resume").hidden = !!selected;
    $("browse-title").textContent =
      family ||
      (q
        ? "Search results"
        : mode === "models"
          ? "All models"
          : "All factories");
    $("search").placeholder = family
      ? "Search this family"
      : "Search models and factories";
    $("filters").classList.toggle(
      "in-use",
      !!(categoryFilter || edit || type || $("release-stage").value !== "all"),
    );
    results = searchIndex.find(
      q,
      list.filter((m) => {
        const p = searchIndex.entries.get(m.id);
        return (
          (!categoryFilter || category(m) === categoryFilter) &&
          (!edit || p.kind === edit) &&
          (!type || type === p.output)
        );
      }),
      mode,
    );
    $("results").textContent =
      results.length.toLocaleString("en-US") + " found";
    if (family) limit = results.length;
    $("catalog").replaceChildren(
      ...results.slice(0, limit).map((m, i) => card(m, i)),
    );
    if (!results.length)
      $("catalog").append(
        el("p", "no-match", "No factories match these filters."),
        button("Clear filters", clearFilters),
      );
    $("show-more").hidden = results.length <= limit;
  }
  function collection() {
    myFactories();
    const root = $("saved");
    root.replaceChildren();
    section(
      root,
      "Saved creations",
      forge.progress.variants.filter((x) => x.saved).reverse(),
      true,
    );
    section(root, "Favorites", getFavorites());
    section(root, "Custom recipes", imports, true);
    section(root, "Exported recipes", exports, true);
    const prior = forge.progress.variants.filter(
      (x) =>
        x.version !== get(x.kitId)?.version ||
        (x.fingerprint && x.fingerprint !== get(x.kitId)?.contentFingerprint),
    );
    section(root, "Previous versions", prior, true);
    if (!root.childElementCount)
      root.append(
        el("h2", "", "Keep your favorite creations here"),
        el(
          "p",
          "",
          "Save a variation, import a recipe or tap a heart while browsing.",
        ),
        button("Discover factories", () => go("discover"), "mint"),
      );
    root.append(
      el("h2", "", "Registry versions"),
      button("Open a specific revision", () => $("developer-toggle").click()),
    );
  }
  function progress() {
    const root = $("milestones"),
      p = forge.progress,
      s = summarizeProgress(p, catalog);
    root.replaceChildren(
      el(
        "h2",
        "",
        "Level " + s.level + " · " + s.xp.toLocaleString("en-US") + " XP",
      ),
    );
    const badges = el("div", "badges");
    for (const [title, value, desc] of [
      ["Explorer", s.discovered, "+10 XP per discovery"],
      ["Maker", s.unique, "+25 XP per unique validated variation"],
      [
        "Remix Artist",
        Number(p.awards.includes("remix:first")),
        "+50 XP for your first validated remix",
      ],
      [
        "Engineer",
        p.awards.filter((k) => k.startsWith("validatedFactory:")).length,
        "+150 XP per distinct validated factory change",
      ],
      [
        "Master Builder",
        p.awards.filter((k) => k.startsWith("curatedRemix:")).length,
        "+500 XP for a curated improvement",
      ],
      [
        "Challenger",
        p.awards.filter((x) => x.startsWith("challenge:")).length,
        "+100 XP for five variations of one factory",
      ],
      [
        "Master",
        p.awards.filter((x) => x.startsWith("family:")).length,
        "+250 XP per family",
      ],
      [
        "Collector",
        p.awards.filter((x) => x.startsWith("collection:")).length,
        "+500 XP per collection",
      ],
    ]) {
      const b = el("article", value ? "earned" : "");
      b.append(
        icon("progress"),
        el("strong", "", title + " · " + value),
        el("span", "", desc),
      );
      badges.append(b);
    }
    root.append(badges);
    for (const [title, fn] of [
      ["Collections", collectionOf],
      ["Family mastery", familyOf],
    ]) {
      root.append(el("h2", "", title));
      const rows = el("div", "tracks");
      for (const g of groups(catalog, p, fn)) {
        const b = button(g.name, () => {
          const m =
            catalog.find(
              (x) => fn(x) === g.name && !p.discoveries.includes(x.id),
            ) ?? catalog.find((x) => fn(x) === g.name);
          open(m.id);
        });
        const bar = el("progress");
        bar.max = g.total;
        bar.value = g.found;
        b.append(el("span", "", g.found + " / " + g.total), bar);
        rows.append(b);
      }
      root.append(rows);
    }
  }
  function go(dest, restoreScroll = false) {
    if (!pages.includes(dest)) return;
    if (dest === "create" && !active) {
      const next =
        getRecent().find(get) ??
        get("everyday-dining-chair")?.id ??
        catalog.find(valid)?.id;
      if (next) return open(next);
      return notify("The library is still loading.");
    }
    if (page === "discover" && dest !== page) discoverY = window.scrollY;
    page = dest;
    document.body.dataset.page = page;
    document.title =
      "NexusFactory Studio · " +
      (page === "create"
        ? get(active)?.displayName
        : page[0].toUpperCase() + page.slice(1));
    for (const p of pages) $(p).hidden = p !== dest;
    for (const b of $("destinations").children) {
      if (b.dataset.page === page) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    }
    const url = new URL(location.href);
    if (family && (page === "discover" || page === "create"))
      url.searchParams.set("family", family);
    else url.searchParams.delete("family");
    if (page === "create" && mixId) url.searchParams.set("remix", mixId);
    else url.searchParams.delete("remix");
    if (page === "create") url.searchParams.set("kit", active);
    else url.searchParams.delete("kit");
    url.hash = page === "discover" ? "" : page;
    history.replaceState(null, "", url);
    if (dest === "discover") {
      updateFamilies();
      feature();
      resume();
      draw();
    }
    if (dest === "collection") collection();
    if (dest === "progress") progress();
    if (dest === "create") window.dispatchEvent(new Event("resize"));
    window.scrollTo(0, page === "discover" && restoreScroll ? discoverY : 0);
  }
  function remember(m, a, format) {
    const entry = {
      kitId: m.id,
      hash: a.deterministicHash,
      params: a.params,
      seed: a.seed,
      version: m.version,
      fingerprint: m.contentFingerprint,
      format,
    };
    exports = [entry, ...exports.filter((r) => r.hash !== entry.hash)].slice(
      0,
      150,
    );
    saveList("exports", exports);
  }
  function linked(m) {
    const name = m.producer?.editor ?? (m.provider ? m.editor : null);
    const info = editors[name];
    if (!info) return;
    const link = Array.from($("links").children).find(
      (a) => a.getAttribute("href") === "./" + info.path,
    );
    if (link)
      return {
        url:
          link.href +
          (name === "environments" && m.id.startsWith("factory-environment-")
            ? "#" + m.id.slice(20)
            : ""),
        title: info.title,
      };
  }
  async function workflow(m, record, t) {
    const root = $("recipe-editor");
    root.replaceChildren(el("p", "", "Opening " + m.displayName + "…"));
    const sdk = await api();
    if (t !== token) return;
    const source = sdk.lookup(m.id),
      doc = sdk.getDocument(m.id);
    if (doc.fingerprint !== m.contentFingerprint)
      throw Error("The selected registry differs from the source.");
    const pane = el("div", "recipe-form"),
      out = el("div", "output"),
      params = el("textarea"),
      seed = el("input");
    params.value = JSON.stringify(record?.params ?? source.example, null, 2);
    seed.value = record?.seed ?? "42";
    formInputs = () => ({
      seed: seed.value || "42",
      params: JSON.parse(params.value),
    });
    const l = el("label", "", "Seed"),
      p = el("label", "", "Parameters");
    p.append(params);
    l.append(seed);
    const visual = el("div", "recipe-visual"),
      previewBox = el("pre"),
      status = el("p", "", "Ready"),
      d = el("details", "release-info");
    d.append(
      el("summary", "", "Version, dependencies and review"),
      el(
        "p",
        "",
        [
          m.version,
          stageOf(m),
          m.dependencies.join(", ") || "Engine operations",
          m.lifecycle.review,
          m.lifecycle.limitations,
          m.lifecycle.evidence,
        ].join("\n"),
      ),
      button("Download .nexus", () => saveFile(m.id + ".nexus", doc)),
    );
    let last;
    const save = button("Save", () => {
      if (!last) return;
      forge.toggle(m.id, last.deterministicHash);
      savedState();
      renderVersions(m);
    });
    function savedState() {
      save.textContent = forge.progress.variants.find(
        (r) => r.kitId === m.id && r.hash === last?.deterministicHash,
      )?.saved
        ? "Saved ✓"
        : "Save";
    }
    const exportResult = button("Export JSON", () => {
      if (!last) return;
      saveFile(m.id + ".json", last.product);
      remember(m, last, "json");
    });
    const run = button(
      "Run recipe",
      async () => {
        const stamp = ++cycle;
        clear();
        run.disabled = true;
        status.textContent = "Running…";
        try {
          const r = {
            params: JSON.parse(params.value),
            seed: seed.value || "42",
            kitVersion: m.version,
          };
          const { product, outputs, receipt } = await sdk.executeDocument(
            doc,
            r,
          );
          if (t !== token || stamp !== cycle) return;
          if (outputs.result.id !== m.id || !receipt?.digest)
            throw Error("Receipt mismatch");
          last = {
            ...r,
            product,
            kitId: m.id,
            deterministicHash: outputs.result.digest,
          };
          forge.recordBatch(m, last, {
            valid: true,
            checks: [{ id: "producer-receipt", pass: true }],
          });
          status.textContent = "Validated · " + receipt.digest;
          if (product.meshes?.length || product.artifact?.meshes?.length) {
            const { showProduct } = await import("./product-preview.js");
            if (t !== token || stamp !== cycle) return;
            visual.hidden = false;
            try {
              modelView = showProduct(visual, product);
            } catch (e) {
              visual.hidden = true;
              notify("Preview unavailable. " + e.message);
            }
          }
          previewBox.textContent = JSON.stringify(product, null, 2).slice(
            0,
            6500,
          );
          save.disabled = exportResult.disabled = false;
          savedState();
        } catch (e) {
          status.textContent = e.message;
        } finally {
          run.disabled = false;
        }
      },
      "mint",
    );
    let cycle = 0;
    function clear() {
      modelView?.dispose();
      modelView = null;
      visual.replaceChildren();
      visual.hidden = true;
      last = null;
      previewBox.textContent = "";
      save.disabled = exportResult.disabled = true;
      status.textContent = "Ready";
    }
    seed.oninput = params.oninput = () => {
      if (syncChoices) {
        try {
          syncChoices(JSON.parse(params.value));
        } catch {
          syncChoices(null);
        }
      }
      cycle++;
      clear();
    };
    clear();
    const fav = button("Favorite", () => {
      favorite(m.id);
      fav.textContent = getFavorites().includes(m.id)
        ? "Favorited"
        : "Favorite";
    });
    fav.textContent = getFavorites().includes(m.id) ? "Favorited" : "Favorite";
    pane.append(
      el("h2", "", m.displayName),
      l,
      p,
      run,
      save,
      exportResult,
      fav,
      d,
    );
    out.append(el("h2", "", m.family), status, visual, previewBox);
    root.replaceChildren(out, pane);
    if (m.runtime === "node" || !valid(m)) {
      run.disabled = true;
      status.textContent =
        m.runtime === "node"
          ? "Local Node provider. Download the producer below and run in Kits."
          : "Inspection only";
      previewBox.textContent = "npm run portable -- run " + m.id;
      d.open = true;
    } else if (record) run.click();
    else if (
      ["xr", "sequences", "solar", "atlas"].includes(m.editor) &&
      linked(m)
    ) {
      const frame = el("iframe");
      frame.title = linked(m).title + " specialist workspace";
      frame.src = linked(m).url;
      visual.hidden = false;
      visual.append(frame);
      status.textContent =
        "Specialist workspace · Run recipe to inspect its output here.";
    } else {
      status.textContent = "Run this recipe to preview its output.";
      previewBox.textContent = JSON.stringify(
        { factory: m.id, version: m.version, inputs: source.example },
        null,
        2,
      );
    }
    if (valid(m) && m.runtime !== "node") {
      const options = await recipeChoices(m, registry.registryUrl);
      if (options && t === token)
        showChoices(
          options,
          (field, value) => {
            try {
              const current = JSON.parse(params.value);
              if (
                !current ||
                Array.isArray(current) ||
                typeof current !== "object"
              )
                throw Error();
              params.value = JSON.stringify(
                { ...current, [field]: value },
                null,
                2,
              );
              params.dispatchEvent(new Event("input"));
              run.disabled = false;
              run.click();
            } catch {
              notify("Fix the recipe inputs before switching items.");
            }
          },
          record?.params ?? source.example,
        );
    }
  }
  async function open(id, r, trail = []) {
    const m = get(id);
    if (!m) return notify("Factory absent from this registry.");
    if (
      r &&
      (String(m.version) !== String(r.version) ||
        (r.fingerprint && m.contentFingerprint !== r.fingerprint))
    )
      return notify(
        "Load the original Kits revision in developer settings for this recipe.",
      );
    releasePreview();
    restoreStudio();
    const t = ++token;
    active = id;
    parents = trail;
    touchRecent(id);
    $("mix-duplicate").disabled = !valid(m);
    const related = searchIndex.related(id);
    $("similar").hidden = !related.length;
    section($("mix-related"), "Similar creations", related);
    $("visual-editor").hidden = !!m.provider;
    $("recipe-editor").hidden = !m.provider;
    $("forge-batch").hidden = !!m.provider;
    $("quick-actions").hidden = true;
    const link = linked(m),
      specialist = $("specialist");
    specialist.hidden = !link;
    if (link) {
      specialist.textContent = "Open " + link.title + " ↗";
      specialist.onclick = () => location.assign(link.url);
    }
    const strip = $("variation-strip");
    strip.replaceChildren();
    const family = library.families.get(familyOf(m)),
      pos = family.indexOf(m);
    if (family.length > 1)
      strip.append(
        button("← Previous", () =>
          open(family[(pos + family.length - 1) % family.length].id),
        ),
        el("span", "", familyOf(m) + " · " + (pos + 1) + " / " + family.length),
        button("Next →", () => open(family[(pos + 1) % family.length].id)),
      );
    go("create");
    showLineup(m);
    try {
      if (m.provider) {
        leave();
        await workflow(m, r, t);
        if (t === token) forge.discover(id);
      } else {
        await openVisual(id, r);
        const options = subjectChoices(m);
        if (options && t === token && valid(m))
          showChoices(
            options,
            (field, value) => chooseSubject(m.id, field, value),
            currentInputs().params,
          );
      }
    } catch (e) {
      if (t === token) notify(e.message);
    }
  }
  async function populate(all, experiences) {
    token++;
    releasePreview();
    restoreStudio();
    active = null;
    catalog = all;
    editors = experiences;
    byId = new Map(all.map((m) => [m.id, m]));
    const lead = new Set(priority);
    ordered = [
      ...priority.map(get).filter(Boolean),
      ...catalog.filter((m) => !lead.has(m.id)),
    ];
    searchIndex = indexLibrary(catalog);
    for (const row of vault.list())
      for (const doc of row.versions) {
        const m = publication(doc, catalog);
        if (m) forge.reward({ publication: m.id + "@" + m.version });
      }
    library = familyIndex(all);
    $("category-filter").replaceChildren(
      new Option("All collections", ""),
      ...[...new Set(all.map(category))].sort().map((c) => new Option(c, c)),
    );
    const requested = new URL(location.href).searchParams.get("family");
    family = library.families.has(requested) ? requested : "";
    mountFamilies();
    $("loading").hidden = true;
    const url = new URL(location.href),
      id = url.searchParams.get("kit");
    if (
      url.searchParams.has("remix") &&
      vault.get(url.searchParams.get("remix"))
    )
      await openCopy(url.searchParams.get("remix"));
    else if (id && get(id)) await open(id);
    else go(pages.includes(url.hash.slice(1)) ? url.hash.slice(1) : "discover");
  }
  $("import-recipe").onclick = () => $("recipe-file").click();
  $("recipe-file").onchange = async (e) => {
    try {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 12000000)
        throw Error("Choose a file smaller than 12 MB.");
      const raw = await file.text();
      let data = JSON.parse(raw);
      if (
        data.schema === backupType ||
        data.studio?.schema === "nexusfactory.remix/1" ||
        data.schema === "nexusfactory.review/1"
      ) {
        const sdk = await local();
        data = JSON.parse(raw, (key, v) => {
          if (["constructor", "__proto__", "prototype"].includes(key))
            throw Error("Invalid key");
          return v;
        });
        const payload =
          data.schema === "nexusfactory.review/1" ? data.document : data;
        const id = vault.restore(payload, sdk);
        mine = "all";
        if (payload.schema === backupType) {
          collection();
          notify("Factory backup restored");
        } else await openCopy(id);
        return;
      }
      if (data.schema === "nexusfactory.recipe/1") {
        const { invoke } = await import(
          new URL("src/api/index.js", registry.registryUrl).href
        );
        const check = await invoke("validate", data);
        if (!check.valid || check.digest !== data.digest)
          throw Error("Saved recipe failed replay.");
        const a = data.result.artifact,
          r = data.request,
          current = get(r.kitId);
        if (!current || r.numericProfile || r.translations)
          throw Error(
            "Open this composition in Factory Lab to preserve its full request.",
          );
        data = {
          kitId: current.id,
          version: current.version,
          fingerprint: current.contentFingerprint,
          seed: String(a?.seed ?? r.seed ?? 42),
          params: a?.params ?? r.params ?? {},
        };
      }
      const id = data.kitId ?? data.id,
        m = get(id);
      if (!m || !data.version || String(data.version) !== String(m.version))
        throw Error("Choose a recipe matching a registered factory version.");
      if (data.kind === "producer") {
        const sdk = await api();
        const { sha256 } = await import(
          new URL("src/foundation/hash.js", registry.registryUrl).href
        );
        if (sha256(data) !== sha256(sdk.getDocument(id)))
          throw Error("The producer is different from the reviewed revision.");
      } else if (
        !data.seed ||
        !data.params ||
        data.fingerprint !== m.contentFingerprint
      )
        throw Error("Invalid recipe or version mismatch.");
      const r =
        data.kind === "producer"
          ? {
              kitId: id,
              version: m.version,
              fingerprint: m.contentFingerprint,
              seed: "42",
              params: m.provider ? (await api()).lookup(m.id).example : {},
            }
          : data;
      imports = [r, ...imports];
      saveList("imports", imports);
      collection();
    } catch (e) {
      notify(e.message);
    } finally {
      e.target.value = "";
    }
  };
  for (const e of document.querySelectorAll("[data-icon]"))
    e.replaceWith(icon(e.dataset.icon));
  for (const e of document.querySelectorAll("[data-page]"))
    e.onclick = () => go(e.dataset.page, !!e.closest(".create-tools"));
  for (const b of document.querySelectorAll("[data-close]"))
    b.onclick = () => b.closest("dialog").close();
  $("toolbox").onclick = $("more-tools").onclick = () => {
    const actions = $("compact-tools");
    actions.replaceChildren();
    if (page === "create")
      for (const id of ["mix-how", "forge-batch", "specialist"]) {
        const target = $(id);
        if (!target.hidden && !target.offsetWidth)
          actions.append(
            button(target.textContent, () => {
              $("tools").close();
              target.click();
            }),
          );
      }
    $("tools").showModal();
  };
  $("show-more").onclick = () => {
    limit += 24;
    draw();
  };
  $("filters").onclick = () => {
    $("filters-panel").hidden = !$("filters-panel").hidden;
    $("filters").setAttribute(
      "aria-expanded",
      String(!$("filters-panel").hidden),
    );
  };
  $("clear-filters").onclick = clearFilters;
  $("search").oninput = () => {
    limit = 24;
    draw();
  };
  $("category-filter").onchange =
    $("edit-filter").onchange =
    $("type-filter").onchange =
      () => {
        limit = 24;
        draw();
      };
  $("release-stage").onchange = () => {
    limit = 24;
    draw();
  };
  for (const [key, dir] of [
    ["prev-world", -1],
    ["next-world", 1],
  ])
    $(key).onclick = () => {
      world = (world + dir + featured.length) % featured.length;
      feature();
    };
  fetch(new URL("./thumbs/native.json", import.meta.url))
    .then((r) => r.json())
    .then((d) => {
      nativeThumbs = d;
      refreshThumbs();
    })
    .catch(() => {});
  fetch(new URL("./thumbs/index.json", import.meta.url))
    .then((r) => r.json())
    .then((d) => {
      thumbs = d;
      refreshThumbs();
    })
    .catch(() => {});
  return {
    go,
    open,
    populate,
    notify,
    redraw: draw,
    reflectParams: (kitId, params) => {
      if (kitId === active && !mixId) syncChoices?.(params);
    },
    visible: () => results.slice(0, limit),
    favorite,
    remember,
  };
}
