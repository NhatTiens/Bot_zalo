param([switch]$BuildAndroid,[switch]$BackendRegression,[ValidateRange(1024,65535)][int]$ApiPort=3000)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
function Run([string]$Exe,[string[]]$Arguments){& $Exe @Arguments;if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}}
Run 'node' @('--test','scripts/install-g11.test.mjs')
Run 'npm.cmd' @('test')
Run 'node' @('--experimental-strip-types','--disable-warning=ExperimentalWarning','--test','tests/g103-integration.test.mjs')
if($BackendRegression){Run 'powershell' @('-NoProfile','-ExecutionPolicy','Bypass','-File','scripts/test-g103.ps1')}
Push-Location apps/mobile
try{
 Run 'flutter' @('--version')
 Run 'flutter' @('pub','get')
 Run 'flutter' @('analyze','--no-fatal-infos')
 Run 'flutter' @('test')
 if($BuildAndroid){Run 'flutter' @('build','apk','--debug',"--dart-define=API_BASE_URL=http://10.0.2.2:${ApiPort}/api/v1/")}
 Write-Host 'G11 local Flutter checks PASS; native device, real API, Zalo and Firebase gates are separate.'
}finally{Pop-Location}
