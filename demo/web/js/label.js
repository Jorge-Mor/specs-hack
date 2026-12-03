// The sewn-in label, turned over: what the garment is, its sizes, the price,
// a review and an explicit confirmation. Grabbing the garment or opening
// the label never orders; only the Confirm button does.
//
// A dress from the gallery brings its catalog entry. A garment pulled out of
// the camera brings a look-up instead: the label shows the search, then the
// product it found (and the other matches), or says that nothing was found.
import * as THREE from "three";
import * as api from "./api.js";
import { tagTexture } from "./art.js";
import { PAPER, INK, SOFT, FAINT, HAIR, ACCENT, GOOD, WARN, BAD, SERIF, SANS, paper, caps, wrap, fit, pill, spinner, money } from "./theme.js";

const CW = 600;
const CH = 800;
export const PANEL_SIZE = { w: 0.36, h: 0.48 };

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const sentence = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// The product a look-up currently shows, or null.
export const lookupItem = (l) => (l?.status === "found" ? (l.items[l.index] ?? null) : null);

export class LabelPanel {
  // getScenario(): current rehearsal scenario id ("" = normal).
  // onEvent(type, data): rehearsal log; every event names the product.
  // onTryOn(): the wearer asked for the mirror.
  // onAlt(step): show the next (+1) or previous (-1) match of the look-up.
  // onRetry(): look the garment up again.
  constructor({ getScenario, onEvent, onTryOn, onAlt, onRetry, sound }) {
    this.getScenario = getScenario;
    this.onEvent = (type, data) => onEvent(type, { dress: this.product?.id, ...data });
    this.onTryOn = onTryOn;
    this.onAlt = onAlt;
    this.onRetry = onRetry;
    this.sound = sound;
    this.subject = null; // what the label belongs to: a catalog entry or a look-up
    this.lookup = null;
    this.product = null; // the product on show (catalog entry or found item)
    this.checkout = null;
    this.productError = null;
    this.thumbs = new Map(); // product id → Image (loading or loaded)

    this.canvas = document.createElement("canvas");
    this.canvas.width = CW;
    this.canvas.height = CH;
    this.ctx = this.canvas.getContext("2d");
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;

    this.group = new THREE.Group();
    this.group.name = "label-panel";
    const geo = new THREE.PlaneGeometry(PANEL_SIZE.w, PANEL_SIZE.h);
    // The card has rounded corners: the canvas is clear outside them.
    this.front = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false, transparent: true, alphaTest: 0.5 }));
    this.front.name = "label-panel-front";
    this.backTex = new THREE.CanvasTexture(tagTexture(""));
    this.backTex.colorSpace = THREE.SRGBColorSpace;
    this.back = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.backTex, toneMapped: false }));
    this.back.rotation.y = Math.PI;
    this.group.add(this.front, this.back);
    this.group.visible = false;

    this.anim = null; // {t, dir, from: {pos, quat, scale}, to: {pos, quat}}
    this.buttons = [];
    this.hoverId = null;
    this.reset();
  }

  // data: GET /api/catalog. The garment on show is set by open().
  setCatalog(data, error) {
    this.checkout = data?.checkout ?? null;
    this.productError = error ?? null;
    this.dirty = true;
  }

  reset() {
    this.seq = (this.seq ?? 0) + 1; // answers to earlier requests are dropped
    this.subject = null;
    this.lookup = null;
    this.product = null;
    this.startOver();
    this.group.visible = false;
    this.anim = null;
  }

  // Back to the sizes of whatever product is on show.
  startOver() {
    this.state = "sizes";
    this.size = null;
    this.quote = null;
    this.result = null;
    this.soldOut = new Set();
    this.busySince = 0;
    this.dirty = true;
  }

  setProduct(p) {
    this.product = p;
    this.seq++; // drop answers still on their way for the previous product
    this.startOver();
    this.backTex.image = tagTexture(p?.maker ?? "", p?.store?.split(" · ")[0] ?? "");
    this.backTex.needsUpdate = true;
  }

  get isOpen() {
    return this.group.visible && (!this.anim || this.anim.dir > 0);
  }

  // dress: catalog entry, or null for a garment from the camera, which
  // brings its look-up instead. from: world pose of the tag. to: world pose
  // beside the garment. Another garment's label starts over at its sizes.
  open(dress, from, to, lookup = null) {
    const subject = lookup ?? dress;
    if (subject !== this.subject) {
      this.subject = subject;
      this.lookup = lookup;
      this.setProduct(lookup ? lookupItem(lookup) : dress);
    } else if (this.state === "result" && this.result?.status !== "unknown" && this.result?.status !== "confirmed") {
      this.state = "sizes";
    }
    this.group.visible = true;
    this.anim = { t: 0, dir: 1, from, to };
    this.dirty = true;
    this.onEvent("label_opened");
  }

  // The look-up changed: its answer came in, or another match was chosen.
  refresh() {
    if (!this.lookup) return;
    const p = lookupItem(this.lookup);
    if (p?.id !== this.product?.id) this.setProduct(p);
    this.dirty = true;
  }

  close() {
    if (!this.group.visible || !this.anim) return;
    this.anim.dir = -1;
  }

  update(dt, time) {
    const a = this.anim;
    if (a) {
      a.t = Math.min(1, Math.max(0, a.t + (a.dir * dt) / 0.7));
      const e = ease(a.t);
      this.group.position.lerpVectors(a.from.pos, a.to.pos, e);
      // Starts showing the woven maker's side, turns over to the size side.
      const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI * (1 - e));
      this.group.quaternion.copy(a.to.quat).multiply(flip);
      this.group.scale.setScalar(THREE.MathUtils.lerp(a.from.scale, 1, e));
      if (a.dir < 0 && a.t === 0) {
        this.group.visible = false;
        this.anim = null;
      }
    }
    if (this.state === "quoting" || this.state === "placing" || this.lookup?.status === "identifying") this.dirty = true;
    if (this.dirty && this.group.visible) {
      this.draw(time);
      this.texture.needsUpdate = true;
      this.dirty = false;
    }
  }

  // uv on the front plane → button id under it.
  hit(uv) {
    const x = uv.x * CW;
    const y = (1 - uv.y) * CH;
    const b = this.buttons.find((b) => b.enabled && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    return b ? b.id : null;
  }

  hover(id) {
    if (id !== this.hoverId) {
      this.hoverId = id;
      this.dirty = true;
    }
  }

  async activate(id) {
    this.sound.tick();
    if (id === "close" || id === "done") {
      this.close();
      return;
    }
    if (id === "tryon") {
      this.onTryOn();
      return;
    }
    if (id === "alt:prev" || id === "alt:next") {
      this.onAlt(id === "alt:next" ? 1 : -1);
      return;
    }
    if (id === "identify:retry") {
      this.onRetry();
      return;
    }
    if (id.startsWith("size:")) {
      this.size = id.slice(5);
      this.onEvent("size_selected", { size: this.size });
      await this.requestQuote();
      return;
    }
    if (id === "change") {
      this.state = "sizes";
      this.quote = null;
      this.result = null;
      this.dirty = true;
      return;
    }
    if (id === "retry_quote") {
      await this.requestQuote();
      return;
    }
    if (id === "confirm" || id === "retry_order") {
      await this.placeOrder();
    }
  }

  async requestQuote() {
    const seq = ++this.seq;
    const dress = this.product.id;
    this.state = "quoting";
    this.quote = null;
    this.result = null;
    this.busySince = performance.now();
    this.dirty = true;
    const out = await api.quote(dress, this.size, this.getScenario());
    this.onEvent("quote_result", { dress, size: this.size, status: out.status, code: out.code, seconds: (performance.now() - this.busySince) / 1000 });
    if (seq !== this.seq) return; // reset, or another product, meanwhile
    if (out.status === "quoted") {
      this.quote = out.quote;
      this.state = "review";
    } else {
      if (out.status === "sold_out") this.soldOut.add(this.size);
      this.result = { ...out, stage: "quote" };
      this.state = "result";
      this.sound.warn();
    }
    this.dirty = true;
  }

  async placeOrder() {
    const seq = ++this.seq;
    const dress = this.product.id;
    this.state = "placing";
    this.busySince = performance.now();
    this.dirty = true;
    const scenario = this.getScenario();
    const out = await api.order(this.quote.id, scenario);
    this.onEvent("order_result", { dress, size: this.size, status: out.status, code: out.code, scenario, seconds: (performance.now() - this.busySince) / 1000 });
    if (seq !== this.seq) return;
    if (out.status === "sold_out") this.soldOut.add(this.size);
    this.result = { ...out, stage: "order" };
    this.state = "result";
    if (out.status === "confirmed") this.sound.success();
    else this.sound.warn();
    this.dirty = true;
  }

  // ── drawing ──────────────────────────────────────────────────────────────

  button(id, x, y, w, h, label, { primary = false, enabled = true, size } = {}) {
    pill(this.ctx, x, y, w, h, label, { primary, enabled, hover: this.hoverId === id, size });
    this.buttons.push({ id, x, y, w, h, enabled });
  }

  // A round glyph button (close, previous, next).
  glyph(id, x, y, d, glyph, enabled = true) {
    const ctx = this.ctx;
    const hover = this.hoverId === id && enabled;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x + d / 2, y + d / 2, d / 2, 0, Math.PI * 2);
    ctx.fillStyle = hover ? "rgba(27,25,23,0.1)" : "rgba(27,25,23,0.03)";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = enabled ? "rgba(27,25,23,0.4)" : HAIR;
    ctx.stroke();
    ctx.fillStyle = enabled ? INK : FAINT;
    ctx.font = `${Math.round(d * 0.5)}px ${SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(glyph, x + d / 2, y + d / 2 + 1);
    ctx.restore();
    this.buttons.push({ id, x, y, w: d, h: d, enabled });
  }

  // The product's own photo, once it has loaded (null until then).
  thumb(p) {
    let img = this.thumbs.get(p.id);
    if (!img) {
      img = new Image();
      img.onload = () => (this.dirty = true);
      img.src = api.productImage(p.id);
      this.thumbs.set(p.id, img);
    }
    return img.complete && img.naturalWidth ? img : null;
  }

  draw(time) {
    const ctx = this.ctx;
    this.buttons = [];
    paper(ctx, CW, CH);
    ctx.textBaseline = "alphabetic";
    this.glyph("close", CW - 80, 32, 46, "×");

    const l = this.lookup;
    const p = this.product;
    if (!p && !l) {
      ctx.fillStyle = BAD;
      ctx.font = `22px ${SANS}`;
      ctx.textAlign = "center";
      wrap(ctx, this.productError ? "The shop isn't reachable. Start the demo server and reset." : "Loading…", CW / 2, 300, 460, 30);
      return;
    }
    if (l) this.drawFoundHeader(l, p);
    else {
      ctx.textAlign = "center";
      caps(ctx, p.maker, CW / 2, 80, { size: 19, track: 5, color: INK, weight: 600, maxW: 400 });
      caps(ctx, p.store, CW / 2, 110, { size: 13, track: 2.5, maxW: 470 });
    }

    // Name and one line about it.
    const name = p ? p.name : l.guess ? sentence(l.guess) : "Your find";
    ctx.textAlign = "center";
    ctx.fillStyle = INK;
    fit(ctx, name, 500, 40, (s) => `italic ${s}px ${SERIF}`, 24);
    ctx.fillText(name, CW / 2, 196, 500);
    if (p?.description) {
      ctx.font = `18px ${SANS}`;
      ctx.fillStyle = SOFT;
      wrap(ctx, p.description, CW / 2, 230, 480, 25, 2);
    }
    ctx.strokeStyle = HAIR;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(60, 282);
    ctx.lineTo(CW - 60, 282);
    ctx.stroke();

    if (!p) this.drawLookup(l, time);
    else {
      const s = this.state;
      if (s === "sizes" || s === "quoting") this.drawSizes(time);
      else if (s === "review") this.drawReview();
      else if (s === "placing") this.drawBusy(time, "Placing the order with the store…");
      else if (s === "result") this.drawResult();
    }

    ctx.textAlign = "center";
    caps(ctx, this.checkout ? this.checkout.label : "", CW / 2, CH - 30, { size: 11, track: 1.5, color: FAINT, maxW: 500 });
  }

  // A garment from the camera: the shop's photo of what was found, who
  // makes it, how sure the match is, and the other matches.
  drawFoundHeader(l, p) {
    const ctx = this.ctx;
    if (!p) {
      ctx.textAlign = "center";
      caps(ctx, "Pulled from the camera", CW / 2, 94, { size: 15, track: 4 });
      return;
    }
    const x = 46;
    const y = 34;
    const w = 92;
    const h = 116;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fillStyle = "#e6dfd1";
    ctx.fill();
    ctx.clip();
    const img = this.thumb(p);
    if (img) {
      const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      ctx.drawImage(img, x + (w - img.naturalWidth * k) / 2, y + (h - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
    }
    ctx.restore();
    ctx.textAlign = "left";
    caps(ctx, p.maker, x + w + 20, 66, { size: 18, track: 4, color: INK, weight: 600, maxW: 300 });
    caps(ctx, p.store, x + w + 20, 92, { size: 12.5, track: 2, maxW: 300 });
    const exact = p.match === "exact";
    const n = l.items.length;
    const badge = (exact ? "Exact match" : "Closest match") + (n > 1 ? ` · ${l.index + 1} of ${n}` : "");
    ctx.fillStyle = exact ? GOOD : ACCENT;
    ctx.beginPath();
    ctx.arc(x + w + 26, 127, 5, 0, Math.PI * 2);
    ctx.fill();
    caps(ctx, badge, x + w + 40, 132, { size: 12.5, track: 2, color: exact ? GOOD : ACCENT, weight: 600, maxW: 230 });
    if (n > 1) {
      this.glyph("alt:prev", CW - 132, 100, 44, "‹");
      this.glyph("alt:next", CW - 80, 100, 44, "›");
    }
  }

  // The look-up has no product to show: still searching, nothing found, or
  // it couldn't be done. The cut-out can be tried on all the same.
  drawLookup(l, time) {
    const ctx = this.ctx;
    const title = (t) => {
      ctx.textAlign = "center";
      ctx.fillStyle = INK;
      ctx.font = `34px ${SERIF}`;
      ctx.fillText(t, CW / 2, 456);
    };
    const body = (t) => {
      ctx.textAlign = "center";
      ctx.fillStyle = SOFT;
      ctx.font = `19px ${SANS}`;
      wrap(ctx, t, CW / 2, 494, 460, 27, 4);
    };
    if (l.status === "identifying") {
      spinner(ctx, CW / 2, 372, time);
      title("Looking it up…");
      body("Finding who makes it and where it's sold.");
      const secs = Math.floor((performance.now() - l.since) / 1000);
      if (secs >= 3) {
        ctx.fillStyle = FAINT;
        ctx.font = `16px ${SANS}`;
        ctx.fillText(`${secs} s`, CW / 2, 560);
      }
      this.button("tryon", CW / 2 - 190, 664, 380, 64, "Try it on in the mirror");
      return;
    }
    ctx.save();
    ctx.strokeStyle = l.status === "none" ? SOFT : BAD;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(CW / 2, 366, 36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = `600 38px ${SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(l.status === "none" ? "?" : "×", CW / 2, 368);
    ctx.restore();
    if (l.status === "none") {
      title("No match online");
      body(l.guess ? `It looks like ${l.guess}, but we couldn't find one for sale.` : "We couldn't find this one for sale.");
    } else if (l.status === "unavailable") {
      title("Recognition is off");
      body(l.message || "The server has no key for looking garments up.");
    } else {
      title(l.code === "offline" ? "No connection" : "Couldn't look it up");
      body(l.message || "Something went wrong while looking this up.");
    }
    const retry = l.status === "none" || (l.status === "failed" && !!l.retryable);
    this.button("identify:retry", 60, 660, 200, 72, "Look again", { enabled: retry });
    this.button("tryon", 280, 660, 260, 72, "Try it on", { primary: true });
  }

  drawSizes(time) {
    const ctx = this.ctx;
    const p = this.product;
    ctx.textAlign = "left";
    caps(ctx, "Size", 60, 322, { size: 14, track: 4, color: INK, weight: 600 });
    // A few short sizes get one row of large chips. A shop's longer list
    // ("XS-Regular", 18 of them) flows over several rows of small ones.
    const n = p.sizes.length;
    const big = n <= 6 && p.sizes.every((s) => s.label.length <= 4);
    const h = big ? 84 : 38;
    const gapX = big ? 14 : 8;
    const gapY = big ? 12 : 8;
    const font = (s) => `600 ${s}px ${SANS}`;
    ctx.font = font(15);
    const widths = p.sizes.map((s) => (big ? Math.min(104, (CW - 120 - gapX * (n - 1)) / n) : Math.min(480, Math.max(56, ctx.measureText(s.label).width + 26))));
    // Break into rows, each centred.
    const rowsOf = [[]];
    let used = 0;
    widths.forEach((w, i) => {
      const row = rowsOf[rowsOf.length - 1];
      if (row.length && used + gapX + w > 480) {
        rowsOf.push([i]);
        used = w;
      } else {
        used += (row.length ? gapX : 0) + w;
        row.push(i);
      }
    });
    let y = 342;
    for (const row of rowsOf) {
      const total = row.reduce((sum, i) => sum + widths[i], 0) + gapX * (row.length - 1);
      let x = (CW - total) / 2;
      for (const i of row) {
        const sz = p.sizes[i];
        const w = widths[i];
        const out = !sz.available || this.soldOut.has(sz.label);
        const selected = this.size === sz.label;
        const id = `size:${sz.label}`;
        const hover = this.hoverId === id && !out && this.state === "sizes";
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, big ? 14 : h / 2);
        ctx.fillStyle = selected ? INK : hover ? "rgba(27,25,23,0.08)" : "rgba(255,255,255,0.45)";
        ctx.fill();
        ctx.lineWidth = big ? 2 : 1.5;
        ctx.strokeStyle = out ? HAIR : INK;
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = selected ? PAPER : out ? FAINT : INK;
        fit(ctx, sz.label, w - 14, big ? 30 : 15, font, 11);
        ctx.fillText(sz.label, x + w / 2, y + h / 2 + (big && out ? -8 : 1));
        if (out) {
          if (big) {
            ctx.font = `12px ${SANS}`;
            ctx.fillText("sold out", x + w / 2, y + h - 18);
          }
          ctx.strokeStyle = FAINT;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x + 10, y + h - (big ? 10 : 8));
          ctx.lineTo(x + w - 10, y + (big ? 10 : 8));
          ctx.stroke();
        }
        ctx.restore();
        this.buttons.push({ id, x, y, w, h, enabled: !out && this.state === "sizes" });
        x += w + gapX;
      }
      y += h + gapY;
    }

    // The price sits under the sizes, however many rows they took. A shop
    // that turns look-ups away keeps its price for its own checkout.
    const priceY = Math.max(536, y + 50);
    const crowded = priceY > 560;
    const priced = p.price_known !== false;
    ctx.textAlign = "left";
    ctx.fillStyle = INK;
    ctx.font = priced ? `${crowded ? 40 : 52}px ${SERIF}` : `italic 38px ${SERIF}`;
    ctx.fillText(priced ? money(p.price, p.currency) : "Price at checkout", 60, priceY);
    const quoting = this.state === "quoting";
    if (!(crowded && quoting)) {
      ctx.font = `17px ${SANS}`;
      ctx.fillStyle = SOFT;
      const notes = [];
      if (!priced) notes.push("This shop keeps its price for its own checkout: pinch a size to read it there.");
      else if (p.shipping) notes.push(`+ ${money(p.shipping, p.currency)} shipping`);
      else notes.push(p.match ? "Price from the shop's page" : "Free shipping");
      if (priced && p.sizes_known === false) notes.push("Sizes weren't listed: the shop confirms yours at checkout.");
      wrap(ctx, notes.join(" · "), 60, priceY + 30, 480, 23, crowded ? 1 : 2);
    }

    if (quoting) {
      this.drawBusy(time, `Checking size ${this.size} with the store…`, 672);
    } else {
      if (!crowded) {
        ctx.textAlign = "center";
        caps(ctx, "Pinch a size to see your total", CW / 2, 640, { size: 13, track: 3, color: SOFT });
      }
      // The mirror: the garment on you, live, and an AI fitting photo.
      this.button("tryon", CW / 2 - 190, 664, 380, 64, "Try it on in the mirror");
    }
  }

  drawBusy(time, text, y = 440) {
    const ctx = this.ctx;
    spinner(ctx, CW / 2, y - 52, time, 26);
    ctx.textAlign = "center";
    ctx.fillStyle = INK;
    ctx.font = `21px ${SANS}`;
    ctx.fillText(text, CW / 2, y + 12);
    const secs = Math.floor((performance.now() - this.busySince) / 1000);
    if (secs >= 3) {
      ctx.fillStyle = SOFT;
      ctx.font = `16px ${SANS}`;
      ctx.fillText(`${secs} s · nothing is ordered until you confirm`, CW / 2, y + 40);
    }
  }

  drawReview() {
    const ctx = this.ctx;
    const q = this.quote;
    ctx.textAlign = "left";
    caps(ctx, `Your order · size ${q.size}`, 60, 322, { size: 14, track: 4, color: INK, weight: 600 });
    let y = 366;
    ctx.font = `20px ${SANS}`;
    for (const l of q.lines) {
      ctx.fillStyle = INK;
      ctx.textAlign = "left";
      const name = l.quantity > 1 ? `${l.name} × ${l.quantity}` : l.name;
      const yEnd = wrap(ctx, name, 60, y, 330, 26, 2);
      ctx.textAlign = "right";
      ctx.fillText(money(l.line_total, q.currency), CW - 60, y);
      y = yEnd + 4;
    }
    ctx.font = `18px ${SANS}`;
    const row = (label, value) => {
      ctx.fillStyle = SOFT;
      ctx.textAlign = "left";
      ctx.fillText(label, 60, y);
      ctx.textAlign = "right";
      ctx.fillText(value, CW - 60, y);
      y += 30;
    };
    row("Shipping", q.shipping ? money(q.shipping, q.currency) : "Free");
    if (q.tax) row("Tax", money(q.tax, q.currency));
    ctx.strokeStyle = HAIR;
    ctx.beginPath();
    ctx.moveTo(60, y - 8);
    ctx.lineTo(CW - 60, y - 8);
    ctx.stroke();
    y += 22;
    ctx.fillStyle = INK;
    ctx.textAlign = "left";
    ctx.font = `32px ${SERIF}`;
    ctx.fillText("Total", 60, y + 12);
    ctx.textAlign = "right";
    ctx.fillText(money(q.total, q.currency), CW - 60, y + 12);
    const notes = [];
    if (q.store_host) {
      const mins = Math.max(0, Math.round((Date.now() - Date.parse(q.store_checked_at)) / 60000));
      notes.push(`Total from ${q.store_host}'s own checkout, ${mins < 1 ? "just now" : `${mins} min ago`}.`);
    }
    if (!q.final) notes.push("The store says it may still change.");
    if (this.checkout?.mode === "practice") notes.push("Practice store: its stand-in item is quoted, and nothing is charged.");
    if (this.checkout?.mode === "store") notes.push("Confirm places a practice order: nothing is charged.");
    ctx.textAlign = "center";
    ctx.fillStyle = SOFT;
    ctx.font = `15.5px ${SANS}`;
    wrap(ctx, notes.join(" "), CW / 2, Math.max(y + 58, 570), 470, 22, 3);
    this.button("change", 60, 660, 200, 72, "Change size");
    this.button("confirm", 280, 660, 260, 72, `Confirm ${money(q.total, q.currency)}`, { primary: true });
  }

  drawResult() {
    const ctx = this.ctx;
    const r = this.result;
    const icon = (color, glyph) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(CW / 2, 366, 36, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = `600 38px ${SANS}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(glyph, CW / 2, 368);
      ctx.restore();
    };
    const title = (t, color) => {
      ctx.textAlign = "center";
      ctx.fillStyle = color;
      ctx.font = `36px ${SERIF}`;
      ctx.fillText(t, CW / 2, 456);
    };
    const body = (t) => {
      ctx.textAlign = "center";
      ctx.fillStyle = INK;
      ctx.font = `19px ${SANS}`;
      wrap(ctx, t, CW / 2, 496, 460, 27, 5);
    };

    switch (r.status) {
      case "confirmed": {
        icon(GOOD, "✓");
        title(r.order.practice ? "Ordered (practice)" : "Ordered", GOOD);
        const o = r.order;
        body(
          o.practice
            ? `Practice order ${o.number} · ${o.total_text || money(o.total, o.currency)}. Nothing was charged.`
            : `Order ${o.number} · ${o.total_text || money(o.total, o.currency)}. The confirmation goes to your email.`,
        );
        this.button("done", 190, 660, 220, 72, "Done", { primary: true });
        break;
      }
      case "sold_out":
        icon(WARN, "!");
        title("Sold out", WARN);
        body(r.message);
        this.button("change", 150, 660, 300, 72, "Choose another size", { primary: true });
        break;
      case "declined":
        icon(BAD, "×");
        title("Card declined", BAD);
        body(r.message);
        this.button("change", 60, 660, 200, 72, "Change size");
        this.button("retry_order", 280, 660, 260, 72, "Try again", { primary: true });
        break;
      case "price_changed":
        icon(WARN, "!");
        title("Price changed", WARN);
        body(r.message);
        this.button("retry_quote", 150, 660, 300, 72, "See the new total", { primary: true });
        break;
      case "unknown":
        icon(WARN, "?");
        title("Check before ordering again", WARN);
        body(r.message);
        this.button("done", 190, 660, 220, 72, "Done", { primary: true });
        break;
      default: {
        icon(BAD, "×");
        title(r.code === "offline" ? "No connection" : "Couldn't check out", BAD);
        body(r.message || "Nothing was ordered.");
        const retry = r.stage === "order" ? "retry_order" : "retry_quote";
        if (r.code === "quote_expired") {
          this.button("retry_quote", 150, 660, 300, 72, "Check the price again", { primary: true });
        } else {
          this.button("change", 60, 660, 200, 72, "Back");
          this.button(retry, 280, 660, 260, 72, "Try again", { primary: true, enabled: !!r.retryable });
        }
      }
    }
  }
}
