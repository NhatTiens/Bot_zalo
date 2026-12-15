# G14A synthetic tests only; no existing database migrations.
param([ValidateRange(1024,65535)][int]$DbPort=55468,[switch]$SkipBackend)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
function Run([string]$Exe,[string[]]$Arguments){& $Exe @Arguments;if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}}
Run 'node' @('--test','scripts/install-g14a.test.mjs')
Run 'node' @('--experimental-strip-types','--disable-warning=ExperimentalWarning','--test','tests/g103-integration.test.mjs','tests/g111-calendar.test.mjs','tests/g12-intermediary.test.mjs','tests/g121-completion.test.mjs','tests/g121b-worker.test.mjs','tests/g13-admin.test.mjs','tests/g13b-control.test.mjs','tests/g13b2-gate.test.mjs','tests/g14-subscription.test.mjs')
if($SkipBackend){Run 'npm.cmd' @('test');Write-Host 'G14A logic-only checks PASS; HTTP/PostgreSQL not run.';return}
if(-not(Test-Path 'apps/api/package-lock.json')){throw 'Restore your verified API lockfile before testing; reference ZIP does not include it.'}
Run 'powershell' @('-NoProfile','-ExecutionPolicy','Bypass','-File','scripts/test-g103.ps1','-DbPort',[string]$DbPort)
Write-Host 'G14A selected synthetic local suite PASS. Admin PostgreSQL repeat, device, live payment and provider gates are separate.'
