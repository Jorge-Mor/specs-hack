// The label, turned over: a UI Kit panel with the product, what is
// happening, the sizes and the actions. It is a passive view. LabelCheckout
// pushes a LabelView into render() and listens for what the wearer chose;
// nothing here knows about quotes or orders.
//
// Scene: this sits on the Frame's host, a child of an anchor that show()
// places in front of the wearer. The host itself stays at the anchor's
// origin, because the Frame builds its spawn animation once from the host's
// own pose and would replay it with the old facing if the host had moved.
// Runs in SPECS 27 Preview (Lens Studio 5.25.0, UI Kit 4.0.0).
import Event, { PublicApi } from "InteractionKit.lspkg/Utils/Event";
import { Button } from "UIKit.lspkg/Scripts/Components/Button/Button";
import { ElementContent } from "UIKit.lspkg/Scripts/Components/Content/ElementContent";
import { Frame } from "UIKit.lspkg/Scripts/Components/Frame/Frame";
import { FlexLayout } from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout";
import { Spinner } from "UIKit.lspkg/Scripts/Components/Loaders/Spinner/Spinner";
import {
  BODY,
  CAPTION,
  SOFT,
  FlexAlign,
  FlexDirection,
  FlexJustify,
  GOLD,
  LIFT_CONTENT,
  STRONG,
  TITLE,
  WHITE,
  button,
  flex,
  image,
  item,
  obj,
  panelFrame,
  txt,
} from "./DressUI";

export interface LabelSize {
  label: string;
  state: "available" | "selected" | "soldout";
}

export interface LabelView {
  // Small line above the name: the maker, or how sure the match is.
  maker: string;
  name: string;
  price: string;
  // What is happening, in a few words: "Choose a size", "Your order · size M".
  heading: string;
  // The detail under it, or the order's lines; wraps.
  body: string;
  // The sizes on show; empty hides the chips. A row holds chipsPerRow(labels).
  sizes: LabelSize[];
  // There are more sizes than these: the last chip steps to the next ones.
  moreSizes: boolean;
  // A spinner in place of the chips while the shop is asked.
  busy: boolean;
  // Button captions; "" hides the button.
  primary: string;
  secondary: string;
  tryOn: boolean;
  // Put it on the avatar, e.g. "Put it on Bo"; "" hides the button.
  wear: string;
  image: Texture | null;
}

// Content width; the Frame adds its own edge outside it.
const W = 30;
const PAD = 1;
const GAP = 1.1;
const HEADER_H = 10.6;
const PHOTO_W = 7.8; // 3:4, like a product photo
const TITLES_W = W - PHOTO_W - 1.5;
const HEADING_H = 3;
const BODY_H = 6;
const STATUS_H = HEADING_H + BODY_H;
// A row of chips is five short labels (XS, 38) or three long ones
// (XS-Regular), which get wide chips so they don't wrap.
const CHIPS = 5;
const WIDE_CHIPS = 3;
const CHIP_GAP = 1;
const CHIP_W = (W - CHIP_GAP * (CHIPS - 1)) / CHIPS;
const MORE_W = 3.6;
const WIDE_W = (W - MORE_W - CHIP_GAP * WIDE_CHIPS) / WIDE_CHIPS;
const CHIP_H = 4.6; // 6 cm targets are best at 110 cm; 4 cm is the minimum
const MORE = "›";
const longLabel = (label: string) => label.length > 3;

// How many sizes fit on the row of chips, given all of a product's size
// labels. When there are more, one place goes to the "more" chip.
export function chipsPerRow(labels: string[]): number {
  if (labels.some(longLabel)) return WIDE_CHIPS;
  return labels.length > CHIPS ? CHIPS - 1 : CHIPS;
}
const ACTION_H = 4.8;
const SECONDARY_W = 11.5;
const TRYON_H = 4.6;
const H = HEADER_H + STATUS_H + CHIP_H + ACTION_H + TRYON_H + GAP * 4;

@component
export class DressLabelUI extends BaseScriptComponent {
  @input
  @hint("Unlit image material, cloned for the product photo")
  imageMaterial: Material;
  @input
  @allowUndefined
  @hint("Serif face for the product name; the theme's font when empty")
  nameFont: Font;
  @input
  @allowUndefined
  @hint("Icon on the try-on button")
  tryOnIcon: Texture;
  @input
  @allowUndefined
  @hint("Click played by a size chip; UI Kit's own click when empty")
  chipSound: AudioTrackAsset;

  private sizeEvent = new Event<number>();
  private moreEvent = new Event<void>();
  private primaryEvent = new Event<void>();
  private secondaryEvent = new Event<void>();
  private tryOnEvent = new Event<void>();
  private wearEvent = new Event<void>();
  private closeEvent = new Event<void>();
  // The wearer pinched the chip of `sizes[index]`.
  readonly onSize: PublicApi<number> = this.sizeEvent;
  // The wearer pinched the "more sizes" chip.
  readonly onMoreSizes: PublicApi<void> = this.moreEvent;
  readonly onPrimary: PublicApi<void> = this.primaryEvent;
  readonly onSecondary: PublicApi<void> = this.secondaryEvent;
  readonly onTryOn: PublicApi<void> = this.tryOnEvent;
  readonly onWear: PublicApi<void> = this.wearEvent;
  // The wearer closed the panel with its own close button.
  readonly onClose: PublicApi<void> = this.closeEvent;

  private frame: Frame;
  private ready = false;
  private shown = false;
  // Which chip on the short row is standing in as the "more" chip, or -1.
  private moreAt = -1;
  private photo: Image;
  private makerText: Text;
  private nameText: Text;
  private priceText: Text;
  private headingText: Text;
  private bodyText: Text;
  private chipRow: SceneObject;
  private chips: { button: Button; label: ElementContent; host: SceneObject }[] = [];
  private wideRow: SceneObject;
  private wideChips: { button: Button; label: ElementContent; host: SceneObject }[] = [];
  private wideMore: SceneObject;
  private spinnerHost: SceneObject;
  private primary: { button: Button; label: ElementContent; host: SceneObject };
  private secondary: { button: Button; label: ElementContent; host: SceneObject };
  private tryOn: { button: Button; label: ElementContent; host: SceneObject };
  private wear: { button: Button; label: ElementContent; host: SceneObject };
  // Rows whose buttons come and go. A flex layout only lays out the
  // children that were on when it started, so it is told to look again.
  private buttonRows: FlexLayout[] = [];
  private pending: LabelView | null = null;

  onAwake() {
    const root = this.getSceneObject();
    this.frame = panelFrame(root);
    const col = flex(obj(root, "Content", new vec3(0, 0, LIFT_CONTENT)), FlexDirection.Column, W, H, GAP, FlexJustify.Start, FlexAlign.Center, "Column");

    item(col, W, HEADER_H, (h) => {
      const row = flex(h, FlexDirection.Row, W, HEADER_H, 1.5, FlexJustify.Start, FlexAlign.Center, "HeaderRow");
      item(row, PHOTO_W, HEADER_H, (c) => (this.photo = image(c, PHOTO_W, HEADER_H, this.imageMaterial)), "Photo");
      item(row, TITLES_W, HEADER_H, (c) => {
        const titles = flex(c, FlexDirection.Column, TITLES_W, HEADER_H, 0.2, FlexJustify.Center, FlexAlign.Start, "Titles");
        item(titles, TITLES_W, 2.4, (t) => (this.makerText = txt(t, "", CAPTION, TITLES_W, 2.4, HorizontalAlignment.Left, GOLD)), "LabelMaker");
        item(titles, TITLES_W, 5.2, (t) => (this.nameText = txt(t, "", TITLE, TITLES_W, 5.2, HorizontalAlignment.Left, WHITE, { wrap: true, font: this.nameFont })), "LabelName");
        item(titles, TITLES_W, 2.6, (t) => (this.priceText = txt(t, "", BODY, TITLES_W, 2.6, HorizontalAlignment.Left, WHITE)), "LabelPrice");
      }, "TitlesCell");
    }, "Header");

    item(col, W, STATUS_H, (h) => {
      const status = flex(h, FlexDirection.Column, W, STATUS_H, 0, FlexJustify.Start, FlexAlign.Start, "Status");
      item(status, W, HEADING_H, (t) => (this.headingText = txt(t, "", STRONG, W, HEADING_H, HorizontalAlignment.Left, WHITE)), "LabelHeading");
      item(status, W, BODY_H, (t) => (this.bodyText = txt(t, "", BODY, W, BODY_H, HorizontalAlignment.Left, SOFT, { wrap: true })), "LabelBody");
    }, "StatusCell");

    // The chips and the spinner share one band: only one shows at a time.
    item(col, W, CHIP_H, (h) => {
      // A size chip stays lit once chosen; the "more" chip is a plain button.
      const chip = (row: SceneObject, w: number, name: string, tap: () => void, isSize = true) => {
        let made: { button: Button; label: ElementContent; host: SceneObject };
        item(row, w, CHIP_H, (c) => {
          const b = button(c, w, CHIP_H, "", "Secondary", tap, { role: STRONG });
          if (isSize) b.button.setIsToggleable(true);
          if (this.chipSound) b.button.triggerEndAudioTrack = this.chipSound;
          made = { button: b.button, label: b.label, host: c };
        }, name);
        return made;
      };
      this.chipRow = flex(h, FlexDirection.Row, W, CHIP_H, CHIP_GAP, FlexJustify.Center, FlexAlign.Center, "Sizes");
      for (let i = 0; i < CHIPS; i++) this.chips.push(chip(this.chipRow, CHIP_W, `Size${i}`, () => this.tapChip(i)));
      this.wideRow = flex(h, FlexDirection.Row, W, CHIP_H, CHIP_GAP, FlexJustify.Center, FlexAlign.Center, "WideSizes");
      for (let i = 0; i < WIDE_CHIPS; i++) this.wideChips.push(chip(this.wideRow, WIDE_W, `WideSize${i}`, () => this.sizeEvent.invoke(i)));
      const more = chip(this.wideRow, MORE_W, "MoreSizes", () => this.moreEvent.invoke(), false);
      more.label.text = MORE;
      this.wideMore = more.host;
      this.spinnerHost = obj(h, "Busy", new vec3(0, 0, 0.3));
      const spinner = this.spinnerHost.createComponent(Spinner.getTypeName()) as Spinner;
      spinner.size = new vec3(3.6, 3.6, 1);
    }, "Choose");

    item(col, W, ACTION_H, (h) => {
      const row = flex(h, FlexDirection.Row, W, ACTION_H, 1, FlexJustify.Center, FlexAlign.Center, "Actions");
      this.buttonRows.push(row.getComponent(FlexLayout.getTypeName()) as FlexLayout);
      item(row, SECONDARY_W, ACTION_H, (c) => {
        this.secondary = { ...button(c, SECONDARY_W, ACTION_H, "", "Ghost", () => this.secondaryEvent.invoke()), host: c };
      }, "LabelSecondary");
      item(row, W - SECONDARY_W - 1, ACTION_H, (c) => {
        this.primary = { ...button(c, W - SECONDARY_W - 1, ACTION_H, "", "Primary", () => this.primaryEvent.invoke()), host: c };
      }, "LabelPrimary");
    }, "ActionsCell");

    // Trying it on: in the mirror, as yourself, or on the avatar.
    item(col, W, TRYON_H, (h) => {
      const row = flex(h, FlexDirection.Row, W, TRYON_H, 1, FlexJustify.Center, FlexAlign.Center, "TryOnRow");
      this.buttonRows.push(row.getComponent(FlexLayout.getTypeName()) as FlexLayout);
      const half = (W - 1) / 2;
      item(row, half, TRYON_H, (c) => {
        this.tryOn = { ...button(c, half, TRYON_H, "Mirror", "Secondary", () => this.tryOnEvent.invoke(), { icon: this.tryOnIcon }), host: c };
      }, "LabelTryOn");
      item(row, half, TRYON_H, (c) => {
        this.wear = { ...button(c, half, TRYON_H, "", "Secondary", () => this.wearEvent.invoke()), host: c };
      }, "LabelWear");
    }, "TryOnCell");

    this.frame.onInitialized.add(() => {
      this.frame.innerSize = new vec2(W + PAD * 2, H + PAD * 2);
      this.frame.syncScaleBaseline();
      this.frame.showCloseButton = true;
      this.frame.closeButton.onTriggerUp.add(() => this.closeEvent.invoke());
      this.ready = true;
    });

    // Hidden until a label is turned over. It waits for the first update so
    // every control under it has started, and still beats the first frame
    // drawn.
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

  // Opens the panel at a world pose. Call render() before or after.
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

  render(v: LabelView) {
    // The controls don't exist as far as UI Kit is concerned until they have
    // started, which a hidden panel hasn't; keep the latest view for then.
    this.pending = v;
    if (!this.makerText) return;
    this.makerText.text = v.maker.toUpperCase();
    this.nameText.text = v.name;
    this.priceText.text = v.price;
    this.headingText.text = v.heading;
    this.bodyText.text = v.body;
    // The photo keeps its place in the row: the flex layout doesn't make
    // room for a child switched on after it has laid the row out.
    this.photo.enabled = !!v.image;
    if (v.image) this.photo.mainPass.baseTex = v.image;

    const wide = v.sizes.some((s) => longLabel(s.label));
    const showChips = v.sizes.length > 0 && !v.busy;
    this.chipRow.enabled = showChips && !wide;
    this.wideRow.enabled = showChips && wide;
    this.spinnerHost.enabled = v.busy;
    this.moreAt = !wide && v.moreSizes ? v.sizes.length : -1;
    const set = (chip: { button: Button; label: ElementContent; host: SceneObject }, s: LabelSize | undefined) => {
      chip.host.enabled = !!s;
      if (!s) return;
      chip.label.text = s.label;
      chip.button.inactive = s.state === "soldout";
      if (chip.button.isOn !== (s.state === "selected")) chip.button.toggle(s.state === "selected");
    };
    // On the short row the chip after the last size is the "more" chip.
    this.chips.forEach((chip, i) => set(chip, i === this.moreAt ? { label: MORE, state: "available" } : v.sizes[i]));
    this.wideChips.forEach((chip, i) => set(chip, v.sizes[i]));
    this.wideMore.enabled = v.moreSizes;

    this.setButton(this.primary, v.primary);
    this.setButton(this.secondary, v.secondary);
    this.tryOn.host.enabled = v.tryOn;
    this.setButton(this.wear, v.wear);
    for (const row of this.buttonRows) row.refreshChildren();
  }

  private tapChip(i: number) {
    if (i === this.moreAt) this.moreEvent.invoke();
    else this.sizeEvent.invoke(i);
  }

  private setButton(b: { label: ElementContent; host: SceneObject }, caption: string) {
    b.host.enabled = caption !== "";
    if (caption !== "") b.label.text = caption;
  }
}
