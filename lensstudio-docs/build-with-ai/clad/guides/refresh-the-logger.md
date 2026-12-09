---
title: "Refresh the Logger | Lens Studio Docs"
description: Clear the Lens Studio Logger and use the TypeScript Status window to see only the compilation errors that stop your Lens from running.
fetched: 2026-12-09
canonical: "https://docs.lensstudio.com/build-with-ai/clad/guides/refresh-the-logger"
---

# Refresh the Logger

Clear the Lens Studio Logger and use the TypeScript Status window to see only the compilation errors that stop your Lens from running.

- Available on all platforms

The Logger records errors as Lens Studio sees them, so it can keep showing errors you've already fixed. Only some of them are compilation errors, which stop your Lens from running. To see where the project stands now, clear the Logger and check the TypeScript Status panel.

## Refresh the Logger to show current compilation errors

1. In the **Logger** panel, select the **Clear** button (the brush icon) to remove the old messages.

   ![The Logger with old Interaction Kit errors still listed, and its Clear button, a brush icon, circled in red](https://docs.lensstudio.com/img/build-with-ai/clad/refresh-the-logger-clear.png)
2. Select **Window** > **Utilities** > **TypeScript Status**.

   ![The Window menu open on Utilities, with TypeScript Status outlined in red in its submenu](https://docs.lensstudio.com/img/build-with-ai/clad/refresh-the-logger-typescript-status-menu.png)
3. In the **TypeScript Status** panel, check the result. A green check and "TypeScript compilation succeeded!" mean the project compiled with no errors.

   ![The TypeScript Status panel with a green check and TypeScript compilation succeeded](https://docs.lensstudio.com/img/build-with-ai/clad/refresh-the-logger-compilation-succeeded.png)

   A red triangle and "TypeScript compilation failed!" mean there are compilation errors. Select **Show Errors in Logger** to list them in the Logger.

   ![The TypeScript Status panel with a red triangle, TypeScript compilation failed, and the Show Errors in Logger button](https://docs.lensstudio.com/img/build-with-ai/clad/refresh-the-logger-compilation-failed.png)

## Related

- [Convert a Project to SPECS](convert-a-project-to-specs.md): refresh the Logger after the conversion.
- [Debug a Lens With the JavaScript Debugger](../tools/javascript-debugger.md): pause and inspect a running Lens.
- [Troubleshoot Lens Studio MCP](../troubleshooting/troubleshoot-lens-studio-mcp.md): when an AI assistant can't connect.
