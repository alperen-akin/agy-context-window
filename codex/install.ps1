[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$marketplace = Join-Path $PSScriptRoot '.agents/plugins/marketplace.json'
if (-not (Test-Path -LiteralPath $marketplace -PathType Leaf)) {
    throw 'Marketplace files are missing. Run this script from a complete repository checkout.'
}

$node = Get-Command node -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $node) {
    throw 'Context Window requires Node.js 20 or newer on PATH.'
}
$nodeMajor = & $node.Source -p 'parseInt(process.versions.node,10)'
if ($LASTEXITCODE -ne 0 -or $nodeMajor -notmatch '^\d+$' -or [int]$nodeMajor -lt 20) {
    throw 'Context Window requires Node.js 20 or newer on PATH.'
}

$codex = Get-Command codex -CommandType Application,ExternalScript -ErrorAction SilentlyContinue |
    Select-Object -First 1
if (-not $codex) {
    throw 'Install a current Codex CLI and make sure codex is on PATH.'
}

& $codex.Source plugin marketplace add $PSScriptRoot
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $codex.Source plugin add 'codex-context-window@context-window-local'
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
