// The avatar's clothes: what she has on, and the closet of outfits saved
// on her.
//
// Trying on is an overlay. A dress pulled off a wall goes straight onto
// her as a second pair of the dress's own shells (DressShells) in their
// garment shape, parented to her body: it moves and turns with her, and
// goes flat with her when she goes back into her picture. It is sized from
// the dress's own proportions: its waist, the narrowest part of its upper
// half, goes on hers, its top no higher than over her shoulders and its
// hem off the floor. Nothing drapes; she stands still to be dressed
// (DancerController's avatar mode).
//
// The closet is a list of outfits (dress id and name) in persistent
// storage, so it is still there the next time the Lens starts.
// Runs in SPECS 27 Preview (Lens Studio 5.25.0).
import Event, { PublicApi } from "InteractionKit.lspkg/Utils/Event";
import { DancerController } from "./DancerController";
import { DressAudio } from "./DressAudio";
import { DressController } from "./DressController";
import { DressMesh, DressShells } from "./DressMesh";
import { restPeel } from "./DressShape";
import { LabelCheckout } from "./LabelCheckout";

export interface Outfit {
  id: string;
  name: string;
}

const STORE_KEY = "wardrobe.closet";
const CLOSET_SIZE = 4;
// Her measurements, in body units (hundredths of her height).
const WAIST_ACROSS = 23;
const DEPTH_AT_WAIST = 17;
const TOP_ABOVE_SHOULDERS = 4;
const HEM_OFF_FLOOR = 1.5;
const GROW_SECONDS = 0.35;
const easeOutBack = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

@component
export class Wardrobe extends BaseScriptComponent {
  @input dancer: DancerController;
  @input
  @hint("Offers \"Put it on …\" on dress labels")
  label: LabelCheckout;
  @input
  @hint("Her name, as the label and the palm view say it")
  wearerName: string = "Bo";

  private worn: Outfit | null = null;
  private outfit: SceneObject | null = null;
  private fitted = vec3.one();
  private grow = 1;
  private closet: Outfit[] = [];
  private store = global.persistentStorageSystem.store;
  private changed = new Event<void>();
  // What she has on, or the closet, changed.
  readonly onChange: PublicApi<void> = this.changed;

  onAwake() {
    this.closet = this.load();
    this.createEvent("OnStartEvent").bind(() => {
      this.label.offerWearing(this.wearerName, (id) => DressMesh.find(id) !== null);
      this.label.onWear.add((p) => this.wear(p.id, p.name));
    });
    this.createEvent("UpdateEvent").bind(() => this.growIn(getDeltaTime()));
  }

  get wearing(): Outfit | null {
    return this.worn;
  }
  get saved(): Outfit[] {
    return this.closet;
  }
  isSaved(id: string): boolean {
    return this.closet.some((o) => o.id === id);
  }

  // Puts dress `id` on her in place of what she had on, and sends the dress
  // itself back into its picture. If she is in hers, she comes out.
  wear(id: string, name: string) {
    const dress = DressMesh.find(id);
    if (!dress) return;
    this.removeOutfit();
    const holder = global.scene.createSceneObject("Outfit");
    holder.setParent(this.dancer.body);
    new DressShells(holder, dress.shape, dress.frontMaterial, dress.backMaterial).build(1, restPeel());
    this.fit(holder, dress);
    this.outfit = holder;
    this.worn = { id, name };
    this.grow = 0;
    DressController.putAway(id);
    this.dancer.comeOut();
    DressAudio.play("GarmentSettle");
    print(`Wardrobe: ${this.wearerName} is wearing ${name}`);
    this.changed.invoke();
  }

  takeOff() {
    if (!this.worn) return;
    this.removeOutfit();
    this.worn = null;
    DressAudio.play("DressReturn");
    this.changed.invoke();
  }

  // Saves what she has on, newest first.
  save() {
    if (!this.worn || this.isSaved(this.worn.id)) return;
    this.closet.unshift({ id: this.worn.id, name: this.worn.name });
    if (this.closet.length > CLOSET_SIZE) this.closet.length = CLOSET_SIZE;
    this.persist();
    DressAudio.play("LabelFound");
    print(`Wardrobe: saved ${this.worn.name} to the closet (${this.closet.length})`);
    this.changed.invoke();
  }

  forget(id: string) {
    this.closet = this.closet.filter((o) => o.id !== id);
    this.persist();
    this.changed.invoke();
  }

  private persist() {
    this.store.putString(STORE_KEY, JSON.stringify(this.closet));
  }

  private load(): Outfit[] {
    if (!this.store.has(STORE_KEY)) return [];
    try {
      return JSON.parse(this.store.getString(STORE_KEY)) as Outfit[];
    } catch (e) {
      print(`Wardrobe: the saved closet is unreadable (${e}); starting empty`);
      return [];
    }
  }

  private removeOutfit() {
    if (!this.outfit) return;
    this.outfit.destroy();
    this.outfit = null;
  }

  // Places and sizes the outfit in her body's space (her feet the origin,
  // she 100 tall and facing +z, like the dress's own +z).
  private fit(holder: SceneObject, dress: DressMesh) {
    const d = this.dancer;
    const spine = d.bodyPoint("Spine");
    const left = d.bodyPoint("LeftArm");
    const right = d.bodyPoint("RightArm");
    if (!spine || !left || !right) return;
    const shape = dress.shape;
    let waist = 0.12;
    for (let v = 0.13; v <= 0.55; v += 0.01) if (shape.halfWidth(v) < shape.halfWidth(waist)) waist = v;
    const shoulders = (left.y + right.y) / 2;
    let s = WAIST_ACROSS / (2 * shape.halfWidth(waist));
    s = Math.min(s, (shoulders + TOP_ABOVE_SHOULDERS - spine.y) / waist);
    s = Math.min(s, (spine.y - HEM_OFF_FLOOR) / (1 - waist));
    const deeper = Math.max(1, DEPTH_AT_WAIST / (2 * shape.halfDepth(waist) * s));
    const t = holder.getTransform();
    t.setLocalPosition(new vec3((left.x + right.x) / 2, spine.y + waist * s, spine.z));
    t.setLocalRotation(quat.quatIdentity());
    this.fitted = new vec3(s, s, s * deeper);
    t.setLocalScale(this.fitted.uniformScale(0.85));
  }

  private growIn(dt: number) {
    if (!this.outfit || this.grow >= 1) return;
    this.grow = Math.min(1, this.grow + dt / GROW_SECONDS);
    this.outfit.getTransform().setLocalScale(this.fitted.uniformScale(0.85 + 0.15 * easeOutBack(this.grow)));
  }
}
