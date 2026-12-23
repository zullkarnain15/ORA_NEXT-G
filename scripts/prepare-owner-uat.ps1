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
  $guild = Invoke-Api 'POST' '/api/v1/admin/guilds' $ownerSession @{
    name = "UAT Guild $suffix"
    display_name = "UAT Guild $suffix"
    division_name = "UAT Division $suffix"
  }
  $participant = Invoke-Api 'POST' '/api/v1/admin/participants' $ownerSession @{
    nik = $participantNik
    nickname = $participantNickname
    pin = $participantPin
  }
  $participantId = $participant.data.participant.id
  $null = Invoke-Api 'PATCH' "/api/v1/admin/participants/$participantId" $ownerSession @{ guild_id = $guild.data.id }

  $null = Invoke-Api 'POST' '/api/v1/admin/quests' $ownerSession @{
    name = "UAT Distance Quest $suffix"
    quest_type = 'distance'
    target_value = 1
    unit = 'km'
    reward_xp = 10
    period_type = 'daily'
    active = $true
  }
  $now = [DateTimeOffset]::Now
  $event = Invoke-Api 'POST' '/api/v1/admin/events' $ownerSession @{
    name = "UAT Attendance $suffix"
    starts_at = $now.AddMinutes(-5).ToString('o')
    ends_at = $now.AddHours(1).ToString('o')
    count_for_streak = $true
    status = 'active'
  }

  $participantSession = New-Object Microsoft.PowerShell.Commands.WebRequestSession
  $participantLogin = Invoke-Api 'POST' '/api/v1/auth/login' $participantSession @{
    nik = $participantNik
    pin = $participantPin
  }
  if ($participantLogin.data.participant.id -ne $participantId) { throw 'Participant login returned the wrong account.' }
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
  if ($null -eq $claimable) { throw 'Quest progress/claim verification failed.' }
  $claim = Invoke-Api 'POST' "/api/v1/quests/$($claimable.id)/claim" $participantSession
  if ($claim.data.status -notin @('CLAIMED', 'ALREADY_CLAIMED')) { throw 'Quest reward verification failed.' }
  $guildView = Invoke-Api 'GET' '/api/v1/guild' $participantSession
  if ($guildView.data.guild.name -ne $guild.data.name) { throw 'Guild verification failed.' }
  $attendance = Invoke-Api 'POST' '/api/v1/attendance/check-in' $participantSession @{ qr_token = $event.data.qr_token }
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
  $ownerUsername = $null
  $ownerPassword = $null
  $participantPin = $null
  Remove-Variable remoteEnv, ownerUsername, ownerPassword, participantPin -ErrorAction SilentlyContinue
}
