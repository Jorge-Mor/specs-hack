// The palm view: turn your left palm toward you and a small panel opens
// beside it, with two sides:
//   Bo     — what she has on: save it to the closet, or take it off
//   Closet — the outfits saved on her; pinch one and she puts it on
// It follows the palm while it faces you and closes when it turns away.
// The other hand presses its buttons. The panel sits clear of the palm's
// own fingers, and ignores pinches once the palm has turned away, so the
// hand holding it can't press it as it closes into a pinch.
//
// Built like the label (DressUI: a UI Kit Frame with flex content), but
// smaller: it is held at arm's length, not at the 110 cm focal plane. The
// palm comes from Interaction Kit's hand tracking (HandInputData), which
// the editor's preview drives with its palm gesture.
//
// Scene: this sits on an empty object that follows the palm, and builds
// the panel on a child of it. A closed Frame disables its own object, so
// the script that watches for the palm can't be on it.
// Runs in SPECS 27 Preview (Lens Studio 5.25.0, UI Kit 4.0.0).
import { HandInputData } from "InteractionKit.lspkg/Providers/HandInputData/HandInputData";
import TrackedHand from "InteractionKit.lspkg/Providers/HandInputData/TrackedHand";
import { Button } from "UIKit.lspkg/Scripts/Components/Button/Button";
import { ElementContent } from "UIKit.lspkg/Scripts/Components/Content/ElementContent";
import { Frame } from "UIKit.lspkg/Scripts/Components/Frame/Frame";
import { DressAudio } from "./DressAudio";
import {
  BODY,
  CAPTION,
  FlexAlign,
  FlexDirection,
  FlexJustify,
  GOLD,
  LIFT_CONTENT,
  SOFT,
  STRONG,
  button,
  flex,
  item,
  obj,
  panelFrame,
  txt,
} from "./DressUI";
import { Wardrobe } from "./Wardrobe";

type Side = "bo" | "closet";
type Slot = { button: Button; label: ElementContent; host: SceneObject };

const W = 24;
const PAD = 1;
const GAP = 0.8;
const TAB_H = 4.4;
const HEAD_H = 3;
const LINE_H = 3.4;
const SLOT_H = 4.4;
const SLOTS = 4;
const H = TAB_H + HEAD_H + LINE_H + SLOTS * SLOT_H + GAP * (SLOTS + 2);
// The panel's size against the label's, and where it floats: beside the
// palm toward the middle of the view, a little higher, nearer the eyes.
const SCALE = 0.42;
const BESIDE_PALM = 14;
const ABOVE_PALM = 5;
const TOWARD_EYES = 3;
// How long the palm must face you before the view opens, and be turned
// away before it closes: a hand passing by doesn't flash it.
const OPEN_AFTER = 0.2;
const CLOSE_AFTER = 0.45;

@component
export class PalmView extends BaseScriptComponent {
  @input wardrobe: Wardrobe;
  @input camera: SceneObject;

  private panel: SceneObject;
  private frame: Frame;
  private ready = false;
  private shown = false;
  private side: Side = "bo";
  private facing = 0; // seconds the palm has faced the eyes, or minus seconds it hasn't
  private tabs: { bo: Slot; closet: Slot };
  private heading: Text;
  private line: Text;
  private slots: Slot[] = [];
  private hand: TrackedHand;

  onAwake() {
    const root = (this.panel = obj(this.getSceneObject(), "PalmFrame"));
    this.frame = panelFrame(root);
    this.frame.allowTranslation = false; // it goes where the palm goes
    const col = flex(obj(root, "Content", new vec3(0, 0, LIFT_CONTENT)), FlexDirection.Column, W, H, GAP, FlexJustify.Start, FlexAlign.Center, "Column");
    item(col, W, TAB_H, (h) => {
      const row = flex(h, FlexDirection.Row, W, TAB_H, 1, FlexJustify.Center, FlexAlign.Center, "Tabs");
      const tab = (side: Side, caption: string): Slot => {
        let made: Slot;
        item(row, (W - 1) / 2, TAB_H, (c) => {
          // A press while the palm turns away is undone: render() resets the toggles.
          const b = button(c, (W - 1) / 2, TAB_H, caption, "Secondary", () => (this.facing > 0 ? this.show(side) : this.render()), { role: STRONG });
          b.button.setIsToggleable(true);
          made = { ...b, host: c };
        }, side === "bo" ? "TabBo" : "TabCloset");
        return made;
      };
      this.tabs = { bo: tab("bo", this.wardrobe.wearerName), closet: tab("closet", "Closet") };
    }, "TabsCell");
    item(col, W, HEAD_H, (t) => (this.heading = txt(t, "", CAPTION, W, HEAD_H, HorizontalAlignment.Left, GOLD)), "PalmHeading");
    item(col, W, LINE_H, (t) => (this.line = txt(t, "", BODY, W, LINE_H, HorizontalAlignment.Left, SOFT)), "PalmLine");
    for (let i = 0; i < SLOTS; i++) {
      item(col, W, SLOT_H, (c) => {
        this.slots.push({ ...button(c, W, SLOT_H, "", i === 0 ? "Primary" : "Secondary", () => this.tap(i)), host: c });
      }, `PalmSlot${i}`);
    }
    this.frame.onInitialized.add(() => {
      this.frame.innerSize = new vec2(W + PAD * 2, H + PAD * 2);
      this.frame.syncScaleBaseline();
      this.ready = true;
    });
    // Interaction Kit's hand tracking is set up by its own scripts' awake.
    this.createEvent("OnStartEvent").bind(() => {
      this.hand = HandInputData.getInstance().getHand("left");
      this.wardrobe.onChange.add(() => this.render());
      this.createEvent("UpdateEvent").bind(() => this.follow(getDeltaTime()));
    });
    // Closed until a palm turns up; see DressLabelUI for why it waits a frame.
    const hideOnce = this.createEvent("UpdateEvent");
    hideOnce.bind(() => {
      hideOnce.enabled = false;
      if (!this.shown) root.enabled = false;
      this.render();
    });
  }

  get isOpen(): boolean {
    return this.shown;
  }

  private follow(dt: number) {
    const palm = this.hand.isTracked() && this.hand.isFacingCamera() ? this.hand.getPalmCenter() : null;
    this.facing = palm ? Math.max(this.facing, 0) + dt : Math.min(this.facing, 0) - dt;
    if (!this.shown && this.facing >= OPEN_AFTER) this.open();
    if (this.shown && this.facing <= -CLOSE_AFTER) this.close();
    if (!palm || !this.shown) return;
    const cam = this.camera.getTransform();
    const eye = cam.getWorldPosition();
    const toEye = eye.sub(palm).normalize();
    const right = new vec3(cam.right.x, 0, cam.right.z).normalize();
    const anchor = this.getSceneObject().getTransform();
    anchor.setWorldPosition(palm.add(right.uniformScale(BESIDE_PALM)).add(new vec3(0, ABOVE_PALM, 0)).add(toEye.uniformScale(TOWARD_EYES)));
    anchor.setWorldRotation(quat.lookAt(new vec3(toEye.x, 0, toEye.z).normalize(), vec3.up()));
    anchor.setWorldScale(vec3.one().uniformScale(SCALE));
  }

  private open() {
    this.shown = true;
    this.render();
    DressAudio.play("PanelOpen");
    print("PalmView: open");
    if (this.ready) this.frame.spawn();
    else this.panel.enabled = true;
  }

  private close() {
    this.shown = false;
    print("PalmView: closed");
    if (this.ready) this.frame.despawn();
    else this.panel.enabled = false;
  }

  private show(side: Side) {
    this.side = side;
    this.render();
  }

  private tap(i: number) {
    if (this.facing <= 0) return; // the palm is turning away, perhaps into a pinch
    const w = this.wardrobe;
    if (this.side === "bo") {
      if (i === 0) {
        w.save();
        this.show("closet");
      } else if (i === 1) w.takeOff();
      return;
    }
    const outfit = w.saved[i];
    if (outfit) w.wear(outfit.id, outfit.name);
  }

  private render() {
    if (!this.heading) return;
    const w = this.wardrobe;
    const on = (tab: Slot, lit: boolean) => {
      if (tab.button.isOn !== lit) tab.button.toggle(lit);
    };
    on(this.tabs.bo, this.side === "bo");
    on(this.tabs.closet, this.side === "closet");
    const set = (i: number, caption: string) => {
      const s = this.slots[i];
      s.host.enabled = caption !== "";
      if (caption !== "") s.label.text = caption;
    };
    const worn = w.wearing;
    if (this.side === "bo") {
      this.heading.text = worn ? `${w.wearerName.toUpperCase()} IS WEARING` : w.wearerName.toUpperCase();
      this.line.text = worn ? worn.name : "Pull a dress off a painting.";
      set(0, worn ? (w.isSaved(worn.id) ? "" : "Save to closet") : "");
      set(1, worn ? "Take it off" : "");
      set(2, "");
      set(3, "");
      return;
    }
    const saved = w.saved;
    this.heading.text = `${w.wearerName.toUpperCase()}'S CLOSET`;
    this.line.text = saved.length ? "Pinch an outfit to put it on." : "Nothing saved yet.";
    for (let i = 0; i < SLOTS; i++) set(i, saved[i] ? (worn && worn.id === saved[i].id ? `${saved[i].name} · on` : saved[i].name) : "");
  }
}
