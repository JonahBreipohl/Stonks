param(
    [switch]$Force,
    [switch]$OpenReport
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Node = & (Join-Path $PSScriptRoot "resolve_node.ps1")
$LogsDir = Join-Path $Root "logs"
New-Item -ItemType Directory -Path $LogsDir -Force | Out-Null

$Timestamp = Get-Date -Format "yyyy-MM-dd-HHmmss"
$LogPath = Join-Path $LogsDir "premarket-$Timestamp.log"
$Analyzer = Join-Path $Root "src\analyzer.js"

Push-Location $Root
try {
    $Args = @($Analyzer)
    if ($Force) {
        $Args += "--force"
    }

    "Running pre-market briefing at $(Get-Date -Format o)" | Tee-Object -FilePath $LogPath
    "Node: $Node" | Tee-Object -FilePath $LogPath -Append
    & $Node @Args 2>&1 | Tee-Object -FilePath $LogPath -Append
    if ($LASTEXITCODE -ne 0) {
        exit $LASTEXITCODE
    }

    if ($OpenReport) {
        Start-Process "http://localhost:4173"
    }
}
finally {
    Pop-Location
}
