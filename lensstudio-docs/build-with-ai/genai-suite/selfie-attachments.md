---
title: "Selfie Attachments | Lens Studio Docs"
description: Generate a static or animated prop from a text prompt with Selfie Attachments in Lens Studio AI, and attach it to the person in your Lens.
fetched: 2026-12-09
canonical: "https://docs.lensstudio.com/build-with-ai/genai-suite/selfie-attachments"
---

# Selfie Attachments

Generate a static or animated prop from a text prompt with Selfie Attachments in Lens Studio AI, and attach it to the person in your Lens.

- Snapchat
- SPECS
- Camera Kit Web
- Camera Kit Mobile

- Snapchat Fully supported
- SPECS Fully supported
- Camera Kit Web Not supported
- Camera Kit Mobile Not supported

**Selfie Attachments** generates a prop from your description and places it on the person in your Lens. Describe anything from floating kittens to a Roman helmet, and the tool builds it as a 3D attachment for the head, face, neck, or shoulders. You choose whether the attachment stays static or comes to life as an animation.

## Open Selfie Attachments in Lens Studio AI

1. In the Lens Studio toolbar, select **Lens Studio AI**.

   ![The Lens Studio toolbar with the Lens Studio AI button outlined in red](https://docs.lensstudio.com/img/build-with-ai/genai-suite/genai-suite-toolbar-lens-studio-ai.png)

   The Lens Studio AI panel opens on the GenAI Suite home, a grid of tool cards under **Generate ML models and Assets**.

   ![The Lens Studio AI panel on the GenAI Suite home, with Face Generator, Style Generator, and AI Photo Duo cards](https://docs.lensstudio.com/img/build-with-ai/genai-suite/genai-suite-home.png)
2. Scroll the panel to the **Selfie Attachments** card, in the lower part of the grid beside **Face Mask**, and select it.

   ![The end of the GenAI Suite tool grid, with cards including Selfie Attachments and Face Mask](https://docs.lensstudio.com/img/build-with-ai/genai-suite/genai-suite-tools-grid-end.png)

Selfie Attachments is also an Asset Library plugin. If the **Selfie Attachments** card isn't in the grid, install the **Selfie Attachments** plugin from the **Asset Library**. Once installed, you can also open it from the **Asset Browser**.

## Find your way around the Selfie Attachments tool

The Selfie Attachments tool has three areas:

- **Creation Panel**: the input fields for the text prompt (**Attachments Prompt**), the image prompt (**Image Reference**), the **Seed**, and the **Animation Prompt (Optional)**.

  ![The Selfie Attachments Creation Panel with its prompt, image, seed, and animation fields](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-5.png)
- **Gallery**: every attachment you created, with its status.

  ![The Selfie Attachments Gallery listing created attachments with their statuses](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-6.png)
- **Search**: search and filter the attachments you created.

  ![The Selfie Attachments Search field and filter above the Gallery](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-7.png)

## Create a selfie attachment with Selfie Attachments

Selfie Attachments makes a static attachment or an animated one, depending on the **Animation Prompt (Optional)** field: enter an animation description there for an animated attachment, or leave it empty for a static one.

Lens Studio estimates 5–10 minutes to generate a static attachment and about 2 hours to generate an animated one. You can close the tool while it works and come back later.

The following steps create an animated attachment.

1. To try one of the default prompts and get familiar with the tool, select **Surprise me**.

   ![The Surprise me button in the Selfie Attachments Creation Panel, with a default prompt filled in](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-88.png)
2. To use your own prompt, describe the attachment you want in the **Attachments Prompt** field. To reproduce an experiment or control the randomness of the generation, set the **Seed**.

   ![The Attachments Prompt field with a custom description and the Seed field beside it](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-8.png)
3. Under **Style**, choose the look of the attachment:
   - **Default**: a balanced, neutral result.
   - **Cartoon**: a fun, stylized look.
   - **Realistic**: lifelike, high-fidelity output.

   ![The Style options Default, Cartoon, and Realistic in the Creation Panel](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-styles.png)
4. Optional: to guide the generation closer to your vision, add an image in **Image Reference**.

   ![An image added to the Image Reference field of the Creation Panel](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-89.png)

   > **Tip**
   >
   > Text prompts currently produce the highest-quality attachments. Build your request on a text prompt, and add an image prompt only as a supplement.
5. For an animated attachment, describe the animation in the **Animation Prompt (Optional)** field.

   ![The Animation Prompt field filled with an animation description](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-anim-prompt.png)
6. When your prompt is ready, select **Generate previews**.

   ![The Generate previews button at the bottom of the Creation Panel](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-9.png)

   The tool shows four previews of the attachment.
7. Select the preview that fits your needs best, then select **Preview animations**.

   ![Four attachment previews with one selected and the Preview animations button](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-10.png)

   The tool shows four new previews, each animated according to your animation prompt.
8. Select the animated preview that fits your needs best, then select **Generate Attachment**.

   A new tile appears in the Gallery, with a loading indicator in its corner that shows the progress. Lens Studio estimates about 2 hours for an animated attachment; you can close the tool and come back later.

   ![A new attachment tile in the Gallery with a progress indicator in its corner](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-tile.png)
9. When the animated attachment is ready, select its tile in the Gallery to review it.

   If the animation doesn't match your expectations, select **Change animation** to keep the same attachment and adjust only the animation. To change all the prompts, select **Change attachment** instead.

   ![The attachment details page with the Change animation and Change attachment buttons](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-12.png)
10. To see the static attachment, switch to the **Static** tab. To import only the static attachment instead of the animated version, clear **Include animation**, then select **Import to project**.

    ![The Static tab of the attachment details page with the Include animation checkbox](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-include.png)
11. When you're satisfied with the animated attachment, select **Import to project** to add it to your project.

    ![The Import to project button on the attachment details page](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-import.png)

You can also animate a static attachment you created earlier: open it, select **Add animation**, and enter an animation prompt.

![The Add animation button on the details page of a static attachment](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-animate-old.png)

## Configure the imported selfie attachment

When you select **Import to project**, Lens Studio downloads the attachment as a prefab and instantiates it under the main camera in the **Scene Hierarchy**, with every element it needs, including the component that plays the animation.

The component has these options for configuring an animated attachment:

- **Start Events**: one or more events that trigger the animation.
- **Delay**: the time to wait before the animation starts playing.
- **Playback Speed**: how fast the animation plays relative to its original speed.
- **Loop Options**: how the animation repeats, such as looping continuously or playing back and forth (ping-pong).
- **Infinite Loop**: whether the animation plays endlessly without stopping.

![The attachment's animation component in the Inspector with Start Events, Delay, Playback Speed, Loop Options, and Infinite Loop](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-component.png)

To combine Selfie Attachments with Style Generator, Head Generator, and the Zoom component, see [Animated Selfie Attachments & More](https://docs.lensstudio.com/build-with-ai/genai-suite/selfie-attachments-and-more).

## Adjust the position of a selfie attachment on the person

The attachment can end up slightly misaligned with the person. To fix it, select the attachment in the **Scene Hierarchy** and fine-tune its **Transform** values in the **Inspector**.

![The attachment scene object selected in the Scene Hierarchy, with its Transform Position, Rotation, and Scale outlined in the Inspector and the attachment on the person in the Preview](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-14.png)

## Clean up unwanted splats in a selfie attachment with Supersplat

A generated attachment can include stray splats that clutter the asset. You can remove them by hand in the Supersplat editor. Here's an attachment before and after cleanup:

![The same attachment before and after cleanup, with the stray splats gone on the right](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-20.jpeg)

1. After generation, find the splat (`.ply`) file in the **Asset Browser**, under **Selfie Attachments Package** > **Accessories** > **head**. Right-click it, select **Open in Finder**, and move the file somewhere convenient, such as your Desktop.

   ![The attachment's .ply file selected in the Asset Browser, with Open in Finder in its context menu](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-21.jpeg)

   ![The .ply file moved to the Desktop in Finder](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-22.jpeg)
2. Open the [Supersplat editor](https://superspl.at/editor) in your browser, and drag the `.ply` file onto the canvas.

   ![The attachment loaded on the Supersplat editor canvas](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-23.jpeg)
3. In the right panel, turn on **Splat Mode**.

   ![The Splat Mode control in the Supersplat right panel](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-24.jpeg)

   ![The attachment rendered in Splat Mode, showing individual splats](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-25.jpeg)
4. In the bottom panel, turn on **Lasso Select** (or another selection tool), and select the splats to delete. Rotating the asset makes the stray splats easier to see.

   ![The Lasso Select tool in the Supersplat bottom panel](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-26.jpeg)

   ![Stray splats selected with the lasso around the attachment](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-27.jpeg)
5. Press `Backspace` or `Delete` to remove the selected splats. Repeat until you're happy with the result.
6. Export the cleaned splat: select **File** > **Export** > **PLY (.ply)**, then select **Export** in the dialog.

   ![The Supersplat File menu with Export and PLY (.ply) selected](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-29.jpeg)

   ![The Supersplat Export dialog with the Export button](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-30.jpeg)
7. Drag the cleaned splat into your Lens Studio project, alongside the original `.ply` file. Then select the attachment scene object and, in its **Gaussian Splatting** component, set the **Asset** field to the cleaned splat.

   ![The cleaned splat beside the original .ply file in the head folder of the Asset Browser](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-32.jpeg)

   ![The attachment scene object selected, and the cleaned splat chosen for the Asset field of its Gaussian Splatting component](https://docs.lensstudio.com/img/lens-studio/5-selfie-attachments/selfie-attach-33.jpeg)

Repeat these steps whenever a splat needs more cleanup.

## Write prompts for Selfie Attachments

You can write a Selfie Attachments prompt in a few ways. Pick the style that feels most natural to you.

### Prompt styles for Selfie Attachments

1. **Instruction-based (recommended)**

   Tell the tool exactly what to create and where to place it on the body, as if you were giving directions to an artist. Examples:
   - "add a purple octopus with long tentacles sitting on top of my head"
   - "put a donut with sprinkles around my entire face like a face mask"
   - "place a shiny silver monocle over my right eye"
2. **Description-based**

   Describe a person with the prop already there. It's more casual, and still works well. Examples:
   - "a person with a huge jello instead of a head"
   - "a person wearing a majestic Roman helmet with a red plume"
   - "a person with a giant hamburger stacked on their head"
3. **Vibe-based**

   Describe your mood, theme, or aesthetic, and let the tool surprise you. Examples:
   - "I love sea creatures - make something fun and tentacly"
   - "Give me festival energy. Colorful, loud, and wild."
   - "Something goofy that makes my head look like a dessert"

### Tips for better Selfie Attachments results

1. **Be specific.** One to three sentences usually works best. Both of these examples work well:
   - "a person wearing a yellow chef hat with colorful fruit and vegetable decorations"
   - "a person with a giant fish on the head has its mouth wide open and is eating the head. the upper jaw of the fish is on the head and the lower jaw of the fish is around the neck. the face of the person is inside the mouth."
2. **Describe the placement precisely when it could be ambiguous.** Use terms like "on top of the head," "covering the face," or "resting on the shoulder."
3. **Don't describe the person.** Leave out age, skin color, and personal traits: the tool focuses only on the attachment.
4. **Stay within the supported body regions**: head, face, neck, and shoulders.
5. **Ask for one prop per generation.** Stacking many elements at once works less well.
6. **Expect to try a few times.** Change the **Seed** and select **Generate previews** again to explore new variations.

### Fix common Selfie Attachments problems

1. **The prop is in the wrong place.** Props such as animals can end up covering the whole head instead of sitting on top of it. To fix this, describe the placement in more detail. Prompts that work:
   - "a person with a hamburger on top of the head. Bottom of the hamburger is positioned just above the forehead"
   - "…the upper jaw of the fish is on the head and the lower jaw of the fish is around the neck"
2. **The prop isn't supported.** Selfie Attachments doesn't support these:
   - Transparent glasses, makeup, tattoos, and full-body wearables.
   - Items placed on the hands, feet, or lower body, which don't render properly.

### More prompt ideas for Selfie Attachments

- "add a golden crown floating slightly above my head, with glowing gems"
- "a person with a cluster of helium balloons lifting their head upward"
- "wrap a fluffy pink scarf loosely around the neck"
- "add a tiny UFO hovering just above my left eyebrow"
- "a person with spaghetti noodles draped over their face like a curtain"

Now it's your turn: get weird, get wild, get wearable. A great prop starts with a great prompt.
