---
name: context-window
description: Open or check the local Codex Context Window browser panel. Use on explicit requests for the Context Window dashboard or to track local Codex context usage visually.
---

# Context Window

The bundled SessionStart hook follows new and resumed local chats after the user reviews and trusts it in Codex. For a manual request, resolve `../../panel/start.mjs` relative to this skill directory and run it by absolute path with Node.js. Use `--open` to open or reuse a standalone Chrome or Edge window on Windows. Omit the flag to start or check the service without opening a window. The script prints the loopback URL.

To link to a particular chat, append `?conversationId=<thread-id>` when its exact Codex thread ID is known. The default view shows the latest locally updated main chat the panel found.

On macOS or Linux, open the printed URL in the browser.

The panel reads local Codex usage records and reports numerical telemetry. It does not make model requests. The displayed percentage is the latest context tokens divided by the recorded model window. For comparison, the native Codex status view applies its own calculation.
