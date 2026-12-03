// One look for everything drawn onto a canvas in the room: the label, the
// mirror's bar, the captions under the photographs. A garment's swing tag:
// ivory card, black type, one oxblood accent. Ivory, not dark, because an
// additive display shows dark as see-through.

export const PAPER = "#f5f0e6";
export const INK = "#1b1917";
export const SOFT = "#6f695f";
export const FAINT = "#a9a296";
export const HAIR = "rgba(27,25,23,0.14)";
export const ACCENT = "#8c2a1c";
export const GOOD = "#2f6b45";
export const WARN = "#99610a";
export const BAD = "#a32a1e";
export const SERIF = "Didot, 'Bodoni 72', 'Hoefler Text', Georgia, serif";
export const SANS = "'Avenir Next', 'Helvetica Neue', Helvetica, Arial, sans-serif";

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A sheet of card stock filling w × h, with rounded corners (the canvas
// stays transparent outside them), a faint grain and a hairline inside the
// edge.
export function paper(ctx, w, h, radius = 22) {
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, radius);
  ctx.clip();
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#f8f4eb");
  g.addColorStop(1, "#efe9dd");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const r = rng(11);
  for (let i = 0; i < (w * h) / 260; i++) {
    ctx.fillStyle = r() < 0.5 ? "rgba(255,255,255,0.35)" : "rgba(90,70,40,0.05)";
    ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1);
  }
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = HAIR;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(10, 10, w - 20, h - 20, Math.max(2, radius - 8));
  ctx.stroke();
  ctx.restore();
}

// Tracked capitals: the small print on a label.
export function caps(ctx, text, x, y, { size = 15, color = SOFT, track = 3, weight = 500, align = ctx.textAlign, maxW } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${SANS}`;
  ctx.letterSpacing = `${track}px`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  const t = String(text).toUpperCase();
  // Tracking adds space after the last letter too; nudge centred and
  // right-aligned text back by it.
  const dx = align === "center" ? track / 2 : align === "right" ? track : 0;
  if (maxW) ctx.fillText(t, x + dx, y, maxW);
  else ctx.fillText(t, x + dx, y);
  ctx.restore();
}

// Draws text wrapped to maxW, at most maxLines lines (the last one ends in
// an ellipsis when cut). Returns the y of the line after the last.
export function wrap(ctx, text, x, y, maxW, lineH, maxLines = 99) {
  const words = String(text ?? "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last.trimEnd()}…`;
  }
  for (const l of lines) {
    ctx.fillText(l, x, y);
    y += lineH;
  }
  return y;
}

// The largest font size (≤ size, ≥ min) at which text fits maxW; sets it.
export function fit(ctx, text, maxW, size, font, min = 18) {
  let s = size;
  for (;;) {
    ctx.font = font(s);
    if (s <= min || ctx.measureText(text).width <= maxW) return s;
    s -= 2;
  }
}

// A pill button. Returns nothing: the caller records the hit area.
export function pill(ctx, x, y, w, h, label, { primary = false, enabled = true, hover = false, size = 22 } = {}) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  if (primary) {
    ctx.fillStyle = enabled ? (hover ? "#3a352f" : INK) : "#c9c2b4";
    ctx.fill();
    ctx.fillStyle = enabled ? PAPER : "#f1ece2";
  } else {
    ctx.fillStyle = hover && enabled ? "rgba(27,25,23,0.08)" : "rgba(27,25,23,0)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = enabled ? INK : FAINT;
    ctx.stroke();
    ctx.fillStyle = enabled ? INK : FAINT;
  }
  ctx.font = `600 ${size}px ${SANS}`;
  ctx.letterSpacing = "0.6px";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + w / 2, y + h / 2 + 1, w - 28);
  ctx.restore();
}

export function spinner(ctx, cx, cy, time, r = 30, color = INK) {
  ctx.save();
  ctx.lineWidth = 4;
  ctx.strokeStyle = HAIR;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(cx, cy, r, time * 4, time * 4 + 1.5);
  ctx.stroke();
  ctx.restore();
}

export function money(amount, currency) {
  try {
    return new Intl.NumberFormat("en-BE", { style: "currency", currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}
