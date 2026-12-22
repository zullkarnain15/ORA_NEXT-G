param(
  [ValidateSet('ora_next_g_test', 'ora_next_g_migration')][string]$DatabaseName = 'ora_next_g_test',
  [switch]$ConfirmReset,
  [int]$Port = 55432
)

$ErrorActionPreference = 'Stop'
if (!$ConfirmReset) { throw 'Pass -ConfirmReset to reset an explicitly disposable database.' }
$root = Split-Path -Parent $PSScriptRoot
$cluster = [IO.Path]::GetFullPath((Join-Path $root 'tmp\sprint2-pg'))
if (!(Test-Path (Join-Path $cluster 'PG_VERSION'))) { throw 'Disposable cluster is not initialized.' }
$psql = (Get-Command psql -ErrorAction Stop).Source
$admin = 'ora_next_g_admin'
$dataDirectory = "$( & $psql -h 127.0.0.1 -p $Port -U $admin -d postgres -t -A -c 'SHOW data_directory;' )".Trim()
if ([IO.Path]::GetFullPath($dataDirectory) -ne $cluster) { throw 'The requested port is not the known disposable cluster.' }
& $psql -h 127.0.0.1 -p $Port -U $admin -d postgres -v ON_ERROR_STOP=1 -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DatabaseName' AND pid <> pg_backend_pid();"
& $psql -h 127.0.0.1 -p $Port -U $admin -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS $DatabaseName;"
& $psql -h 127.0.0.1 -p $Port -U $admin -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE $DatabaseName OWNER ora_next_g_test;"
Write-Host "Reset only disposable database $DatabaseName. No other database was modified."
