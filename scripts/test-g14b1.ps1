# Synthetic databases only. Does not migrate any existing database.
param([ValidateRange(1024,65535)][int]$DbPort=55470,[switch]$SkipBackend,[switch]$BuildAndroid)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
function Run([string]$Exe,[string[]]$Arguments){& $Exe @Arguments;if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}}
Run 'node' @('--test','scripts/install-g14b1.test.mjs')
Run 'node' @('--experimental-strip-types','--disable-warning=ExperimentalWarning','--test','tests/g103-integration.test.mjs','tests/g111-calendar.test.mjs','tests/g12-intermediary.test.mjs','tests/g121-completion.test.mjs','tests/g121b-worker.test.mjs','tests/g13-admin.test.mjs','tests/g13b-control.test.mjs','tests/g13b2-gate.test.mjs','tests/g14-subscription.test.mjs','tests/g14b-billing.test.mjs')
if($SkipBackend){Run 'npm.cmd' @('test')}else{if(-not(Test-Path 'apps/api/package-lock.json')){throw 'Restore verified API lockfile before testing.'};Run 'powershell' @('-NoProfile','-ExecutionPolicy','Bypass','-File','scripts/test-g103.ps1','-DbPort',[string]$DbPort)}
Push-Location apps/mobile
try{Run 'flutter' @('pub','get');Run 'flutter' @('analyze','--fatal-infos');Run 'flutter' @('test');if($BuildAndroid){Run 'flutter' @('build','apk','--debug')}}finally{Pop-Location}
Write-Host 'G14B1 selected local suite PASS; live payment, provider, device and Admin PostgreSQL repeats remain separate.'
