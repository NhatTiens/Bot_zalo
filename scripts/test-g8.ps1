# Run in a child PowerShell. Existing G7 database and .env files remain untouched.
param([switch]$BuildAndroid,[switch]$BackendRegression)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
function Run([string]$Exe,[string[]]$Arguments){& $Exe @Arguments;if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}}
Run 'npm.cmd' @('ci')
Run 'npm.cmd' @('test')
if($BackendRegression){Run 'powershell' @('-NoProfile','-ExecutionPolicy','Bypass','-File','scripts/test-g7.ps1','-DbPort','55440')}
Run 'flutter' @('--version')
Run 'node' @('scripts/init-mobile.mjs')
Push-Location apps/mobile
try{
 Run 'flutter' @('pub','get')
 Run 'flutter' @('analyze','--no-fatal-infos')
 Run 'flutter' @('test')
 if($BuildAndroid){Run 'flutter' @('build','apk','--debug','--dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1/')}
 Write-Host 'G8 FLUTTER CHECKS PASS (unit/widget; native smoke and live backend are separate).'
} finally {Pop-Location}
