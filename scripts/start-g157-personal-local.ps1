# Local owner only. Windows PowerShell, Docker Desktop, Node 22.
[CmdletBinding(DefaultParameterSetName='Demo')]
param(
 [Parameter(ParameterSetName='Test',Mandatory=$true)][switch]$TestOnly,
 [Parameter(ParameterSetName='Demo')][switch]$Demo,
 [Parameter(ParameterSetName='Personal',Mandatory=$true)][switch]$PersonalQR,
 [Parameter(ParameterSetName='Personal')][switch]$RememberSession,
 [switch]$SkipInstall,
 [ValidateRange(1024,65535)][int]$DbPort=55481,
 [ValidateRange(1024,65535)][int]$WebPort=3087
)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
if($PersonalQR){
 Write-Warning 'Unofficial Zalo client. Account restrictions are possible. Use your own account and authorized groups only. Never share QR, login or session files.'
 if($RememberSession){Write-Host 'Saving this session with Windows DPAPI CurrentUser.'}
}
if($DbPort -eq $WebPort){throw 'Use distinct ports.'}
foreach($p in @($DbPort,$WebPort)){if(Get-NetTCPConnection -State Listen -LocalPort $p -ErrorAction SilentlyContinue){throw "Port $p is already in use"}}
if(Test-Path Env:G156_BOT_TOKEN){throw 'Remove inherited G156_BOT_TOKEN first. Never use a token from an unrelated bot.'}
function Invoke-G157Tool([string]$Exe,[string[]]$Arguments){& $Exe @Arguments;if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}}
$nodeVersion=(& node -p 'process.versions.node')
if($LASTEXITCODE -ne 0 -or $nodeVersion -notmatch '^22\.(\d+)\.' -or [int]$Matches[1] -lt 13){throw 'Node.js 22.13+ (22.x) required.'}
$project='tutor-g157-local-'+[guid]::NewGuid().ToString('N').Substring(0,12)
$env:DB_NAME='tutor_test';$env:DB_PORT=[string]$DbPort;$env:POSTGRES_PASSWORD=[guid]::NewGuid().ToString('N');$env:TUTOR_APP_PASSWORD=[guid]::NewGuid().ToString('N')
$env:APP_ENV='development';$env:EXTERNAL_ACTIONS='false';$env:HOST='127.0.0.1';$env:DOCS_ENABLED='false';$env:ZALO_WEBHOOK_ENABLED='false';$env:G15_GMF_AUTHORIZED='false';$env:PUSH_ENABLED='false';$env:G154_STAGING='false';$env:G15_PILOT_DISPOSABLE='false';$env:G153_DISPOSABLE='false';$env:G155_LOCAL_DISPOSABLE='false';$env:G156_LOCAL_DISPOSABLE='false';$env:G157_LOCAL_DISPOSABLE='true';$env:G157_WEB_PORT=[string]$WebPort
$env:ZALO_OA_DIRECT_ENABLED='false';$env:G155_OA_DIRECT_AUTHORIZED='false';$env:G156_BOT_ENABLED='false';$env:G156_BOT_AUTHORIZED='false'
$env:DATABASE_URL="postgresql://tutor_app:$($env:TUTOR_APP_PASSWORD)@127.0.0.1:${DbPort}/tutor_test?schema=public&connection_limit=5&pool_timeout=2&connect_timeout=2"
$env:MIGRATION_DATABASE_URL="postgresql://tutor_migrator:$($env:POSTGRES_PASSWORD)@127.0.0.1:${DbPort}/tutor_test"
$env:G157_MODE=if($PersonalQR){'PERSONAL'}else{'DEMO'}
$env:G157_REMEMBER=if($PersonalQR -and $RememberSession){'true'}else{'false'}
$compose=@('compose','-p',$project,'--env-file','infrastructure/.env.example')
$started=$false
try{
 if(-not $SkipInstall){Invoke-G157Tool 'npm.cmd' @('ci');Invoke-G157Tool 'npm.cmd' @('--prefix','apps/api','ci')}
 if(-not $SkipInstall -or -not (Test-Path '.\apps\zalo-personal\node_modules\zca-js\package.json')){
  Invoke-G157Tool 'npm.cmd' @('--prefix','apps/zalo-personal','ci','--ignore-scripts','--no-fund','--no-audit')
 }
 Invoke-G157Tool 'node' @('apps/zalo-personal/check.mjs')
 Invoke-G157Tool 'npm.cmd' @('--prefix','apps/api','run','generate');Invoke-G157Tool 'npm.cmd' @('run','backend:build')
 $started=$true;Invoke-G157Tool 'docker' ($compose+@('up','-d','--wait','db'));Invoke-G157Tool 'npm.cmd' @('--prefix','apps/api','run','migrate')
 $env:GUARDIAN_CONTACT_KEY=(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))");if($LASTEXITCODE -ne 0){throw 'Key generation failed'}
 if($TestOnly){
  $env:APP_ENV='test'
  Invoke-G157Tool 'node' @('--experimental-strip-types','--test','tests/g157-personal.test.mjs')
  Invoke-G157Tool 'node' @('--test','apps/api/test/g157-personal.test.cjs')
  Write-Host 'G15.7 SYNTHETIC PASS (no live login)'
  return
 }
 Invoke-G157Tool 'node' @('scripts/g157-personal-local.mjs')
}finally{
 if($started){& docker @compose down -v}
 foreach($v in @(Get-ChildItem Env: | Where-Object {$_.Name -like 'G157_*'})){Remove-Item ('Env:'+$v.Name) -ErrorAction SilentlyContinue}
 Remove-Item Env:DATABASE_URL,Env:MIGRATION_DATABASE_URL,Env:POSTGRES_PASSWORD,Env:TUTOR_APP_PASSWORD,Env:GUARDIAN_CONTACT_KEY -ErrorAction SilentlyContinue
}
