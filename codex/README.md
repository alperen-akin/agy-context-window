# Context Window for Codex

Context Window follows local Codex chats and shows context usage, prompt cache activity, a usage timeline and recorded compactions. It runs with Node.js 20+ and has no npm dependencies.

## Install from a Git checkout

Run one of these commands from the repository root. They register the local marketplace and install the Codex plugin.

**Windows (PowerShell)**

```powershell
& .\codex\install.ps1
```

**macOS / Linux**

```sh
sh ./codex/install.sh
```

Once installed, review and trust **Context Window for Codex → SessionStart** in **Settings → Hooks** in the desktop app, or in `/hooks` in the CLI. New and resumed chats then update the followed session automatically. On Windows, the first chat opens a standalone Chrome or Edge window if one is available. On macOS and Linux, reuse the panel URL in your browser. The panel listens at [127.0.0.1:18948](http://127.0.0.1:18948/).

To update, pull the repository changes into the same checkout and rerun the install command. Review the hook again if Codex asks. To uninstall the plugin, run `codex plugin remove codex-context-window@context-window-local` and close the panel window.

## Demo and tests

```
node codex/plugins/codex-context-window/panel/demo.mjs
cd codex/plugins/codex-context-window/panel
node --test
```

The demo is at [127.0.0.1:18949](http://127.0.0.1:18949/) and uses generated fixtures. It never opens local Codex rollouts.

## Local data

The live server binds to loopback. It reads usage records from the local Codex sessions directory and returns session IDs, model labels, timestamps and numeric usage metrics. It does not return prompt or response bodies, tool arguments, working paths, or rate-limit metadata. The session hook saves the most recently followed session ID in `context-window/focus` under the Codex data directory.

The raw context percentage uses the recorded model window. The native Codex status display may calculate the percentage differently. Codex appends to active rollout files, so subsequent polls start at the previous read offset.

The standalone browser window and automatic launch have been exercised on Windows. The CI workflow is configured to run parser, server and demo tests on Windows, macOS and Linux.
