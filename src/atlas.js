import * as T from "three";
import {behaviorProducer,behaviorKit} from "kits/frontier.js";
import { createFactoryService } from "engine/core-domains/factory/services.js";
import {
  atlas,
  worldKit,
  planet,
  designs,
  suppliers,
  blueprint,
  ground,
  climate,
  patch,
  pose,
} from "kits/atlas.js";
import {
  grove,
  develop,
  forestProducer,
  treeArtifact,
  treeGLB,
} from "kits/ecology.js";
const $ = (id) => document.getElementById(id);
const assets = new Map();
const forms = createFactoryService((id) => suppliers[Number(id.slice(5))]);
const factory = createFactoryService(
  (id) => ({ atlas, world: worldKit, develop, forest: forestProducer })[id],
);
const renderer = new T.WebGLRenderer({ antialias: true }),
  canvas = renderer.domElement;
document.body.append(canvas);
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(48, 1, 0.05, 3000);
const gl = renderer.getContext(),
  extension = gl.getExtension("WEBGL_debug_renderer_info");
const lite =
  /swiftshader|llvmpipe|software/i.test(
    extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : "",
  ) || innerWidth < 760;
const resize = () => {
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(lite ? 0.68 : 1.5, devicePixelRatio));
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};
resize();
window.addEventListener("resize", resize);
const sun = new T.DirectionalLight(0xfff4dc, 2.45);
sun.position.set(-40, 50, 30);
renderer.shadowMap.enabled = !lite;
renderer.shadowMap.type = T.PCFSoftShadowMap;
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, {
  left: -28,
  right: 28,
  top: 28,
  bottom: -28,
  near: 0.1,
  far: 155,
});
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.normalBias = 0.04;
scene.add(sun.target);
scene.add(new T.HemisphereLight(0xe4fcff, 0xa88ca9, 1.55), sun);
const root = new T.Group();
scene.add(root);
const vec = (...a) => new T.Vector3(...a),
  color = (h, s = 0.56, l = 0.48) => new T.Color().setHSL(h / 360, s, l);
let mode = "map",
  world,
  sim,
  selected = 0,
  book = new Map(),
  playing = true,
  t = 0,
  elapsed = 0,
  busy = false,
  lines = false,
  planting = false;
let distance = 100,
  yaw = 0.32,
  pitch = 0.56,
  target = vec(),
  cell = "",
  animals = [],
  trees = [],
  mapPoints;
const state = () => sim.read();
const notify = (x) => ($("status").textContent = x);
const hints = {
  map: "Select a star or enter a planet number  ·  Drag to orbit  ·  Wheel to zoom",
  orbit: "Drag to rotate  ·  Zoom in to land  ·  Surface to explore",
  land: "WASD or arrows to travel  ·  Drag to look  ·  Select a life form  ·  Grove to inspect",
  lab: "Select a tree  ·  Choose Plant and click open ground  ·  Drag to orbit",
};
const ids = ["light", "water", "wind", "shyness"];
function initial(id) {
  const w = planet(id);
  return { ...grove("atlas/" + id), water: w.water, light: 0.6 + 0.4 * w.heat };
}
function openSim(s) {
  return factory.open(forestProducer).evolving(s);
}
function dispose(group) {
  group.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
    if (o.isInstancedMesh) o.dispose();
  });
  group.clear();
}
const living = new T.Group();
function mesh(g, c, group = root, mat) {
  const m = new T.Mesh(
    g,
    mat ||
      new T.MeshStandardMaterial({
        color: c,
        flatShading: true,
        side: T.DoubleSide,
      }),
  );
  group.add(m);
  return m;
}
function surfaceGeometry(g, sphere = false) {
  const pos = g.attributes.position,
    c = [],
    p = vec();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const x = sphere ? p.x * 93 : p.x,
      z = sphere ? p.z * 93 + p.y * 42 : p.z;
    const y = ground(world, x, z);
    if (sphere) p.multiplyScalar(12 + y * 0.18);
    else p.y = y;
    pos.setXYZ(i, p.x, p.y, p.z);
    const wet = y < -(1 - world.water) * world.relief;
    c.push(
      ...(wet
        ? color(world.hue + 162, 0.63, 0.34)
        : color(world.hue + 12 * y, 0.41, 0.38 + y * 0.025)
      ).toArray(),
    );
  }
  g.setAttribute("color", new T.Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  const o = mesh(
    g,
    0,
    root,
    new T.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      side: T.DoubleSide,
    }),
  );
  o.receiveShadow = true;
  o.userData.ground = true;
  return o;
}
function starfield() {
  const positions = [],
    colors = [];
  for (let i = 0; i < 10000; i++) {
    const w = planet(i),
      r = 6 + Math.sqrt(i) * 0.63,
      a = (i % 5) * 1.257 + r * 0.057 + w.orbit * 0.32;
    positions.push(Math.sin(a) * r, (w.heat - 0.5) * 8, Math.cos(a) * r);
    colors.push(...color(w.hue, 0.83, 0.72).toArray());
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  mapPoints = new T.Points(
    g,
    new T.PointsMaterial({
      vertexColors: true,
      size: 0.92,
      transparent: true,
      opacity: 0.85,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  root.add(mapPoints);
  const center = vec().fromBufferAttribute(g.attributes.position, world.id);
  const marker = mesh(
    new T.TorusGeometry(2, 0.17, 8, 48),
    0,
    root,
    new T.MeshBasicMaterial({ color: 0xbcffcc }),
  );
  marker.position.copy(center);
  marker.userData.marker = true;
}
const shapes = {
  box: () => new T.BoxGeometry(),
  cone: () => new T.ConeGeometry(1, 1, 6),
  stem: () => new T.CylinderGeometry(0.75, 1, 1, 6),
  leaf: () => new T.IcosahedronGeometry(1, 0),
  gem: () => new T.OctahedronGeometry(1),
  cap: () => new T.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2),
  ring: () => new T.TorusGeometry(1, 0.13, 6, 24),
};
const dummy = new T.Object3D(),
  local = new T.Object3D(),
  matrix = new T.Matrix4();
function place(batch) {
  for (const [i, { item, part }] of batch.entries.entries()) {
    const p = pose(world, item, t);
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.yaw, 0);
    dummy.scale.setScalar(p.size);
    dummy.updateMatrix();
    batch.obj.setMatrixAt(i, matrix.multiplyMatrices(dummy.matrix, part));
  }
  batch.obj.instanceMatrix.needsUpdate = true;
}
function terrain() {
  const i = Math.round(target.x / 40),
    j = Math.round(target.z / 40);
  if (cell === i + "/" + j) return;
  cell = i + "/" + j;
  dispose(root);
  animals = [];
  const g = new T.PlaneGeometry(240, 240, lite ? 64 : 116, lite ? 64 : 116);
  g.rotateX(-Math.PI / 2);
  g.translate(40 * i, 0, 40 * j);
  surfaceGeometry(g);
  const cache = new Map(),
    batches = new Map(),
    templates = new Map();
  for (let u = i - 2; u <= i + 2; u++)
    for (let v = j - 2; v <= j + 2; v++)
      for (const item of patch(world, u, v, cache)) {
        const d = designs[item.id],
          animated = d.role === "consumer";
        if (!templates.has(item.id))
          templates.set(item.id, assets.get(item.id));
        const far = Math.max(Math.abs(u - i), Math.abs(v - j)) > (lite ? 0 : 1);
        for (const part of far
          ? [
              {
                type: "leaf",
                x: 0,
                y: d.height * 0.45,
                z: 0,
                a: d.reach * 0.66,
                b: d.height * 0.6,
                c: d.reach * 0.66,
                yaw: 0,
                lean: 0,
                tint: 0,
              },
            ]
          : templates.get(item.id)) {
          const key = part.type + animated;
          if (!batches.has(key))
            batches.set(key, { type: part.type, entries: [], animated });
          local.position.set(part.x, part.y, part.z);
          local.scale.set(part.a, part.b, part.c);
          local.rotation.set(part.lean, part.yaw, 0, "YXZ");
          local.updateMatrix();
          batches.get(key).entries.push({
            item,
            part: local.matrix.clone(),
            c: color(d.hue + part.tint, 0.64, 0.57),
          });
        }
      }
  for (const b of batches.values()) {
    b.obj = new T.InstancedMesh(
      shapes[b.type](),
      new T.MeshStandardMaterial({ flatShading: true, side: T.DoubleSide }),
      b.entries.length,
    );
    b.obj.castShadow = true;
    b.obj.frustumCulled = false;
    b.obj.userData.items = b.entries.map((e) => e.item);
    b.entries.forEach((e, k) => b.obj.setColorAt(k, e.c));
    root.add(b.obj);
    place(b);
    if (b.animated) animals.push(b);
  }
  root.add(living);
  drawTrees();
}
function drawTrees() {
  if (mode !== "lab" && mode !== "land") return;
  dispose(living);
  const s = state();
  trees = s.trees;
  if (!trees.some((a) => a.id === selected)) selected = trees[0]?.id;
  for (const tree of trees) {
    const group = new T.Group();
    group.position.set(
      tree.x,
      mode === "land" ? ground(world, tree.x, tree.z) : 0,
      tree.z,
    );
    living.add(group);
    if (lines) {
      for (const a of tree.branches) {
        const g = new T.BufferGeometry().setFromPoints(
          a.points.map((p) => vec(...p)),
        );
        const l = new T.Line(
          g,
          new T.LineBasicMaterial({ color: a.active ? 0xeaff8b : 0xdf6752 }),
        );
        group.add(l);
        mesh(new T.SphereGeometry(0.105, 6, 4), 0xffb238, group).position.copy(
          vec(...a.points.at(-1)),
        );
      }
    } else
      for (const part of treeArtifact(tree).meshes) {
        const g = new T.BufferGeometry();
        g.setAttribute(
          "position",
          new T.Float32BufferAttribute(part.positions, 3),
        );
        g.setIndex(part.indices);
        g.computeVertexNormals();
        const leaf = part.material === "leaf";
        const o = mesh(
          g,
          leaf
            ? color(
                world.hue + tree.species * 64,
                0.62,
                0.48 + tree.energy * 0.09,
              )
            : 0x754439,
          group,
        );
        o.castShadow = true;
        o.userData.tree = tree.id;
      }
    if (tree.id === selected) {
      const circle = mesh(
        new T.RingGeometry(0.84, 0.91, 48),
        0,
        group,
        new T.MeshBasicMaterial({ color: 0xeaffba, side: T.DoubleSide }),
      );
      circle.rotation.x = -Math.PI / 2;
      circle.position.y = 0.06;
    }
  }
}
function panel() {
  const s = state(),
    a = s.trees.find((o) => o.id === selected);
  $("name").textContent = world.name;
  $("number").value = world.id + 1;
  $("forms").textContent = world.designs
    .map((i) => designs[i].name)
    .join(" · ");
  $("info").textContent =
    "Year " +
    s.time +
    "  /  " +
    s.trees.length +
    " grove trees · " +
    Math.round(world.food) +
    " forage · " +
    Math.round(world.herd) +
    " grazers";
  $("detail").textContent = a
    ? "Tree " +
      a.id +
      " · " +
      a.age +
      " years · " +
      a.branches.length +
      " axes · " +
      Math.round(100 * a.energy) +
      "% energy"
    : "No tree selected";
  ids.forEach((id) => ($(id).value = s[id]));
}
function view(next) {
  mode = next;
  planting = false;
  cell = "";
  dispose(root);
  animals = [];
  target.set(0, 0, 0);
  yaw = 0.36;
  pitch = 0.44;
  for (const id of Object.keys(hints))
    $(id).classList.toggle("on", mode === id);
  scene.background = new T.Color(0x030913);
  scene.fog = null;
  if (mode === "map") {
    distance = 136;
    pitch = 0.96;
    starfield();
  }
  if (mode === "orbit") {
    distance = 39;
    surfaceGeometry(new T.SphereGeometry(1, 128, 92), true);
    const ring = mesh(
      new T.RingGeometry(16, 19, 120),
      0,
      root,
      new T.MeshBasicMaterial({
        color: color(world.hue),
        transparent: true,
        opacity: 0.3,
        side: T.DoubleSide,
      }),
    );
    ring.rotation.x = 1.34;
  }
  if (mode === "land") {
    scene.background = color(world.hue + 42, 0.39, 0.77);
    scene.fog = new T.Fog(scene.background, 32, 91);
    distance = 24;
    target.y = 3;
    terrain();
  }
  if (mode === "lab") {
    distance = 21;
    target.y = 4;
    scene.background = new T.Color(0x112a34);
    const floor = mesh(new T.CircleGeometry(65, 96), 0x224448);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.userData.ground = true;
    const grid = new T.GridHelper(90, 90, 0x548189, 0x315357);
    grid.position.y = 0.01;
    root.add(grid, living);
    drawTrees();
  }
  panel();
  notify(hints[mode]);
}
const history = () => book.get(world.id);
function play(value) {
  playing = value;
  $("play").textContent = playing ? "Pause" : "Play";
}
async function advance(event = {}) {
  if (busy) return;
  busy = true;
  try {
    if (state().time + (event.steps ?? 1) > 4096) {
      play(false);
      notify("Year limit reached · save or reset this grove");
      return;
    }
    const r = await sim.step({ event });
    const h = history();
    h.events.push(event);
    if (Object.keys(event).length)
      notify("Updated · year " + r.outputs.state.time);
    h.digest = r.receipt.digest;
    world = climate(world, event.steps ?? 1);
    if (mode === "land") cell = "";
    else drawTrees();
    panel();
  } finally {
    busy = false;
  }
}
async function reconstruct(id, h) {
  const { outputs } = await factory.produce(atlas, { id });
  const session = openSim(initial(id));
  let digest;
  let year = 0;
  for (const event of h.events) {
    year += event.steps ?? 1;
    if (year > 4096) throw Error("Year limit exceeded");
    digest = (await session.step({ event })).receipt.digest;
  }
  if (h.digest && digest !== h.digest) throw Error("Replay mismatch");
  return [session, climate(outputs.world, session.read().time), digest];
}
async function visit(id, next = "orbit") {
  if (busy) return;
  busy = true;
  try {
    const h = book.get(id) || { events: [{ steps: 18 }] };
    const [session, w, digest] = await reconstruct(id, h);
    for (const key of w.designs)
      if (!assets.has(key))
        assets.set(
          key,
          (await forms.produce(blueprint(key), { age: 1 })).outputs.parts,
        );
    sim = session;
    world = w;
    resetActors();
    h.digest = digest;
    book.set(id, h);
    selected = 0;
    t = state().time;
    view(next);
  } finally {
    busy = false;
  }
}
const save = () =>
  JSON.stringify({ version: "atlas-1", id: world.id, book: [...book] });
async function restore(data) {
  const a = JSON.parse(data);
  if (
    a.version !== "atlas-1" ||
    !Array.isArray(a.book) ||
    a.book.length > 10000
  )
    throw Error("Unsupported save");
  const staged = new Map(a.book);
  if (!staged.has(a.id) || staged.size !== a.book.length)
    throw Error("Invalid addresses");
  play(false);
  for (const [id, h] of staged) {
    if (!h.digest || !h.events.length || h.events.length > 4096)
      throw Error("Missing proof");
    await reconstruct(id, h);
  }
  book = staged;
  await visit(a.id, "lab");
  notify("Replayed and verified " + book.size + " worlds");
}
function download(name, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
const safe = (f) => async (e) => {
  try {
    await f(e);
  } catch (err) {
    notify(err.message);
    play(false);
  }
};
const actions = {
  map: () => view("map"),
  orbit: () => view("orbit"),
  land: () => view("land"),
  lab: () => view("lab"),
  home: () => view(mode),
  go: () => visit(Number($("number").value) - 1),
  prev: () => visit((world.id + 9999) % 10000),
  next: () => visit((world.id + 1) % 10000),
  play: () => play(!playing),
  step: () => {
    play(false);
    return advance();
  },
  jump: () => {
    play(false);
    return advance({ steps: 10 });
  },
  reset: () => {
    play(false);
    book.set(world.id, { events: [{ steps: 1 }] });
    return visit(world.id, "lab");
  },
  cut: () => {
    play(false);
    return advance({ remove: selected });
  },
  inspect: () => {
    lines = !lines;
    view("lab");
    $("inspect").classList.toggle("on", lines);
  },
  plant: () => {
    view("lab");
    planting = true;
    notify("Click ground at least 4 units from each trunk");
  },
  save: () => {
    localStorage.setItem("nexusfactory.atlas", save());
    notify("Saved locally");
  },
  load: () => restore(localStorage.getItem("nexusfactory.atlas")),
  json: () => download("atlas.json", save(), "application/json"),
  glb: () =>
    download(
      "living-tree.glb",
      treeGLB(trees.find((o) => o.id === selected) || state().trees[0]),
      "model/gltf-binary",
    ),
  zoom: () => zoom(0.76),
  out: () => zoom(1.32),
  toggle: () => {
    const panel = document.querySelector("aside");
    panel.hidden = !panel.hidden;
  },
};
for (const [id, fn] of Object.entries(actions)) $(id).onclick = safe(fn);
for (const key of ids)
  $(key).onchange = safe(() => advance({ [key]: Number($(key).value) }));
$("file").onchange = safe(async (e) => restore(await e.target.files[0].text()));
function zoom(scale) {
  distance = Math.min(220, Math.max(2, distance * scale));
  if (mode === "map" && distance < 24) {
    view("orbit");
    return;
  }
  if (mode === "orbit" && distance < 18) view("land");
  if (mode === "land" && distance > 61) view("orbit");
  if (mode === "orbit" && distance > 105) view("map");
}
canvas.onwheel = (e) => zoom(Math.exp(Math.sign(e.deltaY) * 0.13));
let drag;
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  drag = [e.clientX, e.clientY, yaw, pitch];
};
canvas.onpointermove = (e) => {
  if (drag) {
    yaw = drag[2] - (e.clientX - drag[0]) * 0.006;
    pitch = Math.max(
      0.045,
      Math.min(1.53, drag[3] + (e.clientY - drag[1]) * 0.006),
    );
  }
};
canvas.onpointercancel = () => (drag = null);
canvas.onpointerup = safe(async (e) => {
  const start = drag;
  drag = null;
  if (!start || Math.hypot(start[0] - e.clientX, start[1] - e.clientY) > 5)
    return;
  const ray = new T.Raycaster();
  ray.params.Points.threshold = 0.82;
  ray.setFromCamera(
    {
      x: (e.clientX / innerWidth) * 2 - 1,
      y: 1 - (e.clientY / innerHeight) * 2,
    },
    camera,
  );
  for (const hit of ray.intersectObject(root, true)) {
    const o = hit.object;
    if (mode === "map" && o === mapPoints) return visit(hit.index);
    if (planting && o.userData.ground) {
      planting = false;
      const n = state().next;
      await advance({
        plant: [hit.point.x, hit.point.z, $("species").selectedIndex],
      });
      if (n === state().next) notify("Site occupied or grove full");
      else {
        selected = n;
        drawTrees();
        panel();
        notify("Planted tree " + n);
      }
      return;
    }
    if (o.userData.tree !== undefined) {
      selected = o.userData.tree;
      drawTrees();
      panel();
      return;
    }
    if (o.userData.items) {
      const a = o.userData.items[hit.instanceId];
      notify(designs[a.id].name + " · " + a.key + " · " + designs[a.id].role);
      return;
    }
  }
});
const keys = new Set();
window.onkeydown = (e) => {
  if (e.target.tagName !== "INPUT") keys.add(e.key.toLowerCase());
};
window.onkeyup = (e) => keys.delete(e.key.toLowerCase());
window.onblur = () => keys.clear();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.15, (now - last) / 1000);
  last = now;
  if (playing) {
    const delta = dt * Number($("speed").value);
    t += delta;
    if (mode === "land" || mode === "lab") {
      elapsed += delta;
      if (elapsed >= 1 && !busy) {
        elapsed = 0;
        safe(() => advance())();
      }
    } else yaw += delta * 0.035;
  }
  if (mode === "land") {
    const x =
      Number(keys.has("d") || keys.has("arrowright")) -
      Number(keys.has("a") || keys.has("arrowleft"));
    const z =
      Number(keys.has("s") || keys.has("arrowdown")) -
      Number(keys.has("w") || keys.has("arrowup"));
    target.x += dt * 14 * (x * Math.cos(yaw) + z * Math.sin(yaw));
    target.z += dt * 14 * (z * Math.cos(yaw) - x * Math.sin(yaw));
    target.y = ground(world, target.x, target.z) + 2;
    terrain();
    if (playing) animals.forEach(place);
  }
  const r = distance * Math.cos(pitch);
  camera.position
    .set(r * Math.sin(yaw), distance * Math.sin(pitch), r * Math.cos(yaw))
    .add(target);
  if (mode === "land")
    camera.position.y = Math.max(
      camera.position.y,
      ground(world, camera.position.x, camera.position.z) + 1.7,
    );
  sun.castShadow = mode === "land" || mode === "lab";
  sun.target.position.copy(target);
  sun.position.copy(target).add(vec(-40, 50, 30));
  camera.lookAt(target);
  camera.setViewOffset(
    innerWidth,
    innerHeight,
    innerWidth > 960 ? 120 : 0,
    0,
    innerWidth,
    innerHeight,
  );
  if (mode === "map") root.children[1].quaternion.copy(camera.quaternion);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
const behavior = createFactoryService(id=>id===behaviorKit.id?behaviorKit:undefined).open(behaviorProducer);
const cast = ["grazer","hunter","warden","keeper"];
let sessions, epoch=0;
function resetActors(){
  ++epoch;
  sessions=cast.map(()=>behavior.fork().evolving({}));
  $("actors").textContent="Step to compare a grazer, hunter, warden and keeper.";
}
$("forget").onclick=resetActors;
$("think").onclick=async()=>{
  const local=epoch, range=Number($("distance").value),permit=$("permit").checked;
  $("think").disabled=true;
  try{
    const decisions=await Promise.all(sessions.map((session,i)=>session.step({role:cast[i],sense:{range,permit}})));
    if(epoch!==local)return;
    $("actors").textContent=range+" m · "+decisions.map(({outputs:{state}},i)=>cast[i]+" → "+state.action+" ("+state.condition+")").join(" · ");
  }catch(e){resetActors();notify(e.message)}
  finally{$("think").disabled=false}
};
async function start() {
  await visit(0, "map");
  requestAnimationFrame(frame);
}
start().catch((err) => notify(err.message));
