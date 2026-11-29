#!/bin/sh
set -eu

marketplace_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
if [ ! -f "$marketplace_dir/.agents/plugins/marketplace.json" ]; then
    printf '%s\n' 'Marketplace files are missing. Run this script from a complete repository checkout.' >&2
    exit 1
fi

if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)'; then
    printf '%s\n' 'Context Window requires Node.js 20 or newer on PATH.' >&2
    exit 1
fi
if ! command -v codex >/dev/null 2>&1; then
    printf '%s\n' 'Install a current Codex CLI and make sure codex is on PATH.' >&2
    exit 1
fi

codex plugin marketplace add "$marketplace_dir"
exec codex plugin add codex-context-window@context-window-local
