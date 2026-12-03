# How we got here

This page explains the reasoning behind our SPECS Hack Brussels project, from the organizers' brief to what existed on December 2. What exists is a gallery of seven real Diane von Furstenberg (DVF) dresses, and since December 2 a way to do the same with anything the camera sees. A wearer pulls a garment out of its picture, turns it to find the back, tries it on in a mirror and orders it. The gallery runs in a browser and in Lens Studio's SPECS 27 Preview. Pulling a garment out of the camera's picture runs in the browser only; the Lens looks up what you're looking at without pulling it out. None of it has run on the glasses.

Three names come up throughout. **SPECS** are Snap's see-through AR glasses, and an app for them is a **Lens**. **Ophelia** is the commerce API we're bringing, which works a store's own checkout in a real browser.

## The brief

Snap's first SPECS hackathon is in Brussels on December 10–11, 2026. The theme is **"Ceci n'est pas une Lens"**, after Magritte: make reality behave impossibly. The theme is optional, and the podium is judged on overall quality. The $100,000 pool is split into three podium prizes and six $5,000 category awards, and a team can win one of each. [Organizer's event page](https://devevents.specs.com/specshackbrussels26)

| The brief says | What we took from it |
| --- | --- |
| Magritte, and reality behaving impossibly | A painted dress comes off the canvas and becomes a garment with a back the painting never showed. The plaque reads *Ceci n'est pas une robe.* |
| Category awards include **Hands-On** (grab, push or stretch), **Brussels Bend** (inspired by the city) and **Most Convincing** | A pinch and a pull drive the whole thing. Brussels is in the painting (the Town Hall tower on the horizon) and in the dresses (DVF has a boutique in Brussels, and Diane von Furstenberg was born there). We haven't picked a category. |
| Stage presentations are slides or video only. Judges then wear the glasses at our table. | We have two audiences. The video has to explain the illusion in seconds. The table needs a one-sentence invitation, a reset between judges and a flow that survives a dead network. |
| One pair of glasses per team. Building runs from Thursday 11:00 to Friday 13:00. | Rehearse everything that doesn't need glasses beforehand, so time on the glasses goes to what only they can answer. |
| The display only adds light, and the view is about 34° wide | Show one object at a time, in bright colours, and rely on nothing black. |
| No public rule on bringing code written in advance | All prep counts as rehearsal until the 09:30 opening answers it. |

## The decisions, in order

### 1. A dress instead of a postcard (November 23)

The first research pass suggested "Brussels, Folded": a postcard of the Grand-Place that unfolds into a miniature street on a table. Ophelia was a stretch goal there, as a café showing its free tables. The README committed the same day names the dress as the leading concept instead. The conversation behind that switch isn't in the repo or the session history, so the reason isn't recorded.

What is recorded is how the dress was framed from the start:

- **The moment is finding the back.** Success means a new wearer discovers it on their own.
- **Buying is the last step of the interaction**, through the sewn-in label. On the postcard it was an extra.
- **Interaction first.** Checkout work starts once the pull and the turn feel good.

We also studied ShotScout, a winner in Snap's summer hackathon, for how its wearer selects, places and re-grabs an object. That team's first logged request asked for research into developing without glasses before any code was written. [Prompt notebook](prompts.md)

### 2. A browser rehearsal before a Lens (November 28–29)

Jorge asked for a runnable demo by morning. Lens Studio wasn't installed on the Mac, so no Lens could be compiled that night. We built the whole interaction as a web page with a small Go server behind it, and wrote the Lens scripts alongside without compiling them.

The browser version does three jobs. It pitches the idea at team formation: hand someone the mouse and say one sentence. Its rehearsal log times a new person and records whether they found the back. And it found problems before any glasses were involved:

| Finding | What we did |
| --- | --- |
| A dress 80 cm long held 1.3 m away overflowed the view | At 75 cm long and 1.6 m away all of it fits, so the dress hangs beyond arm's length |
| On a simulated SPECS display, the red dress over a bright printed sky washed out to pink. Over a dark patch it stayed red. | If we print the painting, we print it with a dark void where the dress is. Otherwise the painting stays virtual. This isn't decided. |
| Ophelia's practice shop answered in 6 to 8 s at its fast setting, but it quotes about 56 s to a total and 75 s to an order on real stores | The label shows a spinner and says nothing is ordered until you confirm. Later the server began reading prices ahead of time. |

The checkout rules were set here and haven't changed. Confirm is the only control that orders. An order whose outcome is unknown is never sent again. A sold-out size never reaches the store. Tests cover all three.

The same night's research confirmed the event facts in the table above, and [the hack day plan](hack-day.md) was written from them.

### 3. The Lens (November 29)

We installed Lens Studio 5.25.0, the newest version Snap's download service will serve. The project in `~/Projects/dress-lens` is a copy of Fetch, Snap's sample for calling an outside API. The scene was built through Lens Studio's own connection for AI agents, and the whole flow ran in SPECS 27 Preview. Preview forced three changes:

- **Bigger targets.** The simulated hand never hit buttons 7 × 5 cm at 1.5 m. The label now opens about 85 cm away, and every touch area is larger than what you see.
- **Our own turn.** Snap's grab-and-rotate component only rotates an object you're touching, so a pinch from a distance never turned the dress. It now turns with the sideways sweep of the hand.
- **Hand position, not hit point.** Measuring the turn from where the hand ray hit the dress stalled at about 90°, when the dress is edge-on.

### 4. A real dress with the store's own price (November 29–30)

Jorge found the drawn dress unconvincing and asked for a real one we could buy. The original concept already called for one real product whose front, back and sizes match the Lens. Four dresses in stock in Belgium went to him to choose from:

| Dress | What decided it |
| --- | --- |
| **DVF Sofia**, red, €615 (chosen) | It had the cleanest front and back photos, ruffles across the back and a red that holds up on the display. XS and S were in stock and M, L and XL sold out, so the label shows a real sold-out state. It also has the Brussels connection. |
| Dôen Félicité, €648 | It had the best back to discover, an open V with a long bow. It ships from Los Angeles, and its back photo is a three-quarter view that would look warped. |
| Natan Format, €675 | Natan is a Brussels couture house and the photos were clean. The back is plain, so turning it shows little. |
| Dôen Liviana, €588 | It has mother-of-pearl buttons down the back, exactly the original idea. Only size M was left. |

Choosing Sofia changed what the wearer discovers. It is now the ruffles and the sewn-in label, where the first concept had pearl buttons.

The second choice was what Confirm does:

1. **Chosen: the real total, a practice order.** Ophelia reads the total from DVF Belgium's own checkout, and Confirm places a practice order that charges nothing. A judge can press it safely.
2. **A real purchase** through an Ophelia pay link. We ruled this out for the judging table.
3. **The practice shop for both.** This is safe, but the total would come from a stand-in item.

Three things followed from that choice. The server cannot order from a real store, and a test checks that. Reading DVF's total takes about 50 s, so the server reads totals ahead and the label says how old the price is. Each read is a real Ophelia session on Jorge's account, so practice runs use `STORE_WARM=none`.

The 3D dress is cut out of DVF's own front and back product photos by `demo/tools/dress_from_photos.py`. The sewn-in label became ivory because a dark one vanished on the simulated display.

### 5. One dress becomes a gala (November 30–December 1)

Jorge asked for an art gala with more dresses, where you walk through and look left and right.

- **All seven come from one store.** The six new dresses are also from DVF Belgium, so every live total goes through the same checkout. They were picked for clean front and back photos and for different colours and cuts.
- **One dress is out at a time.** Pulling another sends the previous one back into its frame, which also keeps a single object in the narrow view.
- **The portraits go further into Magritte.** Each paints DVF's model around her dress, with an apple over her face and a bowler hat.

The gala added costs. Live-price mode reads 25 sizes at start-up. Two cut-outs are imperfect (Apollo's slit and Abigail's pattern). The hall is 12.5 m long in the Lens and may not fit the room. The paintings now show DVF's models, which makes the rights question bigger.

### 6. A mirror to try the dress on (December 1)

Jorge asked whether the wearer could try a dress on. Snap's own try-on tools are marked as not supported on SPECS, so there were two ways to do it:

| | AI photo | Live overlay |
| --- | --- | --- |
| What you see | A realistic photo of you in that dress | The dress cut-out pinned to your shoulders and hips as you move |
| Speed | Quoted at 5 to 8 s. We measured 51 s, 14 s and 10 s. | Instant |
| Cost | About $0.075 a photo, through the FASHN service | Free, and it works offline |
| Privacy | Your photo goes to FASHN | Nothing leaves the laptop |
| On the glasses | The SPECS camera photographs your reflection in a real mirror | Browser only |

Jorge chose both, with the laptop webcam for now and the SPECS camera as well. The overlay shows colour and length while you pose, and the photo shows cut and drape. The result is labelled "An AI preview, not a fitting", and the wait message says "usually 15 s, up to a minute" because of the measured times.

### 7. Anything the camera sees (December 2)

Jorge asked to recognise what is in front of us, pull it out of the image, try it on and buy it, without being limited to the paintings, and for it to look beautiful.

- **The camera's picture replaces the painting.** The page now opens on what the camera sees. Clothing in view lights up under the pointer and can be pulled out the same way as a dress from its painting.
- **Finding the garment runs on the laptop.** The first tool tried picked whole people and took about 3 s a pick. A segmentation model with a "clothes" class took 35 ms a frame, and we split its result by colour to get one garment.
- **Google says what it is.** A crop goes to Google Vision's Web Detection, which works like a reverse image search. The server reads the pages it returns for a name, a price and sizes. A page carrying the same picture is an exact match; pages carrying look-alike pictures are closest matches.
- **Shops that block us still count.** Every Shopify shop we tried refused the server. Such a product keeps its name and photo, and the label says "Price at checkout".
- **The paintings went.** Jorge found them ugly. The gallery is now a dark hall of photographs, and the label is an ivory swing tag.

Recognition has only run against a stand-in for Google, because there was no Google key yet.

### 8. The Lens, rebuilt with CLAD (December 2)

Jorge compared the Lens with demos built with CLAD, Snap's agent toolkit for Lens Studio, and found ours poor. He asked for CLAD's libraries to be used throughout.

- **What was wrong.** The Lens was hand-made where Snap ships parts: its label and mirror were quads with text on them, it had no sound, and its first paintings hung out of view to either side. The saved project also showed Sofia's dress in every frame.
- **Panels from UI Kit.** The label, the mirror and Look's panel are UI Kit frames with its buttons and spinner. They can be moved by their edge and they animate in and out.
- **An arc, not a hall.** The glasses show 53 × 77 cm at 1.1 m. The seven dresses now stand on an arc 2.4 m away, each facing you and fitting the view, in the new photographs.
- **Sound.** CLAD's audio tools synthesised 18 cues and a 44-second loop of music.
- **Look on the glasses.** The Lens photographs what you look at and sends the frame to our backend, which crops to the middle and looks it up.
- **Tests.** Four scenarios run the Lens with a simulated hand and pass in Preview.

Three of CLAD's features needed a sign-in to Lens Studio that we didn't have at the time: generated 3D models, Snap's AI gateway and publishing.

### 9. Generated models and Gemini (December 2)

Jorge signed in to Lens Studio and asked for the generated 3D models and Gemini to be used "to make it even better". Each went where the Lens was weakest.

- **A gilded frame round every photograph.** The frames were thin gold bars. The frame is what a wearer sees most, so it got the first model. Snap's text-to-3D makes frames with wide mouldings however slim you ask for them, so a script of ours keeps the generated corners and stretches the runs between them until the opening is the photograph's.
- **A hanger.** A dress pulled out of a picture floated. It now hangs from a generated hanger, sized to each dress's shoulders, that grows in as the dress fills out. Pinching the hanger hangs the dress back in its picture.
- **A shopping bag.** Confirming an order changed some text. Now a generated bag appears beside the label, and stays until you pinch Done.
- **Gemini says what you're looking at.** Look used to send the middle of the camera's frame and hope the garment was there. Gemini now runs first, from the glasses through Snap's gateway. It names up to three things to wear and draws a box round each. You pick one, and our backend looks up that box. Without Gemini the Lens falls back to the middle of the frame.

Gemini answered for real in Preview, in about two seconds, on a generated photo of a woman in a T-shirt and jeans with a bag; Preview has no camera. Five tests passed. None of this has run on the glasses.

### 10. The person in the picture (December 2)

Jorge asked whether the person in a painting could be pulled out too, "made real and animated", to "dance or walk with me". She can.

- **A picture becomes a figure.** Snap's image-to-3D turns a full-length picture of a person into a 3D figure, back included, in about two minutes. The figure is a statue.
- **We gave the statue a skeleton.** Lens Studio can't, and Snap's toolkit needs Blender for it. A script of ours reads the figure's outline, places seventeen joints and ties the surface to them. A second figure, who stood quite differently, needed two fixes to it; it now rigs both.
- **She moves without animation files.** Standing, walking and dancing are sums of sine waves in a script, so she can walk at any speed, stop mid-step and turn towards you.
- **She is made up.** The dress photographs show DVF's model, a real person. Making her dance is not ours to decide, so the dancer's picture was generated, and she has her own eighth frame.
- **She wears ivory and gold.** The first dancer wore red and had dark hair, and the display showed the room through her.

In Preview you pull her out of her frame, she steps down to the floor at 165 cm, dances, walks after you when you move away, and goes back when you pinch her nameplate. A sixth test covers it. The floor's height is a guess until it runs on the glasses.

## What stayed constant

- **One sentence for the wearer:** "Pull the dress out of the painting" (now "the picture"). We never mention the back.
- **No accidental purchase.** Only Confirm orders, and every order is a practice one.
- **The screen says what is real.** It shows the price's age, "Ordered (practice) · Nothing was charged" and the AI preview label.
- **It works offline.** The checkout falls back to a fixture, so the illusion survives a network failure.
- **We record where each thing was tested**, in the order browser, Preview, glasses. [Learning log](learning-log.md)

## Where it stands

| Part | Browser | Lens Studio Preview | Glasses |
| --- | --- | --- | --- |
| Pull, turn, label, size, order, reset | Works | Works; a test covers it | Not tried |
| Seven dresses | Works, in a hall | Works, in an arc around you | Not tried |
| Live total from DVF's checkout | Works | Worked on December 1; not rerun since the rebuild | Not tried |
| Mirror, live overlay | Works with a still photo fed in as the webcam | Browser only for now | Browser only for now |
| Mirror, AI photo | Works with studio and stock photos | Works against a stand-in for FASHN; a test covers it | Not tried |
| Pulling a garment out of the camera's picture | Works with stock photos fed in as the webcam | Not built: the glasses can't cut a garment out | Not built |
| Looking a garment up | Works against a stand-in for Google Vision | Gemini names and boxes the things in a rehearsal photo; the shop look-up runs against the stand-in. Two tests cover it. | Not tried |
| Gilded frames, hanger, shopping bag | Not in the browser | Shown; a test covers the hanger and the bag | Not tried |
| Sound | Works | Plays; nobody has heard it | Not tried |
| The dancer: out of her picture, dancing, walking after you | Not in the browser | Works; a test covers it | Not tried |

Three captioned videos for the team are on Jorge's Desktop: `dress-demo.mp4` (one dress, 61 s), `dress-gala-demo.mp4` (84 s) and `dress-mirror-demo.mp4` (56 s). A walk-through of the Lens, recorded from Preview on December 2, is in the repository at `media/dress-lens-walkthrough.mp4` (147 s, no sound). Its last 40 seconds are the dancer.

## Still open

- **The rules.** May we bring code, textures and an existing commerce API? We ask at the 09:30 opening on Thursday.
- **Rights.** We need the organizers' view on showing DVF's photos, name and models on stage. The dancer avoids the question by being generated; a dancing copy of DVF's model would need DVF and the model to agree. The repository went public on December 2 under the MIT licence, which covers our code and writing. DVF's photos in it stay DVF's.
- **What only the glasses can answer.** Does the framed dress fit the view, and do the ruffles read? Is the turn speed right with a real hand? Are the panels legible in room light? Is the sound at the right level? Does the camera's frame show what the wearer is looking at, and does Gemini box it? Does a photo of a reflection show head to knees? Does the dancer stand on the real floor, and does she look like a person at arm's length?
- **The gateway token.** Gemini needs a token made in Lens Studio. CLAD's notes say one lasts about an hour. Ours still worked 157 minutes after it was made; we don't know when it stops, and haven't tried one on the glasses.
- **New wearers.** The test with three people who haven't seen it hasn't been run, so we don't know whether people find the back on their own.
- **A real person in the mirror.** Both mirror modes have only seen studio and stock photos.
- **Real recognition.** Nobody has run a real garment through Google Vision yet, so we don't know how often it finds the product.
- **The painting.** It is either virtual or a print with a dark void.
- **The network.** We haven't picked an HTTPS route for the backend. Cloudflare's quick tunnels refused us twice before December 2 and worked that day; `localhost.run` worked before and changed its address within minutes on December 2. The venue Wi-Fi may isolate devices.
- **The size on DVF's page.** Ophelia's answer doesn't confirm it selected the chosen size. Every size of a dress costs the same, so the total is right either way.
- **Consent.** We haven't decided how wearers agree to their photo going to FASHN from the mirror, or to Google from Look (Gemini through Snap, then Vision through our server).
- **Stock.** Sizes may sell out before December 10. Check the product pages on Thursday morning.
- **The category.** Hands-On fits. Brussels Bend now rests on the dresses alone, since the Magritte painting is gone. Most Convincing fits if the print works.
