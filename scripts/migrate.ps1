param([ValidateSet('upgrade', 'downgrade', 'current', 'heads')][string]$Command = 'upgrade')

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$python = Join-Path $root 'backend\.venv312\Scripts\python.exe'
if (!(Test-Path $python)) { throw 'Python 3.12 project virtual environment is missing. Run .\scripts\setup-dev.ps1 first.' }
if (!$env:ORA_DATABASE_URL) {
  $localEnv = Join-Path $root 'backend\.env.local'
  if (Test-Path $localEnv) {
    $line = Get-Content $localEnv | Where-Object { $_ -match '^ORA_DATABASE_URL=' } | Select-Object -First 1
    if ($line) { $env:ORA_DATABASE_URL = $line.Substring('ORA_DATABASE_URL='.Length) }
  }
}
if (!$env:ORA_DATABASE_URL) { throw 'Set ORA_DATABASE_URL or run .\scripts\setup-local-db.ps1 first.' }
if (!$env:ORA_DATABASE_URL.StartsWith('postgresql+psycopg://')) { throw 'ORA_DATABASE_URL must use postgresql+psycopg.' }
Push-Location (Join-Path $root 'backend')
try {
  switch ($Command) {
    'upgrade' { & $python -m alembic upgrade head }
    'downgrade' { throw 'Downgrade requires an explicit Alembic revision; use alembic directly against a disposable database only.' }
    'current' { & $python -m alembic current }
    'heads' { & $python -m alembic heads }
  }
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally { Pop-Location }
