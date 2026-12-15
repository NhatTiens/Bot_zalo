# Standalone synthetic backup/restore rehearsal. Creates two new isolated projects.
param([ValidateRange(1024,65535)][int]$SourcePort=55438,[ValidateRange(1024,65535)][int]$TargetPort=55439)
$ErrorActionPreference='Stop'; Set-Location (Split-Path $PSScriptRoot -Parent)
if($SourcePort -eq $TargetPort){throw 'Ports must differ'}
function Run([string]$Exe,[string[]]$Arguments){& $Exe @Arguments; if($LASTEXITCODE -ne 0){throw "$Exe failed with exit code $LASTEXITCODE"}}
function Capture([string]$Exe,[string[]]$Arguments){$out=& $Exe @Arguments; if($LASTEXITCODE -ne 0){throw "$Exe failed with exit code $LASTEXITCODE"}; return ($out -join "`n").Trim()}
$suffix=[guid]::NewGuid().ToString('N').Substring(0,12)
$source='tutor-g7-test-'+$suffix; $target='tutor-g7-recovery-'+$suffix
$sourceArgs=@('compose','-p',$source,'--env-file','infrastructure/.env.example'); $targetArgs=@('compose','-p',$target,'--env-file','infrastructure/.env.example')
$env:POSTGRES_PASSWORD=[guid]::NewGuid().ToString('N'); $env:TUTOR_APP_PASSWORD=[guid]::NewGuid().ToString('N')
$env:BACKUP_KEY=([guid]::NewGuid().ToString('N')+[guid]::NewGuid().ToString('N'))
$env:DB_NAME='tutor_test'; $env:DB_PORT=[string]$SourcePort; $env:APP_ENV='test'; $env:EXTERNAL_ACTIONS='false'
$env:DATABASE_URL="postgresql://tutor_app:$($env:TUTOR_APP_PASSWORD)@127.0.0.1:${SourcePort}/tutor_test?schema=public"
$env:MIGRATION_DATABASE_URL="postgresql://tutor_migrator:$($env:POSTGRES_PASSWORD)@127.0.0.1:${SourcePort}/tutor_test"
$dir=Join-Path ([System.IO.Path]::GetTempPath()) ('zat-g7-'+$suffix); New-Item -ItemType Directory -Path $dir | Out-Null; $archive=Join-Path $dir 'synthetic.zatbak'; $srcStarted=$false; $dstStarted=$false; $passed=$false
try {
 $srcStarted=$true; Run 'docker' ($sourceArgs+@('up','-d','--wait','db')); Run 'npm.cmd' @('--prefix','apps/api','run','migrate')
 $sc=Capture 'docker' ($sourceArgs+@('ps','-q','db'))
 Run 'docker' @('cp','scripts/recovery-fixture.sql',"${sc}:/tmp/g7-fixture.sql")
 Run 'docker' @('exec',$sc,'psql','-X','-v','ON_ERROR_STOP=1','-U','tutor_migrator','-d','tutor_test','-f','/tmp/g7-fixture.sql')
 Run 'node' @('scripts/db-backup.mjs','backup',$sc,$archive); Run 'node' @('scripts/db-backup.mjs','verify','-',$archive)
 $env:DB_PORT=[string]$TargetPort; $dstStarted=$true; Run 'docker' ($targetArgs+@('up','-d','--wait','db'))
 $tc=Capture 'docker' ($targetArgs+@('ps','-q','db')); Run 'node' @('scripts/db-backup.mjs','restore',$tc,$archive,'RESTORE_EMPTY_TEST')
 $check="SELECT (SELECT count(*) FROM students)||'|'||(SELECT count(*) FROM classes)||'|'||(SELECT coalesce(sum(amount_vnd),0) FROM finance_entries)"
 $expected=Capture 'docker' @('exec',$sc,'psql','-X','-U','tutor_migrator','-d','tutor_test','-Atc',$check)
 $actual=Capture 'docker' @('exec',$tc,'psql','-X','-U','tutor_migrator','-d','tutor_test','-Atc',$check)
 if($expected -ne '1|1|250000' -or $actual -ne $expected){throw 'Recovery reconciliation failed'}
 $safe=Capture 'docker' @('exec',$tc,'psql','-X','-U','tutor_migrator','-d','tutor_test','-Atc',"SELECT (SELECT count(*) FROM sessions WHERE revoked_at IS NULL)||'|'||(SELECT count(*) FROM auth_challenges WHERE consumed_at IS NULL)")
 if($safe -ne '0|0'){throw 'Restored credential revocation failed'}
 $rls=Capture 'docker' @('exec',$tc,'psql','-X','-U','tutor_migrator','-d','tutor_test','-Atc','SET ROLE tutor_app; SELECT count(*) FROM students;')
 if(($rls -split "`n")[-1].Trim() -ne '0'){throw 'Restored RLS failed'}
 & node scripts/db-backup.mjs restore $tc $archive RESTORE_EMPTY_TEST; if($LASTEXITCODE -eq 0){throw 'Restore over nonempty DB was not rejected'}
 $passed=$true; Write-Host 'G7 RECOVERY PASS: rows, VND totals, revoked sessions/challenges, RLS, nonempty refusal.'
} finally {
 if($dstStarted){& docker @targetArgs down -v}; if($srcStarted){& docker @sourceArgs down -v}
 # Only synthetic temp archive created by this script.
 Remove-Item -LiteralPath $dir -Recurse -Force
 if(-not $passed){Write-Host 'Recovery rehearsal did not pass.'}
}
