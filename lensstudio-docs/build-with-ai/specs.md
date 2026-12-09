---
title: "Build with AI for SPECS | Lens Studio Docs"
description: Build SPECS Lenses with your own coding agent through CLAD, and generate 3D assets and textures with GenAI Suite.
fetched: 2026-12-09
canonical: "https://docs.lensstudio.com/build-with-ai/specs"
---

# Build with AI for SPECS

Build SPECS Lenses with your own coding agent through CLAD, and generate 3D assets and textures with GenAI Suite.

## Build with CLAD in your own agent

CLAD (Closed Loop Agentic Development) is a set of agents and skills for the AI coding assistant you already use: Claude Code, Codex, or Cursor. It connects to Lens Studio through the Lens Studio MCP server, so the assistant can build the scene, write and compile scripts, test interactions in the Preview, and fix what fails, then repeat until the Lens works. CLAD is optimized for SPECS.

1. Install CLAD in your agent Paste this prompt into your agent:

   ```text
   Install https://github.com/lens-studio-devs/ls-extensions.git for me
   ```

   [What Is CLAD](clad/about/what-is-clad.md)
2. Open your agent in your project folder With your SPECS project open in Lens Studio 5.25 or later, open its folder in your agent, which then finds the Lens Studio MCP server on its own. [Connect Your Agent to Lens Studio](clad/set-up/mcp-server.md)

## Browse CLAD

[What Is CLAD](clad/about/what-is-clad.md)

- [CLAD Agents and Skills](clad/about/agents-and-skills.md)

[Connect Your Agent to Lens Studio](clad/set-up/mcp-server.md)

- [Set Up CLAD in Claude Code](clad/set-up/developer-mode-with-claude-code.md)
- [Set Up CLAD in Codex](clad/set-up/codex.md)
- [Set Up CLAD in Cursor](clad/set-up/developer-mode-with-cursor.md)
- [Use Lens Studio MCP in VS Code](clad/set-up/developer-mode-with-vscode.md)

[Test Your Lens With LEAF](clad/tools/test-your-lens-with-leaf.md)

- [Debug a Lens With the JavaScript Debugger](clad/tools/javascript-debugger.md)

[Give Your AI Agent Lens Studio Context](clad/guides/developer-mode-context-engineering.md)

- [Add Your Own Rules for an AI Agent](clad/guides/custom-prompt-for-mcp.md)
- [Convert a Project to SPECS](clad/guides/convert-a-project-to-specs.md)
- [Refresh the Logger](clad/guides/refresh-the-logger.md)

## Generate assets with the GenAI Suite

GenAI Suite is a set of generators in Lens Studio. Each one makes an asset from a text prompt, an image, or a video, and imports it into your project. Each generator's page says how its result works on SPECS.

[3D Capture](genai-suite/3d-capture.md)

Turn a video you record of a real object into a Gaussian splat.

[3D Asset Generation](genai-suite/3dag-generation.md)

Generate a textured 3D model from a text prompt or an image.

[Texture Generator](genai-suite/texture.md)

Generate a texture for your materials from a text prompt.

[Character Animation](genai-suite/character-animation.md)

Animate a 3D character from a library, a text prompt, or a video.

## More GenAI Suite generators

[Selfie Attachments](genai-suite/selfie-attachments.md)

Generate a 3D accessory that attaches to a person, from a text prompt.

[Face Mask Generator](genai-suite/face-mask.md)

Generate a face texture from a text prompt.

[Head Generator](genai-suite/head-morph-generation.md)

Generate a 3D head from a text prompt or an image.

[Style Generator](genai-suite/style-generator.md)

Generate a style effect from a text prompt or reference images.

- Agent can't connect to Lens Studio or find its tools? See [Troubleshoot Lens Studio MCP](clad/troubleshooting/troubleshoot-lens-studio-mcp.md).
- Get the latest CLAD agents and skills from the [ls-extensions repository](https://github.com/lens-studio-devs/ls-extensions).
