# Fresh isolated temporary database, loopback only. Requires Docker Desktop + Node 22 + npm.
param([switch]$ConsentTestOnly,[switch]$TestOnly,[ValidateRange(1024,65535)][int]$DbPort=55479,[ValidateRange(1024,65535)][int]$WebPort=3085)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
if (-not $ConsentTestOnly -and -not $TestOnly) {throw 'Confirm the OA, app, single dedicated test user and data disposal with -ConsentTestOnly.'}
if ($DbPort -eq $WebPort) {throw 'Use distinct ports.'}
foreach($p in @($DbPort,$WebPort)){if(Get-NetTCPConnection -State Listen -LocalPort $p -ErrorAction SilentlyContinue){throw "Port $p is already in use"}}
if(-not $TestOnly){
$appId=Read-Host 'Zalo Developer App ID'
$oaId=Read-Host 'Official Account ID'
$userId=Read-Host 'Test OA user ID OR TAG:G155-TEST-TUTOR (assign unique tag in OA Manager first)'
if($appId -notmatch '^\d{1,25}$' -or $oaId -notmatch '^\d{1,25}$' -or ($userId -notmatch '^[1-9]\d{0,24}$' -and $userId -notmatch '^TAG:G155-TEST-[A-Za-z0-9_-]{1,40}$')){throw 'Use decimal IDs or the dedicated TAG:G155-TEST-...; not phone number or display name.'}
}
if(Test-Path Env:ZALO_DIRECT_ACCESS_TOKEN){throw 'Remove the existing ZALO_DIRECT_ACCESS_TOKEN from this shell before running.'}
function Run([string]$Exe,[string[]]$Arguments){& $Exe @Arguments;if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}}
$project='tutor-g155-local-'+[guid]::NewGuid().ToString('N').Substring(0,12)
$env:DB_NAME='tutor_test';$env:DB_PORT=[string]$DbPort;$env:POSTGRES_PASSWORD=[guid]::NewGuid().ToString('N');$env:TUTOR_APP_PASSWORD=[guid]::NewGuid().ToString('N')
$env:APP_ENV='development';$env:EXTERNAL_ACTIONS='false';$env:HOST='127.0.0.1';$env:DOCS_ENABLED='false';$env:ZALO_WEBHOOK_ENABLED='false';$env:G15_GMF_AUTHORIZED='false';$env:PUSH_ENABLED='false';$env:G154_STAGING='false';$env:G15_PILOT_DISPOSABLE='false';$env:G153_DISPOSABLE='false';$env:G155_LOCAL_DISPOSABLE='true';$env:G155_WEB_PORT=[string]$WebPort
$env:DATABASE_URL="postgresql://tutor_app:$($env:TUTOR_APP_PASSWORD)@127.0.0.1:${DbPort}/tutor_test?schema=public&connection_limit=5&pool_timeout=2&connect_timeout=2"
$env:MIGRATION_DATABASE_URL="postgresql://tutor_migrator:$($env:POSTGRES_PASSWORD)@127.0.0.1:${DbPort}/tutor_test"
$compose=@('compose','-p',$project,'--env-file','infrastructure/.env.example');$started=$false;$ptr=[IntPtr]::Zero;$secure=$null
try{
 $env:ZALO_OA_DIRECT_ENABLED='false';$env:G155_OA_DIRECT_AUTHORIZED='false'
 Run 'npm.cmd' @('ci');Run 'npm.cmd' @('--prefix','apps/api','ci');Run 'npm.cmd' @('--prefix','apps/api','run','generate');Run 'npm.cmd' @('run','backend:build')
 $started=$true;Run 'docker' ($compose+@('up','-d','--wait','db'));Run 'npm.cmd' @('--prefix','apps/api','run','migrate')
 $env:GUARDIAN_CONTACT_KEY=(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))");if($LASTEXITCODE -ne 0){throw 'Key generation failed'}
 if($TestOnly){
  Run 'node' @('--experimental-strip-types','--test','tests/g155-oa-direct.test.mjs')
  $env:APP_ENV='test'
  Run 'node' @('--test','apps/api/test/g155-oa-direct.test.cjs')
  Write-Host 'G15.5 OA DIRECT SYNTHETIC PASS (no live provider)'
  return
 }

 # Prompt only AFTER package/build/migration commands; never put token in command line or .env.
 $secure=Read-Host 'OA Access Token (hidden; use only on a trusted PC)' -AsSecureString
 $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
 $env:ZALO_DIRECT_ACCESS_TOKEN=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
 $env:ZALO_DIRECT_APP_ID=$appId;$env:ZALO_DIRECT_OA_ID=$oaId
 if($userId.StartsWith('TAG:')){$env:G155_TEST_USER_TAG=$userId.Substring(4);Remove-Item Env:ZALO_DIRECT_ALLOWED_SENDERS -ErrorAction SilentlyContinue}else{$env:ZALO_DIRECT_ALLOWED_SENDERS=$userId;Remove-Item Env:G155_TEST_USER_TAG -ErrorAction SilentlyContinue}
 $env:ZALO_DIRECT_MODE='LOCAL_POLL';$env:ZALO_OA_DIRECT_ENABLED='true';$env:G155_OA_DIRECT_AUTHORIZED='true'
 Run 'node' @('scripts/g155-oa-local.mjs')
}finally{
 Remove-Item Env:ZALO_DIRECT_ACCESS_TOKEN -ErrorAction SilentlyContinue
 if($ptr -ne [IntPtr]::Zero){[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)}
 if($null -ne $secure){$secure.Dispose()}
 $env:ZALO_OA_DIRECT_ENABLED='false';$env:G155_OA_DIRECT_AUTHORIZED='false'
 if($started){& docker @compose down -v}
 Remove-Item Env:DATABASE_URL,Env:MIGRATION_DATABASE_URL,Env:POSTGRES_PASSWORD,Env:TUTOR_APP_PASSWORD,Env:GUARDIAN_CONTACT_KEY,Env:G155_LOCAL_DISPOSABLE,Env:G155_TEST_USER_TAG,Env:ZALO_DIRECT_APP_ID,Env:ZALO_DIRECT_OA_ID,Env:ZALO_DIRECT_ALLOWED_SENDERS,Env:ZALO_DIRECT_MODE -ErrorAction SilentlyContinue
}
