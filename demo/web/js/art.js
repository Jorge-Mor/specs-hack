// Procedural art: the portrait, the dress fabric (front and back) and the
// plaque. Everything is drawn from the same dress silhouette as the mesh so
// the brushstroke lifts off the canvas without a seam.
import { W, halfWidth, neckline } from "./shape.js";

// Painting canvas: 1 px = 1 mm, 0.9 m × 1.2 m.
export const PAINTING = { width: 0.9, height: 1.2, px: 1000 };
// Where the dress sits in the painting: neckline centre (metres from the
// painting centre) and dress-local units → metres.
export const DRESS_IN_PAINTING = { x: 0, y: 0.26, scale: 0.48 };

// Front texture cells for the dress: x ∈ [-W, W] → [0, 512], v → [0, 1024].
const TEX_W = 512;
const TEX_H = 1024;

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

// ── Dress fabric ────────────────────────────────────────────────────────────

const tx = (x) => (0.5 + (0.5 * x) / W) * TEX_W;
const ty = (v) => v * TEX_H;

function fabricBase(ctx, r, mirrored) {
  ctx.fillStyle = "#d8321f";
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  // Skirt folds follow lines of constant x / halfWidth(v).
  for (let i = 0; i < 46; i++) {
    const f = r() * 2 - 1;
    const light = (mirrored ? -f : f) < 0;
    const l = light ? 52 + r() * 14 : 30 + r() * 10;
    const color = hsl(6 + r() * 6, 72 + r() * 10, l);
    let v = 0.4 + r() * 0.15;
    while (v < 1) {
      const v2 = Math.min(1, v + 0.05 + r() * 0.08);
      stroke(ctx, r, tx(f * halfWidth(v)), ty(v), tx(f * halfWidth(v2)), ty(v2), 6 + r() * 12, color, 0.35);
      v = v2;
    }
  }
  // Bodice: short strokes that wrap around the torso.
  for (let i = 0; i < 260; i++) {
    const v = r() * 0.42;
    const f = r() * 2 - 1;
    const x = tx(f * halfWidth(v));
    const y = ty(v);
    const light = (mirrored ? -f : f) < -0.1;
    const color = hsl(6 + r() * 5, 74, light ? 50 + r() * 12 : 34 + r() * 10);
    stroke(ctx, r, x - 10, y - 3 + r() * 6, x + 10, y - 3 + r() * 6, 4 + r() * 6, color, 0.4);
  }
  // Waist band.
  for (let i = 0; i < 40; i++) {
    const y = ty(0.295 + r() * 0.035);
    stroke(ctx, r, tx(-0.13), y, tx(0.13), y + (r() - 0.5) * 4, 3 + r() * 4, hsl(2, 70, 24 + r() * 10), 0.5);
  }
  // Light from the upper left.
  const g = ctx.createLinearGradient(0, 0, TEX_W, 0);
  g.addColorStop(0, mirrored ? "rgba(60,0,0,0.28)" : "rgba(255,190,150,0.22)");
  g.addColorStop(0.5, "rgba(0,0,0,0)");
  g.addColorStop(1, mirrored ? "rgba(255,190,150,0.22)" : "rgba(60,0,0,0.28)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, TEX_W, TEX_H);
  // Hem trim.
  for (let i = 0; i < 30; i++) {
    const y = ty(0.985 + r() * 0.012);
    stroke(ctx, r, tx(-0.37), y, tx(0.37), y, 3 + r() * 3, hsl(10, 80, 62 + r() * 10), 0.6);
  }
}

// Neckline binding. No side contours: the texture is stretched where the
// front meets the back, so a side line would smear into a wide stripe.
function contour(ctx, top) {
  ctx.strokeStyle = "#6e1206";
  ctx.lineWidth = 6;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  for (let i = 0; i <= 64; i++) {
    const theta = -Math.PI / 2 + (i / 64) * Math.PI;
    const v = top(theta);
    const x = tx(halfWidth(v) * Math.sin(theta));
    if (i === 0) ctx.moveTo(x, ty(v));
    else ctx.lineTo(x, ty(v));
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export function dressFrontTexture() {
  const c = canvas(TEX_W, TEX_H);
  const ctx = c.getContext("2d");
  const r = rng(11);
  fabricBase(ctx, r, false);
  contour(ctx, (theta) => neckline(theta));
  return c;
}

// Viewed from behind: x is mirrored (see backUV), so draw as seen from behind.
export function dressBackTexture(pearlVs) {
  const c = canvas(TEX_W, TEX_H);
  const ctx = c.getContext("2d");
  const r = rng(29);
  fabricBase(ctx, r, true);
  contour(ctx, (theta) => neckline(theta + Math.PI));
  // Button placket down the centre back.
  const x0 = tx(0);
  ctx.globalAlpha = 0.7;
  ctx.strokeStyle = "#7a1508";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x0 - 7, ty(0.03));
  ctx.lineTo(x0 - 7, ty(0.47));
  ctx.stroke();
  ctx.strokeStyle = "#f07a5c";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0 + 7, ty(0.03));
  ctx.lineTo(x0 + 7, ty(0.47));
  ctx.stroke();
  // Contact shadows under the pearls.
  ctx.fillStyle = "#5a0c03";
  for (const v of pearlVs) {
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.ellipse(x0 + 2, ty(v) + 5, 9, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return c;
}

// ── Portrait ────────────────────────────────────────────────────────────────

const PX = PAINTING.px;
const px = (x) => (x + PAINTING.width / 2) * PX;
const py = (y) => (PAINTING.height / 2 - y) * PX;
const dressPx = (x, v) => [
  px(DRESS_IN_PAINTING.x + x * DRESS_IN_PAINTING.scale),
  py(DRESS_IN_PAINTING.y - v * DRESS_IN_PAINTING.scale),
];

// The flat dress outline in painting pixels, inset slightly so the patch
// never peeks out around the brushstroke.
function dressSilhouette(inset = 0.004) {
  const path = new Path2D();
  const pts = [];
  for (let i = 0; i <= 64; i++) {
    const theta = Math.PI / 2 + (i / 64) * Math.PI;
    const v = neckline(theta) + inset;
    pts.push(dressPx((halfWidth(v) - inset) * Math.sin(theta), v));
  }
  for (let v = inset; v <= 1 - inset; v += 0.01) pts.push(dressPx(-(halfWidth(v) - inset), v));
  pts.push(dressPx(-(halfWidth(1) - inset), 1 - inset));
  pts.push(dressPx(halfWidth(1) - inset, 1 - inset));
  for (let v = 1 - inset; v >= inset; v -= 0.01) pts.push(dressPx(halfWidth(v) - inset, v));
  pts.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
  return { path, pts };
}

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
    let dx = nx0 - px0;
    let dy = ny0 - py0;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    left.push([x - dy * widths[i], y + dx * widths[i]]);
    right.push([x + dy * widths[i], y - dx * widths[i]]);
  }
  const p = new Path2D();
  [...left, ...right.reverse()].forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
}

// patch: "linen" shows primed canvas and the underdrawing where the dress was;
// "void" leaves a dark hole, which is what a physical print needs under an
// additive display (dark reads as see-through, so the virtual dress stays
// vivid and its absence reads as a hole).
// scale: pixels per millimetre (1 for the Lens texture, 5 for a 0.9 × 1.2 m
// print at ~127 dpi). Drawing coordinates stay in millimetres.
export function portraitTexture({ patch = "linen", scale = 1 } = {}) {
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
  cloud(ctx, r, 700, 110, 70);
  cloud(ctx, r, 760, 420, 110);
  cloud(ctx, r, 120, 560, 60);

  // Sea, horizon and the tower.
  townHall(ctx, 150, 880);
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
  ctx.fillStyle = "rgba(70,45,25,0.35)";
  ctx.beginPath();
  ctx.ellipse(470, 1078, 120, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs and shoes.
  for (const s of [-1, 1]) {
    const leg = limb(
      [[450 + s * 38, 780], [450 + s * 40, 930], [450 + s * 42, 1060]],
      [20, 15, 11],
    );
    skin(ctx, leg, [400, 800, 500, 800]);
    ctx.fillStyle = "#8f1c12";
    ctx.beginPath();
    ctx.ellipse(450 + s * 46, 1066, 22, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Arms, held a little away from the skirt.
  for (const s of [-1, 1]) {
    const arm = limb(
      [[450 + s * 70, 352], [450 + s * 112, 455], [450 + s * 150, 548]],
      [17, 13, 10],
    );
    skin(ctx, arm, [450 - s * 40, 350, 450 + s * 160, 550]);
    ctx.beginPath();
    ctx.ellipse(450 + s * 158, 566, 12, 20, -s * 0.4, 0, Math.PI * 2);
    ctx.fillStyle = "#e3b293";
    ctx.fill();
  }

  // Shoulders, neck.
  const torso = new Path2D();
  torso.moveTo(380, 360);
  torso.quadraticCurveTo(388, 330, 428, 322);
  torso.lineTo(428, 270);
  torso.lineTo(472, 270);
  torso.lineTo(472, 322);
  torso.quadraticCurveTo(512, 330, 520, 360);
  torso.closePath();
  skin(ctx, torso, [400, 300, 520, 360]);

  // Hair, bowler hat and the apple where the face should be.
  ctx.fillStyle = "#5a2d1a";
  ctx.beginPath();
  ctx.ellipse(450, 236, 70, 64, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2b2f3a";
  ctx.beginPath();
  ctx.ellipse(450, 182, 92, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(450, 160, 58, 44, 0, Math.PI, 0);
  ctx.fillRect(392, 158, 116, 24);
  ctx.fill();
  ctx.fillStyle = "#3d4452";
  ctx.fillRect(392, 168, 116, 8);
  const apple = ctx.createRadialGradient(432, 228, 8, 450, 248, 62);
  apple.addColorStop(0, "#c8f06a");
  apple.addColorStop(0.6, "#6fb33a");
  apple.addColorStop(1, "#3c7a22");
  ctx.fillStyle = apple;
  ctx.beginPath();
  ctx.ellipse(450, 250, 56, 52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#4a3018";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(450, 202);
  ctx.quadraticCurveTo(452, 192, 458, 186);
  ctx.stroke();
  ctx.fillStyle = "#4f9a33";
  ctx.beginPath();
  ctx.ellipse(470, 196, 14, 6, -0.5, 0, Math.PI * 2);
  ctx.fill();

  // The patch the dress leaves behind.
  const { path } = dressSilhouette();
  const { pts } = dressSilhouette(0.014);
  if (patch === "void") {
    ctx.fillStyle = "#07070a";
    ctx.fill(path);
  } else {
    ctx.fillStyle = "#ece3cf";
    ctx.fill(path);
    ctx.save();
    ctx.clip(path);
    for (let i = 0; i < 2600; i++) {
      const x = 250 + r() * 400;
      const y = 330 + r() * 500;
      ctx.fillStyle = r() < 0.5 ? "rgba(160,140,110,0.10)" : "rgba(255,255,255,0.18)";
      ctx.fillRect(x, y, r() < 0.5 ? 6 : 1, r() < 0.5 ? 1 : 6);
    }
    ctx.restore();
  }
  // Underdrawing: a loose graphite outline and the caption.
  ctx.strokeStyle = patch === "void" ? "rgba(220,220,230,0.55)" : "rgba(70,70,70,0.65)";
  ctx.lineWidth = 1.6;
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => {
      const jx = x + (r() - 0.5) * 2.5;
      const jy = y + (r() - 0.5) * 2.5;
      if (i) ctx.lineTo(jx, jy);
      else ctx.moveTo(jx, jy);
    });
    ctx.closePath();
    ctx.stroke();
  }
  // The caption sits low in the skirt, where the patch is wide enough, and is
  // clipped to it so no letter peeks out around the painted dress.
  ctx.save();
  ctx.clip(path);
  ctx.translate(450, 714);
  ctx.rotate(-0.06);
  ctx.fillStyle = patch === "void" ? "rgba(235,230,220,0.8)" : "rgba(60,55,50,0.8)";
  ctx.font = "italic 24px 'Snell Roundhand', 'Apple Chancery', 'Brush Script MT', cursive";
  ctx.textAlign = "center";
  ctx.fillText("Ceci n'est pas une robe.", 0, 0);
  ctx.restore();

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
  ctx.fillText("Atelier Rue Bara · Bruxelles, 2026", 320, 108);
  return c;
}

// Woven label sewn into the back neckline (the small tag on the dress).
export function tagTexture() {
  const c = canvas(400, 240);
  const ctx = c.getContext("2d");
  weave(ctx, 400, 240);
  ctx.fillStyle = "#e9c46a";
  ctx.textAlign = "center";
  ctx.font = "600 40px Didot, 'Bodoni 72', Georgia, serif";
  ctx.fillText("ATELIER", 200, 104);
  ctx.fillText("RUE BARA", 200, 152);
  ctx.font = "20px 'Avenir Next', Helvetica, sans-serif";
  ctx.fillStyle = "#f4ead5";
  ctx.fillText("BRUXELLES", 200, 196);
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
