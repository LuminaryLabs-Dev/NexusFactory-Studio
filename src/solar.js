import * as T from "three";
import { solar, orbits, position } from "kits/solar.js";
import { createSeededRandom } from "kits/foundation/random.js";
import { createFactoryService } from "engine/core-domains/factory/services.js";
const $ = (id) => document.getElementById(id);
const seed = new URL(location.href).searchParams.get("seed") || "42";
$("seed").value = seed;
$("build").onclick = () => {
  const u = new URL(location.href);
  u.searchParams.set("seed", $("seed").value);
  location.href = u;
};
const {
  outputs: { world },
} = await createFactoryService((id) =>
  id === orbits.id ? orbits : solar,
).produce(solar, { seed });
const rand = createSeededRandom(seed);
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(48, 1, 0.01, 30000);
const renderer = new T.WebGLRenderer({ antialias: true });
document.body.prepend(renderer.domElement);
const canvas = renderer.domElement;
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
onresize = resize;
resize();
const V = T.Vector3,
  vec = (...a) => new V(...a),
  tau = 2 * Math.PI,
  clamp = T.MathUtils.clamp,
  smooth = T.MathUtils.smoothstep;
function mesh(parent, geometry, material) {
  const obj = new T.Mesh(geometry, material);
  parent.add(obj);
  return obj;
}
const stars = new T.BufferGeometry(),
  starData = [],
  colors = [];
for (let i = 0; i < 14500; i++) {
  const a = rand() * tau,
    t =
      i < 8000
        ? rand() * 2 - 1
        : clamp(
            0.43 * Math.cos(a) + (rand() + rand() + rand() - 1.5) * 0.24,
            -1,
            1,
          ),
    c = Math.sqrt(1 - t * t);
  starData.push(9600 * c * Math.cos(a), 9600 * t, 9600 * c * Math.sin(a));
  const b = 0.06 + rand() ** 4 * 0.89;
  colors.push(b * 0.83, b * 0.89, b);
}
stars.setAttribute("position", new T.Float32BufferAttribute(starData, 3));
stars.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
const sky = new T.Points(
  stars,
  new T.PointsMaterial({
    sizeAttenuation: false,
    size: 1.3,
    vertexColors: true,
    fog: false,
  }),
);
scene.add(sky);
function texture(draw, size = 256) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d"), size);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
const sun = mesh(
  scene,
  new T.SphereGeometry(55, 80, 48),
  new T.MeshBasicMaterial({ color: 0xffecad }),
);
const halo = new T.Sprite(
  new T.SpriteMaterial({
    map: texture((ctx, s) => {
      const r = s / 2,
        g = ctx.createRadialGradient(r, r, 0, r, r, r);
      for (const [k, v] of [
        [0, "#fff"],
        [0.21, "#fff3c5"],
        [0.26, "#ffb255aa"],
        [0.48, "#ff8b2036"],
        [1, "#ff441100"],
      ])
        g.addColorStop(k, v);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    }),
    blending: T.AdditiveBlending,
    depthWrite: false,
  }),
);
halo.scale.setScalar(500);
scene.add(halo);
const light = new T.DirectionalLight(0xffedce, 2.1);
scene.add(light, light.target, new T.HemisphereLight(0xe0edff, 0x998774, 1.35));
const sphere = new T.SphereGeometry(1, 64, 36);
const planets = world.bodies.map((b, i) => {
  const obj = new T.Group();
  scene.add(obj);
  const ring = mesh(
    scene,
    new T.RingGeometry(b.distance - 0.55, b.distance + 0.55, 256),
    new T.MeshBasicMaterial({
      color: 0x748db7,
      transparent: true,
      opacity: 0.4,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = Math.PI / 2;
  const body = mesh(
    obj,
    sphere,
    new T.MeshStandardMaterial({
      map: texture((ctx, s) => {
        const base = new T.Color(b.color);
        for (let y = 0; y < s; y++) {
          ctx.fillStyle =
            "#" +
            base
              .clone()
              .multiplyScalar(
                0.8 +
                  0.3 * rand() +
                  Math.sin(y * 0.2) * (i === 4 ? 0.34 : 0.09),
              )
              .getHexString();
          ctx.fillRect(0, y, s, 1);
        }
        for (let k = 0; k < 600; k++) {
          ctx.fillStyle = k % 2 ? "#fff1" : "#0001";
          ctx.beginPath();
          ctx.ellipse(
            rand() * s,
            rand() * s,
            rand() * 14,
            rand() * (i >= 4 ? 2 : 9),
            0,
            0,
            tau,
          );
          ctx.fill();
        }
      }),
    }),
  );
  body.scale.setScalar(b.radius);
  if (i === 5)
    for (let k = 0; k < 22; k++) {
      const ring = mesh(
        obj,
        new T.RingGeometry(46 + k, 46.85 + k, 128),
        new T.MeshBasicMaterial({
          color: 0xf3d4a4,
          transparent: true,
          opacity: 0.3 + rand() * 0.6,
          side: T.DoubleSide,
        }),
      );
      ring.rotation.set(1.3, 0.1, 0.3);
    }
  const label = document.createElement("button");
  label.textContent = b.name;
  $("labels").append(label);
  label.onclick = () => focus(i);
  $("planet").add(new Option(b.name, i));
  return { b, obj, body, label, ring };
});
const earth = planets[2],
  moon = mesh(
    earth.obj,
    sphere,
    new T.MeshStandardMaterial({ color: 0xb9b7b1 }),
  );
moon.scale.setScalar(3.7);
const atmosphere = mesh(
  earth.obj,
  new T.SphereGeometry(26.8, 96, 64),
  new T.ShaderMaterial({
    side: T.BackSide,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader:
      "varying float rim;void main(){vec4 p=modelViewMatrix*vec4(position,1.);rim=1.-abs(dot(normalMatrix*normal,normalize(p.xyz)));gl_Position=projectionMatrix*p;}",
    fragmentShader:
      "varying float rim;void main(){gl_FragColor=vec4(.24,.65,1.,pow(rim,2.)*.9);}",
  }),
);
let surfaceData;
const groundGroup = new T.Group();
earth.obj.add(groundGroup);
let total = 0,
  tiles = [],
  anchor = vec(0, 0, 25),
  ready = false;
const worker = new Worker(new URL("./terrain-worker.js", import.meta.url), {
  type: "module",
});
worker.onmessage = ({ data }) => {
  surfaceData = data.ground;
  const { xyz, index, elevation, width, height } = data.ground;
  const geometry = new T.BufferGeometry(),
    color = new Float32Array(xyz.length);
  geometry.setAttribute("position", new T.BufferAttribute(xyz, 3));
  geometry.setIndex(new T.BufferAttribute(index, 1));
  geometry.computeVertexNormals();
  const c = new T.Color(),
    n = new V(),
    v = new V();
  for (let i = 0; i < elevation.length; i++) {
    const h = elevation[i],
      slope = n
        .fromBufferAttribute(geometry.attributes.normal, i)
        .dot(v.fromArray(xyz, 3 * i).normalize());
    c.setHex(
      h < -0.5
        ? 0x10507f
        : h <= 0
          ? 0x2089a2
          : h < 0.065
            ? 0xd2bd84
            : h > 1.65 || Math.abs(v.y) > 0.94
              ? 0xf3f7fa
              : slope < 0.72
                ? 0x827b70
                : h > 1.16
                  ? 0x939379
                  : h > 0.75
                    ? 0x699058
                    : 0x437955,
    );
    c.multiplyScalar(0.89 + 0.18 * rand()).toArray(color, 3 * i);
  }
  geometry.setAttribute("color", new T.BufferAttribute(color, 3));
  mesh(
    groundGroup,
    geometry,
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      flatShading: true,
    }),
  );
  anchor.fromArray(xyz, 3 * ((height / 2) * (width + 1) + width / 2));
  earth.body.visible = false;
  total = data.total;
  for (const values of data.tiles) {
    const buffer = new T.InterleavedBuffer(values, 4),
      g = new T.BufferGeometry();
    g.setAttribute("position", new T.InterleavedBufferAttribute(buffer, 3, 0));
    g.setAttribute("height", new T.InterleavedBufferAttribute(buffer, 1, 3));
    g.computeBoundingSphere();
    const points = new T.Points(g, leaves);
    points.visible = false;
    groundGroup.add(points);
    tiles.push({
      points,
      values,
      center: g.boundingSphere.center,
      r: g.boundingSphere.radius + 0.08,
    });
  }
  ready = true;
  worker.terminate();
};
worker.onerror = (e) => {
  $("stats").textContent = "Terrain unavailable · " + e.message;
};
worker.postMessage({ seed, url: import.meta.resolve("kits/solar.js") });
const leaves = new T.ShaderMaterial({
  uniforms: { scale: { value: 1 }, haze: { value: 0 } },
  vertexShader:
    "attribute float height;uniform float scale;varying float tone;varying float away;void main(){vec4 p=modelViewMatrix*vec4(position+normalize(position)*height*.42,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(height*scale/(-p.z),1.,36.);tone=(height-.022)/.044;away=-p.z;}",
  fragmentShader:
    "varying float tone; varying float away;uniform float haze; void main(){vec2 p=gl_PointCoord;if(abs(p.x-.5)>.16+.28*p.y)discard;gl_FragColor=vec4(mix(vec3(.035,.17,.145)+tone*vec3(.14,.19,.072),vec3(.61,.76,.83),smoothstep(1.,16.,away)*haze),1.);}",
});
const pine = new T.LatheGeometry(
  [
    [0, -0.08],
    [0.025, -0.08],
    [0.025, 0.1],
    [0.24, 0.1],
    [0.12, 0.37],
    [0.196, 0.33],
    [0.088, 0.59],
    [0.142, 0.54],
    [0, 1],
  ].map(([x, y]) => new T.Vector2(x, y)),
  5,
);
const grove = new T.InstancedMesh(
  pine,
  new T.MeshStandardMaterial({ flatShading: true }),
  100000,
);
grove.frustumCulled = false;
grove.count = 0;
groundGroup.add(grove);
const dummy = new T.Object3D(),
  up = vec(0, 1, 0),
  col = new T.Color(),
  frustum = new T.Frustum(),
  matrix = new T.Matrix4(),
  ball = new T.Sphere();
function lod(d, relative) {
  frustum.setFromProjectionMatrix(
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  let count = 0,
    drawn = 0;
  leaves.uniforms.scale.value = canvas.height * 1.16;
  leaves.uniforms.haze.value = 1 - smooth(d, 4, 25);
  // Camera and terrain move in the same orbital frame. Reuse instance buffers
  // while the same near tiles remain active.
  let changed = false,
    nextNear = [];
  for (const tile of tiles) {
    const { center, r, values, points } = tile;
    points.visible = false;
    if (
      d > 230 ||
      !frustum.intersectsSphere(
        ball.set(center.clone().add(earth.obj.position), r),
      )
    )
      continue;
    const dist = relative.distanceTo(center);
    if (d < 9 && dist > 19) continue;
    if (
      dist < 1.65 &&
      count + values.length / 4 <= grove.instanceMatrix.count
    ) {
      if (grove.userData.near?.[nextNear.length] !== tile) changed = true;
      nextNear.push(tile);
      if (!changed) {
        count += values.length / 4;
        continue;
      }
      for (let i = 0; i < values.length; i += 4) {
        const h = values[i + 3];
        dummy.position.fromArray(values, i);
        dummy.quaternion.setFromUnitVectors(
          up,
          dummy.position.clone().normalize(),
        );
        dummy.scale.setScalar(h);
        dummy.updateMatrix();
        grove.setMatrixAt(count, dummy.matrix);
        grove.setColorAt(
          count++,
          col.setHex(0x245a39).multiplyScalar(0.5 + 12 * h),
        );
      }
    } else {
      const amount = Math.ceil(
        values.length / 4 / (d > 53 ? (dist > 85 ? 32 : 8) : 1),
      );
      points.geometry.setDrawRange(0, amount);
      points.visible = true;
      drawn += amount;
    }
  }
  grove.count = count;
  grove.userData.near = nextNear;
  if (changed) grove.instanceMatrix.needsUpdate = true;
  if (changed && grove.instanceColor) grove.instanceColor.needsUpdate = true;
  return [count, drawn];
}
let days = 0,
  paused = false,
  follow = 2,
  d = 2450,
  goal = d,
  yaw = 0,
  pitch = 0,
  last = 0,
  previous = 0;
function select(id, value) {
  goal = value;
  yaw = pitch = 0;
  follow = 2;
  $("planet").value = 2;
  for (const key of ["system", "globe", "canopy", "range", "grove"])
    $(key).classList.toggle("active", id === key);
}
for (const [id, value] of Object.entries({
  system: 2450,
  globe: 82,
  canopy: 47,
  range: 5.6,
  grove: 0.72,
}))
  $(id).onclick = () => select(id, value);
function focus(i) {
  select("globe", planets[i].b.radius * 3.4);
  follow = i;
  $("planet").value = i;
}
$("planet").value = 2;
$("planet").onchange = () => focus(Number($("planet").value));
$("pause").onclick = () => {
  $("pause").textContent = (paused = !paused) ? "Play" : "Pause";
};
function zoom(scale) {
  goal = clamp(
    goal * scale,
    follow === 2 ? 0.32 : planets[follow].b.radius * 0.45,
    4000,
  );
}
canvas.onwheel = (e) => {
  e.preventDefault();
  zoom(Math.exp(clamp(e.deltaY, -200, 200) * 0.0025));
};
const pointers = new Map();
const span = () => {
  const [a, b] = [...pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
};
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, e);
};
canvas.onpointermove = (e) => {
  const old = pointers.get(e.pointerId);
  if (!old) return;
  if (pointers.size === 2) {
    const before = span();
    pointers.set(e.pointerId, e);
    zoom(before / Math.max(1, span()));
  } else {
    yaw -= (e.x - old.x) * 0.006;
    pitch = clamp(pitch + (e.y - old.y) * 0.005, -1.1, 1.1);
    pointers.set(e.pointerId, e);
  }
};
canvas.onpointerup = canvas.onpointercancel = (e) =>
  pointers.delete(e.pointerId);
const fog = new T.FogExp2(0x99bfd8, 0);
function frame(ms) {
  const dt = Math.min(0.25, (ms - last) / 1000);
  last = ms;
  if (!paused) days += dt * Number($("speed").value);
  d += (goal - d) * (1 - Math.exp(-dt * 5));
  if (Math.abs(goal - d) < 0.001) d = goal;
  for (const { obj, b, body, ring } of planets) {
    obj.position.fromArray(position(b, days));
    body.rotation.y = days * 0.3;
    ring.visible = d > 340;
  }
  moon.position.set(Math.sin(days * 0.23) * 49, 6, Math.cos(days * 0.23) * 49);
  const selected = planets[follow],
    isEarth = follow === 2;
  const near = isEarth ? 1 - smooth(d, 8, 44) : 0,
    wide = smooth(d, 210, 1550);
  const target = selected.obj.position.clone().multiplyScalar(1 - wide);
  const local = target.clone().addScaledVector(anchor, near);
  const theta = pitch + 0.54 * wide,
    altitude = clamp(0.52 + pitch, 0.19, 1.42);
  const offset = vec(
    Math.sin(yaw) * Math.cos(theta),
    Math.sin(theta),
    Math.cos(yaw) * Math.cos(theta),
  ).multiplyScalar(d + (1 - wide) * (1 - near) * selected.b.radius);
  if (near) {
    const surface = vec(
      Math.sin(yaw) * Math.cos(altitude),
      -Math.cos(yaw) * Math.cos(altitude),
      Math.sin(altitude),
    ).multiplyScalar(d);
    offset.lerp(surface, near);
  }
  camera.position.copy(local).add(offset);
  if (near && surfaceData) {
    const eye = camera.position.clone().sub(earth.obj.position);
    const { width, height, elevation } = surfaceData;
    const u = (0.5 + Math.atan2(eye.x, eye.z) / tau) * width;
    const v = (0.5 + Math.asin(eye.y / eye.length()) / Math.PI) * height;
    const a = Math.floor(v) * (width + 1) + Math.floor(u);
    const min =
      25.12 +
      Math.max(
        0,
        elevation[a],
        elevation[a + 1],
        elevation[a + width + 1],
        elevation[a + width + 2],
      );
    if (eye.length() < min)
      camera.position.copy(earth.obj.position).add(eye.setLength(min));
  }
  camera.up.set(0, 1 - near, near).normalize();
  camera.near = Math.max(0.001, d * 0.001);
  camera.far = 20000;
  camera.lookAt(local);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  sky.position.copy(camera.position);
  atmosphere.visible = d > 25;
  const eye = camera.position.clone().sub(earth.obj.position);
  light.target.position.copy(earth.obj.position);
  light.position.copy(earth.obj.position).add(
    earth.obj.position
      .clone()
      .negate()
      .normalize()
      .lerp(vec(-0.75, -0.4, 1), near),
  );
  scene.fog = near > 0.05 ? fog : null;
  fog.density = 0.068 * near;
  sky.visible = halo.visible = near < 0.2;
  renderer.setClearColor(
    new T.Color(0x040817).lerp(new T.Color(0x99bfd8), near),
  );
  const [cones, points] = lod(isEarth ? d : 999, eye);
  for (const { label, obj, b } of planets) {
    const screen = obj.position.clone().project(camera);
    label.hidden = d < 460 || screen.z > 1;
    if (!label.hidden) {
      label.style.left = (screen.x * 0.5 + 0.5) * innerWidth + "px";
      label.style.top =
        (0.5 - screen.y * 0.5) * innerHeight +
        (b.radius * innerHeight) / d +
        7 +
        "px";
    }
  }
  if (ms - previous > 180) {
    previous = ms;
    $("title").textContent =
      d > 750
        ? "Solar system"
        : !isEarth
          ? selected.b.name
          : d > 22
            ? "Earth"
            : d > 2
              ? "Alpine range"
              : "Evergreen valley";
    $("eyebrow").textContent =
      "DAY " + days.toFixed(2) + "  /  ILLUSTRATIVE SCALE";
    if (ready)
      $("stats").textContent =
        total.toLocaleString() +
        " trees · " +
        points.toLocaleString() +
        " points · " +
        cones.toLocaleString() +
        " mesh instances";
    canvas.dataset.frame = JSON.stringify({
      ready,
      total,
      cones,
      points,
      days,
      d,
      goal,
      focus: selected.b.name,
    });
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
