#!/usr/bin/env node
// Bakes Character Animation clips onto a figure rigged by rig_person.js, so
// the figure moves the way Lens Studio's Character Animation tool moves a
// Bitmoji.
//
//   node animate_person.mjs figure.glb out.glb Dance=hiphop.fbx Walk=walk.fbx@0.5-6.5 …
//
// The clips are the tool's Bitmoji animations (FBX), from its Animation
// Library, a text prompt or a video. Lens Studio plays a clip on another rig
// only when the bones have the same names, and rig_person.js makes seventeen
// bones of its own, so the motion is carried across here. Every frame, each
// figure bone takes its Bitmoji bone's turn away from the Bitmoji's rest pose,
// after the two bones' rest directions are lined up: the Bitmoji rests in a
// T-pose, the figure in the pose of its picture. The hips take the Bitmoji's
// sway, scaled to the figure's legs, at the height that puts the lowest point
// of her posed mesh on the floor: library clips hold the Bitmoji's hips still
// and move only its feet, so their floor has to be found again every frame.
// That loses jumps. Any drift across the floor is taken out too, so she moves
// on the spot and the Lens decides where she goes. `@from-to` keeps only that
// stretch of a clip, in seconds. For each clip it prints how fast its steps
// would carry her, as a share of her height per second: DancerController's
// walkClipSpeed.
//
// The output is figure.glb with one glTF animation per clip, 30 frames a
// second. Needs `npm install` in this folder for three.js's FBX reader.

import fs from "fs";
import { createRequire } from "module";
import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";

const require = createRequire(import.meta.url);
const { JOINTS, loadGlb, accessorData, glbBytes } = require("./rig_person.js");

const FPS = 30;

// Each figure bone, the Bitmoji bone it follows, and the ends that give the
// two bones their rest directions: [figure from, figure to, Bitmoji from,
// Bitmoji to]. A bone without ends takes the Bitmoji bone's turn as it is:
// hips, head and feet face the same way in both rest poses. A hand is lined
// up like its forearm.
const FOLLOW = {
  Hips: ["C_pelvis0001"],
  Spine: ["C_spine0001", ["Spine", "Chest", "C_spine0001", "C_spine0003"]],
  Chest: ["C_spine0003", ["Chest", "Neck", "C_spine0003", "C_neck0001"]],
  Neck: ["C_neck0001", ["Neck", "Head", "C_neck0001", "C_head"]],
  Head: ["C_head"],
};
for (const [side, s] of [["Left", "L"], ["Right", "R"]]) {
  Object.assign(FOLLOW, {
    [side + "Arm"]: [s + "_armUpper0001", [side + "Arm", side + "ForeArm", s + "_armUpper0001", s + "_armLower0001"]],
    [side + "ForeArm"]: [s + "_armLower0001", [side + "ForeArm", side + "Hand", s + "_armLower0001", s + "_hand0001"]],
    [side + "Hand"]: [s + "_hand0001", [side + "ForeArm", side + "Hand", s + "_armLower0001", s + "_hand0001"]],
    [side + "UpLeg"]: [s + "_legUpper0001", [side + "UpLeg", side + "Leg", s + "_legUpper0001", s + "_legLower0001"]],
    [side + "Leg"]: [s + "_legLower0001", [side + "Leg", side + "Foot", s + "_legLower0001", s + "_foot0001"]],
    [side + "Foot"]: [s + "_foot0001"],
  });
}
const bitmojiBone = (name) => name + "_bind_JNT";

function loadFbx(path) {
  const b = fs.readFileSync(path);
  // Only the skeleton and its animation are wanted. A clip from a text prompt
  // carries the Bitmoji's textures too, which Node can't load, and the reader
  // warns about every material.
  const { warn } = console, { load } = THREE.TextureLoader.prototype;
  console.warn = () => {};
  THREE.TextureLoader.prototype.load = () => new THREE.Texture();
  try {
    return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "");
  } finally {
    console.warn = warn;
    THREE.TextureLoader.prototype.load = load;
  }
}

// The figure's joints: glTF node index and rest position, by name.
function figureJoints(json) {
  const node = {};
  for (const n of json.skins[0].joints) node[json.nodes[n].name] = n;
  const rest = {};
  for (const [name, parent] of JOINTS) {
    const t = new THREE.Vector3(...json.nodes[node[name]].translation);
    rest[name] = parent < 0 ? t : t.add(rest[JOINTS[parent][0]]);
  }
  return { node, rest };
}

// The figure's mesh below a little above the knees, where her lowest point
// can be: positions, and each vertex's four bones and weights.
function lowerMesh(json, bin, rest) {
  const prim = json.meshes[0].primitives[0];
  const P = accessorData(json, bin, prim.attributes.POSITION);
  const JI = accessorData(json, bin, prim.attributes.JOINTS_0);
  const JW = accessorData(json, bin, prim.attributes.WEIGHTS_0);
  const top = Math.max(rest.LeftLeg.y, rest.RightLeg.y) + 0.05;
  const verts = [];
  for (let i = 0; i < P.length / 3; i++) if (P[i * 3 + 1] < top) verts.push(i);
  return { P, JI, JW, verts };
}

// One stretch of a clip, sampled: per frame, each figure joint's rotation
// relative to its parent, and the hips' position; and how fast its steps
// would carry her.
function bake(fbxPath, rest, mesh, from = 0, to = Infinity) {
  const root = loadFbx(fbxPath);
  const clip = root.animations[0];
  if (!clip || clip.duration <= 0) throw new Error(fbxPath + " has no animation");
  const start = Math.max(0, from), end = Math.min(clip.duration, to);
  if (end <= start) throw new Error(`${fbxPath}: nothing between ${from} and ${to} s; it is ${clip.duration.toFixed(2)} s long`);
  const bones = {};
  for (const [, from, ends] of Object.entries(FOLLOW).map(([k, v]) => [k, ...v]))
    for (const n of [from, ...(ends ? ends.slice(2) : [])]) {
      bones[n] = root.getObjectByName(bitmojiBone(n));
      if (!bones[n]) throw new Error(fbxPath + " has no " + bitmojiBone(n) + ": not a Bitmoji animation");
    }
  const worldQ = (n) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(bones[n].matrixWorld));
  const worldP = (n) => new THREE.Vector3().setFromMatrixPosition(bones[n].matrixWorld);

  root.updateMatrixWorld(true);
  const restInv = {}, align = {};
  for (const n of Object.keys(bones)) restInv[n] = worldQ(n).invert();
  for (const [joint, [, ends]] of Object.entries(FOLLOW)) {
    align[joint] = new THREE.Quaternion();
    if (!ends) continue;
    const ours = rest[ends[1]].clone().sub(rest[ends[0]]).normalize();
    const theirs = worldP(ends[3]).sub(worldP(ends[2])).normalize();
    align[joint].setFromUnitVectors(ours, theirs);
  }
  // How far her hips move for each unit the Bitmoji's do: her legs' length
  // next to theirs.
  const leg = (a, b, c) => a.distanceTo(b) + b.distanceTo(c);
  const scale = leg(rest.LeftUpLeg, rest.LeftLeg, rest.LeftFoot) / leg(worldP("L_legUpper0001"), worldP("L_legLower0001"), worldP("L_foot0001"));
  // Each joint's offset from its parent at rest.
  const offset = Object.fromEntries(JOINTS.map(([name, parent]) => [name, parent < 0 ? null : rest[name].clone().sub(rest[JOINTS[parent][0]])]));

  const mixer = new THREE.AnimationMixer(root);
  mixer.clipAction(clip).play();
  const frames = Math.max(2, Math.round((end - start) * FPS) + 1);
  const times = new Float32Array(frames);
  const local = Object.fromEntries(JOINTS.map(([name]) => [name, new Float32Array(frames * 4)]));
  const hips = [], lows = [], ankles = [];
  const world = {}, at = {}, v = new THREE.Vector3();
  for (let f = 0; f < frames; f++) {
    times[f] = Math.min(end - start, f / FPS);
    mixer.setTime(start + times[f]);
    root.updateMatrixWorld(true);
    for (const [name, parent] of JOINTS) {
      const from = FOLLOW[name][0];
      world[name] = worldQ(from).multiply(restInv[from]).multiply(align[name]);
      const q = parent < 0 ? world[name].clone() : world[JOINTS[parent][0]].clone().invert().multiply(world[name]);
      // Keep each joint's quaternions on one side, so frames blend the short way.
      const out = local[name];
      if (f > 0 && q.x * out[f * 4 - 4] + q.y * out[f * 4 - 3] + q.z * out[f * 4 - 2] + q.w * out[f * 4 - 1] < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      out.set([q.x, q.y, q.z, q.w], f * 4);
      // Where the joint is, with her hips at the origin.
      at[name] = parent < 0 ? new THREE.Vector3() : offset[name].clone().applyQuaternion(world[JOINTS[parent][0]]).add(at[JOINTS[parent][0]]);
    }
    // Her lowest point in this pose, with her hips at the origin.
    let low = Infinity;
    for (const i of mesh.verts) {
      let y = 0;
      for (let k = 0; k < 4; k++) {
        const w = mesh.JW[i * 4 + k];
        if (!w) continue;
        const name = JOINTS[mesh.JI[i * 4 + k]][0], r = rest[name];
        v.set(mesh.P[i * 3] - r.x, mesh.P[i * 3 + 1] - r.y, mesh.P[i * 3 + 2] - r.z).applyQuaternion(world[name]);
        y += w * (v.y + at[name].y);
      }
      low = Math.min(low, y);
    }
    lows.push(low);
    ankles.push({ L: at.LeftFoot.clone(), R: at.RightFoot.clone() });
    hips.push(worldP(FOLLOW.Hips[0]));
  }

  // Her hips sway as the Bitmoji's did, less any drift from the first frame
  // to the last, at the height that puts her lowest point on the floor.
  const first = hips[0], drift = hips[frames - 1].clone().sub(first);
  drift.y = 0;
  const hipsAt = new Float32Array(frames * 3);
  hips.forEach((p, f) => {
    const d = p.clone().sub(first).sub(drift.clone().multiplyScalar(f / (frames - 1))).multiplyScalar(scale);
    hipsAt.set([rest.Hips.x + d.x, -lows[f], rest.Hips.z + d.z], f * 3);
  });

  // On the spot, the foot she stands on slides back as fast as a real step
  // would carry her forward: the median of that speed, over frames where
  // the same foot stays the lower one.
  const slide = [];
  for (let f = 0; f + 1 < frames; f++) {
    const side = ankles[f].L.y < ankles[f].R.y ? "L" : "R";
    if ((ankles[f + 1].L.y < ankles[f + 1].R.y ? "L" : "R") !== side) continue;
    const speed = (ankles[f][side].z - ankles[f + 1][side].z) * FPS;
    if (speed > 0) slide.push(speed);
  }
  slide.sort((a, b) => a - b);
  const pace = slide.length ? slide[Math.floor(slide.length / 2)] : 0;
  return { times, local, hipsAt, seconds: end - start, pace };
}

function main() {
  const [inPath, outPath, ...clips] = process.argv.slice(2);
  if (!inPath || !outPath || !clips.length || clips.some((c) => !c.includes("="))) {
    console.error("usage: node animate_person.mjs figure.glb out.glb Name=clip.fbx [Name=clip.fbx …]");
    process.exit(2);
  }
  const { json, bin } = loadGlb(inPath);
  if (!json.skins) throw new Error(inPath + " has no skin: rig it with rig_person.js first");
  const { node, rest } = figureJoints(json);
  const mesh = lowerMesh(json, bin, rest);

  const chunks = [bin];
  let length = bin.length;
  const add = (typed) => {
    const pad = (4 - (length % 4)) % 4;
    if (pad) { chunks.push(Buffer.alloc(pad)); length += pad; }
    const b = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    json.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: b.length });
    chunks.push(b); length += b.length;
    return json.bufferViews.length - 1;
  };
  const accessor = (typed, type, extra = {}) => {
    const n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[type];
    json.accessors.push({ bufferView: add(typed), componentType: 5126, count: typed.length / n, type, ...extra });
    return json.accessors.length - 1;
  };

  json.animations = json.animations || [];
  for (const spec of clips) {
    const [name, source] = spec.split("=");
    const [path, stretch] = source.split("@");
    const [from, to] = stretch ? stretch.split("-").map(Number) : [0, Infinity];
    const { times, local, hipsAt, seconds, pace } = bake(path, rest, mesh, from, to);
    const input = accessor(times, "SCALAR", { min: [times[0]], max: [times[times.length - 1]] });
    const samplers = [], channels = [];
    const channel = (target, path, output) => {
      samplers.push({ input, output, interpolation: "LINEAR" });
      channels.push({ sampler: samplers.length - 1, target: { node: target, path } });
    };
    for (const [joint] of JOINTS) channel(node[joint], "rotation", accessor(local[joint], "VEC4"));
    channel(node.Hips, "translation", accessor(hipsAt, "VEC3"));
    json.animations.push({ name, samplers, channels });
    console.log(`${name}: ${seconds.toFixed(2)} s, ${times.length} frames, steps that would carry her ${pace.toFixed(2)} of her height a second`);
  }
  const pad = (4 - (length % 4)) % 4;
  if (pad) { chunks.push(Buffer.alloc(pad)); length += pad; }
  json.buffers[0].byteLength = length;
  fs.writeFileSync(outPath, glbBytes(json, Buffer.concat(chunks)));
}

main();
