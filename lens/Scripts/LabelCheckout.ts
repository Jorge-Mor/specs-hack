// The turned-over label: size → store total → explicit confirm → outcome.
// Same states and wording as demo/web/js/label.js. Grabbing the dress or
// opening the label never orders; only the primary button on the review
// screen does. An "unknown" outcome offers no retry.
//
// Uses only Interactable.onTriggerEnd, Text.text and SceneObject.enabled so
// the panel can be built from plain quads, Text and colliders (or swapped to
// UI Kit buttons later). Runs in SPECS 27 Preview (Lens Studio 5.25.0).
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { CheckoutClient, Outcome, Product, Quote } from "./CheckoutClient";
import { MirrorTryOn } from "./MirrorTryOn";

type State = "sizes" | "quoting" | "review" | "placing" | "result";

function money(amount: number, currency: string): string {
  const sign = currency === "EUR" ? "€" : currency === "USD" ? "$" : currency === "GBP" ? "£" : "";
  return sign ? `${sign}${amount.toFixed(2)}` : `${amount.toFixed(2)} ${currency}`;
}

@component
export class LabelCheckout extends BaseScriptComponent {
  @input client: CheckoutClient;
  @input
  @hint("Root of the label panel; disabled until the label is turned over")
  panel: SceneObject;
  @input sizeButtons: Interactable[];
  @input sizeTexts: Text[];
  @input titleText: Text;
  @input bodyText: Text;
  @input primaryButton: Interactable;
  @input primaryText: Text;
  @input secondaryButton: Interactable;
  @input secondaryText: Text;
  @input closeButton: Interactable;
  @input
  @hint("'Try it on' on the sizes screen: opens the mirror for this dress")
  tryOnButton: Interactable;
  @input mirror: MirrorTryOn;
  @input
  @hint("Rehearsal outcome sent to the backend: '', declined, unknown, sold_out, …")
  scenario: string = "";

  private catalog: { [id: string]: Product } | null = null;
  private catalogFailed = false;
  private product: Product | null = null; // the dress whose label is open
  private dressId = "";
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

  onAwake() {
    this.createEvent("OnStartEvent").bind(() => {
      this.sizeButtons.forEach((b, i) => b.onTriggerEnd.add(() => this.chooseSize(i)));
      this.primaryButton.onTriggerEnd.add(() => this.primary());
      this.secondaryButton.onTriggerEnd.add(() => this.secondary());
      this.closeButton.onTriggerEnd.add(() => (this.panel.enabled = false));
      this.tryOnButton.onTriggerEnd.add(() => {
        if (!this.product || !this.camera) return;
        this.panel.enabled = false; // the mirror takes its place in view
        this.mirror.open(this.product.id, this.product.name, this.camera);
      });
      this.panel.enabled = false; // until a label is pinched
      this.loadCatalog();
    });
  }

  private async loadCatalog() {
    this.catalog = await this.client.catalog();
    this.catalogFailed = !this.catalog;
    if (this.dressId && this.catalog) this.product = this.catalog[this.dressId] || null;
    this.render();
  }

  reset() {
    this.seq++;
    this.state = "sizes";
    this.size = "";
    this.quote = null;
    this.result = null;
    this.soldOut = {};
    this.panel.enabled = false;
    this.render();
  }

  // Turns the label of dress `dressId` over in front of the wearer, where
  // they are looking. Hand rays struggle with small targets at the
  // garment's ~1.5 m, so the label comes to ~80 cm where its buttons span
  // several degrees. Another dress's label starts over at its sizes.
  open(dressId: string, dress: SceneObject, camera: SceneObject) {
    if (dressId !== this.dressId) {
      this.dressId = dressId;
      this.product = this.catalog ? this.catalog[dressId] || null : null;
      this.reset();
    } else if (this.state === "result" && this.result && this.result.status !== "unknown" && this.result.status !== "confirmed") {
      this.state = "sizes";
    }
    this.camera = camera;
    const cam = camera.getTransform();
    const camPos = cam.getWorldPosition();
    const look = cam.back; // the camera looks down its local -Z
    let fwd = new vec3(look.x, 0, look.z);
    if (fwd.length < 0.1) {
      const toDress = dress.getTransform().getWorldPosition().sub(camPos);
      fwd = new vec3(toDress.x, 0, toDress.z);
    }
    fwd = fwd.normalize();
    const right = fwd.cross(vec3.up()).normalize();
    const pos = camPos.add(fwd.uniformScale(80)).add(right.uniformScale(12)).add(new vec3(0, -10, 0));
    this.panel.enabled = true;
    const t = this.panel.getTransform();
    t.setWorldPosition(pos);
    t.setWorldRotation(quat.lookAt(fwd.uniformScale(-1), vec3.up()));
    this.render();
  }

  // The panel goes away with its dress (it went back into its painting).
  closeFor(dressId: string) {
    if (dressId === this.dressId) this.panel.enabled = false;
  }

  private async chooseSize(i: number) {
    if (this.state !== "sizes" || !this.product) return;
    const s = this.product.sizes[i];
    if (!s || !s.available || this.soldOut[s.label]) return;
    this.size = s.label;
    await this.requestQuote();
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
    } else {
      if (out.status === "sold_out") this.soldOut[this.size] = true;
      this.result = out;
      this.resultStage = "quote";
      this.state = "result";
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
    this.render();
  }

  private primary() {
    const r = this.result;
    if (this.state === "review") this.placeOrder();
    else if (this.state === "result" && r) {
      if (r.status === "confirmed" || r.status === "unknown") this.panel.enabled = false;
      else if (r.status === "sold_out") this.backToSizes();
      else if (r.status === "price_changed" || r.code === "quote_expired") this.requestQuote();
      else if (r.retryable || r.status === "declined") this.resultStage === "order" ? this.placeOrder() : this.requestQuote();
    }
  }

  private secondary() {
    if (this.state === "review" || this.state === "result") this.backToSizes();
  }

  private backToSizes() {
    this.state = "sizes";
    this.quote = null;
    this.result = null;
    this.render();
  }

  private buttons(primary: string, secondary: string) {
    this.primaryButton.getSceneObject().enabled = primary !== "";
    this.primaryText.text = primary;
    this.secondaryButton.getSceneObject().enabled = secondary !== "";
    this.secondaryText.text = secondary;
  }

  private render() {
    const p = this.product;
    if (!p) {
      this.titleText.text = "Diane von Furstenberg";
      this.bodyText.text = this.catalogFailed ? "The shop isn't reachable. Check the backend URL." : "Loading…";
      this.buttons("", "");
      this.tryOnButton.getSceneObject().enabled = false;
      return;
    }
    // Sizes stay on screen while choosing (sold-out ones say so; chooseSize
    // ignores them) and step aside for the review and result buttons.
    const showSizes = this.state === "sizes" || this.state === "quoting";
    this.tryOnButton.getSceneObject().enabled = this.state === "sizes";
    this.sizeButtons.forEach((b, i) => {
      const s = p.sizes[i];
      b.getSceneObject().enabled = showSizes && !!s;
      if (!s || !this.sizeTexts[i]) return;
      const out = !s.available || this.soldOut[s.label];
      this.sizeTexts[i].text = out ? `${s.label}\nsold out` : s.label === this.size ? `[${s.label}]` : s.label;
    });

    const r = this.result;
    switch (this.state) {
      case "sizes":
        this.titleText.text = p.name;
        this.bodyText.text = `${money(p.price, p.currency)} · ${p.shipping ? money(p.shipping, p.currency) + " shipping" : "free shipping"}\nPinch a size to see your total.`;
        this.buttons("", "");
        break;
      case "quoting":
        this.titleText.text = `Size ${this.size}`;
        this.bodyText.text = "Checking the price with the store…\nNothing is ordered until you confirm.";
        this.buttons("", "");
        break;
      case "review": {
        const q = this.quote!;
        const lines = q.lines.map((l) => `${l.name}${l.quantity > 1 ? " × " + l.quantity : ""}  ${money(l.line_total, q.currency)}`).join("\n");
        this.titleText.text = `Your order · size ${q.size}`;
        const notes: string[] = [];
        if (q.store_host) notes.push(`Total from ${q.store_host}'s own checkout.`);
        if (!q.final) notes.push("The store says it may still change.");
        this.bodyText.text = `${lines}\nShipping ${q.shipping ? money(q.shipping, q.currency) : "free"}${q.tax ? `\nTax ${money(q.tax, q.currency)}` : ""}\nTotal ${money(q.total, q.currency)}${notes.length ? "\n" + notes.join(" ") : ""}`;
        this.buttons(`Confirm ${money(q.total, q.currency)}`, "Change size");
        break;
      }
      case "placing":
        this.titleText.text = "Placing the order…";
        this.bodyText.text = "";
        this.buttons("", "");
        break;
      case "result":
        this.renderResult(r!);
        break;
    }
  }

  private renderResult(r: Outcome) {
    const msg = r.message || "Nothing was ordered.";
    switch (r.status) {
      case "confirmed": {
        const o = r.order!;
        this.titleText.text = o.practice ? "Ordered (practice)" : "Ordered";
        this.bodyText.text = o.practice
          ? `Practice order ${o.number} · ${o.total_text || money(o.total, o.currency)}\nNothing was charged.`
          : `Order ${o.number} · ${o.total_text || money(o.total, o.currency)}\nThe confirmation goes to your email.`;
        this.buttons("Done", "");
        break;
      }
      case "sold_out":
        this.titleText.text = "Sold out";
        this.bodyText.text = msg;
        this.buttons("Choose another size", "");
        break;
      case "declined":
        this.titleText.text = "Card declined";
        this.bodyText.text = msg;
        this.buttons("Try again", "Change size");
        break;
      case "price_changed":
        this.titleText.text = "Price changed";
        this.bodyText.text = msg;
        this.buttons("See the new total", "");
        break;
      case "unknown":
        this.titleText.text = "Check before ordering again";
        this.bodyText.text = msg;
        this.buttons("Done", "");
        break;
      default:
        this.titleText.text = r.code === "offline" ? "No connection" : "Couldn't check out";
        this.bodyText.text = msg;
        if (r.code === "quote_expired") this.buttons("Check the price again", "");
        else this.buttons(r.retryable ? "Try again" : "", "Back");
    }
  }
}
