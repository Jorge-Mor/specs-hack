// Procedural art: the portraits, plaques and the woven label. Each dress and
// the wearer around it come from its product photos (figure.png, painted);
// the portrait cuts its patch from the dress's own cut-out so the
// brushstroke lifts off the canvas without a seam.

// Painting canvas: 1 px = 1 mm, 0.9 m × 1.2 m.
export const PAINTING = { width: 0.9, height: 1.2, px: 1000 };
// Every wearer is painted the same height, standing on the terrace, so a
// knee-length dress comes out smaller than a gown, as it should.
const FIGURE_HEIGHT = 0.9; // metres, head to toe
const FEET_Y = -0.43; // metres from the painting centre

// Where the dress sits in its painting: the top of its fabric (x, y metres
// from the painting centre) and its height in metres (scale).
export function dressInPainting(shape) {
  const { v0, v1 } = shape.FIGURE;
  const scale = FIGURE_HEIGHT / (v1 - v0);
  return { x: 0, y: FEET_Y + v1 * scale, scale };
}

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

// The bowler hat and, over the face (centred at cx, cy), the apple.
function sonOfMan(ctx, cx, cy, r) {
  const a = r * 0.92; // apple radius: covers the face to the chin
  const brimY = cy - a * 1.02;
  ctx.fillStyle = "#2b2f3a";
  ctx.beginPath();
  ctx.ellipse(cx, brimY, r * 1.45, r * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx, brimY - r * 0.36, r * 0.92, r * 0.7, 0, Math.PI, 0);
  ctx.fillRect(cx - r * 0.92, brimY - r * 0.4, r * 1.84, r * 0.38);
  ctx.fill();
  ctx.fillStyle = "#3d4452";
  ctx.fillRect(cx - r * 0.92, brimY - r * 0.24, r * 1.84, r * 0.12);
  const apple = ctx.createRadialGradient(cx - a * 0.32, cy - a * 0.4, a * 0.15, cx, cy, a * 1.1);
  apple.addColorStop(0, "#c8f06a");
  apple.addColorStop(0.6, "#6fb33a");
  apple.addColorStop(1, "#3c7a22");
  ctx.fillStyle = apple;
  ctx.beginPath();
  ctx.ellipse(cx, cy, a, a * 0.93, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#4a3018";
  ctx.lineWidth = Math.max(2, a * 0.07);
  ctx.beginPath();
  ctx.moveTo(cx, cy - a * 0.85);
  ctx.quadraticCurveTo(cx + a * 0.04, cy - a * 1.0, cx + a * 0.14, cy - a * 1.1);
  ctx.stroke();
  ctx.fillStyle = "#4f9a33";
  ctx.beginPath();
  ctx.ellipse(cx + a * 0.36, cy - a * 0.95, a * 0.25, a * 0.1, -0.5, 0, Math.PI * 2);
  ctx.fill();
}

// portraitTexture paints one dress's portrait.
// assets: {shape, textures: {front, figure}} from loadDressAssets.
// patch: "linen" shows primed canvas and the underdrawing where the dress
// was; "void" leaves a dark hole, which is what a physical print needs under
// an additive display (dark reads as see-through, so the virtual dress stays
// vivid and its absence reads as a hole).
// scale: pixels per millimetre (1 for the Lens texture, 5 for a 0.9 × 1.2 m
// print at ~127 dpi). Drawing coordinates stay in millimetres.
export function portraitTexture({ assets, patch = "linen", scale = 1 }) {
  const { shape } = assets;
  const dressImage = assets.textures.front.image;
  const figureImage = assets.textures.figure.image;
  const L = dressInPainting(shape);
  // Dress-local (x, v) → painting pixels.
  const dx = (x) => px(L.x + x * L.scale);
  const dy = (v) => py(L.y - v * L.scale);
  const len = (u) => u * L.scale * PX;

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

  // Shadow at the feet.
  const F = shape.FIGURE;
  ctx.fillStyle = "rgba(70,45,25,0.35)";
  ctx.beginPath();
  ctx.ellipse(dx(0) + 15, dy(F.v1) - 4, len(Math.max(shape.halfWidth(1), 0.12)) * 1.2, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // The wearer from the photo, as paint (hair, skin, shoes), then the hat
  // and the apple where the face should be.
  ctx.drawImage(figureImage, dx(F.x0), dy(F.v0), len(F.x1 - F.x0), len(F.v1 - F.v0));
  sonOfMan(ctx, dx(shape.HEAD.x), dy(shape.HEAD.v), len(shape.HEAD.r));

  // The dress cut-out (front.png alpha) as a solid silhouette. The mesh
  // stretches each texture row to its half width, so drawing the texture
  // over x ∈ [-W, W] lands its edge on the mesh edge.
  const silhouette = (color, grow) => {
    const s = len(1);
    const w = 2 * shape.W * s * grow;
    const h = s * (1 + (grow - 1) * 0.3);
    const out = canvas(Wd, H);
    const o = out.getContext("2d");
    o.drawImage(dressImage, dx(0) - w / 2, dy(0) - (h - s) / 2, w, h);
    o.globalCompositeOperation = "source-in";
    o.fillStyle = color;
    o.fillRect(0, 0, Wd, H);
    return out;
  };

  // The patch the dress leaves behind: a graphite underdrawing ring, then
  // primed linen (or a dark void) in the dress's exact cut-out.
  const top = dy(0);
  const hem = dy(1);
  const cx = dx(0);
  ctx.drawImage(silhouette(patch === "void" ? "rgba(220,220,230,0.6)" : "rgba(70,70,70,0.7)", 1.012), 0, 0);
  const fill = silhouette(patch === "void" ? "#07070a" : "#ece3cf", 0.99);
  const f = fill.getContext("2d");
  f.globalCompositeOperation = "source-atop";
  if (patch !== "void") {
    const half = len(shape.W);
    for (let i = 0; i < 4000; i++) {
      const x = cx - half + r() * 2 * half;
      const y = top + r() * (hem - top);
      f.fillStyle = r() < 0.5 ? "rgba(160,140,110,0.10)" : "rgba(255,255,255,0.18)";
      f.fillRect(x, y, r() < 0.5 ? 6 : 1, r() < 0.5 ? 1 : 6);
    }
  }
  f.save();
  f.translate(cx, dy(0.62));
  f.rotate(-0.06);
  f.fillStyle = patch === "void" ? "rgba(235,230,220,0.8)" : "rgba(60,55,50,0.8)";
  f.font = `italic ${Math.round(Math.min(24, len(0.06)))}px 'Snell Roundhand', 'Apple Chancery', 'Brush Script MT', cursive`;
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

// The brass plaque under each portrait. dress: the catalog entry.
export function plaqueTexture(dress) {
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
  ctx.fillText(`after ${dress.maker}, ${dress.name.replace(/ Dress$/, "")} · ${dress.colour}`, 320, 108, 600);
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
  ctx.fillText("DVF BELGIUM · BRUXELLES", 200, 190);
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
