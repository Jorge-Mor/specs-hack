# Learning log

## Next practice sessions

| Status | Practice | How to tell it worked |
| --- | --- | --- |
| Done 2026-12-02 | Open a SPECS 27 project and connect CLAD | CLAD's skills, followed from a clone in `~/Projects/ls-extensions`, rebuilt the Lens over Lens Studio's MCP server, and its five LEAF scenarios pass in Preview. The `ls-clad` plugin (1.1.0) was installed in Claude Code on 2026-12-09. [Steps](lens/README.md#how-clad-was-used) |
| Done 2026-11-29 | Compile `lens/Scripts` in the Fetch sample | `RecompileTypeScriptTool` reports "TypeScript compilation succeeded!" |
| To try | Study a ShotScout session | Link one original prompt or session and describe the corresponding behavior you can see in the submission video. |
| Browser ✓ · Preview ✓ · glasses to try | Pull a dress from a flat portrait | The hem follows the grab, the dress separates, and the picture shows where it came from. |
| Browser ✓ · Preview ✓ · glasses to try | Rotate, release, and re-grab | A new wearer finds the back detail and can repeat the interaction after reset (pinch the hanger). |
| Browser ✓ · Preview ✓ · glasses to try | Inspect a product label | Available sizes and the total are visible before confirmation. A sold-out option cannot be purchased in the fixture. |
| Preview ✓ (real Gemini, stand-in for Vision) · glasses to try | Find what you're looking at | Pinching Find it names the things to wear in view. Picking one opens the label on a product, or says why not. |
| Preview ✓ · glasses to try | Pull the person out of a picture | She steps down to the floor at her real height, dances, walks after you when you move away, and goes back when you pinch her nameplate. |
| Preview ✓ · glasses to try | Dress the avatar | "Put it on Bo" on a dress's label puts the dress on her; she can be moved and turned; the palm view saves the outfit and puts it back on from her closet. |
| Preview ✓ · glasses to try | Pull something that isn't a dress out of a painting and buy it | The house stands in front of you at its real 17 cm, turns, steps aside for its label, and the order goes through. |
| To try | Three new wearers in the browser rehearsal | The rehearsal log says how many saw the back **on their own**. Don't mention the back. |
| On device | Hand tracking and legibility | A new wearer can find the hem and read the label in the room lighting. Capture what Preview missed. |

## Open questions

- What project code, original models or existing services may teams bring? The organizers explain the rules at the 09:30 opening on Thursday. Record their exact answer and who gave it here.
- Which dress can we show accurately from both sides, and which product and size identifiers go with it? **Answered November 30:** DVF Sofia Dress, Signature Red, €615 at [DVF Belgium](https://dvfbelgium.com/en/products/sofia-dress-1) (Shopify; XS and S in stock, M, L and XL sold out), built from DVF's front and back product photos.
- What physical backing makes the empty patch believable when the dress leaves the painting? **Lead from the optics simulation:** print the portrait with a dark void where the dress is. An additive display can't darken a print, so the virtual dress over a bright print washes out to pink. Over the void it stays vivid, and once it's gone the void reads as a hole. Check this on the glasses.
- Does the venue Wi-Fi isolate clients, and which HTTPS route will the Lens use to reach the backend?
- How often does a camera picture of a garment find that garment for sale? Recognition has only run against a stand-in for Google Vision. Try ten garments with a real key and record how many come back exact, closest and not at all.
- How long does a Remote Service Gateway token last, and does one made in Lens Studio work on the glasses? CLAD's notes say about an hour; ours still worked after 157 minutes. Run the `look-choose` test a few hours after making tokens and record what happens.
- Where is the floor? The dancer stands 155 cm below where the wearer's head was at launch. On the glasses, try `specs-world-query` to find the real floor, and record whether her feet meet it.
- May a real person's picture be used for the dancer? Ours is generated. Ask DVF before making their model dance.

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

### 2026-12-09 · Bo tries the dresses on, and a house comes out of its painting

- Environment: Lens Studio 5.25.0, signed in. SPECS 27 Preview (the headless one, and "Preview 1" for LEAF), driven over Lens Studio's MCP server with a simulated hand. Backend: fixture checkout, with FASHN switched off for the mirror test so it cost nothing. Tunnels: Cloudflare refused new quick tunnels (HTTP 429), so localhost.run, then Pinggy.
- Asked for: "the photo of bo is the avatar that tries on the clothes in a 3d space that we can spin her around and move her around and save that outfit onto bo for later looking. But in general it should be for anything on a painting real or fake… it should be able to work even if the painting had like a building on it. pulling it off and seeing it in real space and the ability to buy it is important." Chosen with Jorge: the dress goes onto her as a live overlay, the other thing is a building, and the video comes after the build. Jorge also asked for a closet side in a palm view.
- Made:
  - Avatar mode in `DancerController` (`avatar`, `turnRing`): out of her picture she stands where she lands and looks at you. A pinch-drag moves her across the floor; sweeping the ring at her feet turns her.
  - `Wardrobe`: **Put it on Bo** on a dress's label puts a second pair of the dress's own shells on her body, sized from the dress to her joints. The dress itself goes back into its photograph, and she steps out of her frame if she was in it. Her closet holds four outfits in persistent storage.
  - `PalmView`: the left palm toward you opens a panel beside it, with her side (save, take off) and her closet (pinch one to put it on).
  - `PaintingObject` and a ninth exhibit, "Evening on the Square": a painting from SPECS text-to-image with a house standing in it, a 3D model pressed flat (SPECS image-to-3D from the shop's photo of Mini Keramika's BEL 05, €67.25). Pulled, it comes to stand 55 cm in front of you at its real 17 cm on a stand. Its label opens 1.2 s later, and the house steps down to the left, clear of it, until the label closes.
  - Backend: `things` in `demo/catalog.json`, quoted and ordered like a dress, with `shipping_varies` for a shop that prices shipping at checkout. Two Go tests: a thing can be quoted, and a thing can't take a dress's id.
  - The label shows **Mirror** and **Put it on Bo** side by side, and has no try-on for a thing.
  - `~/Projects/bo-experiment/bo-tries-it-on-and-the-house.mp4`: 66 s, 1080 × 1230, captioned, no sound. The camera turns across the dresses, Sofia is pulled out and turned to her label, **Put it on Bo** sends the dress back into its photograph and Bo steps out of her frame wearing it, she is moved and turned, the palm view saves the outfit to her closet, the camera turns to the house, which comes out and is bought. Outside the repository, like everything else made from her photo.
- Observed in Preview, in a last run after every change: `salon-checkout` (26 s), `salon-mirror` (20 s, with FASHN off on the server), `house-buy` (22 s), `bo-avatar` (46 s), `dancer-out` (17 s) and `look-reach` (6 s) passed. `look-find` and `look-choose` weren't run: the server had no recognition. Captures show the house standing in its painting, out on its stand in the middle of the view, aside of its label, and ordered with the bag; Bo in Sofia's dress, moved, turned, and the palm view's closet listing "Sofia Dress · on".
- Went wrong on the way:
  - The palm view never opened under LEAF. It watched for the palm from the object a closed UI Kit Frame switches off. It now sits on the parent.
  - In Preview the left hand, closing into a pinch, pressed a button on the palm view over its own palm. The panel now sits beside the palm and ignores presses once the palm has turned away.
  - As first built, the house came out 28 cm below the eyes with its label open at once: about 24° down, outside the display's 39° height. It now stands in the middle of the view and steps aside only while its label is open.
  - `house-buy` looked for the size chip `Size0`; "17 cm" is a long size name, so it is on the wide chip `WideSize0`.
  - `look-reach` failed twice, each time with its IK hand about to pinch Look's frame instead of **Find it**: once with "Preview 1"'s camera left 1.6 m back and turned 10°, once, after the camera was reset, while the tunnel was down. It passed the other six times.
  - localhost.run's free address changed after about 15 minutes, and the Lens's catalog requests got HTTP 502. Pinggy's free tunnel promises one address for 60 minutes.
  - `PreviewInteractTool` answered "Interactable is disabled" to pinches on the label's buttons that it had in fact pressed: the label moved on to the next step each time.
  - The first take of the video lost every pull: the interaction tool said "Timed out waiting for onTriggerStart" while frames were being captured, as the label tag's pinch had on December 2. The capture loop now waits while each hand action starts.
- How the video was recorded: for the recording only, `DressController`, `DancerController`, `PaintingObject`, `Wardrobe` and the shopping bag ran ten times slower in the project's copies, the hand's drags were ten times longer, and the closet started empty. Every take plays at ten times its recorded speed, so the Lens's own motion and the hand's are at real speed; UI Kit's panel animations weren't slowed and play ten times too fast. Afterwards the scripts were copied back from the repository, the project was saved, and `house-buy` (23 s) and `bo-avatar` (46 s) passed again at normal speed.
- Not tried: the glasses; FASHN's AI photo of Bo in a dress; a dress that drapes on her; buying the house from the shop itself (`CHECKOUT=store`).
- Next: on the glasses, check that the dress reads as worn on Bo, that the palm view opens and stays clear of the fingers, and that the house at 55 cm is comfortable to look at.

### 2026-12-09 · Bo steps out of the frame and dances

- Environment: Lens Studio 5.25.0, signed in. SPECS 27 headless Preview, driven over Lens Studio's MCP server with a simulated hand. Backend not running; the dancer doesn't need it.
- Asked for: let `DancerController` play Bo's Character Animation clips, put her in the dancer's frame, "and record a video of her coming out of the frame and dancing".
- Made:
  - `DancerController` plays clips from the figure's `AnimationPlayer` when `danceClips` and `walkClip` name them: the dances in turn, the walk at the speed she is walking. The script still poses her in the picture, stepping out, standing, backing off and going back, and fades over 0.4 s whenever the source changes. It now runs in `LateUpdate`, after the player has set the clip's pose, so it can read that pose and fade it. With no clips named, the dancer moves as before.
  - `animate_person.mjs` stands each frame on the lowest point of the posed mesh, keeps a stretch of a clip with `@from-to`, and prints how fast a clip's steps would carry her.
  - On Jorge's computer the dancer's frame holds Bo (`Assets/Bo/Bo.glb`), with WaveDance, HipHop and Swing to dance and the casual walk's first 6.5 s to walk with. The dancer is disabled beside her. The project is saved.
  - `~/Projects/bo-experiment/bo-steps-out-and-dances.mp4`: 26 s, 1080 × 1230, captioned, no sound. Bo in the frame, the pull, the step out, the prompted wave dance and hip-hop. Outside the repository, like everything else made from her photo.
  - `~/Projects/bo-experiment/bo-from-painting-to-stepping-out.mp4`, asked for next: 22 s, the same size, from the wearer's place. The view turns from Sofia to Bo's frame, holds on her as a painting, she looks back when pointed at, the pull, and the camera backs away as she steps out, ending on the wave that opens the wave dance. The turn was captured a frame per camera step; the rest as above.
- Observed:
  - `dancer-out` passed with the dancer before the swap, and twice with Bo after it.
  - The library's clips hold the Bitmoji's hips still and move only its feet. The first bake took the lowest the feet went as the floor, which in hip-hop is the standing pose at either end, so for the rest she floated 12 to 22 cm up. Standing every frame on the mesh's lowest point keeps her within 2 cm of the floor in every clip; hip-hop turned out to be danced in a deep crouch.
  - The library's walks are on the spot already. The casual walk carries her 0.61 of her height a second, close to the dancer's 85 cm/s, so it plays at 0.85 speed; it turns round after 6.5 s, so only that much was kept.
  - The prompted clip is in metres and the library's in centimetres; the bake measures each in its own units. Her lowest point stayed within 2 cm of the floor through the prompted spin and bow too.
- How it was recorded: the capture tool gave 1.5 frames a second. For the recording only, she ran ten times slower in the project's copy of the script, her clips at a tenth of their speed, and `followBeyond` was 10 m so the wider camera didn't send her walking; afterwards the script was copied back from the repository and `followBeyond` set back to 280. The pull plays at twice real speed, her part at her real speed; the gaps were filled by ffmpeg's motion interpolation. Captions were drawn with AppKit, because this ffmpeg has no text filter.
- Not tried: a clip from a video of Bo, anything on the glasses, and whether the prompted dance's bow reads as one at 2 m.
- Next: on glasses, check she is visible in room light and where the floor really is; then a ten-second video of Bo dancing through Character Animation's video capture.

### 2026-12-09 · Bo's photo comes to life with Character Animation

- Environment: Lens Studio 5.25.0, signed in. SPECS 27 Preview, driven over Lens Studio's MCP server. SPECS image-to-3D, Gemini through the Remote Service Gateway, and the Character Animation tool's service. Node and three.js on the Mac; no Blender.
- Asked for: "from a still image or painting we are able to actually animate the person and make them come to life using the Character Animation and 3D Asset Generation", tried on a phone photo of Bo.
- Made: `lens/Models/animate_person.mjs`, which puts Character Animation clips on a figure rigged by `rig_person.js`. Bo's figure, clips, renders and a 41 s video are in `~/Projects/bo-experiment/`, outside the repository because the photo is of a real person and carries its GPS position.
- Tried on the way:
  - Image-to-3D straight from the photo, twice: once asked to keep the crossed arms, once asked for an A-pose. Both kept the photo's pose and stopped at the legs. The first came back flat, 1 cm deep, with a garbled face; the second had depth but stood on a black slab made from the transparent padding.
  - Gemini (`gemini-3.1-flash-image`) redrew her full length in an A-pose on light grey, in 4 to 9 s, keeping her glasses, hair, smile and blazer, down to the patch on its sleeve. The Lens printed the picture to the log in base64 lines, because Preview has no other way out.
  - Image-to-3D from that picture, twice: cut out on transparency, and on its grey background. Both stood whole with a back. The cut-out one had dark shapes like headphones over her ears and pale hands; the grey one is the one used.
- Observed:
  - The Character Animation tool can't animate a generated figure, only Bitmoji and Body Morph characters. Its clips are FBX files of a 96-bone Bitmoji skeleton in a T-pose. `animate_person.mjs` gives each of the figure's seventeen bones its Bitmoji bone's turn away from rest, so no bone names or rest poses need to match. It took under a second for five clips.
  - Checked first on the existing dancer: the hip-hop clip played in Preview from the imported GLB, with no script, because Lens Studio gives the import an `AnimationPlayer` holding every clip.
  - Library clips used: hip-hop dancing, swing dance, showing off new clothes, walking the runway. A clip from a text prompt was ready within a minute of asking.
  - In Preview Bo was invisible at first: on the additive display only her hands showed. With the texture's shadows lifted she dances hip-hop and the prompted wave dance in front of Sofia's frame, recognisable by her glasses and hair, pale and see-through.
- Went wrong on the way:
  - A figure placed at 2.6 m stood behind the photographs, which hang at 2.4 m: only her legs showed under Sofia's frame.
  - The imported figure carries a scale of 100, so a holder scaled to 150 made her 150 m tall, with the camera inside her.
  - `CaptureRuntimeView` with `isolate` hides the lights too, so a lit figure comes out as a black silhouette.
- Not tried: a clip from a video of Bo moving, which the tool also accepts; anything on the glasses.
- Next: let `DancerController` play clips instead of its sine waves, so any figure can use them (done the same day, above); then try a ten-second video of the real person dancing.

### 2026-12-02 · The walk-through again, with the dancer

- Environment: Lens Studio 5.25.0, signed in. SPECS 27 headless Preview, driven over Lens Studio's MCP server with a simulated hand.
- Asked for: "record a new video walk through that includes the dancer and push it to the repo".
- Made: `media/dress-lens-walkthrough.mp4`, 147 s, 1080 × 1240, captioned, no sound, 7 MB. Up to 96 s it is the earlier recording's shots, unchanged. The next 40 s are new: the turn to the eighth frame, the pull, the step out, the dance, a pinch to stop her and one to start her, her walking after the wearer, and the nameplate sending her back.
- How: with her on screen the capture tool gave about 1.4 frames a second, far too few for a dance at 84 beats a minute. For the recording only, `DancerController` ran eight times slower, and the video plays those shots eight times faster. She moves at her real speed, at 11 to 15 frames a second. The end card says so.
- Changed in the Lens: pulled, she now comes 22 cm out of the canvas, an eighth larger and half as thick as she will be. It was 10 cm and 6%, which the first take barely showed.
- Observed: after the slow-down was taken out, the script in the project matched the repository's, and `dancer-out` (15 s) and `salon-checkout` (24 s) passed at normal speed.
- Went wrong on the way:
  - The pinch on the nameplate was refused twice. First she stood between the camera and her frame ("Blocked by FigureHit_dancer"). Then it was "Blocked by InteractionPlaneColliderRoot", which we take to be a panel the line to the nameplate crossed. It worked from 2 m to her side, with the line passing 55 cm from her.
  - From one camera position another exhibit's frame filled half the picture: the camera was standing in it.
  - The drag tool returned about four seconds after she had torn free, so the pull shot ended with frames of the step out. They were moved to the step-out shot by the time she printed "she is out of the picture".
- Not shown: the mirror, the sound, and her stepping back when walked into.
- Next: record her on the glasses.

### 2026-12-02 · The person in the picture

- Environment: Lens Studio 5.25.0, signed in. SPECS 27 Preview, driven over Lens Studio's MCP server. SPECS text-to-image and image-to-3D. No Blender on this Mac.
- Asked for: "grab a physical person off that painting and also make them real and animated… dance or walk with me in this AR world".
- Prompt for her picture: "Full-length studio photograph of a young woman dancer with a silver-blonde bob haircut, wearing a bright ivory sleeveless jumpsuit with wide straight trousers, a gold belt and gold flat shoes, a sharp detailed face with a warm smile, standing straight and facing the camera in an A-pose, arms held away from her body with relaxed open hands, feet apart, whole body visible from the top of her head to her shoes, plain dark grey studio background, soft even lighting". The cut-out of that picture went to image-to-3D as the reference.
- Observed: the figure came back in about two minutes, 7,800 triangles, with a believable back. `lens/Models/rig_person.js` rigged it in 0.1 s, and Lens Studio imported the result with a `Skin` and seventeen joints. In Preview she came out of her frame, stood 165 cm tall on the assumed floor, danced, stopped and started on a pinch, stepped back from a camera 55 cm from her, and went back into the picture. Following was watched with the first figure: the camera moved 3.5 m away, and she walked 160 cm and stopped 1.9 m from it. All six LEAF scenarios passed with the figure now in the Lens: `dancer-out` 15 s, `salon-checkout` 24 s, `salon-mirror` 20 s, `look-find` 13 s, `look-choose` 15 s, `look-reach` 5 s.
- Tried on the way: five pictures, four of them turned into figures. A red dress: her legs were together, and she wasn't rigged. A red jumpsuit with dark hair: rigged and animated well, but the display showed the room through her and her eyes were smudges. A cartoon figure with a big head: the clearest face, but not tried, because the script assumes adult proportions. An oil painting: left as a picture. The ivory jumpsuit is the one in the Lens.
- Went wrong on the way:
  - Weighting each vertex by its distance to the bones let an arm pull the torso beside it. Giving each vertex to one bone and then spreading along the surface fixed it.
  - The second figure leaned and held her arms almost level. The script took an arm for her body's middle, and put her shoulder joints out by her hands. It now finds the middle at the hips and the head, and keeps shoulders a shoulder's width from it.
  - Copies of another exhibit's materials carried the original's id inside the file, and Lens Studio couldn't find them.
  - A pinch released away from where it began arrives as a different event, `onTriggerEndOutside`. Without it the dancer stayed half out of her canvas. The dresses had the same gap and got the same fix.
  - The visible Preview was paused again, and LEAF hung for 300 s. After resuming, the next run was cancelled and the one after hung too; running `look-reach` cleared it.
  - While removing a test server, a too-broad `pkill` stopped both backend services for about a minute.
- Not tested: anything on the glasses. The floor is a guess. A pull toward yourself, which Preview can't express. Her face up close on the display. Frame rate. Whether she walks through furniture: she does, nothing stops her.
- Not built: a floor found with `specs-world-query`, a shadow under her feet, music she keeps time with, a second dance.
- Next: put it on glasses, and decide whether the person should come out of the dress photographs themselves, which needs DVF's say-so.

### 2026-12-02 · A walk-through video, and what recording it found

- Environment: Lens Studio 5.25.0, signed in. SPECS 27 headless Preview, driven over Lens Studio's MCP server with a simulated hand. Backend as before: fixture checkout, stand-ins for Google Vision and FASHN, Cloudflare quick tunnel. Gemini was the real one.
- Asked for: "record a video walk through".
- Made: `~/Projects/dress-lens-walkthrough.mp4`, 105 s, 1080 × 1240, captioned, no sound. It shows the salon, a pull, the hanger, the turn, the label, an order with its bag, hanging the dress back, and Look with Gemini. The mirror isn't in it.
- How: the Preview capture tool gives about two frames a second, so the video is made of those. Hand-driven moments were driven slowly and sped up, gaps between frames dissolve, and camera moves were captured in 0.7° steps and smoothed with ffmpeg's motion interpolation. Captions were rendered with headless Chrome, because this ffmpeg has no text filter.
- Found while recording, and fixed:
  - The nameplate couldn't be pinched to reset: from where you start, the hanging dress is in front of it ("Blocked by GrabVolume_sofia"). Pinching the hanger now hangs the dress back, and `salon-checkout` checks it.
  - With the backend down at launch, every label said "The shop isn't reachable" until the Lens was restarted. The label now asks again each time it opens without the dresses. Checked by stopping and starting the backend.
- Found, and not ours to fix:
  - At 16:15 Lens Studio renewed its sign-in and reset the Lens in every Preview, mid-recording. It scheduled the next renewal 50 minutes later.
  - A pinch on the small label tag, 2 m away, timed out whenever frames were being captured at the same time. Pausing the capture for the pinch fixed it.
  - The visible Preview panel was found paused, and LEAF hung for 500 s until it was resumed.
- A wrong turn: twice the label's "Loading…" was read as a request that never came back. It was the text of a label that had never opened. No such hang was seen.
- Observed: all five LEAF scenarios passed afterwards (`salon-checkout` 24 s, `salon-mirror` 19 s, `look-find` 12 s, `look-choose` 14 s, `look-reach` 4 s). Gemini still answered at 16:42, 101 minutes after the gateway tokens were made.
- Next: the scene Jorge asked for next, pulling the person out of a painting as a 3D character who walks and dances with you.

### 2026-12-02 · Generated models and Gemini in the Lens

- Environment: Lens Studio 5.25.0, now signed in to SPECS. SPECS 27 Preview, driven over Lens Studio's MCP server. Remote Service Gateway 4.0.0 with the real Gemini (`gemini-2.5-flash`). Backend: fixture checkout with stand-ins for Google Vision and FASHN, through the same Cloudflare quick tunnel.
- Asked for: "I signed in to Lens Studio, now use the generated 3D models and Gemini to make it even better".
- Built:
  - Three models from SPECS text-to-3D, following `build-mesh`: a gilded frame round each of the seven photographs, a hanger for the pulled dress, and a shopping bag that appears when an order goes through. About 4,000 triangles each, textures baked in.
  - `lens/Models/fit_frame.js`, which reshapes a generated frame to the photograph.
  - A nameplate on each frame's bottom rail, in place of the caption underneath.
  - Gemini in Look, following `specs-ai-remote-service`: it names up to three things to wear in the frame and boxes them, the wearer picks, and the backend looks up that box. Any failure falls back to the middle of the frame.
  - A generated rehearsal photo (`build-image`) that Look photographs in Preview, which has no camera.
  - A fifth LEAF scenario, `look-choose`. `salon-checkout` now also checks the hanger and the bag.
- Observed in Preview:
  - Look's panel offered "Blue jeans · 1 of 3" about 2 s after the pinch. Gemini gave the same three things in every run: blue jeans, white t-shirt, brown tote bag.
  - The rehearsal photo cropped to Gemini's boxes shows the jeans and the T-shirt with a small margin.
  - `salon-checkout` passed in 22 s, `salon-mirror` in 19 s, `look-find` in 12 s, `look-choose` in 14 s, `look-reach` in 5 s.
  - The start-up log has no errors.
  - Captures: the frame glows gold round the photograph, the nameplate reads, the Sofia and Sana Two dresses hang from the hanger by their shoulders, and the bag stands beside "Ordered", clear of its text and the Done button.
- Went wrong on the way:
  - Installing the gateway package made Lens Studio ask permission for a plugin inside it, at 14:38. The install call never returned, and every scene change failed with "Invalid transition from Immutable to Mutable" until at least 14:52. They worked again at 15:00, we take it because Jorge had answered the prompt.
  - The package put its whole demo in the scene, microphone recorder included. Deleted, except its credentials object.
  - Three generated frames had mouldings 15 to 22% of their width, and one was landscape. The fitting script fixed the proportions of the best-looking one.
  - The first bag came back with nonsense lettering, after "text, logo, lettering" was given as things to avoid. A second, asked for in positive words only, came back plain.
  - "Polished brass" gave a wooden hanger with a brass hook. Kept.
  - `VirtualScene` couldn't find a generated model by its path; its asset id worked.
  - Look's Next button first sat hidden under Find this: a UI Kit flex row only lays out the children that are enabled when it starts.
  - With the frame on, the caption under Sofia's photograph hid behind Look's panel. The caption moved onto the frame and Look's panel moved 2 cm down.
  - Driving Preview, a simulated Hover followed by a Pinch pressed Next twice. A Pinch alone pressed it once.
- Not tested: anything on the glasses, Gemini on a real camera frame, the real Google Vision with Gemini's boxes, the frame rate with seven frames, and how long a gateway token lasts (see the entry above: more than 101 minutes).
- Not used: voice input, which only runs on the glasses; Gemini Live; image-to-3D.
- Next: push the Lens to a pair of glasses.

### 2026-12-02 · The Lens, rebuilt with CLAD

- Environment: Lens Studio 5.25.0, SPECS 27 Preview (headless and the visible panel), driven over Lens Studio's MCP server. Backend: fixture checkout with stand-ins for Google Vision and FASHN, through a Cloudflare quick tunnel. Lens Studio was not signed in to SPECS.
- Asked for: "using CLAD for all of the libraries and such, ours feels super shitty compared to some of the demos out there that use CLAD to its biggest potential".
- What CLAD is, as used here: a plugin of skills (`ls-clad`) and the MCP server inside Lens Studio. Its skills were followed by hand from a clone; its one-prompt builder wasn't used, because the Lens already existed. It was not installed into Claude Code.
- Found before changing anything: the project saved on December 1 showed Sofia's dress and painting in all seven frames. Each dress's materials pointed at Sofia's textures on disk.
- Built:
  - The label, the mirror and a new Look panel as UI Kit 4.0 frames (flex layout, its buttons and spinner, its spawn animation), following `specs-build-ui`.
  - Seven photographs on an arc 2.4 m away, in place of the 12.5 m hall. The first pair of paintings used to hang 36° to the side, outside a display that shows 53 × 77 cm at 1.1 m.
  - 18 cues and a 44 s music loop, synthesised with `build-sfx` and `build-music`. Nobody has heard them: they were checked by duration and level only.
  - Look: a camera frame to `/api/identify` with a focus the server crops to (`demo/focus.go`), then the label on the match.
  - Four LEAF scenarios.
- Observed in Preview:
  - `salon-checkout` passed in 22 s, `salon-mirror` in 19 s, `look-find` in 7 s, `look-reach` (an avatar with a real arm) in 6 s.
  - The start-up log has no errors. UI Kit logs warnings of its own: a deprecated text API and "batching retries exhausted".
  - A dark photograph shows as its lit parts only: frame, dress, skin.
- Went wrong on the way:
  - UI Kit's Frame builds its spawn animation once from its host's pose, and by its source would replay it with the old facing after the host is moved. Designed around rather than seen: each panel's Frame sits on a child that never moves, and the script moves the parent.
  - The simulated hand, opening after a pinch on the "more sizes" chip, pressed the size chip beside it 0.2 s later. Size chips now ignore pinches for a second after they change.
  - Listing LEAF scenarios hung for 90 s with no error while the visible Preview panel was paused.
  - A LEAF drag on the hem times out, because the hem stops being pinchable when the dress tears free. The scenarios catch it and check the dress came out.
  - `localhost.run` changed the tunnel's address within minutes and throttled; a Cloudflare quick tunnel held for the session.
- Not tested: anything on the glasses, Look with a real camera frame or the real Google Vision, the mirror with the real FASHN, a live total from DVF through the rebuilt label, and how any of it sounds.
- Not used: CLAD's generated 3D models, Snap's AI gateway and voice input, which need the sign-in; its performance tools.
- Next: sign in to Lens Studio, then run the four scenarios on a pair of glasses.

### 2026-12-02 · Pull anything the camera sees, and a new look

- Environment: browser rehearsal in headless Chrome with a fake webcam fed from stock photos, and photos dropped onto the page. Backend: fixture checkout, with stand-ins for Google Vision and FASHN (no Google key yet). The Lens wasn't touched.
- Asked for: recognise what is in front of us, still pull it out of the image, try it on, connect to my camera and buy it, no longer limited to the painting; and make it look beautiful.
- Finding the garment:
  - MediaPipe's interactive segmenter (pick the object under a point) was the first choice. On this Mac its GPU path returned an empty mask in Chrome, its CPU path took about 2.8 s a pick, and on a person it picked the whole person, not the shirt. Dropped.
  - MediaPipe's multiclass selfie segmenter has a "clothes" class. It took about 35 ms a frame on the GPU, and it also found a T-shirt lying on a bed, a shirt on a hanger and a rack of shirts, with nobody wearing them.
  - That class is one blob for everything worn, so `garment.js` splits it by colour from the point pinched. On a photo of a man in a white T-shirt and black trousers, 761 test points across his clothes gave the T-shirt 654 times, the trousers 81 times, the whole outfit 24 times and a scrap twice. A hoodie over jeans, a dress, a shirt on a hanger and single shirts on a rack also separated.
- The pull: the frame freezes with a dark gap, and the cut-out becomes a thin sheet in the garment's outline. A body-shaped shell (as the gallery dresses have) looked like a stack of pillows from the side, because the camera only gives one view.
- The look-up, against the stand-in and real shop pages:
  - asket.com's page read cleanly: name, maker, $95, the shop's photo and 18 sizes.
  - Every Shopify shop tried from this Mac answered HTTP 429 "Too many requests" to the server (allbirds, colorfulstandard, sunspel, everlane, kotn and dvfbelgium.com). Patagonia and L.L.Bean answered with a page of a few kilobytes and no product on it, Decathlon with 403. So a shop that turns the server away now still counts if its address looks like a product page: the label says "Price at checkout", and only `CHECKOUT=store` can price it.
  - The whole flow ran with the fake webcam: pull a T-shirt, exact match, three matches to step through, the mirror (stand-in FASHN was sent `category: tops` and the shop's photo), size, review, order.
- The look: the gallery is now a dark hall of photographs with the wearer's face in shadow, and the label is an ivory swing tag. Under the additive simulation in Look, the ivory label washes out over a bright scene, as light on light would on the glasses; the Lens keeps its dark label.
- Not tested: Google Vision itself, a real person on a real webcam, a live total for a found product through Ophelia, and anything on the glasses (Preview has no camera, so Look can't be rehearsed there).
- Next: put the Google key in `demo/.env` and try ten real garments.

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
