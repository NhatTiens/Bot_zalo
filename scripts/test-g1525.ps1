# Local release verification. Never starts PERSONAL or sends a real message.
[CmdletBinding()]
param(
 [ValidateSet('Quick','Soak','Status','Confirm','Revoke','Finalize')][string]$Action='Status',
 [ValidateRange(1,4320)][int]$Minutes,
 [ValidateSet('S04','S05','S06','S07','S08','S09','S10','S11')][string]$Case,
 [ValidateSet('Pass','Fail')][string]$Result
)
$ErrorActionPreference='Stop'
if($env:OS -ne 'Windows_NT'){throw 'Use your Windows account.'}
if(($Action -eq 'Soak') -ne $PSBoundParameters.ContainsKey('Minutes')){throw 'Use -Minutes 1..4320 with -Action Soak only.'}
if($Action -eq 'Confirm'){
 if(-not ($Case -and $Result)){throw 'Confirm requires -Case and -Result Pass or Fail.'}
}elseif($Case -or $Result){throw 'Use -Case and -Result only with Confirm.'}
$guard=$null
Push-Location -LiteralPath (Split-Path $PSScriptRoot -Parent)
try{
 $v=(& node -p 'process.versions.node')
 if($LASTEXITCODE -ne 0 -or $v -notmatch '^22\.(\d+)\.' -or [int]$Matches[1] -lt 13){throw 'Use Node 22.x from 22.13.'}
 $dir=Join-Path $env:LOCALAPPDATA 'AutoTutor\G1525'
 [void][IO.Directory]::CreateDirectory($dir)
 if($Action -ne 'Status'){
  try{$guard=[IO.File]::Open((Join-Path $dir 'acceptance.lock'),'OpenOrCreate','ReadWrite','None')}
  catch{throw 'A G15.25 review or test is in progress. Use -Action Status.'}
 }
 $command=[Globalization.CultureInfo]::InvariantCulture.TextInfo.ToTitleCase($Action.ToLowerInvariant())
 $params25=@('scripts/g1525/runner.mjs',$command)
 if($Action -eq 'Soak'){$params25+=[string]$Minutes}
 if($Action -eq 'Confirm'){
  $params25+=$Case.ToUpperInvariant()
  $params25+=$(if($Result -eq 'Pass'){'Pass'}else{'Fail'})
 }
 & node @params25
 if($LASTEXITCODE -ne 0){throw 'G15.25 did not complete. Read the first diagnostic above.'}
}finally{
 if($guard){$guard.Dispose()}
 Pop-Location
}
