$ErrorActionPreference = 'Stop'
& (Join-Path $PSScriptRoot 'start-backend.ps1')
& (Join-Path $PSScriptRoot 'start-frontend.ps1')
