# Browser rehearsal and checkout backend

This is the dress interaction from the [README](../README.md), running in a browser, plus the small backend the Lens will call. The mouse stands in for the pinch ray: press, drag, release.

```sh
cd demo
go run .            # http://localhost:8026, offline fixture checkout
```

Go 1.24 or newer is required, with no other dependencies. Three.js is vendored under `web/vendor/`, so the demo works without a network.

## The dress

**Diane von Furstenberg, Sofia Dress, Signature Red: €615 from [DVF Belgium](https://dvfbelgium.com/en/products/sofia-dress-1)**, the official DVF store with its boutique at Rue du Grand Cerf in Brussels. On November 30, XS and S were in stock and M, L and XL were sold out. `product.json` holds what the label shows.

The 3D garment is built from DVF's own front and back product photos. `tools/dress_from_photos.py` cuts the dress out of each photo with a clothing segmentation model and straightens it. It then writes the textures to `web/textures/` and `lens/Textures/`, and the silhouette to `web/js/dress-profile.js` and `lens/Scripts/DressProfile.ts`. To swap in another dress, edit `product.json` and run:

```sh
python3 -m venv .venv && .venv/bin/pip install -r demo/tools/requirements.txt
.venv/bin/python demo/tools/dress_from_photos.py FRONT_PHOTO_URL BACK_PHOTO_URL
```

Then open `http://localhost:8026/export.html` to redraw the portrait around the new silhouette. The photos must show the dress straight on from the front and straight on from behind, ideally from the same studio set-up.

## What happens

1. **Pull the hem.** Hovering lights the hem. Dragging curls the painted gown off the canvas while its top stays glued. Let go early and it settles back. Pull about 20 cm and it tears free, leaving bare linen and the underdrawing ("Ceci n'est pas une robe.") where it was.
2. **The garment.** It flies out beside the painting and fills out into the real dress, built from DVF's product photos. The painting was its front view, so the painted gown and the garment share every vertex.
3. **The back.** Drag the dress to turn it. Nothing on screen mentions the back. The first time it faces you, a chime plays and the sewn-in label starts to breathe. The back's ruffles wind the other way.
4. **The label.** Pinch it and it turns over beside the dress. Choose a size and the server gets the store's total. Review the lines and the total, then press **Confirm**. That press is the only thing that places an order.

**Reset** (or `R`) puts the dress back in the painting.

## Checkout modes

| Mode | Command | Total from | Order placed on |
| --- | --- | --- | --- |
| Fixture (default) | `go run .` | `product.json` (offline) | Nowhere; offline fixture |
| Store | `CHECKOUT=store OPHELIA_API_KEY=… go run .` | **dvfbelgium.com's own checkout**, via an Ophelia v3 `begin` | Ophelia's practice shop: nothing bought or charged |
| Ophelia practice | `CHECKOUT=practice OPHELIA_API_KEY=… go run .` | Practice shop (its *Practice Day Pack* stands in) | Practice shop |

**Store mode** is the one to demo. Ophelia's browser walks DVF's checkout as far as the payment page and reads the total ("Pay now €615.00"), then stops. It types only a name and the venue's address, no email, phone or card. One read takes about 50 s, so the server reads every in-stock size at start-up and again every `STORE_QUOTE_REFRESH` (default `30m`). It serves each total for `STORE_QUOTE_TTL` (default `45m`), and the label says how long ago it was read. Each read is one real drive on your Ophelia account. The **Confirm** press goes to the practice shop, and the label says "Ordered (practice) … Nothing was charged".

The server can't order on a real store at all: the order URL is hard-wired to `opheliapractice.com`, and a test checks this. A real purchase needs a deliberate code change, because a v3 `commit` buys for real and v3 can't cancel it.

`OPHELIA_PRACTICE_TIMING` sets how fast the practice shop answers: `fast` (default, about 6–8 s per step), `live` (real-drive timing) or `instant`.

To serve the glasses or a phone on the same network, add `HOST=0.0.0.0`. The Lens needs HTTPS; see [lens/README.md](../lens/README.md#the-backend-from-the-glasses).

## Rehearse failure on purpose

**Lab** (`L`) → *Checkout outcome* picks what the next order does:

| Fixture | Practice / store | Label shows |
| --- | --- | --- |
| Size sells out before confirm | — | Sold out, choose another size |
| Card declined | test card `4000…0002` | Declined, try again |
| Store lost after the order press | test card `4000…0119` | "Check before ordering again", with no retry |
| Store unreachable | bot wall scenario | Nothing ordered, try again |
| Network down (client side) | same | No connection, nothing ordered |

The server enforces the dangerous part as well. After an order comes back `unknown` or `confirmed`, every later attempt against that quote returns the same answer and never reaches the store again. In practice mode, the ceiling sent to Ophelia (`max_total`) is the total the wearer reviewed, kept on the server and never taken from the client. In store mode, the practice item carries its own $200 ceiling.

## Design lab

- **SPECS optics** (`O`) renders virtual content additively over the real room, the way the glasses mix light. Black is see-through and dark colours fade.
- **Painting: physical print** treats the portrait as real paper on the wall. Only the dress and the label are light.
- **Where the dress was: dark void** shows the patch a physical print needs. Under additive light, the virtual dress over a dark patch stays vivid red. Over the bright print it washes out to pink.

## Rehearsal log

**Rehearsal** (`T`) times each milestone since the last reset: found the hem, pulled it free, turned it, saw the back, opened the label, ordered. "Saw the back" says whether it happened *on their own* or after the optional hint, which turns the dress by itself after 25 s. Every event is appended to `rehearsals.jsonl` (set `REHEARSAL_LOG` to move it). Type the wearer's name before they start, and press **New wearer** between people.

## API (what the Lens calls)

```text
GET  /api/product                                   → {product, checkout: {mode, label, scenarios}}
POST /api/quote  {size, idempotency_key}            → Outcome (status "quoted" carries quote.id)
POST /api/order  {quote_id, idempotency_key, scenario?} → Outcome
```

`Outcome.status` is `quoted | confirmed | sold_out | declined | price_changed | unknown | failed`, plus `code`, `message` and `retryable`. Only `confirmed` means ordered, and `order.practice: true` means nothing was charged. `unknown` means an order may exist: show the message and don't retry. A quote from a real store carries `store_host` and `store_checked_at`. Send one idempotency key per attempt, and reuse it only to retry the same attempt after a network error. Quotes expire after 15 minutes.

## Files

| Path | What |
| --- | --- |
| `main.go`, `server.go` | Config, routes, the quote store and order replay, the rehearsal log |
| `checkout.go` | Outcome types and the offline fixture |
| `ophelia.go` | Ophelia v3 client: store quotes (cached, one drive per size at a time), practice orders, and the mapping from its answers to outcomes ([docs](https://www.opheliaos.com/docs.md) §36–§44) |
| `checkout_test.go` | The edges that matter: never retry `unknown`, never send a sold-out size, replay by key, one store drive per size, never order on a real store |
| `product.json` | The dress the label shows |
| `tools/dress_from_photos.py` | Product photos → dress textures and silhouette |
| `web/js/shape.js`, `dress-profile.js` | Dress geometry, the source of `lens/Scripts/DressShape.ts` and `DressProfile.ts` |
| `web/js/art.js` | Procedural portrait (drawn around the dress cut-out), label and plaque. `web/export.html` saves them as PNGs. |
| `web/js/main.js`, `dress.js`, `label.js` | Scene and interaction, the dress mesh, and the label checkout |
| `web/textures/` | The dress cut out of DVF's product photos |
