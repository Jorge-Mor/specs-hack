// The turned-over label: size → store total → explicit confirm → outcome.
// Same states and wording as demo/web/js/label.js. Grabbing the dress or
// opening the label never orders; only the primary button on the review
// screen does. An "unknown" outcome offers no retry.
//
// The label serves two kinds of product: one painted in the salon, a dress
// or a thing like the house (open), and what Look found in the world
// (openFound), which can have look-alike alternates to step through, more
// sizes than fit on one row, and a price its shop only shows at checkout.
// A dress can also be put on the avatar (offerWearing, onWear).
//
// This is the logic only. The panel is DressLabelUI, a UI Kit view that is
// handed a LabelView each time something changes and reports which control
// the wearer pinched. Runs in SPECS 27 Preview (Lens Studio 5.25.0).
import Event, { PublicApi } from "InteractionKit.lspkg/Utils/Event";
import { CheckoutClient, FoundItem, Outcome, Product, Quote } from "./CheckoutClient";
import { DressAudio } from "./DressAudio";
import { DressLabelUI, LabelSize, LabelView, chipsPerRow } from "./DressLabelUI";
import { FOCAL_CM, poseAhead } from "./DressUI";
import { MirrorTryOn } from "./MirrorTryOn";

type State = "sizes" | "quoting" | "review" | "placing" | "result";

function money(amount: number, currency: string): string {
  const sign = currency === "EUR" ? "€" : currency === "USD" ? "$" : currency === "GBP" ? "£" : "";
  return sign ? `${sign}${amount.toFixed(2)}` : `${amount.toFixed(2)} ${currency}`;
}

// Where the shopping bag stands by the label, in the panel's own cm: to
// its right, above the Done button and beside the order's text, and nearer
// the wearer so it reads as standing in front of the panel.
const BAG_AT = new vec3(16, -8, 10);
// Of its modelled 24 cm: larger and it covers the text or leaves the
// display's edge.
const BAG_SIZE = 0.62;
const BAG_IN_S = 0.6;
const easeOutBack = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

@component
export class LabelCheckout extends BaseScriptComponent {
  @input client: CheckoutClient;
  @input
  @hint("The label panel (LabelFrame under LabelPanel)")
  ui: DressLabelUI;
  @input mirror: MirrorTryOn;
  @input
  @hint("Rehearsal outcome sent to the backend: '', declined, unknown, sold_out, …")
  scenario: string = "";
  @input
  @hint("Plain parent of the shopping bag model; shown by the label while it says an order went through")
  bag: SceneObject;

  private catalog: { [id: string]: Product } | null = null;
  private catalogFailed = false;
  private product: Product | null = null; // the product whose label is open
  // What Look found, best first, when the label is showing one of them.
  private found: FoundItem[] = [];
  private foundIndex = 0;
  // First size on the row of chips.
  private sizeStart = 0;
  // Size chips are deaf until this time (seconds): the chips have just
  // changed what they stand for.
  private sizesQuietUntil = 0;
  private dressId = "";
  private image: Texture | null = null;
  private state: State = "sizes";
  private size = "";
  private quote: Quote | null = null;
  private result: Outcome | null = null;
  private resultStage: "quote" | "order" = "quote";
  private soldOut: { [size: string]: boolean } = {};
  // Bumped by every request and every change of dress, so an answer that
  // arrives for an earlier one is dropped.
  private seq = 0;
  private camera: SceneObject | null = null;
  // Seconds the bag has been out, or -1 while it is away.
  private bagTime = -1;
  // Who can wear what is on the label ("" for no one), set by Wardrobe.
  private wearer = "";
  private wearable: (id: string) => boolean = () => false;
  private wearEvent = new Event<Product>();
  // The wearer asked to see the product on the avatar.
  readonly onWear: PublicApi<Product> = this.wearEvent;

  onAwake() {
    this.createEvent("OnStartEvent").bind(() => {
      this.ui.onSize.add((i) => this.chooseSize(i));
      this.ui.onMoreSizes.add(() => this.moreSizes());
      this.ui.onPrimary.add(() => this.primary());
      this.ui.onSecondary.add(() => this.secondary());
      this.ui.onClose.add(() => this.close());
      this.ui.onTryOn.add(() => {
        if (!this.product || !this.camera) return;
        this.ui.hide(); // the mirror takes its place in view
        this.mirror.open(this.product.id, this.product.name, this.camera);
      });
      this.ui.onWear.add(() => {
        if (!this.product) return;
        this.ui.hide(); // the label goes, so the avatar can be seen
        this.wearEvent.invoke(this.product);
      });
      this.loadCatalog();
    });
    this.bag.enabled = false;
    this.createEvent("UpdateEvent").bind(() => this.updateBag(getDeltaTime()));
  }

  // An order that went through leaves something to walk away with: the
  // bag pops up by the label and stays while it says "Ordered". It follows
  // the panel, which the wearer can move.
  private updateBag(dt: number) {
    const ordered = this.ui.isOpen && this.state === "result" && !!this.result && this.result.status === "confirmed";
    if (!ordered) {
      if (this.bagTime >= 0) this.bag.enabled = false;
      this.bagTime = -1;
      return;
    }
    if (this.bagTime < 0) {
      this.bagTime = 0;
      this.bag.enabled = true;
    }
    this.bagTime += dt;
    const grown = easeOutBack(Math.min(this.bagTime / BAG_IN_S, 1));
    const panel = this.ui.getSceneObject().getTransform();
    const t = this.bag.getTransform();
    t.setWorldPosition(
      panel
        .getWorldPosition()
        .add(panel.right.uniformScale(BAG_AT.x))
        .add(panel.up.uniformScale(BAG_AT.y + (1 - grown) * 6))
        .add(panel.forward.uniformScale(BAG_AT.z)),
    );
    // Turned a little and swaying, so it shows a side and reads as solid.
    t.setWorldRotation(panel.getWorldRotation().multiply(quat.angleAxis(0.45 + 0.25 * Math.sin(this.bagTime * 0.9), vec3.up())));
    t.setWorldScale(vec3.one().uniformScale(Math.max(grown, 0.01) * BAG_SIZE));
  }

  // Asks the backend for the dresses. It is asked again each time a label
  // opens without them: if the backend can't be reached as the Lens starts,
  // the wearer shouldn't have to restart the Lens once it can.
  private async loadCatalog() {
    this.catalogFailed = false;
    const loaded = await this.client.catalog();
    // An earlier request answering late must not undo a later one's dresses.
    if (this.catalog) return;
    this.catalog = loaded;
    this.catalogFailed = !loaded;
    if (this.dressId && this.catalog && this.found.length === 0) this.product = this.catalog[this.dressId] || null;
    this.render();
  }

  // Back to the sizes of whatever product is set, dropping any request
  // still in the air.
  private startOver() {
    this.seq++;
    this.state = "sizes";
    this.size = "";
    this.sizeStart = 0;
    this.quote = null;
    this.result = null;
    this.soldOut = {};
  }

  reset() {
    this.startOver();
    this.ui.hide();
    this.render();
  }

  // Turns the label of dress `dressId` over in front of the wearer, at the
  // focal distance, where a hand ray can pick out its buttons; on the
  // garment 1.5 m away the label is far too small to pinch a size on.
  // Another dress's label starts over at its sizes. `image` is the dress's
  // own photo, shown beside its name.
  open(dressId: string, dress: SceneObject, camera: SceneObject, image: Texture | null) {
    if (dressId !== this.dressId || this.found.length > 0) {
      this.found = [];
      this.dressId = dressId;
      this.product = this.catalog ? this.catalog[dressId] || null : null;
      this.reset();
    } else if (this.state === "result" && this.result && this.result.status !== "unknown" && this.result.status !== "confirmed") {
      this.state = "sizes";
    }
    this.image = image;
    this.camera = camera;
    if (!this.catalog) this.loadCatalog();
    const toDress = dress.getTransform().getWorldPosition().sub(camera.getTransform().getWorldPosition());
    const pose = poseAhead(camera, FOCAL_CM - 5, 4, toDress);
    this.render();
    if (!this.ui.isOpen) DressAudio.play("PanelOpen");
    this.ui.show(pose.position, pose.rotation);
  }

  // The label is in view (Look's panel steps aside while it is).
  get isOpen(): boolean {
    return this.ui.isOpen;
  }

  // Offers "Put it on <wearer>" on the labels of what `wearable` accepts.
  offerWearing(wearer: string, wearable: (id: string) => boolean) {
    this.wearer = wearer;
    this.wearable = wearable;
    this.render();
  }

  // Opens the label on what Look found: the best match first, the rest one
  // "Next match" away. `image` is the first match's own photo, if it loaded.
  openFound(items: FoundItem[], camera: SceneObject, image: Texture | null) {
    this.found = items;
    this.foundIndex = 0;
    this.dressId = items[0].id;
    this.product = items[0];
    this.startOver();
    this.image = image;
    this.camera = camera;
    const pose = poseAhead(camera, FOCAL_CM - 5, 4);
    this.render();
    if (!this.ui.isOpen) DressAudio.play("PanelOpen");
    this.ui.show(pose.position, pose.rotation);
  }

  // Steps to the next thing Look found. Its photo arrives a moment later.
  private async nextMatch() {
    this.foundIndex = (this.foundIndex + 1) % this.found.length;
    const item = this.found[this.foundIndex];
    this.dressId = item.id;
    this.product = item;
    this.startOver();
    this.image = null;
    this.render();
    const seq = this.seq;
    const image = await this.client.productImage(item.id);
    if (seq !== this.seq || this.dressId !== item.id) return;
    this.image = image;
    this.render();
  }

  // The panel goes away with its dress (it went back into its painting).
  closeFor(dressId: string) {
    if (dressId === this.dressId) this.ui.hide();
  }

  // The label is in view on product `id`, not on something Look found.
  isOpenFor(id: string): boolean {
    return this.ui.isOpen && this.dressId === id && this.found.length === 0;
  }

  private close() {
    DressAudio.play("PanelClose");
    this.ui.hide();
  }

  private async chooseSize(i: number) {
    if (this.state !== "sizes" || !this.product || getTime() < this.sizesQuietUntil) return;
    const s = this.product.sizes[this.sizeStart + i];
    if (!s || !s.available || this.soldOut[s.label]) return;
    this.size = s.label;
    await this.requestQuote();
  }

  // The next row of sizes, and round to the first again.
  private moreSizes() {
    if (this.state !== "sizes" || !this.product) return;
    const next = this.sizeStart + chipsPerRow(this.product.sizes.map((s) => s.label));
    this.sizeStart = next >= this.product.sizes.length ? 0 : next;
    // A finger leaving the "more" chip can brush the chip beside it, which
    // now carries a different size; that must not choose it.
    this.sizesQuietUntil = getTime() + 1;
    this.render();
  }

  private async requestQuote() {
    const seq = ++this.seq;
    this.state = "quoting";
    this.render();
    const out = await this.client.quote(this.dressId, this.size);
    if (seq !== this.seq) return;
    if (out.status === "quoted" && out.quote) {
      this.quote = out.quote;
      this.state = "review";
      DressAudio.play("QuoteReady");
    } else {
      if (out.status === "sold_out") this.soldOut[this.size] = true;
      this.result = out;
      this.resultStage = "quote";
      this.state = "result";
      DressAudio.play("OrderProblem");
    }
    this.render();
  }

  private async placeOrder() {
    if (!this.quote) return;
    const seq = ++this.seq;
    this.state = "placing";
    this.render();
    const out = await this.client.order(this.quote.id, this.scenario);
    if (seq !== this.seq) return;
    if (out.status === "sold_out") this.soldOut[this.size] = true;
    this.result = out;
    this.resultStage = "order";
    this.state = "result";
    DressAudio.play(out.status === "confirmed" ? "OrderConfirmed" : "OrderProblem");
    this.render();
  }

  private primary() {
    const r = this.result;
    if (this.state === "review") this.placeOrder();
    else if (this.state === "result" && r) {
      if (r.status === "confirmed" || r.status === "unknown") this.close();
      else if (r.status === "sold_out") this.backToSizes();
      else if (r.status === "price_changed" || r.code === "quote_expired") this.requestQuote();
      else if (r.retryable || r.status === "declined") this.resultStage === "order" ? this.placeOrder() : this.requestQuote();
    }
  }

  private secondary() {
    if (this.state === "review" || this.state === "result") this.backToSizes();
    else if (this.state === "sizes" && this.found.length > 1) this.nextMatch();
  }

  private backToSizes() {
    this.state = "sizes";
    this.quote = null;
    this.result = null;
    this.render();
  }

  // The sizes on the row of chips now.
  private sizes(): LabelSize[] {
    const p = this.product;
    if (!p) return [];
    const per = chipsPerRow(p.sizes.map((s) => s.label));
    return p.sizes.slice(this.sizeStart, this.sizeStart + per).map((s) => ({
      label: s.label,
      state: !s.available || this.soldOut[s.label] ? "soldout" : s.label === this.size && this.state !== "sizes" ? "selected" : "available",
    }));
  }

  private priceLine(p: Product): string {
    const item = this.found.length > 0 ? this.found[this.foundIndex] : null;
    if (item && !item.price_known) return "Price at checkout";
    return `${money(p.price, p.currency)} · ${p.shipping_varies ? "shipping at checkout" : p.shipping ? money(p.shipping, p.currency) + " shipping" : "free shipping"}`;
  }

  private makerLine(p: Product): string {
    const item = this.found.length > 0 ? this.found[this.foundIndex] : null;
    if (!item) return p.maker;
    return `${item.match === "exact" ? "Exact match" : "Closest match"} · ${p.maker || p.store}`;
  }

  private render() {
    const p = this.product;
    const view: LabelView = {
      maker: p ? this.makerLine(p) : "",
      name: p ? p.name : "Diane von Furstenberg",
      price: p ? this.priceLine(p) : "",
      heading: "",
      body: "",
      sizes: [],
      moreSizes: false,
      busy: false,
      primary: "",
      secondary: "",
      tryOn: false,
      wear: "",
      image: this.image,
    };
    if (!p) {
      view.heading = this.catalogFailed ? "The shop isn't reachable" : "Loading…";
      view.body = this.catalogFailed ? "Check the backend address on CheckoutClient." : "";
      view.busy = !this.catalogFailed;
      this.ui.render(view);
      return;
    }
    switch (this.state) {
      case "sizes":
        view.heading = "Choose a size";
        view.body = p.sizes.some((s) => !s.available || this.soldOut[s.label])
          ? "Pinch a size to see your total. The dimmed ones are sold out."
          : "Pinch a size to see your total.";
        if (this.found.length > 1) {
          view.body += ` Match ${this.foundIndex + 1} of ${this.found.length}.`;
          view.secondary = "Next match";
        }
        view.sizes = this.sizes();
        view.moreSizes = p.sizes.length > view.sizes.length;
        view.tryOn = p.worn !== false;
        if (this.wearer && this.found.length === 0 && this.wearable(p.id)) view.wear = `Put it on ${this.wearer}`;
        break;
      case "quoting":
        view.heading = `Size ${this.size}`;
        view.body = "Checking the price with the store. Nothing is ordered until you confirm.";
        view.busy = true;
        break;
      case "review": {
        const q = this.quote!;
        const lines = q.lines.map((l) => `${l.name}${l.quantity > 1 ? " × " + l.quantity : ""}  ${money(l.line_total, q.currency)}`);
        lines.push(`Shipping  ${q.shipping ? money(q.shipping, q.currency) : p.shipping_varies ? "not included" : "free"}`);
        if (q.tax) lines.push(`Tax  ${money(q.tax, q.currency)}`);
        if (q.store_host) lines.push(`Total from ${q.store_host}'s own checkout.`);
        if (!q.final) lines.push("The store says it may still change.");
        view.heading = `Your order · size ${q.size}`;
        view.body = lines.join("\n");
        view.primary = `Confirm ${money(q.total, q.currency)}`;
        view.secondary = "Change size";
        break;
      }
      case "placing":
        view.heading = "Placing the order…";
        view.body = "One moment.";
        view.busy = true;
        break;
      case "result":
        this.renderResult(this.result!, view);
        break;
    }
    this.ui.render(view);
  }

  private renderResult(r: Outcome, view: LabelView) {
    view.body = r.message || "Nothing was ordered.";
    switch (r.status) {
      case "confirmed": {
        const o = r.order!;
        view.heading = o.practice ? "Ordered (practice)" : "Ordered";
        view.body = o.practice
          ? `Practice order ${o.number} · ${o.total_text || money(o.total, o.currency)}\nNothing was charged.`
          : `Order ${o.number} · ${o.total_text || money(o.total, o.currency)}\nThe confirmation goes to your email.`;
        view.primary = "Done";
        break;
      }
      case "sold_out":
        view.heading = "Sold out";
        view.primary = "Choose another size";
        break;
      case "declined":
        view.heading = "Card declined";
        view.primary = "Try again";
        view.secondary = "Change size";
        break;
      case "price_changed":
        view.heading = "Price changed";
        view.primary = "See the new total";
        break;
      case "unknown":
        view.heading = "Check before ordering again";
        view.primary = "Done";
        break;
      default:
        view.heading = r.code === "offline" ? "No connection" : "Couldn't check out";
        if (r.code === "quote_expired") view.primary = "Check the price again";
        else {
          view.primary = r.retryable ? "Try again" : "";
          view.secondary = "Back";
        }
    }
  }
}
