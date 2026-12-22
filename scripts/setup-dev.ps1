$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'

Write-Host 'Creating isolated Python virtual environment...'
py -3 -m venv (Join-Path $backend '.venv')
$python = Join-Path $backend '.venv\Scripts\python.exe'
& $python -m pip install --upgrade pip
& $python -m pip install -r (Join-Path $backend 'requirements.lock')

Write-Host 'Installing locked frontend dependencies...'
Push-Location $frontend
try { npm install }
finally { Pop-Location }
Write-Host 'Setup complete. Python 3.12 is the project target; this machine currently provides Python 3.14.'
