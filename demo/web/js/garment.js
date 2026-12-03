// Picks one garment out of a camera frame. The clothes in view come from a
// segmentation model (MediaPipe's multiclass selfie segmenter, "clothes"
// class), which sees everything worn or hung as one blob; this splits that
// blob into the piece under the pinch by colour: a white tee ends where the
// black trousers start. All of it runs on a small copy of the frame, so it
// is cheap enough to repeat as the pointer moves.

const LUMA = 0.5; // fabric folds change brightness much more than hue
const STEP = 15; // largest colour step between neighbours inside one garment
const DRIFT = 75; // …and how far the colour may wander from where you pinched
const SIBLING = 24; // other parts of the same garment (a coat's far lapel)
// Colour found only a sliver (a stripe, part of a print): this small a share
// of the blob and of the frame.
const MIN_SHARE = 0.18;
const MIN_FRAME = 0.02;

// Frame pixels in a space where "same fabric, different light" stays close.
export function colourPlanes(rgba, n, out) {
  const y = out?.y?.length === n ? out.y : new Float32Array(n);
  const cb = out?.cb?.length === n ? out.cb : new Float32Array(n);
  const cr = out?.cr?.length === n ? out.cr : new Float32Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    y[i] = l * LUMA;
    cb[i] = 0.564 * (b - l);
    cr[i] = 0.713 * (r - l);
  }
  return { y, cb, cr };
}

function dilate(src, w, h, r, grow) {
  // Separable square max (grow) or min (shrink) filter of radius r.
  const tmp = new Uint8Array(src.length);
  const dst = new Uint8Array(src.length);
  const hit = grow ? 1 : 0;
  for (let yy = 0; yy < h; yy++) {
    const row = yy * w;
    for (let x = 0; x < w; x++) {
      let v = 1 - hit;
      for (let k = Math.max(0, x - r), e = Math.min(w - 1, x + r); k <= e; k++) {
        if (src[row + k] === hit) {
          v = hit;
          break;
        }
      }
      tmp[row + x] = v;
    }
  }
  for (let x = 0; x < w; x++) {
    for (let yy = 0; yy < h; yy++) {
      let v = 1 - hit;
      for (let k = Math.max(0, yy - r), e = Math.min(h - 1, yy + r); k <= e; k++) {
        if (tmp[k * w + x] === hit) {
          v = hit;
          break;
        }
      }
      dst[yy * w + x] = v;
    }
  }
  return dst;
}

// Labels 4-connected components of mask; returns {labels, areas} with label
// 0 = not in mask.
function components(mask, w, h) {
  const labels = new Int32Array(mask.length);
  const areas = [0];
  const stack = new Int32Array(mask.length);
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || labels[s]) continue;
    const id = areas.length;
    let top = 0;
    let area = 0;
    stack[top++] = s;
    labels[s] = id;
    while (top) {
      const i = stack[--top];
      area++;
      const x = i % w;
      if (x > 0 && mask[i - 1] && !labels[i - 1]) (labels[i - 1] = id), (stack[top++] = i - 1);
      if (x < w - 1 && mask[i + 1] && !labels[i + 1]) (labels[i + 1] = id), (stack[top++] = i + 1);
      if (i >= w && mask[i - w] && !labels[i - w]) (labels[i - w] = id), (stack[top++] = i - w);
      if (i < mask.length - w && mask[i + w] && !labels[i + w]) (labels[i + w] = id), (stack[top++] = i + w);
    }
    areas.push(area);
  }
  return { labels, areas };
}

// Fills gaps the colour test left inside the garment: a print, buttons, a
// deep fold. Only small enclosed holes; an open collar stays open.
function fillHoles(mask, w, h, maxArea) {
  const inv = new Uint8Array(mask.length);
  for (let i = 0; i < mask.length; i++) inv[i] = mask[i] ? 0 : 1;
  const { labels, areas } = components(inv, w, h);
  const open = new Uint8Array(areas.length);
  for (let x = 0; x < w; x++) {
    open[labels[x]] = 1;
    open[labels[(h - 1) * w + x]] = 1;
  }
  for (let yy = 0; yy < h; yy++) {
    open[labels[yy * w]] = 1;
    open[labels[yy * w + w - 1]] = 1;
  }
  for (let i = 0; i < mask.length; i++) {
    const l = labels[i];
    if (l && !open[l] && areas[l] <= maxArea) mask[i] = 1;
  }
}

// selectGarment returns the garment under (sx, sy), or null when the pinch
// isn't on clothes.
//   conf: Float32Array(w*h), the model's confidence that a pixel is clothes
//   planes: colourPlanes() of the same frame
// → {mask: Uint8Array(w*h), x0, y0, x1, y1 (inclusive bounds), area}
export function selectGarment(conf, planes, w, h, sx, sy) {
  const n = w * h;
  const { y, cb, cr } = planes;
  const clothes = new Uint8Array(n);
  for (let i = 0; i < n; i++) clothes[i] = conf[i] > 0.5 ? 1 : 0;

  // The pinch may land a hair outside the fabric: snap to the nearest
  // clothes pixel within a few pixels.
  sx = Math.round(sx);
  sy = Math.round(sy);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return null;
  let seed = -1;
  const reach = Math.max(2, Math.round(0.02 * Math.max(w, h)));
  for (let r = 0; r <= reach && seed < 0; r++) {
    for (let dy = -r; dy <= r && seed < 0; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = sx + dx;
        const yy = sy + dy;
        if (x >= 0 && yy >= 0 && x < w && yy < h && clothes[yy * w + x]) {
          seed = yy * w + x;
          break;
        }
      }
    }
  }
  if (seed < 0) return null;

  // The blob of clothes the seed belongs to.
  const blobs = components(clothes, w, h);
  const blobId = blobs.labels[seed];
  const blobArea = blobs.areas[blobId];

  // Grows from one seed across pixels whose colour changes gently.
  const stack = new Int32Array(n);
  const step2 = STEP * STEP;
  const drift2 = DRIFT * DRIFT;
  const grow = (from) => {
    const region = new Uint8Array(n);
    let sY = 0;
    let sCb = 0;
    let sCr = 0;
    let cnt = 0;
    const fx = from % w;
    const fy = (from / w) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = fx + dx;
        const yy = fy + dy;
        if (x < 0 || yy < 0 || x >= w || yy >= h || !clothes[yy * w + x]) continue;
        const i = yy * w + x;
        sY += y[i];
        sCb += cb[i];
        sCr += cr[i];
        cnt++;
      }
    }
    sY /= cnt;
    sCb /= cnt;
    sCr /= cnt;
    let top = 0;
    let area = 0;
    let mY = 0;
    let mCb = 0;
    let mCr = 0;
    region[from] = 1;
    stack[top++] = from;
    const visit = (i, j) => {
      if (!clothes[j] || region[j]) return;
      let a = y[j] - y[i];
      let b = cb[j] - cb[i];
      let c = cr[j] - cr[i];
      if (a * a + b * b + c * c > step2) return;
      a = y[j] - sY;
      b = cb[j] - sCb;
      c = cr[j] - sCr;
      if (a * a + b * b + c * c > drift2) return;
      region[j] = 1;
      stack[top++] = j;
    };
    while (top) {
      const i = stack[--top];
      area++;
      mY += y[i];
      mCb += cb[i];
      mCr += cr[i];
      const x = i % w;
      if (x > 0) visit(i, i - 1);
      if (x < w - 1) visit(i, i + 1);
      if (i >= w) visit(i, i - w);
      if (i < n - w) visit(i, i + w);
    }
    return { region, area, mY: mY / area, mCb: mCb / area, mCr: mCr / area };
  };
  const sliver = (g) => g.area < MIN_SHARE * blobArea && g.area < MIN_FRAME * n;

  // The pinch may sit in a pocket of shadow or on a print, where the walk
  // finds only a sliver. Then the garment is the largest piece right around
  // the pinch; failing that, the whole blob.
  let grown = grow(seed);
  if (sliver(grown)) {
    const sx0 = seed % w;
    const sy0 = (seed / w) | 0;
    for (const share of [0.035, 0.07]) {
      const ring = share * Math.max(w, h);
      for (let k = 0; k < 8; k++) {
        const x = Math.round(sx0 + ring * Math.cos((k * Math.PI) / 4));
        const yy = Math.round(sy0 + ring * Math.sin((k * Math.PI) / 4));
        if (x < 0 || yy < 0 || x >= w || yy >= h) continue;
        const j = yy * w + x;
        if (blobs.labels[j] !== blobId || grown.region[j]) continue;
        const other = grow(j);
        if (other.area > grown.area) grown = other;
      }
      if (!sliver(grown)) break;
    }
  }
  const { region, mY, mCb, mCr } = grown;
  let mask;
  if (sliver(grown)) {
    mask = new Uint8Array(n);
    for (let i = 0; i < n; i++) mask[i] = blobs.labels[i] === blobId ? 1 : 0;
  } else {
    // Same-coloured parts of the same blob that the walk couldn't reach
    // (the other side of an open coat), then close the seams between them.
    const sib2 = SIBLING * SIBLING;
    for (let i = 0; i < n; i++) {
      if (region[i] || blobs.labels[i] !== blobId) continue;
      const a = y[i] - mY;
      const b = cb[i] - mCb;
      const c = cr[i] - mCr;
      if (a * a + b * b + c * c < sib2) region[i] = 1;
    }
    const r = Math.max(1, Math.round(0.009 * Math.max(w, h)));
    mask = dilate(dilate(region, w, h, r, true), w, h, r, false);
    // Closing must not spill outside the clothes.
    for (let i = 0; i < n; i++) if (!clothes[i]) mask[i] = 0;
    const parts = components(mask, w, h);
    const main = parts.labels[seed] || parts.areas.indexOf(Math.max(...parts.areas.slice(1)));
    const keep = 0.12 * parts.areas[main];
    for (let i = 0; i < n; i++) {
      const l = parts.labels[i];
      mask[i] = l && (l === main || parts.areas[l] >= keep) ? 1 : 0;
    }
  }
  let total = 0;
  for (let i = 0; i < n; i++) total += mask[i];
  fillHoles(mask, w, h, 0.08 * total);

  let bx0 = w;
  let by0 = h;
  let bx1 = -1;
  let by1 = -1;
  total = 0;
  for (let yy = 0; yy < h; yy++) {
    for (let x = 0; x < w; x++) {
      if (!mask[yy * w + x]) continue;
      total++;
      if (x < bx0) bx0 = x;
      if (x > bx1) bx1 = x;
      if (yy < by0) by0 = yy;
      if (yy > by1) by1 = yy;
    }
  }
  // Too small to be something you could pull: a cuff, a speck.
  if (total < 0.004 * n || by1 - by0 < 6 || bx1 - bx0 < 6) return null;
  return { mask, x0: bx0, y0: by0, x1: bx1, y1: by1, area: total };
}

// The garment as the 3D garment needs it (see shape.js): height 1 from its
// top (v = 0) to its hem (v = 1), x measured from its centre line. The
// camera saw one side of it, so it becomes a softly padded sheet as wide as
// the cut-out, not a body-shaped shell: its outline is exactly what was
// seen, and turned sideways it is thin, like a garment on a hanger.
// Returns {data (for makeShape), cx (centre line, mask pixels), body (the
// torso's half width in garment heights; sleeves reach further)}.
export function shapeFromMask(sel, w) {
  const { mask, x0, y0, x1, y1 } = sel;
  const H = y1 - y0 + 1;
  // Centre line: the median of the rows' middles, so one sleeve held out
  // doesn't drag it sideways.
  const mids = [];
  const spans = [];
  for (let yy = y0; yy <= y1; yy++) {
    let l = -1;
    let r = -1;
    for (let x = x0; x <= x1; x++) {
      if (mask[yy * w + x]) {
        if (l < 0) l = x;
        r = x;
      }
    }
    if (l < 0) continue;
    spans.push([l, r + 1]);
    mids.push((l + r + 1) / 2);
  }
  mids.sort((a, b) => a - b);
  const cx = mids[mids.length >> 1];
  const halves = spans.map(([l, r]) => Math.max(cx - l, r - cx)).sort((a, b) => a - b);
  const reach = halves[halves.length - 1];
  const body = halves[halves.length >> 1] / H;
  const W = Number(((reach / H) * 1.02).toFixed(4));
  // Thin: front and back lie almost on each other, so a turned garment
  // shows one clean outline.
  const depth = 0.012;
  return { data: { W, BACK_TOP: 0.05, PROFILE: [[0, W, depth], [1, W, depth]] }, cx, body };
}
