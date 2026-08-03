param(
    [int]$Port = 4173,
    [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Node = & (Join-Path $PSScriptRoot "resolve_node.ps1")
$env:PORT = "$Port"
$Url = "http://localhost:$Port"

if (-not $NoBrowser) {
    Start-Process $Url
}

Push-Location $Root
try {
    & $Node (Join-Path $Root "src\server.js")
}
finally {
    Pop-Location
}
