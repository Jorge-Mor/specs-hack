// Calls the demo backend. The Lens uses the same calls:
//   GET  /api/catalog
//   POST /api/identify {photo, cutout?}
//   POST /api/quote    {dress, size, idempotency_key}
//   POST /api/order    {quote_id, idempotency_key, scenario?}
//   POST /api/tryon    {dress | garment, photo}

// One key per attempt; a network retry of the same attempt reuses it.
// (crypto.randomUUID is missing on plain-http LAN origins.)
function newKey() {
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
  return `${Date.now().toString(36)}-${rand}`;
}

async function post(path, body, timeoutMs) {
  const ctrl = new AbortController();
  const timer = timeoutMs ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => null);
    if (!data || typeof data.status !== "string") {
      return { status: "failed", retryable: true, code: `http_${res.status}`, message: "The checkout service sent an unreadable answer. Nothing was ordered." };
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

const noConnection = {
  status: "failed",
  retryable: true,
  code: "offline",
  message: "No connection to checkout. Nothing was ordered.",
};

export async function fetchCatalog() {
  const res = await fetch("/api/catalog");
  if (!res.ok) throw new Error(`GET /api/catalog: HTTP ${res.status}`);
  return res.json();
}

// `offline` is a client-side rehearsal scenario: the request never leaves.
export async function quote(dress, size, scenario) {
  if (scenario === "offline") return noConnection;
  try {
    // Real store drives take about a minute to reach the payment step.
    return await post("/api/quote", { dress, size, idempotency_key: newKey() }, 5 * 60_000);
  } catch {
    return noConnection;
  }
}

// What is this, and where is it sold? photo: the camera's crop around the
// garment; cutout: the garment alone on white (both JPEG data URIs).
// → {status: "found", items, guess, kind} | {status: "none", guess, …} |
//   {status: "unavailable" | "failed", message, …}
export async function identify(photo, cutout) {
  try {
    return await post("/api/identify", { photo, cutout }, 40_000);
  } catch {
    return { status: "failed", code: "offline", retryable: true, message: "No connection to the look-up service." };
  }
}

// A found product's photo, served by the demo server so it can be drawn
// onto the label (shops rarely let other pages read their images).
export const productImage = (id) => `/api/image/${encodeURIComponent(id)}`;

// The mirror's AI fitting: one photo of the wearer (data URI) and what to
// put on them: {dress: id} for a catalog or found product, or {garment:
// data URI} for a cut-out nobody could find online. FASHN usually answers
// in 10 to 15 s.
export async function tryOn(what, photo) {
  try {
    return await post("/api/tryon", { ...what, photo }, 120_000);
  } catch {
    return { status: "failed", code: "offline", message: "No connection to the fitting service." };
  }
}

export async function order(quoteId, scenario) {
  if (scenario === "offline") return noConnection;
  const body = { quote_id: quoteId, idempotency_key: newKey() };
  if (scenario) body.scenario = scenario;
  try {
    return await post("/api/order", body);
  } catch {
    // The order may have reached the server, which keeps placing it. The
    // same key returns that attempt's answer instead of ordering twice.
    await new Promise((r) => setTimeout(r, 1500));
    try {
      return await post("/api/order", body);
    } catch {
      return {
        status: "unknown",
        code: "network",
        message: "Lost the connection while placing the order. It may have gone through. Check for a confirmation before ordering again.",
      };
    }
  }
}
