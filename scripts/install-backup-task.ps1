# Registers a daily Windows Task Scheduler job that runs scripts/run-backup-task.ps1,
# which calls scripts/backup-db.sh.
#
# - DATABASE_URL is stored encrypted with Windows DPAPI (current user only) in
#   %LOCALAPPDATA%\Alyara\backup-db.secret and is never written to the repository.
# - Requires: bash (Git for Windows) and pg_dump on PATH for the current user.
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File scripts\install-backup-task.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\install-backup-task.ps1 -At 03:30
#   powershell -ExecutionPolicy Bypass -File scripts\install-backup-task.ps1 -Uninstall
[CmdletBinding()]
param(
  [string]$At = '02:00',
  [string]$BackupDir = (Join-Path $env:USERPROFILE 'alyara-backups'),
  [string]$TaskName = 'Alyara DB Backup',
  [switch]$Uninstall
)

$ErrorActionPreference = 'Stop'
$stateDir = Join-Path $env:LOCALAPPDATA 'Alyara'
$secretFile = Join-Path $stateDir 'backup-db.secret'

if ($Uninstall) {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
  Write-Host "Removed scheduled task '$TaskName'. Encrypted secret kept at $secretFile (delete it manually if no longer needed)."
  return
}

if (-not (Get-Command bash -ErrorAction SilentlyContinue)) { throw 'bash not found on PATH (install Git for Windows).' }
if (-not (Get-Command pg_dump -ErrorAction SilentlyContinue)) { throw 'pg_dump not found on PATH (install PostgreSQL client tools).' }

New-Item -ItemType Directory -Path $stateDir -Force | Out-Null
if (-not (Test-Path $secretFile)) {
  $plain = Read-Host 'Paste the Supabase DATABASE_URL (direct/session connection string)' -AsSecureString
  $encrypted = ConvertFrom-SecureString -SecureString $plain
  Set-Content -Path $secretFile -Value $encrypted -Encoding ASCII
  Write-Host "Stored DPAPI-encrypted DATABASE_URL at $secretFile"
}

[Environment]::SetEnvironmentVariable('ALYARA_BACKUP_DIR', $BackupDir, 'User')

$runner = Join-Path $PSScriptRoot 'run-backup-task.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
  -Argument "-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$runner`""
$trigger = New-ScheduledTaskTrigger -Daily -At $At
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Hours 1)
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings `
  -Description 'Daily gzip pg_dump backup of the Alyara Supabase database' -Force | Out-Null

Write-Host "Registered '$TaskName' daily at $At."
Write-Host "Backups: $BackupDir  |  Log: $(Join-Path $BackupDir 'backup.log')"
Write-Host "Test now with:  powershell -NoProfile -ExecutionPolicy Bypass -File `"$runner`""
