#!/usr/bin/env node
// Fits a generated picture frame to our photographs.
//
// SPECS text-to-3D makes handsome frames with wide mouldings: asked three
// ways for a slim one, it gave mouldings 15 to 22% of the frame's width.
// Scaled up until the opening holds a 90 x 120 cm photograph, that is 19 cm
// or more of gold on each side, and neighbouring frames on the salon's arc
// touch. This script keeps the frame's look and changes its proportions,
// the way a nine-slice image is stretched: the opening is scaled to the
// photograph, the moulding is scaled evenly (so the corner ornaments keep
// their shape), and only the straight runs between the corners stretch.
//
// GildedFrame.glb here is its output. The generated frame it was made from
// wasn't kept.
//
//   node fit_frame.js generated.glb GildedFrame.glb [--open=89x119] [--moulding=0.75]
//
// --open      the opening to make, in cm, width x height. Half a centimetre
//             less than the photograph on each side tucks its edge under
//             the frame's lip.
// --moulding  scale of the moulding's own section, depth included, measured
//             against the generated frame at 100 cm tall.
//
// The opening is found by looking at the frame from the front: the flat
// panel (or the hole) in the middle, followed outward to where the moulding
// starts. The output has the centre of the opening at the origin and is in
// metres, which Lens Studio imports at 100 to the centimetre.
//
// Handles what the generator makes: one mesh, one primitive, float
// positions, no node transform.
const fs = require("fs");

const args = process.argv.slice(2);
const files = args.filter((a) => !a.startsWith("--"));
const flag = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
if (files.length !== 2) {
  console.error("usage: node fit_frame.js generated.glb out.glb [--open=89x119] [--moulding=0.75]");
  process.exit(2);
}
const [openW, openH] = flag("open", "89x119").split("x").map(Number);
const moulding = Number(flag("moulding", "0.75"));
if (!(openW > 0 && openH > 0 && moulding > 0)) {
  console.error("--open wants WIDTHxHEIGHT in cm and --moulding a positive number");
  process.exit(2);
}

const glb = Buffer.from(fs.readFileSync(files[0]));
const jsonLength = glb.readUInt32LE(12);
const gltf = JSON.parse(glb.toString("utf8", 20, 20 + jsonLength));
const bin = glb.subarray(20 + jsonLength + 8, 20 + jsonLength + 8 + glb.readUInt32LE(20 + jsonLength));

const node = gltf.nodes.find((n) => n.mesh !== undefined);
if (gltf.meshes.length !== 1 || gltf.meshes[0].primitives.length !== 1 || node.matrix || node.rotation || node.scale || node.translation) {
  console.error("fit_frame: expected one untransformed mesh with one primitive");
  process.exit(1);
}
const primitive = gltf.meshes[0].primitives[0];
const view = (accessor) => {
  const bufferView = gltf.bufferViews[accessor.bufferView];
  return { offset: (bufferView.byteOffset || 0) + (accessor.byteOffset || 0), stride: bufferView.byteStride || 12 };
};
const positions = gltf.accessors[primitive.attributes.POSITION];
const normals = primitive.attributes.NORMAL !== undefined ? gltf.accessors[primitive.attributes.NORMAL] : null;
const indices = gltf.accessors[primitive.indices];
if (positions.componentType !== 5126 || (normals && normals.componentType !== 5126)) {
  console.error("fit_frame: positions and normals must be 32-bit floats");
  process.exit(1);
}
const at = view(positions);
const point = (i) => [bin.readFloatLE(at.offset + i * at.stride), bin.readFloatLE(at.offset + i * at.stride + 4), bin.readFloatLE(at.offset + i * at.stride + 8)];
const indexAt = view(indices);
const indexSize = { 5121: 1, 5123: 2, 5125: 4 }[indices.componentType];
const index = (i) => {
  const o = indexAt.offset + i * indexSize;
  return indexSize === 4 ? bin.readUInt32LE(o) : indexSize === 2 ? bin.readUInt16LE(o) : bin.readUInt8(o);
};

// Everything below is measured in cm on the frame scaled to 100 cm tall,
// centred, so the numbers mean the same for any generated frame.
const min = [Infinity, Infinity, Infinity];
const max = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < positions.count; i++) {
  const p = point(i);
  for (let k = 0; k < 3; k++) {
    min[k] = Math.min(min[k], p[k]);
    max[k] = Math.max(max[k], p[k]);
  }
}
const unit = 100 / (max[1] - min[1]);
const centre = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
const cm = (p) => [(p[0] - centre[0]) * unit, (p[1] - centre[1]) * unit, (p[2] - centre[2]) * unit];
const halfW = ((max[0] - min[0]) * unit) / 2;

// The frame seen from the front: the nearest surface at each point of a
// grid, four samples to the centimetre.
const GRID = 4;
const cols = Math.ceil(halfW * 2 * GRID) + 1;
const rows = 100 * GRID + 1;
const depth = new Float32Array(cols * rows).fill(-Infinity);
const col = (x) => (x + halfW) * GRID;
const row = (y) => (50 - y) * GRID;
for (let t = 0; t < indices.count; t += 3) {
  const a = cm(point(index(t)));
  const b = cm(point(index(t + 1)));
  const c = cm(point(index(t + 2)));
  const x0 = col(a[0]), y0 = row(a[1]), x1 = col(b[0]), y1 = row(b[1]), x2 = col(c[0]), y2 = row(c[1]);
  const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  if (Math.abs(area) < 1e-9) continue;
  const left = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
  const right = Math.min(cols - 1, Math.ceil(Math.max(x0, x1, x2)));
  const top = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
  const bottom = Math.min(rows - 1, Math.ceil(Math.max(y0, y1, y2)));
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const u = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / area;
      const v = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / area;
      if (u < -0.01 || v < -0.01 || u + v > 1.01) continue;
      const z = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]);
      if (z > depth[y * cols + x]) depth[y * cols + x] = z;
    }
  }
}

// From the middle outward, the opening lasts as long as the surface stays
// where it is in the middle: the same flat panel to within half a
// centimetre, or nothing at all if the frame is open.
const midCol = Math.floor(cols / 2);
const midRow = Math.floor(rows / 2);
const middle = depth[midRow * cols + midCol];
const inOpening = (x, y) => {
  const d = depth[y * cols + x];
  return Number.isFinite(middle) ? Math.abs(d - middle) < 0.5 : !Number.isFinite(d);
};
let l = midCol, r = midCol, t = midRow, b = midRow;
while (l > 0 && inOpening(l - 1, midRow)) l--;
while (r < cols - 1 && inOpening(r + 1, midRow)) r++;
while (t > 0 && inOpening(midCol, t - 1)) t--;
while (b < rows - 1 && inOpening(midCol, b + 1)) b++;
const raw = { left: l / GRID - halfW, right: r / GRID - halfW, top: 50 - t / GRID, bottom: 50 - b / GRID };
if (raw.right - raw.left < 10 || raw.top - raw.bottom < 10) {
  console.error("fit_frame: found no opening in the middle of this frame");
  process.exit(1);
}

// Three stretches along each axis: the moulding, the opening, the moulding.
const fit = (v, low, high, target) => {
  const inner = target / (high - low);
  if (v < low) return [-target / 2 + (v - low) * moulding, moulding];
  if (v > high) return [target / 2 + (v - high) * moulding, moulding];
  return [-target / 2 + (v - low) * inner, inner];
};
const outMin = [Infinity, Infinity, Infinity];
const outMax = [-Infinity, -Infinity, -Infinity];
const normalAt = normals ? view(normals) : null;
for (let i = 0; i < positions.count; i++) {
  const p = cm(point(i));
  const [x, sx] = fit(p[0], raw.left, raw.right, openW);
  const [y, sy] = fit(p[1], raw.bottom, raw.top, openH);
  const out = [x / 100, y / 100, (p[2] * moulding) / 100];
  const o = at.offset + i * at.stride;
  for (let k = 0; k < 3; k++) {
    bin.writeFloatLE(out[k], o + k * 4);
    outMin[k] = Math.min(outMin[k], out[k]);
    outMax[k] = Math.max(outMax[k], out[k]);
  }
  if (normalAt) {
    // A surface stretched along an axis leans its normal away from it.
    const q = normalAt.offset + i * normalAt.stride;
    const n = [bin.readFloatLE(q) / sx, bin.readFloatLE(q + 4) / sy, bin.readFloatLE(q + 8) / moulding];
    const length = Math.hypot(n[0], n[1], n[2]) || 1;
    for (let k = 0; k < 3; k++) bin.writeFloatLE(n[k] / length, q + k * 4);
  }
}
positions.min = outMin.map(Math.fround);
positions.max = outMax.map(Math.fround);

let json = Buffer.from(JSON.stringify(gltf), "utf8");
if (json.length % 4) json = Buffer.concat([json, Buffer.alloc(4 - (json.length % 4), 0x20)]);
const header = Buffer.alloc(20);
header.write("glTF");
header.writeUInt32LE(2, 4);
header.writeUInt32LE(20 + json.length + 8 + bin.length, 8);
header.writeUInt32LE(json.length, 12);
header.write("JSON", 16);
const binHeader = Buffer.alloc(8);
binHeader.writeUInt32LE(bin.length, 0);
binHeader.write("BIN\0", 4);
fs.writeFileSync(files[1], Buffer.concat([header, json, binHeader, bin]));

const span = (k) => ((outMax[k] - outMin[k]) * 100).toFixed(1);
console.log(`opening found: ${(raw.right - raw.left).toFixed(1)} x ${(raw.top - raw.bottom).toFixed(1)} cm of ${(halfW * 2).toFixed(1)} x 100.0`);
console.log(`fitted: opening ${openW} x ${openH} cm, frame ${span(0)} x ${span(1)} x ${span(2)} cm`);
