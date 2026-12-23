param(
  [string]$SshAlias = 'ora-lab-01',
  [string]$BaseUrl = 'https://lab-ora.web.id'
)

$ErrorActionPreference = 'Stop'

function Read-SecretText([string]$Prompt) {
  $secure = Read-Host -Prompt $Prompt -AsSecureString
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
}

function Invoke-Api {
  param(
    [string]$Method,
    [string]$Path,
    [Microsoft.PowerShell.Commands.WebRequestSession]$Session,
    [object]$Body = $null
  )
  $params = @{
    Method = $Method
    Uri = "$BaseUrl$Path"
    WebSession = $Session
    UseBasicParsing = $true
    ContentType = 'application/json'
  }
  if ($null -ne $Body) { $params.Body = ($Body | ConvertTo-Json -Compress -Depth 8) }
  return Invoke-RestMethod @params
}

function ConvertTo-Utf8Base64([string]$Value) {
  $encoding = New-Object System.Text.UTF8Encoding($false)
  return [Convert]::ToBase64String($encoding.GetBytes($Value))
}

function Invoke-SshWithUtf8Stdin([string]$Arguments, [string]$Text) {
  $startInfo = New-Object System.Diagnostics.ProcessStartInfo
  $startInfo.FileName = (Get-Command ssh.exe -ErrorAction Stop).Source
  $startInfo.Arguments = $Arguments
  $startInfo.UseShellExecute = $false
  $startInfo.CreateNoWindow = $true
  $startInfo.RedirectStandardInput = $true
  $startInfo.RedirectStandardOutput = $true
  $startInfo.RedirectStandardError = $true
  $process = New-Object System.Diagnostics.Process
  $process.StartInfo = $startInfo
  [void]$process.Start()
  $encoding = New-Object System.Text.UTF8Encoding($false)
  $bytes = $encoding.GetBytes($Text.Replace("`r`n", "`n").Replace("`r", "`n"))
  $process.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
  $process.StandardInput.Close()
  $stdout = $process.StandardOutput.ReadToEnd()
  $null = $process.StandardError.ReadToEnd()
  $process.WaitForExit()
  if ($process.ExitCode -ne 0) { throw 'SSH operation failed.' }
  return $stdout
}

$ownerUsername = Read-Host 'Owner SUPER_ADMIN username'
$ownerPassword = Read-SecretText 'Owner SUPER_ADMIN password'
$participantNik = Read-Host 'Synthetic participant NIK (UAT only)'
$participantPin = Read-SecretText 'Synthetic participant PIN (UAT only)'
$participantNickname = Read-Host 'Synthetic participant nickname (1-8 alphanumeric)'

try {
  $masterScript = @'
set -eu
set -a
. /etc/ora-next-g/backend.env
set +a
cd /srv/ora-next-g/current/backend
export PYTHONPATH=/srv/ora-next-g/current/backend
runuser -u ora-next-g --preserve-environment -- /srv/ora-next-g/venv/bin/python /srv/ora-next-g/current/backend/scripts/bootstrap_uat_master_data.py >/dev/null
'@
  $masterScriptB64 = ConvertTo-Utf8Base64 $masterScript
  & ssh -o BatchMode=yes $SshAlias "echo $masterScriptB64 | base64 --decode | sudo -n bash" *> $null
  if ($LASTEXITCODE -ne 0) { throw 'UAT master data initialization failed.' }

  $ownerSession = New-Object Microsoft.PowerShell.Commands.WebRequestSession
  $bootstrapNeeded = $true
  try {
    $ownerLogin = Invoke-Api 'POST' '/api/v1/admin/auth/login' $ownerSession @{
      username = $ownerUsername
      password = $ownerPassword
    }
    $bootstrapNeeded = $ownerLogin.data.role -ne 'SUPER_ADMIN'
  } catch { $bootstrapNeeded = $true }

  if ($bootstrapNeeded) {
    $remoteNonce = [Guid]::NewGuid().ToString('N')
    $remoteFile = "/run/ora-owner-uat-$remoteNonce.env"
    $remoteTemp = "$remoteFile.tmp"
    $remoteEnv = "ORA_ADMIN_USERNAME_B64=$(ConvertTo-Utf8Base64 $ownerUsername)`nORA_ADMIN_PASSWORD_B64=$(ConvertTo-Utf8Base64 $ownerPassword)`nORA_ADMIN_ROLE=SUPER_ADMIN`n"
    & ssh -o BatchMode=yes $SshAlias "sudo -n install -o root -g root -m 600 /dev/null $remoteTemp" *> $null
    if ($LASTEXITCODE -ne 0) { throw 'Owner bootstrap secret staging failed.' }
    Invoke-SshWithUtf8Stdin "-o BatchMode=yes $SshAlias sudo -n tee $remoteTemp" $remoteEnv | Out-Null
    & ssh -o BatchMode=yes $SshAlias "sudo -n mv -f $remoteTemp $remoteFile" *> $null
    if ($LASTEXITCODE -ne 0) { throw 'Owner bootstrap secret staging failed.' }

    $remoteScript = @'
set -eu
file=__REMOTE_FILE__
trap 'rm -f "$file"' EXIT
test "$(stat -c '%a' "$file")" = 600
username_b64=$(sed -n 's/^ORA_ADMIN_USERNAME_B64=//p' "$file")
password_b64=$(sed -n 's/^ORA_ADMIN_PASSWORD_B64=//p' "$file")
username=$(printf '%s' "$username_b64" | base64 --decode)
password=$(printf '%s' "$password_b64" | base64 --decode)
set -a
. /etc/ora-next-g/backend.env
set +a
cd /srv/ora-next-g/current/backend
export PYTHONPATH=/srv/ora-next-g/current/backend
runuser -u ora-next-g --preserve-environment -- env ORA_ADMIN_USERNAME="$username" ORA_ADMIN_PASSWORD="$password" ORA_ADMIN_ROLE=SUPER_ADMIN /srv/ora-next-g/venv/bin/python /srv/ora-next-g/current/backend/scripts/bootstrap_admin.py >/dev/null
unset username password username_b64 password_b64
'@.Replace('__REMOTE_FILE__', $remoteFile)
    $remoteScriptB64 = ConvertTo-Utf8Base64 $remoteScript
    & ssh -o BatchMode=yes $SshAlias "echo $remoteScriptB64 | base64 --decode | sudo -n bash" *> $null
    if ($LASTEXITCODE -ne 0) { throw 'Owner account bootstrap failed.' }
    $ownerSession = New-Object Microsoft.PowerShell.Commands.WebRequestSession
    $ownerLogin = Invoke-Api 'POST' '/api/v1/admin/auth/login' $ownerSession @{
      username = $ownerUsername
      password = $ownerPassword
    }
  }
  if ($ownerLogin.data.role -ne 'SUPER_ADMIN') { throw 'Admin login did not return SUPER_ADMIN.' }
  $null = Invoke-Api 'GET' '/api/v1/admin/dashboard' $ownerSession

  $suffix = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds().ToString()
  $guildCatalog = Invoke-Api 'GET' '/api/v1/admin/guilds' $ownerSession
  $guild = @($guildCatalog.data.items | Where-Object { $_.name -eq 'UAT Guild' }) | Select-Object -First 1
  if ($null -eq $guild) { throw 'UAT guild master data is missing.' }

  $participantSession = New-Object Microsoft.PowerShell.Commands.WebRequestSession
  $participantLogin = $null
  try {
    $participantLogin = Invoke-Api 'POST' '/api/v1/auth/login' $participantSession @{
      nik = $participantNik
      pin = $participantPin
    }
  } catch { $participantLogin = $null }

  $participant = $null
  $participantId = $null
  $existingParticipant = $null
  if ($null -ne $participantLogin) {
    $participantId = $participantLogin.data.participant.id
    $matches = Invoke-Api 'GET' "/api/v1/admin/participants?q=$([uri]::EscapeDataString($participantNik))" $ownerSession
    $existingParticipant = @($matches.data.items) | Select-Object -First 1
  } else {
    $matches = Invoke-Api 'GET' "/api/v1/admin/participants?q=$([uri]::EscapeDataString($participantNik))" $ownerSession
    $existingParticipant = @($matches.data.items) | Select-Object -First 1
    if ($null -ne $existingParticipant) {
      throw 'A partial UAT participant already exists, but the supplied PIN did not authenticate it. Use the original PIN or a new synthetic NIK.'
    }
    $participant = Invoke-Api 'POST' '/api/v1/admin/participants' $ownerSession @{
      nik = $participantNik
      nickname = $participantNickname
      pin = $participantPin
    }
    $participantId = $participant.data.participant.participant_id
    $participantSession = New-Object Microsoft.PowerShell.Commands.WebRequestSession
    $participantLogin = Invoke-Api 'POST' '/api/v1/auth/login' $participantSession @{
      nik = $participantNik
      pin = $participantPin
    }
  }

  if ($null -eq $existingParticipant -or $existingParticipant.guild_id -ne $guild.id) {
    $null = Invoke-Api 'PATCH' "/api/v1/admin/participants/$participantId" $ownerSession @{ guild_id = $guild.id }
  }

  if ($participantLogin.data.participant.id -ne $participantId) { throw 'Participant login returned the wrong account.' }
  $now = [DateTimeOffset]::Now
  $started = $now.AddMinutes(-30).ToString('o')
  $ended = $now.AddMinutes(-5).ToString('o')
  $activity = Invoke-Api 'POST' '/api/v1/activities' $participantSession @{
    activity_id = "uat-activity-$suffix"
    idempotency_key = "uat-activity-$suffix"
    source_system = 'manual'
    started_at = $started
    ended_at = $ended
    duration_seconds = 1500
    distance_km = 2
  }
  if ($activity.data.status -notin @('SAVED', 'DUPLICATE') -or $activity.data.xp_awarded -le 0) { throw 'Activity or XP verification failed.' }
  $me = Invoke-Api 'GET' '/api/v1/auth/me' $participantSession
  if ($me.data.stats.total_xp -le 0) { throw 'XP balance verification failed.' }
  $quests = Invoke-Api 'GET' '/api/v1/quests' $participantSession
  $claimable = @($quests.data.quests | Where-Object { $_.claimable }) | Select-Object -First 1
  if ($null -eq $claimable) {
    $claimedQuest = @($quests.data.quests | Where-Object { $_.claimed }) | Select-Object -First 1
    if ($null -eq $claimedQuest) { throw 'Quest progress/claim verification failed.' }
    $claim = @{ data = @{ status = 'ALREADY_CLAIMED'; xp_awarded = 0 } }
  } else {
    $claim = Invoke-Api 'POST' "/api/v1/quests/$($claimable.id)/claim" $participantSession
  }
  if ($claim.data.status -notin @('CLAIMED', 'ALREADY_CLAIMED')) { throw 'Quest reward verification failed.' }
  $guildView = Invoke-Api 'GET' '/api/v1/guild' $participantSession
  if ($guildView.data.guild.name -ne $guild.data.name) { throw 'Guild verification failed.' }
  $attendance = Invoke-Api 'POST' '/api/v1/attendance/check-in' $participantSession @{ qr_token = 'ORA-UAT-ATTENDANCE-QR-001' }
  if ($attendance.data.status -notin @('SUCCESS', 'ALREADY_CHECKED_IN')) { throw 'Attendance verification failed.' }

  $bulkNik = "UAT-BULK-$suffix"
  $bulkCsv = "nik,nickname`n$bulkNik,BULKONE"
  $preview = Invoke-Api 'POST' '/api/v1/admin/participants/import/preview' $ownerSession @{ filename = 'uat.csv'; content = $bulkCsv }
  if ($preview.data.valid_count -ne 1 -or $preview.data.error_count -ne 0) { throw 'Bulk import preview failed.' }
  $commit = Invoke-Api 'POST' '/api/v1/admin/participants/import/commit' $ownerSession @{ filename = 'uat.csv'; content = $bulkCsv }
  if ($commit.data.created_count -ne 1) { throw 'Bulk import commit failed.' }
  $mapping = Invoke-Api 'POST' '/api/v1/admin/strava/mappings' $ownerSession @{
    athlete_id = "9$suffix"
    participant_id = $participant.data.participant.participant_id
    idempotency_key = "uat-map-$suffix"
    confirmed = $true
  }
  if ($mapping.data.status -ne 'MAPPED') { throw 'Strava mapping verification failed.' }

  Write-Output 'OWNER_UAT_READY'
  Write-Output "Participant URL: $BaseUrl/login"
  Write-Output "Admin URL: $BaseUrl/admin/"
  Write-Output 'Verified: SUPER_ADMIN login, synthetic participant login, activity, XP, quest claim, guild, QR attendance, bulk import, and Strava mapping.'
  Write-Output 'Live STRAVA_SYNC delivery remains disabled.'
}
finally {
  if ($remoteFile) { & ssh -o BatchMode=yes $SshAlias "sudo -n rm -f $remoteFile $remoteTemp" *> $null }
  $remoteEnv = $null
  $remoteScript = $null
  $remoteScriptB64 = $null
  $remoteFile = $null
  $remoteTemp = $null
  $remoteNonce = $null
  $masterScript = $null
  $masterScriptB64 = $null
  $ownerUsername = $null
  $ownerPassword = $null
  $participantPin = $null
  Remove-Variable remoteEnv, remoteScript, remoteScriptB64, masterScript, masterScriptB64, ownerUsername, ownerPassword, participantPin -ErrorAction SilentlyContinue
}
