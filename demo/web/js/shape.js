// Dress geometry in dress-local units: the neckline centre is the origin,
// y runs down to -1 at the hem, +z faces the viewer. The painting is the
// orthographic front view of the 3D dress, so the flat brushstroke and the
// garment share every vertex and only their depth differs.

// Widest half-width (at the hem). Texture u maps x ∈ [-W, W] to [0, 1].
export const W = 0.36;

// v, half-width seen from the front, half-depth.
const PROFILE = [
  [0.0, 0.15, 0.09],
  [0.06, 0.16, 0.1],
  [0.16, 0.165, 0.115],
  [0.3, 0.12, 0.085],
  [0.4, 0.15, 0.11],
  [0.55, 0.215, 0.17],
  [0.75, 0.29, 0.24],
  [1.0, 0.36, 0.3],
];

function profile(v, col) {
  const p = PROFILE;
  if (v <= p[0][0]) return p[0][col];
  if (v >= p[p.length - 1][0]) return p[p.length - 1][col];
  let i = 0;
  while (v > p[i + 1][0]) i++;
  const tangent = (k) => {
    const a = p[Math.max(k - 1, 0)];
    const b = p[Math.min(k + 1, p.length - 1)];
    return (b[col] - a[col]) / (b[0] - a[0]);
  };
  const v0 = p[i][0];
  const v1 = p[i + 1][0];
  const h = v1 - v0;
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

export const halfWidth = (v) => profile(v, 1);
export const halfDepth = (v) => profile(v, 2);

// Neckline: θ = 0 is the front centre, θ = ±π the back centre.
export function neckline(theta) {
  const c = Math.cos(theta);
  return c > 0 ? 0.075 * c * c : 0.035 * c * c;
}

export const smoothstep = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

// Peel state shared by every vertex in one frame.
//   amount: 0 flat on the canvas … 1 about to tear free
//   attach: v above which the fabric stays glued to the canvas
//   pull:   {x, y} hem offset toward the pinch, dress-local units
export const restPeel = () => ({ amount: 0, attach: 0.3, pull: { x: 0, y: 0 } });

// Writes the vertex for (θ, t) into out[0..2]. t runs 0 at the neckline to 1
// at the hem. morph 0 = flat brushstroke, 1 = garment.
export function vertex(theta, t, morph, peel, out) {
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
    x += peel.pull.x * drag;
    y += peel.pull.y * drag;
  }
  out[0] = x;
  out[1] = y;
  out[2] = z;
  return v;
}

// Texture coordinates. Front and back each get their own texture; the back
// is mirrored so it reads correctly from behind.
export function frontUV(theta, v) {
  return [0.5 + (0.5 * halfWidth(v) * Math.sin(theta)) / W, 1 - v];
}

export function backUV(theta, v) {
  return [0.5 - (0.5 * halfWidth(v) * Math.sin(theta)) / W, 1 - v];
}
