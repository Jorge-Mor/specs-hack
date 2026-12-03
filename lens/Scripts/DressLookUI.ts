// Look's panel: a small UI Kit card below the line of sight with one
// button, "Find it", and beside it a second for stepping through what
// Gemini saw. A passive view: LookMode pushes a LookView into render() and
// listens for the buttons.
//
// It is a Frame, so the wearer can pinch its edge to move it, and its follow
// button makes it come along when they walk. It sits low because the
// display is tilted down, a low target is less work for the arm, and the
// middle of the view belongs to the thing being looked at.
// Runs in SPECS 27 Preview (Lens Studio 5.25.0, UI Kit 4.0.0).
import Event, { PublicApi } from "InteractionKit.lspkg/Utils/Event";
import { Button } from "UIKit.lspkg/Scripts/Components/Button/Button";
import { ElementContent } from "UIKit.lspkg/Scripts/Components/Content/ElementContent";
import { Frame } from "UIKit.lspkg/Scripts/Components/Frame/Frame";
import { Spinner } from "UIKit.lspkg/Scripts/Components/Loaders/Spinner/Spinner";
import { BODY, FlexAlign, FlexDirection, FlexJustify, LIFT_CONTENT, SOFT, STRONG, WHITE, button, flex, item, obj, panelFrame, txt } from "./DressUI";

export interface LookView {
  heading: string;
  body: string;
  // The main button's caption; "" hides it.
  action: string;
  // The caption of the button beside it; "" hides it.
  other: string;
  // A spinner in the buttons' place while Look is working.
  busy: boolean;
}

const W = 26;
const PAD = 1;
const GAP = 0.8;
const HEADING_H = 3;
const BODY_H = 4.6;
const ACTION_H = 4.8;
const FIND_W = 18;
const OTHER_W = 8;
const ACTION_GAP = 1;
const PICK_W = W - OTHER_W - ACTION_GAP;
const H = HEADING_H + BODY_H + ACTION_H + GAP * 2;

@component
export class DressLookUI extends BaseScriptComponent {
  @input
  @allowUndefined
  @hint("Icon on the Find button")
  findIcon: Texture;

  private findEvent = new Event<void>();
  private otherEvent = new Event<void>();
  readonly onFind: PublicApi<void> = this.findEvent;
  // The wearer pinched the button beside the main one.
  readonly onOther: PublicApi<void> = this.otherEvent;

  private frame: Frame;
  private ready = false;
  private shown = true;
  private headingText: Text;
  private bodyText: Text;
  // The main button alone, or a pair: the other button and the main one.
  private single: SceneObject;
  private pair: SceneObject;
  private find: { button: Button; label: ElementContent };
  private pick: { button: Button; label: ElementContent };
  private other: { button: Button; label: ElementContent };
  private spinnerHost: SceneObject;
  private pending: LookView | null = null;

  onAwake() {
    const root = this.getSceneObject();
    this.frame = panelFrame(root);
    const col = flex(obj(root, "Content", new vec3(0, 0, LIFT_CONTENT)), FlexDirection.Column, W, H, GAP, FlexJustify.Start, FlexAlign.Center, "Column");
    item(col, W, HEADING_H, (t) => (this.headingText = txt(t, "", STRONG, W, HEADING_H, HorizontalAlignment.Center, WHITE)), "LookHeading");
    item(col, W, BODY_H, (t) => (this.bodyText = txt(t, "", BODY, W, BODY_H, HorizontalAlignment.Center, SOFT, { wrap: true })), "LookBody");
    item(col, W, ACTION_H, (h) => {
      // The single button, the pair and the spinner share this band; one
      // shows at a time. A whole row is switched, never a button in it: a
      // flex row takes the children it finds enabled when it starts, once.
      this.single = flex(h, FlexDirection.Row, W, ACTION_H, 0, FlexJustify.Center, FlexAlign.Center, "One");
      item(this.single, FIND_W, ACTION_H, (c) => (this.find = button(c, FIND_W, ACTION_H, "", "Primary", () => this.findEvent.invoke(), { icon: this.findIcon })), "LookFind");
      this.pair = flex(h, FlexDirection.Row, W, ACTION_H, ACTION_GAP, FlexJustify.Center, FlexAlign.Center, "Two");
      item(this.pair, OTHER_W, ACTION_H, (c) => (this.other = button(c, OTHER_W, ACTION_H, "", "Ghost", () => this.otherEvent.invoke())), "LookOther");
      item(this.pair, PICK_W, ACTION_H, (c) => (this.pick = button(c, PICK_W, ACTION_H, "", "Primary", () => this.findEvent.invoke(), { icon: this.findIcon })), "LookPick");
      this.spinnerHost = obj(h, "Busy", new vec3(0, 0, 0.3));
      const spinner = this.spinnerHost.createComponent(Spinner.getTypeName()) as Spinner;
      spinner.size = new vec3(3.6, 3.6, 1);
    }, "Action");

    this.frame.onInitialized.add(() => {
      this.frame.innerSize = new vec2(W + PAD * 2, H + PAD * 2);
      this.frame.syncScaleBaseline();
      this.frame.showFollowButton = true;
      this.ready = true;
    });

    const first = this.createEvent("UpdateEvent");
    first.bind(() => {
      first.enabled = false;
      if (this.pending) this.render(this.pending);
    });
  }

  // Steps aside while the label or the mirror has the view, and comes back.
  setShown(shown: boolean) {
    if (shown === this.shown || !this.ready) return;
    this.shown = shown;
    if (shown) this.frame.spawn();
    else this.frame.despawn();
  }

  render(v: LookView) {
    this.pending = v;
    if (!this.headingText) return;
    this.headingText.text = v.heading;
    this.bodyText.text = v.body;
    const two = v.other !== "";
    this.single.enabled = v.action !== "" && !two && !v.busy;
    this.pair.enabled = v.action !== "" && two && !v.busy;
    if (v.action !== "") (two ? this.pick : this.find).label.text = v.action;
    if (two) this.other.label.text = v.other;
    this.spinnerHost.enabled = v.busy;
  }
}
