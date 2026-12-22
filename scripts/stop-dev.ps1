$ErrorActionPreference = 'Stop'
$runDir = Join-Path (Split-Path -Parent $PSScriptRoot) '.run'
foreach($name in @('backend.pid','frontend.pid')) {
  $file = Join-Path $runDir $name
  if (Test-Path $file) {
    $id = Get-Content $file | Select-Object -First 1
    $process = Get-Process -Id $id -ErrorAction SilentlyContinue
    if ($process) { Stop-Process -Id $process.Id -ErrorAction Stop; Write-Host "Stopped managed process $($process.Id)" }
    Remove-Item $file -Force
  }
}
