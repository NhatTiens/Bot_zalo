# G15.6 dedicated local-only, disposable test database. Windows PowerShell + Node 22 + Docker Desktop.
param([switch]$ConsentTestOnly,[switch]$TestOnly,[switch]$GroupTest,[switch]$AllowUnverifiedWebhook,[switch]$SkipInstall,[ValidateRange(1024,65535)][int]$DbPort=55480,[ValidateRange(1024,65535)][int]$WebPort=3086)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
if(-not $TestOnly -and -not $ConsentTestOnly){throw 'Use -ConsentTestOnly for an unused dedicated Bot, consenting sender and disposable data.'}
if($TestOnly -and ($ConsentTestOnly -or $GroupTest -or $AllowUnverifiedWebhook)){throw '-TestOnly cannot be combined with live flags.'}
if($AllowUnverifiedWebhook -and -not $ConsentTestOnly){throw 'Unverified webhook polling requires -ConsentTestOnly.'}
if($GroupTest -and -not $ConsentTestOnly){throw 'Group testing requires consent and group-owner approval.'}
if($DbPort -eq $WebPort){throw 'Use distinct ports.'}
foreach($p in @($DbPort,$WebPort)){if(Get-NetTCPConnection -State Listen -LocalPort $p -ErrorAction SilentlyContinue){throw "Port $p is already in use"}}
if(Test-Path Env:G156_BOT_TOKEN){throw 'Remove inherited G156_BOT_TOKEN first. Never use a token from an unrelated bot.'}
function Run([string]$Exe,[string[]]$Arguments){& $Exe @Arguments;if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}}
$nodeVersion=(& node -p 'process.versions.node')
if($LASTEXITCODE -ne 0 -or $nodeVersion -notmatch '^22\.(\d+)\.' -or [int]$Matches[1] -lt 13){throw 'Node.js 22.13+ (22.x) required.'}
$project='tutor-g156-local-'+[guid]::NewGuid().ToString('N').Substring(0,12)
$env:DB_NAME='tutor_test';$env:DB_PORT=[string]$DbPort;$env:POSTGRES_PASSWORD=[guid]::NewGuid().ToString('N');$env:TUTOR_APP_PASSWORD=[guid]::NewGuid().ToString('N')
$env:APP_ENV='development';$env:EXTERNAL_ACTIONS='false';$env:HOST='127.0.0.1';$env:DOCS_ENABLED='false';$env:ZALO_WEBHOOK_ENABLED='false';$env:G15_GMF_AUTHORIZED='false';$env:PUSH_ENABLED='false';$env:G154_STAGING='false';$env:G15_PILOT_DISPOSABLE='false';$env:G153_DISPOSABLE='false';$env:G155_LOCAL_DISPOSABLE='false';$env:G156_LOCAL_DISPOSABLE='true';$env:G156_WEB_PORT=[string]$WebPort
$env:ZALO_OA_DIRECT_ENABLED='false';$env:G155_OA_DIRECT_AUTHORIZED='false';$env:G156_BOT_ENABLED='false';$env:G156_BOT_AUTHORIZED='false'
$env:DATABASE_URL="postgresql://tutor_app:$($env:TUTOR_APP_PASSWORD)@127.0.0.1:${DbPort}/tutor_test?schema=public&connection_limit=5&pool_timeout=2&connect_timeout=2"
$env:MIGRATION_DATABASE_URL="postgresql://tutor_migrator:$($env:POSTGRES_PASSWORD)@127.0.0.1:${DbPort}/tutor_test"
$compose=@('compose','-p',$project,'--env-file','infrastructure/.env.example');$started=$false;$ptr=[IntPtr]::Zero;$secure=$null
try{
 if(-not $SkipInstall){Run 'npm.cmd' @('ci');Run 'npm.cmd' @('--prefix','apps/api','ci')}
 Run 'npm.cmd' @('--prefix','apps/api','run','generate');Run 'npm.cmd' @('run','backend:build')
 $started=$true;Run 'docker' ($compose+@('up','-d','--wait','db'));Run 'npm.cmd' @('--prefix','apps/api','run','migrate')
 $env:GUARDIAN_CONTACT_KEY=(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))");if($LASTEXITCODE -ne 0){throw 'Key generation failed'}
 if($TestOnly){
  $env:APP_ENV='test'
  Run 'node' @('--experimental-strip-types','--test','tests/g156-bot-platform.test.mjs')
  Run 'node' @('--test','apps/api/test/g156-bot-platform.test.cjs')
  Write-Host 'G15.6 BOT PLATFORM SYNTHETIC PASS (mocked provider; DB/worker verified)'
  return
 }
 if($GroupTest){
  $yes=Read-Host 'Type GROUP-CONSENT to confirm a dedicated test group, leader approval and consenting sender'
  if($yes -cne 'GROUP-CONSENT'){throw 'Group consent not confirmed.'}
  $env:G156_CHAT_TYPE='GROUP';$env:G156_GROUP_CONSENT='true'
 }else{$env:G156_CHAT_TYPE='PRIVATE';$env:G156_GROUP_CONSENT='false'}
 # Read token after install/build/migrations. Do not place in command arguments or files.
 $secure=Read-Host 'Zalo Bot Token (hidden; dedicated test bot only)' -AsSecureString
 $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
 $env:G156_BOT_TOKEN=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
 $env:G156_ALLOW_UNVERIFIED_WEBHOOK='false'
 if($AllowUnverifiedWebhook){$env:G156_ALLOW_UNVERIFIED_WEBHOOK='true'}
 $env:G156_BOT_ENABLED='true';$env:G156_BOT_AUTHORIZED='true'
 Run 'node' @('scripts/g156-bot-local.mjs')
}finally{
 foreach($v in @(Get-ChildItem Env: | Where-Object {$_.Name -like 'G156_*'})){Remove-Item ('Env:'+$v.Name) -ErrorAction SilentlyContinue}
 if($ptr -ne [IntPtr]::Zero){[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)}
 if($null -ne $secure){$secure.Dispose()}
 if($started){& docker @compose down -v}
 Remove-Item Env:DATABASE_URL,Env:MIGRATION_DATABASE_URL,Env:POSTGRES_PASSWORD,Env:TUTOR_APP_PASSWORD,Env:GUARDIAN_CONTACT_KEY -ErrorAction SilentlyContinue
}
