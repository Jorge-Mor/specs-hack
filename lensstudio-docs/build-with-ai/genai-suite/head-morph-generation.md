---
title: "Head Generator | Lens Studio Docs"
description: Generate a 3D head from a text prompt or an image reference with Head Generator in Lens Studio's GenAI Suite, then drive it with facial expressions in your Lens.
fetched: 2026-12-09
canonical: "https://docs.lensstudio.com/build-with-ai/genai-suite/head-morph-generation"
---

# Head Generator

Generate a 3D head from a text prompt or an image reference with Head Generator in Lens Studio's GenAI Suite, then drive it with facial expressions in your Lens.

- Snapchat
- SPECS
- Camera Kit Web
- Camera Kit Mobile

- Snapchat Fully supported
- SPECS Partially supported
- Camera Kit Web Not supported
- Camera Kit Mobile Not supported

Head Generator generates and customizes 3D heads for your Lenses. It uses AI to generate a 3D head that facial expressions can then drive, similar to [Face Morph](https://docs.lensstudio.com/develop/capabilities/ar/face/face-morph).

This guide covers every feature of Head Generator and how to write prompts that get the most out of your 3D heads.

## Open Head Generator

### Launch Head Generator from Lens Studio AI

1. In the Lens Studio toolbar, select **Lens Studio AI**. The Lens Studio AI panel opens on the GenAI Suite home, a grid of tool cards under **Generate ML models and Assets**.

   ![The Lens Studio toolbar with the Lens Studio AI button outlined in red](https://docs.lensstudio.com/img/build-with-ai/genai-suite/genai-suite-toolbar-lens-studio-ai.png)
2. Select the **Head Generator** card. It is in the upper part of the tool grid, after **Dreams Animated** and **AI Video Transform**, beside **Body Generator**.

   ![The Lens Studio AI panel on the GenAI Suite home, with tool cards under Generate ML models and Assets](https://docs.lensstudio.com/img/build-with-ai/genai-suite/genai-suite-home.png)

   Scroll the grid to see all the tools.

   ![The end of the GenAI Suite tool grid, with cards including Selfie Attachments, Face Mask, and 3D Asset](https://docs.lensstudio.com/img/build-with-ai/genai-suite/genai-suite-tools-grid-end.png)

If the **Head Generator** card is missing, install the tool from the **Asset Library**, where it is listed as the **Head Morph** plugin. Once installed, you can also open it from the **Asset Browser**.

### Find your way around the Head Generator window

1. **Creation panel:** Provides the tools for creating and editing 3D heads.

   ![The creation panel on the left of the Head Generator window highlighted](https://docs.lensstudio.com/img/lens-studio/5-head-generator/head-gen-creation-panel.png)
2. **Gallery:** Shows all the 3D heads you've created, with their statuses.

   ![The Gallery of the Head Generator window highlighted, showing generated heads and their statuses](https://docs.lensstudio.com/img/lens-studio/5-head-generator/head-gen-gallery.png)
3. **Search:** Searches through the 3D heads you've created.

   ![The Search field above the Head Generator Gallery highlighted](https://docs.lensstudio.com/img/lens-studio/5-head-generator/head-gen-search.png)

## Generate a 3D head and import it into your project

1. Enter a text description of the 3D head you want to generate in the **Prompt** field. To insert one of the default prompts and get familiar with the creation flow, select **Surprise me**.

   ![The Prompt field of Head Generator with a description of a 3D head](https://docs.lensstudio.com/img/lens-studio/5-head-generator/head-gen-text-prompt.png)
2. If you have an image of the 3D head you want, add it as an image reference, below the prompt. You can generate from a prompt, from an image reference, or from both together: the image reference guides the look of the head.

   > **Tip**
   >
   > An image reference currently produces the highest-quality 3D heads. Use one to get results that match the look you want as closely as possible.

   ![An image of a cat added as the image reference in the Head Generator creation panel](https://docs.lensstudio.com/img/lens-studio/5-head-generator/head-gen-image-prompt.png)
3. Optionally, change the **Seed**, which controls the randomness of the generation, to explore different results.
4. When your prompt or image reference is ready, select **Generate previews**.

   ![The Generate previews button of Head Generator highlighted](https://docs.lensstudio.com/img/lens-studio/5-head-generator/head-gen-generate.png)
5. Head Generator shows four previews of the future 3D head. If they don't match what you want, select **Regenerate** to get four new options.

   ![Four generated head previews with the Regenerate button highlighted](https://docs.lensstudio.com/img/lens-studio/5-head-generator/head-gen-regenerate.png)
6. When you're satisfied with a preview, select it, then select **Generate asset**.

   ![One of the four head previews selected, with the Generate asset button highlighted](https://docs.lensstudio.com/img/lens-studio/5-head-generator/head-four-previews.png)
7. A new tile appears in the Gallery, with a loading indicator in its corner that shows the progress.

   > **Info**
   >
   > Generating the 3D head takes up to 1 hour. You can close Head Generator and come back later.

   ![A new tile in the Head Generator Gallery with a loading indicator in its corner](https://docs.lensstudio.com/img/lens-studio/5-head-generator/head-gen-queue.png)
8. When the 3D head has been generated, the completed preview appears in the Gallery. Select it to open the 3D head in the detail view. If it doesn't match what you want, select **Copy settings** to adjust your prompt and generate again: your original 3D head stays in the Gallery, and Head Generator creates a new one.

   ![The detail view of a generated 3D head with the Copy settings button highlighted](https://docs.lensstudio.com/img/lens-studio/5-head-generator/head-gen-copy-settings.png)
9. If the 3D head matches what you want, select **Import to Project** to bring it into your project and continue building your Lens.

   ![The detail view of a generated 3D head with the Import to Project button highlighted](https://docs.lensstudio.com/img/lens-studio/5-head-generator/head-gen-import.png)

The import adds a **Head Binding** object, with a Head component that drives the generated head, to the **Scene Hierarchy**, and the **Preview** shows the 3D head applied to the model.

If the generated head looks misaligned with the person's head, adjust its position by changing its **Transform** values until it fits.

## Test and share your Head Generator Lens

When building for Snapchat, test your Lens on a device with [Pairing to Snapchat](https://docs.lensstudio.com/develop/foundation/lens-studio-workflow/pairing-to-snapchat). To learn how to share your creation, see [Submitting Your Lens](https://docs.lensstudio.com/publish/submit-and-review/submitting-your-lens).

To combine Head Generator with Style Generator, Selfie Attachments, and the Zoom component, see [Animated Selfie Attachments & More](https://docs.lensstudio.com/build-with-ai/genai-suite/selfie-attachments-and-more).

## Write prompts that generate the 3D head you want

Head Generator generates high-quality human and non-human subjects, such as animals, creatures, objects, or stylized characters.

### Split long descriptions into short context phrases

Divide a long sentence into context phrases of two or three words, separated by commas.

- This prompt gives strong results: `1 human head, big sunglasses, red curly hair, realistic portrait, green lizard skin, good quality, highres, hipoly model, snake teeth, opened mouth`
- This prompt gives weaker results: `Human that have green lizard skin and red curly hair wears big sunglasses he also has white snake teeth his mouth is opened also make it high quality 3D hipoly model`

### Describe the character, features, details, emotion, style, and color

- **Character**: Name the character you want to create.
  - Example: rhino, medieval king, clown, alien, samurai, robot, baby penguin
- **Features**: Name the face and head features you want to emphasize.
  - Example: horn, fur, spiky hair, huge nose, big eyes, elf ears, facial tattoo, snake teeth, opened mouth
- **Details**: Add descriptors for accessories and distinctive details.
  - Example: wig, crown, plague mask, wizard hat, pilot helmet, glasses
- **Emotions**: Name emotions if you need them.
  - Example: smiling, angry, cute, excited, sad, scared
- **Style**: Name a style if you need one.
  - Example: realistic, cartoon, steampunk, anime, retro, minimalistic
- **Color**: Color words give you more control, but too many color phrases can produce visual artifacts.

### Add keywords for detail, realism, and shape

- **High-poly**: Increases the level of detail.
- **3D printed**: Produces geometric models with minimal overhangs.
- **Anatomy**: Produces detailed human or animal models.
- **Hyper-realistic**: Increases the realistic, natural effect.
- **Biomorphic**: Creates smooth abstract shapes.

### Put the most important words first

The words at the start of your prompt have the most influence, so they should fully reflect the concept.

- This prompt gives strong results: `1 human head, big sunglasses, red curly hair, realistic portrait, green lizard skin, good quality, highres, hi poly model, snake teeth, opened mouth`
- This prompt gives weaker results: `highres, hi-poly, good quality 3D model, snake teeth, green lizard skin, curls, red hair, human head`
