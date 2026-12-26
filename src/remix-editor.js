import { workspace } from "./remix-vault.js";
import { Mesh3DViewer } from "./viewers/mesh-3d.js";
import { Image2DViewer } from "./viewers/image-2d.js";
import { Sprite2DViewer } from "./viewers/sprite-2d.js";
import { showProduct } from "./product-preview.js";
const $ = (id) => document.getElementById(id);
function el(tag, cls = "", label) {
  const e = document.createElement(tag);
  e.className = cls;
  if (label !== undefined) e.textContent = label;
  return e;
}
const pretty = (s) =>
  s
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replaceAll("-", " ")
    .replace(/^./, (l) => l.toUpperCase());
function btn(label, onclick, cls = "") {
  const b = el("button", cls, label);
  b.type = "button";
  b.onclick = onclick;
  return b;
}
function field(title, input) {
  const box = el("label", "mix-field");
  box.append(el("span", "", title), input);
  return box;
}
function select(items, value, change) {
  const s = el("select");
  for (const [key, label] of items) s.add(new Option(label, key));
  s.value = value;
  s.onchange = () => change(s.value);
  return s;
}
const describe = (run) => {
  const a = run.artifact,
    n = a?.statistics?.triangleCount;
  return (
    (n
      ? n.toLocaleString() + " triangles"
      : a?.image
        ? a.image.width + " × " + a.image.height
        : "JSON output") +
    " · " +
    run.elapsed.toFixed(1) +
    " ms"
  );
};
// Static comparison panes redraw only on an edit, orbit, zoom or resize.
class StillViewer extends Mesh3DViewer {
  constructor(box) {
    super(box, { externalClock: true });
    this.key.shadow.mapSize.set(768, 768);
    this.renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
    this.renderer.domElement.addEventListener("wheel", () => this.repaint());
    this.renderer.domElement.addEventListener("pointermove", () => {
      if (this.drag) this.repaint();
    });
  }
  repaint() {
    if (this.disposed || this.frame != null) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      this.advance();
    });
  }
  resize() {
    if (this.disposed || !this.container?.clientWidth) return;
    super.resize();
    this.repaint();
  }
  show(a) {
    super.show(a);
    this.advance();
  }
}
function poster(host, id, digest) {
  try {
    const source = host.querySelector("canvas");
    if (!source?.width || !source.height) return;
    const canvas = el("canvas");
    canvas.width = canvas.height = 126;
    const scale = 126 / Math.min(source.width, source.height);
    const w = source.width * scale,
      h = source.height * scale;
    canvas
      .getContext("2d")
      .drawImage(source, (126 - w) / 2, (126 - h) / 2, w, h);
    const key = "nexusfactory.remix-posters";
    const old = JSON.parse(localStorage.getItem(key) || "[]");
    localStorage.setItem(
      key,
      JSON.stringify(
        [
          { id, digest, image: canvas.toDataURL("image/webp", 0.75) },
          ...old.filter((v) => v.id !== id),
        ].slice(0, 40),
      ),
    );
  } catch {
    /* A thumbnail is optional. Keep saving the editable source. */
  }
}
function show(box, viewer, run, m) {
  const a = run.artifact;
  if (!a) {
    viewer?.dispose();
    box.replaceChildren();
    if (run.product?.meshes?.length || run.product?.artifact?.meshes?.length)
      return showProduct(box, run.product);
    box.append(
      el("pre", "", JSON.stringify(run.product, null, 2).slice(0, 15000)),
    );
    return null;
  }
  if (!viewer) box.replaceChildren();
  const Type = {
    "mesh-3d": StillViewer,
    "image-2d": Image2DViewer,
    "sprite-2d": Sprite2DViewer,
  }[m.editor.preview];
  const active = viewer ?? new Type(box);
  try {
    active.show(a);
    return active;
  } catch (e) {
    active.dispose();
    throw e;
  }
}
function json(v) {
  return v === undefined ? "—" : typeof v === "string" ? v : JSON.stringify(v);
}
export function createEditor({
  sdk,
  initial,
  m,
  vault,
  forge,
  notify,
  open,
  saveFile,
  download,
  duplicate,
  onChange,
}) {
  const session = workspace(initial, sdk.edit);
  const doc = () => session.value.doc;
  const origin = doc().studio.origin;
  const fields = $("mix-fields");
  let tab = "customize",
    last = null,
    cycle = 0,
    preview,
    baseline,
    baseRun,
    timer,
    closed = false,
    comparison = false,
    proof = null;
  const offline = m.runtime === "node";
  const status = (message, error = false) => {
    $("mix-status").textContent = message;
    $("mix-status").classList.toggle("bad", error);
  };
  const fail = (e) => {
    if (!closed) {
      status(e.message, true);
      notify(e.message);
    }
  };
  function attempt(fn) {
    try {
      const out = fn();
      out?.catch?.(fail);
      return out;
    } catch (e) {
      fail(e);
    }
  }
  function stats() {
    $("mix-undo").disabled = !session.canUndo;
    $("mix-redo").disabled = !session.canRedo;
    $("mix-save").disabled = session.saved;
    $("mix-save").textContent = session.saved ? "Saved ✓" : "Save version";
    $("mix-export").disabled = !last;
    $("mix-check").disabled = offline;
    $("mix-compare").disabled = offline;
    $("mix-evidence").disabled = offline;
  }
  function snapshots() {
    const root = $("mix-versions");
    root.replaceChildren();
    const versions = session.value.versions;
    if (!versions.length)
      root.append(el("p", "", "Save a version to keep a restore point."));
    for (let i = versions.length - 1; i >= 0; i--) {
      const v = versions[i],
        row = el("div", "mix-row");
      row.append(
        el("span", "", "v" + v.version),
        btn("Restore", () =>
          attempt(() => {
            session.restore(i);
            changed();
          }),
        ),
        btn("Download", () => saveFile(v.id + "-" + v.version + ".nexus", v)),
      );
      root.append(row);
    }
  }
  function delta() {
    const root = $("mix-diff");
    root.replaceChildren();
    const rows = sdk.differences(doc());
    root.append(
      el(
        "strong",
        "",
        rows.length
          ? rows.length + " changes from the original"
          : "Same settings as the original",
      ),
    );
    for (const r of rows) {
      const line = el("div", "mix-change");
      line.append(
        el("b", "", pretty(r.field)),
        el("span", "", json(r.before)),
        el("span", "", "→"),
        el("span", "", json(r.after)),
      );
      root.append(line);
    }
  }
  async function compare() {
    comparison = !comparison;
    $("mix-compare").setAttribute("aria-pressed", String(comparison));
    $("mix-before").hidden = $("mix-diff").hidden = !comparison;
    $("mix-views").classList.toggle("two", comparison);
    if (!comparison) {
      baseline?.dispose();
      baseline = null;
      $("mix-original").replaceChildren();
      return;
    }
    delta();
    $("mix-original-stats").textContent = "Generating original…";
    const run = baseRun ?? (await sdk.original(doc()));
    if (closed || !comparison) return;
    baseRun = run;
    baseline = show($("mix-original"), baseline, run, m);
    $("mix-original-stats").textContent = describe(run);
  }
  function stop() {
    cycle++;
    clearTimeout(timer);
    last = null;
    proof = null;
    $("mix-export").disabled = true;
    $("mix-submit").hidden = true;
  }
  async function generate(validate = false) {
    if (offline || closed) return;
    clearTimeout(timer);
    const t = ++cycle,
      d = doc();
    status(validate ? "Checking replay and export…" : "Building preview…");
    $("mix-check").disabled = true;
    try {
      const result = validate
        ? await sdk.validate(d)
        : { run: await sdk.execute(d) };
      if (closed || t !== cycle) return;
      last = result.run;
      preview = show($("mix-current"), preview, last, m);
      poster($("mix-current"), d.id, d.revision);
      $("mix-stats").textContent = describe(last);
      if (validate) {
        proof = result.proof;
        const changed =
          sdk.differences(d).some((r) => r.field !== "Seed") ||
          (!m.parameterSchema?.length && sdk.differences(d).length > 0);
        const xp = changed
          ? forge.reward({ fingerprint: proof.fingerprint })
          : 0;
        status(
          "Passed · replay and " +
            proof.format.toUpperCase() +
            " checked" +
            (xp ? " · +" + xp + " XP" : ""),
        );
        if (xp) notify("Remix validated · +" + xp + " XP");
      } else status("Preview ready");
    } catch (e) {
      if (closed || t !== cycle) return;
      last = null;
      preview?.dispose();
      preview = null;
      $("mix-current").replaceChildren(
        el("p", "", "Check your settings and try again."),
      );
      $("mix-stats").textContent = "";
      fail(e);
    } finally {
      if (!closed && t === cycle) stats();
    }
  }
  function changed(rebuild = true) {
    stop();
    const d = doc(),
      saved = vault.put(session.value);
    onChange?.(d);
    $("mix-name").value = d.studio.title;
    $("mix-sub").textContent =
      "v" +
      d.version +
      " · " +
      (saved ? "Autosaved" : "Session only") +
      " · Draft from " +
      m.displayName +
      " v" +
      origin.version;
    if (rebuild) controls();
    snapshots();
    if (comparison) delta();
    stats();
    if (offline) {
      $("mix-current").replaceChildren(
        el(
          "p",
          "",
          "Local Node provider. Download your .nexus file, then run npm run remix -- validate " +
            d.id +
            ".nexus in Kits.",
        ),
      );
      status("Local generation required");
    } else {
      status("Updating preview…");
      timer = setTimeout(() => generate(), 160);
    }
  }
  function modify(fn, rebuild = true) {
    try {
      const next = fn(doc());
      if (next.revision === doc().revision) return;
      session.apply(next);
      changed(rebuild);
    } catch (e) {
      fail(e);
      controls();
    }
  }
  const patch = (changes, rebuild = true) =>
    modify((d) => sdk.edit(d, changes), rebuild);
  function params(p, refresh = false) {
    patch({ params: { ...doc().studio.defaults.params, ...p } }, refresh);
  }
  function editor(title, input, apply) {
    const box = el("textarea", "mix-code");
    box.value = JSON.stringify(input, null, 2);
    box.spellcheck = false;
    const action = btn(
      "Apply edits",
      () => attempt(() => apply(sdk.parseJSON(box.value))),
      "mint",
    );
    fields.append(field(title, box), action);
  }
  function customize() {
    const d = doc(),
      settings = d.studio.defaults;
    if (d.design) {
      const i = d.design.forms.findIndex(
        (t) => t === "seat" || Object.values(sdk.supports).includes(t),
      );
      if (i >= 0) {
        const current =
          Object.keys(sdk.supports).find(
            (k) => sdk.supports[k] === d.design.forms[i],
          ) ?? "";
        const list = Object.keys(sdk.supports).map((k) => [k, k]);
        if (!current) list.unshift(["", "Original legs"]);
        const picker = select(list, current, (v) =>
          modify((x) => sdk.seatSupport(x, v)),
        );
        picker.id = "mix-support";
        fields.append(field("Legs & support", picker));
      }
    }
    for (const f of m.parameterSchema ?? []) {
      const v = settings.params[f.id],
        label = pretty(f.label ?? f.id);
      let c;
      if (f.options) {
        c = select(
          f.options.map((x) => [
            x.value ?? x,
            x.label ?? pretty(String(x.value ?? x)),
          ]),
          v,
          (t) => params({ [f.id]: t }),
        );
      } else if (d.design && ["profile", "finish"].includes(f.id)) {
        const isFinish = f.id === "finish";
        const options = isFinish
          ? sdk.finishes
          : ["Soft", "Classic", "Detailed"];
        c = select(
          options.map((k, i) => [i + 1, k]),
          v,
          (t) => params({ [f.id]: Number(t) }),
        );
      } else {
        const row = el("div", "mix-range"),
          bar = el("input"),
          num = el("input");
        bar.type = "range";
        num.type = "number";
        for (const input of [bar, num]) {
          input.min = f.minimum;
          input.max = f.maximum;
          input.step =
            f.type === "integer"
              ? 1
              : (f.step ?? (f.maximum - f.minimum) / 100);
          input.value = v;
          input.setAttribute(
            "aria-label",
            label + (input === num ? " value" : ""),
          );
        }
        num.step = f.type === "integer" ? 1 : "any";
        bar.oninput = () => {
          num.value = bar.value;
          params({ [f.id]: bar.valueAsNumber });
        };
        num.onchange = () => {
          bar.value = num.value;
          params({ [f.id]: num.valueAsNumber });
        };
        row.append(bar, num);
        c = row;
      }
      c.dataset.param = f.id;
      fields.append(field(label, c));
    }
    const seed = el("input");
    seed.value = settings.seed;
    seed.maxLength = 160;
    seed.onchange = () => patch({ seed: seed.value });
    fields.append(field("Seed", seed));
    fields.append(
      btn(
        "Randomize",
        () => {
          const seed = String(crypto.getRandomValues(new Uint32Array(1))[0]);
          const p = { ...doc().studio.defaults.params };
          if (d.design) {
            p.finish = 1 + (p.finish % 5);
            p.profile = 1 + Math.floor(Math.random() * 3);
          }
          patch({ seed, params: p });
        },
        "mix-wide",
      ),
    );
    if (m.provider) {
      fields.append(
        el(
          "p",
          "",
          "This recipe uses a locked " +
            m.family.toLowerCase() +
            " provider. Edit its inputs and run the preview.",
        ),
      );
      editor("Recipe inputs", settings.params, (v) => patch({ params: v }));
    }
  }

  function parts() {
    const d = doc(),
      forms = d.design?.forms;
    if (!forms) {
      fields.append(
        el(
          "p",
          "",
          "The provider controls its construction. Change the inputs here or open its specialist tools.",
        ),
      );
      for (const step of sdk.inspect(m.id).steps)
        fields.append(el("div", "mix-op", pretty(step.operation)));
      editor("Input parameters", d.studio.defaults.params, (v) =>
        patch({ params: v }),
      );
      return;
    }
    const options = sdk.vocabulary.map((v) => [v, pretty(v)]);
    fields.append(
      el(
        "p",
        "",
        "Steps run from top to bottom. Use the arrows to reorder them. A private part changes only this copy.",
      ),
    );
    function move(from, by) {
      const list = forms.slice(),
        to = from + by;
      if (to < 0 || to >= list.length) return;
      list.splice(to, 0, list.splice(from, 1)[0]);
      patch({ forms: list });
    }
    forms.forEach((form, i) => {
      const card = el("div", "mix-step"),
        header = el("div", "mix-row");
      const name = form.split(/[:@]/)[0];
      const choices = options.some(([key]) => key === name)
        ? options
        : [[name, pretty(name)], ...options];
      const picker = select(choices, name, (value) =>
        modify((d) =>
          sdk.replacePart(
            d,
            i,
            value + form.slice(name.length).replace(/^:\d+/, ""),
          ),
        ),
      );
      picker.setAttribute("aria-label", "Step " + (i + 1) + " component");
      const op = el("span", "mix-ordinal", String(i + 1).padStart(2, "0"));
      header.append(op, picker);
      for (const [label, desc, fn, disabled] of [
        ["↑", "Move up", () => move(i, -1), i === 0],
        ["↓", "Move down", () => move(i, 1), i === forms.length - 1],
        [
          "×",
          "Remove",
          () => patch({ forms: forms.filter((_, j) => j !== i) }),
          forms.length === 1,
        ],
      ]) {
        const b = btn(label, fn);
        b.title = desc;
        b.setAttribute("aria-label", desc + " step " + (i + 1));
        b.disabled = disabled;
        header.append(b);
      }
      const local = d.studio.privateParts[form],
        child = sdk.shared.get(form),
        extra = el("details");
      extra.append(
        el(
          "summary",
          "",
          local
            ? "Private component"
            : child
              ? "Shared · " + child
              : "Shape · " + form,
        ),
      );
      if (child && !local)
        extra.append(
          btn("Make private copy", () => modify((d) => sdk.forkPart(d, i))),
        );
      if (local)
        extra.append(
          el(
            "p",
            "",
            "Copied from " +
              local.source +
              ". All uses of this local shape change together.",
          ),
        );
      const text = el("input");
      text.value = form;
      text.onchange = () => modify((d) => sdk.replacePart(d, i, text.value));
      extra.append(
        field("Shape and fit", text),
        el("p", "", "Optional fit uses form@width,height,depth,x,y,z,palette."),
      );
      card.append(header, extra);
      fields.append(card);
    });
    const add = el("div", "mix-row");
    const list = select(options, "panel", () => {});
    list.setAttribute("aria-label", "Component to add");
    const append = btn("+ Add component", () =>
      patch({ forms: [...forms, list.value] }),
    );
    append.disabled = forms.length >= 32;
    add.append(list, append);
    fields.append(add);
  }
  function controls() {
    fields.replaceChildren();
    for (const b of document.querySelectorAll("[data-mix-tab]"))
      b.setAttribute("aria-pressed", String(tab === b.dataset.mixTab));
    if (tab === "customize") customize();
    else if (tab === "parts") parts();
    else {
      fields.append(
        el(
          "p",
          "",
          "Edit studio.title, studio.defaults or design.forms. Applying changes rebuilds the steps and dependency locks.",
        ),
      );
      editor(".nexus document", doc(), (value) =>
        modify((d) => sdk.recompile(d, value)),
      );
      fields.append(
        btn("Duplicate this version", () => duplicate(doc())),
        btn("Download .nexus", () => saveFile(doc().id + ".nexus", doc())),
      );
    }
  }
  for (const b of document.querySelectorAll("[data-mix-tab]"))
    b.onclick = () => {
      tab = b.dataset.mixTab;
      controls();
    };
  $("mix-name").onchange = (e) =>
    patch({ title: e.target.value.trim() }, false);
  $("mix-note").value = "";
  $("mix-review").open = $("mix-history").open = false;
  $("mix-note").oninput = () => {
    $("mix-submit").hidden = true;
  };
  $("mix-home").onclick = () => open(m.id);
  $("mix-undo").onclick = () => {
    session.undo();
    changed();
  };
  $("mix-redo").onclick = () => {
    session.redo();
    changed();
  };
  $("mix-compare").onclick = () => attempt(compare);
  $("mix-compare").setAttribute("aria-pressed", "false");
  $("mix-before").hidden = $("mix-diff").hidden = true;
  $("mix-views").classList.remove("two");
  $("mix-check").onclick = () => generate(true);
  $("mix-save").onclick = () => {
    if (!session.save()) return;
    const ok = vault.put(session.value);
    stats();
    snapshots();
    $("mix-sub").textContent =
      "v" +
      doc().version +
      " · " +
      (ok ? "Saved" : "Session only") +
      " · Draft from " +
      m.displayName;
    if (ok) notify("Version " + doc().version + " saved in My factories");
  };
  $("mix-export").onclick = () => {
    const d = doc(),
      run = last;
    if (!run) return;
    const root = $("mix-files");
    root.replaceChildren(
      btn("Editable factory · .nexus", () => {
        saveFile(d.id + ".nexus", d);
        $("mix-download").close();
      }),
    );
    for (const fmt of run.formats) {
      root.append(
        btn("Creation · " + fmt.toUpperCase(), () =>
          attempt(async () => {
            const f = await run.export(fmt);
            download(
              new Blob([f.bytes ?? f.text], { type: f.mimeType }),
              d.id + "-" + d.version + "." + f.fileName.split(".").at(-1),
            );
            $("mix-download").close();
          }),
        ),
      );
    }
    $("mix-download").showModal();
  };
  $("mix-evidence").onclick = () =>
    attempt(async () => {
      const d = doc(),
        note = $("mix-note").value,
        stamp = cycle;
      status("Checking review evidence…");
      const packet = await sdk.review(d, note);
      if (closed || stamp !== cycle || $("mix-note").value !== note) return;
      if (!session.saved) $("mix-save").click();
      saveFile(d.id + ".review.json", packet);
      const url = new URL(
        "https://github.com/LuminaryLabs-Dev/NexusFactory-Kits/issues/new",
      );
      url.searchParams.set("title", "Review remix · " + d.studio.title);
      url.searchParams.set(
        "body",
        packet.note +
          "\n\nOriginal " +
          origin.id +
          " v" +
          origin.version +
          "\nRevision " +
          d.revision +
          "\n\nAttach " +
          d.id +
          ".review.json here before submitting.",
      );
      $("mix-submit").href = url.href;
      $("mix-submit").hidden = false;
      status("Review file ready · attach it on GitHub to submit");
    });
  changed();
  return {
    id: initial.doc.id,
    doc,
    choose: (id, value) => params({ [id]: value }, true),
    dispose() {
      closed = true;
      stop();
      preview?.dispose();
      baseline?.dispose();
      for (const id of [
        "mix-current",
        "mix-original",
        "mix-fields",
        "mix-diff",
        "mix-files",
        "mix-stats",
        "mix-versions",
      ])
        $(id).replaceChildren();
    },
  };
}
