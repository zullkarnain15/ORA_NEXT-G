$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root 'backend'
$runDir = Join-Path $root '.run'
$pidFile = Join-Path $runDir 'backend.pid'
$python = Join-Path $backend '.venv\Scripts\python.exe'
if (!(Test-Path $python)) { throw 'Backend virtual environment is missing. Run .\scripts\setup-dev.ps1 first.' }
New-Item -ItemType Directory -Force $runDir | Out-Null
if (Test-Path $pidFile) {
  $existing = Get-Content $pidFile | Select-Object -First 1
  if (Get-Process -Id $existing -ErrorAction SilentlyContinue) { Write-Host "Backend already running with PID $existing"; exit 0 }
  Remove-Item $pidFile -Force
}
$process = Start-Process -FilePath $python -ArgumentList '-m','uvicorn','app.main:app','--reload','--host','127.0.0.1','--port','8000' -WorkingDirectory $backend -PassThru
$process.Id | Set-Content $pidFile
Write-Host "Backend started on http://127.0.0.1:8000 (PID $($process.Id))"
