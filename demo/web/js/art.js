// Procedural art: the portrait, the plaque and the woven label. The dress
// itself comes from the product photos; the portrait cuts its patch from the
// same cut-out so the brushstroke lifts off the canvas without a seam.
import { W, halfWidth } from "./shape.js";

// Painting canvas: 1 px = 1 mm, 0.9 m × 1.2 m.
export const PAINTING = { width: 0.9, height: 1.2, px: 1000 };
// Where the dress sits in the painting: the top of its fabric (metres from
// the painting centre) and its height in metres. A floor-length gown on a
// figure two-thirds life size.
export const DRESS_IN_PAINTING = { x: 0, y: 0.285, scale: 0.75 };

export const STORE = { brand: "DIANE VON FURSTENBERG", line2: "BRUXELLES · RUE DU GRAND CERF" };

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

// A loaded brush: a few bristle lines along a gently curved path.
function stroke(ctx, r, x1, y1, x2, y2, width, color, alpha) {
  const mx = (x1 + x2) / 2 + (r() - 0.5) * width * 1.5;
  const my = (y1 + y2) / 2 + (r() - 0.5) * width * 1.5;
  const bristles = Math.max(2, Math.round(width / 3));
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  for (let b = 0; b < bristles; b++) {
    const o = (b / (bristles - 1) - 0.5) * width;
    const nx = -(y2 - y1);
    const ny = x2 - x1;
    const len = Math.hypot(nx, ny) || 1;
    const ox = (nx / len) * o;
    const oy = (ny / len) * o;
    ctx.globalAlpha = alpha * (0.55 + r() * 0.45);
    ctx.lineWidth = Math.max(1, (width / bristles) * (0.8 + r() * 0.8));
    ctx.beginPath();
    ctx.moveTo(x1 + ox, y1 + oy);
    ctx.quadraticCurveTo(mx + ox, my + oy, x2 + ox, y2 + oy);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function hsl(h, s, l) {
  return `hsl(${h.toFixed(1)} ${s.toFixed(1)}% ${l.toFixed(1)}%)`;
}

// ── Portrait ────────────────────────────────────────────────────────────────

const PX = PAINTING.px;
const px = (x) => (x + PAINTING.width / 2) * PX;
const py = (y) => (PAINTING.height / 2 - y) * PX;
// Dress-local (x, v) → painting pixels.
const dx = (x) => px(DRESS_IN_PAINTING.x + x * DRESS_IN_PAINTING.scale);
const dy = (v) => py(DRESS_IN_PAINTING.y - v * DRESS_IN_PAINTING.scale);
const dw = (v) => halfWidth(v) * DRESS_IN_PAINTING.scale * PX;

function cloud(ctx, r, cx, cy, size) {
  for (let i = 0; i < 26; i++) {
    const x = cx + (r() - 0.5) * size * 2.2;
    const y = cy + (r() - 0.6) * size * 0.7;
    const rad = size * (0.25 + r() * 0.35);
    const g = ctx.createRadialGradient(x - rad * 0.3, y - rad * 0.4, rad * 0.1, x, y, rad);
    g.addColorStop(0, "rgba(255,255,255,0.95)");
    g.addColorStop(0.7, "rgba(236,240,246,0.9)");
    g.addColorStop(1, "rgba(200,212,228,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Brussels Town Hall tower on the horizon (Grand-Place), as a silhouette.
function townHall(ctx, x, base) {
  ctx.fillStyle = "rgba(92,104,128,0.85)";
  ctx.fillRect(x - 70, base - 60, 140, 60);
  ctx.fillRect(x - 14, base - 150, 28, 90);
  ctx.fillRect(x - 10, base - 200, 20, 50);
  ctx.beginPath();
  ctx.moveTo(x - 9, base - 200);
  ctx.lineTo(x, base - 285);
  ctx.lineTo(x + 9, base - 200);
  ctx.fill();
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(x - 70 + i * 26, base - 70, 10, 12);
  }
}

function skin(ctx, path, light) {
  const g = ctx.createLinearGradient(light[0], light[1], light[2], light[3]);
  g.addColorStop(0, "#f2c6a4");
  g.addColorStop(1, "#c98c6c");
  ctx.fillStyle = g;
  ctx.fill(path);
}

function limb(points, widths) {
  // A tapered limb through points, widths per point.
  const left = [];
  const right = [];
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i];
    const [nx0, ny0] = points[Math.min(i + 1, points.length - 1)];
    const [px0, py0] = points[Math.max(i - 1, 0)];
    let ddx = nx0 - px0;
    let ddy = ny0 - py0;
    const len = Math.hypot(ddx, ddy) || 1;
    ddx /= len;
    ddy /= len;
    left.push([x - ddy * widths[i], y + ddx * widths[i]]);
    right.push([x + ddy * widths[i], y - ddx * widths[i]]);
  }
  const p = new Path2D();
  [...left, ...right.reverse()].forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
}

// The dress cut-out (dress-front.png alpha) as a solid silhouette in the
// painting's pixels. The mesh stretches each texture row to its half width,
// so drawing the texture over x ∈ [-W, W] lands its edge on the mesh edge.
function silhouette(dressImage, color, grow = 1) {
  const s = DRESS_IN_PAINTING.scale * PX;
  const w = 2 * W * s * grow;
  const h = s * (1 + (grow - 1) * 0.3);
  const c = canvas(PAINTING.width * PX, PAINTING.height * PX);
  const ctx = c.getContext("2d");
  ctx.drawImage(dressImage, dx(0) - w / 2, dy(0) - (h - s) / 2, w, h);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

// patch: "linen" shows primed canvas and the underdrawing where the dress was;
// "void" leaves a dark hole, which is what a physical print needs under an
// additive display (dark reads as see-through, so the virtual dress stays
// vivid and its absence reads as a hole).
// dressImage: the loaded dress-front.png, whose alpha shapes the patch.
// scale: pixels per millimetre (1 for the Lens texture, 5 for a 0.9 × 1.2 m
// print at ~127 dpi). Drawing coordinates stay in millimetres.
export function portraitTexture({ dressImage, patch = "linen", scale = 1 }) {
  const Wd = PAINTING.width * PX;
  const H = PAINTING.height * PX;
  const c = canvas(Wd * scale, H * scale);
  const ctx = c.getContext("2d");
  ctx.scale(scale, scale);
  const r = rng(7);

  // Sky.
  const sky = ctx.createLinearGradient(0, 0, 0, 880);
  sky.addColorStop(0, "#4f82c4");
  sky.addColorStop(1, "#cfe3f1");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, Wd, 900);
  cloud(ctx, r, 170, 160, 90);
  cloud(ctx, r, 720, 110, 70);
  cloud(ctx, r, 780, 430, 100);
  cloud(ctx, r, 110, 560, 60);

  // Sea, horizon and the tower.
  townHall(ctx, 130, 880);
  const sea = ctx.createLinearGradient(0, 880, 0, 935);
  sea.addColorStop(0, "#6e93ad");
  sea.addColorStop(1, "#a5bfcd");
  ctx.fillStyle = sea;
  ctx.fillRect(0, 880, Wd, 55);
  // Terrace.
  ctx.fillStyle = "#c7a272";
  ctx.fillRect(0, 935, Wd, H - 935);
  for (let i = 0; i < 260; i++) {
    const y = 940 + r() * (H - 945);
    const x = r() * Wd;
    stroke(ctx, r, x, y, x + 30 + r() * 60, y + (r() - 0.5) * 6, 4 + r() * 6, hsl(32 + r() * 8, 40, 52 + r() * 14), 0.35);
  }
  ctx.strokeStyle = "rgba(110,80,50,0.5)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 936);
  ctx.lineTo(Wd, 936);
  ctx.stroke();

  // Shadow under the figure.
  const hem = dy(1);
  ctx.fillStyle = "rgba(70,45,25,0.35)";
  ctx.beginPath();
  ctx.ellipse(dx(0) + 15, hem + 6, dw(1) * 1.1, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Arms: from under the shoulder ruffle down beside the skirt.
  const cx = dx(0);
  for (const s of [-1, 1]) {
    const shoulder = [cx + s * dw(0.07) * 0.82, dy(0.06)];
    const elbow = [cx + s * (dw(0.26) + 16), dy(0.27)];
    const wrist = [cx + s * (dw(0.42) + 12), dy(0.42)];
    const arm = limb([shoulder, elbow, wrist], [17, 13, 10]);
    skin(ctx, arm, [cx - s * 40, shoulder[1], cx + s * 160, wrist[1]]);
    ctx.beginPath();
    ctx.ellipse(wrist[0] + s * 2, wrist[1] + 18, 11, 19, -s * 0.15, 0, Math.PI * 2);
    ctx.fillStyle = "#e3b293";
    ctx.fill();
  }

  // Neck, shoulders and chest: what shows through the neckline and between
  // the straps.
  const top = dy(0);
  const torso = new Path2D();
  torso.moveTo(cx - 22, top - 55);
  torso.lineTo(cx + 22, top - 55);
  torso.lineTo(cx + 24, top - 10);
  torso.quadraticCurveTo(cx + dw(0.06) * 0.9, top, cx + dw(0.08) * 0.85, dy(0.08));
  torso.lineTo(cx + dw(0.2) * 0.9, dy(0.3));
  torso.lineTo(cx - dw(0.2) * 0.9, dy(0.3));
  torso.lineTo(cx - dw(0.08) * 0.85, dy(0.08));
  torso.quadraticCurveTo(cx - dw(0.06) * 0.9, top, cx - 24, top - 10);
  torso.closePath();
  skin(ctx, torso, [cx - 60, top - 40, cx + 60, dy(0.2)]);

  // Hair, bowler hat and the apple where the face should be.
  const head = top - 95;
  ctx.fillStyle = "#5a2d1a";
  ctx.beginPath();
  ctx.ellipse(cx, head - 14, 70, 64, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2b2f3a";
  ctx.beginPath();
  ctx.ellipse(cx, head - 68, 92, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx, head - 90, 58, 44, 0, Math.PI, 0);
  ctx.fillRect(cx - 58, head - 92, 116, 24);
  ctx.fill();
  ctx.fillStyle = "#3d4452";
  ctx.fillRect(cx - 58, head - 82, 116, 8);
  const apple = ctx.createRadialGradient(cx - 18, head - 22, 8, cx, head - 2, 62);
  apple.addColorStop(0, "#c8f06a");
  apple.addColorStop(0.6, "#6fb33a");
  apple.addColorStop(1, "#3c7a22");
  ctx.fillStyle = apple;
  ctx.beginPath();
  ctx.ellipse(cx, head, 56, 52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#4a3018";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, head - 48);
  ctx.quadraticCurveTo(cx + 2, head - 58, cx + 8, head - 64);
  ctx.stroke();
  ctx.fillStyle = "#4f9a33";
  ctx.beginPath();
  ctx.ellipse(cx + 20, head - 54, 14, 6, -0.5, 0, Math.PI * 2);
  ctx.fill();

  // The patch the dress leaves behind: a graphite underdrawing ring, then
  // primed linen (or a dark void) in the dress's exact cut-out.
  const ink = patch === "void" ? "rgba(220,220,230,0.6)" : "rgba(70,70,70,0.7)";
  ctx.drawImage(silhouette(dressImage, ink, 1.012), 0, 0);
  const fill = silhouette(dressImage, patch === "void" ? "#07070a" : "#ece3cf", 0.99);
  if (patch !== "void") {
    const f = fill.getContext("2d");
    f.globalCompositeOperation = "source-atop";
    for (let i = 0; i < 4000; i++) {
      const x = cx - 160 + r() * 320;
      const y = top + r() * (hem - top);
      f.fillStyle = r() < 0.5 ? "rgba(160,140,110,0.10)" : "rgba(255,255,255,0.18)";
      f.fillRect(x, y, r() < 0.5 ? 6 : 1, r() < 0.5 ? 1 : 6);
    }
  }
  const f = fill.getContext("2d");
  f.globalCompositeOperation = "source-atop";
  f.save();
  f.translate(cx, dy(0.62));
  f.rotate(-0.06);
  f.fillStyle = patch === "void" ? "rgba(235,230,220,0.8)" : "rgba(60,55,50,0.8)";
  f.font = "italic 24px 'Snell Roundhand', 'Apple Chancery', 'Brush Script MT', cursive";
  f.textAlign = "center";
  f.fillText("Ceci n'est pas une robe.", 0, 0);
  f.restore();
  ctx.drawImage(fill, 0, 0);

  // Varnish and canvas grain over everything.
  for (let i = 0; i < 900; i++) {
    const x = r() * Wd;
    const y = r() * H;
    stroke(ctx, r, x, y, x + (r() - 0.5) * 40, y + (r() - 0.5) * 40, 2 + r() * 4, r() < 0.5 ? "#ffffff" : "#000000", 0.035);
  }
  return c;
}

export function plaqueTexture() {
  const c = canvas(640, 140);
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 640, 140);
  g.addColorStop(0, "#b8975a");
  g.addColorStop(0.5, "#e2c88c");
  g.addColorStop(1, "#a5834a");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 640, 140);
  ctx.fillStyle = "#3b2a12";
  ctx.textAlign = "center";
  ctx.font = "italic 44px Didot, 'Bodoni 72', Georgia, serif";
  ctx.fillText("Ceci n'est pas une robe.", 320, 64);
  ctx.font = "22px Didot, 'Bodoni 72', Georgia, serif";
  ctx.fillText("after Diane von Furstenberg, Sofia · Bruxelles, 2026", 320, 108);
  return c;
}

// Woven label sewn into the back neckline (the small tag on the dress).
// Ivory, not dark: on an additive display a dark label would be see-through.
export function tagTexture() {
  const c = canvas(400, 240);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#f4ead5";
  ctx.fillRect(0, 0, 400, 240);
  const r = rng(3);
  for (let y = 0; y < 240; y += 3) {
    ctx.fillStyle = `rgba(120,90,40,${0.03 + r() * 0.03})`;
    ctx.fillRect(0, y, 400, 1);
  }
  ctx.setLineDash([10, 7]);
  ctx.strokeStyle = "rgba(150,40,30,0.8)";
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, 376, 216);
  ctx.setLineDash([]);
  ctx.fillStyle = "#9c1d16";
  ctx.textAlign = "center";
  ctx.font = "600 34px Didot, 'Bodoni 72', Georgia, serif";
  ctx.fillText("DIANE", 200, 92);
  ctx.fillText("VON FURSTENBERG", 200, 136);
  ctx.font = "20px 'Avenir Next', Helvetica, sans-serif";
  ctx.fillStyle = "#5b4630";
  ctx.fillText("100% VISCOSE · BRUXELLES", 200, 190);
  return c;
}

export function weave(ctx, w, h) {
  ctx.fillStyle = "#14161f";
  ctx.fillRect(0, 0, w, h);
  const r = rng(3);
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = `rgba(255,255,255,${0.015 + r() * 0.02})`;
    ctx.fillRect(0, y, w, 1);
  }
  ctx.setLineDash([10, 7]);
  ctx.strokeStyle = "rgba(233,196,106,0.7)";
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, w - 24, h - 24);
  ctx.setLineDash([]);
}
