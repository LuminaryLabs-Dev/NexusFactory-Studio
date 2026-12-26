import { icon } from "./icons.js";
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
    searchIndex = new Map();
  let active = null,
    page = "discover",
    filter = "All",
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
  function mark(b, id) {
    const saved = getFavorites().includes(id);
    b.classList.toggle("liked", saved);
    b.setAttribute(
      "aria-label",
      (saved ? "Unfavorite " : "Favorite ") + get(id).displayName,
    );
    b.setAttribute("aria-pressed", String(saved));
  }
  function card(m, i, r) {
    const box = el("article", "tile " + colors[i % colors.length]),
      main = button("", () => open(m.id, r), "choose");
    main.dataset.id = m.id;
    const art = el("span", "illustration"),
      n = thumbs[m.id],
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
        'url("./src/thumbs/' + Math.floor(n / 64) + '.webp")';
      s.style.backgroundPosition =
        ((n % 8) * 100) / 7 + "% " + (Math.floor((n % 64) / 8) * 100) / 7 + "%";
      art.append(s);
    } else {
      art.append(icon(symbols[category(m)] ?? "create"));
    }
    const info = el("span", "caption");
    info.append(
      el("strong", "", m.displayName),
      el(
        "span",
        "",
        r ? "v" + r.version + " · " + (r.format ?? r.seed) : familyOf(m),
      ),
    );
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
        "Continue creating",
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
      if (ids.length > 1) section(root, "Recently used", ids);
    }
  }
  function reset() {
    filter = "All";
    $("search").value = "";
    $("family-filter").value = "";
    $("release-stage").value = "all";
    limit = 24;
    draw();
  }
  function draw() {
    if (page !== "discover") return;
    const q = $("search").value.trim().toLowerCase(),
      f = $("family-filter").value;
    const list = selectStage(ordered, $("release-stage").value);
    const selected =
      q || f || filter !== "All" || $("release-stage").value !== "all";
    $("spotlight").hidden = !!selected;
    $("browse-title").textContent = q
      ? "Search results"
      : f || "Explore factories";
    results = list.filter(
      (m) =>
        (!f || familyOf(m) === f) &&
        (filter === "All" || category(m) === filter) &&
        (!q || q.split(/\s+/).every((k) => searchIndex.get(m.id).includes(k))),
    );
    if (q)
      results.sort(
        (a, b) =>
          Number(b.displayName.toLowerCase() === q) -
          Number(a.displayName.toLowerCase() === q),
      );
    $("results").textContent =
      results.length.toLocaleString("en-US") + " found";
    for (const b of $("categories").children)
      b.setAttribute("aria-pressed", String(b.dataset.name === filter));
    $("catalog").replaceChildren(
      ...results.slice(0, limit).map((m, i) => card(m, i)),
    );
    if (!results.length)
      $("catalog").append(
        el("p", "no-match", "No factories match these filters."),
        button("Clear filters", reset),
      );
    $("show-more").hidden = results.length <= limit;
  }
  function collection() {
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
      ["Creator", s.unique, "+25 XP per unique validated variation"],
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
  function go(dest) {
    if (!pages.includes(dest)) return;
    if (dest === "create" && !active) {
      const next =
        getRecent().find(get) ??
        get("everyday-dining-chair")?.id ??
        catalog.find(valid)?.id;
      if (next) return open(next);
      return notify("The library is still loading.");
    }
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
    if (page === "create") url.searchParams.set("kit", active);
    else url.searchParams.delete("kit");
    url.hash = page === "discover" ? "" : page;
    history.replaceState(null, "", url);
    if (dest === "discover") {
      feature();
      resume();
      draw();
    }
    if (dest === "collection") collection();
    if (dest === "progress") progress();
    if (dest === "create") window.dispatchEvent(new Event("resize"));
    window.scrollTo(0, 0);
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
  }
  async function open(id, r) {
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
    const t = ++token;
    active = id;
    touchRecent(id);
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
    const family = ordered.filter((x) => familyOf(x) === familyOf(m)),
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
    try {
      if (m.provider) {
        leave();
        await workflow(m, r, t);
        if (t === token) forge.discover(id);
      } else await openVisual(id, r);
    } catch (e) {
      if (t === token) notify(e.message);
    }
  }
  async function populate(all, experiences) {
    token++;
    releasePreview();
    active = null;
    catalog = all;
    editors = experiences;
    byId = new Map(all.map((m) => [m.id, m]));
    const lead = new Set(priority);
    ordered = [
      ...priority.map(get).filter(Boolean),
      ...catalog.filter((m) => !lead.has(m.id)),
    ];
    searchIndex = new Map(
      catalog.map((m) => [
        m.id,
        [
          m.id,
          m.displayName,
          category(m),
          familyOf(m),
          collectionOf(m),
          ...(m.editor?.tags ?? []),
          linked(m)?.title,
        ]
          .join(" ")
          .toLowerCase(),
      ]),
    );
    $("family-filter").replaceChildren(
      new Option("All families", ""),
      ...[...new Set(all.map(familyOf))].sort().map((v) => new Option(v, v)),
    );
    const cats = [
      "All",
      ...new Set([
        "Everyday objects",
        "Technology",
        "Nature",
        "Creatures",
        "Worlds",
        "Effects",
        "Interactive",
        "Sequences",
        ...all.map(category),
      ]),
    ];
    $("categories").replaceChildren(
      ...cats
        .filter((c) => c === "All" || all.some((x) => category(x) === c))
        .map((c) => {
          const b = button(c, () => {
            filter = c;
            limit = 24;
            $("family-filter").value = "";
            draw();
          });
          b.dataset.name = c;
          return b;
        }),
    );
    $("loading").hidden = true;
    const url = new URL(location.href),
      id = url.searchParams.get("kit");
    if (id && get(id)) await open(id);
    else go(pages.includes(url.hash.slice(1)) ? url.hash.slice(1) : "discover");
  }
  $("import-recipe").onclick = () => $("recipe-file").click();
  $("recipe-file").onchange = async (e) => {
    try {
      const file = e.target.files[0];
      if (!file) return;
      let data = JSON.parse(await file.text());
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
    e.onclick = () => go(e.dataset.page);
  for (const b of document.querySelectorAll("[data-close]"))
    b.onclick = () => b.closest("dialog").close();
  $("toolbox").onclick = $("more-tools").onclick = () => $("tools").showModal();
  $("show-more").onclick = () => {
    limit += 24;
    draw();
  };
  $("filters").onclick = () => {
    $("filters-panel").hidden = !$("filters-panel").hidden;
  };
  $("clear-filters").onclick = reset;
  $("search").oninput = () => {
    limit = 24;
    draw();
  };
  $("release-stage").onchange = $("family-filter").onchange = () => {
    limit = 24;
    filter = "All";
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
  fetch(new URL("./thumbs/index.json", import.meta.url))
    .then((r) => r.json())
    .then((d) => {
      thumbs = d;
      draw();
    })
    .catch(() => {});
  return {
    go,
    open,
    populate,
    notify,
    redraw: draw,
    visible: () => results.slice(0, limit),
    favorite,
    remember,
  };
}
