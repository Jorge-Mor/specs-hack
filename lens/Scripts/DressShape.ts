// Dress geometry, ported 1:1 from demo/web/js/shape.js so the Lens and the
// browser rehearsal share one shape. Pure math: no Lens Studio APIs.
//
// Dress-local units: neckline centre at the origin, y runs down to -1 at the
// hem, +z faces the viewer. Scale the SceneObject to size it (Lens units are
// cm: 48 = the dress inside the painting, 75 = the held garment).

export const W = 0.36;

// v, half-width seen from the front, half-depth.
const PROFILE: number[][] = [
  [0.0, 0.15, 0.09],
  [0.06, 0.16, 0.1],
  [0.16, 0.165, 0.115],
  [0.3, 0.12, 0.085],
  [0.4, 0.15, 0.11],
  [0.55, 0.215, 0.17],
  [0.75, 0.29, 0.24],
  [1.0, 0.36, 0.3],
];

function profile(v: number, col: number): number {
  const p = PROFILE;
  if (v <= p[0][0]) return p[0][col];
  if (v >= p[p.length - 1][0]) return p[p.length - 1][col];
  let i = 0;
  while (v > p[i + 1][0]) i++;
  const tangent = (k: number) => {
    const a = p[Math.max(k - 1, 0)];
    const b = p[Math.min(k + 1, p.length - 1)];
    return (b[col] - a[col]) / (b[0] - a[0]);
  };
  const v0 = p[i][0];
  const h = p[i + 1][0] - v0;
  const t = (v - v0) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * p[i][col] +
    (t3 - 2 * t2 + t) * h * tangent(i) +
    (-2 * t3 + 3 * t2) * p[i + 1][col] +
    (t3 - t2) * h * tangent(i + 1)
  );
}

export const halfWidth = (v: number) => profile(v, 1);
export const halfDepth = (v: number) => profile(v, 2);

// θ = 0 is the front centre, θ = ±π the back centre.
export function neckline(theta: number): number {
  const c = Math.cos(theta);
  return c > 0 ? 0.075 * c * c : 0.035 * c * c;
}

export function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

export interface Peel {
  amount: number; // 0 flat on the canvas … 1 about to tear free
  attach: number; // v above which the fabric stays glued to the canvas
  pullX: number; // hem offset toward the pinch, dress-local units
  pullY: number;
}

export const restPeel = (): Peel => ({ amount: 0, attach: 0.3, pullX: 0, pullY: 0 });

// Writes the vertex for (θ, t) into out[0..2]; t runs 0 at the neckline to 1
// at the hem. morph 0 = flat brushstroke, 1 = garment. Returns v.
export function vertex(theta: number, t: number, morph: number, peel: Peel, out: number[]): number {
  const top = neckline(theta);
  const v = top + t * (1 - top);
  const w = halfWidth(v);
  const s = Math.sin(theta);
  const c = Math.cos(theta);
  const folds = 1 + 0.05 * smoothstep(0.42, 1.0, v) * Math.sin(theta * 9 + 0.6);
  const xFlat = w * s;
  const zFlat = 0.004 * c;
  let x = xFlat + (w * s * folds - xFlat) * morph;
  let y = -v;
  let z = zFlat + (halfDepth(v) * c * folds - zFlat) * morph;

  if (peel.amount > 0 && v > peel.attach) {
    const rel = v - peel.attach;
    const k = smoothstep(peel.attach, 1, v);
    const angle = peel.amount * 1.35 * k;
    y = -(peel.attach + Math.cos(angle) * rel);
    z += Math.sin(angle) * rel;
    const drag = peel.amount * k * k;
    x += peel.pullX * drag;
    y += peel.pullY * drag;
  }
  out[0] = x;
  out[1] = y;
  out[2] = z;
  return v;
}

// Same convention as the web demo (v = 0 at the bottom of the image). If the
// fabric shows upside down in Lens Studio, flip the second component.
export function frontUV(theta: number, v: number): [number, number] {
  return [0.5 + (0.5 * halfWidth(v) * Math.sin(theta)) / W, 1 - v];
}

export function backUV(theta: number, v: number): [number, number] {
  return [0.5 - (0.5 * halfWidth(v) * Math.sin(theta)) / W, 1 - v];
}

export const PEARL_VS: number[] = Array.from({ length: 11 }, (_, i) => 0.065 + i * 0.036);
