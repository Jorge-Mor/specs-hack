# SPECS Hack · Brussels ’26

Preparation for the Snap SPECS hackathon on December 10–11, 2026. Start here for the idea, source material, and the next practice session.

## The dress in the painting

A visitor pinches the hem of a painted dress and pulls it out of the portrait. It peels away as a flat brushstroke, then opens into a garment they can hold. When they turn it around, they discover the pearl buttons on the back. The painting only ever showed the front.

If they want the dress, they turn over the sewn-in label, choose a size, review the price and confirm the order through Ophelia. Build around one real product whose front, back, and available variants match the garment in the Lens. The dress is the leading concept; the exact garment and checkout route are open.

For the first rehearsal, a front image and a distinctive back are enough. Success means a new wearer discovers the back on their own. Work on checkout once that interaction feels good.

## Run the demo

```sh
cd demo && go run .     # then open http://localhost:8026
```

This runs the whole interaction in a browser, as a gala: walk a hall of seven portraits (W A S D or the arrow keys, drag to look) and pull any of seven real dresses out of its painting. They're all **Diane von Furstenberg dresses from DVF Belgium**, €450 to €975, each built from DVF's own product photos. Pinch (press and drag) a hem, pull the dress free, turn it to see the back, then turn over the label to pick a size and order. The checkout is an offline fixture by default. With an Ophelia key, `CHECKOUT=store` shows each dress's total from DVF's own checkout, and Confirm places a practice order that charges nothing. Open **Lab** to rehearse failures and simulate the additive display, and **Rehearsal** to time a new wearer. [Details](demo/README.md)

On the label, **Try it on in the mirror** opens a mirror: the laptop webcam with the dress laid over you, live, and with a FASHN key on the server, an AI photo of you wearing it. On the glasses the photo is of your reflection in a real mirror.

The same gala is built as a Lens in `~/Projects/dress-lens` and runs end to end in Lens Studio's SPECS 27 Preview. It hasn't run on glasses yet. [How to run it](lens/README.md)

## Where things go

| I want to… | Open |
| --- | --- |
| Know what to do before and during the two days | [Hack day plan](hack-day.md) |
| Open, run or change the dress Lens | [The dress Lens](lens/README.md) |
| Rehearse with a new wearer or change the checkout | [Browser rehearsal and backend](demo/README.md) |
| See how Simon Leon and Isaiah Ballah built ShotScout, or find a prompt to try | [Prompt notebook](prompts.md) |
| Pick my next practice session or record what worked | [Learning log](learning-log.md) |
| Set up Lens Studio, connect Codex, look up an API, or check the event schedule | [Brussels developer guide](brussels-guide.md) |

The guide includes our earlier postcard exercise. The dress concept above is the current direction. Building starts at glasses checkout, Thursday at 11:00, at The Egg, Rue Bara 175. The 09:30 opening covers the rules. Bring the question about reusable code, assets, and an existing commerce backend to the organizers before treating prep work as part of the entry. [Event agenda](https://devevents.specs.com/specshackbrussels26)

After a session, add the prompt you actually used and what happened in the learning log. If you would use that prompt again, give it a permanent entry in the prompt notebook.
