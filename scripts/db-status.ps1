$ErrorActionPreference = 'Stop'
& (Join-Path $PSScriptRoot 'migrate.ps1') -Command current
