// Drawn art: the photographs on the gallery walls, their captions and the
// woven label. Each dress and the wearer around it come from its product
// photos (front.png, figure.png); the photograph cuts its patch from the
// dress's own cut-out so the dress lifts off the print without a seam.
import { PAPER, INK, SOFT, ACCENT, SERIF, SANS, caps, fit, money } from "./theme.js";

// Print: 1 px = 1 mm, 0.9 m × 1.2 m.
export const PAINTING = { width: 0.9, height: 1.2, px: 1000 };
// Every wearer stands the same height in her photograph, so a knee-length
// dress comes out smaller than a gown, as it should.
const FIGURE_HEIGHT = 0.9; // metres, head to toe
const FEET_Y = -0.43; // metres from the print's centre

// Where the dress sits in its photograph: the top of its fabric (x, y metres
// from the print's centre) and its height in metres (scale).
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

// ── Photograph ──────────────────────────────────────────────────────────────

const PX = PAINTING.px;
const px = (x) => (x + PAINTING.width / 2) * PX;
const py = (y) => (PAINTING.height / 2 - y) * PX;

// portraitTexture draws one dress's photograph: the wearer on a dark studio
// sweep under one soft light, her face left in shadow.
// assets: {shape, textures: {front, figure}} from loadDressAssets.
// patch: what the dress leaves behind. "linen" is the bare paper of the
// print; "void" a dark hole, which is what a physical print needs under an
// additive display (dark reads as see-through, so the virtual dress stays
// vivid and its absence reads as a hole).
// scale: pixels per millimetre (1 for the Lens texture, 5 for a 0.9 × 1.2 m
// print at ~127 dpi). Drawing coordinates stay in millimetres.
export function portraitTexture({ assets, patch = "linen", scale = 1 }) {
  const { shape } = assets;
  const dressImage = assets.textures.front.image;
  const figureImage = assets.textures.figure.image;
  const L = dressInPainting(shape);
  // Dress-local (x, v) → print pixels.
  const dx = (x) => px(L.x + x * L.scale);
  const dy = (v) => py(L.y - v * L.scale);
  const len = (u) => u * L.scale * PX;

  const Wd = PAINTING.width * PX;
  const H = PAINTING.height * PX;
  const c = canvas(Wd * scale, H * scale);
  const ctx = c.getContext("2d");
  ctx.scale(scale, scale);
  const r = rng(7);
  const F = shape.FIGURE;
  const feet = dy(F.v1);

  // The sweep: wall into floor, darker toward the edges.
  const wall = ctx.createLinearGradient(0, 0, 0, H);
  wall.addColorStop(0, "#161514");
  wall.addColorStop(0.55, "#2b2927");
  wall.addColorStop(0.8, "#34312e");
  wall.addColorStop(1, "#1d1b1a");
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, Wd, H);
  // One soft light, on the dress.
  const light = ctx.createRadialGradient(dx(0), dy(0.45), 40, dx(0), dy(0.45), 620);
  light.addColorStop(0, "rgba(255,236,214,0.20)");
  light.addColorStop(0.5, "rgba(255,236,214,0.07)");
  light.addColorStop(1, "rgba(255,236,214,0)");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, Wd, H);
  // Where she stands.
  const pool = ctx.createRadialGradient(dx(0), feet, 10, dx(0), feet, 330);
  pool.addColorStop(0, "rgba(0,0,0,0.55)");
  pool.addColorStop(1, "rgba(0,0,0,0)");
  ctx.save();
  ctx.translate(0, feet);
  ctx.scale(1, 0.16);
  ctx.translate(0, -feet);
  ctx.fillStyle = pool;
  ctx.fillRect(0, feet - 400, Wd, 800);
  ctx.restore();

  // The wearer from the photo (hair, skin, shoes).
  ctx.drawImage(figureImage, dx(F.x0), dy(F.v0), len(F.x1 - F.x0), len(F.v1 - F.v0));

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

  // The patch the dress leaves behind: a fine outline, then bare paper (or
  // a dark void) in the dress's exact cut-out.
  const top = dy(0);
  const hem = dy(1);
  const cx = dx(0);
  ctx.drawImage(silhouette(patch === "void" ? "rgba(235,228,214,0.55)" : "rgba(20,18,16,0.6)", 1.012), 0, 0);
  const fill = silhouette(patch === "void" ? "#070707" : PAPER, 0.99);
  const f = fill.getContext("2d");
  f.globalCompositeOperation = "source-atop";
  if (patch !== "void") {
    const half = len(shape.W);
    for (let i = 0; i < 3000; i++) {
      const x = cx - half + r() * 2 * half;
      const y = top + r() * (hem - top);
      f.fillStyle = r() < 0.5 ? "rgba(150,130,100,0.08)" : "rgba(255,255,255,0.2)";
      f.fillRect(x, y, r() < 0.5 ? 5 : 1, r() < 0.5 ? 1 : 5);
    }
  }
  f.save();
  f.translate(cx, dy(0.62));
  f.rotate(-0.06);
  f.fillStyle = patch === "void" ? "rgba(235,228,214,0.8)" : "rgba(40,36,32,0.78)";
  f.font = `italic ${Math.round(Math.min(24, len(0.06)))}px 'Snell Roundhand', 'Apple Chancery', 'Brush Script MT', cursive`;
  f.textAlign = "center";
  f.fillText("Ceci n'est pas une robe.", 0, 0);
  f.restore();
  ctx.drawImage(fill, 0, 0);

  // Her face stays in shadow: the light falls off above the shoulders.
  const chin = dy(shape.HEAD.v + shape.HEAD.r * 0.7);
  const shoulders = dy(shape.HEAD.v + shape.HEAD.r * 2.3);
  const shadow = ctx.createLinearGradient(0, chin, 0, shoulders);
  shadow.addColorStop(0, "rgba(22,21,20,1)");
  shadow.addColorStop(1, "rgba(22,21,20,0)");
  ctx.fillStyle = "#161514";
  ctx.fillRect(0, 0, Wd, chin);
  ctx.fillStyle = shadow;
  ctx.fillRect(0, chin - 1, Wd, shoulders - chin + 1);

  // Film grain over everything.
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = r() < 0.5 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.06)";
    ctx.fillRect(r() * Wd, r() * H, 1.5, 1.5);
  }
  return c;
}

// The caption card under each photograph. dress: the catalog entry.
export function plaqueTexture(dress) {
  const c = canvas(640, 140);
  const ctx = c.getContext("2d");
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, 640, 140);
  ctx.textAlign = "left";
  caps(ctx, dress.maker, 30, 42, { size: 17, track: 4, color: SOFT });
  ctx.fillStyle = INK;
  fit(ctx, dress.name, 400, 44, (s) => `italic ${s}px ${SERIF}`, 26);
  ctx.fillText(dress.name, 30, 92);
  ctx.font = `18px ${SANS}`;
  ctx.fillStyle = SOFT;
  ctx.fillText(dress.colour, 30, 120, 400);
  ctx.textAlign = "right";
  ctx.fillStyle = INK;
  ctx.font = `34px ${SERIF}`;
  ctx.fillText(money(dress.price, dress.currency).replace(/[.,]00$/, ""), 610, 92);
  return c;
}

// Woven label sewn into the back neckline (the small tag on the garment)
// and the maker's side of the label panel. Ivory, not dark: on an additive
// display a dark label would be see-through. With no maker yet (a garment
// still being looked up) the tag is blank but for its stitching.
export function tagTexture(maker = "Diane von Furstenberg", line = "DVF Belgium · Bruxelles") {
  const c = canvas(400, 240);
  const ctx = c.getContext("2d");
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, 400, 240);
  const r = rng(3);
  for (let y = 0; y < 240; y += 3) {
    ctx.fillStyle = `rgba(120,90,40,${0.03 + r() * 0.03})`;
    ctx.fillRect(0, y, 400, 1);
  }
  ctx.setLineDash([10, 7]);
  ctx.strokeStyle = "rgba(140,42,28,0.7)";
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, 376, 216);
  ctx.setLineDash([]);
  ctx.fillStyle = ACCENT;
  ctx.textAlign = "center";
  if (!maker) {
    ctx.font = `600 54px ${SERIF}`;
    ctx.fillText("· · ·", 200, 138);
    return c;
  }
  // Long names break in two at the space nearest the middle.
  const words = maker.toUpperCase().split(/\s+/);
  let lines = [words.join(" ")];
  if (words.length > 1 && lines[0].length > 12) {
    let best = 1;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(" ").length;
      if (Math.abs(a - lines[0].length / 2) < Math.abs(words.slice(0, best).join(" ").length - lines[0].length / 2)) best = i;
    }
    lines = [words.slice(0, best).join(" "), words.slice(best).join(" ")];
  }
  const size = Math.min(...lines.map((l) => fit(ctx, l, 330, 34, (s) => `600 ${s}px ${SERIF}`, 16)));
  ctx.font = `600 ${size}px ${SERIF}`;
  const y0 = lines.length === 2 ? 92 : 118;
  lines.forEach((l, i) => ctx.fillText(l, 200, y0 + i * (size + 10)));
  if (line) {
    ctx.font = `19px ${SANS}`;
    ctx.fillStyle = "#5b4630";
    ctx.fillText(line.toUpperCase(), 200, 190, 340);
  }
  return c;
}
