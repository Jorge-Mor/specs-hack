// The interaction, mirroring demo/web/js/main.js:
//   painting  → pinch the hem and pull; the brushstroke curls off the canvas
//   detaching → past PEEL distance it tears free, flies to the held anchor
//               and inflates into the garment
//   held      → pinch the skirt and sweep sideways to turn it like a dress on
//               a rail; the first time its back faces the wearer, the label
//               wakes up; pinch its hanger to hang it back in its picture
// A pinch released before the tear lets the paint settle back.
//
// Turning is done here rather than with InteractableManipulation: its
// one-hand rotation only works in Direct (touch) targeting, and the garment
// hangs out of reach at ~1.6 m, so a far pinch would never turn it.
//
// Event names and interactor fields follow the Interaction Kit 4.x docs and
// the CLAD recipe PinchPullReleaseInteraction.ts (planecastPoint in the
// editor, startPoint on device). Runs in SPECS 27 Preview (Lens Studio 5.25.0).
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { InteractorEvent } from "InteractionKit.lspkg/Core/Interactor/InteractorEvent";
import { DressAudio } from "./DressAudio";
import { DressMesh } from "./DressMesh";
import { LabelCheckout } from "./LabelCheckout";
import { restPeel, smoothstep } from "./DressShape";

type Mode = "painting" | "peeling" | "detaching" | "held";

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
// How far the hem lifts off the picture while the pointer is on it: enough
// to see that it is loose, and that it is the thing to pinch.
const HOVER_LIFT = 0.1;

@component
export class DressController extends BaseScriptComponent {
  @input dress: DressMesh;
  @input
  @hint("Interactable + collider over the lower skirt while the dress is painted")
  hem: Interactable;
  @input
  @hint("Interactable + collider on the skirt; enabled once the dress is held")
  grab: Interactable;
  @input
  @hint("Interactable on the sewn-in label")
  tagInteractable: Interactable;
  @input label: LabelCheckout;
  @input camera: SceneObject;
  @input
  @hint("Where the dress sits in the painting (position, rotation, scale in cm)")
  paintingAnchor: SceneObject;
  @input
  @hint("Where the garment hangs once pulled out; keep it ~1.5 m away so it fits the FOV")
  heldAnchor: SceneObject;
  @input
  @hint("Pull distance in cm before the brushstroke tears free")
  peelDistance: number = 20;
  @input
  @hint("Radians of turn per radian of hand sweep seen from the camera")
  turnGain: number = 3.5;
  @input
  @hint("Interactable on the nameplate: a pinch puts the dress back in its picture (reset between judges)")
  resetButton: Interactable;
  @input
  @hint("Interactable round the hanger, on while the dress is held: a pinch hangs the dress back in its picture")
  hangerHit: Interactable;

  private mode: Mode = "painting";
  private grabStart: vec3 | null = null;
  private peelVel = 0;
  private detachT = 0;
  private detachFrom = restPeel();
  private discovered = false;
  private yaw = 0;
  private turnStart: vec3 | null = null;
  private turnStartYaw = 0;
  private hemHovered = false;

  onAwake() {
    this.createEvent("OnStartEvent").bind(() => {
      // The hem lifts and a quiet cue plays when the pointer finds it: on
      // the glasses there is no cursor change to say it can be pinched.
      this.hem.onHoverEnter.add(() => {
        this.hemHovered = true;
        DressAudio.play("HemHover", 0.7);
      });
      this.hem.onHoverExit.add(() => (this.hemHovered = false));
      this.tagInteractable.onHoverEnter.add(() => DressAudio.play("HemHover", 0.7));
      this.hem.onTriggerStart.add((e: InteractorEvent) => this.onHemStart(e));
      this.hem.onTriggerUpdate.add((e: InteractorEvent) => this.onHemUpdate(e));
      this.hem.onTriggerEnd.add(() => this.onHemRelease());
      this.hem.onTriggerCanceled.add(() => this.onHemRelease());
      // A pull ends away from the hem, so the release usually arrives as
      // "outside": without this a dress let go early stayed curled.
      this.hem.onTriggerEndOutside.add(() => this.onHemRelease());
      this.grab.onTriggerStart.add((e: InteractorEvent) => this.onTurnStart(e));
      this.grab.onTriggerUpdate.add((e: InteractorEvent) => this.onTurnUpdate(e));
      this.grab.onTriggerEnd.add(() => (this.turnStart = null));
      this.grab.onTriggerCanceled.add(() => (this.turnStart = null));
      this.grab.onTriggerEndOutside.add(() => (this.turnStart = null));
      this.tagInteractable.onTriggerEnd.add(() => {
        if (this.mode !== "held" || !this.discovered) return;
        this.label.open(this.dress.dressId, this.dress.getSceneObject(), this.camera, this.dress.frontMaterial.mainPass.baseTex);
      });
      // Two ways back into the picture. The nameplate is on the frame, and
      // from straight ahead the hanging dress hides it; the hanger is always
      // in reach.
      this.resetButton.onTriggerEnd.add(() => this.reset(true));
      this.hangerHit.onHoverEnter.add(() => DressAudio.play("HemHover", 0.7));
      this.hangerHit.onTriggerEnd.add(() => this.reset(true));
      this.reset(false);
    });
    this.createEvent("UpdateEvent").bind(() => this.onUpdate(getDeltaTime()));
  }

  // The one dress off its canvas; pulling another sends it back.
  private static current: DressController | null = null;

  // Sends dress `dressId` back into its picture if it is the one off its
  // canvas: the avatar has just put it on.
  static putAway(dressId: string) {
    const c = DressController.current;
    if (c && c.dress.dressId === dressId) c.reset(false);
  }

  // The nameplate and the hanger reset for the next judge (label and all);
  // pulling another dress only sends this one home and closes its label.
  reset(forNextWearer: boolean) {
    if (DressController.current === this) DressController.current = null;
    if (this.mode !== "painting") DressAudio.play("DressReturn");
    this.mode = "painting";
    this.discovered = false;
    this.peelVel = 0;
    this.grabStart = null;
    this.yaw = 0;
    this.turnStart = null;
    // The grab collider would sit in front of the painted hem, so it stays
    // off until the dress is held.
    this.grab.getSceneObject().enabled = false;
    this.hangerHit.getSceneObject().enabled = false;
    this.hem.getSceneObject().enabled = true;
    this.tagInteractable.getSceneObject().enabled = false;
    this.copyPose(this.paintingAnchor, this.paintingAnchor, 0);
    this.dress.setShape(0, restPeel());
    if (forNextWearer) this.label.reset();
    else this.label.closeFor(this.dress.dressId);
  }

  private pinchPoint(e: InteractorEvent): vec3 {
    const i = e.interactor;
    return global.deviceInfoSystem.isEditor() ? i.planecastPoint : i.startPoint;
  }

  private onHemStart(e: InteractorEvent) {
    if (this.mode !== "painting") return;
    const other = DressController.current;
    if (other && other !== this) other.reset(false);
    DressController.current = this;
    this.mode = "peeling";
    this.grabStart = this.pinchPoint(e);
    DressAudio.play("FabricPull");
  }

  private onHemUpdate(e: InteractorEvent) {
    if (this.mode !== "peeling" || !this.grabStart) return;
    const p = this.pinchPoint(e);
    if (!p) return;
    const drag = p.sub(this.grabStart);
    const anchor = this.paintingAnchor.getTransform();
    const scale = anchor.getWorldScale().x;
    const amount = drag.length / this.peelDistance;
    const peel = this.dress.peel;
    peel.amount = Math.min(amount, 1);
    // The pull in the painting's own frame: its walls face different ways.
    peel.pullX = (drag.dot(anchor.right) / scale) * 0.6;
    peel.pullY = (drag.y / scale) * 0.6;
    this.dress.setShape(0, peel);
    if (amount >= 1) this.detach();
  }

  private onHemRelease() {
    if (this.mode === "peeling") this.mode = "painting"; // springs back in onUpdate
  }

  private onTurnStart(e: InteractorEvent) {
    const p = e.interactor.startPoint;
    if (this.mode !== "held" || !p) return;
    this.turnStart = new vec3(p.x, p.y, p.z);
    this.turnStartYaw = this.yaw;
    DressAudio.play("TurnSwish");
  }

  // Sideways sweep of the pinching hand, as the angle it subtends at the
  // camera, so the gain doesn't depend on how far the hand is held out.
  private onTurnUpdate(e: InteractorEvent) {
    const p = e.interactor.startPoint;
    if (this.mode !== "held" || !this.turnStart || !p) return;
    const cam = this.camera.getTransform();
    const dist = Math.max(p.sub(cam.getWorldPosition()).length, 10);
    const sweep = p.sub(this.turnStart).dot(cam.right) / dist;
    this.yaw = this.turnStartYaw + sweep * this.turnGain;
    const d = this.dress.getSceneObject().getTransform();
    d.setWorldRotation(this.heldAnchor.getTransform().getWorldRotation().multiply(quat.angleAxis(this.yaw, vec3.up())));
  }

  private detach() {
    this.mode = "detaching";
    this.detachT = 0;
    const p = this.dress.peel;
    this.detachFrom = { amount: p.amount, attach: p.attach, pullX: p.pullX, pullY: p.pullY };
    this.hem.getSceneObject().enabled = false;
    DressAudio.play("TearFree");
  }

  private copyPose(from: SceneObject, to: SceneObject, t: number) {
    const a = from.getTransform();
    const b = to.getTransform();
    const d = this.dress.getSceneObject().getTransform();
    d.setWorldPosition(vec3.lerp(a.getWorldPosition(), b.getWorldPosition(), t));
    d.setWorldRotation(quat.slerp(a.getWorldRotation(), b.getWorldRotation(), t));
    d.setWorldScale(vec3.lerp(a.getWorldScale(), b.getWorldScale(), t));
  }

  // 1 = the back faces the wearer, -1 = the front.
  private backFacing(): number {
    const d = this.dress.getSceneObject().getTransform();
    const fwd = d.getWorldRotation().multiplyVec3(vec3.forward());
    const toCam = this.camera.getTransform().getWorldPosition().sub(d.getWorldPosition());
    const f = new vec3(fwd.x, 0, fwd.z).normalize();
    const c = new vec3(toCam.x, 0, toCam.z).normalize();
    return -f.dot(c);
  }

  private onUpdate(dt: number) {
    const peel = this.dress.peel;
    // In the picture the hem rests flat, or lifted a little under the
    // pointer, and springs to whichever it is: back from a pull let go too
    // early, up when the pointer arrives.
    const rest = this.hemHovered ? HOVER_LIFT : 0;
    if (this.mode === "painting" && (peel.amount !== rest || this.peelVel !== 0)) {
      this.peelVel += (-140 * (peel.amount - rest) - 16 * this.peelVel) * dt;
      peel.amount = Math.max(0, peel.amount + this.peelVel * dt);
      if (Math.abs(peel.amount - rest) < 0.001 && Math.abs(this.peelVel) < 0.02) {
        this.peelVel = 0;
        peel.amount = rest;
        this.dress.setShape(0, rest === 0 ? restPeel() : peel);
      } else {
        this.dress.setShape(0, peel);
      }
    }

    if (this.mode === "detaching") {
      this.detachT = Math.min(1, this.detachT + dt / 1.5);
      const t = this.detachT;
      const unroll = 1 - smoothstep(0, 0.55, t);
      this.copyPose(this.paintingAnchor, this.heldAnchor, easeInOut(t));
      this.dress.setShape(easeOutBack(smoothstep(0.2, 0.92, t)), {
        amount: this.detachFrom.amount * unroll,
        attach: 0.3 * unroll,
        pullX: this.detachFrom.pullX * unroll,
        pullY: this.detachFrom.pullY * unroll,
      });
      if (t >= 1) {
        this.dress.setShape(1, restPeel());
        this.mode = "held";
        this.grab.getSceneObject().enabled = true;
        this.hangerHit.getSceneObject().enabled = true;
        DressAudio.play("GarmentSettle");
      }
    }

    if (this.mode === "held" && !this.discovered && this.backFacing() > 0.55) {
      this.discovered = true;
      this.tagInteractable.getSceneObject().enabled = true;
      DressAudio.play("LabelFound");
      print("DressController: back discovered");
    }
  }
}
