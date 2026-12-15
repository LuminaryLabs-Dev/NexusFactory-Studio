import { createFactoryService } from "../../NexusEngine/src/core-domains/factory/services.js";
import {
  encounterSupplies,
  availableOptions,
} from "../../NexusFactory-Kits/src/encounter.js";
const $ = (id) => document.getElementById(id);
let doc, session, state, name;
function install(source, filename) {
  const parsed = JSON.parse(source);
  const supplies = encounterSupplies(parsed.data);
  const engine = createFactoryService((id) =>
    Object.hasOwn(supplies, id) ? supplies[id] : undefined,
  );
  const fresh = engine.openDocument(source);
  session = fresh;
  doc = parsed;
  name = filename;
  $("preview").hidden = false;
  $("beat").replaceChildren(
    ...doc.data.beats.map((b, i) => new Option(i + 1 + " · " + b.site, i)),
  );
  $("bindings").textContent = JSON.stringify(doc.steps, null, 2);
  $("status").textContent =
    filename + " · " + doc.id + " · " + doc.data.beats.length + " scenes";
  inspect();
  reset();
}
function inspect() {
  const b = doc.data.beats[$("beat").selectedIndex];
  $("actor").value = b.actor;
  $("line").value = b.line;
}
function reset() {
  state = { choices: [], memory: {} };
  $("trace").textContent = "";
  render();
}
function render() {
  const index = state.choices.length,
    b = doc.data.beats[index];
  $("current").textContent = b
    ? b.site + " / " + b.actor
    : "Rehearsal complete";
  $("speech").textContent = b?.line ?? "";
  $("actions").replaceChildren();
  const allowed = availableOptions(doc.data.beats, state.choices);
  b?.options.forEach((o, choice) => {
    if (!allowed.includes(choice)) return;
    const el = document.createElement("button");
    el.textContent = o.label;
    el.onclick = async () => {
      const current = session,
        prior = state;
      try {
        const result = await current.produce({
          state,
          choice,
          context: { index, zone: b.zone, allowed },
        });
        if (session !== current || prior !== state) return;
        const replay = await current.fork().reproduce(result.receipt);
        if (replay.receipt.digest !== result.receipt.digest)
          throw Error("Replay mismatch");
        state = result.outputs.state;
        $("trace").textContent =
          state.memory[b.site] + "\nReplay verified · " + result.receipt.digest;
        render();
      } catch (e) {
        $("status").textContent = e.message;
      }
    };
    $("actions").append(el);
  });
}
$("file").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    if (f.size > 2000000) throw Error("File too large");
    install(await f.text(), f.name);
  } catch (e) {
    $("status").textContent = "Rejected " + f.name + " · " + e.message;
  }
};
$("beat").onchange = inspect;
$("reset").onclick = reset;
$("apply").onclick = () => {
  const copy = structuredClone(doc),
    i = $("beat").selectedIndex;
  Object.assign(copy.data.beats[i], {
    actor: $("actor").value,
    line: $("line").value,
  });
  try {
    install(JSON.stringify(copy), name);
    $("beat").selectedIndex = i;
    inspect();
  } catch (e) {
    $("status").textContent = e.message;
  }
};
$("save").onclick = () => {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)]));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
