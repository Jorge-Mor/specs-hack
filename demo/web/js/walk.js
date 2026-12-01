// Walking the gala on a desktop: W/S or ↑/↓ walk, A/D step sideways, ←/→
// or Q/E turn, and dragging empty space looks around. On SPECS the wearer
// just walks and turns their head.
import * as THREE from "three";

const SPEED = 1.6; // m/s
const TURN = 1.7; // rad/s
const LOOK = 0.0035; // rad per dragged pixel

const KEYS = {
  w: "forward", arrowup: "forward",
  s: "back", arrowdown: "back",
  a: "left", d: "right",
  arrowleft: "turnLeft", q: "turnLeft",
  arrowright: "turnRight", e: "turnRight",
};

export class Walker {
  constructor(camera, { start, bounds }) {
    this.camera = camera;
    this.bounds = bounds;
    this.held = new Set();
    this.moved = false; // the wearer has walked or looked at least once
    this.reset(start);
  }

  reset(start) {
    this.camera.position.copy(start.pos);
    this.yaw = start.yaw;
    this.pitch = -0.06;
    this.held.clear();
    this.apply();
  }

  // Returns true when the key is a walking key (and was used).
  key(e, down) {
    const action = KEYS[e.key.toLowerCase()];
    if (!action) return false;
    if (down) this.held.add(action);
    else this.held.delete(action);
    return true;
  }

  look(dxPixels, dyPixels) {
    this.yaw -= dxPixels * LOOK;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dyPixels * LOOK, -0.9, 0.7);
    this.moved = true;
    this.apply();
  }

  update(dt) {
    const h = this.held;
    if (!h.size) return;
    this.moved = true;
    this.yaw += ((h.has("turnLeft") ? 1 : 0) - (h.has("turnRight") ? 1 : 0)) * TURN * dt;
    const fwd = (h.has("forward") ? 1 : 0) - (h.has("back") ? 1 : 0);
    const side = (h.has("right") ? 1 : 0) - (h.has("left") ? 1 : 0);
    const p = this.camera.position;
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    // Facing yaw: forward is -z turned by yaw; right is +x turned by yaw.
    p.x += (-s * fwd + c * side) * SPEED * dt;
    p.z += (-c * fwd - s * side) * SPEED * dt;
    const b = this.bounds;
    p.x = THREE.MathUtils.clamp(p.x, b.x0, b.x1);
    p.z = THREE.MathUtils.clamp(p.z, b.z0, b.z1);
    this.apply();
  }

  apply() {
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
  }
}
