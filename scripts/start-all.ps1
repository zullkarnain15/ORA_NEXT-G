param(
  [string]$BindHost = '127.0.0.1',
  [string]$LocalUatNik = ''
)

$ErrorActionPreference = 'Stop'
& (Join-Path $PSScriptRoot 'start-backend.ps1') -BindHost $BindHost -LocalUatNik $LocalUatNik
& (Join-Path $PSScriptRoot 'start-frontend.ps1') -BindHost $BindHost
