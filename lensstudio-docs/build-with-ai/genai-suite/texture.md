---
title: "Texture Generator | Lens Studio Docs"
description: Generate textures for your Lens from a text prompt with the Texture Generator in the Lens Studio GenAI Suite, then import them into your project.
fetched: 2026-12-09
canonical: "https://docs.lensstudio.com/build-with-ai/genai-suite/texture"
---

# Texture Generator

Generate textures for your Lens from a text prompt with the Texture Generator in the Lens Studio GenAI Suite, then import them into your project.

- Snapchat
- SPECS
- Camera Kit Web
- Camera Kit Mobile

- Snapchat Fully supported
- SPECS Partially supported
- Camera Kit Web Fully supported
- Camera Kit Mobile Fully supported

The Texture Generator creates textures from a text prompt and imports them into your Lens Studio project. Use it for unique designs and materials in any style: city landscapes for backgrounds, fabric patterns, metal surfaces, wood textures, or abstract visuals.

The Texture Generator is also available to the Lens Studio AI assistant as the chat tool **GenerateTexture**, which creates PBR textures and patterns that tile when you ask for them in the chat.

## Open the Texture Generator in Lens Studio

1. In the Lens Studio toolbar, select **Lens Studio AI**.

   ![The Lens Studio toolbar with the Lens Studio AI button outlined in red](https://docs.lensstudio.com/img/build-with-ai/genai-suite/genai-suite-toolbar-lens-studio-ai.png)

   The **Lens Studio AI** panel opens on the GenAI Suite home, **Welcome to the GenAI Suite**, with a grid of tool cards under **Generate ML models and Assets**.

   ![The Lens Studio AI panel on the GenAI Suite home, with tool cards under Generate ML models and Assets](https://docs.lensstudio.com/img/build-with-ai/genai-suite/genai-suite-home.png)
2. Scroll the tool grid to the **Texture Generator** card and select it.

   ![The end of the GenAI Suite tool grid, with cards including 3D Asset, Character Animation, Texture Generator, and 3D Capture](https://docs.lensstudio.com/img/build-with-ai/genai-suite/genai-suite-tools-grid-end.png)

The Texture Generator is an Asset Library plugin. If the **Texture Generator** card is missing from the grid, install the Texture Generator plugin from the **Asset Library**. Once installed, you can also open the Texture Generator from the **Asset Browser**.

## Generate a texture from a text prompt

1. In the Texture Generator, select **Surprise Me** to fill in one of the default prompts and get familiar with the model.

   ![The Texture Generator with the Surprise Me button next to the Prompt field](https://docs.lensstudio.com/img/lens-studio/5-texture/texture-surprise-me.png)
2. To use your own prompt, describe the texture you want in the **Prompt** field, in up to 200 characters.

   ![The Texture Generator Prompt field with a texture description typed in](https://docs.lensstudio.com/img/lens-studio/5-texture/texture-text-prompt.png)
3. Select **Generate texture**. The preview shows "This may take up to 5 seconds." while the Texture Generator creates the texture.

   ![The Texture Generator with the Generate texture button below the Prompt field](https://docs.lensstudio.com/img/lens-studio/5-texture/texture-generate.png)
4. If the preview doesn't match what you want, change the prompt to explore other visual outcomes, then select **Regenerate** to create a new preview.

   ![The Texture Generator showing a generated texture preview and the Regenerate button](https://docs.lensstudio.com/img/lens-studio/5-texture/texture-regenerate.png)
5. When you're happy with the result, select **Import to project**.

   ![The Texture Generator showing a generated texture and the Import to project button](https://docs.lensstudio.com/img/lens-studio/5-texture/texture-import.png)

The generated texture appears in the **Asset Browser**, in a package folder named **Texture Generation Result**.

![The Asset Browser with the Texture Generation Result folder containing the generated texture](https://docs.lensstudio.com/img/lens-studio/5-texture/texture-in-project.png)

## Use and test the generated texture in your Lens

The texture from the Texture Generator is a regular texture asset in the **Asset Browser**: assign it to a material in your project and continue building your Lens.

When building for SPECS, the generated texture is a regular texture asset, so you can use it in any material in a SPECS Lens.

When building for SPECS, test the Lens in the Preview set to SPECS 27 and send it to SPECS: see [Preview Lenses for SPECS](https://docs.lensstudio.com/get-started/connect-and-test/preview-lenses-for-specs) and [Send a Lens to SPECS](https://docs.lensstudio.com/get-started/connect-and-test/send-a-lens-to-specs).
