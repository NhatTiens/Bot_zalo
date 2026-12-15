# Dedicated synthetic Docker DB; never reuses the user's normal database.
param([ValidateRange(1024,65535)][int]$DbPort=55478)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
function Run([string]$Exe,[string[]]$Arguments){& $Exe @Arguments;if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}}
Run 'node' @('--test','tests/g15-connection.test.mjs')
if(Get-NetTCPConnection -State Listen -LocalPort $DbPort -ErrorAction SilentlyContinue){throw 'Test port already in use'}
if(-not(Test-Path 'apps/api/package-lock.json')){throw 'Restore verified API lockfile first'}
$dirs=@(Get-ChildItem 'apps/api/prisma/migrations' -Directory|Sort-Object Name)
if($dirs.Count -ne 16 -or $dirs[-1].Name -ne '20261210150000_billing_sandbox'){throw 'Expected 16-migration G14B1+ baseline'}
$project='tutor-g151-test-'+[guid]::NewGuid().ToString('N').Substring(0,12)
$env:POSTGRES_PASSWORD=[guid]::NewGuid().ToString('N');$env:TUTOR_APP_PASSWORD=[guid]::NewGuid().ToString('N');$env:DB_NAME='tutor_test';$env:DB_PORT=[string]$DbPort
$env:APP_ENV='test';$env:EXTERNAL_ACTIONS='false';$env:ZALO_WEBHOOK_ENABLED='false';$env:PUSH_ENABLED='false';$env:HOST='127.0.0.1';$env:DOCS_ENABLED='false';$env:G151_DISPOSABLE='true'
$env:DATABASE_URL="postgresql://tutor_app:$($env:TUTOR_APP_PASSWORD)@127.0.0.1:${DbPort}/tutor_test?schema=public&connection_limit=5&pool_timeout=2&connect_timeout=2"
$env:MIGRATION_DATABASE_URL="postgresql://tutor_migrator:$($env:POSTGRES_PASSWORD)@127.0.0.1:${DbPort}/tutor_test"
$env:GUARDIAN_CONTACT_KEY=(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
if($LASTEXITCODE -ne 0){throw 'Key generation failed'}
$compose=@('compose','-p',$project,'--env-file','infrastructure/.env.example');$started=$false;$passed=$false
try{
 Run 'npm.cmd' @('--prefix','apps/api','ci');Run 'npm.cmd' @('--prefix','apps/api','run','generate');Run 'npm.cmd' @('--prefix','apps/api','run','schema:validate');Run 'npm.cmd' @('run','backend:build')
 $started=$true;Run 'docker' ($compose+@('up','-d','--wait','db'));Run 'npm.cmd' @('--prefix','apps/api','run','migrate')
 Run 'node' @('scripts/g15-connection-db.mjs');$passed=$true
}finally{if($started){if($passed){Run 'docker' ($compose+@('down','-v'))}else{& docker @compose down;Write-Host "Synthetic project $project stopped; volume retained."}}}
