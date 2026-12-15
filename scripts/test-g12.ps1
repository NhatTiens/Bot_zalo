param([switch]$BuildAndroid,[switch]$SkipBackend,[ValidateRange(1024,65535)][int]$ApiPort=3000,[ValidateRange(1024,65535)][int]$DbPort=55452)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
function Run([string]$Exe,[string[]]$Arguments){& $Exe @Arguments;if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}}
Run 'node' @('--test','scripts/install-g12.test.mjs')
Run 'node' @('--experimental-strip-types','--disable-warning=ExperimentalWarning','--test','tests/g12-intermediary.test.mjs','tests/g111-calendar.test.mjs')
if($SkipBackend){Run 'npm.cmd' @('test');Run 'node' @('--experimental-strip-types','--disable-warning=ExperimentalWarning','--test','tests/g103-integration.test.mjs')}
else{Run 'powershell' @('-NoProfile','-ExecutionPolicy','Bypass','-File','scripts/test-g103.ps1','-DbPort',[string]$DbPort)}
Push-Location apps/mobile
try{
 Run 'flutter' @('--version');Run 'flutter' @('pub','get');Run 'flutter' @('analyze','--fatal-infos');Run 'flutter' @('test')
 if($BuildAndroid){Run 'flutter' @('build','apk','--debug',"--dart-define=API_BASE_URL=http://10.0.2.2:${ApiPort}/api/v1/")}
 Write-Host 'G12 local suite passed. Real API/device, Zalo and Firebase gates remain separate.'
}finally{Pop-Location}
