$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$python = Join-Path $root 'backend\.venv312\Scripts\python.exe'
if (!(Test-Path $python)) { throw 'Python 3.12 project virtual environment is missing. Run .\scripts\setup-dev.ps1 first.' }
if (!$env:ORA_DATABASE_URL) { throw 'Set ORA_DATABASE_URL to an isolated local PostgreSQL database before loading fixtures.' }
$env:PYTHONPATH = Join-Path $root 'backend'
& $python (Join-Path $root 'backend\scripts\load_synthetic_fixtures.py')
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
