// Calls the demo backend (demo/ in this repo) from the Lens. Same contract
// as demo/web/js/api.js:
//   GET  /api/catalog                                    -> {dresses, things, checkout}
//   POST /api/quote  {dress, size, idempotency_key}      -> Outcome
//   POST /api/order  {quote_id, idempotency_key, scenario?} -> Outcome
//   POST /api/tryon  {dress, photo}                      -> TryOnResult
//   POST /api/identify {photo, focus}                    -> IdentifyResult
//   GET  /api/image/{id}                                 -> a found product's photo
// Outcome.status is one of quoted | confirmed | sold_out | declined |
// price_changed | unknown | failed. Only "confirmed" means bought; "unknown"
// means an order may exist and must never be retried automatically.
//
// The backend must be served over HTTPS for a publishable Lens (plain HTTP
// needs Experimental APIs). The API key for Ophelia stays on the backend.
//
// Fetch usage follows specs-devs/samples Fetch/Assets/Scripts/FetchCatFacts.ts
// and AI Music Gen/Assets/Scripts/MusicGenerator.ts. Runs in SPECS 27 Preview
// (Lens Studio 5.25.0) against the demo backend through an HTTPS tunnel.

export interface Line {
  name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface Quote {
  id: string;
  dress: string;
  size: string;
  lines: Line[];
  subtotal: number;
  shipping: number;
  tax: number;
  total: number;
  currency: string;
  total_text: string;
  final: boolean;
  // Set when the total came from a real store's own checkout.
  store_host?: string;
  store_checked_at?: string;
}

export interface Order {
  number: string;
  total: number;
  currency: string;
  total_text: string;
  // Placed on Ophelia's practice shop: nothing bought, nothing charged.
  practice?: boolean;
}

export interface Outcome {
  status: string;
  code?: string;
  message?: string;
  retryable?: boolean;
  quote?: Quote;
  order?: Order;
}

export interface Product {
  id: string;
  name: string;
  colour: string;
  maker: string;
  store: string;
  description: string;
  price: number;
  shipping: number;
  // The store prices shipping at its own checkout.
  shipping_varies?: boolean;
  currency: string;
  sizes: { label: string; available: boolean }[];
  // False for the catalog's things (a house, not a dress): nothing to try on.
  worn?: boolean;
}

// POST /api/tryon: "done" carries image (a data URI); "unavailable" (no
// FASHN key on the server) and "failed" carry a message for the wearer.
export interface TryOnResult {
  status: string;
  image?: string;
  code?: string;
  message?: string;
  retryable?: boolean;
}

// One product POST /api/identify found for sale. Its id works wherever a
// dress id does (quote, order, try-on) for the next two hours.
export interface FoundItem extends Product {
  // "exact": a shop page shows this very picture; "similar": a look-alike.
  match: string;
  sizes_known: boolean;
  // False for a shop that turned the server away: its price shows only at
  // its own checkout.
  price_known: boolean;
}

// "found" carries items, best first. "none" carries Google's guess at what
// it is. "unavailable" (no Google key on the server) and "failed" carry a
// message for the wearer.
export interface IdentifyResult {
  status: string;
  items?: FoundItem[];
  guess?: string;
  kind?: string;
  code?: string;
  message?: string;
  retryable?: boolean;
}

// The part of a photo to look at, as fractions of it: centre and size.
export interface Focus {
  x: number;
  y: number;
  w: number;
  h: number;
}

const NO_CONNECTION: Outcome = {
  status: "failed",
  retryable: true,
  code: "offline",
  message: "No connection to checkout. Nothing was ordered.",
};

function newKey(): string {
  let rand = "";
  for (let i = 0; i < 16; i++) rand += Math.floor(Math.random() * 16).toString(16);
  return `${Date.now().toString(36)}-${rand}`;
}

@component
export class CheckoutClient extends BaseScriptComponent {
  @input
  @hint("HTTPS origin of the demo backend, no trailing slash")
  baseUrl: string = "https://example.trycloudflare.com";

  private internetModule: InternetModule = require("LensStudio:InternetModule");
  private remoteMedia: RemoteMediaModule = require("LensStudio:RemoteMediaModule");

  // The dresses on the walls and the other things painted there, by id.
  async catalog(): Promise<{ [id: string]: Product } | null> {
    try {
      const response = await this.internetModule.fetch(`${this.baseUrl}/api/catalog`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        print(`CheckoutClient: GET /api/catalog HTTP ${response.status}`);
        return null;
      }
      const data = JSON.parse(await response.text());
      const byId: { [id: string]: Product } = {};
      for (const d of data.dresses as Product[]) byId[d.id] = d;
      for (const t of (data.things || []) as Product[]) {
        t.worn = false;
        byId[t.id] = t;
      }
      return byId;
    } catch (e) {
      print(`CheckoutClient: GET /api/catalog failed: ${e}`);
      return null;
    }
  }

  quote(dress: string, size: string): Promise<Outcome> {
    return this.post("/api/quote", { dress: dress, size: size, idempotency_key: newKey() });
  }

  // The mirror's AI fitting: a photo (data URI) of the wearer and a dress
  // id; answers {status: done, image} or {status, message}. See
  // demo/README.md "Try it on".
  async tryOn(dress: string, photo: string): Promise<TryOnResult> {
    try {
      const response = await this.internetModule.fetch(`${this.baseUrl}/api/tryon`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dress: dress, photo: photo }),
      });
      const data = JSON.parse(await response.text()) as TryOnResult;
      if (typeof data.status === "string") return data;
      return { status: "failed", message: `The fitting sent an unreadable answer (HTTP ${response.status}).` };
    } catch (e) {
      print(`CheckoutClient: POST /api/tryon failed: ${e}`);
      return { status: "failed", code: "offline", message: "No connection to the fitting service." };
    }
  }

  // What is this, and where is it sold? `photo` is a camera frame (a data
  // URI) and `focus` the part of it to look at: the box Gemini drew round
  // the thing, or the middle of the frame. The backend crops to it, asks
  // Google Vision and reads the shop pages. A look-up takes up to 14 s.
  async identify(photo: string, focus: Focus): Promise<IdentifyResult> {
    try {
      const response = await this.internetModule.fetch(`${this.baseUrl}/api/identify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photo: photo, focus: focus }),
      });
      const data = JSON.parse(await response.text()) as IdentifyResult;
      if (typeof data.status === "string") return data;
      return { status: "failed", message: `Recognition sent an unreadable answer (HTTP ${response.status}).` };
    } catch (e) {
      print(`CheckoutClient: POST /api/identify failed: ${e}`);
      return { status: "failed", code: "offline", retryable: true, message: "No connection to recognition." };
    }
  }

  // A found product's own photo, fetched through the backend because shops
  // don't let another site load their pictures. Null if it can't be had.
  productImage(id: string): Promise<Texture | null> {
    return new Promise((resolve) => {
      try {
        const resource = this.internetModule.makeResourceFromUrl(`${this.baseUrl}/api/image/${encodeURIComponent(id)}`);
        this.remoteMedia.loadResourceAsImageTexture(
          resource,
          (texture) => resolve(texture),
          (error) => {
            print(`CheckoutClient: GET /api/image/${id} failed: ${error}`);
            resolve(null);
          },
        );
      } catch (e) {
        print(`CheckoutClient: GET /api/image/${id} failed: ${e}`);
        resolve(null);
      }
    });
  }

  async order(quoteId: string, scenario: string = ""): Promise<Outcome> {
    const body: { [k: string]: string } = { quote_id: quoteId, idempotency_key: newKey() };
    if (scenario) body.scenario = scenario;
    const first = await this.post("/api/order", body);
    if (first.code !== "offline") return first;
    // The order may have reached the backend, which keeps placing it. The
    // same key returns that attempt's answer instead of ordering twice.
    const second = await this.post("/api/order", body);
    if (second.code !== "offline") return second;
    return {
      status: "unknown",
      code: "network",
      message: "Lost the connection while placing the order. It may have gone through. Check before ordering again.",
    };
  }

  private async post(path: string, body: object): Promise<Outcome> {
    try {
      const response = await this.internetModule.fetch(`${this.baseUrl}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const text = await response.text();
      try {
        const data = JSON.parse(text) as Outcome;
        if (typeof data.status === "string") return data;
      } catch {
        // fall through
      }
      return { status: "failed", retryable: true, code: `http_${response.status}`, message: "Checkout sent an unreadable answer. Nothing was ordered." };
    } catch (e) {
      print(`CheckoutClient: POST ${path} failed: ${e}`);
      return NO_CONNECTION;
    }
  }
}
