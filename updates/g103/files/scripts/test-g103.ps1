# Run in a CHILD PowerShell process: powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test-g103.ps1
# Fresh synthetic database only. Does not edit .env or reuse an existing Docker project.
param([ValidateRange(1024,65535)][int]$DbPort=55448)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
function Run([string]$Exe,[string[]]$Arguments) { & $Exe @Arguments; if ($LASTEXITCODE -ne 0) { throw "$Exe failed with exit code $LASTEXITCODE" } }
$project='tutor-g103-test-'+[guid]::NewGuid().ToString('N').Substring(0,12)
$env:POSTGRES_PASSWORD=[guid]::NewGuid().ToString('N')
$env:TUTOR_APP_PASSWORD=[guid]::NewGuid().ToString('N')
$env:DB_NAME='tutor_test'; $env:DB_PORT=[string]$DbPort
$env:ZALO_WEBHOOK_ENABLED='false'; $env:PUSH_ENABLED='false'; $env:APP_ENV='test'; $env:EXTERNAL_ACTIONS='false'; $env:HOST='127.0.0.1'; $env:DOCS_ENABLED='false'
$env:DATABASE_URL="postgresql://tutor_app:$($env:TUTOR_APP_PASSWORD)@127.0.0.1:${DbPort}/tutor_test?schema=public&connection_limit=5&pool_timeout=2&connect_timeout=2"
$env:MIGRATION_DATABASE_URL="postgresql://tutor_migrator:$($env:POSTGRES_PASSWORD)@127.0.0.1:${DbPort}/tutor_test"
$compose=@('compose','-p',$project,'--env-file','infrastructure/.env.example')
$started=$false; $passed=$false
try {
 Run 'npm.cmd' @('ci'); Run 'npm.cmd' @('test'); Run 'node' @('--experimental-strip-types','--disable-warning=ExperimentalWarning','--test','tests/g103-integration.test.mjs')
 if(Test-Path 'apps/api/package-lock.json'){Run 'npm.cmd' @('--prefix','apps/api','ci')}else{Run 'npm.cmd' @('--prefix','apps/api','install')}
 Run 'npm.cmd' @('--prefix','apps/api','run','generate')
 Run 'npm.cmd' @('--prefix','apps/api','run','schema:validate')
 Run 'npm.cmd' @('--prefix','apps/api','run','typecheck')
 Run 'npm.cmd' @('run','backend:build')
 $started=$true
 Run 'docker' ($compose+@('up','-d','--wait','db'))
 Run 'npm.cmd' @('--prefix','apps/api','run','migrate')
 Run 'npm.cmd' @('--prefix','apps/api','run','migrate')
 Run 'npm.cmd' @('run','backend:test')
 $passed=$true
 Write-Host 'G10.1-3 synthetic runtime suite passed. Live provider and mobile gates remain separate.'
} finally {
 if($started){
  if($passed){Run 'docker' ($compose+@('down','-v'))}
  else{ & docker @compose down; Write-Host "Test project $project stopped; synthetic volume retained for diagnosis." }
 }
}
