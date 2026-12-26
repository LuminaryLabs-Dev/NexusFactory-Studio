const stories = {
  mills:
    "The outer points of the layout pick secondary mill sites. A minimum spanning tree links farmsteads with lanes, and a noise field sets the height of the flower beds.",
  spores:
    "The convex hull separates the largest mushrooms from the smaller clusters. The same height field holds the stems and the ground cover against the rolling forest floor.",
  dune: "Four of the twelve points become walled districts. The links guide caravan routes across the dunes, while a separate basin shapes the ground beneath the oasis.",
  fjord:
    "Each point becomes a cluster of cabins. The links trace boardwalks, and the height field shapes the shore and the forest at the foot of the mountains.",
  reef: "Each point grows a colony of branching corals. The links become submerged ridges and the same seabed function sets the roots of the surrounding sea grass.",
  vault:
    "The height field sets each stone and pillar on the broken floor. The twelve points mark garden beds. Each arch follows the heights of both neighboring capitals.",
  frost:
    "The points place expedition tents on the ice. The links mark survey routes, and a shared elevation function positions ice plates and crystals.",
  shrine:
    "The points place maple groves around the water. Stone paths follow the links, with a clearing left for the pond and its arched bridge.",
  transit:
    "The point coordinates place landmark towers along the skyline. The links guide elevated connectors. The train runs on a separate sloped viaduct.",
  orbit:
    "The generator projects the points out toward an orbital ring. The height field offsets the docks and the links become luminous transfer routes.",
};
const worlds = [
  [
    "mills",
    "Windward Vale",
    "Farmland",
    "Canvas sails turn above a stream that divides the fields from the woods.",
    4948,
  ],
  [
    "spores",
    "Lantern Grove",
    "Fungal forest",
    "Rows of luminous beads trace the edges of the caps, lighting the forest floor.",
    4865,
  ],
  [
    "dune",
    "The Ochre Gate",
    "Desert stronghold",
    "A path through the palms leads to a walled settlement of sunbaked towers.",
    4284,
  ],
  [
    "fjord",
    "Ember Sound",
    "Northern coast",
    "Across the inlet, a line of red cabins catches the last light on the snow.",
    4201,
  ],
  [
    "reef",
    "Tidal Lace",
    "Coral shelf",
    "A school of fish follows the rise and fall of the reef.",
    4367,
  ],
  [
    "vault",
    "The Sunken Choir",
    "Cloister ruins",
    "Vines wind around the pillars of an open nave where the roof has fallen away.",
    4699,
  ],
  [
    "frost",
    "The Blue Reliquary",
    "Polar expedition",
    "Bright tents mark the survey route between spires of blue ice.",
    4782,
  ],
  [
    "shrine",
    "Maple Crossing",
    "Autumn garden",
    "A garden path winds between maples and a waterside pavilion.",
    4533,
  ],
  [
    "transit",
    "After Midnight",
    "Urban railway",
    "An elevated train crosses a canyon of illuminated towers.",
    4450,
  ],
  [
    "orbit",
    "Far Meridian",
    "Orbital habitat",
    "A chain of solar arrays marks the edge of a station above a distant planet.",
    4616,
  ],
];
let api,
  local = false,
  revision = 0,
  result,
  imageURL,
  recipeURL;
const $ = (s) => document.querySelector(s),
  pad = (n) => String(n + 1).padStart(2, "0"),
  dialog = $("dialog");
let index = 0;
function select(i, scroll = false) {
  index = (i + worlds.length) % worlds.length;
  const [id, name, zone, caption, seed] = worlds[index];
  $("#view").src =
    $("dialog img").src =
    $("#download").href =
      "images/" + id + ".webp";
  $("#view").alt = $("dialog img").alt = caption;
  reset();
  $("#category").textContent = pad(index) + " / 10   ·   " + zone;
  $("h1").textContent = name;
  $("p").textContent = caption;
  const story = stories[id];
  $("#story").textContent = story;
  $("#seed").textContent = "Seed " + seed + "   ·   1600 × 900";
  Array.from($("#grid").children).forEach((b, j) =>
    b.setAttribute("aria-current", String(index === j)),
  );
  history.replaceState(null, "", "#" + id);
  if (scroll) {
    window.scrollTo(0, 0);
    $("#open").focus({ preventScroll: true });
  }
}
worlds.forEach(([id, name], i) => {
  const b = document.createElement("button");
  b.innerHTML =
    '<img src="images/' +
    id +
    '.webp" alt=""><span>' +
    pad(i) +
    "</span>" +
    name;
  b.onclick = () => select(i, true);
  $("#grid").append(b);
});
$("#next").onclick = () => select(index + 1);
$("#prev").onclick = () => select(index - 1);
$("#open").onclick = () => dialog.showModal();
dialog.onclick = () => dialog.close();
document.onkeydown = (e) => {
  if (e.target.tagName === "INPUT") return;
  if (e.key === "ArrowLeft") select(index - 1);
  if (e.key === "ArrowRight") select(index + 1);
};
function route() {
  let n = worlds.findIndex((d) => d[0] === location.hash.slice(1));
  if (n >= 0) select(n);
}
window.onhashchange = route;
if (worlds.some((d) => d[0] === location.hash.slice(1))) route();
else select(0);

function paint({ field, points: pts, tree }) {
  const x = (i) => pts[i][0] * 300,
    y = (i) => pts[i][1] * 170;
  $("#graph").innerHTML =
    tree
      .map(
        ([a, b]) =>
          `<line x1="${x(a)}" y1="${y(a)}" x2="${x(b)}" y2="${y(b)}" stroke="#869c85" stroke-width="2"/>`,
      )
      .join("") +
    pts
      .map((_, i) => `<circle cx="${x(i)}" cy="${y(i)}" r="4" fill="#deff89"/>`)
      .join("");
  const ctx = $("canvas").getContext("2d");
  field.forEach((v, i) => {
    const l = Math.max(0, Math.min(100, Math.round(15 + v * 55)));
    ctx.fillStyle = "hsl(175 35% " + l + "%)";
    ctx.fillRect((i % 77) * 8, Math.floor(i / 77) * 8, 8, 8);
  });
  ctx.strokeStyle = "#deff89";
  ctx.lineWidth = 2;
  for (const [a, b] of tree) {
    ctx.beginPath();
    ctx.moveTo((x(a) * 616) / 300, (y(a) * 376) / 170);
    ctx.lineTo((x(b) * 616) / 300, (y(b) * 376) / 170);
    ctx.stroke();
  }
  ctx.fillStyle = "#fff";
  pts.forEach(([u, v]) => {
    ctx.beginPath();
    ctx.arc(u * 616, v * 376, 5, 0, Math.PI * 2);
    ctx.fill();
  });
}
function request() {
  return {
    kitId: "factory-environment-" + worlds[index][0],
    seed: $("#number").valueAsNumber,
    params: {
      spread: $("#spread").valueAsNumber,
      relief: $("#relief").valueAsNumber,
    },
  };
}
function clear() {
  revision++;
  result = null;
  $("#preview").hidden = true;
  URL.revokeObjectURL(imageURL);
  URL.revokeObjectURL(recipeURL);
  $("#recipe").removeAttribute("href");
  $("#graph").replaceChildren();
  $("canvas").getContext("2d").clearRect(0, 0, 616, 376);
  $("#glb").disabled = $("#json").disabled = true;
  $("#blender").hidden = true;
  $("#status").textContent = "Apply changes to generate this layout.";
}
function reset() {
  $("#number").value = worlds[index][4];
  $("#spread").value = $("#relief").value = 1;
  clear();
  if (api) generate();
}
function blob(data, type) {
  return URL.createObjectURL(new Blob([data], { type }));
}
function save(url, name) {
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
async function generate() {
  clear();
  const token = revision;
  if (!api) {
    $("#status").textContent =
      "Kits unavailable. Check your connection or run the local server.";
    return;
  }
  try {
    const q = request();
    const next = await api.invoke("generate", q);
    if (token !== revision) return;
    if (!next.valid) throw Error("Layout validation failed");
    result = next;
    const data = result.artifact.metadata.layout;
    paint(data);
    $("#recipe").href = recipeURL = blob(
      JSON.stringify({ request: q, digest: result.digest }, null, 2),
      "application/json",
    );
    $("#recipe").download = worlds[index][0] + "-" + q.seed + ".json";
    $("#status").textContent =
      "Seed " +
      q.seed +
      " · " +
      data.points.length +
      " anchors · " +
      data.tree.length +
      " links · Validated layout";
    $("#glb").disabled = $("#json").disabled = false;
    $("#blender").hidden = !local;
  } catch (e) {
    if (token === revision) $("#status").textContent = e.message;
  }
}
$("#controls").oninput = clear;
$("#controls").onsubmit = (e) => {
  e.preventDefault();
  generate();
};
$("#reset").onclick = reset;
$("#json").onclick = () =>
  save(
    blob(JSON.stringify(result.artifact.metadata.layout), "application/json"),
    worlds[index][0] + "-layout.json",
  );
$("#glb").onclick = async () => {
  const token = revision;
  try {
    const glb = await api.invoke("export", {
      request: result.request,
      format: "glb",
    });
    if (token === revision)
      save(blob(glb, "model/gltf-binary"), worlds[index][0] + "-layout.glb");
  } catch (e) {
    if (token === revision) $("#status").textContent = e.message;
  }
};
for (const button of document.querySelectorAll("[data-mode]"))
  button.onclick = async () => {
    const token = revision,
      mode = button.dataset.mode,
      id = worlds[index][0],
      q = result.request;
    $("#status").textContent = "Building " + id + " in Blender…";
    try {
      const response = await fetch("/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, mode, seed: q.seed, ...q.params }),
      });
      if (!response.ok) throw Error(await response.text());
      const body = await response.blob();
      if (token !== revision) return;
      const url = URL.createObjectURL(body);
      if (mode === "preview") {
        URL.revokeObjectURL(imageURL);
        $("#preview").src = imageURL = url;
        $("#preview").hidden = false;
      } else
        save(url, id + "-" + q.seed + (mode === "blend" ? ".blend" : ".png"));
      $("#status").textContent =
        "Blender " + mode + " complete · Seed " + q.seed;
    } catch (e) {
      if (token === revision) $("#status").textContent = e.message;
    }
  };
try {
  $("#status").textContent = "Loading Kits…";
  if (document.querySelector('meta[name="local-renderer"]')&&["localhost", "127.0.0.1"].includes(location.hostname))
    local = (await fetch("/kits/registry.json")).ok;
  const base = local
    ? "/kits/"
    : new URL("../library/",import.meta.url).href;
  const sdk = await import(base + "src/api/index.js");
  const entries = await sdk.invoke("discover", {
    query: "factory-environment-",
  });
  if (!worlds.every(([id]) => entries.some((x) => x.environment?.id === id)))
    throw Error("Update Kits to load all ten environments");
  api = sdk;
  $("#hint").hidden = local;
  await generate();
} catch (e) {
  $("#status").textContent = "Reference gallery only. " + e.message;
}
