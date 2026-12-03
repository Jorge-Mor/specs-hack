// Rehearsal log: what a new wearer did and when, relative to the last reset.
// The success test for the first rehearsal is "a new wearer discovers the
// back on their own", so back_discovered records whether a hint was shown.
const MILESTONES = {
  hem_hover: "Found the hem",
  hem_grab: "Pinched the hem",
  peel_cancel: "Let go before it tore free",
  detached: "Pulled the dress out",
  first_rotate: "Turned the dress",
  hint_shown: "Hint: dress turned by itself",
  back_discovered: "Saw the back",
  label_opened: "Turned over the label",
  size_selected: "Chose a size",
  quote_result: "Store total",
  order_result: "Order",
  identify_result: "Looked it up",
  mirror_opened: "Opened the mirror",
  tryon_result: "Tried it on",
  reset: "Reset",
};

export class Rehearsal {
  constructor(listEl, wearerEl) {
    this.listEl = listEl;
    this.wearerEl = wearerEl;
    this.newSession();
  }

  newSession() {
    this.session = `s-${Date.now().toString(36)}`;
    this.restart();
  }

  restart() {
    this.t0 = performance.now();
    this.seen = new Set();
    this.listEl.replaceChildren();
  }

  // once: only the first occurrence since the last reset is shown/logged.
  log(type, data = {}, { once = false } = {}) {
    if (once && this.seen.has(type)) return;
    this.seen.add(type);
    const t = (performance.now() - this.t0) / 1000;
    const event = { session: this.session, wearer: this.wearerEl.value.trim(), type, t: Number(t.toFixed(2)), ...data };
    fetch("/api/events", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(event) }).catch(() => {});
    if (type === "reset") return;
    const li = document.createElement("li");
    const label = MILESTONES[type] ?? type;
    let detail = "";
    if (type === "back_discovered") detail = data.unprompted ? " · on their own" : " · after the hint";
    if (data.status) detail = ` · ${data.status}${data.seconds ? ` in ${data.seconds.toFixed(1)}s` : ""}`;
    if (type === "size_selected") detail = ` · ${data.size}`;
    const time = document.createElement("span");
    time.className = "t";
    time.textContent = `${t.toFixed(1)}s`;
    const extra = document.createElement("span");
    extra.className = "d";
    extra.textContent = detail;
    li.append(time, ` ${label}`, extra);
    if (type === "back_discovered") li.classList.add(data.unprompted ? "win" : "hinted");
    this.listEl.append(li);
  }
}
