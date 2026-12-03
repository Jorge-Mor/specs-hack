// The gallery: a quiet hall with photographs down both walls and one at the
// far end.
// Metres, +y up; the wearer comes in at START and looks down -z. The Lens
// hangs its portraits at the same places, relative to where the wearer
// starts (lens/README.md), so keep the two in step.
import * as THREE from "three";

export const HALL = { x0: -2.5, x1: 2.5, z0: -11.5, z1: 2, height: 4.2 };
// Where walking stops: an arm's length from the walls.
export const WALK_BOUNDS = { x0: HALL.x0 + 0.6, x1: HALL.x1 - 0.6, z0: HALL.z0 + 0.7, z1: HALL.z1 - 0.4 };
export const START = { pos: new THREE.Vector3(0, 1.6, 1.0), yaw: 0 };
const HANG = 1.5; // painting centre height

// Wall slots in catalog order: the far wall first (the portrait you see on
// arrival), then left and right pairs from the entrance inward. yaw turns
// the painting's +z (its front) to face into the hall.
export const SLOTS = [
  { pos: [0, HANG, HALL.z0 + 0.04], yaw: 0 },
  { pos: [HALL.x0 + 0.04, HANG, -2.4], yaw: Math.PI / 2 },
  { pos: [HALL.x1 - 0.04, HANG, -2.4], yaw: -Math.PI / 2 },
  { pos: [HALL.x0 + 0.04, HANG, -5.6], yaw: Math.PI / 2 },
  { pos: [HALL.x1 - 0.04, HANG, -5.6], yaw: -Math.PI / 2 },
  { pos: [HALL.x0 + 0.04, HANG, -8.8], yaw: Math.PI / 2 },
  { pos: [HALL.x1 - 0.04, HANG, -8.8], yaw: -Math.PI / 2 },
];

function stone(ctx, w, h) {
  // Dark honed stone in large slabs, drawn once into a repeating texture.
  ctx.fillStyle = "#1b1a19";
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 256) {
    for (let x = 0; x < w; x += 256) {
      ctx.fillStyle = `hsl(30 4% ${9.5 + Math.random() * 2.5}%)`;
      ctx.fillRect(x + 1, y + 1, 254, 254);
    }
  }
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,0.025)" : "rgba(0,0,0,0.08)";
    ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 14, 1);
  }
}

function plaster(ctx, w, h) {
  // Lime plaster: one warm grey, clouded a little so the lamps have
  // something to fall on.
  ctx.fillStyle = "#34312e";
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = 30 + Math.random() * 90;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, Math.random() < 0.5 ? "rgba(255,245,230,0.018)" : "rgba(0,0,0,0.03)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
}

function canvasTexture(w, h, draw, repeat) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  return t;
}

// The room itself: what is really there (the REAL layer).
export function buildHall() {
  const room = new THREE.Group();
  room.name = "hall";
  const W = HALL.x1 - HALL.x0;
  const D = HALL.z1 - HALL.z0;
  const cz = (HALL.z0 + HALL.z1) / 2;

  // Honed stone: smooth enough to carry a soft reflection of the lamps.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({ map: canvasTexture(512, 512, stone, [W / 2.4, D / 2.4]), roughness: 0.3, metalness: 0.15 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, cz);

  const wallMat = (span) => new THREE.MeshStandardMaterial({ map: canvasTexture(512, 512, plaster, [span / 3, HALL.height / 3]), roughness: 0.96 });
  const walls = [
    [W, HALL.height, 0, HALL.height / 2, HALL.z0, 0],
    [W, HALL.height, 0, HALL.height / 2, HALL.z1, Math.PI],
    [D, HALL.height, HALL.x0, HALL.height / 2, cz, Math.PI / 2],
    [D, HALL.height, HALL.x1, HALL.height / 2, cz, -Math.PI / 2],
  ].map(([w, h, x, y, z, yaw]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat(w));
    m.position.set(x, y, z);
    m.rotation.y = yaw;
    return m;
  });
  // A shadow gap at the foot of the long walls.
  const dark = new THREE.MeshStandardMaterial({ color: 0x0b0a0a, roughness: 1 });
  for (const x of [HALL.x0 + 0.012, HALL.x1 - 0.012]) {
    const gap = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.09, D), dark);
    gap.position.set(x, 0.045, cz);
    room.add(gap);
  }
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: 0x0e0d0c, roughness: 1 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, HALL.height, cz);
  room.add(floor, ceiling, ...walls);

  // Recessed lamps down the middle: a low, warm wash. Each photograph has
  // its own picture light (main.js).
  const lamp = new THREE.MeshBasicMaterial({ color: 0xffe6c4 });
  for (const z of [-0.8, -4.0, -7.2, -10.2]) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.07, 24), lamp);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(0, HALL.height - 0.005, z);
    const light = new THREE.PointLight(0xffdcb0, 2.4, 9, 1.5);
    light.position.set(0, HALL.height - 0.5, z);
    room.add(disc, light);
  }
  return room;
}
