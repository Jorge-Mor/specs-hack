// The interaction, mirroring demo/web/js/main.js:
//   painting  → pinch the hem and pull; the brushstroke curls off the canvas
//   detaching → past PEEL distance it tears free, flies to the held anchor
//               and inflates into the garment
//   held      → grab and turn it (InteractableManipulation, rotate only);
//               the first time its back faces the wearer, the label wakes up
// A pinch released before the tear lets the paint settle back.
//
// Event names and interactor fields follow the Interaction Kit 4.x docs and
// the CLAD recipe PinchPullReleaseInteraction.ts (planecastPoint in the
// editor, startPoint on device). Not yet compiled in Lens Studio: check
// InteractorEvent.ts in the installed package if a field name fails.
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { InteractableManipulation } from "InteractionKit.lspkg/Components/Interaction/InteractableManipulation/InteractableManipulation";
import { InteractorEvent } from "InteractionKit.lspkg/Core/Interactor/InteractorEvent";
import { DressMesh } from "./DressMesh";
import { LabelCheckout } from "./LabelCheckout";
import { restPeel, smoothstep } from "./DressShape";

type Mode = "painting" | "peeling" | "detaching" | "held";

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

@component
export class DressController extends BaseScriptComponent {
  @input dress: DressMesh;
  @input
  @hint("Interactable + collider over the lower skirt while the dress is painted")
  hem: Interactable;
  @input
  @hint("On the dress object; rotation only, enabled once the dress is held")
  manipulation: InteractableManipulation;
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

  private mode: Mode = "painting";
  private grabStart: vec3 | null = null;
  private peelVel = 0;
  private detachT = 0;
  private detachFrom = restPeel();
  private discovered = false;

  onAwake() {
    this.createEvent("OnStartEvent").bind(() => {
      this.hem.onTriggerStart.add((e: InteractorEvent) => this.onHemStart(e));
      this.hem.onTriggerUpdate.add((e: InteractorEvent) => this.onHemUpdate(e));
      this.hem.onTriggerEnd.add(() => this.onHemRelease());
      this.hem.onTriggerCanceled.add(() => this.onHemRelease());
      this.tagInteractable.onTriggerEnd.add(() => {
        if (this.mode === "held" && this.discovered) this.label.open(this.dress.getSceneObject(), this.camera);
      });
      this.reset();
    });
    this.createEvent("UpdateEvent").bind(() => this.onUpdate(getDeltaTime()));
  }

  reset() {
    this.mode = "painting";
    this.discovered = false;
    this.peelVel = 0;
    this.grabStart = null;
    this.manipulation.enabled = false;
    this.manipulation.setCanTranslate(false);
    this.manipulation.setCanScale(false);
    this.hem.getSceneObject().enabled = true;
    this.tagInteractable.getSceneObject().enabled = false;
    this.copyPose(this.paintingAnchor, this.paintingAnchor, 0);
    this.dress.setShape(0, restPeel());
    this.label.reset();
  }

  private pinchPoint(e: InteractorEvent): vec3 {
    const i = e.interactor;
    return global.deviceInfoSystem.isEditor() ? i.planecastPoint : i.startPoint;
  }

  private onHemStart(e: InteractorEvent) {
    if (this.mode !== "painting") return;
    this.mode = "peeling";
    this.grabStart = this.pinchPoint(e);
  }

  private onHemUpdate(e: InteractorEvent) {
    if (this.mode !== "peeling" || !this.grabStart) return;
    const p = this.pinchPoint(e);
    if (!p) return;
    const drag = p.sub(this.grabStart);
    const scale = this.paintingAnchor.getTransform().getWorldScale().x;
    const amount = drag.length / this.peelDistance;
    const peel = this.dress.peel;
    peel.amount = Math.min(amount, 1);
    peel.pullX = (drag.x / scale) * 0.6;
    peel.pullY = (drag.y / scale) * 0.6;
    this.dress.setShape(0, peel);
    if (amount >= 1) this.detach();
  }

  private onHemRelease() {
    if (this.mode === "peeling") this.mode = "painting"; // springs back in onUpdate
  }

  private detach() {
    this.mode = "detaching";
    this.detachT = 0;
    const p = this.dress.peel;
    this.detachFrom = { amount: p.amount, attach: p.attach, pullX: p.pullX, pullY: p.pullY };
    this.hem.getSceneObject().enabled = false;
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
    if (this.mode === "painting" && peel.amount > 0) {
      this.peelVel += (-140 * peel.amount - 16 * this.peelVel) * dt;
      peel.amount = Math.max(0, peel.amount + this.peelVel * dt);
      if (peel.amount < 0.001) {
        this.peelVel = 0;
        this.dress.setShape(0, restPeel());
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
        this.manipulation.enabled = true;
      }
    }

    if (this.mode === "held" && !this.discovered && this.backFacing() > 0.55) {
      this.discovered = true;
      this.tagInteractable.getSceneObject().enabled = true;
      print("DressController: back discovered");
    }
  }
}
