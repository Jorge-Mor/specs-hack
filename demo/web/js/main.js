import * as THREE from "three";
import { RoomEnvironment } from "../vendor/three/addons/RoomEnvironment.js";
import { PAINTING, DRESS_IN_PAINTING, portraitTexture, plaqueTexture } from "./art.js";
import { Dress, loadDressTextures } from "./dress.js";
import { LabelPanel, PANEL_SIZE } from "./label.js";
import { Rehearsal } from "./rehearsal.js";
import { restPeel, smoothstep } from "./shape.js";
import * as api from "./api.js";
import * as sound from "./sound.js";

// ── Layout (metres; the wearer stands at the origin, eyes at 1.6 m) ─────────
const EYE = new THREE.Vector3(0, 1.6, 0);
const PAINT_CENTER = new THREE.Vector3(0, 1.5, -1.8);
const PAINT_POSE = {
  pos: new THREE.Vector3(PAINT_CENTER.x + DRESS_IN_PAINTING.x, PAINT_CENTER.y + DRESS_IN_PAINTING.y, PAINT_CENTER.z + 0.006),
  scale: DRESS_IN_PAINTING.scale,
};
// Where the garment hangs once pulled out: beside the painting, so the empty
// patch stays in view. A floor-length gown at life size overflows a narrow
// field of view, so it comes out ~1 m tall, ~1.5 m away.
const HELD_POSE = { pos: new THREE.Vector3(-0.5, 1.92, -1.5), scale: 1.0 };
const PEEL_DISTANCE = 0.2; // metres of pull before the brushstroke tears free
const HINT_AFTER = 25; // seconds

// Layers: 0 = the real room, 1 = light the Lens adds.
const REAL = 0;
const VIRTUAL = 1;

// ── Renderer, scene, camera ─────────────────────────────────────────────────
const canvas = document.getElementById("scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
// Neutral keeps base colours intact, so the painted dress (emissive) and the
// portrait (unlit) match exactly while the dress is still paint.
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const ROOM_COLOR = new THREE.Color(0x1d1a17);
scene.background = ROOM_COLOR;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 50);
camera.position.copy(EYE);
camera.lookAt(0, 1.45, -1.8);
camera.layers.enableAll();

function setLayer(obj, layer) {
  obj.traverse((o) => o.layers.set(layer));
}

const lights = [
  new THREE.HemisphereLight(0xfff4e6, 0x3a3040, 0.9),
  (() => {
    const d = new THREE.DirectionalLight(0xfff0dc, 2.0);
    d.position.set(-1.5, 3.2, 1.2);
    return d;
  })(),
  (() => {
    const s = new THREE.SpotLight(0xffe2b8, 6, 6, 0.42, 0.6, 1.5);
    s.position.set(0, 3.1, -0.6);
    s.target.position.copy(PAINT_CENTER);
    return s;
  })(),
];
for (const l of lights) {
  l.layers.enableAll();
  scene.add(l);
  if (l.target) scene.add(l.target);
}

// The room: a gallery wall and floor.
const room = new THREE.Group();
const wall = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), new THREE.MeshStandardMaterial({ color: 0x4a443d, roughness: 0.95 }));
wall.position.set(0, 2.5, PAINT_CENTER.z - 0.04);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ color: 0x2b2420, roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2;
room.add(wall, floor);
setLayer(room, REAL);
scene.add(room);

// The portrait, its frame and plaque.
const painting = new THREE.Group();
let patchStyle = "linen";
const textures = await loadDressTextures();
const paintingTex = new THREE.CanvasTexture(portraitTexture({ dressImage: textures.front.image, patch: patchStyle }));
paintingTex.colorSpace = THREE.SRGBColorSpace;
paintingTex.anisotropy = 8;
const canvasMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(PAINTING.width, PAINTING.height),
  new THREE.MeshBasicMaterial({ map: paintingTex }),
);
canvasMesh.position.copy(PAINT_CENTER);
painting.add(canvasMesh);
{
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x8f6f3e, metalness: 0.6, roughness: 0.4 });
  const t = 0.07;
  const d = 0.05;
  const { width: pw, height: ph } = PAINTING;
  for (const [w, h, x, y] of [
    [pw + 2 * t, t, 0, ph / 2 + t / 2],
    [pw + 2 * t, t, 0, -ph / 2 - t / 2],
    [t, ph, -pw / 2 - t / 2, 0],
    [t, ph, pw / 2 + t / 2, 0],
  ]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), frameMat);
    bar.position.set(PAINT_CENTER.x + x, PAINT_CENTER.y + y, PAINT_CENTER.z + d / 2 - 0.01);
    painting.add(bar);
  }
  const plaqueTex = new THREE.CanvasTexture(plaqueTexture());
  plaqueTex.colorSpace = THREE.SRGBColorSpace;
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.07), new THREE.MeshStandardMaterial({ map: plaqueTex, metalness: 0.5, roughness: 0.4 }));
  plaque.position.set(PAINT_CENTER.x, PAINT_CENTER.y - PAINTING.height / 2 - 0.16, PAINT_CENTER.z + 0.005);
  painting.add(plaque);
}
scene.add(painting);

const dress = new Dress(textures);
dress.group.position.copy(PAINT_POSE.pos);
dress.group.scale.setScalar(PAINT_POSE.scale);
setLayer(dress.group, VIRTUAL);
scene.add(dress.group);

// ── HUD ─────────────────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const statusEl = $("status");
const scenarioEl = $("opt-scenario");
const rehearsal = new Rehearsal($("log"), $("wearer"));
const log = (type, data, opts) => rehearsal.log(type, data, opts);

const panel = new LabelPanel({ getScenario: () => scenarioEl.value, onEvent: (t, d) => log(t, d), sound });
setLayer(panel.group, VIRTUAL);
scene.add(panel.group);

function setStatus(text, error = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle("error", error);
}

async function loadProduct() {
  try {
    const data = await api.fetchProduct();
    panel.setProduct(data);
    const c = data.checkout;
    scenarioEl.replaceChildren();
    for (const s of [...c.scenarios, { id: "offline", label: "Network down (client side)" }]) {
      const o = document.createElement("option");
      o.value = s.id === "success" ? "" : s.id;
      o.textContent = s.label;
      scenarioEl.append(o);
    }
    $("checkout-mode").textContent = `Checkout: ${c.label}`;
    setStatus(`Checkout · ${c.label}`);
  } catch (err) {
    panel.setProduct(null, err);
    setStatus("Demo server not reachable: start it with `go run .` in demo/", true);
  }
}
loadProduct();

function togglePanel(btn, el) {
  el.hidden = !el.hidden;
  btn.setAttribute("aria-expanded", String(!el.hidden));
}
$("btn-lab").onclick = () => togglePanel($("btn-lab"), $("lab"));
$("btn-rehearsal").onclick = () => togglePanel($("btn-rehearsal"), $("rehearsal"));
$("btn-reset").onclick = () => reset();
$("btn-new-wearer").onclick = () => {
  $("wearer").value = "";
  rehearsal.newSession();
  reset({ logIt: false });
  $("wearer").focus();
};

// ── SPECS optics simulation ─────────────────────────────────────────────────
// Real layer renders normally; the virtual layer renders to a target and is
// added on top, the way an additive see-through display mixes light.
let optics = false;
const virtualTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
const compositeScene = new THREE.Scene();
const compositeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
compositeScene.add(
  new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.MeshBasicMaterial({ map: virtualTarget.texture, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true }),
  ),
);

function setPaintingMode(mode) {
  setLayer(painting, mode === "print" ? REAL : VIRTUAL);
}
setPaintingMode("virtual");

function setPatch(style) {
  patchStyle = style;
  paintingTex.image = portraitTexture({ dressImage: textures.front.image, patch: style });
  paintingTex.needsUpdate = true;
}

$("opt-optics").onchange = (e) => (optics = e.target.checked);
for (const r of document.querySelectorAll('input[name="painting"]')) r.onchange = (e) => setPaintingMode(e.target.value);
for (const r of document.querySelectorAll('input[name="patch"]')) r.onchange = (e) => setPatch(e.target.value);

// ── Interaction state ───────────────────────────────────────────────────────
// painting → peeling → detaching → held. Reset returns to painting.
const S = {
  mode: "painting",
  hemHover: 0,
  hovering: null,
  peelStart: null,
  peelVel: 0,
  detachT: 0,
  detachFrom: null,
  heldSince: 0,
  yaw: 0,
  pitch: 0,
  yawVel: 0,
  dragging: false,
  lastX: 0,
  lastY: 0,
  lastMoveT: 0,
  rotated: false,
  discovered: false,
  hintShown: false,
  pressed: null, // {kind: "tag" | "panel", id}
};

const raycaster = new THREE.Raycaster();
raycaster.layers.enableAll();
const ndc = new THREE.Vector2();
const paintPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -PAINT_POSE.pos.z);
const tmpV = new THREE.Vector3();

function setRay(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
}

function firstHit(objects) {
  const hits = raycaster.intersectObjects(objects, false);
  return hits[0] ?? null;
}

// How much the garment's back faces the wearer: 1 = full back, -1 = front.
function backFacing() {
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(dress.group.quaternion);
  const toCam = tmpV.copy(camera.position).sub(dress.group.position);
  toCam.y = 0;
  toCam.normalize();
  fwd.y = 0;
  fwd.normalize();
  return -fwd.dot(toCam);
}

// What the pinch ray points at, in priority order.
function pick() {
  if (S.mode === "painting") {
    return firstHit([dress.hemHit]) ? { kind: "hem" } : null;
  }
  if (S.mode !== "held") return null;
  if (panel.isOpen) {
    const h = firstHit([panel.front, panel.back]);
    if (h) return h.object === panel.front ? { kind: "panel", id: panel.hit(h.uv) } : { kind: "panel", id: null };
  }
  if (dress.tag.visible && backFacing() > 0.25 && firstHit([dress.tagHit, dress.front, dress.back])?.object === dress.tagHit) {
    return { kind: "tag" };
  }
  if (firstHit([dress.grabHit])) return { kind: "dress" };
  return null;
}

function updateCursor(target) {
  const c = !target ? "default" : target.kind === "hem" || target.kind === "dress" ? (S.dragging || S.mode === "peeling" ? "grabbing" : "grab") : target.id === null && target.kind === "panel" ? "default" : "pointer";
  canvas.style.cursor = c;
}

canvas.addEventListener("pointerdown", (e) => {
  sound.unlock();
  setRay(e);
  const target = pick();
  if (!target) return;
  canvas.setPointerCapture(e.pointerId);
  if (target.kind === "hem") {
    S.mode = "peeling";
    S.peelStart = raycaster.ray.intersectPlane(paintPlane, new THREE.Vector3());
    S.peelVel = 0;
    log("hem_grab", {}, { once: true });
  } else if (target.kind === "dress") {
    S.dragging = true;
    S.lastX = e.clientX;
    S.lastY = e.clientY;
    S.lastMoveT = performance.now();
    S.yawVel = 0;
  } else if (target.kind === "tag") {
    S.pressed = { kind: "tag" };
  } else if (target.kind === "panel" && target.id) {
    S.pressed = { kind: "panel", id: target.id };
  }
  updateCursor(target);
});

canvas.addEventListener("pointermove", (e) => {
  setRay(e);
  if (S.mode === "peeling") {
    const p = raycaster.ray.intersectPlane(paintPlane, tmpV);
    if (!p || !S.peelStart) return;
    const drag = p.clone().sub(S.peelStart);
    const amount = drag.length() / PEEL_DISTANCE;
    dress.peel.amount = Math.min(amount, 1);
    dress.peel.pull.x = (drag.x / PAINT_POSE.scale) * 0.6;
    dress.peel.pull.y = (drag.y / PAINT_POSE.scale) * 0.6;
    if (amount >= 1) detach();
    return;
  }
  if (S.dragging) {
    const now = performance.now();
    const dx = e.clientX - S.lastX;
    const dy = e.clientY - S.lastY;
    const dt = Math.max((now - S.lastMoveT) / 1000, 1 / 240);
    S.yaw += dx * 0.011;
    S.pitch = THREE.MathUtils.clamp(S.pitch + dy * 0.004, -0.35, 0.35);
    S.yawVel = (dx * 0.011) / dt;
    S.lastX = e.clientX;
    S.lastY = e.clientY;
    S.lastMoveT = now;
    if (!S.rotated && Math.abs(dx) > 2) {
      S.rotated = true;
      log("first_rotate", {}, { once: true });
    }
    return;
  }
  const target = pick();
  S.hovering = target;
  if (target?.kind === "hem") log("hem_hover", {}, { once: true });
  panel.hover(target?.kind === "panel" ? target.id : null);
  updateCursor(target);
});

canvas.addEventListener("pointerup", (e) => {
  setRay(e);
  if (S.mode === "peeling") {
    // Released before it tore free: the paint settles back into the canvas.
    S.mode = "painting";
    log("peel_cancel", { amount: Number(dress.peel.amount.toFixed(2)) });
  }
  if (S.dragging) {
    S.dragging = false;
    if (performance.now() - S.lastMoveT > 80) S.yawVel = 0;
  }
  // A pinch commits only when released over what it started on.
  const pressed = S.pressed;
  S.pressed = null;
  if (pressed) {
    const target = pick();
    if (pressed.kind === "tag" && target?.kind === "tag") openLabel();
    if (pressed.kind === "panel" && target?.kind === "panel" && target.id === pressed.id) panel.activate(pressed.id);
  }
  updateCursor(pick());
});

canvas.addEventListener("pointercancel", () => {
  if (S.mode === "peeling") S.mode = "painting";
  S.dragging = false;
  S.pressed = null;
});

function detach() {
  S.mode = "detaching";
  S.detachT = 0;
  S.detachFrom = { amount: dress.peel.amount, pull: { ...dress.peel.pull } };
  sound.tear();
  log("detached");
  $("invite").classList.add("gone");
}

function openLabel() {
  dress.group.updateMatrixWorld(true);
  const from = {
    pos: dress.tag.getWorldPosition(new THREE.Vector3()),
    scale: (0.1 * HELD_POSE.scale) / PANEL_SIZE.w,
  };
  const pos = HELD_POSE.pos.clone().add(new THREE.Vector3(0.95, -0.55, 0.35));
  const look = new THREE.Object3D();
  look.position.copy(pos);
  look.lookAt(camera.position.x, pos.y, camera.position.z);
  panel.open(from, { pos, quat: look.quaternion.clone() });
}

function reset({ logIt = true } = {}) {
  S.mode = "painting";
  S.yaw = S.pitch = S.yawVel = 0;
  S.dragging = false;
  S.rotated = S.discovered = S.hintShown = false;
  S.pressed = null;
  dress.morph = 0;
  dress.peel = restPeel();
  dress.group.position.copy(PAINT_POSE.pos);
  dress.group.scale.setScalar(PAINT_POSE.scale);
  dress.group.rotation.set(0, 0, 0);
  panel.reset();
  $("invite").classList.remove("gone");
  if (logIt) log("reset");
  rehearsal.restart();
}

window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  const k = e.key.toLowerCase();
  if (k === "r") reset();
  if (k === "l") $("btn-lab").click();
  if (k === "t") $("btn-rehearsal").click();
  if (k === "o") {
    const box = $("opt-optics");
    box.checked = !box.checked;
    optics = box.checked;
  }
});

// ── Frame loop ──────────────────────────────────────────────────────────────
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
const clock = new THREE.Clock();

function step(dt, time) {
  // Hem glow: invites the pinch on hover, stays lit while pulling.
  const glowTarget = S.mode === "peeling" ? 1 : S.mode === "painting" && S.hovering?.kind === "hem" ? 0.75 + 0.25 * Math.sin(time * 6) : 0;
  S.hemHover += (glowTarget - S.hemHover) * Math.min(1, dt * 10);
  dress.setHemGlow(S.hemHover);

  if (S.mode === "painting" && dress.peel.amount > 0) {
    // Springs back into the canvas with a little wobble.
    const k = 140;
    S.peelVel += (-k * dress.peel.amount - 16 * S.peelVel) * dt;
    dress.peel.amount = Math.max(0, dress.peel.amount + S.peelVel * dt);
    if (dress.peel.amount < 0.001) {
      dress.peel = restPeel();
      S.peelVel = 0;
    }
  }

  if (S.mode === "detaching") {
    S.detachT = Math.min(1, S.detachT + dt / 1.5);
    const t = S.detachT;
    const e = easeInOut(t);
    const unroll = 1 - smoothstep(0, 0.55, t);
    dress.peel.amount = S.detachFrom.amount * unroll;
    dress.peel.pull.x = S.detachFrom.pull.x * unroll;
    dress.peel.pull.y = S.detachFrom.pull.y * unroll;
    dress.peel.attach = 0.3 * unroll;
    dress.group.position.lerpVectors(PAINT_POSE.pos, HELD_POSE.pos, e);
    dress.group.position.z += Math.sin(Math.PI * t) * 0.2;
    dress.group.scale.setScalar(THREE.MathUtils.lerp(PAINT_POSE.scale, HELD_POSE.scale, e));
    dress.morph = easeOutBack(smoothstep(0.2, 0.92, t));
    if (t >= 1) {
      dress.morph = 1;
      dress.peel = restPeel();
      S.mode = "held";
      S.heldSince = time;
    }
  }

  if (S.mode === "held") {
    if (!S.dragging) {
      S.yaw += S.yawVel * dt;
      S.yawVel *= Math.exp(-3 * dt);
      S.pitch *= Math.exp(-2 * dt);
    }
    if (panel.isOpen && !S.dragging) S.yawVel *= Math.exp(-6 * dt);
    const sway = 0.07 * Math.sin(time * 0.8);
    dress.group.rotation.set(S.pitch, S.yaw + sway, 0.02 * Math.sin(time * 1.1), "YXZ");

    const back = backFacing();
    if (!S.discovered && back > 0.55) {
      S.discovered = true;
      sound.chime();
      log("back_discovered", { unprompted: !S.hintShown, seconds_held: Number((time - S.heldSince).toFixed(1)) });
    }
    if ($("opt-hint").checked && !S.discovered && !S.hintShown && time - S.heldSince > HINT_AFTER) {
      S.hintShown = true;
      S.yawVel += 3.2;
      log("hint_shown");
    }
    // The tag breathes once the back has been seen, to invite a pinch.
    const tagHover = S.hovering?.kind === "tag";
    dress.tag.scale.setScalar(tagHover ? 1.15 : S.discovered ? 1 + 0.05 * Math.sin(time * 4) : 1);
  }
  dress.update();
  panel.update(dt, time);
}

function render() {
  if (!optics) {
    scene.background = ROOM_COLOR;
    camera.layers.enableAll();
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
    return;
  }
  renderer.autoClear = false;
  renderer.setRenderTarget(null);
  renderer.clear();
  scene.background = ROOM_COLOR;
  camera.layers.set(REAL);
  renderer.render(scene, camera);

  renderer.setRenderTarget(virtualTarget);
  renderer.setClearColor(0x000000, 1);
  renderer.clear();
  scene.background = null;
  camera.layers.set(VIRTUAL);
  renderer.render(scene, camera);

  renderer.setRenderTarget(null);
  renderer.render(compositeScene, compositeCam);
  renderer.autoClear = true;
  camera.layers.enableAll();
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const pr = renderer.getPixelRatio();
  virtualTarget.setSize(w * pr, h * pr);
}
window.addEventListener("resize", resize);
resize();

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  step(dt, clock.elapsedTime);
  render();
});

function toScreen(v) {
  const p = v.clone().project(camera);
  const r = canvas.getBoundingClientRect();
  return { x: Math.round(r.left + ((p.x + 1) / 2) * r.width), y: Math.round(r.top + ((1 - p.y) / 2) * r.height) };
}

// Read-only state for automated rehearsal checks: where things are on
// screen and what the flow is doing.
window.__demo = {
  get mode() {
    return S.mode;
  },
  get discovered() {
    return S.discovered;
  },
  get panelState() {
    return panel.isOpen ? panel.state : "closed";
  },
  get result() {
    return panel.result;
  },
  get backFacing() {
    return backFacing();
  },
  targets() {
    scene.updateMatrixWorld(true);
    const world = (o) => o.getWorldPosition(new THREE.Vector3());
    const buttons = {};
    for (const b of panel.buttons) {
      const u = (b.x + b.w / 2) / panel.canvas.width;
      const v = (b.y + b.h / 2) / panel.canvas.height;
      buttons[b.id] = toScreen(panel.front.localToWorld(new THREE.Vector3((u - 0.5) * PANEL_SIZE.w, (0.5 - v) * PANEL_SIZE.h, 0)));
    }
    return { hem: toScreen(world(dress.hemHit)), dress: toScreen(world(dress.grabHit)), tag: toScreen(world(dress.tag)), buttons };
  },
};
