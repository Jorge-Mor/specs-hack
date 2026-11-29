# Lens kit for hack day

This folder holds the pieces for building the dress interaction in Lens Studio. The [browser rehearsal](../demo/README.md) runs the same interaction today, and these files port it to the Lens. **All five scripts compile in Lens Studio 5.25.0.** I checked this on November 29 by running `RecompileTypeScriptTool` over MCP in `~/Projects/dress-lens`, a copy of the Fetch sample. None of them has run in a scene yet, because the scene isn't wired. The API calls are copied from Snap's current samples, and each file names the sample it follows.

All of this was prepared before the event. At the 09:30 opening on Thursday, ask what teams may bring in. Do it before importing anything below into the entry (see [hack-day.md](../hack-day.md)).

| File | What it does | Depends on |
| --- | --- | --- |
| `Scripts/DressShape.ts` | Holds the shape math for the dress, the peel and the flat-to-garment morph. It's a line-for-line port of `demo/web/js/shape.js`. | Nothing. Pure TypeScript. |
| `Scripts/DressMesh.ts` | Builds the two shells of the dress with `MeshBuilder` and places the pearls and the label. | `MeshBuilder`, `RenderMeshVisual`, `ObjectPrefab` |
| `Scripts/DressController.ts` | Runs the hem pull, tear-free and flight to the hand, then the grab-and-turn. It also spots when the back first faces the wearer. | Interaction Kit 4.x `Interactable`, `InteractableManipulation` |
| `Scripts/LabelCheckout.ts` | Walks the label from size to total, then confirm, then outcome. It needs only Text components and colliders. | `Interactable`, `Text` |
| `Scripts/CheckoutClient.ts` | Calls the demo backend with `InternetModule` | `InternetModule` |
| `Textures/` | Holds the portrait (linen and dark-void versions), the dress front and back, the label and the plaque, all drawn by `demo/web/js/art.js`. To regenerate them, open `http://localhost:8026/export.html`. | — |

## Get to a running project with the least clicking

1. **Install Lens Studio 5.25.0.** *(Installed on this Mac on November 29.)* The download is a form at [lensstudio.com/download](https://lensstudio.com/download): pick macOS · Apple silicon and accept the EULA. It doesn't ask you to sign in. ar.snap.com shows release notes for 5.25.1, but asking for that build fails with "Binary version must be one of available releases," so 5.25.0 is the latest you can download. Sending a Lens to SPECS needs a sign-in: sign Lens Studio and the SPECS app into the same SPECS account, and turn on Developer Mode in the app. [Pairing](https://docs.lensstudio.com/get-started/connect-and-test/connect-lens-studio-to-specs)
2. **Start from the Fetch sample instead of an empty template.** *(Done on this Mac: the sample is in `~/Projects/specs-samples`, and the working copy is `~/Projects/dress-lens`, with this folder's files under `Assets/Dress/`.)* It targets 5.25.0 and already has the Interaction Kit, UI Kit and an `InternetModule` fetch. The samples repo keeps packages in Git LFS, so install that first:
   ```sh
   brew install git-lfs && git lfs install
   git clone --filter=blob:none --sparse https://github.com/specs-devs/samples.git specs-samples
   cd specs-samples && git sparse-checkout add Fetch
   ```
   Open the `.esproj` in Lens Studio, or launch it from a script with `"/Applications/Lens Studio.app/Contents/MacOS/Lens Studio" path/to/project.esproj`. On this Mac the MCP server started with the window, with no Preferences changes. It listens on `localhost:50040`, and Lens Studio writes `.mcp.json` into the project folder. If it doesn't start, turn on **Core ChatTools** and **Agents Docs** in Preferences → Plugins.
3. **Connect Claude Code via CLAD.** Do this after Lens Studio has the project open. Run `claude` from the project folder, then:
   ```text
   /plugin marketplace add https://github.com/lens-studio-devs/ls-extensions.git
   /plugin install ls-clad@ls-extensions
   /reload-plugins
   /mcp
   ```
   `/mcp` should list `lens-studio`. Approve it for this project. The tools appear as `mcp__lens-studio__…`. [Claude Code setup](https://docs.lensstudio.com/build-with-ai/clad/set-up/developer-mode-with-claude-code)
4. **Copy `Scripts/` and `Textures/` into the project's `Assets/`.** *(Already done in `~/Projects/dress-lens/Assets/Dress/`.)* Then ask the agent to wire the scene. The first prompt is below.

## First CLAD prompt

> Use the SPECS Experience Builder in this open project. Assets/Dress/Scripts holds five TypeScript components for Interaction Kit 4.0. They compile but have never run. Run RecompileTypeScriptTool first to confirm it's clean. Then build this scene. A framed 90 × 120 cm portrait uses Assets/Dress/Textures/portrait-linen.png and stands 1.8 m in front of the camera, its centre at eye height minus 10 cm. Add an empty `PaintingAnchor` where the neckline sits in the painting: 26 cm above the portrait's centre, 0.6 cm in front of it, scale 48. Add a `HeldAnchor` 1.6 m in front of the camera and 20 cm above eye height, scale 75. Add a `Dress` object with DressMesh, using two-sided materials with dress-front.png and dress-back.png, a small sphere prefab for the pearls, and a child label quad with label-tag.png. Add an Interactable with a box collider covering the lower 40% of the painted skirt, and an InteractableManipulation on Dress (rotation only). Add a LabelCheckout panel with four size buttons, a title, a body, primary and secondary buttons and a close button, all as Text plus colliders. Add DressController and wire everything. Run it in SPECS 27 Preview: pull the hem past 20 cm, turn the dress around, pinch the label, then show me the scene hierarchy and the Preview capture at each step.

## The backend from the glasses

`CheckoutClient.baseUrl` has to be an HTTPS origin that the glasses can reach. Plain HTTP needs Experimental APIs, and such a Lens can't be published. Choose one of these:

- **Tunnel the laptop's demo server.** Run `brew install cloudflared`, then `cloudflared tunnel --url http://localhost:8026`. That prints a `https://….trycloudflare.com` URL. You need no account, but the URL changes every run. *(Not tried yet.)*
- **Deploy `demo/`** anywhere that serves HTTPS. It's one Go binary with its assets embedded. Set `CHECKOUT=practice` and `OPHELIA_API_KEY` on the host. Never put the key in the Lens.
- **Snap Cloud edge function.** The Thursday 15:30 workshop covers calling backends "without running a server of your own." Porting the backend means porting `quote` and `order` from `demo/ophelia.go`, about 150 lines. Keep the server-side quote store and the rule that an `unknown` outcome is never retried.

## Check these on the device first

- Does the hem pull feel connected on the glasses? `startPoint` (device) and `planecastPoint` (editor) follow Snap's pinch-pull recipe. If the pull feels detached, try `targetHitInfo.hit.position` instead.
- Read the label at 1.6 m in the room light. In the browser rehearsal, the label is dark with bright text, because an additive display shows dark as see-through.
- Does `quat.lookAt` in `LabelCheckout.open` face the panel toward the wearer? If you see the back of the panel, negate `flat`.
- Check that the garment fits the field of view at the held anchor. A life-size midi dress at arm's length doesn't fit.
