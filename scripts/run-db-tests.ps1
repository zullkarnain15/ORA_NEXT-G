$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$python = Join-Path $root 'backend\.venv312\Scripts\python.exe'
if (!(Test-Path $python)) { throw 'Python 3.12 project virtual environment is missing. Run .\scripts\setup-dev.ps1 first.' }
if (!$env:ORA_TEST_DATABASE_URL) {
  $testEnv = Join-Path $root 'backend\.env.test'
  if (Test-Path $testEnv) {
    $line = Get-Content $testEnv | Where-Object { $_ -match '^ORA_TEST_DATABASE_URL=' } | Select-Object -First 1
    if ($line) { $env:ORA_TEST_DATABASE_URL = $line.Substring('ORA_TEST_DATABASE_URL='.Length) }
  }
}
if (!$env:ORA_TEST_DATABASE_URL) { throw 'Set ORA_TEST_DATABASE_URL or run .\scripts\setup-local-db.ps1 first.' }
$env:ORA_DATABASE_URL = $env:ORA_TEST_DATABASE_URL
& (Join-Path $PSScriptRoot 'migrate.ps1') -Command upgrade
Push-Location (Join-Path $root 'backend')
try { & $python -m pytest -m integration tests; exit $LASTEXITCODE }
finally { Pop-Location }
