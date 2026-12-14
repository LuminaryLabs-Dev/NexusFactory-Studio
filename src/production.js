import { createFactoryService } from "engine/core-domains/factory/services.js";
import {
  resolve,
  producers,
  capabilities,
  parameterSchema,
  requestFor,
} from "kits/producers.js";
import { invoke } from "kits/api/index.js";
import { ViewerHost } from "./viewer-host.js";
import { Image2DViewer } from "./viewers/image-2d.js";
import { Mesh3DViewer } from "./viewers/mesh-3d.js";

const $ = (id) => document.getElementById(id);
const viewer = new ViewerHost($("view"), {
  "mesh-3d": (el) => new Mesh3DViewer(el),
  "image-2d": (el) => new Image2DViewer(el),
});
const factory = createFactoryService(resolve);
const status = (s) => ($("status").textContent = s);
const safe = (fn) => async () => {
  try {
    await fn();
  } catch (e) {
    status(e.message);
  }
};
const stringify = (v) => JSON.stringify(v, null, 2);
const key = "nexusfactory.production";
const saved = () => JSON.parse(localStorage.getItem(key) ?? "[]");
let def,
  inputs,
  session,
  verified,
  timer,
  revision = 0;
function element(parent, tag, text) {
  const el = document.createElement(tag);
  parent.append(el);
  if (text) el.textContent = text;
  return el;
}
function options(el, values, chosen) {
  el.replaceChildren();
  for (const v of values) el.add(new Option(v, v));
  if (chosen) el.value = chosen;
}
function dirty(reset = false) {
  revision++;
  verified = null;
  clearTimeout(timer);
  if (session?.inspect().state === "paused") session.cancel();
  if (reset) {
    session?.cancel();
    session = null;
  }
  status("Modified · run to verify");
  $("definition").value = stringify(def);
  if ($("react").checked)
    timer = setTimeout(
      safe(() => run()),
      180,
    );
}
function draw() {
  $("template").value = def.id;
  $("definition").value = stringify(def);
  $("trigger").selectedIndex = def.interval ? 1 : 0;
  $("interval").value = def.interval ?? 4;
  $("params").replaceChildren();
  for (const [id, value] of Object.entries(inputs)) {
    const field = element(element($("params"), "label", id), "input");
    field.value = value;
    field.id = "param-" + id;
    const spec = parameterSchema.find((x) => x.id === id);
    if (spec) {
      field.type = "number";
      field.step = spec.step;
      field.min = spec.minimum;
      field.max = spec.maximum;
    }
    field.onchange = () => {
      inputs[id] = spec ? field.valueAsNumber : field.value;
      dirty();
    };
  }
  const list = $("nodes");
  list.replaceChildren();
  const sources = { input: def.inputs };
  function wire(parent, bindings, types) {
    for (const [port, type] of Object.entries(types)) {
      const menu = element(element(parent, "label", port), "select");
      const links = Object.entries(sources).flatMap(([id, outputs]) =>
        Object.keys(outputs)
          .filter((k) => outputs[k] === type)
          .map((k) => id + "." + k),
      );
      options(menu, ["", ...links], bindings[port]);
      menu.onchange = () => {
        bindings[port] = menu.value;
        dirty(true);
      };
    }
  }
  for (const step of def.steps) {
    const op = resolve(step.use),
      row = element(list, "details");
    element(row, "summary", step.id + " · " + op.version);
    wire(row, step.bind, op.inputs);
    element(row, "button", "Remove").onclick = () => {
      def.steps = def.steps.filter((x) => x !== step);
      dirty(true);
      draw();
    };
    sources[step.id] = op.outputs;
  }
  wire(list, def.publish, def.outputs);
}
function trace() {
  const info = session?.inspect();
  if (info)
    $("trace").textContent =
      info.state.toUpperCase() +
      "\n" +
      info.trace.map((t) => t.action.padEnd(10) + t.path).join("\n");
}
async function run(step = false, proof = null) {
  clearTimeout(timer);
  const ticket = ++revision;
  verified = null;
  const s = (session ??= factory.open(def));
  status("Running…");
  const result = proof
    ? await s.reproduce(proof)
    : await s.produce(inputs, { step });
  if (ticket !== revision) return;
  trace();
  const artifact = result.outputs.artifact;
  const request = requestFor(def, inputs);
  const reference = await invoke("generate", request);
  if (ticket !== revision) return;
  viewer.show(artifact.meshes?.length ? "mesh-3d" : "image-2d", artifact);
  if (
    !reference.valid ||
    artifact.deterministicHash !== reference.artifact.deterministicHash
  )
    throw Error("Preview only · output differs from the registered recipe");
  verified = {
    request,
    definition: structuredClone(def),
    receipt: result.receipt,
  };
  status(
    (proof ? "Replay verified" : "Verified") +
      " · " +
      result.receipt.digest +
      " · " +
      (artifact.statistics.vertexCount ?? artifact.statistics.pixelCount) +
      (artifact.meshes?.length ? " vertices" : " pixels"),
  );
}
async function select(p) {
  session?.cancel();
  session = null;
  def = structuredClone(p);
  inputs = { ...p.defaults };
  draw();
  await run();
}
async function reopen(item) {
  const production = item.production ?? item;
  if (item.production && !item.schema) throw Error("Incomplete recipe");
  if (item.schema && !(await invoke("validate", item)).verified)
    throw Error("Invalid recipe");
  if (
    !producers.some(
      (p) =>
        p.id === production.definition?.id &&
        p.version === production.definition.version,
    )
  )
    throw Error("Incompatible producer");
  const check = factory.open(production.definition);
  const output = await check.reproduce(production.receipt);
  if (
    item.schema &&
    item.result.artifact.deterministicHash !==
      output.outputs.artifact.deterministicHash
  )
    throw Error("Proof mismatch");
  session?.cancel();
  session = check;
  def = production.definition;
  inputs = production.receipt.inputs;
  draw();
  await run(false, production.receipt);
}
function refresh() {
  options($("library"), [
    "Reopen saved…",
    ...saved().map((r) => r.receipt.digest),
  ]);
}
$("library").onchange = safe(async () => {
  const item = saved()[$("library").selectedIndex - 1];
  if (item) await reopen(item);
});
$("save").onclick = safe(() => {
  if (!verified) throw Error("Run and verify first");
  localStorage.setItem(
    key,
    JSON.stringify([
      verified,
      ...saved().filter((r) => r.receipt.digest !== verified.receipt.digest),
    ]),
  );
  refresh();
  status("Saved · " + verified.receipt.digest);
});
$("open").onchange = safe(async () =>
  reopen(JSON.parse(await $("open").files[0].text())),
);
for (const format of ["json", "glb"])
  $(format).onclick = safe(async () => {
    if (!verified) throw Error("Run and verify first");
    const production = verified;
    const data = await invoke("export", {
      request: production.request,
      format,
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([format === "json" ? stringify({ ...data, production }) : data]),
    );
    a.download = "factory." + format;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
$("template").onchange = safe(() => select(resolve($("template").value)));
$("add").onclick = () => {
  const op = resolve($("use").value);
  let i = 1;
  while (def.steps.some((s) => s.id === "step" + i)) i++;
  def.steps.push({
    id: "step" + i,
    use: op.id,
    version: op.version,
    bind: Object.fromEntries(
      Object.keys(op.inputs).map((k) => [
        k,
        def.inputs[k] === op.inputs[k] ? "input." + k : "",
      ]),
    ),
  });
  dirty(true);
  draw();
};
$("apply").onclick = safe(() => {
  const next = JSON.parse($("definition").value);
  factory.validateProducer(next);
  if (next.id !== def.id) throw Error("Keep the selected producer ID");
  def = next;
  dirty(true);
  draw();
});
$("run").onclick = safe(() => run());
$("step").onclick = safe(() =>
  session?.inspect().state === "paused" ? session.resume() : run(true),
);
$("pause").onclick = () => session?.pause();
$("resume").onclick = () => session?.resume();
$("cancel").onclick = () => {
  session?.cancel();
  status("Cancelled");
};
$("trigger").onchange = $("interval").onchange = () => {
  if ($("trigger").selectedIndex)
    def.interval = Math.max(1, Number($("interval").value));
  else delete def.interval;
  dirty(true);
};
setInterval(
  safe(async () => {
    const state = session?.inspect().state;
    if (state === "paused") {
      trace();
      status("Paused · step or resume");
    }
    if (def.interval && state === "finished" && verified) {
      const out = await session.advance(1, inputs);
      if (out.length) {
        trace();
        const a = out.at(-1).artifact;
        viewer.show(a.meshes?.length ? "mesh-3d" : "image-2d", a);
      }
    }
  }),
  1000,
);
options(
  $("template"),
  producers.map((x) => x.id),
);
options(
  $("use"),
  capabilities.map((x) => x.id),
);
refresh();
safe(() => select(producers[0]))();
