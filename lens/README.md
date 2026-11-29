# The dress Lens

The Lens is built and runs in Lens Studio 5.25.0, in the **`~/Projects/dress-lens`** project (a copy of Snap's Fetch sample with the Fetch content turned off). On November 29 the whole flow ran in SPECS 27 Preview, driven by Lens Studio's puppet hand:

1. Pinch the hem and pull it: the brushstroke tears out of the painting and leaves bare linen behind.
2. The garment hangs about 1.75 m away. Pinch it and sweep sideways to turn it.
3. When its back first faces you, the pearl buttons and the sewn-in label are there to find. Pinch the label.
4. The label opens about 85 cm in front of you. Sold-out M says so and can't be picked.
5. Choose a size and the store total comes back from the demo backend over HTTPS. Confirm returns "Ordered" with an order number.
6. Pinching the brass plaque puts the dress back in the painting, so you can reset between judges.

The Lens has not run on glasses yet. The scripts in `Scripts/` are the same files the project uses under `Assets/Dress/Scripts/`. Edit them here and copy them over, or edit them in the project and copy them back.

All of this was prepared before the event. At the 09:30 opening on Thursday, ask what teams may bring in. Do that before using any of it in the entry (see [hack-day.md](../hack-day.md)).

| File | What it does |
| --- | --- |
| `Scripts/DressShape.ts` | The dress shape, the peel and the flat-to-garment morph. It's a line-for-line port of `demo/web/js/shape.js`. |
| `Scripts/DressMesh.ts` | Builds both shells of the dress with `MeshBuilder` and places the eleven pearls (from a sphere mesh) and the label |
| `Scripts/DressController.ts` | Hem pull, tear-free and flight to `HeldAnchor`, sweep-to-turn, finding the back, plaque reset |
| `Scripts/LabelCheckout.ts` | The label's size, total, confirm and outcome screens, built from Text plus colliders |
| `Scripts/CheckoutClient.ts` | Calls the demo backend with `InternetModule` |
| `Textures/` | Portrait (linen and dark-void versions), dress front and back, label and plaque, drawn by `demo/web/js/art.js`. Regenerate them at `http://localhost:8026/export.html`. |

## Run it

1. Start the backend and give it an HTTPS address. The Lens can't call plain `http://localhost`.
   ```sh
   cd demo && go run .                                     # http://localhost:8026
   cloudflared tunnel --url http://localhost:8026          # prints https://….trycloudflare.com
   ```
   Quick-tunnel URLs change on every run. Paste the new one into **DressExperience → CheckoutClient → Base Url** and save. The saved project points at the November 29 tunnel, which is gone.
2. Open `~/Projects/dress-lens/DressLens.esproj`. Preview is already set to SPECS 27 · Interactive. Mouse hover and click stand in for the hand ray.
3. **Reset:** pinch the plaque under the painting.

## What's in the scene

| Object | Role |
| --- | --- |
| `Portrait` | 90 × 120 cm canvas (`Painting.mat` → `portrait-linen.png`), gold frame and plaque, 2 m ahead. `PlaqueReset` is the plaque's hit box. |
| `PaintingAnchor` / `HeldAnchor` | Empty objects that set where the dress sits in the painting (scale 48) and where it hangs once pulled (scale 70). Move them to restage. |
| `Dress` | `DressMesh` builds `dress-front`, `dress-back` and `pearl-0…10` at runtime. Its children: `HemHit` (pull target), `GrabVolume` (turn target, lower skirt only, so it doesn't cover the label), `LabelTag` → `TagQuad` and `TagHit`. |
| `LabelPanel` | Background, title, body, `Size0…3`, `Primary`, `Secondary`, `Close`. Hidden until the label is pinched. |
| `DressExperience` | `CheckoutClient`, `LabelCheckout` and `DressController`, all wired |

## Learned building it

- **Small targets far away don't register.** Hand rays never picked a 7 × 5 cm button at about 1.5 m; a 30 × 20 cm one at the same spot worked. So the label comes to about 85 cm, and every button's collider is about 2–3 cm larger than the quad you see.
- **`InteractableManipulation` won't turn the dress from a distance.** Its one-hand rotation only works with Direct (touch) targeting, and the dress hangs out of reach. `DressController` turns the dress itself: the sideways sweep of the pinching hand, as an angle from the camera, times `turnGain` (3.5). In Preview, three 60 cm sweeps turn it about 180°.
- **The Preview camera starts pitched 12° down**, so the painting's top is cut off until you look up. On glasses the wearer just looks.
- **Use the hand position to turn, not the hit point.** A plane-cast hit point stops moving once the dress is edge-on, so the turn stalled near 90°. The hand's `startPoint` keeps working.

## Check these on the glasses first

- **Pulling the hem:** does it feel connected? On device the pull follows `startPoint` and in the editor `planecastPoint`, as in Snap's pinch-pull recipe. If the pull feels detached, try `targetHitInfo.hit.position`.
- **Turning:** is `turnGain` right for a real hand? A 20 cm sweep at arm's length should turn the dress about 90°.
- **The label:** can you read it, and hit its buttons, in the room's light?
- **Fit:** does the garment fit the field of view at `HeldAnchor`?

## The backend from the glasses

`CheckoutClient.baseUrl` must be an HTTPS address the glasses can reach. Plain HTTP needs Experimental APIs, and a Lens that uses them can't be published.

- **Tunnel the laptop.** Used for the Preview run above. It needs no account, but the URL changes on every run.
- **Deploy `demo/` to an HTTPS host.** It's one Go binary with its assets embedded. Set `CHECKOUT=practice` and `OPHELIA_API_KEY` on the host, never in the Lens.
- **Snap Cloud edge function.** The Thursday 15:30 workshop covers calling backends "without running a server of your own". The port is `quote` and `order` from `demo/ophelia.go`, about 150 lines. Keep the server-side quote store and the rule that an `unknown` outcome is never retried.

## Working on it with CLAD

With the project open in Lens Studio, run `claude` in `~/Projects/dress-lens`, then:

```text
/plugin marketplace add https://github.com/lens-studio-devs/ls-extensions.git
/plugin install ls-clad@ls-extensions
/reload-plugins
```

`/mcp` should list `lens-studio`. The server listens on `localhost:50040`, and Lens Studio writes the connection details to `.mcp.json` in the project. A useful first prompt: *"Run the dress flow in SPECS 27 Preview with PreviewInteractTool: pull HemHit 40 cm toward me, sweep GrabVolume until TagHit is enabled, pinch TagHit, pick size S, confirm, then pinch PlaqueReset. Capture the Preview panel at each step."*
