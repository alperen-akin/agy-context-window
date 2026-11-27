# Context Window — Google Antigravity Plugin

An AI Limits–inspired live context window monitor for **Google Antigravity** with real-time fill ring, prompt cache hit tracking, token breakdown, context runway estimation, timeline, and top spike inspection.

<p align="center">
  <img src="docs/screenshot-dark.png" alt="Context Window — Dark Theme" width="46%" />
  &nbsp;&nbsp;
  <img src="docs/screenshot-light.png" alt="Context Window — Light Theme" width="46%" />
</p>

<p align="center">
  <img src="docs/screenshot-all-dark.png" alt="Context Window — All Conversations View" width="94%" />
</p>

## Features

- **Live Fill Ring & Threshold Alerts:** Real-time context usage percentage, cached/uncached/free split, and automatic warning (`75%+`) & critical (`90%+`) banners with one-click **`Copy /compact`**.
- **Context Runway:** Estimates remaining turns until the `85%` threshold (`~9 turns to 85% · +8K/turn`) from recent growth turns.
- **Token Breakdown Bar:** Visual split of **Cached**, **New Input**, **Output**, and **Thinking** tokens per turn.
- **Timeline & Top Spikes:** Interactive per-turn context growth graph and top 5 largest context jumps with tool attribution.
- **All Conversations View:** Search, sort, and inspect every Antigravity conversation with active-session highlighting and live badge count.
- **EN / TR Interface:** Built-in English (default) and Turkish (`TR`) language switcher persisted in `localStorage`, plus automatic dark/light theme sync with Antigravity.
- **Fast Async Parsing:** Non-blocking `fs.promises` transcript scanning with incremental `mtime + size` caching.
- **Auto-Link Rule:** Appends a one-click `[Context](sidecar://context-window/context_window/)` link on the first reply of new interactive chats.

## Installation

### macOS / Linux

```bash
git clone https://github.com/alperen-akin/agy-context-window.git ~/.gemini/config/plugins/context-window
```

### Windows (PowerShell)

```powershell
git clone https://github.com/alperen-akin/agy-context-window.git "$env:USERPROFILE\.gemini\config\plugins\context-window"
```

Restart Antigravity or enable **Context Window** in the Plugins Manager.

## Local Preview (Demo Mode)

You can preview the UI in any browser without running Antigravity by starting the sidecar in standalone demo mode:

```bash
node sidecars/context_window/main.mjs --demo
```

Then open `http://127.0.0.1:18947/?theme=dark`, `http://127.0.0.1:18947/?theme=light`, or `http://127.0.0.1:18947/?view=all&theme=dark`.

## Changelog

### v2.2.0
- Added **EN / TR** i18n switcher (English default) and translated manifests & auto-pane rule.
- Added **Context Runway** (`turnsTo85`), **Token Breakdown** stacked bar, and `75%` / `90%` threshold banners with one-click **`Copy /compact`**.
- Migrated transcript scanning to async `fs.promises` with incremental `mtime + size` cache.
- Added request-sequence race-condition guard in `pollDetail`, improved light theme contrast, and fixed full-pane active conversation fallback highlighting.
- Added standalone `--demo` preview server, `MIT` license, and dark/light UI screenshots.

### v2.1.0
- Focused exclusively on Google Antigravity sessions and added periodic `#badge-all` refresh on the active tab.

## License

[MIT](LICENSE) © Alperen Akın
