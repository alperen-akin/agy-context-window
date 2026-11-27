# Context Window — Google Antigravity Plugin

An AI Limits–inspired live context window monitor for **Google Antigravity**.

## Features

- **Live Fill Ring:** Real-time context window usage, token count, and inferred model limit for the active Antigravity conversation.
- **Cache Hit & Turn Breakdown:** Prompt cache hit ratio, token growth timeline, top spikes, and per-turn token inspection.
- **All Conversations View:** Search, filter, and inspect all Antigravity conversations with live active-session highlighting.
- **Dual Entrypoints:** Compact auxiliary side pane (`Context`) and full-pane overview (`Context Window`).
- **Auto-Link Rule:** Adds a one-click `[Context](sidecar://context-window/context_window/)` link on the first reply of new interactive chats.

## Installation

### macOS / Linux

```bash
git clone https://github.com/alperenakin74-cyber/agy-context-window.git ~/.gemini/config/plugins/context-window
```

### Windows (PowerShell)

```powershell
git clone https://github.com/alperenakin74-cyber/agy-context-window.git "$env:USERPROFILE\.gemini\config\plugins\context-window"
```

Restart Antigravity or enable **Context Window** in the Plugins Manager.

## Changelog

- **v2.1.0:** Streamlined exclusively for Google Antigravity sessions; added periodic `#badge-all` refresh while viewing the active tab.
