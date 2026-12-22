param([switch]$IncludeDatabase)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$python = Join-Path $root 'backend\.venv312\Scripts\python.exe'
if (!(Test-Path $python)) { throw 'Python 3.12 project virtual environment is missing. Run .\scripts\setup-dev.ps1 first.' }
Push-Location (Join-Path $root 'backend')
try { & $python -m ruff check app tests; & $python -m pytest -m 'not integration' }
finally { Pop-Location }
if ($IncludeDatabase) { & (Join-Path $PSScriptRoot 'run-db-tests.ps1') }
Push-Location (Join-Path $root 'frontend')
try { npm run typecheck; npm run lint; npm run format:check; npm test -- --run }
finally { Pop-Location }
