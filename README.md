# The dress in the picture

*Our project for Snap's SPECS hackathon in Brussels, December 10–11, 2026.*

You see a picture of a dress. You pinch the dress and pull it out of the picture. Now it hangs in front of you. You can turn it around, try it on in a mirror and buy it.

It works for more than dresses. In the glasses version a house comes out of a painting the same way, at its real size, and you can buy it. And a person made from a photo can try the dresses on: you put a dress on her, walk her round the room, turn her, and save the outfit on her for later.

![Four moments in the glasses version: a dress in a gold frame, the dress pulled out on a hanger, an order with a shopping bag, and Look naming what it sees](media/lens.jpg)

There are two versions:

- **A web page.** It runs on any computer. Start with this one.
- **A Lens for the SPECS glasses.** It runs inside Snap's Lens Studio. It has not run on real glasses yet.

Here is a [video of the glasses version](media/dress-lens-walkthrough.mp4) (two and a half minutes, no sound). The dancer is its last part.

## Try it on your computer

You need three things: a computer, a web browser, and a free program called Go.

1. **Get Go.** Open [go.dev/dl](https://go.dev/dl/). Download Go and install it.
2. **Get this project.** On this project's GitHub page, click the green **Code** button. Then click **Download ZIP**. Open the ZIP file. You now have a folder called `specs-hack-main`.
3. **Open a terminal.** A terminal is a window where you type commands. On a Mac, open the app called **Terminal**. On Windows, open **PowerShell**.
4. **Go into the demo folder.** Type `cd` and a space. Drag the `demo` folder from inside `specs-hack-main` onto the terminal window. Press **Enter**.
5. **Start it.** Type this and press **Enter**:

   ```sh
   go run .
   ```

   Wait until you see `open http://localhost:8026`. The first time, this can take a minute. Leave the window open. The program is running now.
6. **Open the page.** In your web browser, go to this address:

   [http://localhost:8026/?mode=gallery](http://localhost:8026/?mode=gallery)

You are in a dark hall with seven pictures. Each one looks like this when you walk up to it:

![A dark hall with a lit picture of a long purple dress](media/gallery.jpg)

Now play:

1. **Walk.** Press the **up arrow** key to walk forward. Press the **left** and **right arrow** keys to turn.
2. **Pull a dress out.** Walk up to a picture. Press on the bottom of the dress, hold the mouse button down, and drag. The dress comes out of the picture!
3. **Turn it.** Drag the dress sideways. Keep going until you see its back. There is a small label there.
4. **Open the label.** Click the label. Pick a size. Look at the price.
5. **Buy it (pretend).** Click **Confirm**. Nothing is really bought and no money is spent.

To put everything back, press the **R** key. To stop the program, click the terminal window, hold **Ctrl** and press **C**.

### If it doesn't work

| What you see | What to do |
| --- | --- |
| `command not found: go` | Go is not installed yet. Do step 1 again. Then close the terminal and open a new one. |
| `no such file or directory` | The terminal is in the wrong folder. Do step 4 again. |
| `address already in use` | The program is already running in another terminal window. Use that one. |
| The page asks to use your camera | That is the **Look** part. Say yes to try it, or use the address in step 6. |
| The page is blank | Use Chrome, Edge or Safari, and check that the address is right. |

## What else it can do

- **Look.** Click **Look** at the top of the page. Point your camera at someone's clothes and pull a piece out of the picture. The page can then search for where it is sold. That search needs a Google key ([how to add keys](demo/README.md)).
- **The mirror.** On a dress's label, click **Try it on in the mirror**. Your camera shows you with the dress laid over you.
- **Real dresses.** The seven dresses are real ones from [DVF Belgium](https://dvfbelgium.com/en/collections/all-dresses), €450 to €975. The pictures are DVF's own product photos.

## The glasses version

The Lens does the same things for the SPECS glasses. Seven dresses stand in an arc around you in gold frames. You pull one out, and it hangs from a hanger. You order it, and a shopping bag appears. **Look** asks Google's Gemini what you are looking at and then finds it for sale.

There is an eighth frame too, with a person in it. Pull her out and she steps down to the floor, as tall as a real person. She dances, and she walks after you when you walk away. She is not a real person: a computer made her picture, and we turned the picture into a 3D figure.

She can also be the one who tries the dresses on. On Jorge's computer, the person in the eighth frame is made from Jorge's photo of Bo. A dress's label has a **Put it on Bo** button. Bo steps out of her frame wearing the dress. You can move her across the floor, turn her round, and save the outfit in her closet. The closet opens when you turn your left palm toward you. Bo's photo and the figure made from it are not in this repository.

A ninth frame holds a painting of a Brussels square with a house in it. The house is a real thing you can buy: a 17 cm ceramic house from a shop called Mini Keramika. Pull it out and it stands in front of you at its real size. Turn it, and buy it from its label.

![The dancer in her frame, stepping out of it, and dancing in the room](media/dancer.jpg)

Running it takes more set-up: Snap's Lens Studio, the web page's server, and a way for the Lens to reach that server. The Lens Studio project itself is not in this repository. The `lens` folder holds the code, pictures, 3D models and sounds we made for it. [How to run the Lens](lens/README.md)

## What is real and what is pretend

| Part | Real or pretend |
| --- | --- |
| The dresses, their prices and their sizes | Real. They come from DVF Belgium's shop. |
| The house and its price | Real. It is Mini Keramika's BEL 05, a ceramic miniature, €67.25 plus shipping. The 3D house was made by a computer from the shop's photo. |
| Buying | Pretend, unless you add a key. With a key it can read the real total from the shop, and it still only places practice orders. |
| Finding clothes for sale from a camera picture | Built, but it has only been tried with a stand-in for Google's search. |
| Trying a dress on as an AI photo | Real, with a key for a service called FASHN. |
| Trying a dress on Bo | Real in the Lens, but simple: the dress is laid over her and moves with her. It doesn't drape like cloth. |
| The dancer | Made up. A computer drew her and built her; nobody posed for it. |
| The glasses | Not tried yet. Everything ran in Lens Studio's preview on a computer. |

## Where things are

| I want to… | Open |
| --- | --- |
| Understand why we built it this way | [How we got here](how-we-got-here.md) |
| Know what to do before and during the two days | [Hack day plan](hack-day.md) |
| Open, run or change the Lens | [The dress Lens](lens/README.md) |
| Change the web page or the checkout | [Browser rehearsal and backend](demo/README.md) |
| See what we tried and what happened | [Learning log](learning-log.md) |
| Find a prompt to try, or see how the ShotScout team built theirs | [Prompt notebook](prompts.md) |
| Set up Lens Studio, look up an API, or check the event schedule | [Brussels developer guide](brussels-guide.md) |
| Read Snap's docs on building a Lens with an AI agent (CLAD, LEAF, the 3D generators) | [Lens Studio AI docs](lensstudio-docs/README.md) |

## The event

Building starts at glasses checkout on Thursday December 10 at 11:00, at The Egg, Rue Bara 175, Brussels. The 09:30 opening covers the rules. Before using any of this in our entry, we ask the organizers what code, pictures and services a team may bring. [Event agenda](https://devevents.specs.com/specshackbrussels26)

After a session, write the prompt you used and what happened in the [learning log](learning-log.md).

## Licence

The code and the writing in this repository are ours. You may use them under the [MIT licence](LICENSE): copy them, change them and share them, as long as the licence text stays with them.

Some things here are not ours to give away:

| What | Where | Whose it is |
| --- | --- | --- |
| DVF's dress photos, the pictures cut out of them, and the dresses' names | `demo/web/dresses/` and `lens/Textures/<dress>/`. They also show in the pictures and the video in `media/`. | Diane von Furstenberg and DVF Belgium. They are here to show the idea. Ask DVF before you reuse them. |
| Mini Keramika's photo of the house, the house's name, and the 3D house made from the photo | `lens/Textures/house/photo.png` and `lens/Models/Bel05House.glb` | Mini Keramika (ceramicminiatures.com). Here to show the idea, like DVF's photos. |
| three.js | `demo/web/vendor/three/` | Its authors, under the MIT licence in that folder |
| MediaPipe and its models | `demo/web/vendor/mediapipe/` | Google, under the Apache 2.0 licence in that folder |
| Generated 3D models and pictures | `lens/Models/*.glb`, `lens/Textures/LookRehearsal.jpg`, `lens/Textures/dancer/reference.png` and `lens/Textures/house/backdrop.png` | We made them with Snap's generators in Lens Studio. Check Snap's terms before you reuse them. |
