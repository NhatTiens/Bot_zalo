# Synthetic Android emulator backend. Run from a child PowerShell process; never uses tutor_dev.
param([ValidateRange(1024,65535)][int]$DbPort=55441,[ValidateRange(1024,65535)][int]$ApiPort=3000)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
function Run([string]$Exe,[string[]]$Arguments){& $Exe @Arguments;if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}}
if($DbPort -eq $ApiPort){throw 'DB and API ports must differ'}
foreach($p in @($DbPort,$ApiPort)){if(Get-NetTCPConnection -State Listen -LocalPort $p -ErrorAction SilentlyContinue){throw "Port $p is in use. Choose another port."}}
$project='tutor-g11-mobile-'+[guid]::NewGuid().ToString('N').Substring(0,12)
$env:POSTGRES_PASSWORD=[guid]::NewGuid().ToString('N');$env:TUTOR_APP_PASSWORD=[guid]::NewGuid().ToString('N')
$env:DB_NAME='tutor_test';$env:DB_PORT=[string]$DbPort
$env:ZALO_WEBHOOK_ENABLED='false';$env:PUSH_ENABLED='false';$env:APP_ENV='test';$env:EXTERNAL_ACTIONS='false';$env:HOST='127.0.0.1';$env:PORT=[string]$ApiPort;$env:DOCS_ENABLED='false'
$env:DATABASE_URL="postgresql://tutor_app:$($env:TUTOR_APP_PASSWORD)@127.0.0.1:${DbPort}/tutor_test?schema=public&connection_limit=5&pool_timeout=2&connect_timeout=2"
$env:MIGRATION_DATABASE_URL="postgresql://tutor_migrator:$($env:POSTGRES_PASSWORD)@127.0.0.1:${DbPort}/tutor_test"
$env:GUARDIAN_CONTACT_KEY=(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
if($LASTEXITCODE -ne 0){throw 'Key generation failed'}
$compose=@('compose','-p',$project,'--env-file','infrastructure/.env.example')
$started=$false
try{
 if(Test-Path 'apps/api/package-lock.json'){Run 'npm.cmd' @('--prefix','apps/api','ci')}else{Run 'npm.cmd' @('--prefix','apps/api','install')}
 Run 'npm.cmd' @('--prefix','apps/api','run','generate')
 Run 'npm.cmd' @('--prefix','apps/api','run','schema:validate')
 Run 'npm.cmd' @('run','backend:build')
 $started=$true;Run 'docker' ($compose+@('up','-d','--wait','db'))
 Run 'npm.cmd' @('--prefix','apps/api','run','migrate')
 Write-Host "Synthetic backend: http://127.0.0.1:${ApiPort}/health/ready"
 Write-Host "Android emulator API_BASE_URL=http://10.0.2.2:${ApiPort}/api/v1/"
 Write-Host 'Use synthetic accounts only; Ctrl+C ends the backend and removes only this test project.'
 Run 'npm.cmd' @('start')
}finally{
 if($started){ & docker @compose down -v; if($LASTEXITCODE -ne 0){Write-Warning "Cleanup failed. Only remove test project $project after review."} }
}
