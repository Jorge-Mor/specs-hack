// Dress geometry in dress-local units: the top of the fabric is y = 0, the
// hem y = -1, +z faces the viewer. The painting is the orthographic front
// view of the 3D dress, so the flat brushstroke and the garment share every
// vertex and only their depth differs. Each dress's silhouette comes from its
// product photos (demo/tools/dress_from_photos.py → dresses/<id>/shape.json);
// the textures' alpha cuts out the neckline, straps and any open back.

export const smoothstep = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

// Peel state shared by every vertex in one frame.
//   amount: 0 flat on the canvas … 1 about to tear free
//   attach: v above which the fabric stays glued to the canvas
//   pull:   {x, y} hem offset toward the pinch, dress-local units
//   swing:  how far the hem curls toward the wearer, 1 = a full curl
export const restPeel = () => ({ amount: 0, attach: 0.3, pull: { x: 0, y: 0 }, swing: 1 });

// Texture coordinates: front and back each get their own texture; the back
// is mirrored so it reads correctly from behind. UV_INSET keeps the side
// seams a little inside the cut-out fabric, so no see-through slit opens
// where the front meets the back.
export const UV_INSET = 0.97;

// data: shape.json — W (widest half width; texture u maps x ∈ [-W, W] to
// [0, 1]), BACK_TOP (where the back's fabric starts at the centre, for the
// label), PROFILE rows [v, half width, half depth], FIGURE and HEAD (the
// wearer, for the portrait).
export function makeShape(data) {
  const p = data.PROFILE;
  const { W } = data;

  // Cubic Hermite through the profile rows.
  function profile(v, col) {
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
    const h = p[i + 1][0] - v0;
    const t = (v - v0) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p[i][col] + (t3 - 2 * t2 + t) * h * tangent(i) + (-2 * t3 + 3 * t2) * p[i + 1][col] + (t3 - t2) * h * tangent(i + 1);
  }
  const halfWidth = (v) => profile(v, 1);
  const halfDepth = (v) => profile(v, 2);

  return {
    W,
    BACK_TOP: data.BACK_TOP,
    FIGURE: data.FIGURE,
    HEAD: data.HEAD,
    halfWidth,
    halfDepth,

    // Writes the vertex for (θ, v) into out[0..2]; v runs 0 at the top of
    // the fabric to 1 at the hem. morph 0 = flat brushstroke, 1 = garment.
    vertex(theta, v, morph, peel, out) {
      const w = halfWidth(v);
      const s = Math.sin(theta);
      const c = Math.cos(theta);
      const folds = 1 + 0.03 * smoothstep(0.42, 1.0, v) * Math.sin(theta * 9 + 0.6);
      const xFlat = w * s;
      const zFlat = 0.004 * c;
      let x = xFlat + (w * s * folds - xFlat) * morph;
      let y = -v;
      let z = zFlat + (halfDepth(v) * c * folds - zFlat) * morph;

      if (peel.amount > 0 && v > peel.attach) {
        const rel = v - peel.attach;
        const k = smoothstep(peel.attach, 1, v);
        const angle = peel.amount * 1.35 * k * peel.swing;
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
    },

    frontUV(theta, v) {
      return [0.5 + (0.5 * UV_INSET * halfWidth(v) * Math.sin(theta)) / W, 1 - v];
    },

    backUV(theta, v) {
      return [0.5 - (0.5 * UV_INSET * halfWidth(v) * Math.sin(theta)) / W, 1 - v];
    },
  };
}
