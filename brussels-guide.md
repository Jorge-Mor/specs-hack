# Building for Snap SPECS at Brussels ’26

**A developer’s field guide for Jorge Moreno · Research checked November 23, 2026**

Start with one skill you can practice on your Mac today. Put an object in a virtual room, let a person select it with a pinch, and give them a visible result. Then move around it. Those few seconds exercise placement, input, rendering, and feedback. They will teach you more about your first hackathon idea than designing a whole interface in advance.

## 1. What you are walking into

Snap’s first SPECS hackathon takes place in Brussels on **Thursday, December 10 and Friday, December 11, 2026**. Its theme is **“Ceci n’est pas une Lens,”** a nod to Magritte. The invitation is to make reality behave impossibly. The organizers also say the theme is optional and podium judging considers overall quality. Up to 100 developers attend, teams form on Thursday morning with up to five people, and each team borrows **one pair** for the two days. Applications closed November 20. Snap lists November 25 for final decisions. The venue is **The Egg Brussels, Rue Bara 175, 1070 Bruxelles**, with doors at 09:00 CET (event page, checked November 29). [Organizer’s event page](https://devevents.specs.com/specshackbrussels26) · [December announcement](https://www.reddit.com/r/Spectacles/comments/1x6rjle/specs_hack_brussels_26_our_first_hackathon_1011/)

| Brussels local time | What it means for your team |
|---|---|
| Thu 09:00 / 09:30 / 10:00 / 11:00 | Check-in, then the opening, where the organizers explain the rules. Team formation follows, and building starts at glasses checkout. Have a disposable sample ready to test the setup. |
| Thu 13:30 / 14:30 / 15:30 / 16:30 | Workshops cover CLAD, hand interactions and UI, Snap Cloud, then tools and demo capture. Send the relevant teammate to each. |
| Thu 19:30 / 21:00 | One teammate attends the feedback session with the SPECS team. The venue closes at 21:00. Teams take the glasses for the night and bring them back charged. |
| Fri 13:00 | Hard submission deadline. Submit the project, category, and slides or video. |
| Fri 13:45 / 15:15 | Stage presentations use slides or video only, with no live demos. Judges then wear the glasses at your table. Build for both audiences. |
| Fri 17:15 / 18:00 | Awards, then closing and device return. |

The prize pool is **$100,000**. Podium awards are $35,000, $22,000 and $13,000. Six $5,000 category awards: **Most Convincing**, **Most Impossible**, **Most Grounded** (tied to the real room), **Hands-On** (grab, push or stretch), **Brussels Bend** (inspired by the city) and **People’s Choice**. A team can earn one podium and one category award. The reviewed agenda has no public rule on how much project code may be written in advance; the opening at 09:30 covers “prizes and rules.” The exercises below are for practice. Use the organizer’s rules for the entry itself. [Schedule, prizes and submission format](https://devevents.specs.com/specshackbrussels26)

## 2. What the hardware makes possible

SPECS are standalone, optical see-through AR glasses. The wearer sees the room directly while the display adds digital light. An experience running on SnapOS is called a **Lens**. You can build one that places objects against real surfaces, responds to hands or voice, shares a scene between people, or calls a service. The separate SPECS Intelligence product is Snap’s own assistant. You can build an AI-powered Lens through documented camera, speech and model APIs. [SPECS developer overview](https://docs.lensstudio.com/get-started/specs) · [Snap’s product announcement](https://newsroom.snap.com/introducing-specs-augmented-reality-glasses?lang=en-US) · [SPECS Intelligence](https://investor.snap.com/news/news-details/2026/SPECS-Make-Computing-More-Human-with-New-Experiences-Partnerships-and-SPECS-Intelligence/default.aspx)

| Hardware fact | Development consequence |
|---|---|
| 51° diagonal field of view, about 34° horizontally | Stage one focal object at a time. Test whether the wearer can see the cue and the result without hunting for either. |
| Additive display, optical focus at about one meter | Black pixels let the room show through. A black rectangle cannot cover a wall. Bright contours, motion and a convincing attachment to a surface help sell an illusion. |
| 90 Hz display and a 45 FPS Lens performance target | Profile the running Lens on the glasses. The application has about 22 ms per frame at that target. |
| Two Snapdragon processors, 8 GB system RAM, 128 GB device storage | The device runs the Lens. Measure the actual memory your Lens uses on the device. |
| 12 MP color camera, a computer-vision camera, four IR hand-tracking cameras, six microphones | Use processed hand or surface data for placement. Reach for raw frames when pixels themselves are essential. The camera API enumerates streams accessible to the Lens. |
| 132 g or 136 g by size, with up to four hours of mixed use, according to Snap | Mixed-use battery life is a manufacturer figure. Charge between development and judging blocks. |

[Hardware data sheet](https://developers.specs.com/docs/hardware/technical-specifications) · [Display and color](https://docs.lensstudio.com/design/introduction/additive-display-and-color) · [Lens performance](https://docs.lensstudio.com/publish/performance-and-optimization/optimizing-lens-performance) · [Camera API](https://docs.lensstudio.com/develop/capabilities/ar/camera/camera-module) · [Weight and battery](https://newsroom.snap.com/introducing-specs-augmented-reality-glasses?lang=en-US)

## 3. Set up your MacBook and Codex

1. Download **Lens Studio for macOS Apple silicon**. Snap released **5.25.0 on November 16**, and it's the build lensstudio.com offers. ar.snap.com has release notes for a 5.25.1 dated November 23, but its download service rejects that version. The new SPECS setup guide specifies 5.25 or later. Choose **I’m Building For → SPECS**, then **Base Template With Examples** for learning. Use **Base Template** when you want a clean project. Save the project in its own folder. [Download](https://lensstudio.com/download) · [SPECS project setup](https://docs.lensstudio.com/get-started/set-up/set-up-lens-studio-for-specs)
2. In Preview, set the device to **SPECS 27**. This is the simulator target’s name. The template has world tracking, the Interaction Kit prefab and UI Kit ready. Mouse hover and click stand in for pointing and selecting. Move around with the movement keys and drag with the right mouse button to look around. [Preview controls and limitations](https://docs.lensstudio.com/get-started/connect-and-test/preview-lenses-for-specs)
3. To use Codex, leave that saved project open. In Lens Studio, choose **AI Assistant → AI Model Context Protocol (MCP) → Configure Server**. Start the server if it is stopped. Lens Studio writes the connection information for this project. [MCP setup](https://docs.lensstudio.com/build-with-ai/clad/set-up/mcp-server)
4. With the Codex CLI installed, run the following in Terminal. Then use **File → Show Project in Terminal** in Lens Studio and run `codex` from **that** folder. Inside Codex, `/plugins` should show `ls-clad` and `/mcp` should show `lens-studio`. [Official Codex setup](https://docs.lensstudio.com/build-with-ai/clad/set-up/codex)

```sh
codex plugin marketplace add https://github.com/lens-studio-devs/ls-extensions.git
codex plugin add ls-clad@ls-extensions
```

**Claude Code works the same way.** With the project open in Lens Studio, run `claude` in the project folder. Then enter `/plugin marketplace add https://github.com/lens-studio-devs/ls-extensions.git`, `/plugin install ls-clad@ls-extensions` and `/reload-plugins`. `/mcp` should list `lens-studio`. [Claude Code setup](https://docs.lensstudio.com/build-with-ai/clad/set-up/developer-mode-with-claude-code) · [Our step-by-step for the dress project](lens/README.md)

**CLAD** means Closed Loop Agentic Development. The distinction you'll notice as a coder is that Codex can inspect the scene, change editor objects, run Preview and inspect the result. A TypeScript file can compile while its button still has no collider or its object sits behind the wearer. Ask the agent to demonstrate what happened in Preview. For repeatable interaction checks, Snap’s **LEAF** framework can simulate input and assert the resulting scene state. [How Snap’s engineers use CLAD and LEAF](https://eng.snap.com/specs_experiences)

**A first prompt to paste into Codex**

> Use the SPECS Experience Builder in this open project. Make a bright postcard and a small tower. The postcard stays in the room when I move. When I hover over the postcard, highlight its edge. When I release a pinch over it, reveal the tower above the card. A second selection hides it. Use placeholder geometry and local assets. Run it in SPECS 27 Preview, exercise both selections, and show me the scene objects and the event handler that made it work.

## 4. Build the first interaction yourself

Think of the **Scene Hierarchy** as instances present in the room, the **Asset Browser** as reusable materials, scripts and prefabs, and the **Inspector** as the place where you connect them. An `Interactable` describes an object that receives hand or mouse events. A collider gives a ray or finger something to hit. The visible mesh, hit area and response can be three different pieces. That lets you make a thin postcard easy to select. [Interaction system](https://docs.lensstudio.com/develop/frameworks/interaction-kit/interactionsystem) · [Project foundations](https://docs.lensstudio.com/develop/specs)

**Editor exercise, about 30–60 minutes.** In a fresh SPECS Base Template, add a visible card in front of the camera and a separate small tower above it. Disable the tower initially. Import **Interactable Helper 4.0.0** from the Asset Library. Add the helper to a child of the card and give it a collider sized to the card. In its **Pinch Up / Select Responses** list, add a **Toggle** response and assign the tower as the target. In Preview, hover and click the card twice. The tower should appear and disappear while the card remains selectable. Move sideways, look back and repeat. For a reference scene, the helper package contains `InteractableHelper__PLACE_IN_SCENE`. [Interactable Helper and its responses](https://docs.lensstudio.com/develop/foundation/asset-library/interactable-helper)

**Code exercise.** Once that works, remove the helper’s Toggle response if you switch the behavior to a script. Two callbacks toggling the same flag would cancel each other. Put an Interaction Kit `Interactable` and collider on the card’s hit target. Create a TypeScript component named `PostcardReveal`, attach it, and wire its two Inspector inputs to the Interactable and the tower SceneObject. This original example uses Snap’s documented 4.x event surface. It has been checked against the API documentation and has not been executed in Lens Studio.

```ts
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";

@component
export class PostcardReveal extends BaseScriptComponent {
  @input target: Interactable;
  @input tower: SceneObject;

  onAwake() {
    this.tower.enabled = false;
    this.createEvent("OnStartEvent").bind(() => {
      this.target.onTriggerEnd.add(() => {
        this.tower.enabled = !this.tower.enabled;
      });
    });
  }
}
```

The event choice matters. A pinch released while the pointer is still over the card commits the selection. The kit separately reports a release outside the target and canceled tracking. Try pressing on the card, moving away, and releasing. A tower appearing on that action is a different behavior than the one you specified. [Interaction event semantics](https://docs.lensstudio.com/develop/frameworks/interaction-kit/interactionsystem) · [Package changes from older examples](https://docs.lensstudio.com/develop/frameworks/interaction-kit/release-notes)

**Then replace the fixed starting position with table placement.** Cast a ray with the **World Query Module**, show a placement marker at a valid surface hit, and let a pinch accept the position. Handle the case where there is no hit by keeping the placement cue visible and inviting the wearer to aim at the table. For this one-session demo, a world-tracked scene object is sufficient once placed. Use **Spatial Anchors** if the Lens needs to find the same physical spot again after a restart. Saving an anchor is a separate operation. [World Query](https://docs.lensstudio.com/develop/capabilities/ar/world/world-query) · [Spatial Anchors](https://docs.lensstudio.com/develop/capabilities/ar/world/spatial-anchors)

## 5. Choose an API by what the wearer does

| Desired behavior | Start with | What to try first |
|---|---|---|
| Point, pinch, poke, move or scale an object | Interaction Kit | Make one object highlight on hover and react on release. For moving, try the kit’s manipulation component. |
| Put buttons, text or a reset control in the room | UI Kit | Use the template’s button for reset so every judge starts fresh. |
| Place content on a desk or wall | World Query, world tracking | Show a reticle at a surface hit and let the wearer confirm placement. Test in the actual room light. |
| Remember a physical spot | Spatial Anchors | Save an anchor, relaunch and check whether the glasses can locate it again. |
| Respond to speech or analyze an image | ASR Module, Camera Module, Remote Service Gateway | Start with one spoken command or one wearer-triggered frame. The gateway offers supported model services, including OpenAI and Google. Use the gateway’s documented project tokens. |
| Call your Go service | InternetModule and HTTPS | Read a tiny JSON response first. Check the HTTP status and provide a visible offline state. |
| Save multi-user data or call an API requiring a secret | Snap Cloud storage, database or edge function | Keep the credential in the function or your backend. Return just the fields the Lens displays. |
| Share the same scene | Connected Lenses and Sync Kit | Simulate two participants in separate Preview panels. One pair is allocated per team in Brussels, so make sure one wearer can complete the demo. |
| Connect a phone or build navigation | Mobile Kit or Navigation Kit | Use these when the phone controller or the physical route is central to the experience. |
| Port existing native computation | SPECS NDK for C/C++ | Consider this if an existing library supplies a core capability. TypeScript and the kits are enough for the postcard exercise. |

[Capabilities index](https://docs.lensstudio.com/develop/specs) · [Networking](https://docs.lensstudio.com/develop/capabilities/cloud-networking-and-storage/networking/internet-access) · [Edge functions](https://docs.lensstudio.com/develop/capabilities/cloud-networking-and-storage/snap-cloud/edge-functions) · [Model gateway](https://docs.lensstudio.com/develop/capabilities/cloud-networking-and-storage/networking/remoteservice-gateway) · [Native development](https://newsroom.snap.com/snap-launches-new-tools-for-specs-developers?lang=en-US)

**What matters for an Ophelia integration.** A Lens can call an HTTPS endpoint. My suggested architecture is a Lens sending a selected venue ID, party size and desired time to a small backend you control. That backend holds the Ophelia key, calls search or availability, and returns a small display payload. For a hackathon, a fixed venue identifier printed on a postcard is enough to exercise the interaction. A hand-point or surface hit supplies a position. Mapping that position to a restaurant requires an identifier or recognition step. If you later add visual recognition, make it a separate step, show the identified venue to the wearer, and ask them to confirm before taking action. A practice reservation can demonstrate completion without depending on live inventory. [SPECS internet access](https://docs.lensstudio.com/develop/capabilities/cloud-networking-and-storage/networking/internet-access) · [Server-side secrets](https://docs.lensstudio.com/develop/capabilities/cloud-networking-and-storage/snap-cloud/edge-functions)

**Camera and internet permissions affect design.** A Lens using processed hand joints or surface results does not count as directly using the camera under Snap’s permission model. Sending raw frames to your external service is different. For a publishable Lens, review **Transparent Permission** and the actual module combination. SnapOS can present a launch prompt and indicate capture with the device LED. Inspect the declarations in **Project Settings → Platform Settings → Lens Permissions**. The camera stream and that first-run experience both deserve time on the loaner. [Permission model](https://docs.lensstudio.com/publish/permissions-and-privacy/permissions-overview) · [Transparent Permission](https://docs.lensstudio.com/publish/permissions-and-privacy/transparent-permission) · [Camera API](https://docs.lensstudio.com/develop/capabilities/ar/camera/camera-module)

## 6. Test on the glasses and troubleshoot

At checkout, have one teammate work with the mentor on the designated demo laptop. Snap’s standard wireless workflow uses an unlocked device, Developer Mode in the SPECS phone app, and the same SPECS account in the app and Lens Studio. In Lens Studio, use the arrow beside Preview to connect. Once connected, select **Send to SPECS**. Direct Wireless uses a reachable local network. Snap also documents a Cloud connection for networks that isolate clients. For frequent iteration, enable **Send On Project Save**. To attach a debugger on-device, choose **Send to SPECS for Debugging**. [Pair the device](https://docs.lensstudio.com/get-started/connect-and-test/connect-lens-studio-to-specs) · [Deploy and debug](https://docs.lensstudio.com/get-started/connect-and-test/send-a-lens-to-specs)

| Symptom | First thing to check |
|---|---|
| Scene renders but pinch does nothing | Correct Preview device, one active Interaction Kit prefab, a collider covering the intended target, and both Inspector inputs wired. |
| Content follows your head | Check the parent hierarchy and main camera’s world tracking. Keep table objects in world space. |
| Object looks impressive in the editor and disappears in the room | Turn display simulation on, test against the actual background, brighten the object and simplify its silhouette. |
| External requests return 404 in Preview | Set device or device override to SPECS. Inspect HTTP status even when the fetch promise resolves. |
| Camera enumeration is empty | This is expected in Preview. Run on SPECS to obtain real streams. |
| Login, Bluetooth or thermal behavior differs from Preview | Use the glasses. Preview substitutes mouse input for tracked hands, cannot authorize via Auth Kit or run Bluetooth, and cannot measure real heat or power. |
| Frame rate degrades after multiple demos | Inspect the performance overlay and SPECS Monitor. Reduce the costly effect the profiler identifies and repeat under the same conditions. |

[Interaction Kit troubleshooting](https://docs.lensstudio.com/develop/frameworks/interaction-kit/get-started) · [Preview limitations](https://docs.lensstudio.com/get-started/connect-and-test/preview-lenses-for-specs) · [Performance guidance](https://docs.lensstudio.com/publish/performance-and-optimization/optimizing-lens-performance)

**What to put on the judge’s table.** Use a physical marker telling them where to stand, a one-sentence invitation, a reliable reset, and a charged pair already running the Lens. Have a teammate who has not touched the project attempt the experience without coaching. Record both a first-person clip that shows the effect and an outside shot that shows the actual hand and table. Public distribution is a separate workflow with organization, beta and public release channels. Snap’s published Lens budget is 25 MB and its frame-rate target is 45 FPS. The hackathon’s public page asks for the project, category and stage materials. [Publishing guide](https://docs.lensstudio.com/publish/specs) · [Release channels](https://developers.specs.com/docs/publishing/release-channels) · [Hackathon submission](https://devevents.specs.com/specshackbrussels26)

## 7. A project I’d take to Brussels

**Brussels, Folded.** Put a real postcard of the Grand-Place on a table. The wearer aligns a glowing outline with the card and pinches. A tiny façade unfolds from the paper, windows light up, and one little figure waves. When the wearer leans to the side they can see down the street. Pinch again and the whole street folds flat. Someone watching the stage video understands the illusion immediately. Someone wearing the glasses gets the extra payoff of walking around it.

The minimum version needs one printed card, manual placement, one three-part 3D model, two animation states, and a reset. Skip image recognition for that first build. If the physical card moves, let the wearer place the effect again. Once it feels convincing, add hand-driven unfolding or a bell synchronized to the final fold. If your team wants the Ophelia angle, a single café in the miniature city could reveal available tables. That is a stretch goal after the illusion works offline.

| When | My suggested milestone |
|---|---|
| Nov 23–29 | Get Lens Studio and Codex connected. Complete the postcard exercise, inspect its scene hierarchy, and open one official sample. |
| Nov 30–Dec 6 | Rehearse placement, canceled selection, reset and offline behavior. Ask a friend to try the simulator with one sentence of instruction. |
| Dec 7–9 | Prepare a couple of pitches and sketch a 30-second stage clip. Check the organizer’s latest instructions and software version. |
| Thursday before lunch | Put a sample on the loaner. Give every teammate a turn. Confirm real hand input, legibility and placement before dividing the work. |
| Thursday afternoon | Assign interaction, art/animation, on-device testing, and capture. One teammate can integrate or handle cloud work if the idea needs it. Record the first working version that day. |
| Friday morning | Rehearse a cold start and three consecutive resets. Film the final version, check that the video plays offline, and give the submission a buffer before 13:00. |

### Official projects worth opening

- **Base Template With Examples** and **Essentials** for inputs, scene structure, and the platform’s conventions.
- **Crop** for a hand-driven effect rooted in the room. **Depth Cache** if the physical environment participates in your effect.
- **Fetch** for connecting an existing API. **AI Playground** for Snap’s model gateway.
- **Shared Sync Controls** or **Tic Tac Toe** if two people sharing one state is the idea’s central feature.

The current samples target Lens Studio 5.25.0 and the 4.0.0 packages. The official repository uses Git LFS for large assets. Its README also gives a sparse-checkout recipe if you only want one sample. Snap’s gallery has projects from prior events with videos and source where available. [Official samples](https://github.com/specs-devs/samples) · [Versioned sample index](https://docs.lensstudio.com/resources/samples-and-templates/samples) · [Hackathon gallery](https://docs.lensstudio.com/resources/community/hackathons)

*Research scope. Event facts come from the organizer. Platform behavior and examples were checked against Snap’s current developer documentation and source repository. The postcard project, schedule, and Ophelia architecture are recommendations. No physical SPECS unit or Lens Studio runtime was used to validate the example in this guide.*
