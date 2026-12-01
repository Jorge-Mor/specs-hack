// The mirror: a gilded cheval glass that stands beside you. Live, it shows
// the laptop webcam the way a mirror would, with the chosen dress pinned to
// your shoulders and hips (MediaPipe pose, vendored, runs offline). "Try it
// on" sends one photo and the dress to the backend, which asks FASHN's
// virtual try-on for a picture of you wearing it; the glass then shows that.
// The camera stops as soon as the mirror closes, and photos are never kept.
import * as THREE from "three";
import { FilesetResolver, PoseLandmarker } from "../vendor/mediapipe/vision_bundle.mjs";
import * as api from "./api.js";

// The glass and the bar under it, in millimetres (= canvas pixels).
const GW = 620;
const GH = 1100;
const BAR = 170;
const CW = GW;
const CH = GH + BAR;
export const MIRROR_SIZE = { w: CW / 1000, h: CH / 1000 };

const GOLD = "#e9c46a";
const CREAM = "#f4ead5";
const MUTED = "#a39e92";
const BAD = "#ff8f7d";
const SERIF = "Didot, 'Bodoni 72', Georgia, serif";
const SANS = "'Avenir Next', 'Helvetica Neue', Helvetica, sans-serif";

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

export class Mirror {
  // onEvent(type, data): rehearsal log. onClosed(dress): the wearer closed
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
    // Gilded frame and a foot, so it stands like a cheval glass.
    const gilt = new THREE.MeshStandardMaterial({ color: 0xb08a43, metalness: 0.8, roughness: 0.3 });
    const t = 0.045;
    const { w, h } = MIRROR_SIZE;
    for (const [bw, bh, x, y] of [
      [w + 2 * t, t, 0, h / 2 + t / 2],
      [w + 2 * t, t, 0, -h / 2 - t / 2],
      [t, h, -w / 2 - t / 2, 0],
      [t, h, w / 2 + t / 2, 0],
    ]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.04), gilt);
      bar.position.set(x, y, -0.015);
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
    this.fit = null; // smoothed dress placement on the glass
    this.lastDetect = -1;
    this.pose = null;
    this.seq = 0;
  }

  get isOpen() {
    return this.group.visible;
  }

  // dress: catalog entry; assets: loadDressAssets result; pose: {pos, quat}.
  async open(dress, assets, pose) {
    this.dress = dress;
    this.assets = assets;
    this.group.position.copy(pose.pos);
    this.group.quaternion.copy(pose.quat);
    this.group.visible = true;
    this.result = null;
    this.error = null;
    this.fit = null;
    this.onEvent("mirror_opened", { dress: dress.id });
    if (this.stream) {
      this.state = "live";
      return;
    }
    this.state = "starting";
    const seq = ++this.seq;
    try {
      const [stream] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" }, audio: false }),
        landmarker(),
      ]);
      if (seq !== this.seq || !this.group.visible) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.stream = stream;
      this.video.srcObject = stream;
      await this.video.play();
      this.state = "live";
    } catch (err) {
      this.state = "error";
      this.error = err?.name === "NotAllowedError" ? "The mirror needs the camera. Allow it in the browser and try again." : `No camera: ${err?.message ?? err}`;
    }
  }

  close() {
    this.seq++;
    this.group.visible = false;
    this.state = "off";
    this.result = null;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
      this.video.srcObject = null;
    }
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
      this.onEvent("mirror_closed", { dress: this.dress.id });
      this.close();
      this.onClosed(this.dress);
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

  // Where the dress goes on the glass: its top-centre, its scale (glass
  // pixels per dress height) and its tilt, from the shoulders and, when
  // they're in view, the hips. The dress's own photo tells us where its
  // shoulders and hips sat on the model.
  placeDress(c) {
    if (!this.pose) return null;
    const { lm } = this.pose;
    const F = this.assets.shape.FIGURE;
    const tall = F.v1 - F.v0;
    const vS = F.v0 + SHOULDER * tall;
    const vH = F.v0 + HIP * tall;
    const ls = this.toGlass(lm[L_SHOULDER], c);
    const rs = this.toGlass(lm[R_SHOULDER], c);
    const sMid = { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 };
    const across = { x: rs.x - ls.x, y: rs.y - ls.y };
    const span = Math.hypot(across.x, across.y);
    let down = { x: -across.y / span, y: across.x / span };
    if (down.y < 0) down = { x: -down.x, y: -down.y };
    let k = span / (SHOULDER_SPAN * tall);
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

  drawLive(time) {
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
      ctx.scale(-1, 1); // a mirror shows the dress the other way round too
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
    this.frozen = document.createElement("canvas");
    this.frozen.width = GW;
    this.frozen.height = GH;
    this.frozen.getContext("2d").drawImage(this.canvas, 0, 0, GW, GH, 0, 0, GW, GH);
    this.state = "fitting";
    this.busySince = performance.now();
    const photo = this.photo();
    const out = await api.tryOn(this.dress.id, photo);
    const seconds = (performance.now() - this.busySince) / 1000;
    this.onEvent("tryon_result", { dress: this.dress.id, status: out.status, code: out.code, seconds: Number(seconds.toFixed(1)) });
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

  glassNote(text, color = CREAM) {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = "rgba(10,10,14,0.6)";
    ctx.fillRect(0, GH / 2 - 60, GW, 120);
    ctx.fillStyle = color;
    ctx.font = `24px ${SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const words = text.split(" ");
    const lines = [];
    let line = "";
    for (const w of words) {
      const t = line ? `${line} ${w}` : w;
      if (ctx.measureText(t).width > GW - 60 && line) {
        lines.push(line);
        line = w;
      } else line = t;
    }
    lines.push(line);
    lines.forEach((l, i) => ctx.fillText(l, GW / 2, GH / 2 + (i - (lines.length - 1) / 2) * 32));
    ctx.restore();
  }

  button(id, x, y, w, h, label, { primary = false, enabled = true } = {}) {
    const ctx = this.ctx;
    const hover = this.hoverId === id && enabled;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    if (primary) {
      ctx.fillStyle = enabled ? (hover ? "#f6d98c" : GOLD) : "#5a5444";
      ctx.fill();
      ctx.fillStyle = "#14161f";
    } else {
      ctx.fillStyle = hover ? "rgba(233,196,106,0.18)" : "rgba(255,255,255,0.05)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = enabled ? GOLD : "#5a5444";
      ctx.stroke();
      ctx.fillStyle = enabled ? CREAM : MUTED;
    }
    ctx.font = `600 26px ${SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    ctx.restore();
    this.buttons.push({ id, x, y, w, h, enabled });
  }

  spinner(x, y, time) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 4);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 1.4);
    ctx.stroke();
    ctx.restore();
  }

  draw(time) {
    const ctx = this.ctx;
    this.buttons = [];
    ctx.fillStyle = "#0d0d10";
    ctx.fillRect(0, 0, CW, CH);

    const s = this.state;
    if (s === "live") this.drawLive(time);
    else if (s === "fitting") {
      ctx.drawImage(this.frozen, 0, 0);
      ctx.fillStyle = "rgba(10,10,14,0.55)";
      ctx.fillRect(0, 0, GW, GH);
      this.spinner(GW / 2, GH / 2 - 40, time);
      ctx.fillStyle = CREAM;
      ctx.font = `26px ${SANS}`;
      ctx.textAlign = "center";
      ctx.fillText(`Fitting the ${this.dress.name}…`, GW / 2, GH / 2 + 40);
      ctx.fillStyle = MUTED;
      ctx.font = `19px ${SANS}`;
      ctx.fillText(`${Math.floor((performance.now() - this.busySince) / 1000)} s · usually 15 s, up to a minute`, GW / 2, GH / 2 + 74);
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
      this.glassNote(this.error, BAD);
    }

    // Glass sheen.
    const sheen = ctx.createLinearGradient(0, 0, GW, GH);
    sheen.addColorStop(0, "rgba(255,255,255,0.08)");
    sheen.addColorStop(0.35, "rgba(255,255,255,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, GW, GH);

    // The bar under the glass: what this is and what you can do.
    ctx.fillStyle = "#14161f";
    ctx.fillRect(0, GH, CW, BAR);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = GOLD;
    ctx.font = `italic 24px ${SERIF}`;
    const title = s === "result" ? `You, in the ${this.dress.name}` : this.dress.name;
    ctx.fillText(title, 28, GH + 40);
    ctx.fillStyle = MUTED;
    ctx.font = `16px ${SANS}`;
    const note =
      s === "result"
        ? "AI try-on by FASHN: a preview, not a fitting."
        : this.tryonEnabled
          ? "Live: the dress pinned to you. Try it on for a photo."
          : "Live only: the AI photo needs a FASHN key on the server.";
    ctx.fillText(note, 28, GH + 66);
    if (s === "result" || s === "error") {
      this.button("again", 28, GH + 86, 300, 64, "Back to the mirror", { enabled: !!this.stream });
    } else {
      this.button("photo", 28, GH + 86, 300, 64, "Try it on", { primary: true, enabled: s === "live" && this.tryonEnabled && !!this.fit });
    }
    this.button("close", CW - 92, GH + 86, 64, 64, "×");
  }

  update(dt, time) {
    if (!this.group.visible) return;
    if (this.state === "live") this.detect(time);
    this.draw(time);
    this.texture.needsUpdate = true;
  }
}
