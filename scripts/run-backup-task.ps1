# Invoked by Windows Task Scheduler (registered by scripts/install-backup-task.ps1).
# Decrypts DATABASE_URL (DPAPI, current user only) and runs scripts/backup-db.sh.
# Requires: bash (Git for Windows) and pg_dump on PATH for this user.
$ErrorActionPreference = 'Stop'

$secretFile = Join-Path $env:LOCALAPPDATA 'Alyara\backup-db.secret'
if ($env:ALYARA_BACKUP_DIR) { $backupDir = $env:ALYARA_BACKUP_DIR } else { $backupDir = Join-Path $env:USERPROFILE 'alyara-backups' }
$log = Join-Path $backupDir 'backup.log'
New-Item -ItemType Directory -Path $backupDir -Force | Out-Null

if (-not (Test-Path $secretFile)) {
  Add-Content -Path $log -Value "$(Get-Date -Format o) ERROR missing secret file $secretFile"
  exit 1
}

$secure = ConvertTo-SecureString (Get-Content -Path $secretFile -Raw)
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $env:DATABASE_URL = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
$env:BACKUP_DIR = $backupDir

$bash = (Get-Command bash -ErrorAction Stop).Source
$script = Join-Path $PSScriptRoot 'backup-db.sh'

& $bash $script *>> $log
if ($LASTEXITCODE -ne 0) {
  Add-Content -Path $log -Value "$(Get-Date -Format o) ERROR backup failed (exit $LASTEXITCODE)"
  exit $LASTEXITCODE
}
Add-Content -Path $log -Value "$(Get-Date -Format o) backup ok"
