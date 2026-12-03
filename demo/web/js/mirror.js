// The mirror: a cheval glass that stands in front of you. Live, it shows the
// camera the way a mirror would, with the garment pinned to your shoulders
// and hips (MediaPipe pose, vendored, runs offline). "Try it on" sends one
// photo and the garment to the backend, which asks FASHN's virtual try-on
// for a picture of you wearing it; the glass then shows that. The mirror
// shares the camera with the look stage (camera.js) and lets go of it when
// it closes; photos are never kept.
import * as THREE from "three";
import { FilesetResolver, PoseLandmarker } from "../vendor/mediapipe/vision_bundle.mjs";
import * as api from "./api.js";
import { camera, cameraError } from "./camera.js";
import { PAPER, INK, SOFT, SERIF, SANS, pill } from "./theme.js";

// The glass and the bar under it, in millimetres (= canvas pixels).
const GW = 620;
const GH = 1100;
const BAR = 170;
const CW = GW;
const CH = GH + BAR;
export const MIRROR_SIZE = { w: CW / 1000, h: CH / 1000 };

const LIGHT = "#f5f0e6";
const ALERT = "#ffb4a6";

// Standing anthropometry, as fractions of height from the top of the head:
// shoulder joints and hip joints (where MediaPipe puts its landmarks), and
// the distance between the shoulder joints.
const SHOULDER = 0.18;
const HIP = 0.48;
const SHOULDER_SPAN = 0.2;

// MediaPipe pose landmark indices.
const L_SHOULDER = 11;
const R_SHOULDER = 12;
const L_HIP = 23;
const R_HIP = 24;

let landmarkerPromise = null;
function landmarker() {
  landmarkerPromise ??= (async () => {
    const vision = await FilesetResolver.forVisionTasks("vendor/mediapipe/wasm");
    const options = (delegate) => ({
      baseOptions: { modelAssetPath: "vendor/mediapipe/pose_landmarker_lite.task", delegate },
      runningMode: "VIDEO",
      numPoses: 1,
    });
    try {
      return await PoseLandmarker.createFromOptions(vision, options("GPU"));
    } catch {
      return PoseLandmarker.createFromOptions(vision, options("CPU"));
    }
  })();
  return landmarkerPromise;
}

const lerp = (a, b, t) => a + (b - a) * t;

// Where a garment's shoulder and hip joints fall on it (v: 0 at its top, 1
// at its hem) and how far apart the shoulder joints are, in garment heights.
// A catalog dress knows where its model stood in the photo. A cut-out from
// the camera only knows what kind of garment it is and how wide its body is.
function anchors(assets) {
  const F = assets.shape.FIGURE;
  if (F) {
    const tall = F.v1 - F.v0;
    return { vS: F.v0 + SHOULDER * tall, vH: F.v0 + HIP * tall, span: SHOULDER_SPAN * tall };
  }
  const body = assets.body;
  if (assets.kind === "one-piece") return { vS: 0.05, vH: 0.42, span: 1.4 * body };
  // Trousers and skirts hang from the hips: the shoulders are a torso above.
  if (assets.kind === "bottom") return { vS: -0.5, vH: 0.04, span: 1.5 * body };
  return { vS: 0.08, vH: 0.92, span: 1.6 * body };
}

export class Mirror {
  // onEvent(type, data): rehearsal log. onClosed(subject): the wearer closed
  // the mirror (not a reset).
  constructor({ onEvent, onClosed, sound }) {
    this.onEvent = onEvent;
    this.onClosed = onClosed;
    this.sound = sound;
    this.tryonEnabled = false;

    this.canvas = document.createElement("canvas");
    this.canvas.width = CW;
    this.canvas.height = CH;
    this.ctx = this.canvas.getContext("2d");
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;

    this.group = new THREE.Group();
    this.group.name = "mirror";
    this.front = new THREE.Mesh(
      new THREE.PlaneGeometry(MIRROR_SIZE.w, MIRROR_SIZE.h),
      new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false }),
    );
    this.front.name = "mirror-glass";
    this.group.add(this.front);
    // A slim bronze frame, so it stands like a cheval glass.
    const bronze = new THREE.MeshStandardMaterial({ color: 0x4a3f33, metalness: 0.85, roughness: 0.32 });
    const t = 0.02;
    const { w, h } = MIRROR_SIZE;
    for (const [bw, bh, x, y] of [
      [w + 2 * t, t, 0, h / 2 + t / 2],
      [w + 2 * t, t, 0, -h / 2 - t / 2],
      [t, h, -w / 2 - t / 2, 0],
      [t, h, w / 2 + t / 2, 0],
    ]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.03), bronze);
      bar.position.set(x, y, -0.01);
      this.group.add(bar);
    }
    this.group.visible = false;

    this.video = document.createElement("video");
    this.video.muted = true;
    this.video.playsInline = true;
    this.stream = null;
    this.buttons = [];
    this.hoverId = null;
    this.state = "off"; // off → starting → live → fitting → result | error
    this.fit = null; // smoothed garment placement on the glass
    this.lastDetect = -1;
    this.pose = null;
    this.seq = 0;

    camera.onSwitch((stream) => {
      if (!this.stream) return;
      this.stream = stream;
      this.video.srcObject = stream;
      this.video.play().catch(() => {});
    });
  }

  get isOpen() {
    return this.group.visible;
  }

  // subject: what is tried on: {id, name} for a product (catalog or found),
  // or {id: null, name, garment} with a cut-out (data URI) nobody could find
  // online. assets: {shape, textures, …} of the garment as it is held.
  // pose: {pos, quat} where the mirror stands.
  async open(subject, assets, pose) {
    this.dress = subject;
    this.assets = assets;
    this.group.position.copy(pose.pos);
    this.group.quaternion.copy(pose.quat);
    this.group.visible = true;
    this.result = null;
    this.error = null;
    this.fit = null;
    this.pose = null;
    this.onEvent("mirror_opened", { dress: subject.id });
    this.state = "starting";
    const seq = ++this.seq;
    try {
      const [stream] = await Promise.all([camera.acquire(this), landmarker()]);
      if (seq !== this.seq) return;
      this.stream = stream;
      this.video.srcObject = stream;
      await this.video.play();
      if (seq !== this.seq) return;
      this.state = "live";
    } catch (err) {
      if (seq !== this.seq) return; // closed while the camera was opening
      camera.release(this);
      this.state = "error";
      this.error = cameraError(err);
    }
  }

  close() {
    this.seq++;
    this.group.visible = false;
    this.state = "off";
    this.result = null;
    this.stream = null;
    this.video.srcObject = null;
    camera.release(this);
  }

  hit(uv) {
    const x = uv.x * CW;
    const y = (1 - uv.y) * CH;
    const b = this.buttons.find((b) => b.enabled && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    return b ? b.id : null;
  }

  hover(id) {
    this.hoverId = id;
  }

  async activate(id) {
    this.sound.tick();
    if (id === "close") {
      const subject = this.dress;
      this.onEvent("mirror_closed", { dress: subject.id });
      this.close();
      this.onClosed(subject);
    } else if (id === "again") {
      this.result = null;
      this.error = null;
      this.state = this.stream ? "live" : "error";
    } else if (id === "photo") {
      await this.tryOn();
    }
  }

  // ── Live mirror ──────────────────────────────────────────────────────────

  // The part of the camera frame the glass shows: full height, the glass's
  // aspect, centred on the wearer when we know where they are.
  crop() {
    const vw = this.video.videoWidth;
    const vh = this.video.videoHeight;
    const w = Math.min(vw, (vh * GW) / GH);
    const cx = this.pose ? this.pose.cx * vw : vw / 2;
    const x0 = Math.min(Math.max(cx - w / 2, 0), vw - w);
    return { x0, w, vw, vh, s: GH / vh };
  }

  // Video-normalised landmark → glass pixels, mirrored like a mirror.
  toGlass(lm, c) {
    return { x: GW - (lm.x * c.vw - c.x0) * c.s, y: lm.y * c.vh * c.s };
  }

  async detect(time) {
    if (time - this.lastDetect < 1 / 15 || this.video.readyState < 2) return;
    this.lastDetect = time;
    const lm = await landmarker();
    const res = lm.detectForVideo(this.video, performance.now());
    const p = res.landmarks?.[0];
    if (!p || p[L_SHOULDER].visibility < 0.5 || p[R_SHOULDER].visibility < 0.5) {
      this.pose = null;
      return;
    }
    this.pose = { lm: p, cx: (p[L_SHOULDER].x + p[R_SHOULDER].x) / 2 };
  }

  // Where the garment goes on the glass: its top-centre, its scale (glass
  // pixels per garment height) and its tilt, from the shoulders and, when
  // they're in view, the hips.
  placeDress(c) {
    if (!this.pose) return null;
    const { lm } = this.pose;
    const { vS, vH, span: garmentSpan } = anchors(this.assets);
    const ls = this.toGlass(lm[L_SHOULDER], c);
    const rs = this.toGlass(lm[R_SHOULDER], c);
    const sMid = { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 };
    const across = { x: rs.x - ls.x, y: rs.y - ls.y };
    const span = Math.hypot(across.x, across.y);
    let down = { x: -across.y / span, y: across.x / span };
    if (down.y < 0) down = { x: -down.x, y: -down.y };
    let k = span / garmentSpan;
    if (lm[L_HIP].visibility > 0.6 && lm[R_HIP].visibility > 0.6) {
      const lh = this.toGlass(lm[L_HIP], c);
      const rh = this.toGlass(lm[R_HIP], c);
      const hMid = { x: (lh.x + rh.x) / 2, y: (lh.y + rh.y) / 2 };
      const torso = { x: hMid.x - sMid.x, y: hMid.y - sMid.y };
      const len = Math.hypot(torso.x, torso.y);
      k = len / (vH - vS);
      down = { x: torso.x / len, y: torso.y / len };
    }
    return {
      x: sMid.x - down.x * vS * k,
      y: sMid.y - down.y * vS * k,
      k,
      angle: Math.atan2(-down.x, down.y),
    };
  }

  drawLive() {
    const ctx = this.ctx;
    const c = this.crop();
    ctx.save();
    ctx.translate(GW, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(this.video, c.x0, 0, c.w, c.vh, 0, 0, GW, GH);
    ctx.restore();

    const target = this.placeDress(c);
    if (target) {
      const f = this.fit;
      const a = f ? 0.35 : 1;
      this.fit = f
        ? { x: lerp(f.x, target.x, a), y: lerp(f.y, target.y, a), k: lerp(f.k, target.k, a), angle: lerp(f.angle, target.angle, a) }
        : target;
    } else {
      this.fit = null;
    }
    if (this.fit) {
      const { x, y, k, angle } = this.fit;
      const W = this.assets.shape.W;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.scale(-1, 1); // a mirror shows the garment the other way round too
      ctx.globalAlpha = 0.97;
      ctx.drawImage(this.assets.textures.front.image, -W * k, 0, 2 * W * k, k);
      ctx.restore();
    } else {
      this.glassNote("Step back until the mirror sees your shoulders.");
    }
  }

  // ── AI fitting ───────────────────────────────────────────────────────────

  // One photo, unmirrored (as others see you), at most 1296 px tall, cropped
  // to 2:3 around the wearer.
  photo() {
    const v = this.video;
    const vw = v.videoWidth;
    const vh = v.videoHeight;
    const w = Math.min(vw, (vh * 2) / 3);
    const cx = this.pose ? this.pose.cx * vw : vw / 2;
    const x0 = Math.min(Math.max(cx - w / 2, 0), vw - w);
    const s = Math.min(1, 1296 / vh);
    const out = document.createElement("canvas");
    out.width = Math.round(w * s);
    out.height = Math.round(vh * s);
    out.getContext("2d").drawImage(v, x0, 0, w, vh, 0, 0, out.width, out.height);
    return out.toDataURL("image/jpeg", 0.9);
  }

  async tryOn() {
    if (this.state !== "live") return;
    const seq = ++this.seq;
    const subject = this.dress;
    this.frozen = document.createElement("canvas");
    this.frozen.width = GW;
    this.frozen.height = GH;
    this.frozen.getContext("2d").drawImage(this.canvas, 0, 0, GW, GH, 0, 0, GW, GH);
    this.state = "fitting";
    this.busySince = performance.now();
    const out = await api.tryOn(subject.id ? { dress: subject.id } : { garment: subject.garment }, this.photo());
    const seconds = (performance.now() - this.busySince) / 1000;
    this.onEvent("tryon_result", { dress: subject.id, status: out.status, code: out.code, seconds: Number(seconds.toFixed(1)) });
    if (seq !== this.seq) return; // closed meanwhile
    if (out.status === "done") {
      const img = new Image();
      img.src = out.image;
      await img.decode();
      if (seq !== this.seq) return;
      this.result = img;
      this.state = "result";
      this.sound.success();
    } else {
      this.error = out.message || "The fitting didn't work. Try again.";
      this.state = "error";
      this.sound.warn();
    }
  }

  // ── Drawing ──────────────────────────────────────────────────────────────

  glassNote(text, color = LIGHT) {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = `23px ${SANS}`;
    const words = text.split(" ");
    const lines = [];
    let line = "";
    for (const w of words) {
      const t = line ? `${line} ${w}` : w;
      if (ctx.measureText(t).width > GW - 90 && line) {
        lines.push(line);
        line = w;
      } else line = t;
    }
    lines.push(line);
    const h = 56 + lines.length * 32;
    ctx.fillStyle = "rgba(12,11,10,0.62)";
    ctx.fillRect(0, GH / 2 - h / 2, GW, h);
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    lines.forEach((l, i) => ctx.fillText(l, GW / 2, GH / 2 + (i - (lines.length - 1) / 2) * 32));
    ctx.restore();
  }

  button(id, x, y, w, h, label, { primary = false, enabled = true } = {}) {
    pill(this.ctx, x, y, w, h, label, { primary, enabled, hover: this.hoverId === id });
    this.buttons.push({ id, x, y, w, h, enabled });
  }

  spinner(x, y, time) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 4);
    ctx.strokeStyle = LIGHT;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 1.4);
    ctx.stroke();
    ctx.restore();
  }

  draw(time) {
    const ctx = this.ctx;
    this.buttons = [];
    ctx.fillStyle = "#0d0c0b";
    ctx.fillRect(0, 0, CW, CH);

    const s = this.state;
    const name = this.dress.name;
    if (s === "live") this.drawLive();
    else if (s === "fitting") {
      ctx.drawImage(this.frozen, 0, 0);
      ctx.fillStyle = "rgba(12,11,10,0.55)";
      ctx.fillRect(0, 0, GW, GH);
      this.spinner(GW / 2, GH / 2 - 40, time);
      ctx.fillStyle = LIGHT;
      ctx.font = `italic 30px ${SERIF}`;
      ctx.textAlign = "center";
      ctx.fillText("Fitting it to you…", GW / 2, GH / 2 + 44);
      ctx.fillStyle = "rgba(245,240,230,0.7)";
      ctx.font = `18px ${SANS}`;
      ctx.fillText(`${Math.floor((performance.now() - this.busySince) / 1000)} s · usually 15 s, up to a minute`, GW / 2, GH / 2 + 78);
    } else if (s === "result") {
      // Fit the photo inside the glass, as a photo (not mirrored).
      const img = this.result;
      const r = Math.min(GW / img.width, GH / img.height);
      const w = img.width * r;
      const h = img.height * r;
      ctx.drawImage(img, (GW - w) / 2, (GH - h) / 2, w, h);
    } else if (s === "starting") {
      this.glassNote("Waking the mirror (camera and pose model)…");
    } else if (s === "error") {
      this.glassNote(this.error, ALERT);
    }

    // Glass sheen.
    const sheen = ctx.createLinearGradient(0, 0, GW, GH);
    sheen.addColorStop(0, "rgba(255,255,255,0.09)");
    sheen.addColorStop(0.35, "rgba(255,255,255,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, GW, GH);

    // The bar under the glass: what this is and what you can do.
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, GH, CW, BAR);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = INK;
    ctx.font = `italic 25px ${SERIF}`;
    ctx.fillText(s === "result" ? `You, in ${name}` : name[0].toUpperCase() + name.slice(1), 28, GH + 42, CW - 56);
    ctx.fillStyle = SOFT;
    ctx.font = `15.5px ${SANS}`;
    const note =
      s === "result"
        ? "AI try-on by FASHN: a preview, not a fitting."
        : this.tryonEnabled
          ? "Live: it's pinned to you. Try it on for a photo."
          : "Live only: the AI photo needs a FASHN key on the server.";
    ctx.fillText(note, 28, GH + 68, CW - 56);
    if (s === "result" || s === "error") {
      this.button("again", 28, GH + 88, 300, 62, "Back to the mirror", { enabled: !!this.stream });
    } else {
      this.button("photo", 28, GH + 88, 300, 62, "Try it on", { primary: true, enabled: s === "live" && this.tryonEnabled && !!this.fit });
    }
    this.button("close", CW - 100, GH + 88, 72, 62, "×");
  }

  update(dt, time) {
    if (!this.group.visible) return;
    if (this.state === "live") this.detect(time);
    this.draw(time);
    this.texture.needsUpdate = true;
  }
}
