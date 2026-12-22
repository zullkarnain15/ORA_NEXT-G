param(
  [int]$Port = 55432,
  [string]$ClusterPath = ''
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (!$ClusterPath) { $ClusterPath = Join-Path $root 'tmp\sprint2-pg' }
$cluster = [IO.Path]::GetFullPath($ClusterPath)
$rootFull = [IO.Path]::GetFullPath($root)
if (!$cluster.StartsWith($rootFull + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
  throw 'ClusterPath must remain inside the ORA_NEXT-G workspace.'
}

$psqlCommand = Get-Command psql -ErrorAction Stop
$pgBin = Split-Path -Parent $psqlCommand.Source
$psql = Join-Path $pgBin 'psql.exe'
$initdb = Join-Path $pgBin 'initdb.exe'
$pgCtl = Join-Path $pgBin 'pg_ctl.exe'
$pgReady = Join-Path $pgBin 'pg_isready.exe'
$admin = 'ora_next_g_admin'

function Invoke-LocalSql {
  param([string]$Database, [string]$Sql)
  & $psql -h 127.0.0.1 -p $Port -U $admin -d $Database -v ON_ERROR_STOP=1 -c $Sql
  if ($LASTEXITCODE -ne 0) { throw "PostgreSQL command failed for database $Database." }
}

function Get-LocalScalar {
  param([string]$Database, [string]$Sql)
  $value = "$( & $psql -h 127.0.0.1 -p $Port -U $admin -d $Database -t -A -c $Sql )".Trim()
  if ($LASTEXITCODE -ne 0) { throw "PostgreSQL query failed for database $Database." }
  return $value
}

if (!(Test-Path (Join-Path $cluster 'PG_VERSION'))) {
  if (Test-Path $cluster) {
    $children = @(Get-ChildItem -LiteralPath $cluster -Force)
    if ($children.Count -gt 0) { throw 'The requested cluster path exists and is not an initialized disposable cluster.' }
  }
  New-Item -ItemType Directory -Force $cluster | Out-Null
  & $initdb -D $cluster -U $admin -A trust -E UTF8
  if ($LASTEXITCODE -ne 0) { throw 'initdb failed.' }
}

$readyOutput = & $pgReady -h 127.0.0.1 -p $Port -U $admin 2>&1
if ($LASTEXITCODE -ne 0) {
  & $pgCtl -D $cluster -o "-p $Port -h 127.0.0.1" -l (Join-Path $cluster 'server.log') start
  if ($LASTEXITCODE -ne 0) { throw 'The disposable PostgreSQL cluster could not be started.' }
} else {
  $dataDirectory = Get-LocalScalar -Database 'postgres' -Sql 'SHOW data_directory;'
  if ([IO.Path]::GetFullPath($dataDirectory) -ne $cluster) {
    throw 'The requested port belongs to a different PostgreSQL data directory. No process was changed.'
  }
}

$devPassword = ([guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N'))
$testPassword = ([guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N'))
$roleSql = "DO `$`$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'ora_next_g_app') THEN CREATE ROLE ora_next_g_app LOGIN PASSWORD '$devPassword'; ELSE ALTER ROLE ora_next_g_app PASSWORD '$devPassword'; END IF; IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'ora_next_g_test') THEN CREATE ROLE ora_next_g_test LOGIN PASSWORD '$testPassword'; ELSE ALTER ROLE ora_next_g_test PASSWORD '$testPassword'; END IF; END `$`$;"
Invoke-LocalSql -Database 'postgres' -Sql $roleSql

foreach ($database in @(@('ora_next_g_dev', 'ora_next_g_app'), @('ora_next_g_test', 'ora_next_g_test'))) {
  $exists = Get-LocalScalar -Database 'postgres' -Sql "SELECT 1 FROM pg_database WHERE datname = '$($database[0])';"
  if ($exists -ne '1') { Invoke-LocalSql -Database 'postgres' -Sql "CREATE DATABASE $($database[0]) OWNER $($database[1]);" }
}

$backend = Join-Path $root 'backend'
$devUrl = "postgresql+psycopg://ora_next_g_app:$devPassword@127.0.0.1:$Port/ora_next_g_dev"
$testUrl = "postgresql+psycopg://ora_next_g_test:$testPassword@127.0.0.1:$Port/ora_next_g_test"
$localEnv = Join-Path $backend '.env.local'
$testEnv = Join-Path $backend '.env.test'
if (!(Test-Path $localEnv)) {
  @("ORA_ENV=development", "ORA_LOG_LEVEL=INFO", "ORA_DATABASE_URL=$devUrl") | Set-Content -LiteralPath $localEnv -Encoding utf8
}
if (!(Test-Path $testEnv)) {
  "ORA_TEST_DATABASE_URL=$testUrl" | Set-Content -LiteralPath $testEnv -Encoding utf8
}
Write-Host "Disposable PostgreSQL is ready on 127.0.0.1:$Port."
Write-Host 'Credentials were written only to ignored backend/.env.local and backend/.env.test files.'
