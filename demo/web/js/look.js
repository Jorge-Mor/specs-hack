// The look stage: the room as the camera sees it, full screen, the way the
// glasses show the world. Whatever is worn or hung in view lights up under
// the pointer, and a pinch lifts it out of the picture as a cut-out the
// rest of the demo can turn, try on and buy.
//
// The clothes are found by MediaPipe's multiclass selfie segmenter
// (vendored, runs on the laptop, ~35 ms a frame); garment.js splits them
// into single pieces. Nothing leaves the laptop until a garment is pulled
// out, when one crop of it goes to the server to be looked up.
import * as THREE from "three";
import { FilesetResolver, ImageSegmenter } from "../vendor/mediapipe/vision_bundle.mjs";
import { camera, cameraError } from "./camera.js";
import { colourPlanes, selectGarment, shapeFromMask } from "./garment.js";
import { makeShape } from "./shape.js";

const WORK = 320; // long side of the copy the frame is analysed on
const SEG_EVERY = 1 / 12; // seconds between segmentations
const CLOTHES = 4; // the model's class index for clothes
const FRAME_MAX = 1920; // widest frame kept for cut-outs
const TEX_MAX = 1024; // tallest garment texture
const SEND_MAX = 1024; // long side of what goes to the server

let segmenterPromise = null;
function segmenter() {
  segmenterPromise ??= (async () => {
    const vision = await FilesetResolver.forVisionTasks("vendor/mediapipe/wasm");
    const options = (delegate) => ({
      baseOptions: { modelAssetPath: "vendor/mediapipe/selfie_multiclass_256x256.tflite", delegate },
      runningMode: "VIDEO",
      outputCategoryMask: false,
      outputConfidenceMasks: true,
    });
    try {
      return await ImageSegmenter.createFromOptions(vision, options("GPU"));
    } catch {
      return ImageSegmenter.createFromOptions(vision, options("CPU"));
    }
  })();
  return segmenterPromise;
}

function canvas(w, h, opts) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return opts ? [c, c.getContext("2d", opts)] : [c, c.getContext("2d")];
}

function texture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

let cuts = 0;

export class Look {
  // view: the full-screen 2D canvas behind the 3D scene.
  constructor(view) {
    this.view = view;
    this.ctx = view.getContext("2d");
    this.video = document.createElement("video");
    this.video.muted = true;
    this.video.playsInline = true;
    this.state = "off"; // off → starting → live | error
    this.error = null;
    this.photo = null; // a still standing in for the camera
    this.seq = 0;
    this.seg = null;

    [this.frame, this.frameCtx] = canvas(1, 1);
    [this.work, this.workCtx] = canvas(1, 1, { willReadFrequently: true });
    [this.maskCanvas, this.maskCtx] = canvas(1, 1);
    [this.halo, this.haloCtx] = canvas(1, 1);
    [this.rim, this.rimCtx] = canvas(1, 1);
    [this.dim, this.dimCtx] = canvas(1, 1);
    this.ww = 0;
    this.wh = 0;
    this.conf = null;
    this.planes = null;
    this.rgba = null;
    this.segT = -1;

    this.pointer = null; // {x, y} in CSS pixels, or null when it left
    this.dirty = false;
    this.sel = null; // the garment under the pointer (work pixels)
    this.glow = 0;
    this.frozen = null; // {still, hole, alpha, target}: the moment a garment was pinched

    camera.onSwitch((stream) => {
      if (this.state === "live" && !this.photo) {
        this.video.srcObject = stream;
        this.video.play().catch(() => {});
      }
    });
  }

  get live() {
    return this.state === "live";
  }

  // Opens the camera (the one chosen in camera.js).
  async start() {
    if (this.state === "starting" || (this.live && !this.photo)) return;
    const seq = ++this.seq;
    this.photo = null;
    this.clear();
    this.state = "starting";
    this.error = null;
    try {
      const [stream, seg] = await Promise.all([camera.acquire(this), segmenter()]);
      if (seq !== this.seq) return;
      this.seg = seg;
      this.video.srcObject = stream;
      await this.video.play();
      if (seq !== this.seq) return;
      this.state = "live";
    } catch (err) {
      if (seq !== this.seq) return;
      camera.release(this);
      this.state = "error";
      this.error = cameraError(err);
    }
  }

  // Looks at a still picture instead of the camera.
  // image: anything drawImage takes (an <img>, an ImageBitmap).
  async usePhoto(image, width, height) {
    const seq = ++this.seq;
    camera.release(this);
    this.video.srcObject = null;
    this.clear();
    this.state = "starting";
    this.error = null;
    try {
      this.seg = await segmenter();
    } catch (err) {
      if (seq !== this.seq) return;
      this.state = "error";
      this.error = `The clothes finder didn't load: ${err?.message ?? err}`;
      return;
    }
    if (seq !== this.seq) return;
    const k = Math.min(1, FRAME_MAX / Math.max(width, height));
    const [c, ctx] = canvas(width * k, height * k);
    ctx.drawImage(image, 0, 0, c.width, c.height);
    this.photo = c;
    // A thumbnail, stretched behind the photo as soft colour.
    const [b, bctx] = canvas(64, Math.max(1, Math.round((64 * c.height) / c.width)));
    bctx.drawImage(c, 0, 0, b.width, b.height);
    this.photoBlur = b;
    this.state = "live";
  }

  stop() {
    this.seq++;
    camera.release(this);
    this.video.srcObject = null;
    this.photo = null;
    this.clear();
    this.state = "off";
    this.error = null;
  }

  clear() {
    this.conf = null;
    this.sel = null;
    this.frozen = null;
    this.glow = 0;
    this.segT = -1;
  }

  get srcW() {
    return this.photo ? this.photo.width : this.video.videoWidth;
  }

  get srcH() {
    return this.photo ? this.photo.height : this.video.videoHeight;
  }

  // Source pixels → CSS pixels: the camera fills the screen, a photo is
  // shown whole.
  map() {
    const W = this.view.clientWidth;
    const H = this.view.clientHeight;
    const sw = this.srcW || 1;
    const sh = this.srcH || 1;
    const s = this.photo ? Math.min(W / sw, H / sh) * 0.94 : Math.max(W / sw, H / sh);
    return { s, ox: (W - sw * s) / 2, oy: (H - sh * s) / 2, W, H, sw, sh };
  }

  // CSS pixels → work pixels.
  toWork(x, y) {
    const { s, ox, oy, sw } = this.map();
    const k = this.ww / sw;
    return [((x - ox) / s) * k, ((y - oy) / s) * k];
  }

  // Moves the pointer and answers at once: is it on a garment?
  at(x, y) {
    this.pointer = { x, y };
    if (this.conf && !this.frozen) this.select();
    return this.onGarment;
  }

  setPointer(p) {
    this.pointer = p;
    this.dirty = true;
  }

  // Whether the pointer is on a garment that can be pulled.
  get onGarment() {
    return !!this.sel && !this.frozen;
  }

  analyse(time) {
    const sw = this.srcW;
    const sh = this.srcH;
    const source = this.photo ?? this.video;
    const fk = Math.min(1, FRAME_MAX / sw);
    const fw = Math.round(sw * fk);
    const fh = Math.round(sh * fk);
    if (this.frame.width !== fw || this.frame.height !== fh) {
      this.frame.width = fw;
      this.frame.height = fh;
    }
    this.frameCtx.drawImage(source, 0, 0, fw, fh);
    const wk = WORK / Math.max(sw, sh);
    const ww = Math.max(8, Math.round(sw * wk));
    const wh = Math.max(8, Math.round(sh * wk));
    if (this.ww !== ww || this.wh !== wh) {
      this.ww = this.work.width = this.maskCanvas.width = ww;
      this.wh = this.work.height = this.maskCanvas.height = wh;
      this.halo.width = this.rim.width = this.dim.width = 2 * ww;
      this.halo.height = this.rim.height = this.dim.height = 2 * wh;
      this.conf = null;
      this.planes = null;
    }
    this.workCtx.drawImage(this.frame, 0, 0, ww, wh);
    const res = this.seg.segmentForVideo(this.work, performance.now());
    const m = res.confidenceMasks?.[CLOTHES];
    if (m && m.width === ww && m.height === wh) {
      this.conf ??= new Float32Array(ww * wh);
      this.conf.set(m.getAsFloat32Array());
    }
    res.close();
    this.rgba = this.workCtx.getImageData(0, 0, ww, wh).data;
    this.planes = colourPlanes(this.rgba, ww * wh, this.planes);
    this.segT = time;
    this.dirty = true;
  }

  select() {
    this.dirty = false;
    let sel = null;
    if (this.pointer && this.conf) {
      const [x, y] = this.toWork(this.pointer.x, this.pointer.y);
      sel = selectGarment(this.conf, this.planes, this.ww, this.wh, x, y);
    }
    this.sel = sel;
    if (sel) this.paintMask(sel.mask);
  }

  // The selection as images: a white mask (for cut-outs), a soft halo
  // outside its edge, a fine champagne line on the edge (which shows on
  // white cloth, where a white halo wouldn't), and the rest of the room,
  // to dim it a little.
  paintMask(mask) {
    const { ww, wh } = this;
    const W2 = 2 * ww;
    const H2 = 2 * wh;
    const id = this.maskCtx.createImageData(ww, wh);
    const d = id.data;
    for (let i = 0, p = 0; i < mask.length; i++, p += 4) {
      d[p] = d[p + 1] = d[p + 2] = 255;
      d[p + 3] = mask[i] ? 255 : 0;
    }
    this.maskCtx.putImageData(id, 0, 0);
    const outside = (ctx, spread) => {
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, W2, H2);
      ctx.filter = `blur(${spread}px)`;
      ctx.drawImage(this.maskCanvas, 0, 0, W2, H2);
      ctx.filter = "blur(0.6px)";
      ctx.globalCompositeOperation = "destination-out";
      ctx.drawImage(this.maskCanvas, 0, 0, W2, H2);
      ctx.filter = "none";
    };
    outside(this.haloCtx, 5);
    outside(this.rimCtx, 1.3);
    this.rimCtx.globalCompositeOperation = "source-in";
    this.rimCtx.fillStyle = "#f6dfb4";
    this.rimCtx.fillRect(0, 0, W2, H2);
    const dim = this.dimCtx;
    dim.globalCompositeOperation = "source-over";
    dim.fillStyle = "#0b0a09";
    dim.fillRect(0, 0, W2, H2);
    dim.globalCompositeOperation = "destination-out";
    dim.filter = "blur(2px)";
    dim.drawImage(this.maskCanvas, 0, 0, W2, H2);
    dim.filter = "none";
  }

  // Draws the stage. Call once a frame while the look mode is on.
  update(dt, time) {
    const dpr = Math.min(window.devicePixelRatio, 2);
    const W = this.view.clientWidth;
    const H = this.view.clientHeight;
    if (this.view.width !== Math.round(W * dpr) || this.view.height !== Math.round(H * dpr)) {
      this.view.width = Math.round(W * dpr);
      this.view.height = Math.round(H * dpr);
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const ready = this.live && this.srcW > 0 && (this.photo || this.video.readyState >= 2);
    if (!ready) return;

    if (!this.frozen) {
      if (this.photo ? !this.conf : time - this.segT >= SEG_EVERY) this.analyse(time);
      if (this.dirty) this.select();
    }

    const { s, ox, oy, sw, sh } = this.map();
    const dw = sw * s;
    const dh = sh * s;
    if (this.photo) {
      // Soft colour from the photo itself behind it, then the photo whole.
      const c = Math.max(W / sw, H / sh);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(this.photoBlur, (W - sw * c) / 2 - 40, (H - sh * c) / 2 - 40, sw * c + 80, sh * c + 80);
      ctx.fillStyle = "rgba(12,11,10,0.62)";
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.55)";
      ctx.shadowBlur = 50;
      ctx.shadowOffsetY = 18;
      ctx.drawImage(this.photo, ox, oy, dw, dh);
      ctx.restore();
    } else {
      ctx.drawImage(this.video, ox, oy, dw, dh);
    }

    const f = this.frozen;
    if (f) {
      f.alpha += (f.target - f.alpha) * Math.min(1, dt * (f.target ? 18 : 5));
      ctx.save();
      ctx.globalAlpha = f.alpha;
      ctx.drawImage(f.still, ox, oy, dw, dh);
      ctx.drawImage(f.hole, ox, oy, dw, dh);
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = f.alpha * 0.5;
      ctx.drawImage(f.rim, ox, oy, dw, dh);
      ctx.restore();
      if (!f.target && f.alpha < 0.01) {
        this.frozen = null;
        this.segT = -1;
      }
    }

    // What the pointer is on: the room dims around it, and its edge lights.
    const want = this.sel && !this.frozen ? 1 : 0;
    this.glow += (want - this.glow) * Math.min(1, dt * (want ? 14 : 8));
    if (this.glow > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.glow * 0.4;
      ctx.drawImage(this.dim, ox, oy, dw, dh);
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = this.glow * (0.75 + 0.25 * Math.sin(time * 5));
      ctx.drawImage(this.halo, ox, oy, dw, dh);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = this.glow;
      ctx.drawImage(this.rim, ox, oy, dw, dh);
      ctx.restore();
    }
  }

  // Lifts the garment under the pointer out of the frame, which freezes
  // with a dark gap where the garment was. Returns null when the pointer
  // isn't on one. The caller owns the result: call dispose() when the
  // garment is let go, and release() here once it is out.
  //   assets: what Dress and the mirror need ({id, shape, textures, body})
  //   rect:   {x, y, h} in CSS pixels: the cut-out's top centre and height
  //   photo, cutout: JPEG data URIs for the server (the crop as the camera
  //   saw it, and the garment alone on white)
  capture() {
    const sel = this.sel;
    if (!sel || this.frozen) return null;
    const { ww, wh } = this;
    const up = this.frame.width / ww;
    const shape = shapeFromMask(sel, ww);
    const Hw = sel.y1 - sel.y0 + 1;
    const half = shape.data.W * Hw; // half the texture's width, work pixels
    const th = Math.min(TEX_MAX, Math.max(64, Math.round(Hw * up)));
    const tw = Math.max(16, Math.round(2 * shape.data.W * th));

    // The garment's pixels, then its edge from the mask, softened so the
    // small mask doesn't leave steps on the big cut-out.
    const [front, fctx] = canvas(tw, th, { willReadFrequently: true });
    fctx.drawImage(this.frame, (shape.cx - half) * up, sel.y0 * up, 2 * half * up, Hw * up, 0, 0, tw, th);
    const [edge, ectx] = canvas(tw, th, { willReadFrequently: true });
    ectx.imageSmoothingQuality = "high";
    ectx.filter = `blur(${((0.9 * th) / Hw).toFixed(2)}px)`;
    ectx.drawImage(this.maskCanvas, shape.cx - half, sel.y0, 2 * half, Hw, 0, 0, tw, th);
    const img = fctx.getImageData(0, 0, tw, th);
    const a = ectx.getImageData(0, 0, tw, th).data;
    const px = img.data;
    for (let p = 3; p < px.length; p += 4) {
      const t = Math.min(1, Math.max(0, (a[p] / 255 - 0.4) / 0.2));
      px[p] = 255 * t * t * (3 - 2 * t);
    }
    fctx.putImageData(img, 0, 0);

    // Nobody saw the back. Until a shop's photos say otherwise it is the
    // same shape in the garment's own colour.
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0, p = 0; i < sel.mask.length; i++, p += 4) {
      if (!sel.mask[i]) continue;
      r += this.rgba[p];
      g += this.rgba[p + 1];
      b += this.rgba[p + 2];
    }
    const [back, bctx] = canvas(tw, th);
    bctx.translate(tw, 0);
    bctx.scale(-1, 1);
    bctx.drawImage(front, 0, 0);
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.globalCompositeOperation = "source-atop";
    bctx.fillStyle = `rgba(${Math.round(r / sel.area)},${Math.round(g / sel.area)},${Math.round(b / sel.area)},0.9)`;
    bctx.fillRect(0, 0, tw, th);
    const shade = bctx.createLinearGradient(0, 0, tw, 0);
    shade.addColorStop(0, "rgba(0,0,0,0.18)");
    shade.addColorStop(0.5, "rgba(255,255,255,0.06)");
    shade.addColorStop(1, "rgba(0,0,0,0.18)");
    bctx.fillStyle = shade;
    bctx.fillRect(0, 0, tw, th);

    // What the server looks up: the crop with a little room around it, and
    // the garment alone on white (how shops photograph things).
    const m = 0.08 * Math.max(sel.x1 - sel.x0 + 1, Hw);
    const cx0 = Math.max(0, sel.x0 - m);
    const cy0 = Math.max(0, sel.y0 - m);
    const cw = Math.min(ww, sel.x1 + 1 + m) - cx0;
    const ch = Math.min(wh, sel.y1 + 1 + m) - cy0;
    const sk = Math.min(1, SEND_MAX / (Math.max(cw, ch) * up));
    const [crop, cctx] = canvas(cw * up * sk, ch * up * sk);
    cctx.drawImage(this.frame, cx0 * up, cy0 * up, cw * up, ch * up, 0, 0, crop.width, crop.height);
    const pad = Math.round(0.06 * Math.max(tw, th));
    const wk = Math.min(1, SEND_MAX / (Math.max(tw, th) + 2 * pad));
    const [white, wctx] = canvas((tw + 2 * pad) * wk, (th + 2 * pad) * wk);
    wctx.fillStyle = "#fff";
    wctx.fillRect(0, 0, white.width, white.height);
    wctx.drawImage(front, pad * wk, pad * wk, tw * wk, th * wk);

    // Freeze the moment: the frame as it was, and the gap the garment leaves.
    const [still, sctx] = canvas(this.frame.width, this.frame.height);
    sctx.drawImage(this.frame, 0, 0);
    const [hole, hctx] = canvas(2 * ww, 2 * wh);
    hctx.filter = "blur(1.2px)";
    hctx.drawImage(this.maskCanvas, 0, 0, 2 * ww, 2 * wh);
    hctx.filter = "none";
    hctx.globalCompositeOperation = "source-in";
    hctx.fillStyle = "rgba(10,9,8,0.88)";
    hctx.fillRect(0, 0, 2 * ww, 2 * wh);
    const [rim, rctx] = canvas(2 * ww, 2 * wh);
    rctx.drawImage(this.halo, 0, 0);
    this.frozen = { still, hole, rim, alpha: 0, target: 1 };

    const { s, ox, oy, sw } = this.map();
    const toCss = (sw / ww) * s;
    const textures = { front: texture(front), back: texture(back), painted: null, figure: null };
    return {
      assets: { id: `found-${++cuts}`, shape: makeShape(shape.data), textures, body: shape.body, found: true },
      rect: { x: ox + shape.cx * toCss, y: oy + sel.y0 * toCss, h: Hw * toCss },
      photo: crop.toDataURL("image/jpeg", 0.9),
      cutout: white.toDataURL("image/jpeg", 0.9),
      dispose() {
        textures.front.dispose();
        textures.back.dispose();
      },
    };
  }

  // The garment is out (or settled back): the picture comes back to life.
  release() {
    if (this.frozen) this.frozen.target = 0;
  }

  // For scripted checks: the pullable garment covering the most of the
  // view, as a CSS-pixel point on it, or null.
  probe() {
    if (!this.conf || this.frozen) return null;
    let best = null;
    for (let gy = 1; gy < 8; gy++) {
      for (let gx = 1; gx < 10; gx++) {
        const wx = (gx / 10) * this.ww;
        const wy = (gy / 8) * this.wh;
        const sel = selectGarment(this.conf, this.planes, this.ww, this.wh, wx, wy);
        if (sel && (!best || sel.area > best.area)) best = { area: sel.area, wx, wy };
      }
    }
    if (!best) return null;
    const { s, ox, oy, sw } = this.map();
    const k = (sw / this.ww) * s;
    return { x: Math.round(ox + best.wx * k), y: Math.round(oy + best.wy * k), share: Number((best.area / (this.ww * this.wh)).toFixed(3)) };
  }
}
