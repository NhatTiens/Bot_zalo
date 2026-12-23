param([ValidateRange(1024,65535)][int]$SourcePort=55482,[ValidateRange(1024,65535)][int]$TargetPort=55483,[switch]$SkipInstall)
$ErrorActionPreference='Stop'; Set-Location (Split-Path $PSScriptRoot -Parent)
if($SourcePort -eq $TargetPort){throw 'Distinct ports required'}
foreach($port in @($SourcePort,$TargetPort)){if(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue){throw "Port $port already in use"}}
function Run([string]$Exe,[string[]]$Arguments){& $Exe @Arguments;if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}}
if(-not $env:G154_OPENSSL){
 if(-not (Get-Command openssl -ErrorAction SilentlyContinue)){
  $gitOpenSSL=Join-Path $env:ProgramFiles 'Git\usr\bin\openssl.exe'
  if(Test-Path -LiteralPath $gitOpenSSL){$env:G154_OPENSSL=$gitOpenSSL}else{throw 'Install OpenSSL or specify $env:G154_OPENSSL = the full executable path. Git for Windows commonly includes it.'}
 }
}
if(-not $SkipInstall){Run 'npm.cmd' @('ci');Run 'npm.cmd' @('--prefix','apps/api','ci')}
Run 'npm.cmd' @('--prefix','apps/api','run','generate')
Run 'npm.cmd' @('--prefix','apps/api','run','typecheck')
Run 'npm.cmd' @('--prefix','apps/api','run','build')
Run 'node' @('scripts/test-g1534.mjs',[string]$SourcePort,[string]$TargetPort)
