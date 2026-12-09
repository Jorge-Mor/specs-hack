#!/usr/bin/env node
// Gives a generated standing figure a skeleton, so the Lens can move it.
//
//   node rig_person.js in.glb out.glb
//
// SPECS image-to-3D returns a person as one static mesh. Lens Studio has no
// auto-rigger and CLAD's only rigging route needs Blender, so this reads the
// figure's outline, places seventeen joints by where the neck narrows, where
// the legs part and where the hands are, and binds every vertex to a bone.
// The figure must stand facing +z with its arms away from its body (an
// A-pose).
//
// The output is the same GLB with JOINTS_0, WEIGHTS_0, a skin and joint
// nodes. Its feet stand on y = 0 and it is one unit tall. Every joint is
// world-aligned (no rotation at rest), so a script can swing a leg by
// rotating its joint about x without knowing a bind pose.

const fs = require("fs");

const JOINTS = [
  // name, parent
  ["Hips", -1], ["Spine", 0], ["Chest", 1], ["Neck", 2], ["Head", 3],
  ["LeftArm", 2], ["LeftForeArm", 5], ["LeftHand", 6],
  ["RightArm", 2], ["RightForeArm", 8], ["RightHand", 9],
  ["LeftUpLeg", 0], ["LeftLeg", 11], ["LeftFoot", 12],
  ["RightUpLeg", 0], ["RightLeg", 14], ["RightFoot", 15],
];
const J = Object.fromEntries(JOINTS.map(([n], i) => [n, i]));
const ARM = { 1: [J.LeftArm, J.LeftForeArm, J.LeftHand], [-1]: [J.RightArm, J.RightForeArm, J.RightHand] };
const LEG = { 1: [J.LeftUpLeg, J.LeftLeg, J.LeftFoot], [-1]: [J.RightUpLeg, J.RightLeg, J.RightFoot] };

// Roughly how thick each part is, as a fraction of the figure's height. A
// vertex goes to the bone it is nearest to once each distance is divided by
// this, so a torso keeps its sides although an arm hangs close by.
const REACH = [];
for (const [name, r] of Object.entries({ Hips: 0.1, Spine: 0.1, Chest: 0.1, Neck: 0.05, Head: 0.1, Arm: 0.045, ForeArm: 0.04, Hand: 0.04, UpLeg: 0.075, Leg: 0.06, Foot: 0.05 }))
  JOINTS.forEach(([n], j) => { if (n === name || n === "Left" + name || n === "Right" + name) REACH[j] = r; });

// How far a bone's hold spreads along the surface: more passes, softer joints.
const SMOOTHING_PASSES = 10;

function loadGlb(path) {
  const b = fs.readFileSync(path);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(path + " is not a GLB");
  const jsonLen = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + jsonLen).toString("utf8"));
  const binAt = 20 + jsonLen;
  const bin = Buffer.from(b.subarray(binAt + 8, binAt + 8 + b.readUInt32LE(binAt)));
  return { json, bin };
}

function accessorData(json, bin, index) {
  const a = json.accessors[index];
  const bv = json.bufferViews[a.bufferView];
  const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
  const Type = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType];
  if (bv.byteStride && bv.byteStride !== n * Type.BYTES_PER_ELEMENT) throw new Error("interleaved buffers are not handled");
  const at = (bv.byteOffset || 0) + (a.byteOffset || 0);
  // A copy, so the view is aligned whatever the buffer's offset is.
  const bytes = bin.subarray(at, at + a.count * n * Type.BYTES_PER_ELEMENT);
  return new Type(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
}

// The figure's front outline: for each 1/500 of its height, the spans of x
// it covers.
function outline(P, tris, minX, maxX, minY, height) {
  const R = height / 500;
  const W = Math.ceil((maxX - minX) / R) + 2;
  const ROWS = 502;
  const grid = new Uint8Array(W * ROWS);
  const px = (x) => (x - minX) / R + 1;
  const py = (y) => (y - minY) / R + 1;
  for (let t = 0; t < tris.length; t += 3) {
    const ax = px(P[tris[t] * 3]), ay = py(P[tris[t] * 3 + 1]);
    const bx = px(P[tris[t + 1] * 3]), by = py(P[tris[t + 1] * 3 + 1]);
    const cx = px(P[tris[t + 2] * 3]), cy = py(P[tris[t + 2] * 3 + 1]);
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(ROWS - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const u = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / area;
        const v = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / area;
        if (u >= -0.02 && v >= -0.02 && 1 - u - v >= -0.02) grid[y * W + x] = 1;
      }
  }
  const rows = [];
  for (let y = 0; y < ROWS; y++) {
    const spans = [];
    let start = -1;
    for (let x = 0; x <= W; x++) {
      const on = x < W && grid[y * W + x];
      if (on && start < 0) start = x;
      if (!on && start >= 0) { spans.push([minX + (start - 1) * R, minX + (x - 1) * R]); start = -1; }
    }
    rows.push(spans);
  }
  const rowOf = (y) => Math.max(0, Math.min(ROWS - 1, Math.round((y - minY) / R + 1)));
  return { R, rowOf, at: (y) => rows[rowOf(y)] };
}

function distToSegment(p, a, b) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1e-12;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / len2));
  return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t, p[2] - a[2] - d[2] * t);
}
const distToLine = (p, points) => { let d = Infinity; for (let k = 1; k < points.length; k++) d = Math.min(d, distToSegment(p, points[k - 1], points[k])); return d; };

// Where the joints go. Returns their positions, each bone's line, and the
// facts the binding needs.
function findJoints(P, tris) {
  const n = P.length / 3;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    minX = Math.min(minX, P[i * 3]); maxX = Math.max(maxX, P[i * 3]);
    minY = Math.min(minY, P[i * 3 + 1]); maxY = Math.max(maxY, P[i * 3 + 1]);
  }
  const H = maxY - minY;
  const o = outline(P, tris, minX, maxX, minY, H);
  const up = (f) => minY + f * H; // a height, as a fraction of the figure

  // The body's centre line. At the hips and at the head the widest span is
  // the body itself, whatever the arms are doing; between the two it is
  // taken as straight, which follows a figure that leans.
  const widest = (spans) => spans.reduce((best, s) => (!best || s[1] - s[0] > best[1] - best[0] ? s : best), null);
  const middleAt = (y) => { const s = widest(o.at(y)); return (s[0] + s[1]) / 2; };
  const cx = middleAt(up(0.5));
  const headX = middleAt(up(0.94));
  const mid = (y) => cx + (headX - cx) * Math.max(0, Math.min(1, (y - up(0.5)) / (0.44 * H)));
  const body = (y) => { const spans = o.at(y), c = mid(y); return spans.find((s) => s[0] <= c && s[1] >= c) || widest(spans); };

  // Neck: the narrowest row of the body between the chin and the shoulders.
  let neckY = up(0.84), neckW = Infinity;
  for (let y = up(0.9); y > up(0.76); y -= o.R) {
    const s = body(y);
    if (s && s[1] - s[0] < neckW) { neckW = s[1] - s[0]; neckY = y; }
  }

  // Arms, as the outline shows them: going down from the shoulders, the
  // first span that stands clear of the body on each side, then whichever
  // span continues it in each row below, down to the fingertips. Legs are
  // the spans that aren't arms.
  const armSpan = { 1: new Map(), [-1]: new Map() };
  for (const side of [1, -1]) {
    let last = null;
    for (let y = neckY - 0.03 * H; y > minY; y -= o.R) {
      const spans = o.at(y);
      let next = null;
      if (!last) {
        const b = body(y);
        const clear = spans.filter((s) => (side > 0 ? s[0] > b[1] : s[1] < b[0]) && s[1] - s[0] > 2 * o.R);
        if (y > up(0.35) && clear.length) next = clear.reduce((a, s) => (Math.abs(s[0] - mid(y)) < Math.abs(a[0] - mid(y)) ? s : a));
      } else {
        next = spans.find((s) => s[0] <= last[1] && s[1] >= last[0] && (side > 0 ? s[0] > mid(y) : s[1] < mid(y))) || null;
        if (!next) break;
      }
      if (next) { armSpan[side].set(o.rowOf(y), next); last = next; }
    }
  }
  const legSpans = (y) => o.at(y).filter((s) => s !== armSpan[1].get(o.rowOf(y)) && s !== armSpan[-1].get(o.rowOf(y)) && s[1] - s[0] > 0.02 * H);
  let crotchY = minY;
  for (let y = up(0.56), run = 0; y > up(0.06); y -= o.R) {
    run = legSpans(y).length >= 2 ? run + 1 : 0;
    if (run >= 6) { crotchY = y + 6 * o.R; break; }
  }
  // The x between the legs at a height, and each leg's middle.
  const split = (y) => {
    const s = legSpans(y);
    return y < crotchY && s.length >= 2 ? (s[0][1] + s[s.length - 1][0]) / 2 : cx;
  };
  const legMiddle = (y, side) => {
    const s = legSpans(y);
    if (y < crotchY && s.length >= 2) { const leg = side > 0 ? s[s.length - 1] : s[0]; return (leg[0] + leg[1]) / 2; }
    return cx + side * 0.055 * H;
  };

  // Depth: the middle of the surface near a point.
  const at = (x, y, r = 0.03 * H) => {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++)
      if (Math.abs(P[i * 3] - x) < r && Math.abs(P[i * 3 + 1] - y) < r) { lo = Math.min(lo, P[i * 3 + 2]); hi = Math.max(hi, P[i * 3 + 2]); }
    return [x, y, lo === Infinity ? 0 : (lo + hi) / 2];
  };

  const hipY = up(0.5), kneeY = up(0.27), ankleY = up(0.05);
  const leg = {};
  for (const side of [1, -1]) {
    const kneeX = legMiddle(kneeY, side), ankleX = legMiddle(ankleY, side);
    // The hip sits under the pelvis, a little inside the leg's own line.
    const hipX = cx + side * Math.min(0.06 * H, Math.max(0.045 * H, Math.abs(kneeX - cx) * 0.8));
    const ankle = at(ankleX, ankleY);
    leg[side] = { hip: at(hipX, hipY), knee: at(kneeX, kneeY), ankle, toe: [ankleX, minY, ankle[2] + 0.07 * H] };
  }

  const pos = [];
  pos[J.Hips] = at(cx, hipY + 0.03 * H, 0.05 * H);
  pos[J.Spine] = at(mid(hipY + 0.11 * H), hipY + 0.11 * H, 0.05 * H);
  const shoulderY = neckY - 0.045 * H;
  pos[J.Chest] = at(mid(shoulderY - 0.09 * H), shoulderY - 0.09 * H, 0.05 * H);
  pos[J.Neck] = at(mid(neckY), neckY - 0.01 * H);
  pos[J.Head] = at(mid(neckY), neckY + 0.035 * H);
  const torso = [pos[J.Hips], pos[J.Spine], pos[J.Chest], pos[J.Neck]];

  // Arms in depth. The outline can't show an upper arm that hangs against
  // the body, so: start from a straight line from shoulder to fingertip,
  // take the vertices nearer to it than to the torso or a leg, follow their
  // middle, and put the elbow where that middle strays furthest from
  // straight. Twice, so the second pass starts from a bent arm.
  const shoulders = body(neckY - 0.04 * H);
  const arm = {};
  for (const side of [1, -1]) {
    // Just inside the outline at shoulder height; but with the arms held
    // high the outline there runs out to the hand, so never further from
    // the centre line than a shoulder is.
    const edge = side > 0 ? shoulders[1] - 0.03 * H : shoulders[0] + 0.03 * H;
    const centre = mid(shoulderY);
    const shoulder = at(centre + side * Math.min(Math.abs(edge - centre), 0.105 * H), shoulderY);
    let tip = null;
    for (const [row, s] of armSpan[side]) {
      const x = side > 0 ? s[1] : s[0];
      if (!tip || (x - tip[0]) * side > 0) tip = [x, minY + (row - 1) * o.R, 0];
    }
    if (!tip) throw new Error("no arm stands clear of the body on the " + (side > 0 ? "left" : "right") + ": the figure needs an A-pose");
    tip = at(tip[0] - side * 0.01 * H, tip[1], 0.02 * H);
    const legLine = [leg[side].hip, leg[side].knee, leg[side].ankle];
    let line = [shoulder, tip], elbow = null, wrist = null;
    for (let pass = 0; pass < 2; pass++) {
      const dir = [tip[0] - shoulder[0], tip[1] - shoulder[1], tip[2] - shoulder[2]];
      const len2 = dir[0] * dir[0] + dir[1] * dir[1] + dir[2] * dir[2];
      const BINS = 24;
      const sum = Array.from({ length: BINS }, () => [0, 0, 0, 0]);
      for (let i = 0; i < n; i++) {
        const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
        if ((p[0] - mid(p[1])) * side < 0 || p[1] > neckY) continue;
        const dArm = distToLine(p, line) / 0.045;
        if (dArm > distToLine(p, torso) / 0.1 || dArm > distToLine(p, legLine) / 0.075) continue;
        const s = ((p[0] - shoulder[0]) * dir[0] + (p[1] - shoulder[1]) * dir[1] + (p[2] - shoulder[2]) * dir[2]) / len2;
        if (s < 0 || s >= 1) continue;
        const b = sum[Math.floor(s * BINS)];
        b[0] += p[0]; b[1] += p[1]; b[2] += p[2]; b[3]++;
      }
      const along = (k) => [0, 1, 2].map((c) => shoulder[c] + (dir[c] * (k + 0.5)) / BINS);
      const middle = sum.map((b, k) => (b[3] >= 3 ? [b[0] / b[3], b[1] / b[3], b[2] / b[3]] : along(k)));
      elbow = middle[Math.floor(0.43 * BINS)];
      let far = 0.012 * H;
      for (let k = Math.floor(0.3 * BINS); k <= Math.floor(0.62 * BINS); k++) {
        const off = distToSegment(middle[k], shoulder, tip);
        if (off > far) { far = off; elbow = middle[k]; }
      }
      // The wrist is a hand's length back from the fingertip, along the arm.
      wrist = middle[BINS - 1];
      for (let k = BINS - 1, walked = Math.hypot(tip[0] - wrist[0], tip[1] - wrist[1], tip[2] - wrist[2]); k > 0 && walked < 0.095 * H; k--) {
        walked += Math.hypot(middle[k][0] - middle[k - 1][0], middle[k][1] - middle[k - 1][1], middle[k][2] - middle[k - 1][2]);
        wrist = middle[k - 1];
      }
      line = [shoulder, elbow, wrist, tip];
    }
    arm[side] = { shoulder, elbow, wrist, tip };
  }
  pos[J.LeftArm] = arm[1].shoulder; pos[J.LeftForeArm] = arm[1].elbow; pos[J.LeftHand] = arm[1].wrist;
  pos[J.RightArm] = arm[-1].shoulder; pos[J.RightForeArm] = arm[-1].elbow; pos[J.RightHand] = arm[-1].wrist;
  pos[J.LeftUpLeg] = leg[1].hip; pos[J.LeftLeg] = leg[1].knee; pos[J.LeftFoot] = leg[1].ankle;
  pos[J.RightUpLeg] = leg[-1].hip; pos[J.RightLeg] = leg[-1].knee; pos[J.RightFoot] = leg[-1].ankle;

  // Each bone's line: the surface gathers round it.
  const bones = [];
  bones[J.Hips] = [pos[J.Hips], pos[J.Spine]];
  bones[J.Spine] = [pos[J.Spine], pos[J.Chest]];
  bones[J.Chest] = [pos[J.Chest], pos[J.Neck]];
  bones[J.Neck] = [pos[J.Neck], pos[J.Head]];
  bones[J.Head] = [pos[J.Head], [headX, maxY, pos[J.Head][2]]];
  for (const side of [1, -1]) {
    bones[ARM[side][0]] = [arm[side].shoulder, arm[side].elbow];
    bones[ARM[side][1]] = [arm[side].elbow, arm[side].wrist];
    bones[ARM[side][2]] = [arm[side].wrist, arm[side].tip];
    bones[LEG[side][0]] = [leg[side].hip, leg[side].knee];
    bones[LEG[side][1]] = [leg[side].knee, leg[side].ankle];
    bones[LEG[side][2]] = [leg[side].ankle, leg[side].toe];
  }
  return { pos, bones, H, minY, cx, mid, neckY, hipY, crotchY, split };
}

// Four bones and four weights per vertex. First every vertex goes whole to
// one bone: the nearest, among those allowed where it is (hair belongs to
// the head, and a trouser leg never follows the other leg). Then each
// bone's hold is spread along the surface, vertex to neighbouring vertex,
// so a joint bends over a few centimetres instead of creasing. Spreading
// along the surface, not through the air, is what keeps an arm from
// dragging the side of the torso it hangs beside.
function bind(P, tris, rig) {
  const n = P.length / 3;
  const { H } = rig;
  const B = JOINTS.length;

  // Vertices that share a position (split for texturing) act as one.
  const weld = new Int32Array(n);
  const seen = new Map();
  let count = 0;
  for (let i = 0; i < n; i++) {
    const key = Math.round(P[i * 3] * 1e5) + "," + Math.round(P[i * 3 + 1] * 1e5) + "," + Math.round(P[i * 3 + 2] * 1e5);
    let w = seen.get(key);
    if (w === undefined) { w = count++; seen.set(key, w); }
    weld[i] = w;
  }
  const near = Array.from({ length: count }, () => new Set());
  for (let t = 0; t < tris.length; t += 3) {
    const a = weld[tris[t]], b = weld[tris[t + 1]], c = weld[tris[t + 2]];
    if (a !== b) { near[a].add(b); near[b].add(a); }
    if (b !== c) { near[b].add(c); near[c].add(b); }
    if (a !== c) { near[a].add(c); near[c].add(a); }
  }

  let hold = new Float32Array(count * B);
  const done = new Uint8Array(count);
  for (let i = 0; i < n; i++) {
    const w = weld[i];
    if (done[w]) continue;
    done[w] = 1;
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
    const side = p[0] >= rig.mid(p[1]) ? 1 : -1;
    let allowed;
    if (p[1] > rig.neckY + 0.01 * H) allowed = [J.Neck, J.Head];
    else {
      allowed = [J.Hips, J.Spine, J.Chest, J.Neck, ...ARM[side]];
      if (p[1] < rig.hipY + 0.06 * H) allowed.push(...LEG[p[0] >= rig.split(p[1]) ? 1 : -1]);
    }
    let best = allowed[0], bestD = Infinity;
    for (const j of allowed) {
      const d = distToSegment(p, rig.bones[j][0], rig.bones[j][1]) / REACH[j];
      if (d < bestD) { bestD = d; best = j; }
    }
    hold[w * B + best] = 1;
  }
  for (let pass = 0; pass < SMOOTHING_PASSES; pass++) {
    const next = new Float32Array(count * B);
    for (let w = 0; w < count; w++) {
      const k = near[w].size;
      for (let j = 0; j < B; j++) {
        let sum = 0;
        for (const v of near[w]) sum += hold[v * B + j];
        next[w * B + j] = k ? 0.5 * hold[w * B + j] + (0.5 * sum) / k : hold[w * B + j];
      }
    }
    hold = next;
  }

  const joints = new Uint8Array(n * 4);
  const weights = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const w = weld[i];
    const top = [];
    for (let j = 0; j < B; j++) if (hold[w * B + j] > 0.01) top.push([j, hold[w * B + j]]);
    top.sort((a, b) => b[1] - a[1]);
    const kept = top.slice(0, 4);
    const total = kept.reduce((s, k) => s + k[1], 0);
    kept.forEach(([j, v], k) => { joints[i * 4 + k] = j; weights[i * 4 + k] = v / total; });
  }
  return { joints, weights };
}

// Writes the GLB again with the skin added, the feet on y = 0 and the body's
// centre line on x = 0.
function writeSkinned(src, P, rig, skin, outPath) {
  const { json } = src;
  const prim = json.meshes[0].primitives[0];
  const posAcc = json.accessors[prim.attributes.POSITION];
  const posBv = json.bufferViews[posAcc.bufferView];
  const n = P.length / 3;
  const lift = [-rig.cx, -rig.minY, 0];
  const moved = new Float32Array(P.length);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++) {
      const v = P[i * 3 + k] + lift[k];
      moved[i * 3 + k] = v; min[k] = Math.min(min[k], v); max[k] = Math.max(max[k], v);
    }
  const bin = Buffer.from(src.bin);
  Buffer.from(moved.buffer).copy(bin, (posBv.byteOffset || 0) + (posAcc.byteOffset || 0));
  posAcc.min = min; posAcc.max = max;

  const jointPos = rig.pos.map((p) => [p[0] + lift[0], p[1] + lift[1], p[2] + lift[2]]);
  const ibm = new Float32Array(JOINTS.length * 16);
  jointPos.forEach((p, j) => ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -p[0], -p[1], -p[2], 1], j * 16));

  const chunks = [bin];
  let length = bin.length;
  const add = (typed, target) => {
    const pad = (4 - (length % 4)) % 4;
    if (pad) { chunks.push(Buffer.alloc(pad)); length += pad; }
    const b = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    json.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: b.length, ...(target ? { target } : {}) });
    chunks.push(b); length += b.length;
    return json.bufferViews.length - 1;
  };
  const accessor = (bufferView, componentType, count, type) => { json.accessors.push({ bufferView, componentType, count, type }); return json.accessors.length - 1; };
  prim.attributes.JOINTS_0 = accessor(add(skin.joints, 34962), 5121, n, "VEC4");
  prim.attributes.WEIGHTS_0 = accessor(add(skin.weights, 34962), 5126, n, "VEC4");
  const ibmAcc = accessor(add(ibm), 5126, JOINTS.length, "MAT4");

  // Nodes: the mesh, then the joints, each placed relative to its parent.
  const meshNode = json.nodes.findIndex((nd) => nd.mesh === 0);
  const first = json.nodes.length;
  JOINTS.forEach(([name, parent], j) => {
    json.nodes.push({ name, translation: parent < 0 ? jointPos[j] : jointPos[j].map((v, k) => v - jointPos[parent][k]) });
  });
  JOINTS.forEach(([, parent], j) => {
    if (parent < 0) return;
    const nd = json.nodes[first + parent];
    (nd.children = nd.children || []).push(first + j);
  });
  json.skins = [{ name: "Figure", joints: JOINTS.map((_, j) => first + j), inverseBindMatrices: ibmAcc, skeleton: first }];
  const node = json.nodes[meshNode];
  node.skin = 0;
  delete node.translation; delete node.rotation; delete node.scale; delete node.matrix;
  json.nodes.push({ name: "Figure", children: [meshNode, first] });
  json.scenes[json.scene || 0].nodes = [json.nodes.length - 1];

  const pad = (4 - (length % 4)) % 4;
  if (pad) { chunks.push(Buffer.alloc(pad)); length += pad; }
  json.buffers[0].byteLength = length;
  fs.writeFileSync(outPath, glbBytes(json, Buffer.concat(chunks)));
  return jointPos;
}

// A GLB file from its JSON and its binary chunk, whose length is a multiple of 4.
function glbBytes(json, bin) {
  let text = Buffer.from(JSON.stringify(json), "utf8");
  if (text.length % 4) text = Buffer.concat([text, Buffer.alloc(4 - (text.length % 4), 0x20)]);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + text.length + 8 + bin.length, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(text.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, text, bh, bin]);
}

// Rigs inPath. With outPath it also writes the skinned GLB.
function rig(inPath, outPath) {
  const src = loadGlb(inPath);
  if (src.json.meshes.length !== 1 || src.json.meshes[0].primitives.length !== 1) throw new Error("expected one mesh with one primitive");
  const prim = src.json.meshes[0].primitives[0];
  const P = accessorData(src.json, src.bin, prim.attributes.POSITION);
  const tris = accessorData(src.json, src.bin, prim.indices);
  const found = findJoints(P, tris);
  const skin = bind(P, tris, found);
  const jointPos = outPath ? writeSkinned(src, P, found, skin, outPath) : null;
  return { P, tris, found, skin, jointPos };
}

module.exports = { JOINTS, J, rig, loadGlb, accessorData, glbBytes };

if (require.main === module) {
  const [inPath, outPath] = process.argv.slice(2);
  if (!inPath || !outPath) { console.error("usage: node rig_person.js in.glb out.glb"); process.exit(2); }
  const { found, jointPos, P } = rig(inPath, outPath);
  const f = (v) => v.toFixed(3);
  const frac = (y) => f((y - found.minY) / found.H);
  console.log(`${P.length / 3} vertices. Neck at ${frac(found.neckY)} of the height, legs part at ${frac(found.crotchY)}.`);
  JOINTS.forEach(([name], j) => console.log(name.padEnd(13), jointPos[j].map(f).join(" ")));
}
