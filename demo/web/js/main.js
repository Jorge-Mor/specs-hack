import * as THREE from "three";
import { RoomEnvironment } from "../vendor/three/addons/RoomEnvironment.js";
import { PAINTING, dressInPainting, portraitTexture, plaqueTexture } from "./art.js";
import { Dress, loadDressAssets } from "./dress.js";
import { LabelPanel, PANEL_SIZE } from "./label.js";
import { Mirror, MIRROR_SIZE } from "./mirror.js";
import { Rehearsal } from "./rehearsal.js";
import { restPeel, smoothstep } from "./shape.js";
import { buildHall, SLOTS, START, WALK_BOUNDS } from "./gallery.js";
import { Walker } from "./walk.js";
import * as api from "./api.js";
import * as sound from "./sound.js";

// Pulled out, a dress comes off the canvas a third bigger than it was
// painted: a floor-length gown ~1 m tall, beside its portrait.
const HELD_GROWTH = 4 / 3;
const HELD_CENTRE_Y = 1.4; // metres: the held dress's middle, about chest height
const PEEL_DISTANCE = 0.2; // metres of pull before the brushstroke tears free
const REACH = 5; // metres: farther paintings can't be pinched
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
const ROOM_COLOR = new THREE.Color(0x120f0d);
scene.background = ROOM_COLOR;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;

const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 60);
camera.layers.enableAll();
const walker = new Walker(camera, { start: START, bounds: WALK_BOUNDS });

function setLayer(obj, layer) {
  obj.traverse((o) => o.layers.set(layer));
}

function addLight(l) {
  l.layers.enableAll();
  scene.add(l);
  if (l.target) scene.add(l.target);
}
addLight(new THREE.HemisphereLight(0xfff4e6, 0x2a2228, 0.9));

const hall = buildHall();
setLayer(hall, REAL);
hall.traverse((o) => o.isLight && o.layers.enableAll());
scene.add(hall);

// ── HUD ─────────────────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const statusEl = $("status");
const scenarioEl = $("opt-scenario");
const rehearsal = new Rehearsal($("log"), $("wearer"));
const log = (type, data, opts) => rehearsal.log(type, data, opts);

const panel = new LabelPanel({ getScenario: () => scenarioEl.value, onEvent: (t, d) => log(t, d), onTryOn: (dress) => openMirror(dress), sound });
setLayer(panel.group, VIRTUAL);
scene.add(panel.group);
const mirror = new Mirror({
  onEvent: (t, d) => log(t, d),
  // Back to the label of the dress still in your hands, to pick a size.
  onClosed: (dress) => S.active?.mode === "held" && S.active.dress.id === dress.id && openLabel(S.active),
  sound,
});
setLayer(mirror.group, VIRTUAL);
scene.add(mirror.group);

function setStatus(text, error = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle("error", error);
}

let catalog;
try {
  catalog = await api.fetchCatalog();
} catch (err) {
  panel.setCatalog(null, err);
  setStatus("Demo server not reachable: start it with `go run .` in demo/, then reload.", true);
  throw err;
}
panel.setCatalog(catalog);
mirror.tryonEnabled = !!catalog.tryon?.enabled;
{
  const c = catalog.checkout;
  for (const s of [...c.scenarios, { id: "offline", label: "Network down (client side)" }]) {
    const o = document.createElement("option");
    o.value = s.id === "success" ? "" : s.id;
    o.textContent = s.label;
    scenarioEl.append(o);
  }
  $("checkout-mode").textContent = `Checkout: ${c.label}`;
  setStatus(`${catalog.dresses.length} dresses · Checkout · ${c.label}`);
}

// ── Exhibits: one portrait and its dress per catalog entry ──────────────────
let patchStyle = "linen";
const frameMat = new THREE.MeshStandardMaterial({ color: 0x8f6f3e, metalness: 0.6, roughness: 0.4 });

function buildExhibit(dress, assets, slot) {
  const ex = { dress, assets, slot: new THREE.Object3D() };
  ex.slot.position.set(...slot.pos);
  ex.slot.rotation.y = slot.yaw;
  ex.slot.updateMatrixWorld(true);

  // The painting, frame and plaque, in the slot's frame: centre at the
  // origin, facing +z.
  const painting = new THREE.Group();
  ex.paintingTex = new THREE.CanvasTexture(portraitTexture({ assets, patch: patchStyle }));
  ex.paintingTex.colorSpace = THREE.SRGBColorSpace;
  ex.paintingTex.anisotropy = 8;
  painting.add(new THREE.Mesh(new THREE.PlaneGeometry(PAINTING.width, PAINTING.height), new THREE.MeshBasicMaterial({ map: ex.paintingTex })));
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
    bar.position.set(x, y, d / 2 - 0.01);
    painting.add(bar);
  }
  const plaqueTex = new THREE.CanvasTexture(plaqueTexture(dress));
  plaqueTex.colorSpace = THREE.SRGBColorSpace;
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.07), new THREE.MeshStandardMaterial({ map: plaqueTex, metalness: 0.5, roughness: 0.4 }));
  plaque.position.set(0, -PAINTING.height / 2 - 0.16, 0.005);
  painting.add(plaque);
  ex.slot.add(painting);
  ex.painting = painting;
  scene.add(ex.slot);

  // A picture light from above, in front of the painting.
  const spot = new THREE.SpotLight(0xffe2b8, 9, 5, 0.5, 0.6, 1.5);
  spot.position.copy(ex.slot.localToWorld(new THREE.Vector3(0, 1.7, 1.1)));
  spot.target.position.copy(ex.slot.localToWorld(new THREE.Vector3(0, -0.1, 0)));
  addLight(spot);

  // The dress, lying in the painting as a brushstroke.
  const L = dressInPainting(assets.shape);
  ex.paintPose = {
    pos: ex.slot.localToWorld(new THREE.Vector3(L.x, L.y, 0.006)),
    yaw: slot.yaw,
    scale: L.scale,
  };
  ex.normal = new THREE.Vector3(Math.sin(slot.yaw), 0, Math.cos(slot.yaw));
  ex.right = new THREE.Vector3(Math.cos(slot.yaw), 0, -Math.sin(slot.yaw));
  ex.paintPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(ex.normal, ex.paintPose.pos);
  ex.dressMesh = new Dress(assets);
  ex.dressMesh.hemHit.userData.exhibit = ex;
  setLayer(ex.dressMesh.group, VIRTUAL);
  scene.add(ex.dressMesh.group);
  restExhibit(ex);
  return ex;
}

// Back in its painting, flat.
function restExhibit(ex) {
  Object.assign(ex, {
    mode: "painting", // painting → peeling → detaching → held → returning → painting
    hemHover: 0,
    peelStart: null,
    peelVel: 0,
    animT: 0,
    from: null,
    held: null,
    heldSince: 0,
    yaw: 0,
    pitch: 0,
    yawVel: 0,
    rotated: false,
    discovered: false,
    hintShown: false,
  });
  const d = ex.dressMesh;
  d.morph = 0;
  d.peel = restPeel();
  d.group.position.copy(ex.paintPose.pos);
  d.group.scale.setScalar(ex.paintPose.scale);
  d.group.rotation.set(0, ex.paintPose.yaw, 0);
}

const assets = await Promise.all(catalog.dresses.slice(0, SLOTS.length).map((d) => loadDressAssets(d.id)));
const exhibits = catalog.dresses.slice(0, SLOTS.length).map((d, i) => buildExhibit(d, assets[i], SLOTS[i]));
if (catalog.dresses.length > SLOTS.length) console.warn(`The hall has ${SLOTS.length} walls; ${catalog.dresses.length - SLOTS.length} dresses are not hung.`);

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
  for (const ex of exhibits) setLayer(ex.painting, mode === "print" ? REAL : VIRTUAL);
}
setPaintingMode("virtual");

function setPatch(style) {
  patchStyle = style;
  for (const ex of exhibits) {
    ex.paintingTex.image = portraitTexture({ assets: ex.assets, patch: style });
    ex.paintingTex.needsUpdate = true;
  }
}

$("opt-optics").onchange = (e) => (optics = e.target.checked);
for (const r of document.querySelectorAll('input[name="painting"]')) r.onchange = (e) => setPaintingMode(e.target.value);
for (const r of document.querySelectorAll('input[name="patch"]')) r.onchange = (e) => setPatch(e.target.value);

// ── Interaction ─────────────────────────────────────────────────────────────
// One dress at a time is off its canvas (S.active). Pulling another sends
// the first back into its painting.
const S = {
  active: null,
  hovering: null,
  dragging: false, // turning the held dress
  looking: false, // dragging empty space: looking around
  lastX: 0,
  lastY: 0,
  lastMoveT: 0,
  pressed: null, // {kind: "tag" | "panel", id}
};

const raycaster = new THREE.Raycaster();
raycaster.layers.enableAll();
const ndc = new THREE.Vector2();
const tmpV = new THREE.Vector3();

function setRay(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
}

function firstHit(objects) {
  return objects.length ? (raycaster.intersectObjects(objects, false)[0] ?? null) : null;
}

// How much a dress's back faces the wearer: 1 = full back, -1 = front.
function backFacing(ex) {
  const g = ex.dressMesh.group;
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(g.quaternion);
  const toCam = tmpV.copy(camera.position).sub(g.position);
  toCam.y = 0;
  toCam.normalize();
  fwd.y = 0;
  fwd.normalize();
  return -fwd.dot(toCam);
}

// A painting can be pinched from in front of it, within reach.
function reachable(ex) {
  const toCam = tmpV.copy(camera.position).sub(ex.paintPose.pos);
  return toCam.dot(ex.normal) > 0.3 && toCam.length() < REACH;
}

// What the pinch ray points at, in priority order.
function pick() {
  if (panel.isOpen) {
    const h = firstHit([panel.front, panel.back]);
    if (h) return h.object === panel.front ? { kind: "panel", id: panel.hit(h.uv) } : { kind: "panel", id: null };
  }
  if (mirror.isOpen) {
    const h = firstHit([mirror.front]);
    if (h) return { kind: "mirror", id: mirror.hit(h.uv) };
  }
  const ex = S.active;
  if (ex?.mode === "held") {
    const d = ex.dressMesh;
    if (d.tag.visible && backFacing(ex) > 0.25 && firstHit([d.tagHit, d.front, d.back])?.object === d.tagHit) return { kind: "tag", ex };
    if (firstHit([d.grabHit])) return { kind: "dress", ex };
  }
  const hem = firstHit(exhibits.filter((e) => e.mode === "painting" && reachable(e)).map((e) => e.dressMesh.hemHit));
  if (hem) return { kind: "hem", ex: hem.object.userData.exhibit };
  return null;
}

function updateCursor(target) {
  canvas.style.cursor = S.looking
    ? "move"
    : !target
      ? "default"
      : target.kind === "hem" || target.kind === "dress"
        ? S.dragging || S.active?.mode === "peeling" ? "grabbing" : "grab"
        : (target.kind === "panel" || target.kind === "mirror") && target.id === null
          ? "default"
          : "pointer";
}

canvas.addEventListener("pointerdown", (e) => {
  sound.unlock();
  setRay(e);
  const target = pick();
  canvas.setPointerCapture(e.pointerId);
  S.lastX = e.clientX;
  S.lastY = e.clientY;
  if (!target) {
    S.looking = true;
    updateCursor(null);
    return;
  }
  if (target.kind === "hem") {
    const ex = target.ex;
    if (S.active && S.active !== ex) sendBack(S.active);
    S.active = ex;
    ex.mode = "peeling";
    ex.peelStart = raycaster.ray.intersectPlane(ex.paintPlane, new THREE.Vector3());
    ex.peelVel = 0;
    log("hem_grab", { dress: ex.dress.id }, { once: true });
  } else if (target.kind === "dress") {
    S.dragging = true;
    S.lastMoveT = performance.now();
    target.ex.yawVel = 0;
  } else if (target.kind === "tag") {
    S.pressed = { kind: "tag" };
  } else if (target.kind === "panel" && target.id) {
    S.pressed = { kind: "panel", id: target.id };
  } else if (target.kind === "mirror" && target.id) {
    S.pressed = { kind: "mirror", id: target.id };
  }
  updateCursor(target);
});

canvas.addEventListener("pointermove", (e) => {
  setRay(e);
  const ex = S.active;
  if (ex?.mode === "peeling") {
    const p = raycaster.ray.intersectPlane(ex.paintPlane, tmpV);
    if (!p || !ex.peelStart) return;
    const drag = p.clone().sub(ex.peelStart);
    const amount = drag.length() / PEEL_DISTANCE;
    const d = ex.dressMesh;
    d.peel.amount = Math.min(amount, 1);
    // The pull in the painting's own frame (dress-local units).
    d.peel.pull.x = (drag.dot(ex.right) / ex.paintPose.scale) * 0.6;
    d.peel.pull.y = (drag.y / ex.paintPose.scale) * 0.6;
    if (amount >= 1) detach(ex);
    return;
  }
  if (S.looking) {
    walker.look(e.clientX - S.lastX, e.clientY - S.lastY);
    S.lastX = e.clientX;
    S.lastY = e.clientY;
    return;
  }
  if (S.dragging && ex) {
    const now = performance.now();
    const dx = e.clientX - S.lastX;
    const dy = e.clientY - S.lastY;
    const dt = Math.max((now - S.lastMoveT) / 1000, 1 / 240);
    ex.yaw += dx * 0.011;
    ex.pitch = THREE.MathUtils.clamp(ex.pitch + dy * 0.004, -0.35, 0.35);
    ex.yawVel = (dx * 0.011) / dt;
    S.lastX = e.clientX;
    S.lastY = e.clientY;
    S.lastMoveT = now;
    if (!ex.rotated && Math.abs(dx) > 2) {
      ex.rotated = true;
      log("first_rotate", { dress: ex.dress.id }, { once: true });
    }
    return;
  }
  const target = pick();
  S.hovering = target;
  if (target?.kind === "hem") log("hem_hover", { dress: target.ex.dress.id }, { once: true });
  panel.hover(target?.kind === "panel" ? target.id : null);
  mirror.hover(target?.kind === "mirror" ? target.id : null);
  updateCursor(target);
});

canvas.addEventListener("pointerup", (e) => {
  setRay(e);
  const ex = S.active;
  if (ex?.mode === "peeling") {
    // Released before it tore free: the paint settles back into the canvas.
    ex.mode = "painting";
    S.active = null;
    log("peel_cancel", { dress: ex.dress.id, amount: Number(ex.dressMesh.peel.amount.toFixed(2)) });
  }
  S.looking = false;
  if (S.dragging) {
    S.dragging = false;
    if (ex && performance.now() - S.lastMoveT > 80) ex.yawVel = 0;
  }
  // A pinch commits only when released over what it started on.
  const pressed = S.pressed;
  S.pressed = null;
  if (pressed) {
    const target = pick();
    if (pressed.kind === "tag" && target?.kind === "tag") openLabel(target.ex);
    if (pressed.kind === "panel" && target?.kind === "panel" && target.id === pressed.id) panel.activate(pressed.id);
    if (pressed.kind === "mirror" && target?.kind === "mirror" && target.id === pressed.id) mirror.activate(pressed.id);
  }
  updateCursor(pick());
});

canvas.addEventListener("pointercancel", () => {
  if (S.active?.mode === "peeling") {
    S.active.mode = "painting";
    S.active = null;
  }
  S.dragging = S.looking = false;
  S.pressed = null;
});

// Where a dress hangs once pulled out: beside its portrait, on the side the
// wearer stands, so the empty patch stays in view; facing the wearer.
function heldPose(ex) {
  const scale = ex.paintPose.scale * HELD_GROWTH;
  const centre = ex.slot.position;
  const side = Math.sign(tmpV.copy(camera.position).sub(centre).dot(ex.right)) || -1;
  const pos = centre.clone().addScaledVector(ex.normal, 0.45).addScaledVector(ex.right, side * 0.72);
  pos.y = HELD_CENTRE_Y + scale / 2;
  const yaw = Math.atan2(camera.position.x - pos.x, camera.position.z - pos.z);
  return { pos, yaw, scale };
}

function detach(ex) {
  ex.mode = "detaching";
  ex.animT = 0;
  ex.from = { amount: ex.dressMesh.peel.amount, pull: { ...ex.dressMesh.peel.pull } };
  ex.held = heldPose(ex);
  // Turn the short way round.
  ex.held.yaw = ex.paintPose.yaw + THREE.MathUtils.euclideanModulo(ex.held.yaw - ex.paintPose.yaw + Math.PI, Math.PI * 2) - Math.PI;
  sound.tear();
  log("detached", { dress: ex.dress.id });
  $("invite").classList.add("gone");
}

// Another dress was pulled: this one flies back into its painting.
function sendBack(ex) {
  if (panel.isOpen) panel.close();
  if (mirror.isOpen) mirror.close();
  if (ex.mode === "painting") return;
  ex.mode = "returning";
  ex.animT = 0;
  const g = ex.dressMesh.group;
  ex.from = { pos: g.position.clone(), yaw: g.rotation.y, scale: g.scale.x, morph: ex.dressMesh.morph };
  ex.from.yaw = ex.paintPose.yaw + THREE.MathUtils.euclideanModulo(ex.from.yaw - ex.paintPose.yaw + Math.PI, Math.PI * 2) - Math.PI;
  ex.dressMesh.peel = restPeel();
}

function openLabel(ex) {
  const d = ex.dressMesh;
  d.group.updateMatrixWorld(true);
  const from = {
    pos: d.tag.getWorldPosition(new THREE.Vector3()),
    scale: (0.1 * ex.held.scale) / PANEL_SIZE.w,
  };
  // Where the wearer is looking (they just pinched the label), a little
  // right and below eye level, under a metre away, the way the Lens does it.
  const fwd = camera.getWorldDirection(new THREE.Vector3());
  fwd.y = 0;
  fwd.normalize();
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
  const dist = Math.hypot(d.group.position.x - camera.position.x, d.group.position.z - camera.position.z);
  const pos = camera.position.clone().addScaledVector(fwd, Math.min(dist * 0.6, 0.95)).addScaledVector(right, 0.15);
  pos.y = camera.position.y - 0.1;
  const look = new THREE.Object3D();
  look.position.copy(pos);
  look.lookAt(camera.position.x, pos.y, camera.position.z);
  panel.open(ex.dress, from, { pos, quat: look.quaternion.clone() });
}

// The mirror takes the label's place: centred where the wearer looks, far
// enough off that the whole glass and its buttons are in view, as on the
// glasses. Closing it brings the label back.
function openMirror(dress) {
  const ex = exhibits.find((e) => e.dress.id === dress.id);
  panel.close();
  const fwd = camera.getWorldDirection(new THREE.Vector3());
  fwd.y = 0;
  fwd.normalize();
  const pos = camera.position.clone().addScaledVector(fwd, 1.5);
  pos.y = camera.position.y - 0.05;
  const look = new THREE.Object3D();
  look.position.copy(pos);
  look.lookAt(camera.position.x, pos.y, camera.position.z);
  mirror.open(dress, ex.assets, { pos, quat: look.quaternion.clone() });
}

function reset({ logIt = true } = {}) {
  for (const ex of exhibits) restExhibit(ex);
  S.active = null;
  S.dragging = S.looking = false;
  S.pressed = null;
  panel.reset();
  mirror.close();
  walker.reset(START);
  $("invite").classList.remove("gone");
  if (logIt) log("reset");
  rehearsal.restart();
}

window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if (walker.key(e, true)) {
    e.preventDefault();
    return;
  }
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
window.addEventListener("keyup", (e) => walker.key(e, false));
window.addEventListener("blur", () => walker.held.clear());

// ── Frame loop ──────────────────────────────────────────────────────────────
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
const clock = new THREE.Clock();

function stepExhibit(ex, dt, time) {
  const d = ex.dressMesh;
  const g = d.group;
  // Hem glow: invites the pinch on hover, stays lit while pulling.
  const hovered = S.hovering?.kind === "hem" && S.hovering.ex === ex;
  const glowTarget = ex.mode === "peeling" ? 1 : ex.mode === "painting" && hovered ? 0.75 + 0.25 * Math.sin(time * 6) : 0;
  ex.hemHover += (glowTarget - ex.hemHover) * Math.min(1, dt * 10);
  d.setHemGlow(ex.hemHover);

  if (ex.mode === "painting" && d.peel.amount > 0) {
    // Springs back into the canvas with a little wobble.
    ex.peelVel += (-140 * d.peel.amount - 16 * ex.peelVel) * dt;
    d.peel.amount = Math.max(0, d.peel.amount + ex.peelVel * dt);
    if (d.peel.amount < 0.001) {
      d.peel = restPeel();
      ex.peelVel = 0;
    }
  }

  if (ex.mode === "detaching") {
    ex.animT = Math.min(1, ex.animT + dt / 1.5);
    const t = ex.animT;
    const e = easeInOut(t);
    const unroll = 1 - smoothstep(0, 0.55, t);
    d.peel.amount = ex.from.amount * unroll;
    d.peel.pull.x = ex.from.pull.x * unroll;
    d.peel.pull.y = ex.from.pull.y * unroll;
    d.peel.attach = 0.3 * unroll;
    g.position.lerpVectors(ex.paintPose.pos, ex.held.pos, e).addScaledVector(ex.normal, Math.sin(Math.PI * t) * 0.2);
    g.scale.setScalar(THREE.MathUtils.lerp(ex.paintPose.scale, ex.held.scale, e));
    g.rotation.set(0, THREE.MathUtils.lerp(ex.paintPose.yaw, ex.held.yaw, e), 0);
    d.morph = easeOutBack(smoothstep(0.2, 0.92, t));
    if (t >= 1) {
      d.morph = 1;
      d.peel = restPeel();
      ex.mode = "held";
      ex.heldSince = time;
    }
  }

  if (ex.mode === "returning") {
    ex.animT = Math.min(1, ex.animT + dt / 1.0);
    const e = easeInOut(ex.animT);
    g.position.lerpVectors(ex.from.pos, ex.paintPose.pos, e);
    g.scale.setScalar(THREE.MathUtils.lerp(ex.from.scale, ex.paintPose.scale, e));
    g.rotation.set(0, THREE.MathUtils.lerp(ex.from.yaw, ex.paintPose.yaw, e), 0);
    d.morph = ex.from.morph * (1 - smoothstep(0.3, 0.9, ex.animT));
    if (ex.animT >= 1) restExhibit(ex);
  }

  if (ex.mode === "held") {
    if (!S.dragging) {
      ex.yaw += ex.yawVel * dt;
      ex.yawVel *= Math.exp(-3 * dt);
      ex.pitch *= Math.exp(-2 * dt);
    }
    if (panel.isOpen && !S.dragging) ex.yawVel *= Math.exp(-6 * dt);
    const sway = 0.07 * Math.sin(time * 0.8);
    g.rotation.set(ex.pitch, ex.held.yaw + ex.yaw + sway, 0.02 * Math.sin(time * 1.1), "YXZ");

    if (!ex.discovered && backFacing(ex) > 0.55) {
      ex.discovered = true;
      sound.chime();
      log("back_discovered", { dress: ex.dress.id, unprompted: !ex.hintShown, seconds_held: Number((time - ex.heldSince).toFixed(1)) });
    }
    if ($("opt-hint").checked && !ex.discovered && !ex.hintShown && time - ex.heldSince > HINT_AFTER) {
      ex.hintShown = true;
      ex.yawVel += 3.2;
      log("hint_shown", { dress: ex.dress.id });
    }
    // The tag breathes once the back has been seen, to invite a pinch.
    const tagHover = S.hovering?.kind === "tag" && S.hovering.ex === ex;
    d.tag.scale.setScalar(tagHover ? 1.15 : ex.discovered ? 1 + 0.05 * Math.sin(time * 4) : 1);
  }
  if (ex.mode !== "painting" || d.peel.amount > 0 || ex.hemHover > 0.001 || ex.needsUpdate !== false) {
    d.update();
    ex.needsUpdate = ex.mode !== "painting" || d.peel.amount > 0;
  }
}

function step(dt, time) {
  walker.update(dt);
  for (const ex of exhibits) stepExhibit(ex, dt, time);
  panel.update(dt, time);
  mirror.update(dt, time);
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
  return { x: Math.round(r.left + ((p.x + 1) / 2) * r.width), y: Math.round(r.top + ((1 - p.y) / 2) * r.height), onScreen: p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1 };
}

// Read-only state for automated rehearsal checks: where things are on
// screen and what the flow is doing.
window.__demo = {
  get mode() {
    return S.active?.mode ?? "painting";
  },
  get active() {
    return S.active?.dress.id ?? null;
  },
  get discovered() {
    return S.active?.discovered ?? false;
  },
  get panelState() {
    return panel.isOpen ? panel.state : "closed";
  },
  get mirrorState() {
    return mirror.isOpen ? mirror.state : "closed";
  },
  get result() {
    return panel.result;
  },
  get backFacing() {
    return S.active ? backFacing(S.active) : null;
  },
  camera() {
    return { x: camera.position.x, z: camera.position.z, yaw: walker.yaw, pitch: walker.pitch };
  },
  exhibits() {
    scene.updateMatrixWorld(true);
    return exhibits.map((ex) => ({
      id: ex.dress.id,
      mode: ex.mode,
      reachable: reachable(ex),
      distance: Number(camera.position.distanceTo(ex.slot.position).toFixed(2)),
      painting: toScreen(ex.slot.position),
    }));
  },
  // Screen points for one exhibit (default: the active one).
  targets(id) {
    scene.updateMatrixWorld(true);
    const ex = id ? exhibits.find((e) => e.dress.id === id) : S.active;
    const world = (o) => o.getWorldPosition(new THREE.Vector3());
    const buttons = {};
    for (const b of panel.buttons.filter((b) => b.enabled)) {
      const u = (b.x + b.w / 2) / panel.canvas.width;
      const v = (b.y + b.h / 2) / panel.canvas.height;
      buttons[b.id] = toScreen(panel.front.localToWorld(new THREE.Vector3((u - 0.5) * PANEL_SIZE.w, (0.5 - v) * PANEL_SIZE.h, 0)));
    }
    for (const b of mirror.buttons.filter((b) => b.enabled)) {
      const u = (b.x + b.w / 2) / mirror.canvas.width;
      const v = (b.y + b.h / 2) / mirror.canvas.height;
      buttons[`mirror:${b.id}`] = toScreen(mirror.front.localToWorld(new THREE.Vector3((u - 0.5) * MIRROR_SIZE.w, (0.5 - v) * MIRROR_SIZE.h, 0)));
    }
    if (!ex) return { buttons };
    const d = ex.dressMesh;
    return { hem: toScreen(world(d.hemHit)), dress: toScreen(world(d.grabHit)), tag: toScreen(world(d.tag)), buttons };
  },
};
