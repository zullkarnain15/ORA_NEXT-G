$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$frontend = Join-Path $root 'frontend'
$runDir = Join-Path $root '.run'
$pidFile = Join-Path $runDir 'frontend.pid'
New-Item -ItemType Directory -Force $runDir | Out-Null
if (Test-Path $pidFile) {
  $existing = Get-Content $pidFile | Select-Object -First 1
  if (Get-Process -Id $existing -ErrorAction SilentlyContinue) { Write-Host "Frontend already running with PID $existing"; exit 0 }
  Remove-Item $pidFile -Force
}
$process = Start-Process -FilePath 'npm.cmd' -ArgumentList 'run','dev','--','--host','127.0.0.1','--port','5173' -WorkingDirectory $frontend -PassThru
$process.Id | Set-Content $pidFile
Write-Host "Frontend started on http://127.0.0.1:5173 (PID $($process.Id))"
