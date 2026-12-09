# Browser rehearsal and checkout backend

This is the interaction from the [README](../README.md), running in a browser, plus the small backend the Lens will call. There are two places to pull a garment from. **Look** is the room as your camera sees it: anything worn or hung in view can be pinched and pulled out of the picture. **Gallery** is a hall of seven real dresses, each in its own photograph. The mouse stands in for the pinch: press, drag, release.

```sh
cd demo
go run .            # http://localhost:8026, offline fixture checkout
```

Go 1.24 or newer is required, with no other dependencies. Three.js and MediaPipe's models are vendored under `web/vendor/`. Without a network you can still pull garments, use the live mirror and check out against the offline fixture; recognition, the AI photo and live totals need one.

**Keys and settings** go in `demo/.env`: copy `demo/.env.example` to `demo/.env` and fill in `GOOGLE_VISION_API_KEY` (recognising what the camera sees), `FASHN_API_KEY` (the mirror's AI photo) and `OPHELIA_API_KEY` (live store totals). The server reads it when it starts and logs which names it set, never the values. `.env` is git-ignored, and anything already set in your shell wins over the file.

## Look

The page opens here. **Open the camera** asks the browser for it once; after that the page goes straight to the camera. `http://localhost:8026/?mode=gallery` opens in the gallery instead, and **Look | Gallery** at the top (or `G`) switches between them.

1. **Point.** Move the pointer over something worn or hung in view. The room dims around it and its edge lights up. This runs on the laptop about twelve times a second: MediaPipe's multiclass selfie segmenter (vendored, Apache-2.0) finds everything that is clothing, and `web/js/garment.js` splits that into single pieces by colour, so a white T-shirt ends where the black trousers start.
2. **Pull.** Press on it and drag. The picture freezes with a dark gap where the garment was, and the cut-out peels off. Let go early and it settles back. Pull about 20 cm and it tears free and hangs in front of you, and the picture moves again.
3. **The look-up.** Once it is free, one crop of the garment goes to the server ([Recognition](#recognition)). A caption under the garment says what came back: an exact match, the closest match, or no match.
4. **Turn it, open the label, try it on, order.** These work as in the gallery. The back is plain, in the garment's own colour, because the camera only saw the front. The label shows the shop's photo of what was found, who makes it, its price and its sizes, and **‹ ›** steps through the other matches. With no match you can still try the cut-out on.

The **camera menu** at the top right lists every camera the browser can see, so a phone used as a webcam shows up there. It remembers your choice, and the mirror uses the same camera. **Photo** looks at a picture instead of the camera, and so does dropping an image file anywhere on the page: you can pull a dress out of a screenshot or a lookbook page.

It finds clothing only, not shoes, bags or jewellery. It tells garments apart by colour, so a top and trousers in the same print come out as one piece. The camera stops when you switch to the gallery.

## Recognition

The look-up runs on the server (`identify.go`). It needs a Google Cloud API key with the **Cloud Vision API** enabled, in `demo/.env` as `GOOGLE_VISION_API_KEY`; the server then prints `recognition: Google Vision on`. Without the key, pulling and trying on still work, and the label says recognition is off.

1. **Ask Google.** The crop, and the garment alone on white, go to Vision's Web Detection. It answers like a reverse image search: its best guess at what this is, pages that carry the same picture, and pictures that look alike.
2. **Exact and closest.** A page carrying the same picture is an **exact match**. For the look-alike pictures, the server asks Vision which pages carry those: they are **closest matches**.
3. **Read the shop.** The server reads each page for a product with a name and a price (JSON-LD product data, OpenGraph tags, and Shopify's product file for sizes and stock). A page that is one of the gallery's dresses comes back as that dress. When a shop lists no sizes, the label shows XS to XL and says the shop confirms yours at checkout.
4. **Shops that turn the server away.** Many shops answer a server with a bot check or a rate limit. If the page's address looks like a product page, it still counts, named from Google's listing, and the label says **Price at checkout**: the price can then only come from the shop's own checkout, in `CHECKOUT=store`. The offline checkout answers that it has no price for it.
5. **What comes back.** At most six products, exact matches first. Each is kept on the server for two hours under an id (`f-…`) that `/api/quote`, `/api/order` and `/api/tryon` accept like a gallery dress's id. Orders still only ever go to the practice shop.

On December 2 this ran end to end against a stand-in for Vision and real shop pages. It hasn't run against Google yet, so how often a webcam picture of a garment finds that garment is unknown.

A look-up uses at most 8 Vision units (two pictures, two features each, and up to four look-alikes). The first 1,000 units a month are free; after that it is about 2 cents a look-up ([pricing](https://cloud.google.com/vision/pricing)). A look-up gives up after 14 s and answers with what it has. `GOOGLE_VISION_BASE_URL` points it at another endpoint.

Privacy: the crop goes to Google, and a crop of someone wearing the garment includes them. The server never stores or logs the pictures. It logs one line per look-up: the outcome, Google's guess and how long it took.

## The gallery

A quiet, dark hall with three photographs down each wall and one at the far end, each under its own picture light. Walk with **W A S D** or the arrow keys (**←/→** or **Q/E** turn), and drag empty space to look around. Any photograph within about 5 m can be pinched. One dress is out of its photograph at a time: pulling another sends the first one flying home.

## The dresses

Seven dresses from [DVF Belgium](https://dvfbelgium.com/en/collections/all-dresses), the official Diane von Furstenberg store with its boutique at Rue du Grand Cerf in Brussels. Stock as of November 30:

| Photograph | Dress | Price | In stock |
| --- | --- | --- | --- |
| Far wall | Sofia, Signature Red (ruffled gown) | €615 | XS, S |
| Left, first | Sasha, Plum (V-neck gown, sheer sleeves) | €725 | M, L, XL |
| Right, first | Apollo, Cera Flower Brine (floral maxi, slit) | €975 | XS, S, M |
| Left, second | Abigail Maxi Wrap, Chain Link (the wrap) | €885 | XS–XL |
| Right, second | Sana Two, Paglia Stripe Oxide (striped wrap) | €540 | XS–XL |
| Left, third | Darrius Long Sleeve, Serpente Pink (knee length) | €450 | XS–XL |
| Right, third | Nora, Tavern Stripe Green (sleeveless, scarf) | €790 | XS, S |

`catalog.json` holds what each label shows, in wall order: one entry per dress, with a short `id` slug (`^[a-z0-9-]+$`), its colour, store page `url` and front and back product `photos`. The hall has seven walls; `web/js/gallery.js` sets where they are.

Each 3D garment is built from its own front and back product photos. `tools/dress_from_photos.py` cuts the dress out of each photo with a clothing segmentation model, removes skin the model took for fabric (a leg in a slit), and straightens it along the model's lean. It also keeps the model around the dress (hair, arms, legs, shoes) for the photograph on the wall, where her face is left in shadow. It writes `web/dresses/<id>/` (`front.png`, `back.png`, `painted.png`, `figure.png`, `shape.json`), copies the dress textures to `lens/Textures/<id>/`, and regenerates `lens/Scripts/DressShapes.ts`. The browser no longer uses `painted.png`; the Lens still does. To add or swap a dress, edit `catalog.json` and run:

```sh
python3 -m venv .venv && .venv/bin/pip install -r demo/tools/requirements.txt
.venv/bin/python demo/tools/dress_from_photos.py            # every dress
.venv/bin/python demo/tools/dress_from_photos.py nora       # just one
```

Then open `http://localhost:8026/export.html` to redraw the Lens's wall textures and captions. The photos must show the dress straight on from the front and straight on from behind, ideally from the same studio set-up (DVF's `_A1` and `_A3` shots).

### Things that aren't worn

`catalog.json` also has `things`: products painted in the Lens's pictures that aren't dresses. There is one, the house in the Lens's ninth frame: Mini Keramika's [Brussels House BEL 05](https://ceramicminiatures.com/product/ceramic-miniature-of-original-house-in-brussels-bel-05/), a 17 cm ceramic miniature, €67.25 on December 9. A thing has the same fields as a dress and is quoted and ordered the same way, by its `id`. It can't be tried on, and the browser gallery doesn't hang it. Its shop prices shipping at checkout by weight and country, so it has `shipping_varies: true` and its label says shipping isn't included. Ids are unique across dresses and things.

## What happens in the gallery

1. **Pull the hem.** Hovering lights the hem. Dragging curls the dress off the print while its top stays glued. Let go early and it settles back. Pull about 20 cm and it tears free, leaving bare paper and a line of handwriting ("Ceci n'est pas une robe.") where it was.
2. **The garment.** It flies out beside its photograph, on the side you stand, faces you and fills out into the real dress, built from DVF's product photos. The photograph was its front view, so the flat dress and the garment share every vertex.
3. **The back.** Drag the dress to turn it, or walk around it. Nothing on screen mentions the back. The first time it faces you, a chime plays and the sewn-in label starts to breathe.
4. **The label.** Pinch it and it turns over where you're looking. Choose a size and the server gets the store's total. Review the lines and the total, then press **Confirm**. That press is the only thing that places an order.

**Reset** (or `R`) puts every dress back and you at the entrance. In Look it lets go of the garment you're holding.

## Checkout modes

| Mode | Command | Total from | Order placed on |
| --- | --- | --- | --- |
| Fixture (default) | `go run .` | `catalog.json` (offline) | Nowhere; offline fixture |
| Store | `CHECKOUT=store OPHELIA_API_KEY=… go run .` | **The product's own page** (dvfbelgium.com for the gallery; the shop that was found for a garment from the camera), via an Ophelia v3 `begin` on its checkout | Ophelia's practice shop: nothing bought or charged |
| Ophelia practice | `CHECKOUT=practice OPHELIA_API_KEY=… go run .` | Practice shop (its *Practice Day Pack* stands in) | Practice shop |

**Store mode** is the one to demo. For each dress, Ophelia's browser opens its `url` from `catalog.json`, walks DVF's checkout as far as the payment page and reads the total ("Pay now €725.00"), then stops. Every dress needs a `url` in this mode, or the server won't start. It types only a name and the venue's address, no email, phone or card. One read takes about 50 s, so the server reads every in-stock size of every dress at start-up, two at a time, and again every `STORE_QUOTE_REFRESH` (default `30m`). With the seven dresses that is 25 reads at start-up and 25 more per refresh, each one a real drive on your Ophelia account: use `STORE_WARM=none` while developing, which reads a total only when a wearer picks a size (default `all`), and start with `all` shortly before the demo. It serves each total for `STORE_QUOTE_TTL` (default `45m`), and the label says how long ago it was read. The **Confirm** press goes to the practice shop, and the label says "Ordered (practice) … Nothing was charged".

The server can't order on a real store at all: the order URL is hard-wired to `opheliapractice.com`, and a test checks this. A real purchase needs a deliberate code change, because a v3 `commit` buys for real and v3 can't cancel it.

`OPHELIA_PRACTICE_TIMING` sets how fast the practice shop answers: `fast` (default, about 6–8 s per step), `live` (real-drive timing) or `instant`.

To serve the glasses or a phone on the same network, add `HOST=0.0.0.0`. The Lens needs HTTPS; see [lens/README.md](../lens/README.md#the-backend-from-the-glasses).

## Try it on (the mirror)

On the label's size screen, **Try it on in the mirror** swaps the label for a mirror; closing the mirror brings the label back to pick a size. It has two parts:

- **Live:** the glass shows the camera like a mirror, with the garment pinned to your shoulders and hips as you move. Pose tracking is MediaPipe's Pose Landmarker, vendored in `web/vendor/mediapipe/` (Apache-2.0), so this works offline and nothing leaves the laptop. It's a flat cut-out laid over you, not a fit. The mirror uses the camera chosen in the camera menu, and lets go of it when it closes.
- **Try it on:** one photo of you (cropped 2:3, at most 1296 px tall) and a picture of the garment go to [FASHN](https://docs.fashn.ai)'s virtual try-on (`tryon-v1.6`, balanced mode). For a gallery dress the picture is its on-model front photo from `catalog.json`; for a product found from the camera it is the shop's photo; for a garment nobody could find it is the cut-out itself. FASHN quotes about 8 s; on December 1 the first try-on took 51 s and the next 14 s. The glass then shows FASHN's picture of you wearing it, labelled as an AI preview. On the glasses the same call takes its photo with the SPECS camera, of your reflection in a real mirror ([lens/README.md](../lens/README.md)).

Put the key in `demo/.env` (`FASHN_API_KEY=…`, see above) and restart the server; it prints `mirror: FASHN try-on on`.

Without `FASHN_API_KEY` the live mirror still works, but the AI photo is off: the catalog says `tryon.enabled: false`, the mirror says so, and a try-on answers `unavailable` without calling anyone. `FASHN_BASE_URL` points it at another endpoint (default `https://api.fashn.ai`). Stand so the camera sees you from head to knees; a photo where FASHN finds no body comes back as `no_pose`.

Each try-on that returns a photo costs one FASHN credit, $0.075. Failed ones, such as a photo where FASHN finds no body, cost nothing. The server runs at most two try-ons at a time and answers `busy` to a third, and gives up after 90 s.

Privacy: the wearer's photo goes to FASHN. We ask FASHN for the result inline (`return_base64`), so it keeps the result for 60 minutes instead of 3 days. This server never stores or logs the photo. It logs one line per try-on: the dress, the outcome and how long it took.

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

- **SPECS optics** (`O`) renders virtual content additively over the real room, the way the glasses mix light. Black is see-through and dark colours fade. In Look the real room is the camera's picture: over a bright scene the ivory label washes out, as it would on the glasses.
- **Gallery photographs: physical print** treats each photograph as real paper on the wall. Only the dress and the label are light.
- **Where the dress was: dark void** shows the patch a physical print needs. Under additive light, the virtual dress over a dark patch stays vivid red. Over a bright print it washes out to pink.

## Rehearsal log

**Rehearsal** (`T`) times each milestone since the last reset: found the hem, pulled it free, looked it up, turned it, saw the back, opened the label, ordered. "Saw the back" says whether it happened *on their own* or after the optional hint, which turns the garment by itself after 25 s. Every event is appended to `rehearsals.jsonl` (set `REHEARSAL_LOG` to move it). Type the wearer's name before they start, and press **New wearer** between people.

## API (what the Lens calls)

```text
GET  /api/catalog                                   → {dresses: [...], things: [...], checkout: {mode, label, scenarios}, tryon: {enabled}, identify: {enabled}}
POST /api/identify {photo, cutout? | focus?}        → {status: "found", items: [...], guess, kind, labels, seconds} | {status: "none", guess, …} | {status: "unavailable", message} | {status: "failed", code, message, retryable}
GET  /api/image/{id}                                → the product's photo, served from this origin
POST /api/quote  {dress, size, idempotency_key}     → Outcome (status "quoted" carries quote.id and quote.dress)
POST /api/order  {quote_id, idempotency_key, scenario?} → Outcome
POST /api/tryon  {dress | garment, photo}           → {status: "done", dress, image, seconds} | {status: "unavailable", message} | {status: "failed", code, message, retryable}
```

`dress` is a dress or thing `id` from the catalog or the `id` of an item `/api/identify` found; an unknown one is a 400. Only a dress can be tried on.

`/api/identify` takes the camera's crop around a garment and, optionally, the garment alone on white, both as `data:image/jpeg;base64,` or `data:image/png;base64,` URIs, at most 8 MB together. A camera that can't cut the garment out (the Lens) sends the whole frame and `focus: {x, y, w, h}` in place of `cutout`: the centre and size of the part to look at, as fractions of the photo. The server crops to it, moving a focus that runs over an edge back inside; a focus under 32 px a side is a 400. Each item is a catalog-shaped product (`id, name, maker, store, url, price, currency, sizes, photos`) plus `match` (`exact` or `similar`), `image`, `sizes_known` and `price_known`; with `price_known: false` the price is 0 and shows only at the shop's checkout. `kind` is `top`, `bottom`, `one-piece` or empty. Failure codes: `vision_auth` (Google refused the key; the message carries Google's reason), `vision_limit`, `vision_error`, `timeout`, `busy` (three look-ups already running) and `canceled`.

`Outcome.status` is `quoted | confirmed | sold_out | declined | price_changed | unknown | failed`, plus `code`, `message` and `retryable`. Only `confirmed` means ordered, and `order.practice: true` means nothing was charged. `unknown` means an order may exist: show the message and don't retry. A quote from a real store carries `store_host` and `store_checked_at`. Send one idempotency key per attempt, and reuse it only to retry the same attempt after a network error. Quotes expire after 15 minutes.

`tryon.enabled` says whether the server has a `FASHN_API_KEY`. A try-on's `photo` is a `data:image/jpeg;base64,` or `data:image/png;base64,` URI. Send either `dress` (an id) or `garment` (a cut-out as a data URI), not both, and at most 12 MB; a bad photo, an unknown dress or a larger body is a 400. `image` is always a data URI. Failure codes: `no_pose` (FASHN found no body: step back so the mirror shows you from head to knees, then take another photo), `busy` (two try-ons already running; retryable), `fashn_auth` (the key was refused), `fashn_limit` (FASHN's rate limit; retryable), `timeout` (no photo within 90 s; retryable) and `fashn_error` (anything else).

## Files

| Path | What |
| --- | --- |
| `main.go`, `server.go` | Config, routes, the quote store and order replay, the rehearsal log |
| `dotenv.go`, `.env.example` | Reads keys and settings from the git-ignored `demo/.env` at start-up; the template to copy |
| `identify.go` | Recognition: the Google Vision client, reading shop pages for products, the products it found (kept two hours), and `/api/image` |
| `focus.go` | Cropping a photo to the part the Lens says the wearer was looking at |
| `tryon.go` | The mirror: FASHN try-on client, at most two at a time, and the mapping from its answers to `/api/tryon` outcomes ([docs](https://docs.fashn.ai)) |
| `checkout.go` | The catalog and its validation, outcome types, and the offline fixture |
| `ophelia.go` | Ophelia v3 client: store quotes (cached, one drive per product and size at a time), practice orders, and the mapping from its answers to outcomes ([docs](https://www.opheliaos.com/docs.md) §36–§44) |
| `checkout_test.go` | The edges that matter: never retry `unknown`, never send a sold-out size, replay by key, one store drive per dress and size, never order on a real store |
| `identify_test.go` | Recognition against a fake Vision and fake shops: exact and closest matches, sizes, a shop that blocks the server, a refused key, quoting what was found |
| `focus_test.go` | The crop: the right pixels, a focus over the edge, a focus too small, and that Vision gets the photo and its focus |
| `tryon_test.go` | The mirror against a fake FASHN: the request it sends, a photo with no body, no key, a refused key, busy, timeout |
| `catalog.json` | The dresses in the gallery, the things painted in the Lens's other pictures, and what each label shows |
| `tools/dress_from_photos.py` | Product photos → dress textures, silhouette, and the wearer around each dress |
| `web/js/look.js`, `garment.js`, `camera.js` | The look stage: the camera's picture, finding the garment under the pointer, cutting it out, and the one camera the stage and the mirror share |
| `web/js/shape.js` | Garment geometry from a `shape.json`, the source of `lens/Scripts/DressShape.ts` |
| `web/js/art.js`, `theme.js` | The gallery's photographs, captions and the woven label, and the look shared by everything drawn in the room. `web/export.html` saves the Lens's textures as PNGs. |
| `web/js/gallery.js`, `walk.js` | The hall and its wall slots, and walking and looking around |
| `web/js/mirror.js` | The mirror: camera, pose tracking and the garment laid over you, the photo it sends for the AI try-on, and the result |
| `web/js/main.js`, `dress.js`, `label.js` | Both modes and the interaction, the garment mesh, and the label: look-up, sizes, checkout |
| `web/dresses/<id>/` | Each dress cut out of DVF's product photos, the wearer around it and `shape.json` |
