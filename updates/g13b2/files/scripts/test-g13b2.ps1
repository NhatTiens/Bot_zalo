# Full G13B.2 synthetic suite. Run in child PowerShell. Never migrates existing DB.
param([switch]$LaunchDemo,[switch]$SkipBackend,[ValidateRange(1024,65535)][int]$BackendDbPort=55464,[ValidateRange(1024,65535)][int]$AdminDbPort=55466,[ValidateRange(1024,65535)][int]$AdminPort=3081)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
function Run([string]$Exe,[string[]]$Arguments){& $Exe @Arguments;if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}}
if($BackendDbPort -eq $AdminDbPort){throw 'Choose distinct test DB ports'}
if(-not $SkipBackend){Run 'powershell' @('-NoProfile','-ExecutionPolicy','Bypass','-File','scripts/test-g103.ps1','-DbPort',[string]$BackendDbPort)}else{Write-Host 'Backend suite skipped; only use after full G13B.2 backend PASS.'}
$adminArgs=@('-NoProfile','-ExecutionPolicy','Bypass','-File','scripts/test-g13b.ps1','-DbPort',[string]$AdminDbPort,'-AdminPort',[string]$AdminPort)
if($LaunchDemo){$adminArgs+= '-LaunchDemo'}
Run 'powershell' $adminArgs
Write-Host 'G13B.2 selected local checks PASS. Real deployment, network sends and device E2E remain separate.'
