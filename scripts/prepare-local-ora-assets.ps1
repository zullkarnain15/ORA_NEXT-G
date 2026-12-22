param([string]$LegacyRoot)
$ErrorActionPreference = 'Stop'
$destination = Join-Path $PSScriptRoot '..\frontend\public\local-ora-assets'
$destination = [IO.Path]::GetFullPath($destination)
$configPath = Join-Path $PSScriptRoot '..\frontend\.ora-assets.local.json'
if (!$LegacyRoot -and (Test-Path $configPath)) {
  $LegacyRoot = (Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json).legacyRoot
}
if (!$LegacyRoot) { throw 'Pass -LegacyRoot on first run; the path will be stored in ignored local configuration.' }
if (!(Test-Path (Join-Path $LegacyRoot 'assets'))) { throw "Legacy asset directory unavailable: $LegacyRoot" }
New-Item -ItemType Directory -Force -Path $destination | Out-Null
Copy-Item (Join-Path $LegacyRoot 'assets\images\oto_runners.PNG') (Join-Path $destination 'ora-logo.PNG') -Force
Copy-Item (Join-Path $LegacyRoot 'assets\mascot\awan\navy_awan_static.png') (Join-Path $destination 'awan.png') -Force
Copy-Item (Join-Path $LegacyRoot 'assets\fonts\press_start_2p.ttf') (Join-Path $destination 'press-start-2p.ttf') -Force
Copy-Item (Join-Path $LegacyRoot 'assets\images\*.png') $destination -Force
Copy-Item (Join-Path $LegacyRoot 'assets\images\*.PNG') $destination -Force
@{ legacyRoot = [IO.Path]::GetFullPath($LegacyRoot); preparedAt = (Get-Date).ToUniversalTime().ToString('o') } |
  ConvertTo-Json | Set-Content -LiteralPath $configPath -Encoding utf8
Write-Output "Prepared local-only ORA assets in $destination (ignored by Git)."
