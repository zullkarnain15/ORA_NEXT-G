$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$listener = Get-NetTCPConnection -State Listen -LocalPort 15173 -ErrorAction SilentlyContinue | Select-Object -First 1
if (!$listener) { Write-Host 'No prototype server is listening on port 15173.'; exit 0 }
$owner = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
$expected = Join-Path $root 'frontend\node_modules\vite\bin\vite.js'
if (!$owner -or $owner.CommandLine -notlike "*$expected*") {
  throw "Port 15173 belongs to PID $($listener.OwningProcess), not this project's Vite server. It was left untouched."
}
Stop-Process -Id $listener.OwningProcess
Write-Host 'Stopped the verified ORA_NEXT-G Vite server.'
