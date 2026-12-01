// The sewn-in label, turned over: size, price, review and an explicit
// confirmation. Grabbing the dress or opening the label never orders; only
// the Confirm button does.
import * as THREE from "three";
import * as api from "./api.js";
import { weave, tagTexture } from "./art.js";

const CW = 600;
const CH = 800;
export const PANEL_SIZE = { w: 0.36, h: 0.48 };

const GOLD = "#e9c46a";
const CREAM = "#f4ead5";
const MUTED = "#a39e92";
const OK = "#9be38f";
const WARN = "#ffc857";
const BAD = "#ff8f7d";
const SERIF = "Didot, 'Bodoni 72', Georgia, serif";
const SANS = "'Avenir Next', 'Helvetica Neue', Helvetica, sans-serif";

function money(amount, currency) {
  try {
    return new Intl.NumberFormat("en-BE", { style: "currency", currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

function wrap(ctx, text, x, y, maxW, lineH) {
  const words = String(text).split(/\s+/);
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y);
      y += lineH;
      line = w;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, y);
  return y + lineH;
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class LabelPanel {
  // getScenario(): current rehearsal scenario id ("" = normal).
  // onEvent(type, data): rehearsal log; every event names the dress.
  // onTryOn(dress): the wearer asked for the mirror.
  constructor({ getScenario, onEvent, onTryOn, sound }) {
    this.getScenario = getScenario;
    this.onEvent = (type, data) => onEvent(type, { dress: this.product?.id, ...data });
    this.onTryOn = onTryOn;
    this.sound = sound;
    this.product = null; // the catalog entry of the dress whose label is open
    this.checkout = null;
    this.productError = null;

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
    this.front = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false }));
    this.front.name = "label-panel-front";
    const backTex = new THREE.CanvasTexture(tagTexture());
    backTex.colorSpace = THREE.SRGBColorSpace;
    this.back = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: backTex, toneMapped: false }));
    this.back.rotation.y = Math.PI;
    this.group.add(this.front, this.back);
    this.group.visible = false;

    this.anim = null; // {t, dir, from: {pos, quat, scale}, to: {pos, quat}}
    this.buttons = [];
    this.hoverId = null;
    this.reset();
  }

  // data: GET /api/catalog. The dress on show is set by open().
  setCatalog(data, error) {
    this.checkout = data?.checkout ?? null;
    this.productError = error ?? null;
    this.dirty = true;
  }

  reset() {
    this.seq = (this.seq ?? 0) + 1; // answers to earlier requests are dropped
    this.product = null;
    this.state = "sizes";
    this.size = null;
    this.quote = null;
    this.result = null;
    this.soldOut = new Set();
    this.busySince = 0;
    this.group.visible = false;
    this.anim = null;
    this.dirty = true;
  }

  get isOpen() {
    return this.group.visible && (!this.anim || this.anim.dir > 0);
  }

  // dress: catalog entry. from: world pose of the tag. to: world pose
  // beside the garment. Another dress's label starts over at its sizes.
  open(dress, from, to) {
    if (dress !== this.product) {
      this.product = dress;
      this.seq++; // drop answers still on their way for the previous dress
      this.state = "sizes";
      this.size = null;
      this.quote = null;
      this.result = null;
      this.soldOut = new Set();
    } else if (this.state === "result" && this.result?.status !== "unknown" && this.result?.status !== "confirmed") {
      this.state = "sizes";
    }
    this.group.visible = true;
    this.anim = { t: 0, dir: 1, from, to };
    this.dirty = true;
    this.onEvent("label_opened");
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
      // Starts showing the woven brand side, turns over to the size side.
      const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI * (1 - e));
      this.group.quaternion.copy(a.to.quat).multiply(flip);
      this.group.scale.setScalar(THREE.MathUtils.lerp(a.from.scale, 1, e));
      if (a.dir < 0 && a.t === 0) {
        this.group.visible = false;
        this.anim = null;
      }
    }
    if (this.state === "quoting" || this.state === "placing") this.dirty = true;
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
      this.onTryOn(this.product);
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
    if (seq !== this.seq) return; // reset, or another dress, meanwhile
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

  button(id, x, y, w, h, label, { primary = false, enabled = true } = {}) {
    const ctx = this.ctx;
    const hover = this.hoverId === id && enabled;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    if (primary) {
      ctx.fillStyle = enabled ? (hover ? "#f6d98c" : GOLD) : "#5a5444";
      ctx.fill();
      ctx.fillStyle = "#14161f";
    } else {
      ctx.fillStyle = hover ? "rgba(233,196,106,0.18)" : "rgba(255,255,255,0.04)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = enabled ? GOLD : "#5a5444";
      ctx.stroke();
      ctx.fillStyle = enabled ? CREAM : MUTED;
    }
    ctx.font = `600 26px ${SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    ctx.restore();
    this.buttons.push({ id, x, y, w, h, enabled });
  }

  spinner(cx, cy, time) {
    const ctx = this.ctx;
    ctx.save();
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(233,196,106,0.25)";
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = GOLD;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx, cy, 34, time * 4, time * 4 + 1.6);
    ctx.stroke();
    ctx.restore();
  }

  draw(time) {
    const ctx = this.ctx;
    this.buttons = [];
    weave(ctx, CW, CH);
    ctx.textBaseline = "alphabetic";

    // Header: the maker's name, woven, and where the dress is sold.
    ctx.textAlign = "center";
    ctx.fillStyle = GOLD;
    ctx.font = `600 30px ${SERIF}`;
    ctx.fillText((this.product?.maker ?? "").toUpperCase(), CW / 2, 84);
    ctx.font = `16px ${SANS}`;
    ctx.fillStyle = CREAM;
    ctx.fillText((this.product?.store ?? "").toUpperCase(), CW / 2, 112);
    this.button("close", CW - 78, 30, 48, 48, "×");

    if (!this.product) {
      ctx.fillStyle = BAD;
      ctx.font = `24px ${SANS}`;
      wrap(ctx, this.productError ? "The shop isn't reachable. Start the demo server and reset." : "Loading…", CW / 2, 300, 480, 32);
      return;
    }
    const p = this.product;
    ctx.fillStyle = CREAM;
    ctx.font = `italic 36px ${SERIF}`;
    ctx.fillText(p.name, CW / 2, 172);
    ctx.font = `19px ${SANS}`;
    ctx.fillStyle = MUTED;
    wrap(ctx, p.description, CW / 2, 206, 500, 26);
    ctx.strokeStyle = "rgba(233,196,106,0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(60, 262);
    ctx.lineTo(CW - 60, 262);
    ctx.stroke();

    const s = this.state;
    if (s === "sizes" || s === "quoting") this.drawSizes(time);
    else if (s === "review") this.drawReview();
    else if (s === "placing") this.drawBusy(time, "Placing the order with the store…");
    else if (s === "result") this.drawResult();

    ctx.textAlign = "center";
    ctx.font = `15px ${SANS}`;
    ctx.fillStyle = "rgba(244,234,213,0.45)";
    ctx.fillText(this.checkout ? this.checkout.label : "", CW / 2, CH - 34);
  }

  drawSizes(time) {
    const ctx = this.ctx;
    const p = this.product;
    ctx.textAlign = "left";
    ctx.fillStyle = GOLD;
    ctx.font = `600 18px ${SANS}`;
    ctx.fillText("S I Z E", 60, 306);
    const n = p.sizes.length;
    const gap = 18;
    const w = Math.min(112, (CW - 120 - gap * (n - 1)) / n);
    const x0 = (CW - (w * n + gap * (n - 1))) / 2;
    p.sizes.forEach((sz, i) => {
      const x = x0 + i * (w + gap);
      const y = 324;
      const out = !sz.available || this.soldOut.has(sz.label);
      const selected = this.size === sz.label;
      const id = `size:${sz.label}`;
      const hover = this.hoverId === id;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, w, 88, 14);
      ctx.fillStyle = selected ? GOLD : hover && !out ? "rgba(233,196,106,0.2)" : "rgba(255,255,255,0.04)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = out ? "#4c483e" : GOLD;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillStyle = selected ? "#14161f" : out ? "#6d685c" : CREAM;
      ctx.font = `600 34px ${SANS}`;
      ctx.fillText(sz.label, x + w / 2, y + (out ? 46 : 56));
      if (out) {
        ctx.font = `14px ${SANS}`;
        ctx.fillText("sold out", x + w / 2, y + 72);
        ctx.strokeStyle = "#6d685c";
        ctx.beginPath();
        ctx.moveTo(x + 10, y + 78);
        ctx.lineTo(x + w - 10, y + 10);
        ctx.stroke();
      }
      ctx.restore();
      this.buttons.push({ id, x, y, w, h: 88, enabled: !out && this.state === "sizes" });
    });

    ctx.textAlign = "left";
    ctx.fillStyle = CREAM;
    ctx.font = `600 48px ${SERIF}`;
    ctx.fillText(money(p.price, p.currency), 60, 500);
    ctx.font = `19px ${SANS}`;
    ctx.fillStyle = MUTED;
    ctx.fillText(p.shipping ? `+ ${money(p.shipping, p.currency)} shipping` : "Free shipping", 60, 532);

    if (this.state === "quoting") {
      this.drawBusy(time, `Checking size ${this.size} with the store…`, 640);
    } else {
      ctx.textAlign = "center";
      ctx.fillStyle = GOLD;
      ctx.font = `21px ${SANS}`;
      ctx.fillText("Pinch a size to see your total.", CW / 2, 640);
      // The mirror: the dress on you, live, and an AI fitting photo.
      this.button("tryon", CW / 2 - 190, 668, 380, 64, "Try it on in the mirror");
    }
  }

  drawBusy(time, text, y = 420) {
    const ctx = this.ctx;
    this.spinner(CW / 2, y - 60, time);
    ctx.textAlign = "center";
    ctx.fillStyle = CREAM;
    ctx.font = `22px ${SANS}`;
    ctx.fillText(text, CW / 2, y + 10);
    const secs = Math.floor((performance.now() - this.busySince) / 1000);
    if (secs >= 3) {
      ctx.fillStyle = MUTED;
      ctx.font = `17px ${SANS}`;
      ctx.fillText(`${secs}s · nothing is ordered until you confirm`, CW / 2, y + 40);
    }
  }

  drawReview() {
    const ctx = this.ctx;
    const q = this.quote;
    ctx.textAlign = "left";
    ctx.fillStyle = GOLD;
    ctx.font = `600 18px ${SANS}`;
    ctx.fillText(`Y O U R   O R D E R  ·  S I Z E  ${q.size}`, 60, 306);
    let y = 350;
    ctx.font = `21px ${SANS}`;
    for (const l of q.lines) {
      ctx.fillStyle = CREAM;
      ctx.textAlign = "left";
      const name = l.quantity > 1 ? `${l.name} × ${l.quantity}` : l.name;
      const yEnd = wrap(ctx, name, 60, y, 330, 26);
      ctx.textAlign = "right";
      ctx.fillText(money(l.line_total, q.currency), CW - 60, y);
      y = yEnd + 4;
    }
    ctx.font = `19px ${SANS}`;
    const row = (label, value) => {
      ctx.fillStyle = MUTED;
      ctx.textAlign = "left";
      ctx.fillText(label, 60, y);
      ctx.textAlign = "right";
      ctx.fillText(value, CW - 60, y);
      y += 30;
    };
    row("Shipping", q.shipping ? money(q.shipping, q.currency) : "Free");
    if (q.tax) row("Tax", money(q.tax, q.currency));
    y += 8;
    ctx.fillStyle = CREAM;
    ctx.textAlign = "left";
    ctx.font = `600 30px ${SERIF}`;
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
    ctx.fillStyle = MUTED;
    ctx.font = `16px ${SANS}`;
    wrap(ctx, notes.join(" "), CW / 2, Math.max(y + 56, 560), 480, 22);
    this.button("change", 60, 650, 200, 84, "Change size");
    this.button("confirm", 280, 650, 260, 84, `Confirm ${money(q.total, q.currency)}`, { primary: true });
  }

  drawResult() {
    const ctx = this.ctx;
    const r = this.result;
    const icon = (color, glyph) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(CW / 2, 352, 40, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = `600 44px ${SANS}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(glyph, CW / 2, 354);
      ctx.restore();
    };
    const title = (t, color) => {
      ctx.textAlign = "center";
      ctx.fillStyle = color;
      ctx.font = `600 38px ${SERIF}`;
      ctx.fillText(t, CW / 2, 446);
    };
    const body = (t) => {
      ctx.textAlign = "center";
      ctx.fillStyle = CREAM;
      ctx.font = `20px ${SANS}`;
      wrap(ctx, t, CW / 2, 490, 470, 28);
    };

    switch (r.status) {
      case "confirmed": {
        icon(OK, "✓");
        title(r.order.practice ? "Ordered (practice)" : "Ordered", OK);
        const o = r.order;
        body(
          o.practice
            ? `Practice order ${o.number} · ${o.total_text || money(o.total, o.currency)}. Nothing was charged.`
            : `Order ${o.number} · ${o.total_text || money(o.total, o.currency)}. The confirmation goes to your email.`,
        );
        this.button("done", 190, 650, 220, 84, "Done", { primary: true });
        break;
      }
      case "sold_out":
        icon(WARN, "!");
        title("Sold out", WARN);
        body(r.message);
        this.button("change", 150, 650, 300, 84, "Choose another size", { primary: true });
        break;
      case "declined":
        icon(BAD, "×");
        title("Card declined", BAD);
        body(r.message);
        this.button("change", 60, 650, 200, 84, "Change size");
        this.button("retry_order", 280, 650, 260, 84, "Try again", { primary: true });
        break;
      case "price_changed":
        icon(WARN, "!");
        title("Price changed", WARN);
        body(r.message);
        this.button("retry_quote", 150, 650, 300, 84, "See the new total", { primary: true });
        break;
      case "unknown":
        icon(WARN, "?");
        title("Check before ordering again", WARN);
        body(r.message);
        this.button("done", 190, 650, 220, 84, "Done", { primary: true });
        break;
      default: {
        icon(BAD, "×");
        title(r.code === "offline" ? "No connection" : "Couldn't check out", BAD);
        body(r.message || "Nothing was ordered.");
        const retry = r.stage === "order" ? "retry_order" : "retry_quote";
        if (r.code === "quote_expired") {
          this.button("retry_quote", 150, 650, 300, 84, "Check the price again", { primary: true });
        } else {
          this.button("change", 60, 650, 200, 84, "Back");
          this.button(retry, 280, 650, 260, 84, "Try again", { primary: true, enabled: !!r.retryable });
        }
      }
    }
  }
}
