# The dress Lens

The Lens is built and runs in Lens Studio 5.25.0, in the **`~/Projects/dress-lens`** project (a copy of Snap's Fetch sample with the Fetch content turned off). The dress is a real one you can buy: **Diane von Furstenberg's Sofia Dress in Signature Red, €615 at DVF Belgium**. It's built from DVF's own front and back product photos (see [demo/README.md](../demo/README.md#the-dress)). On November 30 the whole flow ran in SPECS 27 Preview, driven by Lens Studio's puppet hand:

1. Pinch the hem of the painted gown and pull. It tears out of the painting and leaves bare linen behind.
2. The gown hangs about 1.5 m away, to the left of the painting. Pinch it and sweep sideways to turn it.
3. When its back first faces you, the sewn-in label is there to find. Pinch it.
4. The label opens about 80 cm in front of you. M, L and XL say sold out and can't be picked.
5. Choose S. The total, "SOFIA DRESS €615.00", comes from **dvfbelgium.com's own checkout**, read through Ophelia and served by the backend in store mode. Confirm returns "Ordered (practice) · Nothing was charged".
6. Pinching the brass plaque puts the dress back in the painting, so you can reset between judges.

The Lens has not run on glasses yet. The scripts in `Scripts/` are the same files the project uses under `Assets/Dress/Scripts/`. Edit them here and copy them over, or edit them in the project and copy them back.

All of this was prepared before the event. At the 09:30 opening on Thursday, ask what teams may bring in. Do that before using any of it in the entry (see [hack-day.md](../hack-day.md)).

| File | What it does |
| --- | --- |
| `Scripts/DressShape.ts` | The dress shape, the peel and the flat-to-garment morph. It's a line-for-line port of `demo/web/js/shape.js`. |
| `Scripts/DressProfile.ts` | The silhouette, generated from the product photos by `demo/tools/dress_from_photos.py` |
| `Scripts/DressMesh.ts` | Builds both shells of the dress with `MeshBuilder`. The painted texture shows until the dress fills out, then the photos take over. It also places the label. |
| `Scripts/DressController.ts` | Hem pull, tear-free and flight to `HeldAnchor`, sweep-to-turn, finding the back, plaque reset |
| `Scripts/LabelCheckout.ts` | The label's size, total, confirm and outcome screens, built from Text plus colliders |
| `Scripts/CheckoutClient.ts` | Calls the demo backend with `InternetModule` |
| `Textures/` | The dress (`dress-front.png`, `dress-back.png`, `dress-front-painted.png`), cut out of DVF's photos. The portrait (linen and dark-void versions), label and plaque are drawn around it by `demo/web/js/art.js`; regenerate them at `http://localhost:8026/export.html`. |

## Run it

1. Start the backend in store mode and give it an HTTPS address. The Lens can't call plain `http://localhost`.
   ```sh
   cd demo && CHECKOUT=store OPHELIA_API_KEY=… go run .     # http://localhost:8026; reads DVF's total for XS and S (~1 min)
   cloudflared tunnel --url http://localhost:8026             # prints https://….trycloudflare.com
   ```
   Quick-tunnel URLs change on every run. Wait about 20 s before opening the new URL. If you look it up too soon, macOS caches "not found" for several minutes. Then paste the URL into **DressExperience → CheckoutClient → Base Url** and save. The saved project points at the November 30 tunnel, which is gone. Without an Ophelia key, `go run .` serves the offline fixture instead.
2. Open `~/Projects/dress-lens/DressLens.esproj`. Preview is already set to SPECS 27 · Interactive. Mouse hover and click stand in for the hand ray.
3. **Reset:** pinch the plaque under the painting.

## What's in the scene

| Object | Role |
| --- | --- |
| `Portrait` | 90 × 120 cm canvas (`Painting.mat` → `portrait-linen.png`), gold frame and plaque, 2 m ahead. `PlaqueReset` is the plaque's hit box. |
| `PaintingAnchor` / `HeldAnchor` | Empty objects that set where the dress sits in the painting (scale 75: the gown is 75 cm tall there) and where it hangs once pulled (scale 100, 50 cm left of centre and 1.5 m away). Move them to restage. |
| `Dress` | `DressMesh` builds `dress-front` and `dress-back` at runtime with unlit, two-sided `AlphaTest` materials (`DressPainted`, `DressPhotoFront`, `DressPhotoBack`). The photo already has its studio light, so unlit keeps the real colour. Its children: `HemHit` (pull target), `GrabVolume` (turn target, skirt only, so it doesn't cover the label), and `LabelTag` with `TagQuad` and `TagHit`. |
| `LabelPanel` | Background, title, body, `Size0…4`, `Primary`, `Secondary`, `Close`. Hidden until the label is pinched, then placed where the wearer is looking. |
| `DressExperience` | `CheckoutClient`, `LabelCheckout` and `DressController`, all wired |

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
- **Fit:** does the garment fit the field of view at `HeldAnchor`?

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

`/mcp` should list `lens-studio`. The server listens on `localhost:50040`, and Lens Studio writes the connection details to `.mcp.json` in the project. A useful first prompt: *"Run the dress flow in SPECS 27 Preview with PreviewInteractTool: pull HemHit 40 cm toward me, sweep GrabVolume until TagHit is enabled, pinch TagHit, pick size S, confirm, then pinch PlaqueReset. Capture the Preview panel at each step."*
