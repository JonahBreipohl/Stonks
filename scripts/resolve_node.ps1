$NodeCommand = Get-Command node -ErrorAction SilentlyContinue
if ($NodeCommand) {
    return $NodeCommand.Source
}

$BundledNode = Join-Path $env:USERPROFILE ".cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if (Test-Path $BundledNode) {
    return $BundledNode
}

throw "Node.js was not found. Install Node.js 18+ or run this from Codex where the bundled runtime is available."
