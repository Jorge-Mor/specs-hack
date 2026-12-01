// The gala: a hall with portraits down both walls and one at the far end.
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

function plank(ctx, w, h) {
  // Dark herringbone-ish parquet, drawn once into a repeating texture.
  ctx.fillStyle = "#2a1f18";
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 32) {
    for (let x = (y / 32) % 2 ? -64 : 0; x < w; x += 128) {
      const l = 18 + Math.random() * 8;
      ctx.fillStyle = `hsl(24 30% ${l}%)`;
      ctx.fillRect(x + 1, y + 1, 126, 30);
    }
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

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({ map: canvasTexture(512, 512, plank, [W / 2, D / 2]), roughness: 0.6, metalness: 0.05 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, cz);

  // A red carpet down the middle, to the far portrait.
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(1.8, D - 1.2), new THREE.MeshStandardMaterial({ color: 0x7a1016, roughness: 0.95 }));
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(0, 0.004, cz - 0.6);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x2c5246, roughness: 0.92 });
  const walls = [
    [W, HALL.height, 0, HALL.height / 2, HALL.z0, 0],
    [W, HALL.height, 0, HALL.height / 2, HALL.z1, Math.PI],
    [D, HALL.height, HALL.x0, HALL.height / 2, cz, Math.PI / 2],
    [D, HALL.height, HALL.x1, HALL.height / 2, cz, -Math.PI / 2],
  ].map(([w, h, x, y, z, yaw]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
    m.position.set(x, y, z);
    m.rotation.y = yaw;
    return m;
  });
  // Gilded dado rail and skirting along the long walls.
  const gilt = new THREE.MeshStandardMaterial({ color: 0x9c7a3c, metalness: 0.7, roughness: 0.35 });
  for (const x of [HALL.x0 + 0.02, HALL.x1 - 0.02]) {
    for (const [y, h] of [[0.9, 0.04], [0.06, 0.12]]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.03, h, D), gilt);
      rail.position.set(x, y, cz);
      room.add(rail);
    }
  }
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: 0x14110f, roughness: 1 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, HALL.height, cz);
  room.add(floor, carpet, ceiling, ...walls);

  // Chandeliers: a warm glow overhead.
  const glow = new THREE.MeshBasicMaterial({ color: 0xffe3b0 });
  for (const z of [-0.8, -4.0, -7.2, -10.2]) {
    const c = new THREE.Group();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), glow);
      bulb.position.set(Math.cos(a) * 0.38, Math.sin(i * 1.7) * 0.05, Math.sin(a) * 0.38);
      c.add(bulb);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.012, 6, 40), gilt);
    ring.rotation.x = Math.PI / 2;
    c.add(ring);
    c.position.set(0, HALL.height - 0.7, z);
    const light = new THREE.PointLight(0xffd8a0, 4, 10, 1.4);
    light.position.copy(c.position);
    room.add(c, light);
  }
  return room;
}
