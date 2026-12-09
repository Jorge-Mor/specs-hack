---
title: "3D Asset Generation | Lens Studio Docs"
description: Generate and edit 3D assets from a text prompt or a reference image with the 3D Asset tool in Lens Studio AI, then import them into your Lens.
fetched: 2026-12-09
canonical: "https://docs.lensstudio.com/build-with-ai/genai-suite/3dag-generation"
---

# 3D Asset Generation

Generate and edit 3D assets from a text prompt or a reference image with the 3D Asset tool in Lens Studio AI, then import them into your Lens.

- Available on all platforms

3D Asset Generation creates and customizes 3D assets for your Lenses from a text prompt, with an optional reference image. In Lens Studio it's the **3D Asset** tool. This page covers every feature of the tool, from the first prompt to importing the asset into your project, and ends with [prompt guidelines for 3D Asset Generation](#prompt-tips-and-hacks) that help you get better results.

## Open the 3D Asset tool in Lens Studio AI

1. In the Lens Studio toolbar, select **Lens Studio AI**.

   ![The Lens Studio toolbar with the Lens Studio AI button outlined in red](https://docs.lensstudio.com/img/build-with-ai/genai-suite/genai-suite-toolbar-lens-studio-ai.png)

   The Lens Studio AI panel opens on the GenAI Suite home, a grid of tool cards under **Generate ML models and Assets**.

   ![The Lens Studio AI panel on the GenAI Suite home, with tool cards under Generate ML models and Assets](https://docs.lensstudio.com/img/build-with-ai/genai-suite/genai-suite-home.png)
2. Scroll the panel to the **3D Asset** card, near the end of the grid, and select it.

   ![The end of the GenAI Suite tool grid, with cards including 3D Asset, Character Animation, Texture Generator, and 3D Capture](https://docs.lensstudio.com/img/build-with-ai/genai-suite/genai-suite-tools-grid-end.png)

3D Asset Generation is also an Asset Library plugin. If the **3D Asset** card isn't in the grid, install the **3D Asset** plugin from the **Asset Library**. Once installed, you can also open it from the **Asset Browser**.

## Find your way around the 3D Asset tool

The 3D Asset tool has three areas:

- **Create new Asset**: the toolbar where you create and edit models.

  ![The 3D Asset tool with the Create new Asset panel on the left](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-23.png)
- **Gallery**: every asset you created, with its status.

  ![The 3D Asset Gallery listing created assets with their statuses](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-20.png)
- **Search**: a search field for finding an asset among the ones you created. The **All Effects** filter beside it narrows the Gallery.

  ![The 3D Asset Search field above the Gallery](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-2.png)

  ![Typing bana in the Search field leaves only the banana asset in the Gallery](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-18.png)

## Create a 3D asset with 3D Asset Generation

### Describe the asset in a text prompt

In **Prompt**, describe the asset you want to create. To start from a random prompt instead, select **Surprise me**. For wording that works well, see [Write prompts that get good 3D assets](#prompt-tips-and-hacks).

![The Prompt field with the Surprise me link above it](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-1.png)

### Add a reference image (optional)

In **Image Reference**, upload an image from your computer. The tool still needs a text prompt when you add an image: it uses both.

![The Image Reference field with an uploaded image](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-24.png)

### Exclude details with a negative prompt

In **Negative Prompt**, describe what you want to keep out of the generated asset.

![The Negative Prompt field below the prompt](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-5.png)

### Pick one of four previews

1. Select **Generate Previews**. The tool shows four previews of the future asset.
2. Select the preview that best fits your needs. The tool prompts "Select a preview to generate a high-quality model."

   ![Four previews of the asset, one of them selected](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-12.png)
3. If none of the previews fit, edit the prompt or settings and select **Regenerate** to get new previews.

   ![The Regenerate button below the previews](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-10.png)

### Generate the 3D asset

1. When you've selected a preview, select **Generate Asset**.

   ![The Generate Asset button](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-26.png)
2. Follow progress in the status bar. 3D asset creation takes about 10–15 minutes.

   ![The status bar reporting the progress of the asset generation](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-9.png)

## Preview and edit a generated 3D asset

When generation finishes, open the asset from the Gallery to preview it and change it.

![A generated bear asset in the preview, with Update the Asset options, the Prompt, Image Reference, and Negative Prompt fields on the left](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-21.png)

### Change the geometry or texture of a 3D asset

1. Under **Update the Asset**, select **Change Geometry** or **Change Texture**.
2. Add details to **Prompt**, add a reference image, or adjust the other settings.
3. Select **Update Asset** and wait for the result. The tool creates the updated asset as a new effect and shows it in the Gallery.

![The bear asset's prompt extended with and shovel in big paws, ready for Update Asset](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-17.png)

### Delete a 3D asset

To remove an asset you no longer need, open it and select the trash can button (**Delete**).

![The trash can Delete button](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-15.png)

## Import a 3D asset into your Lens

1. Select **Import to Project** to start building a Lens with your 3D asset.

   ![The Import to Project button on a completed 3D asset](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-3.png)
2. In the import dialog, set **Asset Quality** to **Low**, **Medium**, **High**, or **Max**, keeping the asset size in mind. Higher quality gives a higher **Polycount** and **Texture size**, and a larger **Estimated Asset Size**.

   ![The Import Asset to Project dialog with Asset Quality set to High, Polycount 15000, Texture size 1024, and the Estimated Asset Size](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-25.png)
3. Select **Import**. Lens Studio unpacks the asset into your project as a Generative 3D Package, an object prefab that holds the mesh.

### Save and test the Lens

When you're satisfied with the result, save your project.

Then export the Lens to test it on Snapchat.

When building for SPECS, test the Lens in the Preview set to SPECS 27 and send it to SPECS: see [Preview Lenses for SPECS](https://docs.lensstudio.com/get-started/connect-and-test/preview-lenses-for-specs) and [Send a Lens to SPECS](https://docs.lensstudio.com/get-started/connect-and-test/send-a-lens-to-specs).

## Write prompts that get good 3D assets

### Write a text prompt for 3D Asset Generation

1. **Avoid too many details.** Describe the asset's main properties, such as its main color or the attributes you want it to have, but keep to a few key attributes.
   - ✅ **Good:** `dragon with emerald green scales, large wings, fiery eyes`
   - 👎 **Bad:** `dragon, deep emerald green scales with subtle blue undertones, massive wings spanning twenty feet with intricate vein patterns, fiery eyes glowing with a detailed fiery texture, sharp claws detailed with worn edges`
2. **Use comma-separated phrases, not sentences.** Split a long description into phrases of 2–3 words separated by commas.
   - ✅ **Good:** `unicorn, white fur, spiraled horn, golden hooves, highres`
   - 👎 **Bad:** `Create a unicorn with white fur, a spiraled horn, and golden hooves; ensure it's a high-quality, high-resolution, high-polygon model`
3. **Don't write "a 3D model of…" or similar.** Saying explicitly that you want a 3D model can make the generated asset less detailed.
   - ✅ **Good:** `a playful corgi dog`
   - 👎 **Bad:** `a playful corgi dog as a 3d model`
4. **Describe the object, not the scene.** The tool doesn't reconstruct 3D scenes: it generates a single 3D model.
   - ✅ **Good:** `an american eagle statue, high quality`
   - 👎 **Bad:** `an american eagle flying in an empty forest, high quality statue`
5. **Put the concept first.** The words at the start of your prompt have the most influence, so they should fully describe the concept.
   - ✅ **Good:** `big sunglasses, green good quality, highres,`
   - 👎 **Bad:** `highres, hi-poly, good quality, 3D model, sunglasses`

### Choose a reference image for 3D Asset Generation

1. **Use an image that is close to square.** The tool center-crops the image, so a nearly square image keeps the important content.

   ![Aspect ratios for a reference image: 4:3 and 1:1 work, 16:9, 9:16, and 2.35:1 don\&#39;t](https://docs.lensstudio.com/assets/images/3dag-19-32ee6ee4a1e1416f70bf657e6bdb6877.jpg)
2. **Show a single, distinguishable object.** The tool reconstructs a single 3D asset, so for the best result make sure that:
   - The image has a single object (no groups of objects or environments).
   - The object is distinct from its background.
   - No people are in the shot.
   - The whole object is in the frame, not cut off.

   ✅ **Good:**

   ![A husky standing on a rock, its whole body in the frame](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-16.png) ![A cartoon teddy bear on a white background](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-8.jpg)

   👎 **Bad:**

   ![A close-up of a husky's head, the body cut off](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-13.png) ![Three children at a decorated party table](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-7.png) ![A forest with no single object](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-27.png) ![Two huskies side by side](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/3dag-6.png)
3. **Write a matching prompt.** The tool uses the text prompt even when you add an image, so write one that matches the image, following [Write a text prompt for 3D Asset Generation](#write-a-text-prompt-for-3d-asset-generation).
