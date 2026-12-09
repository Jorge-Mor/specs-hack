---
title: "What Is CLAD | Lens Studio Docs"
description: CLAD (Closed Loop Agentic Development) gives Claude Code, Codex, and Cursor the agents and skills to design, build, test, and publish Lenses in Lens Studio.
fetched: 2026-12-09
canonical: "https://docs.lensstudio.com/build-with-ai/clad/about/what-is-clad"
---

# What Is CLAD

CLAD (Closed Loop Agentic Development) gives Claude Code, Codex, and Cursor the agents and skills to design, build, test, and publish Lenses in Lens Studio.

- Snapchat
- SPECS
- Camera Kit Web
- Camera Kit Mobile

- Snapchat Fully supported
- SPECS Fully supported
- Camera Kit Web Not supported — CLAD's skills cover Snapchat and SPECS Lenses
- Camera Kit Mobile Not supported — CLAD's skills cover Snapchat and SPECS Lenses

CLAD (Closed Loop Agentic Development) is a suite of agents and skills that lets AI create in Lens Studio. It works with the AI coding assistant you already use, such as Claude Code, Codex, or Cursor, and it is optimized for SPECS. Each word in the name describes part of how it works:

- **Closed**: the AI builds on its own. One prompt is usually enough for it to deliver a working Lens that does what you asked.
- **Loop**: the AI works through the development phases (designing, building, and testing) and repeats them until the tests pass.
- **Agentic**: CLAD breaks a complex task into smaller pieces that specialist agents work on. It keeps the AI's context focused on the current task, and gives it more detail only when the task needs it.
- **Development**: the AI works as your co-developer, on everything from writing code to writing music.

> **Note**
>
> CLAD is in preview for SPECS development.

![CLAD at the center of four stages: design (from a prompt to a built scene), develop (verify and measure), test (LEAF scenarios), and publish (package and review), looping back to the next idea.](https://docs.lensstudio.com/assets/images/what-is-clad-circuit-flow-diagram-d08493c88bfd0c4f0f7e4216363e1936.webp)

## Key points about CLAD

- CLAD works with the AI tools you already use: Claude Code, Codex, Cursor, and others.
- You can extend CLAD with your own tools and skills.
- CLAD creates new projects and iterates on existing ones.
- CLAD can build a working Lens from a single prompt (a "one-shot"), or build alongside you as a co-developer.
- CLAD is optimized for SPECS. It includes skills for Snapchat Lenses too.

## How CLAD connects an AI assistant to Lens Studio

CLAD connects your AI assistant to [Lens Studio](https://ar.snap.com/download), the editor for building Lenses. It has two parts:

- **The Lens Studio MCP server**, built into Lens Studio. It gives the assistant a set of tools to work in the editor: read and change the scene and assets, write and compile scripts, drive the Preview, and read the Logger. See [Connect Your Agent to Lens Studio](../set-up/mcp-server.md).
- **The CLAD plugin** (`ls-clad`), which you install in the assistant from the [ls-extensions](https://github.com/lens-studio-devs/ls-extensions) repository. Its agents and skills take the assistant from a prototype to a published Lens.

![CLAD\&#39;s skills and agents run in your AI assistant (Claude Code, Codex, or Cursor), which drives Lens Studio through its MCP server; Lens Studio sends the Lens to SPECS.](https://docs.lensstudio.com/assets/images/what-is-clad-stack-68e462040d17aa7057883577d8e2b4ee.webp)

## The CLAD development lifecycle

A Lens doesn't end when it's built: it still has to be tested, optimized, published, and improved from how people use it. CLAD supports each stage, and goes back to design whenever a test fails:

![The CLAD lifecycle: a prompt goes through design, test and optimize, live test, and publish, and iterates back to design until the published Lens.](https://docs.lensstudio.com/assets/images/what-is-clad-loop-dc1f90171511558ccba40d2bb9c1f2f8.webp)

| Stage | What CLAD does |
| --- | --- |
| Design and prototype | Plans the Lens, builds the scene, writes scripts, and generates 3D models, textures, icons, sound effects, and music |
| Test, migrate, and optimize | Compiles, reads the Logger, writes [LEAF](../tools/test-your-lens-with-leaf.md) test scenarios, profiles performance, and moves older Lenses to current APIs |
| Live test | Moves the Preview camera and simulates hand interactions to check that the Lens behaves as asked |
| Publish | Prepares the store details, packages the Lens, and uploads it |

The tests and scripts CLAD writes are files in your project. You can run, change, and keep them without the assistant. CLAD can also write Editor code, so you can ask it for Lens Studio plugins that fit your own workflow.

## Design and prototype a Lens with CLAD

In this stage CLAD builds a starting point for your experience: the Lens scene, generated assets, scripts, and more.

![The design and prototype pipeline: a plan, then icons, meshes, sound effects and music, and UI, an asset check, compile-checked scripts, and the scene assembled and verified.](https://docs.lensstudio.com/assets/images/what-is-clad-design-prototype-loop-diagram-5886483d49b84f597d4f03aaa430d52b.webp)

**Set up a scene from a description.** Describe what you want, in as much or as little detail as you like. For example: "Create a bunch of planets to represent the solar system."

**Refine an existing project.** CLAD can build a whole experience from scratch, and it can also improve one you already have. For example: "Add scripts or shaders to make the experience more engaging."

CLAD knows the SPECS capabilities. In the refined solar system, it built the information panel with [UI Kit](https://docs.lensstudio.com/develop/frameworks/ui-kit/get-started) and filled it from an AI service.

## Test, migrate, and optimize a Lens with CLAD

As CLAD builds, it moves the Preview camera to see the Lens from different angles, tests interactions live in the Preview, and keeps changing the Lens until it behaves as you asked. CLAD builds in your open Lens Studio window, so you can watch it work in the Preview.

![The verify loop: scene queries, rendered pixels, hand interactions, and runtime logs go to a verifier that reports pass or fail; a failure is fixed and verified again.](https://docs.lensstudio.com/assets/images/what-is-clad-verify-loop-diagram-9a8faaea3858a9e5056a18b387154511.webp)

**Test with LEAF.** CLAD can use LEAF (Lens Evaluation & Automation Framework) to write its own scenario and integration tests for your Lens, and run them as it builds. For a note-taking Lens, for example, it checks that the code it wrote actually adds and saves notes.

![The assistant's report after setting up LEAF: six registered scenarios, with three passing and one failing in a results table](https://docs.lensstudio.com/img/specs/build-with-ai/clad/what-is-clad-leaf-run-results-summary.png)

The scenarios are yours to reuse and change. Run them yourself from the **LEAF** panel:

![The LEAF panel with a session holding the notes Lens scenarios, each with its own run button and Advanced Settings](https://docs.lensstudio.com/img/specs/build-with-ai/clad/what-is-clad-leaf-panel-scenarios.png)

LEAF can also simulate hand movements and gestures, to check that interactions work. Here, a CLAD scenario tests a two-hand pinch-and-drag that resizes an object:

**Optimize performance.** CLAD looks at your assets, profiles performance, and applies targeted fixes. Agentic optimization takes time, and works like a person would: it improves performance step by step while keeping the Lens looking the same. The optimizing agent charts where your Lens spends its frame time, so it knows where to look:

![A chart that splits a Lens's 1.98 ms frame time between its lyrics renderer, its particle effects, and its Sync Kit session](https://docs.lensstudio.com/img/specs/build-with-ai/clad/what-is-clad-perf-attribution-chart.png)

It captures the Lens before and after each fix, so a change that alters how the Lens looks is caught:

![A particle effect before optimization (left) and after (right), where it draws far fewer particles](https://docs.lensstudio.com/img/specs/build-with-ai/clad/what-is-clad-vfx-before-after.png)

**Bring existing projects to SPECS.** CLAD can migrate an existing Lens to the SPECS APIs and improve how fast it runs. This game Lens, built for Spectacles (2024), runs at 60 FPS on SPECS after CLAD migrated and optimized it:

![A block-battle game Lens on SPECS in an office, with an FPS counter reading 60](https://docs.lensstudio.com/img/specs/build-with-ai/clad/what-is-clad-block-battle-on-device-fps.png)

CLAD also builds native C++ modules with SpecsNDK. This sand simulation, thousands of grains computed in C++, runs on SPECS:

## Publish a Lens with CLAD

When the Lens is ready, ask CLAD to publish it. CLAD checks the project, prepares the store details, packages the Lens, uploads it, and submits it for review.

![The publishing flow: discover the project and its details, preflight sign-in and signing, package, publish, and submit for review.](https://docs.lensstudio.com/assets/images/what-is-clad-publish-flow-diagram-fce264dbb09e181dfe9a2210cc451e1f.webp)

> **Note**
>
> Publishing to SPECS needs a SPECS account. Apply to the [SPECS Developer Program](https://developers.specs.com/) to get one. If you built something with CLAD, sign up for [CLAD Device Access](https://developers.specs.com/clad-access) to join office hours and try it on a SPECS device.

To see which agents and skills CLAD uses at each stage, see [CLAD Agents and Skills](agents-and-skills.md).

## SPECS Experience Builder

The SPECS Experience Builder is a CLAD agent that plans and builds a complete interactive SPECS experience in one shot. Start a prompt with "Make … for SPECS" to use it. For example: "Create a SPECS note-taking Lens."

![The SPECS Experience Builder's checklist in an AI assistant, with every phase done: load skills, install packages, generate assets, write scripts, and assemble the scene](https://docs.lensstudio.com/img/specs/build-with-ai/clad/what-is-clad-experience-builder-todos.png)

The note-taking Lens it built uses UI Kit, voice input, and persistent storage:

![The note-taking Lens in the Preview: a note list beside an editor with voice input, save, delete, and keyboard buttons](https://docs.lensstudio.com/img/specs/build-with-ai/clad/what-is-clad-notes-lens-preview.png)

This chemistry Lens was made by CLAD on its own, then refined with people in the loop. It uses the same UI Kit, with a design of its own:

## Get started with CLAD

1. [Download Lens Studio](https://ar.snap.com/download).
2. Open a project in Lens Studio and start its MCP server: see [Connect Your Agent to Lens Studio](../set-up/mcp-server.md).
3. Install CLAD in your assistant: [Set Up CLAD in Claude Code](../set-up/developer-mode-with-claude-code.md), [Set Up CLAD in Codex](../set-up/codex.md), or [Set Up CLAD in Cursor](../set-up/developer-mode-with-cursor.md). For another assistant, paste one of these guides into it and ask it to follow the steps.
4. Ask for a Lens. For example:
   - "Build a Periodic Table experience for SPECS"
   - "Add music and VFX to my Lens"
   - "Add a shader to make this sphere glow like lava"
   - "Add tests to my Lens"

## CLAD community

Discuss CLAD, share what you build, and learn from other developers in the [`r/Spectacles`](https://www.reddit.com/r/Spectacles/) community on Reddit.

## Related

- [CLAD Agents and Skills](agents-and-skills.md): what each agent and skill does.
- [Test Your Lens With LEAF](../tools/test-your-lens-with-leaf.md): run the tests CLAD writes.
- [Troubleshoot Lens Studio MCP](../troubleshooting/troubleshoot-lens-studio-mcp.md): when the assistant can't connect.
