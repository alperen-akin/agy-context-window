[CmdletBinding()]
param([switch]$OpenWindow)

$ErrorActionPreference = 'Stop'
$node = Get-Command node.exe -CommandType Application | Select-Object -First 1 -ExpandProperty Source
$start = Join-Path $PSScriptRoot 'start.mjs'
$mode = if ($OpenWindow) { '--open' } else { '--start' }
& $node $start $mode
if ($LASTEXITCODE -ne 0) { throw 'Context Window did not start.' }
