# Context Window — Google Antigravity Plugin

![Version](https://img.shields.io/badge/version-3.0.0-9be15d?style=flat-square)
![Node](https://img.shields.io/badge/node-%3E%3D20-60a5fa?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-9494a0?style=flat-square)

**Live context window monitor and token telemetry sidecar for Google Antigravity.**

Track real-time context usage, prompt cache savings, compaction events, tool-attributed context growth, and remaining turns before compaction—without leaving your conversation.

There is also a [Context Window package for Codex](codex/README.md), with an automatic session hook, a local dashboard, and a synthetic demo.

<p align="center">
  <img src="docs/screenshot-dark.png" alt="Context Window — Dark Theme" width="46%" />
  &nbsp;&nbsp;
  <img src="docs/screenshot-light.png" alt="Context Window — Light Theme" width="46%" />
</p>

<p align="center">
  <img src="docs/screenshot-all-dark.png" alt="Context Window — All Conversations View" width="94%" />
</p>

## Features

- **Unified Hero Card & Liquid Wave Ring:** Real-time context usage ring with dual-layer liquid waves, integrated 4-segment breakdown bar (Cached, New Input, Output, Thinking), 3-column metrics strip, and threshold alerts (`75%+` / `90%+`) with one-click **`Copy /compact`**.
- **Cache Savings & Compaction Badges:** Highlights cumulative input tokens saved via prompt caching (`⚡`) and detects context compaction drops (`✂️`) with total freed tokens.
- **Context Runway & Smooth Bezier Timeline:** Estimates remaining turns before `85%`, plots a smooth cubic Bezier growth curve with an `85%` dashed guide and purple compaction markers, and reveals an inline **Turn Inspector** on hover or click.
- **Consolidated Details Card (`Spikes` | `Tools` | `Turns`):** Switch cleanly between the top 5 single-turn spikes, cumulative **Tools** impact bars (`read_file`, `run_command`, `edit_file`, etc.), and the chronological turn ledger.
- **Appearance Drawer (`⚙`) & 4 Style Presets:** Customize with **Modern**, **Minimal**, **Kawaii**, and **Goofy** presets, **`Auto / Dark / Light`** theme mode, **`Lively / Off`** motion, and **`EN / TR`** language switching—isolated via `--cw-*` CSS tokens for guaranteed WCAG AA contrast across host webviews.
- **All Conversations Overview & Quick Filters:** Live aggregate stats (total conversations, total context, average cache hit), filter chips (`All`, `⚠️ 75%+`, model families), search, and sorting.
- **Fast Incremental Updates & Auto-Link Rule:** Non-blocking transcript scanning plus `rules/AGENTS.md` auto-link insertion on the first reply of new interactive chats.

## Metrics & Actions

| Item | What It Shows / Does |
| :--- | :--- |
| **Liquid Fill Ring** | Real-time context usage percentage (cached, uncached, free) with `75%` warning and `90%` critical alerts. |
| **Context Runway** | Estimated turns remaining before hitting `85%` based on recent positive turn growth. |
| **Cache Savings** | Cumulative prompt cache reuse across the session alongside per-turn Cache Hit %. |
| **Compaction Markers** | Automatically flags large context drops (`✂️`) on the timeline, turn inspector, and turn ledger. |
| **Spikes / Tools / Turns** | Tabbed view for single-turn spikes, cumulative growth attributed per tool, and turn-by-turn breakdown. |
| **Appearance (`⚙`)** | Switch between **Modern**, **Minimal**, **Kawaii**, and **Goofy** presets, `Auto / Dark / Light` theme, `Lively / Off` motion, and `EN / TR`. |
| **`/compact` & `/context`** | One-click **`Copy /compact`** from alert banners and **`/context`** in the header to copy a full telemetry summary. |

## Installation & Updating

### macOS / Linux

```bash
git clone https://github.com/alperen-akin/agy-context-window.git ~/.gemini/config/plugins/context-window
```

### Windows (PowerShell)

```powershell
git clone https://github.com/alperen-akin/agy-context-window.git "$env:USERPROFILE\.gemini\config\plugins\context-window"
```

Restart Antigravity or enable **Context Window** in the Plugins Manager.

### Updating

```bash
# macOS / Linux
git -C ~/.gemini/config/plugins/context-window pull
```

```powershell
# Windows (PowerShell)
git -C "$env:USERPROFILE\.gemini\config\plugins\context-window" pull
```

## Local Preview & Tests

Preview the UI in any browser without running Antigravity using standalone demo mode (defaults to port `18947`):

```bash
node sidecars/context_window/main.mjs --demo
```

Open one of the demo views:

- **Dark theme:** `http://127.0.0.1:18947/?theme=dark`
- **Light theme:** `http://127.0.0.1:18947/?theme=light`
- **All conversations:** `http://127.0.0.1:18947/?view=all&theme=dark`

Run the zero-dependency unit test suite:

```bash
node --test sidecars/context_window/test/context.test.mjs
```

## Changelog

### v3.0.0
- **Isolated Theme Tokens & Contrast Fix:** Moved every CSS variable into an isolated `--cw-*` namespace so host webview inline variables (such as `--muted`) can never override panel text or surface colors, paired with offscreen canvas color detection and `Auto / Dark / Light` overrides.
- **AILimits-Inspired Redesign & Style Presets:** Streamlined into a clean 3-card layout (Unified Hero with Liquid Wave Ring, Smooth Bezier Timeline, and Consolidated `Spikes | Tools | Turns` Card) plus an Appearance drawer (`⚙`) with **Modern**, **Minimal**, **Kawaii**, and **Goofy** presets and **Lively / Off** motion toggle.
- **Compaction Detection & Turn Inspector:** Automatically detects compaction events (`✂️`), draws dashed `85%` threshold and compaction markers on the timeline, and reveals an inline Turn Inspector on hover or click.
- **Tool Impact Attribution & Cache Savings:** Added cumulative **Tools** impact bars, session cache savings metrics, and **All** view overview stats with quick filter chips (`⚠️ 75%+`, model families).
- **Automated Tests:** Added zero-dependency `node:test` unit tests covering telemetry parsing, compaction detection, tool attribution, and demo datasets.

### v2.2.0
- Added an **EN / TR** language switcher (English default) with localized plugin metadata and auto-pane instructions.
- Added **Context Runway** (`85%` threshold estimation), **Token Breakdown** stacked bar, and `75%` / `90%` alert banners with one-click **`Copy /compact`**.
- Switched to non-blocking, incremental transcript scanning for faster updates on large histories.
- Added standalone `--demo` preview mode, `MIT` license, and dark/light UI screenshots.

### v2.1.0
- Focused exclusively on Google Antigravity sessions and added periodic conversation count updates on the active tab.

## License

[MIT](LICENSE) © Alperen Akın
