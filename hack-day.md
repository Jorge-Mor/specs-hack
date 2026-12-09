# Hack day plan

Building starts **Thursday 10 December at 11:00**, when the glasses are checked out, at The Egg, Rue Bara 175. Submissions close **Friday at 13:00**, with no extensions. This page lists what to finish before then, what to ask, and what to do in each block. Times come from the [organizer's agenda](https://devevents.specs.com/specshackbrussels26).

## Ready now

- **Browser rehearsal:** `cd demo && go run .`. It runs the whole interaction (pull, garment, back, label, order) plus failure cases, an additive-optics simulation and a rehearsal log. Since December 2 it opens on **Look**, which pulls garments out of the camera's picture and looks them up; the gallery is one click away, or `?mode=gallery`. See [demo/README.md](demo/README.md).
- **Checkout backend** for the Lens: an offline fixture by default. With an Ophelia test key it runs the real v3 practice flow, checked end to end on November 29: total in about 6 s, order in about 8 s at `fast` timing.
- **The Lens:** built in `~/Projects/dress-lens`, and rebuilt on December 2 with CLAD: the dresses stand in an arc of photographs in generated gilded frames, the label and mirror are UI Kit panels, it has sound, **Look** asks Gemini what you're looking at and finds it for sale, and an eighth frame holds a generated dancer you can pull out, who dances and walks after you. Six LEAF scenarios pass in SPECS 27 Preview, with the real Gemini, the offline checkout and stand-ins for Google Vision and FASHN. It hasn't run on glasses. See [lens/README.md](lens/README.md).

## Before Thursday

| Do | Done when |
| --- | --- |
| ~~Install Lens Studio and git-lfs, build the scene~~ Done November 29 (`~/Projects/dress-lens`). ~~Connect CLAD~~ Done December 2: its skills, from a clone in `~/Projects/ls-extensions`, rebuilt the Lens over Lens Studio's MCP server. ~~Install the plugin in Claude Code~~ Done December 9: `ls-clad` 1.1.0. Still to do: with the project open in Lens Studio, run `claude` in `~/Projects/dress-lens` and approve `lens-studio` when it asks ([steps](lens/README.md#how-clad-was-used)) | `/mcp` lists `lens-studio` and `/plugin` lists `ls-clad` |
| ~~Sign in to Lens Studio for SPECS~~ Done December 2. Generated 3D models and Gemini are now in the Lens. Still to do: find out how long a gateway token lasts; ours still worked after 157 minutes ([Gateway tokens](lens/README.md#gateway-tokens)) | You know when a token stops, or you make new ones before each demo and the `look-choose` test passes |
| Run three people through the browser rehearsal with one sentence: "Pull the dress out of the picture." | The rehearsal log shows how many saw the back **on their own** |
| Decide between a virtual painting and a physical print | If you choose the print: render `portrait-void-print` from `/export.html` and print it at 90 × 120 cm, on a backing that stays flat |
| ~~Choose the real dress~~ Done: seven DVF Belgium dresses (November 30–December 1), Sofia, Sasha, Apollo, Abigail, Sana Two, Darrius and Nora, €450–€975. Check before Thursday that they're still listed and in stock. If one sells out, swap it in `demo/catalog.json` and rerun `demo/tools/dress_from_photos.py <id>`. | `demo/catalog.json` matches the live product pages |
| Pick the HTTPS route for the backend (tunnel, host or Snap Cloud) | A phone on mobile data can open `https://…/api/catalog` |
| Get an `oph_test_` key for the team's project | Practice orders work with it. Test keys share three free confirmed bookings across *real* sites, and the practice shop doesn't count toward them. |
| Create a FASHN account and API key for the mirror ($7.50 minimum top-up, $0.075 per try-on) | The key is in `demo/.env` (copy `demo/.env.example`), the server says `mirror: FASHN try-on on`, and **Try it on** in the browser mirror returns a photo of you in the dress |
| Create a Google Cloud API key with the Cloud Vision API enabled (billing on; the first 1,000 units a month are free) | The key is in `demo/.env` as `GOOGLE_VISION_API_KEY`, the server says `recognition: Google Vision on`, and pulling a garment out of the camera's picture names a product. Then try ten garments and note how many it finds. |
| Find a full-length mirror for the booth, and decide how wearers agree to their photo going to FASHN | A teammate in SPECS pinches **Take photo** in front of it and the Lens mirror shows them in the dress |

## Ask at the 09:30 opening

The opening covers "prizes and rules." Write down each answer and who gave it.

1. May teams bring code written before the event (`lens/Scripts`, the `demo/` backend), procedurally drawn textures, and an existing commerce API (Ophelia)? If code isn't allowed, which of the three are?
2. Does the venue Wi-Fi isolate clients? If it does, use Snap's Cloud connection to deploy, and give the backend a public HTTPS URL.
3. Which category do we enter? **Hands-On** fits the pull and turn. **Brussels Bend** now rests on the dresses alone (Diane von Furstenberg was born in Brussels, and the shop is DVF Belgium): the Magritte painting with the Town Hall spire is gone. **Most Convincing** fits if the print works. A team can win one podium prize and one category prize.

## Roles for up to five

| Role | Owns | Thursday workshop |
| --- | --- | --- |
| Lens lead | CLAD, scene, integration | 13:30 CLAD and AI skills |
| Interaction | Hem pull, turning feel, label hit targets, all tested on the glasses | 14:30 SIK and UI Kit |
| Checkout | HTTPS backend, Ophelia, every failure screen | 15:30 Snap Cloud |
| Art and room | Textures, real product images, print and frame, table setup | — |
| Capture and pitch | Stage video, slides, the judge script, and the cold "new wearer" tests | 16:30 tools and demo capture |

With fewer people, merge Checkout into Lens lead and Capture into Art.

## Thursday

| Time | Block | Goal |
| --- | --- | --- |
| 09:00 | Check-in | Laptop charged, browser rehearsal running, lens kit on disk |
| 09:30 | Opening | Ask question 1 |
| 10:00 | Team formation | Pitch with the browser rehearsal: hand someone the mouse and say one sentence. Assign roles. |
| 11:00 | Glasses checkout | A mentor gets Fetch running on the device. Everyone tries it once. |
| 12:00 | Working lunch | The painted dress and the hem pull run in SPECS 27 Preview |
| 13:30–16:30 | Workshops | Send each workshop's owner (table above) |
| 18:00 | First device milestone | The pull tears free and becomes the garment on the glasses. Record it. |
| 19:30 | Feedback session | One person goes |
| 21:00 | Venue closes | The back can be found and the label opens. The glasses go home and get charged overnight. |

## Friday

| Time | Goal |
| --- | --- |
| 09:00 | Glasses back, charged |
| 09:15–11:00 | Checkout on the device. Cold start, then three resets in a row. One cold test with someone who hasn't seen it. |
| 11:00 | Feature freeze. Record a first-person clip and an outside shot of a hand and the painting. |
| 12:00 | Cut the 60–90 s video and the slides. Check that the video plays offline. |
| 12:30 | Submit the project, category, and slides or video, leaving a 30 min buffer |
| 13:45 | Stage: slides or video only, no live demo |
| 15:15 | Judging at the table: charged glasses with the Lens loaded, a floor marker where to stand, one sentence, and a reset between judges |

## Stage video

This script was written for the paintings. Since December 2 the Lens hangs photographs with a caption (maker, name, price), not a plaque, and it has Look. Rework shots 1, 3 and 5 before filming.

1. Outside shot: someone stands in front of the portrait, and the plaque reads *Ceci n'est pas une robe.*
2. First person: pinch the hem. The painted gown curls off the canvas, tears free and becomes the real DVF dress.
3. They turn it, and the ruffles wind around the back. Card: *The painting only ever showed the front.*
4. Turn the label, pick a size, and see the total from DVF Belgium's own checkout. Confirm: *Ordered.* Say on the card that the demo order is a practice one.
5. Close on the empty patch in the painting.

## At the judges' table

Say only "Pull the dress out of the picture." Don't mention the back: finding it is the moment. If the network fails, the label says "No connection. Nothing was ordered." The illusion still works offline, so keep going. Never retry an order that shows "Check before ordering again."
