import { openRecipe } from "./recipe-replay.js";
import { createNexusHost } from "./nexus-host.js";
import { ViewerHost } from "./viewer-host.js";
import { Mesh3DViewer } from "./viewers/mesh-3d.js";
import { Image2DViewer } from "./viewers/image-2d.js";
import { Sprite2DViewer } from "./viewers/sprite-2d.js";
const $ = (id) => document.getElementById(id);
const viewer = new ViewerHost($("view"), {
  "mesh-3d": (el) => new Mesh3DViewer(el),
  "image-2d": (el) => new Image2DViewer(el),
  "sprite-2d": (el) => new Sprite2DViewer(el),
});
const json = (x) => JSON.stringify(x, null, 2);
const engine = createNexusHost();
const presets = {
  "Coastal settlement": {
    goal: "Generate a medieval coastal settlement",
    years: 100,
    seed: 4201,
    offsets: {},
  },
  "Delivery network": {
    goal: "Connect 7 towns with a redundant delivery network",
    seed: 113,
  },
  "Signal analysis": {
    goal: "mean median and trend",
    data: { values: [4, 6, 3, 18, 21] },
  },
  "Linked calculations": {
    nodes: [
      {
        id: "change",
        request: { outputs: ["deltas"], data: { values: [5, 9, 16, 26] } },
      },
      {
        id: "summary",
        request: { outputs: ["mean"] },
        links: { "data.values": "change.product.deltas" },
      },
    ],
  },
  Tree: { kitId: "factory-object-foliage-tree", seed: 42, params: {} },
};
let original = null, imported = false;
let request = structuredClone(Object.values(presets)[0]),
  result,
  api,
  entries,
  tab = "Create",
  revision = 0;
const tools = $("tools");
function el(tag, text, parent = tools) {
  const x = document.createElement(tag);
  if (text != null) x.textContent = text;
  parent.append(x);
  return x;
}
function status(message, error = false) {
  $("status").textContent = message;
  $("status").dataset.error = error;
}
const safe = (fn) => async () => {
  try {
    await fn();
  } catch (e) {
    status(e.message, true);
  }
};
function button(title, fn, parent) {
  const x = el("button", title, parent);
  x.onclick = safe(fn);
  return x;
}
function menu(values, fn, parent = tools) {
  const x = el("select", null, parent);
  for (const item of values) el("option", item, x);
  x.onchange = safe(() => fn(x.value, x.selectedIndex));
  return x;
}
async function reopen(doc, fromLibrary = false) {
  const token = ++revision;
  const opened = await openRecipe(api.invoke, doc, fromLibrary);
  if (token !== revision) return;
  return load(opened.request, opened.proof, true);
}
function load(q, proof = null, external = false) {
  original = proof;
  imported = external;
  request = structuredClone(q);
  result = null;
  revision++;
  section("Create");
  return run();
}
function reset() {
  viewer.dispose();
  $("view").replaceChildren();
}
async function run(cmd = "generate") {
  const id = ++revision;
  result = null;
  status("Running…");
  if (cmd === "repair") {
    original = null;
    imported = false;
  }
  const next = await api.invoke(cmd, original ?? request);
  if (id !== revision) return;
  request = next.request;
  const { artifact, history, product, checks, results } = next;
  $("name").textContent =
    request.goal ?? request.kitId ?? request.operator ?? "Factory composition";
  $("report").textContent = json({
    digest: next.digest,
    provenance: next.provenance,
    failed: checks?.filter((c) => !c.pass),
    checks: checks?.length,
    statistics: artifact?.statistics,
    latest: history?.at(-1),
    trace: next.trace ?? next.attempts?.[next.best]?.trace,
  });
  reset();
  if (artifact) {
    const type = artifact.meshes?.length
      ? "mesh-3d"
      : artifact.image?.atlas
        ? "sprite-2d"
        : "image-2d";
    await engine.present(
      next.provenance?.find(m => m.id === artifact.kitId) ?? { id: artifact.kitId },
      artifact,
      type,
      (a) => viewer.show(type, a),
      { isCurrent: () => revision === id },
    );
    if (id !== revision) return;
    const receipt = engine.recipe?.content;
    if (receipt) {
      const report = JSON.parse($("report").textContent);
      $("report").textContent = json({ ...report, preview: receipt });
    }
  } else if (product?.height || product?.open) {
    const c = el("canvas", null, $("view"));
    c.width = 770;
    c.height = 470;
    const ctx = c.getContext("2d");
    for (const [cells, color] of [
      [
        product.open ?? product.height.flatMap((v, i) => (v > 0 ? [i] : [])),
        "#376c65",
      ],
      [product.trees, "#8fb95c"],
      [product.roads.flat(), "#ffca74"],
      [product.sites, "#fff"],
    ]) {
      ctx.fillStyle = color;
      for (const i of cells ?? [])
        ctx.fillRect((i % 77) * 10, Math.floor(i / 77) * 10, 10, 10);
    }
  } else el("pre", json(product ?? results), $("view"));
  if (id === revision) {
    result = next;
    const label = original?.provenance ? "Verified original replay" :
      imported ? "Unverified historical input" : "Passed";
    status(next.valid ? label : "Review failed checks", !next.valid);
    section(tab);
  }
}
function edit(q) {
  original = null;
  imported = false;
  request = q;
  result = null;
  revision++;
  status("Edited · Generate to refresh");
}
function section(name) {
  tab = name;
  tools.replaceChildren();
  $("title").textContent = name;
  for (const b of $("tabs").children)
    b.setAttribute("aria-current", String(b.textContent === name));
  if (name === "Create") {
    const select = menu(
      ["Choose a starting point", ...Object.keys(presets)],
      (s) => {
        if (presets[s]) return load(presets[s]);
      },
    );
    select.setAttribute("aria-label", "Examples");
    el(
      "p",
      "Start with an example or describe a goal. Use Improve to test a roof gap and repair it.",
    );
    const goal = el("input");
    goal.placeholder = "Describe a goal";
    goal.value = request.goal ?? "";
    button("Plan goal", async () => {
      const q = { goal: goal.value };
      try {
        const plan = await api.invoke("compose", q);
        edit(q);
        section("Compose");
        $("report").textContent = json(plan);
      } catch {
        $("report").textContent = json(await api.invoke("decompose", q));
      }
    });
    const area = el("textarea");
    area.value = json(request);
    area.setAttribute("aria-label", "Recipe JSON");
    area.oninput = () => {
      try {
        const doc = JSON.parse(area.value);
        if (doc.schema || doc.schemaVersion || doc.request || doc.digest)
          throw Error("Open saved recipes through Library");
        edit(doc);
        $("run").disabled = false;
      } catch {
        result = null;
        revision++;
        $("run").disabled = true;
        status("Check recipe JSON", true);
      }
    };
  } else if (name === "Explore") {
    const q = el("input");
    q.placeholder = "Search parts, math or kits";
    const filter = menu(["All", "available", "planned", "experimental"], () =>
      update(),
    );
    const list = el("div");
    function update() {
      list.replaceChildren();
      const items = entries.filter(
        (x) =>
          (filter.value === "All" || x.status === filter.value) &&
          [x.id, x.part, x.name, x.scope, x.mathematics, x.out]
            .join(" ")
            .toLowerCase()
            .includes(q.value.toLowerCase()),
      );
      el("p", items.length + " matches", list);
      for (const x of items) {
        const d = el("details", null, list);
        el("summary", x.part ?? x.name ?? x.id, d);
        el("p", x.status + " · " + x.id, d);
        el("p", x.description ?? x.out, d);
        if (x.kind === "generator")
          button("Generate", () => load({ kitId: x.id, seed: x.environment?.seed ?? 42 }), d);
        if (x.kind === "operator")
          button(
            "Use operator",
            async () => {
              const plan = await api.invoke("compose", { operator: x.id }),
                data = {
                  values: [1, 3, 4, 9],
                  points: [
                    [0, 0],
                    [0, 4],
                    [4, 0],
                    [3, 3],
                  ],
                  lanes: 2,
                  k: 2,
                  window: 2,
                  threshold: 1,
                };
              return load({
                operator: x.id,
                data: Object.fromEntries(
                  (plan.inputs ?? []).map((k) => [k, data[k]]),
                ),
              });
            },
            d,
          );
        if (x.kind === "recipe")
          button(
            "Try example",
            () =>
              load(
                x.id === "coastal-settlement"
                  ? presets["Coastal settlement"]
                  : x.id === "rim-fit"
                    ? {
                        kind: x.id,
                        input: {
                          rim: [
                            [0, 0, 0],
                            [1, 0, 0.1],
                            [0, 1, 0],
                          ],
                          target: [
                            [0, 0, 0],
                            [1, 0, 0],
                            [0, 1, 0],
                          ],
                        },
                      }
                    : {
                        kind: x.id,
                        input: {
                          point: [0, 1, 0],
                          origin: [0, 0, 0],
                          normal: [0, 1, 0],
                        },
                      },
              ),
            d,
          );
        if (x.kind === "work")
          button(
            "Show prerequisites",
            async () => {
              $("report").textContent = json(
                (await api.invoke("decompose", { ids: [x.id] })).work.map(
                  (y) => [y.id, y.part, y.validation],
                ),
              );
            },
            d,
          );
      }
    }
    q.oninput = update;
    update();
  } else if (name === "Compose") {
    el(
      "p",
      "Build a chain by passing the first output into a second calculation.",
    );
    const first = menu(
        ["deltas", "ordered", "cumulative", "zScores"],
        () => {},
      ),
      last = menu(["mean", "median", "range", "variance"], () => {});
    const values = el("input");
    values.value = "4,6,8,14,21";
    button("Build linked recipe", () =>
      load({
        nodes: [
          {
            id: "source",
            request: {
              outputs: [first.value],
              data: { values: values.value.split(",").map(Number) },
            },
          },
          {
            id: "result",
            request: { outputs: [last.value] },
            links: { "data.values": "source.product." + first.value },
          },
        ],
      }),
    );
    button("Inspect execution order", async () => {
      $("report").textContent = json(await api.invoke("compose", request));
    });
    el("pre", json(request));
  } else if (name === "Simulate") {
    el(
      "p",
      "Run the current recipe and inspect its history or calculation steps.",
    );
    button("Run simulation", () => run("simulate"));
    if (result?.history) {
      const year = el("input");
      year.type = "range";
      year.min = 1;
      year.max = result.history.length;
      year.value = year.max;
      const detail = el("pre");
      year.oninput = () =>
        (detail.textContent = json(result.history[year.value - 1]));
      year.oninput();
    } else
      el(
        "pre",
        json(result?.attempts?.map((x) => x.checks) ?? result?.checks ?? []),
      );
  } else if (name === "Inspect") {
    const meshes = result?.artifact?.meshes;
    if (meshes?.length) {
      const pick = menu(
          meshes.map((x) => x.id),
          show,
        ),
        info = el("pre");
      function show(label, i) {
        const x = meshes[i];
        info.textContent = json({
          id: x.id,
          material: x.material,
          vertices: x.positions.length / 3,
          triangles: x.indices.length / 3,
          source: result.parts?.find((t) => x.id.startsWith(t.id + "/")),
        });
      }
      show("", 0);
      button("Isolate selection", () =>
        viewer.viewer.group.children.forEach(
          (x, i) => (x.visible = i === pick.selectedIndex),
        ),
      );
      button("Show assembly", () =>
        viewer.viewer.group.children.forEach((x) => (x.visible = true)),
      );
      const delta = el("input");
      delta.type = "number";
      delta.step = ".05";
      delta.value = ".2";
      if (!result.parts)
        button("Translate mesh vertically", () =>
          load({
            ...request,
            translations: {
              ...request.translations,
              [pick.value]: [0, Number(delta.value), 0],
            },
          }),
        );
      else
        button("Set roof offset", () => {
          const id = pick.value.split("/")[0];
          if (!result.parts?.some((p) => p.id === id))
            throw Error("Select a house component");
          return load({
            ...request,
            offsets: { ...request.offsets, [id]: Number(delta.value) },
          });
        });
    } else el("pre", json(result?.results ?? result?.product ?? request));
  } else if (name === "Improve") {
    if (result?.parts)
      button("Raise a roof by 0.35", async () => {
        edit({ ...request, offsets: { ...request.offsets, "house-1": 0.35 } });
        await run();
      });
    button("Repair and recheck", () => run("repair"));
    button("Identify missing work", async () => {
      $("report").textContent = json(await api.invoke("decompose", request));
    });
    el("pre", json(result?.checks?.filter((c) => !c.pass) ?? []));
  } else {
    el(
      "p",
      "Verified recipes saved in this browser. Each changed recipe gets a new ID.",
    );
    const file = el("input");
    file.type = "file";
    file.accept = ".json";
    file.onchange = safe(async () => {
      const doc = JSON.parse(await file.files[0].text());
      await reopen(doc);
    });
    for (const x of saved())
      button(x.request.goal ?? x.request.kitId ?? x.id.slice(0, 12), () =>
        reopen(x, true),
      ).append(" · " + x.id.slice(0, 7));
  }
  $("run").disabled = false;
}
function saved() {
  return JSON.parse(localStorage.getItem("nexusfactory.recipes") ?? "[]");
}
async function download(format) {
  if (!result) throw Error("Generate first");
  const out = await api.invoke("export", { ...(original ?? { request }), format });
  const url = URL.createObjectURL(
      new Blob([format === "glb" ? out : json(out)]),
    ),
    a = document.createElement("a");
  a.href = url;
  a.download = "factory." + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
async function start() {
  const root = new URLSearchParams(location.search).get("kits");
  if (
    root &&
    (!["127.0.0.1", "localhost"].includes(location.hostname) ||
      new URL(root).origin !== location.origin)
  )
    throw Error("Local Kits must share the development origin");
  api = await import(
    new URL(
      "src/api/index.js",
      root ??
        "https://cdn.jsdelivr.net/gh/LuminaryLabs-Dev/NexusFactory-Kits@main/",
    ).href
  );
  entries = await api.invoke("discover");
  $("count").textContent =
    entries.filter((x) => x.status === "available").length +
    " available · " +
    entries.filter((x) => x.kind === "work").length +
    " work items";
  for (const name of [
    "Create",
    "Explore",
    "Compose",
    "Simulate",
    "Inspect",
    "Improve",
    "Library",
  ])
    button(name, () => section(name), $("tabs"));
  $("run").onclick = safe(() => run());
  $("check").onclick = safe(async () => {
    if (!result) throw Error("Generate first");
    const token = revision;
    const v = await api.invoke("validate", original ?? { request, digest: result.digest });
    if (token !== revision) return;
    $("report").textContent = json(v);
    status(!v.valid ? "Replay failed" : imported && !v.verified
      ? "Current output valid · historical input unverified" : "Replay passed", !v.valid);
  });
  $("save").onclick = safe(async () => {
    if (!result) throw Error("Generate first");
    const token = revision;
    const item = await api.invoke("register", original ?? { request, digest: result.digest });
    if (token !== revision) return;
    localStorage.setItem(
      "nexusfactory.recipes",
      json([item, ...saved().filter((x) => x.id !== item.id)]),
    );
    section("Library");
    status("Saved");
  });
  $("download").onclick = safe(() => download("json"));
  $("glb").onclick = safe(() => download("glb"));
  section(tab);
  await run();
}
safe(start)();
