import * as THREE from "three";
import { RoomEnvironment } from "../vendor/three/addons/RoomEnvironment.js";
import { PAINTING, dressInPainting, portraitTexture, plaqueTexture, tagTexture } from "./art.js";
import { Dress, loadDressAssets } from "./dress.js";
import { LabelPanel, PANEL_SIZE, lookupItem } from "./label.js";
import { Mirror, MIRROR_SIZE } from "./mirror.js";
import { Rehearsal } from "./rehearsal.js";
import { restPeel, smoothstep } from "./shape.js";
import { buildHall, SLOTS, START, WALK_BOUNDS } from "./gallery.js";
import { Walker } from "./walk.js";
import { Look } from "./look.js";
import { camera as cam } from "./camera.js";
import { money } from "./theme.js";
import * as api from "./api.js";
import * as sound from "./sound.js";

// Two places to pull a garment from:
//   look:    the room as the camera sees it. Anything worn or hung in view
//            can be pinched and pulled out of the picture.
//   gallery: a hall of photographs, one dress in each.
// Out of its picture, a garment behaves the same in both: turn it, find the
// label, try it on, order it.

// Pulled out, a dress comes off its print a third bigger than it hung
// there: a floor-length gown ~1 m tall, beside its photograph.
const HELD_GROWTH = 4 / 3;
const HELD_CENTRE_Y = 1.4; // metres: the held dress's middle, about chest height
const PEEL_DISTANCE = 0.2; // metres of pull before the garment tears free
const REACH = 5; // metres: farther photographs can't be pinched
const HINT_AFTER = 25; // seconds

// Look mode: the wearer stands still; the camera's picture lies on a plane
// in front of them and a pulled garment comes forward from it.
const LOOK_EYE = { pos: new THREE.Vector3(0, 1.6, 0), yaw: 0 };
const PICTURE_AT = 2; // metres to the picture plane
const HELD_AT = 1.35; // metres to a garment pulled out of it
const HELD_FILL = 0.6; // share of the view's height the held garment takes

// Layers: 0 = the real room, 1 = light the Lens adds.
const REAL = 0;
const VIRTUAL = 1;

// ── Renderer, scene, camera ─────────────────────────────────────────────────
const canvas = document.getElementById("scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
// Neutral keeps base colours intact, so the flat dress (emissive) and the
// photograph (unlit) match exactly while the dress is still in it.
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const ROOM_COLOR = new THREE.Color(0x0e0d0c);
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

const look = new Look(document.getElementById("view"));

// ── HUD ─────────────────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const statusEl = $("status");
const scenarioEl = $("opt-scenario");
const captionEl = $("caption");
const rehearsal = new Rehearsal($("log"), $("wearer"));
const log = (type, data, opts) => rehearsal.log(type, data, opts);

const panel = new LabelPanel({
  getScenario: () => scenarioEl.value,
  onEvent: (t, d) => log(t, d),
  onTryOn: () => S.active?.mode === "held" && openMirror(S.active),
  onAlt: (step) => {
    const ex = S.active;
    const l = ex?.found?.lookup;
    if (!l?.items.length) return;
    l.index = (l.index + step + l.items.length) % l.items.length;
    showLookup(ex);
  },
  onRetry: () => S.active?.found && identify(S.active),
  sound,
});
setLayer(panel.group, VIRTUAL);
scene.add(panel.group);
const mirror = new Mirror({
  onEvent: (t, d) => log(t, d),
  // Back to the label of the garment still in your hands, to pick a size.
  onClosed: () => S.active?.mode === "held" && openLabel(S.active),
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
  $("identify-mode").textContent = catalog.identify?.enabled
    ? "Recognition: Google Vision is on."
    : "Recognition is off: put GOOGLE_VISION_API_KEY in demo/.env and restart the server.";
  setStatus(`Checkout · ${c.label}`);
}

// ── Exhibits: one photograph and its dress per catalog entry ────────────────
let patchStyle = "linen";
const frameMat = new THREE.MeshStandardMaterial({ color: 0x2b2520, metalness: 0.85, roughness: 0.35 });

function buildExhibit(dress, assets, slot) {
  const ex = { dress, assets, slot: new THREE.Object3D() };
  ex.slot.position.set(...slot.pos);
  ex.slot.rotation.y = slot.yaw;
  ex.slot.updateMatrixWorld(true);

  // The photograph, its frame and caption, in the slot's frame: centre at
  // the origin, facing +z.
  const painting = new THREE.Group();
  ex.paintingTex = new THREE.CanvasTexture(portraitTexture({ assets, patch: patchStyle }));
  ex.paintingTex.colorSpace = THREE.SRGBColorSpace;
  ex.paintingTex.anisotropy = 8;
  painting.add(new THREE.Mesh(new THREE.PlaneGeometry(PAINTING.width, PAINTING.height), new THREE.MeshBasicMaterial({ map: ex.paintingTex })));
  const t = 0.022;
  const d = 0.045;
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
  plaqueTex.anisotropy = 8;
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.07), new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.9 }));
  plaque.position.set(0, -PAINTING.height / 2 - 0.14, 0.005);
  painting.add(plaque);
  ex.slot.add(painting);
  ex.painting = painting;
  scene.add(ex.slot);

  // A picture light from above, in front of the photograph.
  ex.spot = new THREE.SpotLight(0xffe2b8, 9, 5, 0.5, 0.6, 1.5);
  ex.spot.position.copy(ex.slot.localToWorld(new THREE.Vector3(0, 1.7, 1.1)));
  ex.spot.target.position.copy(ex.slot.localToWorld(new THREE.Vector3(0, -0.1, 0)));
  addLight(ex.spot);

  // The dress, lying flat in the photograph.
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

// Back in its picture, flat.
function restExhibit(ex) {
  Object.assign(ex, {
    mode: "painting", // painting → peeling → detaching → held → returning | leaving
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

// What a rehearsal event calls a garment: its product id once known.
const idOf = (ex) => ex.dress?.id ?? ex.assets.id;

// ── Garments pulled out of the camera's picture ─────────────────────────────
// A found garment is an exhibit like the gallery's, made on the spot: its
// "painting" is the camera frame at the moment of the pinch, and its product
// arrives a few seconds later from the look-up.
const founds = [];

// A soft shade behind a garment held in front of the camera's picture, so
// white cloth reads against a white wall. It is black: an additive display
// adds nothing for it, as it should.
const shadeTexture = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(128, 128, 20, 128, 128, 128);
  g.addColorStop(0, "rgba(0,0,0,0.4)");
  g.addColorStop(0.6, "rgba(0,0,0,0.16)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
})();
const picture = new THREE.Plane(new THREE.Vector3(0, 0, 1), PICTURE_AT);

function buildFound(cut) {
  const onPicture = (x, y) => {
    ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return raycaster.ray.intersectPlane(picture, new THREE.Vector3());
  };
  const top = onPicture(cut.rect.x, cut.rect.y);
  const bottom = onPicture(cut.rect.x, cut.rect.y + cut.rect.h);
  top.z += 0.004;
  const ex = {
    dress: null,
    assets: cut.assets,
    found: { cut, seq: 0, released: false, lookup: { status: "identifying", items: [], index: 0, guess: "", kind: "", since: performance.now() } },
    paintPose: { pos: top, yaw: 0, scale: top.y - bottom.y },
    normal: new THREE.Vector3(0, 0, 1),
    right: new THREE.Vector3(1, 0, 0),
  };
  ex.paintPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(ex.normal, top);
  ex.dressMesh = new Dress(cut.assets, { tag: tagTexture("") });
  setLayer(ex.dressMesh.group, VIRTUAL);
  scene.add(ex.dressMesh.group);
  ex.dressMesh.swing = THREE.MathUtils.clamp((0.3 * PICTURE_AT) / ex.paintPose.scale, 0.25, 1);
  ex.shade = new THREE.Sprite(new THREE.SpriteMaterial({ map: shadeTexture, transparent: true, depthWrite: false, opacity: 0 }));
  setLayer(ex.shade, VIRTUAL);
  scene.add(ex.shade);
  restExhibit(ex);
  founds.push(ex);
  return ex;
}

function removeFound(ex) {
  const i = founds.indexOf(ex);
  if (i < 0) return;
  founds.splice(i, 1);
  ex.found.seq++; // a look-up still under way is dropped
  scene.remove(ex.dressMesh.group, ex.shade);
  ex.shade.material.dispose();
  ex.dressMesh.dispose();
  ex.found.cut.dispose();
  if (panel.lookup === ex.found.lookup) panel.reset();
  if (S.active === ex) S.active = null;
  if (!founds.some((f) => !f.found.released)) look.release();
}

// Asks the server what this garment is and where it is sold.
async function identify(ex) {
  const f = ex.found;
  const l = f.lookup;
  const seq = ++f.seq;
  Object.assign(l, { status: "identifying", items: [], index: 0, since: performance.now() });
  showLookup(ex);
  const out = await api.identify(f.cut.photo, f.cut.cutout);
  if (seq !== f.seq) return; // let go, or looked up again, meanwhile
  Object.assign(l, {
    status: out.status,
    items: out.items ?? [],
    index: 0,
    guess: out.guess ?? "",
    kind: out.kind ?? "",
    message: out.message,
    code: out.code,
    retryable: out.retryable,
  });
  ex.assets.kind = l.kind || "top";
  log("identify_result", { dress: lookupItem(l)?.id, status: out.status, code: out.code, matches: l.items.length, seconds: (performance.now() - l.since) / 1000 });
  if (out.status === "found") sound.chime();
  showLookup(ex);
}

// The look-up changed: its product goes on the garment's tag, the label and
// the caption.
function showLookup(ex) {
  const p = lookupItem(ex.found.lookup);
  ex.dress = p;
  ex.dressMesh.setTag(tagTexture(p?.maker ?? "", p?.store ?? ""));
  if (panel.lookup === ex.found.lookup) panel.refresh();
  writeCaption();
}

const sentence = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function writeCaption() {
  const l = S.active?.found?.lookup;
  if (!l) return;
  const p = lookupItem(l);
  let eyebrow = "";
  let name = "Your find";
  let meta = "";
  let hint = "Turn it over to try it on";
  if (l.status === "identifying") {
    name = "Looking it up";
    hint = "";
  } else if (p) {
    eyebrow = p.match === "exact" ? "Exact match" : "Closest match";
    name = p.name;
    meta = [p.maker !== p.store ? p.maker : "", p.price_known === false ? "" : money(p.price, p.currency), p.store].filter(Boolean).join(" · ");
    hint = "Turn it over for the label";
  } else if (l.status === "none") {
    eyebrow = "No match online";
    if (l.guess) name = sentence(l.guess);
  } else {
    eyebrow = l.status === "unavailable" ? "Recognition is off" : "Couldn't look it up";
  }
  captionEl.classList.toggle("busy", l.status === "identifying");
  $("caption-eyebrow").textContent = eyebrow;
  $("caption-name").textContent = name;
  $("caption-meta").textContent = meta;
  $("caption-hint").textContent = hint;
}

// The caption hangs under the held garment, out of the way of the label.
function placeCaption() {
  const ex = S.active;
  const show = mode === "look" && !!ex?.found && (ex.mode === "held" || (ex.mode === "detaching" && ex.animT > 0.5)) && !panel.isOpen && !mirror.isOpen;
  if (captionEl.hidden === show) captionEl.hidden = !show;
  if (!show) return;
  const g = ex.dressMesh.group;
  const p = toScreen(new THREE.Vector3(g.position.x, g.position.y - g.scale.y - 0.035, g.position.z));
  captionEl.style.left = `${p.x}px`;
  captionEl.style.top = `${Math.min(p.y, window.innerHeight - captionEl.offsetHeight - 44)}px`;
}
captionEl.onclick = () => S.active?.mode === "held" && openLabel(S.active);

// ── Modes ───────────────────────────────────────────────────────────────────
let mode = null;

function setMode(next) {
  if (next === mode) return;
  if (mode) reset({ logIt: false });
  mode = next;
  document.body.dataset.mode = mode;
  const gallery = mode === "gallery";
  hall.visible = gallery;
  for (const ex of exhibits) ex.slot.visible = ex.dressMesh.group.visible = ex.spot.visible = gallery;
  $("mode-look").setAttribute("aria-pressed", String(!gallery));
  $("mode-gallery").setAttribute("aria-pressed", String(gallery));
  $("invite").textContent = gallery ? "Walk the gallery and pull a dress out of its photograph." : "Pinch something you like and pull it out of the picture.";
  $("invite").classList.remove("gone");
  $("help").textContent = gallery
    ? "Mouse = pinch ray · drag empty space to look · W A S D / arrow keys to walk"
    : "Mouse = pinch · press a garment and drag to pull it out · drop a photo anywhere";
  if (gallery) {
    look.stop();
    walker.reset(START);
  } else {
    walker.reset(LOOK_EYE);
    walker.pitch = 0;
    walker.apply();
  }
  syncOptics();
}

async function startLook() {
  await look.start();
  await listCameras();
}

async function listCameras() {
  const devices = await cam.devices();
  const select = $("camera-select");
  select.replaceChildren(...devices.map((d) => new Option(d.label, d.id)));
  select.value = cam.deviceId;
  $("camera-pick").hidden = devices.length === 0;
}

$("camera-select").onchange = async (e) => {
  await cam.choose(e.target.value);
  if (look.photo || !look.live) await startLook();
};
navigator.mediaDevices?.addEventListener?.("devicechange", () => cam.active && listCameras());

async function usePhoto(file) {
  if (!file?.type.startsWith("image/")) return;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) {
    setStatus("That file isn't a picture the browser can read.", true);
    return;
  }
  setMode("look");
  reset({ logIt: false });
  await look.usePhoto(bitmap, bitmap.width, bitmap.height);
  bitmap.close();
}
$("photo-file").onchange = (e) => {
  usePhoto(e.target.files[0]);
  e.target.value = "";
};
$("btn-photo").onclick = $("start-photo").onclick = () => $("photo-file").click();
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => {
  e.preventDefault();
  usePhoto(e.dataTransfer?.files?.[0]);
});

$("mode-look").onclick = () => {
  setMode("look");
  if (!look.live) startLook();
};
$("mode-gallery").onclick = $("start-gallery").onclick = () => setMode("gallery");
$("start-camera").onclick = () => startLook();

// The start card covers the look stage until there is something to look at.
function syncStart() {
  const show = mode === "look" && !look.live;
  if ($("start").hidden === show) $("start").hidden = !show;
  if (!show) return;
  const opening = look.state === "starting";
  $("start-camera").disabled = opening;
  $("start-camera").textContent = opening ? "Opening…" : "Open the camera";
  $("start-error").hidden = !look.error;
  $("start-error").textContent = look.error ?? "";
}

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
// Gallery: the real layer renders normally; the virtual layer renders to a
// target and is added on top, the way an additive see-through display mixes
// light. Look: the room is the camera's picture, so the whole 3D canvas is
// blended onto it additively (style.css).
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

function syncOptics() {
  document.body.classList.toggle("additive", optics && mode === "look");
}

function setPaintingMode(m) {
  for (const ex of exhibits) setLayer(ex.painting, m === "print" ? REAL : VIRTUAL);
}
setPaintingMode("virtual");

function setPatch(style) {
  patchStyle = style;
  for (const ex of exhibits) {
    ex.paintingTex.image = portraitTexture({ assets: ex.assets, patch: style });
    ex.paintingTex.needsUpdate = true;
  }
}

$("opt-optics").onchange = (e) => {
  optics = e.target.checked;
  syncOptics();
};
for (const r of document.querySelectorAll('input[name="painting"]')) r.onchange = (e) => setPaintingMode(e.target.value);
for (const r of document.querySelectorAll('input[name="patch"]')) r.onchange = (e) => setPatch(e.target.value);

// ── Interaction ─────────────────────────────────────────────────────────────
// One garment at a time is out of its picture (S.active). Pulling another
// sends the first back (gallery) or lets it go (look).
const S = {
  active: null,
  hovering: null,
  dragging: false, // turning the held garment
  looking: false, // dragging empty space: looking around the gallery
  lastX: 0,
  lastY: 0,
  lastMoveT: 0,
  pressed: null, // {kind: "tag" | "panel" | "mirror", id}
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

// How much a garment's back faces the wearer: 1 = full back, -1 = front.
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

// A photograph can be pinched from in front of it, within reach.
function reachable(ex) {
  const toCam = tmpV.copy(camera.position).sub(ex.paintPose.pos);
  return toCam.dot(ex.normal) > 0.3 && toCam.length() < REACH;
}

// What the pinch ray points at among the things the Lens draws, in
// priority order.
function pickScene() {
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
  if (mode === "gallery") {
    const hem = firstHit(exhibits.filter((e) => e.mode === "painting" && reachable(e)).map((e) => e.dressMesh.hemHit));
    if (hem) return { kind: "hem", ex: hem.object.userData.exhibit };
  }
  return null;
}

// …and, behind those, a garment in the camera's picture.
function pick(e) {
  const target = pickScene();
  if (mode !== "look") return target;
  if (target || S.dragging) {
    look.setPointer(null);
    return target;
  }
  return look.at(e.clientX, e.clientY) ? { kind: "garment" } : null;
}

function updateCursor(target) {
  canvas.style.cursor = S.looking
    ? "move"
    : !target
      ? "default"
      : target.kind === "hem" || target.kind === "dress" || target.kind === "garment"
        ? S.dragging || S.active?.mode === "peeling" ? "grabbing" : "grab"
        : (target.kind === "panel" || target.kind === "mirror") && target.id === null
          ? "default"
          : "pointer";
}

function startPeel(ex) {
  if (S.active && S.active !== ex) sendBack(S.active);
  S.active = ex;
  ex.mode = "peeling";
  ex.peelStart = raycaster.ray.intersectPlane(ex.paintPlane, new THREE.Vector3());
  ex.peelVel = 0;
  log("hem_grab", { dress: idOf(ex) }, { once: true });
}

canvas.addEventListener("pointerdown", (e) => {
  sound.unlock();
  setRay(e);
  const target = pick(e);
  canvas.setPointerCapture(e.pointerId);
  S.lastX = e.clientX;
  S.lastY = e.clientY;
  if (!target) {
    S.looking = mode === "gallery";
    updateCursor(null);
    return;
  }
  if (target.kind === "hem") {
    startPeel(target.ex);
  } else if (target.kind === "garment") {
    // The frame freezes with a gap where the garment was, and the cut-out
    // starts life exactly over it.
    const cut = look.capture();
    if (cut) {
      const ex = buildFound(cut);
      setRay(e);
      startPeel(ex);
    }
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
    // The pull in the picture's own frame (garment-local units).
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
      log("first_rotate", { dress: idOf(ex) }, { once: true });
    }
    return;
  }
  const target = pick(e);
  S.hovering = target;
  if (target?.kind === "hem") log("hem_hover", { dress: target.ex.dress.id }, { once: true });
  if (target?.kind === "garment") log("hem_hover", {}, { once: true });
  panel.hover(target?.kind === "panel" ? target.id : null);
  mirror.hover(target?.kind === "mirror" ? target.id : null);
  updateCursor(target);
});

// Let go before it tore free: it settles back into its picture.
function cancelPeel(ex) {
  ex.mode = "painting";
  S.active = null;
}

canvas.addEventListener("pointerup", (e) => {
  setRay(e);
  const ex = S.active;
  if (ex?.mode === "peeling") {
    log("peel_cancel", { dress: idOf(ex), amount: Number(ex.dressMesh.peel.amount.toFixed(2)) });
    cancelPeel(ex);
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
    const target = pickScene();
    if (pressed.kind === "tag" && target?.kind === "tag") openLabel(target.ex);
    if (pressed.kind === "panel" && target?.kind === "panel" && target.id === pressed.id) panel.activate(pressed.id);
    if (pressed.kind === "mirror" && target?.kind === "mirror" && target.id === pressed.id) mirror.activate(pressed.id);
  }
  updateCursor(pick(e));
});

canvas.addEventListener("pointercancel", () => {
  if (S.active?.mode === "peeling") cancelPeel(S.active);
  S.dragging = S.looking = false;
  S.pressed = null;
});
canvas.addEventListener("pointerleave", () => look.setPointer(null));

// Where a garment hangs once pulled out, facing the wearer. A gallery dress:
// beside its photograph, on the side the wearer stands, so the empty patch
// stays in view. A garment from the camera: in front of the picture, left
// of centre, leaving the right for its label.
function heldPose(ex) {
  let pos;
  let scale;
  if (ex.found) {
    const viewH = 2 * HELD_AT * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const viewW = viewH * camera.aspect;
    scale = Math.min(HELD_FILL * viewH, (0.4 * viewW) / (2 * ex.assets.shape.W));
    pos = new THREE.Vector3(-0.17 * viewW, camera.position.y + 0.04 * viewH + scale / 2, -HELD_AT);
  } else {
    scale = ex.paintPose.scale * HELD_GROWTH;
    const centre = ex.slot.position;
    const side = Math.sign(tmpV.copy(camera.position).sub(centre).dot(ex.right)) || -1;
    pos = centre.clone().addScaledVector(ex.normal, 0.45).addScaledVector(ex.right, side * 0.72);
    pos.y = HELD_CENTRE_Y + scale / 2;
  }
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
  log("detached", { dress: idOf(ex) });
  $("invite").classList.add("gone");
  if (ex.found) identify(ex);
}

// Another garment was pulled: a gallery dress flies back into its
// photograph; one from the camera has no picture to go back to and goes.
function sendBack(ex) {
  if (panel.isOpen) panel.close();
  if (mirror.isOpen) mirror.close();
  if (ex.mode === "painting") return;
  ex.animT = 0;
  const g = ex.dressMesh.group;
  if (ex.found) {
    ex.mode = "leaving";
    ex.from = { scale: g.scale.x };
    return;
  }
  ex.mode = "returning";
  ex.from = { pos: g.position.clone(), yaw: g.rotation.y, scale: g.scale.x, morph: ex.dressMesh.morph };
  ex.from.yaw = ex.paintPose.yaw + THREE.MathUtils.euclideanModulo(ex.from.yaw - ex.paintPose.yaw + Math.PI, Math.PI * 2) - Math.PI;
  ex.dressMesh.peel = restPeel();
}

// A pose in front of the wearer, where they are looking: `ahead` metres
// off, `aside` metres to their right, `below` under eye level.
function facing(ahead, aside, below) {
  const fwd = camera.getWorldDirection(new THREE.Vector3());
  fwd.y = 0;
  fwd.normalize();
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
  const pos = camera.position.clone().addScaledVector(fwd, ahead).addScaledVector(right, aside);
  pos.y = camera.position.y - below;
  const at = new THREE.Object3D();
  at.position.copy(pos);
  at.lookAt(camera.position.x, pos.y, camera.position.z);
  return { pos, quat: at.quaternion.clone() };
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
  const dist = Math.hypot(d.group.position.x - camera.position.x, d.group.position.z - camera.position.z);
  panel.open(ex.found ? null : ex.dress, from, facing(Math.min(dist * 0.6, 0.95), ex.found ? 0.24 : 0.15, 0.1), ex.found?.lookup);
}

// The mirror takes the label's place, far enough off that the whole glass
// and its buttons are in view, as on the glasses. In the gallery it stands
// where the wearer looks; in front of the camera's picture it stands to the
// right of the held garment. Closing it brings the label back.
function openMirror(ex) {
  panel.close();
  const p = ex.dress;
  // "The Lightweight T-Shirt" needs no second article.
  const subject = p
    ? { id: p.id, name: /^the /i.test(p.name) ? p.name : `the ${p.name}` }
    : { id: null, name: "this piece", garment: ex.found.cut.cutout };
  mirror.open(subject, ex.assets, facing(1.5, ex.found ? 0.42 : 0, 0.05));
}

function reset({ logIt = true } = {}) {
  for (const ex of exhibits) restExhibit(ex);
  for (const ex of [...founds]) removeFound(ex);
  look.release();
  S.active = null;
  S.dragging = S.looking = false;
  S.pressed = null;
  panel.reset();
  mirror.close();
  if (mode === "gallery") walker.reset(START);
  $("invite").classList.remove("gone");
  if (logIt) log("reset");
  rehearsal.restart();
}

window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if (mode === "gallery" && walker.key(e, true)) {
    e.preventDefault();
    return;
  }
  const k = e.key.toLowerCase();
  if (k === "r") reset();
  if (k === "l") $("btn-lab").click();
  if (k === "t") $("btn-rehearsal").click();
  if (k === "g") (mode === "gallery" ? $("mode-look") : $("mode-gallery")).click();
  if (k === "o") {
    const box = $("opt-optics");
    box.checked = !box.checked;
    optics = box.checked;
    syncOptics();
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
    // Springs back into its picture with a little wobble.
    ex.peelVel += (-140 * d.peel.amount - 16 * ex.peelVel) * dt;
    d.peel.amount = Math.max(0, d.peel.amount + ex.peelVel * dt);
    if (d.peel.amount < 0.001) {
      d.peel = restPeel();
      ex.peelVel = 0;
    }
  }
  // Back in the camera's picture, a cut-out is just the picture again.
  if (ex.found && ex.mode === "painting" && d.peel.amount === 0) {
    removeFound(ex);
    return;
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
    // Once the garment is clear of it, the camera's picture moves again.
    if (ex.found && !ex.found.released && t > 0.55) {
      ex.found.released = true;
      look.release();
    }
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

  if (ex.mode === "leaving") {
    ex.animT = Math.min(1, ex.animT + dt / 0.35);
    g.scale.setScalar(ex.from.scale * (1 - easeInOut(ex.animT)) + 1e-4);
    if (ex.animT >= 1) {
      removeFound(ex);
      return;
    }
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
      log("back_discovered", { dress: idOf(ex), unprompted: !ex.hintShown, seconds_held: Number((time - ex.heldSince).toFixed(1)) });
    }
    if ($("opt-hint").checked && !ex.discovered && !ex.hintShown && time - ex.heldSince > HINT_AFTER) {
      ex.hintShown = true;
      ex.yawVel += 3.2;
      log("hint_shown", { dress: idOf(ex) });
    }
    // The tag breathes once the back has been seen, to invite a pinch.
    const tagHover = S.hovering?.kind === "tag" && S.hovering.ex === ex;
    d.tag.scale.setScalar(tagHover ? 1.15 : ex.discovered ? 1 + 0.05 * Math.sin(time * 4) : 1);
  }
  if (ex.shade) {
    // Behind the garment as the wearer sees it, however it is turned.
    const out = ex.mode === "held" || ex.mode === "detaching" ? 1 : 0;
    const m = ex.shade.material;
    m.opacity += (out - m.opacity) * Math.min(1, dt * 3);
    const s = g.scale.x;
    tmpV.set(g.position.x, g.position.y - s / 2, g.position.z);
    ex.shade.position.copy(tmpV).addScaledVector(tmpV.sub(camera.position).normalize(), 0.3);
    ex.shade.scale.set(s * (2 * ex.assets.shape.W + 0.8), s * 1.7, 1);
  }
  if (ex.mode !== "painting" || d.peel.amount > 0 || ex.hemHover > 0.001 || ex.needsUpdate !== false) {
    d.update();
    ex.needsUpdate = ex.mode !== "painting" || d.peel.amount > 0;
  }
}

function step(dt, time) {
  if (mode === "gallery") {
    walker.update(dt);
    for (const ex of exhibits) stepExhibit(ex, dt, time);
  } else {
    look.update(dt, time);
    for (const ex of [...founds]) stepExhibit(ex, dt, time);
  }
  panel.update(dt, time);
  mirror.update(dt, time);
  placeCaption();
  syncStart();
}

function render() {
  if (mode === "look") {
    // Only what the Lens adds: the camera's picture shows through.
    scene.background = null;
    renderer.setClearColor(0x000000, 0);
    camera.layers.enableAll();
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
    return;
  }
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

// Start where the address says (?mode=gallery), else looking. The camera
// opens by itself only if it was allowed before; otherwise the start card
// asks.
setMode(new URLSearchParams(location.search).get("mode") === "gallery" ? "gallery" : "look");
if (mode === "look" && (await cam.permission()) === "granted") startLook();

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
  get scene() {
    return mode;
  },
  get mode() {
    return S.active?.mode ?? "painting";
  },
  get active() {
    return S.active ? idOf(S.active) : null;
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
  // Look mode: the stage, the pullable garment covering most of the view,
  // and what the held garment turned out to be.
  get look() {
    return look.state;
  },
  garment() {
    return look.probe();
  },
  get lookup() {
    const l = S.active?.found?.lookup;
    return l ? { status: l.status, index: l.index, guess: l.guess, kind: l.kind, items: l.items.map((i) => ({ id: i.id, name: i.name, match: i.match, price: i.price })) } : null;
  },
  get caption() {
    return captionEl.hidden ? null : captionEl.innerText.replace(/\s*\n\s*/g, " | ");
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
