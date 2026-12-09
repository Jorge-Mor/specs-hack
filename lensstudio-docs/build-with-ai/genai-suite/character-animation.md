---
title: "Character Animation | Lens Studio Docs"
description: Pick, upload, generate from a text prompt, or capture from video an animation for a Bitmoji 3D or Body Morph character with the Lens Studio Character Animation tool.
fetched: 2026-12-09
canonical: "https://docs.lensstudio.com/build-with-ai/genai-suite/character-animation"
---

# Character Animation

Pick, upload, generate from a text prompt, or capture from video an animation for a Bitmoji 3D or Body Morph character with the Lens Studio Character Animation tool.

- Available on all platforms

The Character Animation tool in the Lens Studio GenAI Suite gives your character an animation in four ways: choose an existing animation from the Animation Library, upload your own animation file, generate a new animation from a text prompt, or upload a video and capture the animation from the person in it.

Every animation can be applied to a **Bitmoji 3D** character or a **Body Morph** character, so one tool covers different character types.

When building for SPECS, animate a Bitmoji 3D character; see [Bitmoji 3D](https://docs.lensstudio.com/develop/foundation/asset-library/bitmoji-3d).

## Open the Character Animation tool in Lens Studio

### Launch the Character Animation tool

1. In the Lens Studio toolbar, select **Lens Studio AI**.

   ![The Lens Studio toolbar with the Lens Studio AI button outlined in red](https://docs.lensstudio.com/img/build-with-ai/genai-suite/genai-suite-toolbar-lens-studio-ai.png)

   The **Lens Studio AI** panel opens on the GenAI Suite home, **Welcome to the GenAI Suite**, with a grid of tool cards under **Generate ML models and Assets**.

   ![The Lens Studio AI panel on the GenAI Suite home, with tool cards under Generate ML models and Assets](https://docs.lensstudio.com/img/build-with-ai/genai-suite/genai-suite-home.png)
2. Scroll the tool grid to the **Character Animation** card and select it.

   ![The end of the GenAI Suite tool grid, with cards including 3D Asset, Character Animation, Texture Generator, and 3D Capture](https://docs.lensstudio.com/img/build-with-ai/genai-suite/genai-suite-tools-grid-end.png)

The Character Animation tool is an Asset Library plugin. If the **Character Animation** card is missing from the grid, install the Character Animation plugin from the **Asset Library**. Once installed, you can also open the Character Animation tool from the **Asset Browser**.

### Choose how to create the animation

The Character Animation tool opens on a menu of four options:

- [**Animation Library**](#animation-library): choose a pre-made animation from the library and apply it.
- [**File Upload**](#upload-animation): upload your own animation file.
- [**Text Prompt**](#text-prompt): generate a new animation from a text prompt.
- [**Video Source**](#capture-from-video): upload a video and capture the animation from it.

![The Character Animation menu with four options: Animation Library, File Upload, Text Prompt, and Video Source](https://docs.lensstudio.com/img/lens-studio/5-character-animation/ca-menu-new.png)

## Apply an animation from the Animation Library

### Choose an animation in the Animation Library

The left side of the Animation Library lists every available animation, in three tabs:

- **Actions**: full-body animations *without* facial expressions.
- **Emotions**: full-body animations *with* facial expressions.
- **My Gallery**: *your custom animations*, after you generate them from a text prompt or a video. My Gallery also shows the status of each animation that is still generating.

![The Animation Library with the Actions, Emotions, and My Gallery tabs on the left](https://docs.lensstudio.com/img/lens-studio/5-character-animation/ca-library-left.png)

> **Tip**
>
> For a Bitmoji 3D character, you can add facial animations with [Bitmoji Face Animator](https://docs.lensstudio.com/develop/capabilities/bitmoji/bitmoji-avatar/bitmoji-face-animator).

To find an animation quickly in the selected tab, type in the search bar.

![The Animation Library search bar filtering the animations in the selected tab](https://docs.lensstudio.com/img/lens-studio/5-character-animation/ca-library-search.png)

### Choose a character for the animation

After you select an animation, choose the character to apply it to on the right side of the Animation Library. Switch between the **Bitmoji 3D** and **Body Morph** tabs at the top to apply the animation to a Bitmoji 3D character or a Body Morph character.

![The right side of the Animation Library with the Bitmoji 3D and Body Morph tabs and the character gallery](https://docs.lensstudio.com/img/lens-studio/5-character-animation/ca-library-right.png)

> **Tip**
>
> When building for Snapchat, an empty **Body Morph** tab means you haven't created a Body Morph character yet. Open the [Body Generator](https://docs.lensstudio.com/build-with-ai/genai-suite/body-morph-generation), create a character with its tools, and the character appears in the **Body Morph** gallery, ready for animations.

### Stitch several animations into one

Stitching joins animations from the Animation Library into one animation, in the order you add them.

1. In the Animation Library, select the first animation to stitch. A small preview of the animation appears in the lower corner of the scene, with a **+** button.

   ![The Animation Library with a small preview of the first selected animation and a plus button in the lower corner](https://docs.lensstudio.com/img/lens-studio/5-character-animation/ca-stitch-1.png)
2. Select **+** and choose the next animation. You can add up to five animations in total.

   ![The stitch strip in the lower corner holding two animation previews](https://docs.lensstudio.com/img/lens-studio/5-character-animation/ca-stitch-2.png)
3. When you've added all the animations you want, select **Blend animation**. A new tile appears in the library and shows the progress of the stitching.

   ![A new tile in the Animation Library showing the progress of the blended animation](https://docs.lensstudio.com/img/lens-studio/5-character-animation/ca-stitch-3.png)

### Import the animated character to your project

After you choose an animation and a character, select **Import to project** to bring them into your Lens Studio project.

![The Animation Library with an animation and a character selected and the Import to project button](https://docs.lensstudio.com/img/lens-studio/5-character-animation/ca-library-import.png)

## Upload an .fbx animation file

In the **File Upload** mode of the Character Animation tool, upload your own animation file.

1. Select the large **Upload .fbx** area and choose your animation file. The file must be an .fbx file of at most 20 MB.

   ![The File Upload mode with the Upload .fbx area, .fbx only, and Max File Size: 20 MB](https://docs.lensstudio.com/img/lens-studio/5-character-animation/ca-upload-animation.png)
2. The Character Animation tool opens the [Animation Library](#animation-library), where you can follow the progress of the upload.

## Generate an animation from a text prompt

In the **Text Prompt** mode of the Character Animation tool, generate an animation from a description.

1. Type a description of the animation in the input field.

   ![The Text Prompt mode with an animation description typed in the input field](https://docs.lensstudio.com/img/lens-studio/5-character-animation/ca-text-prompt.png)

   To see how prompts work, select **Surprise me** to fill in one of the default prompts. To clear the input field, select the trash icon in its top-right corner.

   ![The Text Prompt mode with the Surprise me button and the trash icon in the top-right corner of the input field](https://docs.lensstudio.com/img/lens-studio/5-character-animation/ca-text-surprise.png)
2. Select **Generate Animation**. The Character Animation tool opens the [Animation Library](#animation-library), where you can follow the progress of the generation in **My Gallery**.

   ![The Text Prompt mode with the Generate Animation button](https://docs.lensstudio.com/img/lens-studio/5-character-animation/ca-text-generate.png)

## Capture an animation from a video

In the **Video Source** mode of the Character Animation tool, upload a video and capture the movement of a person in it.

> **Info**
>
> The Character Animation tool processes only the first 10 seconds or 512 frames of the video. Video requirements:
>
> - Format: .mp4 only
> - Max File Size: 20 MB

1. Select the **Upload Video** area and choose your video file.

   ![The Video Source mode with the Upload Video area](https://docs.lensstudio.com/img/lens-studio/5-character-animation/ca-video-upload.png)
2. Select **Process Video**. The Character Animation tool analyzes the video and detects the people in it.

   ![The Video Source mode with an uploaded video and the Process Video button](https://docs.lensstudio.com/img/lens-studio/5-character-animation/ca-video-process.png)
3. When the analysis succeeds, the Character Animation tool lists the detected people. Select the person whose movement you want to capture.
4. Select **Generate Animation**. The Character Animation tool opens the [Animation Library](#animation-library), where you can follow the progress of the generation in **My Gallery**.

   ![The Video Source mode listing the detected people, one selected, with the Generate Animation button](https://docs.lensstudio.com/img/lens-studio/5-character-animation/ca-video-generate.png)

### Videos that capture well and videos that fail

A video gives a good animation when:

- The video is shorter than 10 seconds.
- The video contains at least one person.
- Most of the selected person's full body is visible.

| Example 1 | Example 2 | Example 3 |
| --- | --- | --- |

A video fails to give a good animation when:

- The video contains no person.
- The video is heavily blurred.
- The person in the video is too small.
- The person in the video is mostly occluded or out of the frame.

| Example 1 | Example 2 |
| --- | --- |

## Animate Bitmoji 3D with other tools

To animate a Bitmoji 3D character with other tools and apply those animations, see [Animating Bitmoji 3D](https://docs.lensstudio.com/develop/capabilities/bitmoji/bitmoji-avatar/animating-bitmoji-3d).
