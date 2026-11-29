# Learning log

## Next practice sessions

| Status | Practice | How to tell it worked |
| --- | --- | --- |
| Half done | Open a SPECS 27 project and connect CLAD | Lens Studio 5.25.0 opens `~/Projects/dress-lens`, and its MCP server answers on `localhost:50040` (43 tools). Still to do: Claude Code with the `ls-clad` plugin changes something visible in Preview. [Steps](lens/README.md#get-to-a-running-project-with-the-least-clicking) |
| Done 2026-11-29 | Compile `lens/Scripts` in the Fetch sample | `RecompileTypeScriptTool` reports "TypeScript compilation succeeded!" with no changes needed. |
| To try | Study a ShotScout session | Link one original prompt or session and describe the corresponding behavior you can see in the submission video. |
| Browser ✓ · Lens to try | Pull a dress from a flat portrait | The hem follows the grab, the dress separates, and the painting shows where it came from. |
| Browser ✓ · Lens to try | Rotate, release, and re-grab | A new wearer finds the back detail and can repeat the interaction after reset. |
| Browser ✓ · Lens to try | Inspect a product label | Available sizes and the total are visible before confirmation. A sold-out option cannot be purchased in the fixture. |
| To try | Three new wearers in the browser rehearsal | The rehearsal log says how many saw the back **on their own**. Don't mention the back. |
| On device | Hand tracking and legibility | A new wearer can find the hem and read the label in the room lighting. Capture what Preview missed. |

## Open questions

- What project code, original models or existing services may teams bring? The organizers explain the rules at the 09:30 opening on Thursday. Record their exact answer and who gave it here.
- Which dress can we show accurately from both sides, and which product and size identifiers go with it? The rehearsal uses a fictional one, *The Marguerite Dress*, in `demo/product.json`.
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

### 2026-11-29 · Browser rehearsal of the whole dress interaction

- Environment: `demo/` (Go backend and a Three.js page) in headless Chrome. No Lens Studio on this Mac yet.
- Built the hem pull and peel, the tear-free into a 3D garment, the turn, the pearl back, the label checkout, failure scenarios, an additive-optics simulation and a rehearsal log.
- Observed:
  - A garment 80 cm long held 1.3 m away overflowed a 50° vertical view, with the hem cut off. At 75 cm and 1.6 m all of it fits. On the narrower SPECS field of view, a life-size dress at arm's length won't fit either.
  - In the optics simulation with a physical print, the held dress over the bright painted sky turns pale pink. Over the dark void it stays red. If we go with a print, hang the garment against something dark, or keep the painting virtual.
  - Ophelia v3 practice shop, called through the backend: the total in about 6 s and the order in about 8 s at `fast` timing. Practice `live` timing quotes real drives at about 56 s to the total and 75 s to the order, so the label shows a spinner and "nothing is ordered until you confirm".
  - Every practice failure mapped as intended: the declined card (`4000…0002`), the drive lost after the press (`4000…0119`, shown as "check before ordering again", with no retry reaching Ophelia), and the bot wall (retryable).
- Next: compile `lens/Scripts` in Lens Studio and run three new wearers through the browser rehearsal.
