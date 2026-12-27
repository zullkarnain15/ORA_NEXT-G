param([string]$BindHost = '127.0.0.1')

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$frontend = Join-Path $root 'frontend'
$runDir = Join-Path $root '.run'
$pidFile = Join-Path $runDir 'frontend.pid'
New-Item -ItemType Directory -Force $runDir | Out-Null
if (Get-NetTCPConnection -State Listen -LocalPort 5173 -ErrorAction SilentlyContinue) {
  try {
    Invoke-WebRequest 'http://127.0.0.1:5173/' -Method Get -UseBasicParsing -TimeoutSec 2 | Out-Null
    Write-Host 'Frontend is already listening on http://127.0.0.1:5173'
    exit 0
  } catch {
    throw 'Port 5173 is occupied by a service that is not the ORA_NEXT-G frontend. No process was changed.'
  }
}
if (Test-Path $pidFile) {
  $existing = Get-Content $pidFile | Select-Object -First 1
  if (Get-Process -Id $existing -ErrorAction SilentlyContinue) { Write-Host "Frontend already running with PID $existing"; exit 0 }
  Remove-Item $pidFile -Force
}
$node = (Get-Command node.exe -ErrorAction Stop).Source
$vite = Join-Path $frontend 'node_modules\vite\bin\vite.js'
if (!(Test-Path $vite)) { throw 'Frontend dependencies are missing. Run .\scripts\setup-dev.ps1 first.' }
$process = Start-Process -FilePath $node -ArgumentList $vite,$frontend,'--host',$BindHost,'--port','5173' -WorkingDirectory $frontend -PassThru
$process.Id | Set-Content $pidFile
for($attempt = 1; $attempt -le 20; $attempt++) {
  try {
    Invoke-WebRequest 'http://127.0.0.1:5173/' -Method Get -UseBasicParsing -TimeoutSec 2 | Out-Null
    Write-Host "Frontend started on http://127.0.0.1:5173 (PID $($process.Id))"
    exit 0
  } catch { Start-Sleep -Milliseconds 250 }
}
Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
throw 'Frontend failed its HTTP check and was cleaned up.'
