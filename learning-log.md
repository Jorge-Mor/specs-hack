# Learning log

## Next practice sessions

| Status | Practice | How to tell it worked |
| --- | --- | --- |
| Half done | Open a SPECS 27 project and connect CLAD | Lens Studio's MCP server built the dress scene in `~/Projects/dress-lens` on November 29. Still to do: Claude Code with the `ls-clad` plugin changes something visible in Preview. [Steps](lens/README.md#working-on-it-with-clad) |
| Done 2026-11-29 | Compile `lens/Scripts` in the Fetch sample | `RecompileTypeScriptTool` reports "TypeScript compilation succeeded!" |
| To try | Study a ShotScout session | Link one original prompt or session and describe the corresponding behavior you can see in the submission video. |
| Browser ✓ · Preview ✓ · glasses to try | Pull a dress from a flat portrait | The hem follows the grab, the dress separates, and the painting shows where it came from. |
| Browser ✓ · Preview ✓ · glasses to try | Rotate, release, and re-grab | A new wearer finds the back detail and can repeat the interaction after reset (pinch the plaque). |
| Browser ✓ · Preview ✓ · glasses to try | Inspect a product label | Available sizes and the total are visible before confirmation. A sold-out option cannot be purchased in the fixture. |
| To try | Three new wearers in the browser rehearsal | The rehearsal log says how many saw the back **on their own**. Don't mention the back. |
| On device | Hand tracking and legibility | A new wearer can find the hem and read the label in the room lighting. Capture what Preview missed. |

## Open questions

- What project code, original models or existing services may teams bring? The organizers explain the rules at the 09:30 opening on Thursday. Record their exact answer and who gave it here.
- Which dress can we show accurately from both sides, and which product and size identifiers go with it? **Answered November 30:** DVF Sofia Dress, Signature Red, €615 at [DVF Belgium](https://dvfbelgium.com/en/products/sofia-dress-1) (Shopify; XS and S in stock, M, L and XL sold out), built from DVF's front and back product photos.
- What physical backing makes the empty patch believable when the dress leaves the painting? **Lead from the optics simulation:** print the portrait with a dark void where the dress is. An additive display can't darken a print, so the virtual dress over a bright print washes out to pink. Over the void it stays vivid, and once it's gone the void reads as a hole. Check this on the glasses.
- Does the venue Wi-Fi isolate clients, and which HTTPS route will the Lens use to reach the backend?

## Session notes

Copy this entry when you try something. Add the newest session first.

```markdown
### YYYY-MM-DD · What I tried

- Build and environment (Lens Studio version, Preview or glasses)
- Prompt or source link
- Expected behavior
- Observed behavior and evidence (clip, screenshot, or commit)
- Next change
```

### 2026-12-01 · A mirror to try the dress on

- Environment: browser rehearsal (headless Chrome with a fake webcam fed from a still photo) plus Lens Studio 5.25.0 Preview. Backend: fixture, with a stand-in for FASHN (no key yet).
- Asked for: "a mirror where the user can try it on and see if they like how it looks on them". Chose both a live overlay and an AI photo, with the laptop webcam and the SPECS camera.
- What Snap offers: Garment Transfer and Cloth Simulation Try-On are marked "SPECS: not supported". Body tracking is listed for Spectacles with "may not perform optimally". Camera plus internet is publishable through Transparent Permission (prompt plus LED).
- Browser: MediaPipe Pose Landmarker (lite, vendored, ~20 MB) pins the dress's cut-out to the shoulders and hips. The dress's own photo says where the model's shoulders and hips were, from standard proportions (shoulders 0.18, hips 0.48 of height from the top). With the fake webcam the overlay landed on the body.
- AI photo: the backend sends the wearer's photo and the dress's on-model photo to FASHN `tryon-v1.6` (`one-pieces`, `return_base64`). The stand-in confirmed the request shape. With the key (in `demo/.env`), a DVF model's photo came back wearing Sasha in 51 s, then, from the browser mirror's fake webcam, wearing Apollo in 14 s. Both looked convincing: the cut, drape and colour of the dress, on her pose.
- Lens: `MirrorTryOn.ts` takes a still JPEG with `CameraModule.CaptureSession` on device and encodes the camera texture in Preview (no physical cameras there; the texture is blank). Preview round trip worked; the answer took ~15 s to reach the Lens through `localhost.run`, against 3 s on the server.
- Next: try both mirrors on real people (a webcam, not a studio photo); on the glasses, check a reflection photo shows head to knees.

### 2026-12-01 · A gala of seven dresses

- Environment: browser rehearsal (headless Chrome) plus Lens Studio 5.25.0 Preview. Backend: fixture behind a `localhost.run` SSH tunnel (Cloudflare quick tunnels answered HTTP 429), and one store-mode read.
- Asked for: "an art gala of dresses, more options, walk through the space and look left and right".
- Picked six more DVF Belgium dresses with clean front (`_A1`) and back (`_A3`) studio shots and different colours and cuts: Sasha, Apollo, Abigail, Sana Two, Darrius and Nora. One store keeps one checkout path for the live totals.
- `demo/tools/dress_from_photos.py` now runs over `demo/catalog.json`. What patterned dresses needed:
  - the hue filter that cleaned up Sofia ate prints, so it now only applies when it would drop little of the garment;
  - skin the clothing model took for fabric (Apollo's leg in the slit) is found by the wearer's own skin colour and filled;
  - rows follow a smooth curve down the model instead of each row's middle, which had zigzagged every stripe.
- Each portrait now paints the actual model around the dress (person segmentation, minus the backdrop), with the apple over the face found by skin colour and the bowler hat above it.
- Browser: a hall (5 m × 13.5 m) with a red carpet, chandeliers and seven portraits. W A S D and drag-to-look. Pulling one dress sends the previous one home. Ran the whole flow headless: walk, pull Sasha, turn, label (XS and S sold out), order M, walk on, pull Sana Two. No console errors.
- Store mode read "SASHA DRESS €725.00" from dvfbelgium.com in 46 s.
- Lens: seven `Exhibit_<id>` objects built with one VirtualScene apply, per-dress materials duplicated with `assetManager.duplicate`. Script inputs on new ScriptComponents are reached as `components.ScriptComponent.<input>`, not by script name. Preview: pulled Sasha, turned her to the label, ordered M, pulled Apollo and Sasha went home.
- Next: on the glasses, is a 12.5 m hall too long for the room? Maybe shorten the Lens layout.

### 2026-11-30 · A real dress: DVF Sofia, with the store's own total

- Environment: browser rehearsal plus Lens Studio 5.25.0 Preview. Store mode on the backend, using the key in `~/.config/ophelia/jorge_beta_key`.
- Shortlisted five dresses that are in stock and ship to Belgium. Picked the **DVF Sofia** (€615, DVF Belgium, Brussels boutique): its front and back studio photos are the cleanest of the five, and red holds up on an additive display.
- `demo/tools/dress_from_photos.py`:
  - rembg's clothing model (`u2net_cloth_seg`) cuts the dress out of the on-model photos;
  - a hue and saturation filter removes skin, straps and shoes the model let through;
  - rows are straightened and arm notches filled;
  - front and back are aligned at the hem.
- An Ophelia v3 `begin` on dvfbelgium.com reached the payment page in 48 s and read "Pay now €615.00" with `final: false`. Shipping isn't shown until an email is entered, and we don't type one. The answer doesn't say whether size S was actually selected, so check that on a real order before trusting the size.
- dvfbelgium.com sits behind a "Verifying your connection" bot check that curl doesn't pass. A browser does, and so do Ophelia's drives.
- Lens: unlit `AlphaTest` materials, five size chips (the chips were too small to pinch at 80% panel scale), the label opening where the wearer looks, and an ivory sewn-in label (a dark one vanished on the simulated additive display).
- Next: confirm on the glasses that the gown fits the field of view at 1.5 m, and that the ruffles read when it's turned.

### 2026-11-29 · The dress Lens in SPECS 27 Preview

- Environment: Lens Studio 5.25.0, `~/Projects/dress-lens` (Fetch sample copy). Built over Lens Studio's MCP server: VirtualScene for the scene, `ExecuteEditorCode` for box colliders, `PreviewInteractTool` for the puppet hand, Preview panel captures. Backend: `demo/` fixture behind a `cloudflared` quick tunnel.
- Expected: pull, garment, turn, back, label, size, confirm, reset, all in Preview.
- Observed: all of it worked: total €240, "Ordered RB-104205", the plaque reset the dress back into the painting. Three things had to change:
  - Label buttons 7 × 5 cm at about 1.5 m were never targeted by the hand ray; a 30 × 20 cm box at the same spot was. The label now opens about 85 cm away, and each collider is larger than its quad.
  - `InteractableManipulation` only rotates with one hand in Direct (touch) targeting, so a far pinch never turned the dress. `DressController` now turns it from the hand's sideways sweep.
  - A plane-cast hit point stalls once the dress is edge-on (turning stuck near 90°). The hand's `startPoint` doesn't.
- Next: install the `ls-clad` plugin in Claude Code and point it at the project; on glasses, tune `turnGain` and check the label's legibility.

### 2026-11-29 · Browser rehearsal of the whole dress interaction

- Environment: `demo/` (Go backend and a Three.js page) in headless Chrome. No Lens Studio on this Mac yet.
- Built the hem pull and peel, the tear-free into a 3D garment, the turn, the pearl back, the label checkout, failure scenarios, an additive-optics simulation and a rehearsal log.
- Observed:
  - A garment 80 cm long held 1.3 m away overflowed a 50° vertical view, with the hem cut off. At 75 cm and 1.6 m all of it fits. On the narrower SPECS field of view, a life-size dress at arm's length won't fit either.
  - In the optics simulation with a physical print, the held dress over the bright painted sky turns pale pink. Over the dark void it stays red. If we go with a print, hang the garment against something dark, or keep the painting virtual.
  - Ophelia v3 practice shop, called through the backend: the total in about 6 s and the order in about 8 s at `fast` timing. Practice `live` timing quotes real drives at about 56 s to the total and 75 s to the order, so the label shows a spinner and "nothing is ordered until you confirm".
  - Every practice failure mapped as intended: the declined card (`4000…0002`), the drive lost after the press (`4000…0119`, shown as "check before ordering again", with no retry reaching Ophelia), and the bot wall (retryable).
- Next: compile `lens/Scripts` in Lens Studio and run three new wearers through the browser rehearsal.
