param([string]$BindHost = '127.0.0.1')

$ErrorActionPreference = 'Stop'
& (Join-Path $PSScriptRoot 'start-backend.ps1') -BindHost $BindHost
& (Join-Path $PSScriptRoot 'start-frontend.ps1') -BindHost $BindHost
