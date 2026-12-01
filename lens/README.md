# The dress Lens

The Lens is built and runs in Lens Studio 5.25.0, in the **`~/Projects/dress-lens`** project (a copy of Snap's Fetch sample with the Fetch content turned off). It's a gala of seven real dresses you can buy from **DVF Belgium**, each in its own portrait, hung where the browser rehearsal hangs them: three down each side of a 5 m wide aisle and one at the far end, 12.5 m ahead (see [demo/README.md](../demo/README.md#the-dresses)). Each dress is built from DVF's own front and back product photos. On December 1 the flow ran in SPECS 27 Preview, driven by Lens Studio's puppet hand:

1. Walk up to a portrait (the first pair hangs 2.5 m to either side, 3.4 m ahead). Pinch the hem of the painted dress and pull. It tears out of the painting and leaves bare linen behind.
2. The dress hangs beside its portrait, on the entrance side, 45 cm out from the wall. Pinch it and sweep sideways to turn it.
3. When its back first faces you, the sewn-in label is there to find. Pinch it.
4. The label opens about 80 cm in front of you with that dress's name, price and sizes. Sasha's XS and S say sold out and can't be picked.
5. Choose M. The total comes from the backend; in store mode it's **dvfbelgium.com's own checkout**, read through Ophelia ("SASHA DRESS €725.00" on December 1). Confirm returns the order.
6. Pull another dress and the first goes back into its painting. Pinching a portrait's brass plaque puts its dress back, so you can reset between judges.

In Preview, walk with W A S D or move the camera with `MovePreviewCamera`.

**The mirror.** On the label's size screen, **Try it on in the mirror** swaps the label for a gilded mirror a metre ahead. Stand in front of a real mirror (full length, so it shows you from head to knees) and pinch **Take photo**. The SPECS camera photographs your reflection, the backend sends it with the dress to FASHN's virtual try-on, and the mirror shows you wearing the dress, labelled as an AI preview. Until then the glass shows what the camera sees. On December 1 this ran in Preview against a stand-in for FASHN; the real FASHN needs `FASHN_API_KEY` on the backend ([demo/README.md](../demo/README.md#try-it-on-the-mirror)). Preview has no physical camera, so there it sends the Preview's camera texture, and the live glass stays blank. Camera plus internet in one Lens needs Snap's Transparent Permission: the wearer gets a prompt, and the LED shows while the camera is in use.

The Lens has not run on glasses yet. The scripts in `Scripts/` are the same files the project uses under `Assets/Dress/Scripts/`. Edit them here and copy them over, or edit them in the project and copy them back.

All of this was prepared before the event. At the 09:30 opening on Thursday, ask what teams may bring in. Do that before using any of it in the entry (see [hack-day.md](../hack-day.md)).

| File | What it does |
| --- | --- |
| `Scripts/DressShape.ts` | A dress's shape, the peel and the flat-to-garment morph. It's a line-for-line port of `demo/web/js/shape.js`. |
| `Scripts/DressShapes.ts` | Every dress's silhouette, generated from the product photos by `demo/tools/dress_from_photos.py` |
| `Scripts/DressMesh.ts` | Builds both shells of the dress named by `dressId` with `MeshBuilder`. The painted texture shows until the dress fills out, then the photos take over. It also places the label. |
| `Scripts/DressController.ts` | One per portrait: hem pull, tear-free and flight to its `HeldAnchor`, sweep-to-turn, finding the back, plaque reset. Only one dress is out at a time. |
| `Scripts/LabelCheckout.ts` | The label's size, total, confirm and outcome screens for whichever dress's label was pinched, built from Text plus colliders |
| `Scripts/CheckoutClient.ts` | Calls the demo backend with `InternetModule`, including the mirror's `/api/tryon` |
| `Scripts/MirrorTryOn.ts` | The mirror: live camera on the glass, a still JPEG of the reflection (`CameraModule.CaptureSession` on device, the camera texture in Preview), the try-on call and the result |
| `Textures/<id>/` | Each dress (`front.png`, `back.png`, `painted.png`), cut out of DVF's photos, and its portrait (`portrait-linen.png`, `portrait-void.png`) and plaque, drawn by `demo/web/js/art.js`; regenerate them at `http://localhost:8026/export.html`. `label-tag.png` is shared. |

## Run it

1. Start the backend in store mode and give it an HTTPS address. The Lens can't call plain `http://localhost`.
   ```sh
   cd demo && CHECKOUT=store go run .     # keys from demo/.env; http://localhost:8026; reads DVF's total for every in-stock size (~25 reads, ~10 min)
   cloudflared tunnel --url http://localhost:8026             # prints https://….trycloudflare.com
   ```
   Quick-tunnel URLs change on every run. Wait about 20 s before opening the new URL. If you look it up too soon, macOS caches "not found" for several minutes. Cloudflare also rate-limits quick tunnels (HTTP 429); `ssh -R 80:localhost:8026 nokey@localhost.run` gives an HTTPS URL too. Paste the URL into **DressExperience → CheckoutClient → Base Url** and save. The saved project points at the December 1 tunnel, which is gone. Without an Ophelia key, `go run .` serves the offline fixture instead.
2. Open `~/Projects/dress-lens/DressLens.esproj`. Preview is already set to SPECS 27 · Interactive. Mouse hover and click stand in for the hand ray.
3. **Reset:** pinch the plaque under a painting.

## What's in the scene

| Object | Role |
| --- | --- |
| `Gallery` | Seven `Exhibit_<id>` objects, one per dress, placed and turned to face the aisle. Exhibit-local coordinates put the painting's centre at the origin. |
| `Exhibit_<id>` | `DressController`, wired to its own children, the shared `LabelCheckout` and the camera. |
| `Portrait_<id>` | 90 × 120 cm canvas (`Materials/<id>/Portrait.mat` → `portrait-linen.png`), gold frame and plaque (`Plaque.mat`). `PlaqueReset_<id>` is the plaque's hit box. |
| `PaintingAnchor_<id>` / `HeldAnchor_<id>` | Empty objects that set where the dress sits in the painting (scale = its height there in cm: every wearer is painted 90 cm tall, so a knee-length dress is smaller than a gown) and where it hangs once pulled (4/3 of that, 72 cm to the side and 45 cm out). |
| `Dress_<id>` | `DressMesh` (`dressId`) builds `dress-front` and `dress-back` at runtime with unlit, two-sided `AlphaTest` materials (`Materials/<id>/Painted`, `Front`, `Back`). The photo already has its studio light, so unlit keeps the real colour. Its children: `HemHit_<id>` (pull target), `GrabVolume_<id>` (turn target, skirt only, so it doesn't cover the label), and `LabelTag_<id>` with `TagQuad_<id>` and `TagHit_<id>`. Collider sizes follow each dress's silhouette. |
| `LabelPanel` | Background, title, body, `Size0…4`, `Primary`, `Secondary`, `Close`, and `TryOn` (sizes screen only). Hidden until a label is pinched, then placed where the wearer is looking. Size buttons a dress doesn't have are hidden. |
| `Mirror` | Gilded frame, `LiveGlass` (4:3, `MirrorLive.mat`, the camera), `ResultGlass` (2:3, `MirrorResult.mat`, the try-on photo), `MirrorTitle`, `MirrorBody`, `MirrorPhoto` and `MirrorClose`. Scale 0.6; hidden until **Try it on**. |
| `DressExperience` | `CheckoutClient`, `LabelCheckout` and `MirrorTryOn` |

To add a dress: add it to `demo/catalog.json`, run the tool and the export page, copy `lens/Textures/<id>/` and `Scripts/DressShapes.ts` into the project, duplicate an exhibit's materials under `Materials/<id>/` and point them at the new textures, then build an `Exhibit_<id>` like the others (the browser's `SLOTS` in `demo/web/js/gallery.js` has the wall positions; Lens coordinates are those minus the start, (0, 1.6, 1.0) m, in cm).

## Learned building it

- **Small targets far away don't register.** Hand rays never picked a 7 × 5 cm button at about 1.5 m; a 30 × 20 cm one at the same spot worked. So the label comes to about 80 cm, and every button's collider is a little larger than the quad you see (about 7 × 8 cm for a size chip). At 80% panel scale the chips were too small to pinch.
- **`InteractableManipulation` won't turn the dress from a distance.** Its one-hand rotation only works with Direct (touch) targeting, and the dress hangs out of reach. `DressController` turns the dress itself: the sideways sweep of the pinching hand, as an angle from the camera, times `turnGain` (3.5). In Preview, three 60 cm sweeps turn it about 180°.
- **The Preview camera starts pitched 12° down**, so the painting's top is cut off until you look up. On glasses the wearer just looks.
- **Use the hand position to turn, not the hit point.** A plane-cast hit point stops moving once the dress is edge-on, so the turn stalled near 90°. The hand's `startPoint` keeps working.
- **Dark reads as see-through.** Preview simulates the additive display, so the label woven in dark navy all but vanished. It's ivory now. The label panel stays dark on purpose: its bright text floats and the room shows through behind it.
- **Lens Studio's PBR preset has no alpha test**, so the dress uses the Unlit preset with blend mode `AlphaTest`, which cuts the neckline and straps out cleanly.

## Check these on the glasses first

- **Pulling the hem:** does it feel connected? On device the pull follows `startPoint` and in the editor `planecastPoint`, as in Snap's pinch-pull recipe. If the pull feels detached, try `targetHitInfo.hit.position`.
- **Turning:** is `turnGain` right for a real hand? A 20 cm sweep at arm's length should turn the dress about 90°.
- **The label:** can you read it, and hit its buttons, in the room's light?
- **The mirror:** does a photo of your reflection, taken through the glasses, show enough of you for FASHN (head to knees)? Which still size does the camera offer, and how long does the first capture take?
- **Fit:** does a held gown fit the field of view from the aisle? The far portrait is 12.5 m away: is the hall too long for the room you're in?

## The backend from the glasses

`CheckoutClient.baseUrl` must be an HTTPS address the glasses can reach. Plain HTTP needs Experimental APIs, and a Lens that uses them can't be published.

- **Tunnel the laptop.** Used for the Preview run above. It needs no account, but the URL changes on every run.
- **Deploy `demo/` to an HTTPS host.** It's one Go binary with its assets embedded. Set `CHECKOUT=store` and `OPHELIA_API_KEY` on the host, never in the Lens.
- **Snap Cloud edge function.** The Thursday 15:30 workshop covers calling backends "without running a server of your own". The port is `quote` and `order` from `demo/ophelia.go`, about 150 lines. Keep the server-side quote store and the rule that an `unknown` outcome is never retried.

## Working on it with CLAD

With the project open in Lens Studio, run `claude` in `~/Projects/dress-lens`, then:

```text
/plugin marketplace add https://github.com/lens-studio-devs/ls-extensions.git
/plugin install ls-clad@ls-extensions
/reload-plugins
```

`/mcp` should list `lens-studio`. The server listens on `localhost:50040`, and Lens Studio writes the connection details to `.mcp.json` in the project. A useful first prompt: *"Run the dress flow in SPECS 27 Preview with PreviewInteractTool: move the camera to (-60, 0, -340) looking at Exhibit_sasha, pull HemHit_sasha 30 cm toward me, sweep GrabVolume_sasha until TagHit_sasha is enabled, pinch TagHit_sasha, pick size M, confirm, then pinch PlaqueReset_sasha. Capture the Preview panel at each step."*
