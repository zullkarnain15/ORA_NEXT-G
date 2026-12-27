param(
  [string]$BindHost = '127.0.0.1',
  [string]$LocalUatNik = ''
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root 'backend'
$runDir = Join-Path $root '.run'
$pidFile = Join-Path $runDir 'backend.pid'
$python = Join-Path $backend '.venv312\Scripts\python.exe'
if (!(Test-Path $python)) { throw 'Python 3.12 project virtual environment is missing. Run .\scripts\setup-dev.ps1 first.' }
New-Item -ItemType Directory -Force $runDir | Out-Null
if (Get-NetTCPConnection -State Listen -LocalPort 8000 -ErrorAction SilentlyContinue) {
  try {
    Invoke-RestMethod 'http://127.0.0.1:8000/api/v1/health' -TimeoutSec 2 | Out-Null
    Write-Host 'Backend is already listening on http://127.0.0.1:8000'
    exit 0
  } catch {
    throw 'Port 8000 is occupied by a service that is not the ORA_NEXT-G backend. No process was changed.'
  }
}
if (Test-Path $pidFile) {
  $existing = Get-Content $pidFile | Select-Object -First 1
  if (Get-Process -Id $existing -ErrorAction SilentlyContinue) { Write-Host "Backend already running with PID $existing"; exit 0 }
  Remove-Item $pidFile -Force
}
$previousLocalUatNik = $env:ORA_LOCAL_UAT_NIK
if ($LocalUatNik) { $env:ORA_LOCAL_UAT_NIK = $LocalUatNik }
try {
  $process = Start-Process -FilePath $python -ArgumentList '-m','uvicorn','app.main:app','--host',$BindHost,'--port','8000' -WorkingDirectory $backend -PassThru
} finally {
  if ($null -eq $previousLocalUatNik) {
    Remove-Item Env:ORA_LOCAL_UAT_NIK -ErrorAction SilentlyContinue
  } else {
    $env:ORA_LOCAL_UAT_NIK = $previousLocalUatNik
  }
}
$process.Id | Set-Content $pidFile
for($attempt = 1; $attempt -le 20; $attempt++) {
  try {
    Invoke-RestMethod 'http://127.0.0.1:8000/api/v1/health' -TimeoutSec 2 | Out-Null
    Write-Host "Backend started on http://127.0.0.1:8000 (PID $($process.Id))"
    exit 0
  } catch { Start-Sleep -Milliseconds 250 }
}
Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
throw 'Backend failed its health check and was cleaned up.'
