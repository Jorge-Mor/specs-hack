// The mirror: a UI Kit panel with a glass (what the camera sees, then the
// try-on photo), a line about what is happening and one button. A passive
// view, like DressLabelUI: MirrorTryOn pushes a MirrorView into render() and
// listens for the button.
//
// Scene: on the Frame's host, a child of an anchor that show() places in
// front of the wearer (see DressLabelUI for why the host stays put).
// Runs in SPECS 27 Preview (Lens Studio 5.25.0, UI Kit 4.0.0).
import Event, { PublicApi } from "InteractionKit.lspkg/Utils/Event";
import { Button } from "UIKit.lspkg/Scripts/Components/Button/Button";
import { ElementContent } from "UIKit.lspkg/Scripts/Components/Content/ElementContent";
import { Frame } from "UIKit.lspkg/Scripts/Components/Frame/Frame";
import { Spinner } from "UIKit.lspkg/Scripts/Components/Loaders/Spinner/Spinner";
import { BODY, DIM, FlexAlign, FlexDirection, FlexJustify, LIFT_CONTENT, STRONG, WHITE, button, flex, image, item, obj, panelFrame, txt } from "./DressUI";

export interface MirrorView {
  title: string;
  body: string;
  // The button's caption; "" hides it.
  action: string;
  // A spinner over the glass while the fitting runs.
  busy: boolean;
  // What the glass shows: the camera, or the try-on photo.
  glass: Texture | null;
}

const W = 30;
const PAD = 1;
const GAP = 1.2;
const GLASS_H = 36; // with W - 3 wide, the 3:4 of a full-length photo
const GLASS_W = W - 3;
const TITLE_H = 3;
const BODY_H = 5;
const ACTION_H = 5.4;
const H = GLASS_H + TITLE_H + BODY_H + ACTION_H + GAP * 3;

@component
export class DressMirrorUI extends BaseScriptComponent {
  @input
  @hint("Unlit image material, cloned for the glass")
  imageMaterial: Material;
  @input
  @allowUndefined
  @hint("Icon on the photo button")
  photoIcon: Texture;

  private actionEvent = new Event<void>();
  private closeEvent = new Event<void>();
  readonly onAction: PublicApi<void> = this.actionEvent;
  // The wearer closed the mirror with its own close button.
  readonly onClose: PublicApi<void> = this.closeEvent;

  private frame: Frame;
  private ready = false;
  private shown = false;
  private glass: Image;
  private glassHost: SceneObject;
  private spinnerHost: SceneObject;
  private titleText: Text;
  private bodyText: Text;
  private action: { button: Button; label: ElementContent; host: SceneObject };
  private pending: MirrorView | null = null;

  onAwake() {
    const root = this.getSceneObject();
    this.frame = panelFrame(root);
    const col = flex(obj(root, "Content", new vec3(0, 0, LIFT_CONTENT)), FlexDirection.Column, W, H, GAP, FlexJustify.Start, FlexAlign.Center, "Column");

    item(col, W, GLASS_H, (h) => {
      this.glassHost = obj(h, "Glass");
      this.glass = image(this.glassHost, GLASS_W, GLASS_H, this.imageMaterial);
      this.spinnerHost = obj(h, "Busy", new vec3(0, 0, 0.4));
      const spinner = this.spinnerHost.createComponent(Spinner.getTypeName()) as Spinner;
      spinner.size = new vec3(6, 6, 1);
    }, "GlassCell");

    item(col, W, TITLE_H, (t) => (this.titleText = txt(t, "", STRONG, W, TITLE_H, HorizontalAlignment.Center, WHITE)), "MirrorTitle");
    item(col, W, BODY_H, (t) => (this.bodyText = txt(t, "", BODY, W, BODY_H, HorizontalAlignment.Center, DIM, { wrap: true })), "MirrorBody");
    item(col, W - 6, ACTION_H, (c) => {
      this.action = { ...button(c, W - 6, ACTION_H, "", "Primary", () => this.actionEvent.invoke(), { icon: this.photoIcon }), host: c };
    }, "MirrorAction");

    this.frame.onInitialized.add(() => {
      this.frame.innerSize = new vec2(W + PAD * 2, H + PAD * 2);
      this.frame.syncScaleBaseline();
      this.frame.showCloseButton = true;
      this.frame.closeButton.onTriggerUp.add(() => this.closeEvent.invoke());
      this.ready = true;
    });

    // Hidden until someone asks to try a dress on (see DressLabelUI).
    const hideOnce = this.createEvent("UpdateEvent");
    hideOnce.bind(() => {
      hideOnce.enabled = false;
      if (!this.shown) root.enabled = false;
      if (this.pending) this.render(this.pending);
    });
  }

  get isOpen(): boolean {
    return this.shown;
  }

  show(position: vec3, rotation: quat) {
    const anchor = this.getSceneObject().getParent().getTransform();
    anchor.setWorldPosition(position);
    anchor.setWorldRotation(rotation);
    if (this.shown) return;
    this.shown = true;
    if (this.ready) this.frame.spawn();
    else this.getSceneObject().enabled = true;
  }

  hide() {
    if (!this.shown) return;
    this.shown = false;
    if (this.ready) this.frame.despawn();
    else this.getSceneObject().enabled = false;
  }

  render(v: MirrorView) {
    this.pending = v;
    if (!this.titleText) return;
    this.titleText.text = v.title;
    this.bodyText.text = v.body;
    this.glassHost.enabled = !!v.glass;
    if (v.glass) this.glass.mainPass.baseTex = v.glass;
    this.spinnerHost.enabled = v.busy;
    this.action.host.enabled = v.action !== "";
    if (v.action !== "") this.action.label.text = v.action;
  }
}
