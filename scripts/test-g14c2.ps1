# Run from a child PowerShell process. Fresh isolated synthetic DB only.
param([switch]$LaunchDemo,[switch]$SkipDatabase,[ValidateRange(1024,65535)][int]$DbPort=55476,[ValidateRange(1024,65535)][int]$WebPort=3083)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
function Run([string]$Exe,[string[]]$Arguments){& $Exe @Arguments;if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}}
Run 'node' @('--test','tests/g14c-web.test.mjs','tests/g14c2-web.test.mjs','scripts/install-g14c2.test.mjs')
if($SkipDatabase){if($LaunchDemo){throw 'LaunchDemo needs a database'};return}
if($DbPort -eq $WebPort){throw 'Distinct ports required'}
foreach($p in @($DbPort,$WebPort)){if(Get-NetTCPConnection -State Listen -LocalPort $p -ErrorAction SilentlyContinue){throw "Port $p already in use"}}
if(-not(Test-Path 'apps/api/package-lock.json')){throw 'Restore verified API lockfile before running'}
$dirs=@(Get-ChildItem 'apps/api/prisma/migrations' -Directory|Sort-Object Name)
if(-not (($dirs.Count -eq 16 -and $dirs[-1].Name -eq '20261210150000_billing_sandbox') -or ($dirs.Count -eq 17 -and $dirs[-1].Name -eq '20261217150000_oa_direct'))){throw 'G14B1/G14B2 baseline required'}
$project='tutor-g14c2-test-'+[guid]::NewGuid().ToString('N').Substring(0,12)
$env:POSTGRES_PASSWORD=[guid]::NewGuid().ToString('N');$env:TUTOR_APP_PASSWORD=[guid]::NewGuid().ToString('N');$env:DB_NAME='tutor_test';$env:DB_PORT=[string]$DbPort
$env:APP_ENV='test';$env:EXTERNAL_ACTIONS='false';$env:ZALO_WEBHOOK_ENABLED='false';$env:PUSH_ENABLED='false';$env:HOST='127.0.0.1';$env:DOCS_ENABLED='false';$env:G14C_WEB_PORT=[string]$WebPort;$env:G14C_DISPOSABLE='true'
$env:DATABASE_URL="postgresql://tutor_app:$($env:TUTOR_APP_PASSWORD)@127.0.0.1:${DbPort}/tutor_test?schema=public&connection_limit=5&pool_timeout=2&connect_timeout=2"
$env:MIGRATION_DATABASE_URL="postgresql://tutor_migrator:$($env:POSTGRES_PASSWORD)@127.0.0.1:${DbPort}/tutor_test"
$env:GUARDIAN_CONTACT_KEY=(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
if($LASTEXITCODE -ne 0){throw 'Key generation failed'}
$compose=@('compose','-p',$project,'--env-file','infrastructure/.env.example');$started=$false;$passed=$false
try{
 Run 'npm.cmd' @('--prefix','apps/api','ci');Run 'npm.cmd' @('--prefix','apps/api','run','generate');Run 'npm.cmd' @('--prefix','apps/api','run','schema:validate');Run 'npm.cmd' @('run','backend:build')
 $started=$true;Run 'docker' ($compose+@('up','-d','--wait','db'));Run 'npm.cmd' @('--prefix','apps/api','run','migrate')
 $args2=@('scripts/g14c2-demo.mjs');if($LaunchDemo){$args2+='--demo'};Run 'node' $args2;$passed=$true
}finally{if($started){if($passed){Run 'docker' ($compose+@('down','-v'))}else{& docker @compose down;Write-Host "Synthetic test project $project stopped; volume retained."}};Remove-Item Env:DATABASE_URL,Env:MIGRATION_DATABASE_URL,Env:POSTGRES_PASSWORD,Env:TUTOR_APP_PASSWORD,Env:GUARDIAN_CONTACT_KEY,Env:G14C_DISPOSABLE -ErrorAction SilentlyContinue}
