param([switch]$BuildAndroid,[switch]$SkipBackend,[ValidateRange(1024,65535)][int]$ApiPort=3000,[ValidateRange(1024,65535)][int]$DbPort=55456,[ValidateRange(1024,65535)][int]$UpgradePort=55458)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
function Run([string]$Exe,[string[]]$Arguments){& $Exe @Arguments;if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}}
Run 'node' @('--test','scripts/install-g121b.test.mjs')
Run 'node' @('--experimental-strip-types','--disable-warning=ExperimentalWarning','--test','tests/g12-intermediary.test.mjs','tests/g111-calendar.test.mjs','tests/g121-completion.test.mjs','tests/g121b-worker.test.mjs')
if($SkipBackend){Run 'npm.cmd' @('test');Run 'node' @('--experimental-strip-types','--disable-warning=ExperimentalWarning','--test','tests/g103-integration.test.mjs')}
else{Run 'powershell' @('-NoProfile','-ExecutionPolicy','Bypass','-File','scripts/test-g103.ps1','-DbPort',[string]$DbPort);Run 'powershell' @('-NoProfile','-ExecutionPolicy','Bypass','-File','scripts/test-g121-upgrade.ps1','-DbPort',[string]$UpgradePort)}
Push-Location apps/mobile
try{Run 'flutter' @('--version');Run 'flutter' @('pub','get');Run 'flutter' @('analyze','--fatal-infos');Run 'flutter' @('test');if($BuildAndroid){Run 'flutter' @('build','apk','--debug',"--dart-define=API_BASE_URL=http://10.0.2.2:${ApiPort}/api/v1/")};Write-Host 'G12.1B local suite passed for selected checks. Device E2E, background process, Zalo/Firebase and native CV files remain separate.'}finally{Pop-Location}
