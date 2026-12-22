param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$url = 'http://127.0.0.1:15173/prototype/login'
& (Join-Path $root 'scripts\prepare-local-ora-assets.ps1')
$listener = Get-NetTCPConnection -State Listen -LocalPort 15173 -ErrorAction SilentlyContinue | Select-Object -First 1
if ($listener) {
  $owner = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
  $expected = Join-Path $root 'frontend\node_modules\vite\bin\vite.js'
  if (!$owner -or $owner.CommandLine -notlike "*$expected*") { throw "Port 15173 belongs to PID $($listener.OwningProcess), not this project's Vite server. It was left untouched." }
  try { $response = Invoke-WebRequest -UseBasicParsing $url -TimeoutSec 3 } catch { throw "Port 15173 is occupied by PID $($listener.OwningProcess), but is not a responding prototype. It was left untouched." }
  if ($response.StatusCode -ne 200 -or $response.Content -notmatch 'vite/client') { throw "Port 15173 belongs to PID $($listener.OwningProcess), not this project's Vite server. It was left untouched." }
  Write-Host 'Reusing active ORA_NEXT-G Vite server on port 15173.'
} else {
  $vite = Join-Path $root 'frontend\node_modules\vite\bin\vite.js'
  if (!(Test-Path $vite)) { throw 'Frontend dependencies are missing. Run npm ci --prefix frontend.' }
  Start-Process -FilePath 'node' -ArgumentList @($vite,'--host','127.0.0.1','--port','15173','--strictPort') -WorkingDirectory (Join-Path $root 'frontend') -WindowStyle Hidden
  $ready = $false
  for ($i=0; $i -lt 50; $i++) { Start-Sleep -Milliseconds 200; try { $response=Invoke-WebRequest -UseBasicParsing $url -TimeoutSec 1; if ($response.StatusCode -eq 200) { $ready=$true; break } } catch {} }
  if (!$ready) { throw 'Vite did not become ready on port 15173; inspect the process and port without stopping unrelated services.' }
}
if (!$NoBrowser) { Start-Process $url }
Write-Host "ORA prototype: $url (HMR enabled; stop with .\scripts\stop-prototype.ps1)."
