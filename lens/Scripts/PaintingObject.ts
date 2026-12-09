// A thing in a painting that can be taken out of it and bought: the house
// on the square. It is a real 3D model standing in its picture, pressed
// flat, so it is the painted thing itself and not a picture of it.
//   painted  → flat in its picture; it lifts a little under the pointer.
//              Pinch it and pull.
//   leaning  → it swells out of the canvas as far as you have pulled; let
//              go early and it sinks back
//   coming   → past pullDistance it flies out to stand in front of you,
//              in the middle of the view, growing to its real size on a
//              stand
//   out      → a moment later its label opens, and it steps down to the
//              left, clear of the label, until the label closes. Sweep it
//              sideways to turn it; pinch it without sweeping to open its
//              label again
//   returning→ pinch the nameplate and it goes back into the picture
// The label is the dresses' label (LabelCheckout), on the catalog's thing
// with productId. Runs in SPECS 27 Preview (Lens Studio 5.25.0).
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { InteractorEvent } from "InteractionKit.lspkg/Core/Interactor/InteractorEvent";
import { DressAudio } from "./DressAudio";
import { poseAhead } from "./DressUI";
import { LabelCheckout } from "./LabelCheckout";

export type PaintingObjectState = "painted" | "leaning" | "coming" | "out" | "returning";

const FLAT = 0.03;
const COME_SECONDS = 1.6;
const RETURN_SECONDS = 1.3;
const HOVER_LIFT = 0.12;
// Seconds it stands in front of you, out, before its label opens.
const LABEL_AFTER = 1.2;
// A pinch that moves less than this, in cm at the eye's 45 cm, is a tap.
const TAP_CM = 1.5;
const Y = new vec3(0, 1, 0);
const Z = new vec3(0, 0, 1);
const smooth = (t: number) => {
  const c = Math.min(Math.max(t, 0), 1);
  return c * c * (3 - 2 * c);
};

@component
export class PaintingObject extends BaseScriptComponent {
  @input
  @hint("Moved by this script: the model's base is its origin, and scale 1 is 1 cm")
  item: SceneObject;
  @input
  @hint("Inside item, holding the model (1 unit tall): squashed flat while it is a picture")
  body: SceneObject;
  @input
  @hint("Interactable + collider round the model, inside item")
  hit: Interactable;
  @input
  @hint("Interactable on the nameplate: a pinch sends it back into the picture")
  resetButton: Interactable;
  @input camera: SceneObject;
  @input
  @hint("Where its base is in the picture, facing out of it; its scale is the painted height in cm")
  paintedAnchor: SceneObject;
  @input
  @allowUndefined
  @hint("A stand under it, inside item; shown once it is out")
  stand: SceneObject;
  @input label: LabelCheckout;
  @input
  @hint("The thing's id in the catalog's things")
  productId: string = "bel05";
  @input
  @allowUndefined
  @hint("Its photo, shown on the label")
  photo: Texture;
  @input
  @hint("Its real height in cm, as it comes out")
  heightCm: number = 17;
  @input
  @hint("Where it comes to stand: how far in front of the wearer, in cm")
  distance: number = 55;
  @input
  @hint("…and how far below their eyes its base is")
  drop: number = 12;
  @input
  @hint("While its label is open it steps this far to the left, in cm, clear of the label…")
  aside: number = 15;
  @input
  @hint("…and this much further down")
  asideDrop: number = 10;
  @input
  @hint("Pull distance in cm before it comes out")
  pullDistance: number = 20;
  @input
  @hint("Radians of turn per radian of hand sweep seen from the camera")
  turnGain: number = 3.5;

  private state: PaintingObjectState = "painted";
  private stateT = 0;
  private lean = 0;
  private leanVel = 0;
  private hovered = false;
  private grabStart: vec3 | null = null;
  private yaw = 0;
  private turnYaw = 0;
  private swept = 0;
  private from = { pos: vec3.zero(), rot: quat.quatIdentity(), scale: 1 };
  // Where it stands out of the picture, where it steps to while its label
  // is open, and where it is now, on its way between the two.
  private spot = { pos: vec3.zero(), rot: quat.quatIdentity() };
  private beside = vec3.zero();
  private at = vec3.zero();

  onAwake() {
    this.createEvent("OnStartEvent").bind(() => {
      this.hit.onHoverEnter.add(() => {
        this.hovered = true;
        DressAudio.play("HemHover", 0.7);
      });
      this.hit.onHoverExit.add(() => (this.hovered = false));
      this.hit.onTriggerStart.add((e: InteractorEvent) => this.onPinch(e));
      this.hit.onTriggerUpdate.add((e: InteractorEvent) => this.onPull(e));
      this.hit.onTriggerEnd.add(() => this.onRelease());
      this.hit.onTriggerCanceled.add(() => this.onRelease());
      this.hit.onTriggerEndOutside.add(() => this.onRelease());
      this.resetButton.onTriggerEnd.add(() => this.sendBack());
      this.toPicture();
    });
    this.createEvent("UpdateEvent").bind(() => this.onUpdate(getDeltaTime()));
  }

  get currentState(): PaintingObjectState {
    return this.state;
  }

  private pinchPoint(e: InteractorEvent): vec3 {
    const i = e.interactor;
    return global.deviceInfoSystem.isEditor() ? i.planecastPoint : i.startPoint;
  }

  private place(pos: vec3, rot: quat, scale: number, flat: number) {
    const t = this.item.getTransform();
    t.setWorldPosition(pos);
    t.setWorldRotation(rot);
    t.setWorldScale(new vec3(scale, scale, scale));
    this.body.getTransform().setLocalScale(new vec3(1, 1, flat));
  }

  private toPicture() {
    this.state = "painted";
    this.stateT = 0;
    this.lean = 0;
    this.leanVel = 0;
    this.grabStart = null;
    if (this.stand) this.stand.enabled = false;
    const a = this.paintedAnchor.getTransform();
    this.place(a.getWorldPosition(), a.getWorldRotation(), a.getWorldScale().y, FLAT);
  }

  private onPinch(e: InteractorEvent) {
    const p = this.pinchPoint(e);
    if (this.state === "out") {
      this.grabStart = p;
      this.turnYaw = this.yaw;
      this.swept = 0;
      return;
    }
    if (this.state !== "painted") return;
    this.state = "leaning";
    this.grabStart = p;
    DressAudio.play("FabricPull");
  }

  private onPull(e: InteractorEvent) {
    if (!this.grabStart) return;
    const p = this.pinchPoint(e);
    if (!p) return;
    if (this.state === "leaning") {
      this.lean = Math.min(1, p.sub(this.grabStart).length / this.pullDistance);
      if (this.lean >= 1) this.comeOut();
    } else if (this.state === "out") {
      // The sideways sweep as the angle it subtends at the eye, as the
      // dresses turn.
      const cam = this.camera.getTransform();
      const sweep = p.sub(this.grabStart).dot(cam.right) / Math.max(p.sub(cam.getWorldPosition()).length, 10);
      this.swept = Math.max(this.swept, Math.abs(sweep));
      this.yaw = this.turnYaw + sweep * this.turnGain;
    }
  }

  private onRelease() {
    if (this.state === "leaning") this.state = "painted"; // sinks back in onUpdate
    else if (this.state === "out" && this.grabStart && this.swept * 45 < TAP_CM) this.openLabel();
    this.grabStart = null;
  }

  private comeOut() {
    const t = this.item.getTransform();
    this.from = { pos: t.getWorldPosition(), rot: t.getWorldRotation(), scale: t.getWorldScale().y };
    // Its spots are fixed as it leaves: ahead of the wearer and facing
    // them, and down to the left of where its label opens.
    const ahead = poseAhead(this.camera, this.distance, this.drop);
    const left = ahead.rotation.multiplyVec3(new vec3(-1, 0, 0));
    this.spot = { pos: ahead.position, rot: ahead.rotation };
    this.beside = ahead.position.add(left.uniformScale(this.aside)).add(new vec3(0, -this.asideDrop, 0));
    this.yaw = 0;
    this.grabStart = null;
    this.state = "coming";
    this.stateT = 0;
    DressAudio.play("TearFree");
    print("PaintingObject: it is coming out of the picture");
  }

  private sendBack() {
    if (this.state === "painted" || this.state === "returning") return;
    const t = this.item.getTransform();
    this.from = { pos: t.getWorldPosition(), rot: t.getWorldRotation(), scale: t.getWorldScale().y };
    this.state = "returning";
    this.stateT = 0;
    this.grabStart = null;
    if (this.stand) this.stand.enabled = false;
    this.label.closeFor(this.productId);
    DressAudio.play("DressReturn");
  }

  private openLabel() {
    this.label.open(this.productId, this.item, this.camera, this.photo || null);
  }

  private onUpdate(dt: number) {
    this.stateT += dt;
    const a = this.paintedAnchor.getTransform();
    if (this.state === "painted" || this.state === "leaning") {
      // Let go early and it sinks back into the canvas on a spring; under
      // the pointer it stands a little proud of it.
      const rest = this.state === "painted" && this.hovered ? HOVER_LIFT : 0;
      if (this.state === "painted") {
        this.leanVel += (-120 * (this.lean - rest) - 16 * this.leanVel) * dt;
        this.lean = Math.max(0, this.lean + this.leanVel * dt);
      }
      const out = a.getWorldRotation().multiplyVec3(Z);
      const s = a.getWorldScale().y;
      this.place(a.getWorldPosition().add(out.uniformScale(18 * this.lean)), a.getWorldRotation(), s * (1 + 0.1 * this.lean), FLAT + 0.4 * this.lean);
    } else if (this.state === "coming") {
      const t = Math.min(1, this.stateT / COME_SECONDS);
      const e = smooth(t);
      const pos = vec3.lerp(this.from.pos, this.spot.pos, e);
      pos.y += 15 * Math.sin(Math.PI * e);
      const flat = FLAT + 0.4 + (1 - FLAT - 0.4) * smooth(t / 0.4);
      this.place(pos, quat.slerp(this.from.rot, this.spot.rot, e), this.from.scale + (this.heightCm - this.from.scale) * e, Math.min(1, flat));
      if (t >= 1) {
        this.state = "out";
        this.stateT = 0;
        this.at = this.spot.pos;
        if (this.stand) this.stand.enabled = true;
        DressAudio.play("GarmentSettle");
        print("PaintingObject: it is out, in front of you");
      }
    } else if (this.state === "out") {
      // It is turned by the wearer, and breathes a little so it reads as
      // there. While its label is open it stands aside, so the label's
      // buttons aren't behind it.
      if (this.stateT >= LABEL_AFTER && this.stateT - dt < LABEL_AFTER) this.openLabel();
      const target = this.label.isOpenFor(this.productId) ? this.beside : this.spot.pos;
      this.at = vec3.lerp(this.at, target, 1 - Math.exp(-5 * dt));
      const bob = 0.4 * Math.sin(this.stateT * 1.6);
      this.place(this.at.add(new vec3(0, bob, 0)), this.spot.rot.multiply(quat.angleAxis(this.yaw, Y)), this.heightCm, 1);
    } else {
      const t = Math.min(1, this.stateT / RETURN_SECONDS);
      const e = smooth(t);
      const pos = vec3.lerp(this.from.pos, a.getWorldPosition(), e);
      pos.y += 10 * Math.sin(Math.PI * e);
      const flat = 1 - (1 - FLAT) * smooth((t - 0.5) / 0.5);
      this.place(pos, quat.slerp(this.from.rot, a.getWorldRotation(), e), this.from.scale + (a.getWorldScale().y - this.from.scale) * e, flat);
      if (t >= 1) this.toPicture();
    }
  }
}
