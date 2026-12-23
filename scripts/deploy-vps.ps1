param(
  [Parameter(Mandatory=$true)][ValidatePattern('^[A-Za-z0-9_.-]+$')][string]$SshAlias
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
try {
  if (git status --porcelain) { throw 'Commit changes before deploying.' }
  $sha = (git rev-parse --short=12 HEAD).Trim()
  npm run build --prefix frontend
  if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' }
  if (Test-Path 'frontend/dist/local-ora-assets') { throw 'Private assets appeared in the public build.' }
  $base = Join-Path $root '.run/deploy'
  $stage = Join-Path $base "$sha-$([guid]::NewGuid().ToString('N'))"
  New-Item -ItemType Directory -Force -Path $stage | Out-Null
  $backendTar = Join-Path $stage 'backend.tar'
  git archive --format=tar -o $backendTar HEAD backend
  if ($LASTEXITCODE -ne 0) { throw 'Backend archive failed.' }
  tar -xf $backendTar -C $stage
  if ($LASTEXITCODE -ne 0) { throw 'Backend extraction failed.' }
  Remove-Item -LiteralPath $backendTar
  New-Item -ItemType Directory -Force -Path (Join-Path $stage 'frontend') | Out-Null
  Copy-Item -Recurse -Force frontend/dist/* (Join-Path $stage 'frontend')
  $artifact = Join-Path $base "ora-release-$sha.tar.gz"
  tar -czf $artifact -C $stage .
  if ($LASTEXITCODE -ne 0) { throw 'Release packaging failed.' }
  $hash = (Get-FileHash -Algorithm SHA256 $artifact).Hash.ToLowerInvariant()
  scp -q $artifact "${SshAlias}:/tmp/ora-release-$sha.tar.gz"
  if ($LASTEXITCODE -ne 0) { throw 'Release upload failed.' }
  ssh -o BatchMode=yes $SshAlias "sudo -n /usr/local/sbin/ora-deploy $sha $hash"
  if ($LASTEXITCODE -ne 0) { throw 'Remote deployment failed; inspect service status and rollback.' }
  Write-Host "Deployed commit $sha."
} finally {
  Pop-Location
}
