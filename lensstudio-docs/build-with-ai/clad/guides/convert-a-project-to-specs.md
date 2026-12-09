---
title: "Convert a Project to SPECS | Lens Studio Docs"
description: Change an existing Lens Studio project so it targets SPECS and CLAD can build SPECS features in it, or let CLAD make the changes for you.
fetched: 2026-12-09
canonical: "https://docs.lensstudio.com/build-with-ai/clad/guides/convert-a-project-to-specs"
---

# Convert a Project to SPECS

Change an existing Lens Studio project so it targets SPECS and CLAD can build SPECS features in it, or let CLAD make the changes for you.

- Snapchat
- SPECS
- Camera Kit Web
- Camera Kit Mobile

- Snapchat Not supported — the steps set a project's target platform to SPECS
- SPECS Fully supported
- Camera Kit Web Not supported — the steps set a project's target platform to SPECS
- Camera Kit Mobile Not supported — the steps set a project's target platform to SPECS

CLAD is optimized for SPECS. To use it on a project that started on another platform, convert the project to target SPECS first. To start a new SPECS project instead, see [Set Up Lens Studio for SPECS](https://docs.lensstudio.com/get-started/set-up/set-up-lens-studio-for-specs).

> **Tip**
>
> CLAD can make these changes for you. Ask it to set up the project for SPECS, or ask it for a SPECS experience: it updates the project with the steps on this page before it builds.

## Convert a Lens Studio project to SPECS

1. Select **File** > **Project Settings** and set **Target Platform** to **SPECS**.

   ![The Target Platform setting in Project Settings, set to SPECS](https://docs.lensstudio.com/img/specs/get-started/set-up-target-platform.png)
2. In the **Preview** panel toolbar, check that the device menu (the glasses icon) shows **SPECS 27**, and select it if it doesn't. Do this for each Preview panel you have open.

   ![The Preview panel's device menu with SPECS 27 selected](https://docs.lensstudio.com/img/specs/get-started/preview-device-menu.png)
3. Select **Asset Library** in the toolbar, then the **SPECS** category, and install **UI Kit**. Lens Studio also installs the packages UI Kit depends on: Interaction Kit, Icons, and Motion. Check that they appear under **Packages** in the **Asset Browser**.

   ![The Asset Library open on the SPECS category, with UI Kit outlined in red beside Interaction Kit, Motion, and Sync Kit](https://docs.lensstudio.com/img/specs/get-started/set-up-asset-library-ui-kit.png)
4. For each camera in the scene, add a **Device Tracking** component and set its **Tracking Mode** to **World**, so the camera follows the wearer's head through the room.

   ![The Device Tracking component on the camera, with Tracking Mode set to World](https://docs.lensstudio.com/img/specs/get-started/set-up-device-tracking.png)
5. For each camera, set **Far** to a large value, such as `100000`. The default is `1000` centimeters (10 meters), so content farther away than that isn't drawn.

   ![The Camera component in the Inspector with Far set to 100000, outlined in red](https://docs.lensstudio.com/img/specs/build-with-ai/clad/convert-a-project-to-specs-camera-far.png)
6. In the **Asset Browser**, expand **Packages** > **InteractionKit** > **Prefabs**, and drag the **InteractionKit** prefab into the **Scene Hierarchy**.

   ![The InteractionKit prefab in the Asset Browser under Packages, InteractionKit, Prefabs, and the InteractionKit object it adds to the Scene Hierarchy, both outlined in red](https://docs.lensstudio.com/img/specs/build-with-ai/clad/convert-a-project-to-specs-interactionkit-prefab.png)

The Scene panel now shows two simulated hands. If the Logger still lists errors from before these changes, clear it and check that the project compiles: see [Refresh the Logger](refresh-the-logger.md).

These are the minimum changes to run a project on SPECS. Some features need more: the top of each feature's page shows which platforms it supports and any limits.

## Related

- [Set Up Lens Studio for SPECS](https://docs.lensstudio.com/get-started/set-up/set-up-lens-studio-for-specs): start a new SPECS project from a template.
- [Preview Lenses for SPECS](https://docs.lensstudio.com/get-started/connect-and-test/preview-lenses-for-specs): the SPECS 27 Preview.
- [What Is CLAD](../about/what-is-clad.md): what CLAD can build once the project targets SPECS.
