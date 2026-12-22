$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'

Write-Host 'Creating isolated Python virtual environment...'
if (!(py -3.12 --version 2>$null)) { throw 'Python 3.12 is required. Install it side-by-side and verify with py -3.12 --version.' }
py -3.12 -m venv (Join-Path $backend '.venv312')
$python = Join-Path $backend '.venv312\Scripts\python.exe'
& $python -m pip install --upgrade pip
& $python -m pip install -r (Join-Path $backend 'requirements.lock')

Write-Host 'Installing locked frontend dependencies...'
Push-Location $frontend
try { npm ci }
finally { Pop-Location }
Write-Host 'Setup complete with the project-isolated Python 3.12 environment.'
