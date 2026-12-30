# G15.24. Use Windows PowerShell in a local interactive session.
[CmdletBinding()]
param(
 [string]$ManagedRun,
 [ValidateRange(0,4320)][int]$SoakMinutes=0,
 [switch]$PhonePush,[switch]$ForgetPhones,
 [switch]$Demo,[switch]$PersonalQR,[switch]$RememberSession,
 [switch]$SkipInstall,[switch]$TestOnly,[switch]$Backup,[switch]$Status,
 [string]$Verify,[string]$Restore,[switch]$Rollback,[switch]$ResetPassword,[switch]$ShowRecoveryKey,
 [ValidateRange(1024,65535)][int]$DbPort=55482,
 [ValidateRange(1024,65535)][int]$WebPort=3088
)
$ErrorActionPreference='Stop'
if($env:OS -ne 'Windows_NT'){throw 'Use Windows PowerShell on the account owner computer.'}
if($SoakMinutes -and -not $TestOnly){throw 'SoakMinutes requires -TestOnly.'}
if($PersonalQR -and $Demo){throw 'Choose Demo or PersonalQR.'}
if($PersonalQR -and $TestOnly){throw 'TestOnly always uses disposable Demo data.'}
if($DbPort -eq $WebPort){throw 'Choose two different ports.'}
if($DbPort -in @(3188,3189) -or $WebPort -in @(3188,3189)){throw '3188 and 3189 are reserved for the private phone service.'}
$mode=if($PersonalQR){'PERSONAL'}else{'DEMO'}
$actions=@()
if($TestOnly){$actions+='test'}
if($ForgetPhones){$actions+='forgetphone'}
if($Backup){$actions+='backup'}
if($Status){$actions+='status'}
if($Verify){$actions+='verify'}
if($Restore){$actions+='restore'}
if($Rollback){$actions+='rollback'}
if($ResetPassword){$actions+='reset'}
if($ShowRecoveryKey){$actions+='key'}
if($actions.Count -gt 1){throw 'Select one operation only.'}
$action=if($actions.Count){$actions[0]}else{'start'}
if($RememberSession -and (-not $PersonalQR -or $action -ne 'start')){throw 'RememberSession is only for starting PersonalQR.'}
$file=$null
$phoneOrigin=$null
if($PhonePush){
 if($action -ne 'start'){throw 'Use -PhonePush only to start Demo or PersonalQR.'}
 $phonePort=if($PersonalQR){3189}else{3188}
 $httpsPort=if($PersonalQR){9443}else{8443}
 $ts=Get-Command tailscale.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
 if(-not $ts){throw 'Install Tailscale and reopen PowerShell before using -PhonePush.'}
 $state=(& $ts.Source status --json | Out-String | ConvertFrom-Json)
 if($LASTEXITCODE -ne 0 -or $state.BackendState -ne 'Running' -or -not $state.Self.DNSName){throw 'Connect Tailscale on this PC first.'}
 $dns=$state.Self.DNSName.TrimEnd('.').ToLowerInvariant()
 if($dns -notmatch '^[a-z0-9][a-z0-9-]{0,62}\.[a-z0-9][a-z0-9-]{0,62}\.ts\.net$'){throw 'Enable Tailscale MagicDNS with a ts.net name.'}
 $phoneOrigin="https://$($dns):$httpsPort"
 $state=$null
 Write-Host "Phone only: $phoneOrigin/ -> http://127.0.0.1:$phonePort"
 Write-Host 'Check tailscale serve status before adding this private route. Never forward Dashboard or database ports.'
}
if($Restore -or $Verify){
 $path=if($Restore){$Restore}else{$Verify}
 $file=(Get-Item -LiteralPath $path -ErrorAction Stop).FullName
 if(-not (Test-Path -LiteralPath $file -PathType Leaf)){throw 'Select one backup file.'}
}
function Invoke-G158Tool([string]$Exe,[string[]]$Arguments){
 & $Exe @Arguments
 if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}
}
function Read-G158PrivateText([string]$Prompt){
 $secure=Read-Host -Prompt $Prompt -AsSecureString
 $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
 try{return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)}
 finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr);$secure.Dispose()}
}
$root=Join-Path $env:LOCALAPPDATA "AutoTutor\G158\$mode"
[void][IO.Directory]::CreateDirectory($root)
$guard=$null
$secret=$null
$encoded=$null
Push-Location (Split-Path $PSScriptRoot -Parent)
try{
 $lockName=if($TestOnly){'test.lock'}else{'profile.lock'}
 try{$guard=[IO.File]::Open((Join-Path $root $lockName),'OpenOrCreate','ReadWrite','None')}
 catch{throw 'Profile in use. Stop it with Ctrl+C first or use the Dashboard backup button.'}
 $nodeVersion=(& node -p 'process.versions.node')
 if($LASTEXITCODE -ne 0 -or $nodeVersion -notmatch '^22\.(\d+)\.' -or [int]$Matches[1] -lt 13){throw 'Use Node 22.x from 22.13.'}
 $exists=Test-Path -LiteralPath (Join-Path $root 'profile.bin') -PathType Leaf
 if($ManagedRun){
  if(-not ($exists -and $action -eq 'start' -and $SkipInstall -and $PersonalQR -and $RememberSession -and $PhonePush -and $ManagedRun -cmatch '^[a-f0-9]{32}$')){throw 'Initialize PersonalQR interactively before managed launch.'}
  foreach($dep in @('api\node_modules\prisma','phone-pwa\node_modules\web-push','zalo-personal\node_modules\zca-js')){
   if(-not (Test-Path -LiteralPath ".\apps\$dep\package.json")){throw 'Install dependencies interactively first.'}
  }
 }
 Write-Host "G15.24 / $mode / $action (G15.8 storage)"
 if($action -eq 'start' -and $PersonalQR){
  Write-Warning 'Unofficial Zalo client. Account restrictions are possible. Only process authorized groups. Keep QR, sessions and recovery keys private.'
 }
 if($action -notin @('status','key','verify','forgetphone')){
  if(-not $SkipInstall -or -not (Test-Path '.\apps\api\node_modules\prisma\package.json')){
   Invoke-G158Tool 'npm.cmd' @('ci')
   Invoke-G158Tool 'npm.cmd' @('--prefix','apps/api','ci')
  }
  if(($action -eq 'start' -and $PersonalQR) -or $TestOnly){
   if(-not $SkipInstall -or -not (Test-Path '.\apps\zalo-personal\node_modules\zca-js\package.json')){
    Invoke-G158Tool 'npm.cmd' @('--prefix','apps/zalo-personal','ci','--ignore-scripts','--no-fund','--no-audit')
   }
   Invoke-G158Tool 'node' @('apps/zalo-personal/check.mjs')
  }
  if($action -eq 'start' -or $TestOnly){
   $needsOcr=$false
   foreach($package in @('tesseract.js','tesseract.js-core','@tesseract.js-data\vie','pngjs','jpeg-js')){
    if(-not (Test-Path -LiteralPath ".\apps\local-ocr\node_modules\$package\package.json" -PathType Leaf)){$needsOcr=$true}
   }
   if(-not $SkipInstall -or $needsOcr){
    if($ManagedRun){throw 'Start interactively to install the local OCR dependencies first.'}
    Write-Host 'Installing the local OCR model and runtime from package-lock.json'
    Invoke-G158Tool 'npm.cmd' @('--prefix','apps/local-ocr','ci','--ignore-scripts','--no-fund','--no-audit')
   }
  }
  if($PhonePush -or $TestOnly){
   if(-not $SkipInstall -or -not (Test-Path '.\apps\phone-pwa\node_modules\web-push\package.json')){
    Invoke-G158Tool 'npm.cmd' @('--prefix','apps/phone-pwa','ci','--ignore-scripts','--no-audit','--no-fund')
   }
  }
  Invoke-G158Tool 'npm.cmd' @('--prefix','apps/api','run','generate')
  Invoke-G158Tool 'npm.cmd' @('run','backend:build')
  if($TestOnly){
   Invoke-G158Tool 'node' @('--experimental-strip-types','--test','tests/g157-personal.test.mjs','tests/g158-persistence.test.mjs','tests/g159-analysis.test.mjs','tests/g1510-advanced.test.mjs','tests/g1511-phone.test.mjs','tests/g1512-automation.test.mjs','tests/g1513-mobile.test.mjs','tests/g1514-local-ai.test.mjs','tests/g1515-ocr.test.mjs','tests/g1516-quick.test.mjs','tests/g1517-directory.test.mjs','tests/g1518-outcomes.test.mjs','tests/g1519-road.test.mjs','tests/g1520-optimizer.test.mjs','tests/g1521-safety.test.mjs','tests/g1522-analytics.test.mjs','tests/g1523-performance.test.mjs','tests/g1524-recovery.test.mjs')
  }
 }
 if(($action -eq 'start' -and -not $exists) -or $action -eq 'reset'){
  Write-Host 'Local Dashboard login: owner@autotutor.local. Choose a NEW password, not a Zalo password.'
  $secret=Read-G158PrivateText 'New Dashboard password (12-128 characters)'
  if($secret.Length -lt 12 -or $secret.Length -gt 128){throw 'Use 12-128 characters.'}
  if(-not [string]::Equals($secret,(Read-G158PrivateText 'Repeat Dashboard password'),[StringComparison]::Ordinal)){throw 'Passwords differ.'}
 }elseif($action -eq 'restore' -and -not $exists){
  $secret=Read-G158PrivateText 'Private 64-character recovery key for this backup'
  if($secret -notmatch '^[a-f0-9]{64}$'){throw 'Invalid recovery key format.'}
 }
 $remember=if($RememberSession){'yes'}else{'no'}
 $selectedPort=if($PSBoundParameters.ContainsKey('DbPort')){[string]$DbPort}else{'auto'}
 $params158=@('scripts/g158/cli.mjs',$mode,$action,$selectedPort,[string]$WebPort,$remember)
 if($SoakMinutes){$params158+=[string]$SoakMinutes}
 if($file){$params158+=$file}
 if($phoneOrigin){$params158+=$phoneOrigin}
 if($ManagedRun){$params158[0]='scripts/g158/supervisor.mjs';$params158+=$ManagedRun;$params158+=$ts.Source}
 if($null -ne $secret){
  # ASCII transport over stdin only. Never pass secrets as argv, files or environment variables.
  $encoded=[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($secret))
  $secret=$null
  $encoded | & node @params158
  if($LASTEXITCODE -ne 0){throw "G15.8 failed ($LASTEXITCODE)"}
 }else{Invoke-G158Tool 'node' $params158}
}finally{
 $secret=$null
 $encoded=$null
 if($guard){$guard.Dispose()}
 Pop-Location
}
