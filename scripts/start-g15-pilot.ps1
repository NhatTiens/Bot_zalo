# G15 local internal demo (fresh disposable synthetic DB; never migrates customer's database).
param([switch]$SmokeOnly,[ValidateRange(1024,65535)][int]$DbPort=55478,[ValidateRange(1024,65535)][int]$WebPort=3083)
$ErrorActionPreference='Stop';Set-Location (Split-Path $PSScriptRoot -Parent)
function Run([string]$Exe,[string[]]$Arguments){& $Exe @Arguments;if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}}
if($DbPort -eq $WebPort){throw 'Distinct ports required'}
foreach($p in @($DbPort,$WebPort)){if(Get-NetTCPConnection -State Listen -LocalPort $p -ErrorAction SilentlyContinue){throw "Port $p is already in use"}}
$project='tutor-g15-test-'+[guid]::NewGuid().ToString('N').Substring(0,12)
$env:DB_NAME='tutor_test';$env:DB_PORT=[string]$DbPort;$env:POSTGRES_PASSWORD=[guid]::NewGuid().ToString('N');$env:TUTOR_APP_PASSWORD=[guid]::NewGuid().ToString('N')
$env:APP_ENV='test';$env:EXTERNAL_ACTIONS='false';$env:HOST='127.0.0.1';$env:DOCS_ENABLED='false';$env:ZALO_WEBHOOK_ENABLED='false';$env:G15_GMF_AUTHORIZED='false';$env:PUSH_ENABLED='false';$env:G15_PILOT_DISPOSABLE='true';$env:G15_WEB_PORT=[string]$WebPort
$env:DATABASE_URL="postgresql://tutor_app:$($env:TUTOR_APP_PASSWORD)@127.0.0.1:${DbPort}/tutor_test?schema=public&connection_limit=5&pool_timeout=2&connect_timeout=2"
$env:MIGRATION_DATABASE_URL="postgresql://tutor_migrator:$($env:POSTGRES_PASSWORD)@127.0.0.1:${DbPort}/tutor_test"
$env:GUARDIAN_CONTACT_KEY=(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))");if($LASTEXITCODE -ne 0){throw 'Key generation failed'}
$compose=@('compose','-p',$project,'--env-file','infrastructure/.env.example');$started=$false
try{
 Run 'npm.cmd' @('ci');Run 'npm.cmd' @('--prefix','apps/api','ci');Run 'npm.cmd' @('--prefix','apps/api','run','generate');Run 'npm.cmd' @('run','backend:build')
 $started=$true;Run 'docker' ($compose+@('up','-d','--wait','db'));Run 'npm.cmd' @('--prefix','apps/api','run','migrate')
 Run 'node' @('scripts/g15-pilot-demo.mjs','--smoke');if(-not $SmokeOnly){Run 'node' @('scripts/g15-pilot-demo.mjs','--demo')}
}finally{if($started){& docker @compose down -v};Remove-Item Env:DATABASE_URL,Env:MIGRATION_DATABASE_URL,Env:POSTGRES_PASSWORD,Env:TUTOR_APP_PASSWORD,Env:GUARDIAN_CONTACT_KEY,Env:G15_PILOT_DISPOSABLE -ErrorAction SilentlyContinue}
