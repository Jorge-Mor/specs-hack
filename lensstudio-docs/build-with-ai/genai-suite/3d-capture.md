---
title: "3D Capture | Lens Studio Docs"
description: Turn a video of a real-world object into a Gaussian Splatting 3D asset with the 3D Capture tool in Lens Studio AI, then import it into your Lens.
fetched: 2026-12-09
canonical: "https://docs.lensstudio.com/build-with-ai/genai-suite/3d-capture"
---

# 3D Capture

Turn a video of a real-world object into a Gaussian Splatting 3D asset with the 3D Capture tool in Lens Studio AI, then import it into your Lens.

- Snapchat
- SPECS
- Camera Kit Web
- Camera Kit Mobile

- Snapchat Fully supported
- SPECS Fully supported
- Camera Kit Web Not supported
- Camera Kit Mobile Not supported

The **3D Capture** tool turns a real-world object into a 3D asset for your Lens. You record a video of the object (about 30 seconds), upload it, and the tool reconstructs the object as a Gaussian splat. When you select **Import to Project**, Lens Studio downloads the splat and adds a scene object that renders it with a Gaussian Splatting visual, ready to use in an augmented reality (AR) Lens. Use it to bring real-world objects into your Lenses.

To learn how Lens Studio renders splats, see [Gaussian Splatting](https://docs.lensstudio.com/develop/foundation/graphics-materials-and-particles/gaussian-splatting).

## Open the 3D Capture tool in Lens Studio AI

1. In the Lens Studio toolbar, select **Lens Studio AI**.

   ![The Lens Studio toolbar with the Lens Studio AI button outlined in red](https://docs.lensstudio.com/img/build-with-ai/genai-suite/genai-suite-toolbar-lens-studio-ai.png)

   The Lens Studio AI panel opens on the GenAI Suite home, a grid of tool cards under **Generate ML models and Assets**.

   ![The Lens Studio AI panel on the GenAI Suite home, with tool cards under Generate ML models and Assets](https://docs.lensstudio.com/img/build-with-ai/genai-suite/genai-suite-home.png)
2. Scroll the panel to the **3D Capture** card, near the end of the grid, and select it.

   ![The end of the GenAI Suite tool grid, with cards including 3D Asset, Character Animation, Texture Generator, and 3D Capture](https://docs.lensstudio.com/img/build-with-ai/genai-suite/genai-suite-tools-grid-end.png)

3D Capture is also an Asset Library plugin. If the **3D Capture** card isn't in the grid, install the **3D Capture** plugin from the **Asset Library**. Once installed, you can also open it from the **Asset Browser**.

## Find your way around the 3D Capture tool

The 3D Capture tool has three areas:

- **Create new Asset**: the toolbar where you upload a video and generate a 3D asset from it.

  ![The 3D Capture tool with the Create new Asset panel outlined on the left, beside the Gallery](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/gaussian-create-new-asset.png)
- **Gallery**: every asset you created, with its status.

  ![The 3D Capture Gallery listing created assets with their statuses](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/gaussian-gallery.png)
- **Search**: a search field for finding an asset among the ones you created.

  ![The 3D Capture Search field above the list of created assets](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/gaussian-search.png)

## Create a 3D asset from a video with 3D Capture

### Record and upload the video

1. Record a video of the object you want to reconstruct, about 30 seconds long. Follow the [best practices for recording a 3D Capture video](#best-practices-for-recording-a-3d-capture-video).
2. In **Create new Asset**, upload the video. The tool accepts `.webm`, `.mov`, `.mp4`, `.3gp`, `.hevc`, and `.mkv` files.

   ![The uploaded video shown as the reference in the 3D Capture tool](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/gaussian-video-reference.png)

### Select the object in the video

1. In **Object to select**, describe the object you want to reconstruct, then select **Generate Capture**. The description helps the tool identify the object in the video.

   ![The Object to select field with a description of the object typed in](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/gaussian-select-object-1.png)
2. Review the video preview. A yellow bounding box highlights the object the tool found from your description. If it highlights the wrong object, change the description in **Object to select** and select **Regenerate**.

   ![The video preview with a yellow bounding box around the guitar described in Object to select, and the Regenerate button](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/gaussian-select-object-2.png)

### Generate the 3D asset

1. When the bounding box surrounds the right object, select **Submit Selection**.

   ![The Submit Selection button below the confirmed object selection](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/gaussian-generate-asset-button.png)
2. Follow progress in the status bar. Generation takes about 10–15 minutes.

   ![The status bar saying the generation is estimated to take 10-15 min](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/gaussian-10-15-min-warning.png)
3. When generation finishes and the asset is ready, preview the asset in the tool.

   ![A finished 3D Capture asset shown in the tool's preview](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/gaussian-preview-asset.png)

### Delete a 3D Capture asset

To remove an asset you no longer need, open it and select **Delete**.

![The Delete button on a completed 3D Capture asset](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/gaussian-delete-button.png)

## Import a 3D Capture asset into your Lens

Select **Import to Project** to start building a Lens with your 3D asset. Lens Studio downloads the splat and adds a scene object with a Gaussian Splatting visual to your scene.

![The Import to Project button on a completed 3D Capture asset](https://docs.lensstudio.com/img/lens-studio/5-platform-solutions/gaussian-import-to-project.png)

## Best practices for recording a 3D Capture video

The quality of a 3D Capture asset depends on the video you upload. As a guide, a typical video is 20–50 seconds long and around 40 MB.

### What to do when recording

- Capture the object from all possible angles.
- Keep enough distance from the object to include some of the background.
- Make sure the surroundings are well lit.
- Use a textured background, not a plain one such as a white wall.

### What to avoid when recording

- Shaking the camera. It lowers the quality of the whole reconstruction.
- Moving too close to the object. The tool can fail to produce a splat of the object.
- Moving the camera so that the object leaves the frame.

### Examples of good 3D Capture videos

- [Good capture example 1](https://www.youtube.com/shorts/wT-g6NbdzKA)
- [Good capture example 2](https://youtube.com/shorts/YEYOfAvp1z0)

### Examples of bad 3D Capture videos

**The capture is textureless.** The tool can fail to estimate the camera positions, and the splat training fails.

- [Textureless capture example 1](https://youtube.com/shorts/u8oWb3nbgTY)
- [Textureless capture example 2](https://www.youtube.com/shorts/XHbFgJD9kng)
- [Textureless capture example 3](https://youtube.com/shorts/T43DCUMQKEU)

**The camera is too close to the object.** The tool can fail to produce a splat of the object, or the splat is poor.

- [Too-close capture example](https://www.youtube.com/shorts/54QYDJgizDM)

**The camera is shaking.** The quality of the whole reconstruction drops.

- [Shaking camera example](https://youtube.com/shorts/dt7U1u2dS5c)

**Only part of the object is in the video.** The asset looks poor from the sides you didn't record, such as the back.
