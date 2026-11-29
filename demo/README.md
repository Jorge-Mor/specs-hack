# Browser rehearsal and checkout backend

This is the dress interaction from the [README](../README.md), running in a browser, plus the small backend the Lens will call. The mouse stands in for the pinch ray: press, drag, release.

```sh
cd demo
go run .            # http://localhost:8026, offline fixture checkout
```

Go 1.24 or newer is required, with no other dependencies. Three.js is vendored under `web/vendor/`, so the demo works without a network.

## What happens

1. **Pull the hem.** Hovering lights the hem. Dragging curls the brushstroke off the canvas while its top stays glued. Let go early and it settles back. Pull about 20 cm and it tears free, leaving bare linen and the underdrawing ("Ceci n'est pas une robe.") where it was.
2. **The garment.** It flies out and inflates into a 3D dress hanging about 1.6 m away. The painting was its orthographic front view, so the flat stroke and the dress share every vertex.
3. **The back.** Drag the dress to turn it. Nothing on screen mentions the back. The first time it faces you, the eleven pearl buttons glint, a chime plays, and the sewn-in label starts to breathe.
4. **The label.** Pinch it and it turns over beside the dress. Choose a size and the server rehearses the order to get the store's total. Review the lines and the total, then press **Confirm**. That press is the only thing that orders.

**Reset** (or `R`) puts the dress back in the painting.

## Checkout modes

| Mode | Command | What it does |
| --- | --- | --- |
| Fixture (default) | `go run .` | Fully offline. Uses the product in `product.json`, where M is sold out. |
| Ophelia practice | `CHECKOUT=practice OPHELIA_API_KEY=oph_test_… go run .` | Real Ophelia v3 calls against `opheliapractice.com/shop`: `begin` for the total, then `commit` with a test card. Nothing is bought or charged. The practice shop has no dress, so its *Practice Day Pack* stands in, and the review screen says so. |

`OPHELIA_PRACTICE_TIMING` takes `fast` (default, about 6–8 s per step), `live` (real-drive timing: about 1 minute to reach the total, 75 s to order) or `instant`. The server refuses any `OPHELIA_PRODUCT_URL` outside `opheliapractice.com`. A real store needs a deliberate code change, because a commit there buys for real and v3 can't cancel it.

To serve the glasses or a phone on the same network, add `HOST=0.0.0.0`. The Lens needs HTTPS; see [lens/README.md](../lens/README.md#the-backend-from-the-glasses).

## Rehearse failure on purpose

**Lab** (`L`) → *Checkout outcome* picks what the next order does:

| Fixture | Practice | Label shows |
| --- | --- | --- |
| Size sells out before confirm | — | Sold out, choose another size |
| Card declined | test card `4000…0002` | Declined, try again |
| Store lost after the order press | test card `4000…0119` | "Check before ordering again", with no retry |
| Store unreachable | bot wall scenario | Nothing ordered, try again |
| Network down (client side) | same | No connection, nothing ordered |

The server enforces the dangerous part as well. After an order comes back `unknown` or `confirmed`, every later attempt against that quote returns the same answer and never reaches the store again. The ceiling sent to Ophelia (`max_total`) is the total the wearer reviewed, and it's kept on the server, never taken from the client.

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

`Outcome.status` is `quoted | confirmed | sold_out | declined | price_changed | unknown | failed`, plus `code`, `message` and `retryable`. Only `confirmed` means bought. `unknown` means an order may exist: show the message and don't retry. Send one idempotency key per attempt, and reuse it only to retry the same attempt after a network error. Quotes expire after 15 minutes.

## Files

| Path | What |
| --- | --- |
| `main.go`, `server.go` | Config, routes, the quote store and order replay, the rehearsal log |
| `checkout.go` | Outcome types and the offline fixture |
| `ophelia.go` | Ophelia v3 client and the mapping from its answers to outcomes ([docs](https://www.opheliaos.com/docs.md) §36–§44) |
| `checkout_test.go` | The edges that matter: never retry `unknown`, never send a sold-out size, and replay by key |
| `product.json` | The garment the label shows |
| `web/js/shape.js` | Dress geometry, the source of `lens/Scripts/DressShape.ts` |
| `web/js/art.js` | Procedural portrait, fabric, label and plaque. `web/export.html` saves them as PNGs. |
| `web/js/main.js`, `dress.js`, `label.js` | Scene and interaction, the dress mesh, and the label checkout |
