# The dress Lens

The Lens is built and runs in Lens Studio 5.25.0, in the **`~/Projects/dress-lens`** project (a copy of Snap's Fetch sample with the Fetch content turned off). On December 2 it was rebuilt with CLAD, Snap's agent toolkit for Lens Studio: its panels are UI Kit, its sound is generated, it has a camera feature, and it has tests that run in Preview. Later that day, once Lens Studio was signed in, it gained three generated 3D models and Gemini. It has not run on glasses.

**This folder is not the whole Lens.** It holds what we made for it: the scripts, tests, pictures, 3D models and sound recipes. The Lens Studio project itself (the scene that wires them together, 400 MB with its packages and cache) lives on Jorge's computer and isn't in this repository; its scene file also holds a sign-in token. To run the Lens you need that project. To rebuild it from this folder, [What's in the scene](#whats-in-the-scene) lists every object and what is wired to what.

It does four things:

- **The salon.** Seven real dresses you can buy from **DVF Belgium**, each in its own photograph in a gilded frame, stand in an arc around you. Pull one out, turn it to find its label, try it on in a mirror and order it.
- **Look.** Look at something to wear and pinch **Find it**. Gemini names the things to wear in view, you pick one, and the Lens looks for where it's sold. The label then opens on the best match, with the same mirror and checkout.
- **Anything in a painting.** What a picture shows is a real 3D thing pressed flat into the canvas, so the picture shows the thing itself. Pull it out and it is in the room at its real size, to turn round and buy. The dresses are one kind of thing. A ninth frame holds a house.
- **The person in the picture.** An eighth frame holds a picture of a person. Pull her out and she steps down to the floor at her real height. As the dancer she dances and walks after you. As the avatar (Bo, on Jorge's computer) she tries the dresses on: put one on her from its label, move her, turn her round, and keep outfits in her closet.

On December 2 the salon, Look and the dancer ran in SPECS 27 Preview, driven by a simulated hand. Gemini was the real one, shown a rehearsal photo because Preview has no camera. The backend was the offline checkout with stand-ins for Google Vision and FASHN. The house and the avatar were added on December 9, also in Preview.

## What you do

1. The Sofia dress is straight ahead, 2.4 m away, in a gilded frame 95 × 124 cm. The other six are to either side, 28° apart; turn to face them.
2. Point at a dress's hem. It lifts off the picture a little and a soft cue plays. Pinch it and pull down and across about 20 cm. The dress tears out and comes 40 cm toward you on a wooden hanger, leaving its shape dark in the photograph.
3. Pinch the dress and sweep sideways to turn it. When its back first faces you, the sewn-in label is there to find, with a chime. Pinch it.
4. The label opens 1.05 m in front of you: the dress's photo, maker, name and price, then its sizes. Sizes that are sold out are dimmed and can't be pinched. You can move the panel by pinching its edge, and close it with its ✕.
5. Choose a size. The total comes from the backend; in store mode it's **dvfbelgium.com's own checkout**, read through Ophelia. Review it and pinch **Confirm**. That is the only thing that orders. When the order goes through, a shopping bag appears beside the label and stays until you pinch **Done**.
6. Pull another dress and the first goes back into its photograph. Pinch the hanger of a dress that is out and it hangs back in its picture, so you can reset between judges. Pinching the nameplate on the frame does the same, but from straight ahead the hanging dress hides it.

**The mirror.** On the label's size screen, **Try it on in the mirror** swaps the label for the mirror panel, 1.1 m ahead. Stand in front of a real mirror (full length, so it shows you from head to knees) and pinch **Take photo**. The SPECS camera photographs your reflection, the backend sends it with the garment to FASHN's virtual try-on, and the panel shows you wearing it, labelled as an AI preview. The real FASHN needs `FASHN_API_KEY` on the backend ([demo/README.md](../demo/README.md#try-it-on-the-mirror)).

**Look.** A small panel sits below your line of sight: "Seen something to wear?". Look at the garment and pinch **Find it**. Nothing is sent until you do, and the panel says the picture goes to Google. It goes there twice:

1. **To Gemini, from the glasses, through Snap's Remote Service Gateway.** Gemini lists up to three things to wear or carry in the frame, the most central first, each with a box around it. One thing is looked up straight away. With more, the panel shows the first ("Blue jeans · 1 of 3 things to wear in view") with **Next** and **Find this**.
2. **To the backend, with the box of the thing you picked.** The backend crops to the box, asks Google Vision and reads the shop pages ([demo/README.md](../demo/README.md#recognition)).

The label opens on the best match, marked "Exact match" or "Closest match", with **Next match** to step through the others. A product with long size names gets three wide chips and a **›** chip for the next three. Look's panel steps aside while the label or the mirror is open.

Gemini is an extra, not a dependency. With no gateway token, an expired one or no answer in 10 seconds, Look sends the middle of the frame instead, as it did before. If the backend has no Google Vision key but Gemini answered, the panel still says what the thing is.

Camera plus internet in one Lens needs Snap's Transparent Permission: the wearer is asked at launch, and the LED shows while the camera is in use.

**The dancer.** Turn right, past the last dress, to the eighth frame: "The Dancer". She is a generated person, not DVF's model (see [why](#the-dancer-is-generated-not-dvfs-model)).

1. Point at her and she looks at you. Pinch her and pull about 20 cm. She swells out of the canvas as you pull; let go early and she sinks back.
2. Past 20 cm she steps out, down to the floor 75 cm in front of her frame, and grows from 88 cm to 165 cm. The frame is left empty.
3. She turns to face you and dances. Pinch her to stop her, and again to start her.
4. Walk more than 2.8 m away and she walks after you, stopping 1.9 m short. Walk into her and she steps back.
5. Pinch the nameplate on her frame and she goes back into the picture.

She is one mesh from SPECS image-to-3D, which arrives as a statue. `Models/rig_person.js` gives it a skeleton, and `DancerController` moves that skeleton with sums of sine waves, so there are no animation files. A figure can carry Character Animation clips instead (see [below](#a-real-persons-photo-brought-to-life)). The floor is assumed to be 155 cm below where your head was when the Lens started.

**Bo, the avatar.** On Jorge's computer the eighth frame holds Bo (see [below](#a-real-persons-photo-brought-to-life)), and `DancerController`'s `avatar` input is on: she is someone to dress, not a dancer.

1. Pull a dress out, turn it and open its label. Next to **Mirror** the label offers **Put it on Bo**. Pinch it: the label goes, the dress goes back into its photograph, and Bo steps out of her frame wearing it. If she is out already, the dress changes on her.
2. She stands where she lands and looks at you. Pinch her and drag to move her across the floor: sideways moves her sideways, up or out moves her further away. She never comes closer than 85 cm.
3. A gold ring lies at her feet. Pinch it and sweep sideways to turn her round where she stands.
4. Turn your left palm toward you. A small panel opens beside it. **Bo** says what she has on, with **Save to closet** and **Take it off**. **Closet** lists up to four saved outfits; pinch one and she puts it on. The closet is kept in the Lens's persistent storage, so it is still there the next time the Lens starts. Turn your hand over and the panel closes.
5. The nameplate sends her back into her picture, still dressed.

The dress on her is an overlay: the dress's own front and back shells, in their garment shape, fixed to her body. `Wardrobe` sizes them from the dress's proportions: its waist (the narrowest part of its upper half) goes on hers, its top no higher than just over her shoulders, its hem off the floor. It turns and moves with her, but nothing drapes, so she stands still while she wears it. Snap's garment transfer and cloth simulation try-ons are marked "not supported" on SPECS.

**The house.** Turn left, past Darrius, to the ninth frame: "Evening on the Square". The painting, a Brussels square at dusk in Magritte's manner, is from SPECS text-to-image. The house standing in it is a 3D model pressed flat into the canvas, not a picture of one. It is Mini Keramika's BEL 05, a hand-painted ceramic miniature of a Brussels house, 17 cm tall and €67.25, made into a model by SPECS image-to-3D from the shop's photo.

1. Point at the house and it lifts a little. Pinch it and pull about 20 cm. It swells out of the canvas, then flies out and stands on a small gold stand 55 cm in front of you, at its real 17 cm, in the middle of your view. The square is left empty.
2. A moment later its label opens, and the house steps down to your left, clear of it. Sweep the house sideways to turn it.
3. Choose the size (there is one), review and confirm, as for a dress. The shop prices shipping at its own checkout, so the label says "shipping at checkout" and the review says shipping isn't included. There is no mirror and no **Put it on Bo**.
4. Close the label and the house comes back in front of you. Pinch it without sweeping and the label opens again. The nameplate sends it back into the painting.

`PaintingObject` does this for any model. To add another thing, see [What's in the scene](#whats-in-the-scene).

### The dancer is generated, not DVF's model

The seven photographs show DVF's model, a real person. Turning her into a figure that walks and dances goes beyond showing a shop's photo of its dress, and nobody has asked her or DVF. So the dancer is made up: SPECS text-to-image made her picture, and image-to-3D made the figure from it. The same steps work on any full-length picture with the arms clear of the body. Before using a real person's picture, ask them.

All of this was prepared before the event. At the 09:30 opening on Thursday, ask what teams may bring in. Do that before using any of it in the entry (see [hack-day.md](../hack-day.md)).

### A real person's photo, brought to life

On December 9 the dancer's steps were tried on Jorge's phone photo of Bo, with Character Animation's moves in place of the sine waves. It works in Preview, with one extra step in front and one at the end, and on Jorge's computer Bo now hangs in the dancer's frame. The photo and everything made from it stay out of this repository, which is public. Ask the person before you do this with their picture.

1. **Redraw them full length.** The photo shows two people, arms crossed, cut off at the shins. Image-to-3D keeps the picture's pose and only what is in it: straight from the photo it made half a figure with folded arms on a black slab. Gemini (`gemini-3.1-flash-image` through the Remote Service Gateway, from a throwaway script in Preview) redrew her from the photo, whole, standing in an A-pose on light grey, with her face, glasses, hair and blazer kept.
2. **Make the figure.** SPECS image-to-3D (`SubmitSpecsAssetJobs`, `standard` output, `high` reconstruction) turned that picture into a figure with a back in about two minutes. The picture on its plain grey background gave a cleaner figure than the same picture cut out on transparency.
3. **Give it a skeleton:** `node rig_person.js figure.glb rigged.glb`, as for the dancer.
4. **Give it moves.** Lens Studio's Character Animation tool only animates Bitmoji and Body Morph characters, but its clips are FBX files of a Bitmoji skeleton, and `animate_person.mjs` carries them onto the figure: `node animate_person.mjs rigged.glb animated.glb WaveDance=wave.fbx HipHop=hiphop.fbx Walk=walk.fbx@0.5-6.5`. `@0.5-6.5` keeps only those seconds of a clip; the library's casual walk turns round after 6.5 s. Each clip becomes an animation in the GLB, and Lens Studio imports it with an `AnimationPlayer` holding every clip. The clips come from the tool's library, a text prompt or a video. Its plugin gets them from `https://ml.snap.com/api/animations` with the Lens Studio sign-in; a clip from the prompt "A cheerful woman greets the audience with a wave, then does a happy little dance with a spin and a bow" was ready within a minute. The library's clips hold the Bitmoji's hips still and move only its feet, so the script finds where her lowest point is in every frame and stands her on the floor from there.
5. **Lighten the clothes.** On the additive display her olive blazer, black trousers and dark hair disappeared: only her hands showed. Lifting the texture's shadows, so black becomes about 30 % grey, made her show up as a pale version of herself.
6. **Put her in the frame.** Instance the GLB under `FigureBody_dancer`, point `DancerController`'s `rig` at it and name her clips: `danceClips` (WaveDance, HipHop, Swing), danced in turn, and `walkClip` (Walk), with `walkClipSpeed` set to what `animate_person.mjs` printed for it (0.61). She steps out of the picture as the dancer does, then dances the clips, walks after you with the walk clip played as fast as she goes, and fades between them and the script's own poses. To put the dancer back, enable `Dancer`, point `rig` at it and empty the two clip inputs.

In SPECS 27 Preview she comes out of the dancer's frame at 165 cm, dances the prompted wave dance, then hip-hop, then swing, and walks after the camera with the casual walk, recognisable by her glasses and hair. Up close her face is soft, like the dancer's. `dancer-out` passes with her and with the dancer. Her photo went to Google (through Snap) for the redraw and to Snap for the figure. She hasn't been on glasses.

## Run it

1. Start the backend and give it an HTTPS address. The Lens can't call plain `http://localhost`.
   ```sh
   cd demo && go run .                              # offline checkout; keys from demo/.env; http://localhost:8026
   cloudflared tunnel --url http://localhost:8026   # prints https://….trycloudflare.com
   ```
   Quick-tunnel URLs change on every run. Wait about 20 s before opening the new URL. If you look it up too soon, macOS caches "not found" for several minutes. Paste the URL into **DressExperience → CheckoutClient → Base Url** and save. The saved project points at the December 9 tunnel, which is gone. `CHECKOUT=store go run .` reads DVF's own totals (about 25 reads, 10 minutes at start). If Cloudflare refuses to make a tunnel, see [The backend from the glasses](#the-backend-from-the-glasses).
2. Open `~/Projects/dress-lens/DressLens.esproj`. Preview is set to SPECS 27 · Interactive. Mouse hover and click stand in for the hand ray. If the Preview panel says it is paused, resume it.
3. Make gateway tokens for Gemini (see below), or skip this and Look uses the middle of the frame.
4. **Reset:** pinch the hanger of the dress that is out.

Look needs `GOOGLE_VISION_API_KEY` on the backend to find where a thing is sold. Without it the panel names the thing, if Gemini answered, or says "Recognition is off".

### Gateway tokens

Gemini is reached through Snap's Remote Service Gateway, which wants a token made from your Lens Studio sign-in. It sits on **RemoteServiceGateway → RemoteServiceGatewayCredentials** in the scene, so it is saved with the project. Never put the project's `Scene.scene` in a public repository.

- **By hand:** in Lens Studio, **Window → Remote Service Gateway Token → Generate**, copy the Google token into the **Google Token** field of `RemoteServiceGatewayCredentials`, and save.
- **With CLAD:** ask it to generate the Remote Service Gateway tokens. It runs `specs-ai-remote-service/actions/generate-and-assign-tokens.ts`, which fills in all three fields; then save.

CLAD's notes say a token lasts about an hour. Ours lasted longer: made at 15:01 on December 2, they still worked at 17:38, 157 minutes later. We don't know when they stop. To find out whether yours has run out, run the `look-choose` test.

## Tests

Eight LEAF scenarios live in `Tests/` (`Assets/Dress/Tests/` in the project). LEAF runs a scenario inside the live Lens with a simulated hand. Open Lens Studio's **LEAF** panel and run them one at a time; each resets the Lens first. They run in the visible Preview panel, from wherever its camera stands: reset that camera first (`MovePreviewCamera` `reset` on "Preview 1"). They need the backend reachable at `CheckoutClient.baseUrl`, except `dancer-out`. In Preview, Look photographs the rehearsal photo wired to `LookMode` (a generated picture of a woman in a T-shirt and jeans with a bag).

| Scenario | What it proves | December 2, in Preview |
| --- | --- | --- |
| `salon-checkout` | Pull Sofia out and it hangs from its hanger. Find the label, choose a size, review, confirm, close, and hang the dress back by its hanger. Choosing a size stops at the review, and the shopping bag only appears once the order is confirmed. | Passed, 24 s |
| `salon-mirror` | Try it on swaps the label for the mirror; the photo button gets an answer from the backend | Passed, 20 s, against a stand-in for FASHN |
| `look-find` | Find it opens the label on a match, Look's panel steps aside, Next match changes the product. Passes with or without Gemini. | Passed, 13 s, with Gemini, against a stand-in for Google Vision |
| `look-choose` | Gemini offers more than one thing to wear, Next steps through each once and comes round, and the one picked is looked up. Fails, saying so, when Gemini doesn't answer. | Passed, 15 s: Gemini offered blue jeans, white t-shirt, brown tote bag |
| `look-reach` | An avatar with a real arm and head can operate Find it | Passed, 5 s |
| `dancer-out` | Pull the dancer out: she is whole, 165 cm tall and on the floor. She dances, a pinch stops and starts her, she walks after a wearer who is too far away, and the nameplate sends her back flat into her picture. The test switches the avatar off for its run. | Passed, 15 s; on December 9 also with Bo and her clips |
| `bo-avatar` | A dress's label offers the avatar. She steps out wearing the dress, and the dress goes back into its photograph. A pinch-drag moves her and the outfit goes along; the ring turns her where she stands. The palm view saves the outfit, takes it off and puts it back on from the closet; a pinch of the hand holding it doesn't press it, and turning that hand over closes it. The nameplate sends her back, still dressed. | December 9: passed, 46 s |
| `house-buy` | Pull the house out: whole, 17 cm, on its stand, in the middle of the view. Its label opens by itself on the catalog's house, with no try-on, and the house steps clear of it. A sweep turns it. Size, total (shipping not included), confirm. With the label closed it comes back in front of you, and the nameplate puts it back flat. | December 9: passed, 22 s |

## What it's made of

| File | What it does |
| --- | --- |
| `Scripts/DressShape.ts` | A dress's shape, the peel and the flat-to-garment morph. It's a line-for-line port of `demo/web/js/shape.js`. |
| `Scripts/DressShapes.ts` | Every dress's silhouette, generated from the product photos by `demo/tools/dress_from_photos.py` |
| `Scripts/DressMesh.ts` | Builds both shells of the dress named by `dressId` with `MeshBuilder` (`DressShells`), places the label, and sizes the hanger to the dress's shoulders. `Wardrobe` builds a second pair of shells to dress the avatar. |
| `Scripts/DressController.ts` | One per photograph: the hem's lift under the pointer, the pull, tear-free and flight to its `HeldAnchor`, sweep-to-turn, finding the back, and hanging the dress back (by its hanger or the nameplate). Only one dress is out at a time. |
| `Scripts/DressUI.ts` | UI Kit building blocks the three panels share: flex rows, text by role, buttons, images, the panel frame |
| `Scripts/DressLabelUI.ts`, `DressMirrorUI.ts`, `DressLookUI.ts` | The three panels, as passive views: each is handed what to show and reports what was pinched |
| `Scripts/LabelCheckout.ts` | The label's logic: sizes, total, confirm and outcome, for a salon dress, a thing like the house, or what Look found. Shows the shopping bag while the label says an order went through, and offers **Put it on Bo** on a dress the avatar can wear. |
| `Scripts/MirrorTryOn.ts` | The mirror's logic: a still JPEG of the reflection (`CameraModule.CaptureSession` on device, the camera texture in Preview), the try-on call and the result |
| `Scripts/LookMode.ts` | Look's logic: photograph, ask Gemini what there is to wear, offer the choice, look the chosen thing up, open the label on the match or say why not |
| `Scripts/DressGemini.ts` | Asks Gemini, through the Remote Service Gateway, for the things to wear in a frame and a box round each. Answers nothing rather than fail. |
| `Scripts/DressCamera.ts` | The one camera request Look and the mirror share. In Preview, Look photographs a rehearsal photo instead. |
| `Scripts/DressAudio.ts` | The sound bank: `DressAudio.play("TearFree")` from any script, and the looping music |
| `Scripts/CheckoutClient.ts` | Calls the demo backend with `InternetModule`: catalog, quote, order, try-on, identify, and a found product's photo |
| `Tests/` | The LEAF scenarios and the steps they share |
| `Textures/<id>/` | Each dress (`front.png`, `back.png`), cut out of DVF's photos, its photograph (`portrait-void.png`) and its caption (`caption.png`), drawn by `demo/web/js/art.js`; regenerate them at `http://localhost:8026/export.html`. `label-tag.png` is shared. |
| `Textures/LookRehearsal.jpg` | The generated photo Look photographs in Preview (`Assets/GeneratedImages/` in the project) |
| `Scripts/DancerController.ts` | The person in the picture: the pull, the step out of the picture, standing, walking and dancing as sums of sines or as Character Animation clips in her model, following the wearer, and going back. As the avatar she stands to be dressed instead, moved by a pinch-drag and turned by the ring at her feet. |
| `Scripts/Wardrobe.ts` | The avatar's clothes: puts a dress on her as an overlay of its own shells sized to her joints, takes it off, and keeps her closet in persistent storage |
| `Scripts/PalmView.ts` | The palm view: a small UI Kit panel beside the left palm, with her side (save, take off) and her closet |
| `Scripts/PaintingObject.ts` | A thing in a painting that isn't worn, such as the house: the pull, flying out to its real size on a stand, turning, stepping aside while its label is open, and going back |
| `Scripts/FloorRing.ts` | A flat ring with marks round it, built with `MeshBuilder`: the ring that turns the avatar, and the house's stand |
| `Models/` | The generated models (`Assets/GeneratedMeshes/` in the project). From SPECS text-to-3D: `GildedFrame.glb`, `DressHanger.glb`, `ShoppingBag.glb`, 2.2 to 2.7 MB each; `fit_frame.js` reshaped the generated frame to fit the photographs. From SPECS image-to-3D: `DancerSource.glb`, the dancer as she arrived, and `Bel05House.glb`, the house, from Mini Keramika's product photo, 7 MB. `rig_person.js` gave the dancer a skeleton: `node rig_person.js DancerSource.glb Dancer.glb` makes the `Dancer.glb` the Lens uses, 6.4 MB. `animate_person.mjs` puts Character Animation clips on a figure `rig_person.js` rigged; run `npm install` in `Models/` once first. |
| `Textures/dancer/` | `reference.png`, the generated picture the dancer was made from; `backdrop.png`, the studio wall in her frame; `caption.png`, her nameplate |
| `Textures/house/` | `backdrop.png`, the painting the house stands in (SPECS text-to-image); `caption.png`, its nameplate; `photo.png`, the shop's photo, shown on its label |
| `Audio/` | The two scripts that generated the sounds and the music. Run them with `node` from a clone of `ls-extensions`; they write WAV files into the project's `Assets/GeneratedSFX/`. |

The scripts in `Scripts/` and `Tests/` are the same files the project uses under `Assets/Dress/`. Edit them here and copy them over, or edit them in the project and copy them back.

## What's in the scene

| Object | Role |
| --- | --- |
| `Gallery` | Nine `Exhibit_<id>` objects on an arc of radius 240 cm around the start, each turned to face it and scaled to 0.88. Sofia is at 0°, then Sasha and Apollo at 28° left and right, Abigail and Sana Two at 56°, Darrius and Nora at 84°. The dancer is at 112° to the right, the house at 112° to the left. |
| `Exhibit_<id>` | `DressController`, wired to its own children, the shared `LabelCheckout` and the camera. Exhibit-local coordinates put the photograph's centre at the origin. |
| `Exhibit_dancer` | `DancerController`. `Portrait_dancer` is built like the others, with `Materials/dancer/Portrait.mat` → `backdrop.png`. `PaintedAnchor_dancer` is where her feet are in the picture. `Figure_dancer` is what the script moves: under it, `FigureBody_dancer` (squashed flat while she is a picture) holds `Dancer`, an instance of `Dancer.glb` with its `Skin` and seventeen joints, and `FigureHit_dancer` is the 50 × 100 × 24 cm box you pinch. On Jorge's computer `FigureBody_dancer` also holds `Bo` (`Assets/Bo/Bo.glb`, not in this repository); `Dancer` is disabled, the script's `rig` points at `Bo` and `avatar` is on. `TurnRing_dancer`, a `FloorRing` with an `Interactable` and a collider, is the ring at her feet: the script keeps it under her and shows it only while she is out as the avatar. |
| `Exhibit_house` | `PaintingObject`, built from a copy of the dancer's exhibit. `Canvas_house` shows `Textures/house/backdrop.png`. `Figure_house` is what the script moves: `FigureBody_house` (squashed flat while it is painted) holds `House`, an instance of `Bel05House.glb` one unit tall, `FigureHit_house` is the box you pinch, and `Stand_house` is a `FloorRing`. `PaintedAnchor_house` is where its base stands in the picture; its scale is its painted height. |
| `Portrait_<id>` | 90 × 120 cm canvas (`Materials/<id>/Portrait.mat` → `portrait-void.png`). `Frame_<id>` holds the frame model, 108 × 140 cm, set 2 cm behind the canvas so its backing is hidden. On its bottom rail are `Nameplate_<id>` (a dark plate) and `Plaque_<id>` (the caption, `Materials/<id>/Plaque.mat` → `caption.png`); `PlaqueReset_<id>` is their hit box. |
| `PaintingAnchor_<id>` / `HeldAnchor_<id>` | Empty objects that set where the dress sits in the photograph (scale = its height there in cm) and where it hangs once pulled: straight out from the photograph, 45 cm, at 4/3 the size. |
| `Dress_<id>` | `DressMesh` (`dressId`) builds `dress-front` and `dress-back` at runtime with unlit, two-sided `AlphaTest` materials (`Materials/<id>/Front`, `Back`). Its children: `HemHit_<id>` (pull target), `GrabVolume_<id>` (turn target, skirt only, so it doesn't cover the label), `LabelTag_<id>` with `TagQuad_<id>` and `TagHit_<id>`, `Hanger_<id>`, which holds the hanger model, and `HangerHit_<id>`, the box round the hanger that is pinched to hang the dress back. |
| `LabelPanel` → `LabelFrame` | `DressLabelUI`. The script puts `LabelPanel` in front of the wearer; `LabelFrame` carries the UI Kit Frame and stays at its origin. |
| `Mirror` → `MirrorFrame` | `DressMirrorUI`, placed the same way |
| `LookPanel` → `LookFrame` | `DressLookUI`, 1 m ahead and 36 cm down, tilted up 14° |
| `OrderBag` | Holds the shopping bag model; `LabelCheckout` shows it and keeps it beside the label |
| `DressExperience` | `CheckoutClient`, `LabelCheckout`, `MirrorTryOn`, `DressAudio` and `LookMode` (with the rehearsal photo) |
| `Wardrobe` | `Wardrobe`, wired to the dancer's `DancerController` and the shared `LabelCheckout`; `wearerName` is "Bo" |
| `PalmPanel` | `PalmView`. The script keeps `PalmPanel` beside the palm and builds the panel on a `PalmFrame` child when the Lens starts. |
| `RemoteServiceGateway` → `RemoteServiceGatewayCredentials` | The gateway tokens Gemini is called with. The package's demo objects, which arrive with it, were deleted. |
| `LeafIndex` | Registers the LEAF scenarios |

Everything a panel shows is built by its script when the Lens starts, from UI Kit parts: a `Frame`, flex layouts, `Button`s, a `Spinner`. The Hierarchy shows the panels' hosts and nothing under them until the Lens runs.

To add a dress: add it to `demo/catalog.json`, run the tool and the export page, copy `lens/Textures/<id>/` and `Scripts/DressShapes.ts` into the project, duplicate an exhibit's materials under `Materials/<id>/` and point them at the new textures, then build an `Exhibit_<id>` like the others and give it a place on the arc.

To add a thing that isn't worn: add it to `things` in `demo/catalog.json`, with the same fields as a dress (and `shipping_varies: true` if the shop prices shipping at its checkout). Make its model, for example with SPECS image-to-3D from a product photo on a plain background. Then duplicate `Exhibit_house`, put the model under `FigureBody_<id>` scaled to one unit tall, give the canvas its own picture, and set `productId`, `heightCm` and `photo` on its `PaintingObject`. `PaintedAnchor_<id>` sets where it stands in the picture and how tall it is painted there.

## How CLAD was used

CLAD is a plugin of skills and agents (`ls-clad`, from [ls-extensions](https://github.com/lens-studio-devs/ls-extensions)) plus the MCP server built into Lens Studio. The rebuild followed its skills by hand, from a clone in `~/Projects/ls-extensions`, and drove Lens Studio through the MCP server. Its one-prompt builder wasn't used, because the Lens already existed.

| CLAD skill | What it gave the Lens |
| --- | --- |
| `lens-studio-router`, `lens-studio-field-notes` | The readiness check, the rule that the scene is written through one tool, and the check list for "done" |
| `specs-build-ui` | The three panels in UI Kit 4.0, sized and placed by its spatial design guide: 1.1 m away, dark, light text, targets of 4 to 6 cm |
| `icon-selector`, `font-selector` | The hanger, camera and focus icons; DM Serif Display for product names |
| `build-sfx`, `build-music`, `specs-audio` | 18 cues and a 44 s loop, all synthesised, and which of them play in low-latency mode |
| `build-mesh` | Three models from SPECS text-to-3D: the gilded frame, the hanger and the shopping bag. Its tools measured them, sized the hanger and the bag, and marked which way each faces. |
| `build-image` | The rehearsal photo, from SPECS text-to-image |
| `specs-ai-remote-service` | The Remote Service Gateway package, its credentials and tokens, and the Gemini call |
| `specs-camera`, `specs-internet` | Look's camera request and how a frame is encoded and sent |
| `scene-construction` | Every scene change of ours, through `VirtualScene` |
| `specs-preview-interaction`, `verify-preview` | Driving Preview with a simulated hand and judging the captures |
| `specs-leaf-write-scenarios`, `specs-leaf-run-in-preview` | The six scenarios |

The generated models, the generated photo and Gemini all need Lens Studio signed in to SPECS (profile menu, top right). Still unused: voice input, which only runs on the glasses, Gemini Live, shader and VFX graphs, the performance tools and publishing.

To work on the Lens with CLAD yourself, open the project in Lens Studio and run `claude` in `~/Projects/dress-lens`. The `ls-clad` plugin is installed for Jorge's user on his Mac since December 9. On another computer, install it first:

```text
/plugin marketplace add lens-studio-devs/ls-extensions
/plugin install ls-clad@ls-extensions
/reload-plugins
```

`/mcp` should list `lens-studio`; the first time, Claude Code asks whether to use the project's server, and you say yes. The server listens on `localhost:50040`, and Lens Studio writes the connection details to `.mcp.json` in the project. A useful first prompt: *"Run the LEAF scenario salon-checkout in Preview and show me the Preview panel at each step."*

## Learned building it

- **The display fits less than you think.** At 1.1 m it shows 53 × 77 cm. The old hall put the first pair of paintings 36° off to the side, out of view. On an arc each photograph faces you and fits, caption included.
- **Dark reads as see-through.** Preview simulates the additive display. A dark photograph shows as its lit parts only: the frame, the dress and the wearer's skin. That suits the photographs with a dark void where the dress is. A dress that is mostly dark, such as Apollo's dark floral, shows as its flowers.
- **A UI Kit Frame remembers the facing it first appeared with.** Its spawn animation is built once from its host's pose; hide it, move the host and show it again, and by UI Kit's source it replays with the old facing. We designed around that without seeing it: each panel's Frame sits on a child that never moves, and the script moves the parent.
- **Small targets far away don't register.** Hand rays never picked a 7 × 5 cm button at about 1.5 m. So the label comes to 1.05 m, and its chips are 5 cm.
- **A finger leaving one chip can press the next.** In Preview the simulated hand, opening after a pinch on the **›** chip, pressed the size chip beside it 0.2 s later, which by then showed a different size. The size chips ignore pinches for one second after the sizes change.
- **`InteractableManipulation` won't turn the dress from a distance.** Its one-hand rotation only works with Direct (touch) targeting, and the dress hangs out of reach. `DressController` turns the dress itself: the sideways sweep of the pinching hand, as an angle from the camera, times `turnGain` (3.5).
- **Use the hand position to turn, not the hit point.** A plane-cast hit point stops moving once the dress is edge-on, so the turn stalled near 90°. The hand's `startPoint` keeps working.
- **In Preview, pull across the view, not toward you.** The editor reports where the hand ray meets a plane facing the camera, so a pull straight at the camera moves nothing.
- **LEAF needs the visible Preview panel running.** While it was paused, listing scenarios hung with no error.
- **A LEAF drag fails when the thing dragged goes away.** The hem stops being pinchable the moment the dress tears free, partway through the drag. The scenarios catch that and check that the dress came out.
- **Lens Studio's PBR preset has no alpha test**, so the dress uses the Unlit preset with blend mode `AlphaTest`, which cuts the neckline and straps out cleanly.
- **The project saved on December 1 showed Sofia's dress in every frame.** Each dress's materials pointed at Sofia's textures on disk. They now point at their own, and the saved files were checked.
- **Text-to-3D gives the look, not the proportions.** Asked three ways for a slim gilded frame, it gave mouldings 15 to 22% of the frame's width, and one frame came back landscape. `Models/fit_frame.js` keeps the generated frame's corners and stretches the runs between them, so the opening is the photograph's and the moulding is 10 cm.
- **Naming what you don't want can put it there.** The first shopping bag was asked for with "text, logo, lettering" as things to avoid, and came back with nonsense lettering on its side. Asked again with no list of things to avoid and "smooth blank paper on every side", it came back plain.
- **"Polished brass" came back as wood.** The hanger has a brass hook and wooden arms. We kept it.
- **The Remote Service Gateway package brings a demo and a prompt.** Installing it put its whole demo in the scene: a guide panel, examples for five services and a microphone recorder. Lens Studio also asked permission for the token plugin inside it. While that prompt waited, every scene change failed with "Invalid transition from Immutable to Mutable"; answer it first. We deleted the demo and kept its credentials object.
- **A flex row takes the children it finds enabled when it starts.** UI Kit's `FlexLayout` looks for its items once. A button hidden at that moment is never laid out; shown later, ours sat under its neighbour. Look's one-button and two-button layouts are two rows, switched whole.
- **Gemini was quick and its boxes were tight.** In Preview the panel changed about 2 s after the pinch. On the rehearsal photo the boxes cropped to the jeans, the T-shirt and the bag with little to spare. The Lens prints the names and boxes, never the picture.
- **In Preview, a simulated Hover followed by a Pinch pressed a UI Kit button twice.** A Pinch alone pressed it once, and so does LEAF's hand.
- **A backend that is down at launch no longer needs a restart.** The Lens asked for the dresses once, as it started; if that failed, every label said "The shop isn't reachable" until the Lens was restarted. Now the label asks again each time it opens without the dresses. Checked by stopping the backend, opening a label ("The shop isn't reachable"), starting the backend and opening the label again ("Choose a size").
- **An open panel blocks what is behind it.** With the label open, pinches aimed at the dress's tag behind it are stopped by the panel. Close the label first.
- **The nameplate hid behind the dress it resets.** Once the caption moved onto the frame, a dress hanging 40 cm in front covered it from where you start, and the pinch was refused ("Blocked by GrabVolume"). The hanger is now the way back: it is always in view above the dress.
- **While signed in, Lens Studio resets every Preview when it renews its sign-in.** It did at 16:15, in the middle of a recording, and scheduled the next for 50 minutes later.
- **A picture of a person becomes a 3D figure in about two minutes.** SPECS image-to-3D turned a generated full-length picture into one textured mesh of about 7,800 triangles, back included. It keeps the pose of the picture, so the picture was asked for in an A-pose: arms away from the body, feet apart.
- **The figure needs a skeleton, and nothing here gives it one.** Lens Studio has no auto-rigger, and CLAD's only rigging route needs Blender, which this Mac doesn't have. `rig_person.js` does it in 0.1 s: it reads the outline for the neck, the hands and where the legs part, places seventeen joints, gives every vertex to its nearest bone, then spreads each bone's hold along the surface so joints bend softly. Lens Studio imported the result with its `Skin` and joints, and turning a joint in a script bends the mesh.
- **Spread weights along the surface, not through the air.** Weighting by plain distance let an arm drag the side of the torso it hangs beside.
- **Generated figures don't stand the same way twice.** The first stood with her arms 20° out; the second with one arm 45° out, the other 60°, and her feet half a metre apart. `DancerController` measures the model when the Lens starts and turns each shoulder, elbow and hip to one relaxed stand, so the same walk and dance fit both.
- **Red clothes and dark hair almost vanish on the display.** The first figure wore a red jumpsuit and had dark hair; in Preview the room showed through her legs. The second wears ivory and gold and has silver hair, and reads as solid.
- **Her face is the weak part.** At 7,800 triangles and one texture, the first figure's eyes were dark smudges. The second has a fringe over her eyes, which hides it.
- **A copied material is the same material.** A `.mat` file carries its own id inside it. Copies of another exhibit's materials couldn't be found by Lens Studio until the ids inside them were replaced.
- **After a LEAF run times out, the next one is cancelled.** A run that hung behind a paused Preview left a request waiting; the first run after resuming was cancelled and the second hung. A short scenario (`look-reach`) cleared it.
- **A closed UI Kit Frame disables its own object.** Its `despawn()` ends with the Frame's scene object switched off, and every script on that object stops with it. The palm view watched for the palm from the object it switched off while closed, so it never opened. It now sits on the parent and builds the Frame on a child.
- **The hand holding a panel can press it.** In Preview, the left hand closing into a pinch pressed a button on the palm view floating over its own palm. The panel now floats beside the palm, toward the middle of the view, and ignores presses once the palm has turned away.
- **The display can't hold a thing and its label at once.** The house first came out 62 cm away, 16 cm to the left and 28 cm down, with its label opening at once. That put most of it about 24° below the line of sight, outside a display 39° tall. It now stands in the middle of the view and steps aside only while its label is open.
- **LEAF runs from wherever the visible Preview's camera stands.** With "Preview 1"'s camera left 1.6 m back and turned 10°, `look-reach`'s IK hand pinched Look's frame instead of **Find it**. After resetting the camera it passed.
- **A long size name moves the size to a wide chip.** "17 cm" is longer than three letters, so the house's one size is on `WideSize0`, not `Size0`.

## Check these on the glasses first

- **Fit:** does a framed photograph 2.4 m away, and a dress pulled to 2 m, sit inside the view? From the start the frame is 22° wide and 29° tall; CLAD's guide gives the display as 27° × 39°.
- **The models:** does gold read as gold on the display, and do seven frames of about 4,000 triangles each cost frame rate?
- **Pulling the hem:** does it feel connected? On device the pull follows `startPoint` and in the editor `planecastPoint`, as in Snap's pinch-pull recipe. If the pull feels detached, try `targetHitInfo.hit.position`.
- **Turning:** is `turnGain` right for a real hand? A 20 cm sweep at arm's length should turn the dress about 90°.
- **The panels:** can you read them, and hit their buttons, in the room's light? Are the label's small lines large enough?
- **Sound:** are the cues and the music at the right level on the glasses' speakers? Nobody has heard them: they were checked by their levels only.
- **Look:** Preview's camera shows nothing, so the camera path has never seen a real frame. Which camera does `Right_Color` give, is the middle of its frame where the wearer looks, and how long does a look-up take over the venue's network?
- **Gemini:** does the gateway token work from the glasses, and for how long? Gemini has seen one generated photo. Does it box the thing you are looking at in a real room, with several people in view?
- **The mirror:** does a photo of your reflection, taken through the glasses, show enough of you for FASHN (head to knees)? Which still size does the camera offer, and how long does the first capture take?
- **The dancer:** is the floor where the Lens thinks it is (155 cm under your head at launch)? Is she the right size beside you, and can you see enough of her at 1.9 m? Does a skinned figure of 7,800 triangles cost frame rate? Pulling her toward you has only been tried as a pull across the view.
- **Bo:** does the dress laid over her read as worn on the display, or as a red shape in front of her? Does a pinch-drag move her where you expect? On device her move is the hand's travel times her distance over 45 cm.
- **The palm view:** does it open when you turn your left palm toward you, sit clear of your fingers, and stay shut when you don't mean it?
- **The house:** at 55 cm and 12 cm below your eyes it is nearer than everything else in the Lens. Is it comfortable to look at, and does it fit the view with its stand?

## The backend from the glasses

`CheckoutClient.baseUrl` must be an HTTPS address the glasses can reach. Plain HTTP needs Experimental APIs, and a Lens that uses them can't be published.

- **Tunnel the laptop.** Used for the Preview runs. A Cloudflare quick tunnel needs no account, but the URL changes on every run. `ssh -R 80:localhost:8026 nokey@localhost.run` gives an HTTPS URL too; on December 2 it changed its address within minutes and throttled. On December 9 Cloudflare refused new quick tunnels (HTTP 429) for at least 17 minutes, and localhost.run's address changed after about 15 minutes. Pinggy, `ssh -p 443 -R0:localhost:8026 free.pinggy.io`, promises a fixed HTTPS address for 60 minutes without an account.
- **Deploy `demo/` to an HTTPS host.** It's one Go binary with its assets embedded. Set `CHECKOUT=store` and the keys on the host, never in the Lens.
- **Snap Cloud edge function.** The Thursday 15:30 workshop covers calling backends "without running a server of your own". The port is `quote` and `order` from `demo/ophelia.go`, about 150 lines. Keep the server-side quote store and the rule that an `unknown` outcome is never retried.
