# G15.12 Personal only. Install is explicit and never performed by the updater.
[CmdletBinding()]
param(
 [ValidateSet('Install','Remove','Status','Start','Stop','Toggle','Run','Dashboard')]
 [string]$Action='Status',
 [switch]$AtLogin
)
$ErrorActionPreference='Stop'
if($env:OS -ne 'Windows_NT'){throw 'Windows PowerShell required.'}
if($AtLogin -and $Action -ne 'Install'){throw 'Use -AtLogin only with Install.'}
$repo=Split-Path $PSScriptRoot -Parent
$root=Join-Path $env:LOCALAPPDATA 'AutoTutor\G158\PERSONAL'
$launcher=Join-Path $root 'launcher.lock'
$session=Join-Path $root 'launcher.id'
$report=Join-Path $root 'launcher.state'
$power=Join-Path $PSHOME 'powershell.exe'
if(-not (Test-Path -LiteralPath $power)){$power=Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'}
$scriptFile=$PSCommandPath
$desktop=[Environment]::GetFolderPath('DesktopDirectory')
$startup=[Environment]::GetFolderPath('Startup')
$auto=Join-Path $startup 'AutoTutor G15 - Start.lnk'
$toggle=Join-Path $desktop 'AutoTutor G15 - Start Stop.lnk'
$dash=Join-Path $desktop 'AutoTutor G15 - Dashboard.lnk'
function Test-G1512Lock([string]$Path){
 if(-not (Test-Path -LiteralPath $Path)){return $false}
 try{$f=[IO.File]::Open($Path,'Open','ReadWrite','None');$f.Dispose();return $false}
 catch [IO.IOException]{return $true}
}
function Set-G1512Link([string]$File,[string]$Command,[bool]$Create){
 $old=Test-Path -LiteralPath $File
 if(-not $old -and -not $Create){return}
 $shell=New-Object -ComObject WScript.Shell
 $link=$shell.CreateShortcut($File)
 $argsText='-NoProfile -ExecutionPolicy Bypass -File "'+$scriptFile+'" -Action '+$Command
 if($old -and ($link.Arguments -ne $argsText -or $link.TargetPath -ne $power)){throw "Unrelated shortcut exists. Check $File"}
 if(-not $Create){Remove-Item -LiteralPath $File -ErrorAction Stop;return}
 $link.TargetPath=$power
 $link.WorkingDirectory=$repo
 $link.Arguments=$argsText
 $link.Description='AutoTutor G15.12 - '+$Command+' (current Windows user)'
 $link.WindowStyle=7
 $link.Save()
}
function Set-G1512Status([string]$Value){
 [IO.File]::WriteAllText($report,([DateTime]::Now.ToString('s')+' '+$Value),[Text.Encoding]::ASCII)
 Write-Host $Value
}
function Test-G1512Ready([string]$Exe,[string]$Arguments,[string]$Expected){
 $proc=New-Object System.Diagnostics.Process
 $proc.StartInfo.FileName=$Exe
 $proc.StartInfo.Arguments=$Arguments
 $proc.StartInfo.UseShellExecute=$false
 $proc.StartInfo.CreateNoWindow=$true
 $proc.StartInfo.RedirectStandardOutput=$true
 $proc.StartInfo.RedirectStandardError=$true
 try{
  [void]$proc.Start()
  $out=$proc.StandardOutput.ReadToEndAsync()
  $err=$proc.StandardError.ReadToEndAsync()
  if(-not $proc.WaitForExit(6000)){try{$proc.Kill()}catch{};return $false}
  return ($proc.ExitCode -eq 0 -and $out.Result -match $Expected)
 }finally{$proc.Dispose()}
}
$running=Test-G1512Lock $launcher
if($Action -eq 'Status'){
 $installed=Test-Path -LiteralPath $auto
 $profileBusy=Test-G1512Lock (Join-Path $root 'profile.lock')
 Write-Host "Launcher running: $running | Personal profile busy: $profileBusy | At sign-in: $installed"
 if(Test-Path -LiteralPath $report){Write-Host ('Last state: '+[IO.File]::ReadAllText($report))}
 return
}
if($Action -eq 'Dashboard'){Start-Process 'http://127.0.0.1:3088/';return}
if($Action -eq 'Remove'){
 if($running -or (Test-G1512Lock (Join-Path $root 'profile.lock'))){throw 'Stop AutoTutor before Remove.'}
 Set-G1512Link $auto 'Run' $false
 Set-G1512Link $toggle 'Toggle' $false
 Set-G1512Link $dash 'Dashboard' $false
 [IO.File]::Delete((Join-Path $root 'auto-watch.id'))
 Write-Host 'AutoTutor shortcuts removed. Data and paired phones retained.'
 return
}
if($Action -eq 'Toggle'){if($running){$Action='Stop'}else{$Action='Start'}}
if($Action -eq 'Stop'){
 if(-not $running){Write-Host 'No managed launcher. Use Ctrl+C for interactive runs.';return}
 $id=[IO.File]::ReadAllText($session)
 if($id -cnotmatch '^[a-f0-9]{32}$'){throw 'Launcher is starting. Retry Stop shortly.'}
 [IO.File]::WriteAllText((Join-Path $root ('stop-'+$id)),'stop')
 Write-Host 'Graceful stop requested. Waiting for backup and cleanup.'
 for($i=0;$i -lt 90;$i++){
  if(-not (Test-G1512Lock $launcher)){Write-Host 'AutoTutor stopped.';return}
  Start-Sleep -Seconds 1
 }
 throw 'Still closing. Check Status and wait for the backup. No process was terminated.'
}
foreach($name in @('profile.bin','phone-v1.bin')){
 if(-not (Test-Path -LiteralPath (Join-Path $root $name) -PathType Leaf)){throw 'Initialize PERSONAL with -RememberSession -PhonePush first.'}
}
if($Action -eq 'Install'){
 Set-G1512Link $toggle 'Toggle' $true
 Set-G1512Link $dash 'Dashboard' $true
 Set-G1512Link $auto 'Run' ([bool]$AtLogin)
 Write-Host "Desktop shortcuts ready. Start on sign-in: $AtLogin. Zalo auto-watch requires separate approval."
 return
}
if($running){Write-Host 'Already running.';return}
if(Test-G1512Lock (Join-Path $root 'profile.lock')){throw 'Personal is open in another window. Stop that run first.'}
if($Action -eq 'Start'){
 Start-Process -FilePath $power -ArgumentList ('-NoProfile -ExecutionPolicy Bypass -File "'+$scriptFile+'" -Action Run') -WorkingDirectory $repo -WindowStyle Minimized
 Write-Host 'Starting AutoTutor. Use -Action Status to check.'
 return
}
try{$guard=[IO.File]::Open($launcher,'OpenOrCreate','ReadWrite','None')}
catch{throw 'Launcher already running or profile unavailable.'}
$id=[guid]::NewGuid().ToString('N')
$marker=Join-Path $root ('stop-'+$id)
$stage='TOOLS'
try{
 [IO.File]::WriteAllText($session,$id,[Text.Encoding]::ASCII)
 Set-G1512Status 'WAITING_FOR_SERVICES'
 $docker=(Get-Command docker.exe -CommandType Application | Select-Object -First 1).Source
 $ts=(Get-Command tailscale.exe -CommandType Application | Select-Object -First 1).Source
 $launched=$false
 $limit=[DateTime]::UtcNow.AddMinutes(5)
 while($true){
  if(Test-Path -LiteralPath $marker){Set-G1512Status 'STOPPED';return}
  $stage='DOCKER_DESKTOP'
  $db=Test-G1512Ready $docker 'info --format "{{.OSType}}"' '^\s*linux\s*$'
  if(-not $db -and -not $launched){
   $launched=$true
   $app=Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
   if((Test-Path -LiteralPath $app) -and -not (Get-Process -Name 'Docker Desktop' -ErrorAction SilentlyContinue)){
    Start-Process -FilePath $app -WindowStyle Minimized
   }
  }
  if($db){
   $stage='TAILSCALE'
   if(Test-G1512Ready $ts 'status --json' '"BackendState"\s*:\s*"Running"'){break}
  }
  if([DateTime]::UtcNow -ge $limit){throw "Start or sign in to $stage and retry."}
  Start-Sleep -Seconds 4
 }
 if(Test-Path -LiteralPath $marker){Set-G1512Status 'STOPPED';return}
 $stage='PERSONAL_RUNTIME'
 Set-G1512Status 'STARTING_PERSONAL'
 & (Join-Path $PSScriptRoot 'start-g158-local.ps1') -PersonalQR -RememberSession -PhonePush -SkipInstall -ManagedRun $id
 Set-G1512Status 'STOPPED'
}catch{
 Set-G1512Status ('CHECK_'+$stage)
 throw
}finally{
 Remove-Item -LiteralPath $marker,$session -Force -ErrorAction SilentlyContinue
 $guard.Dispose()
}
