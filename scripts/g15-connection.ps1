# Run in a separate PowerShell terminal. Local API only, no credential storage.
param([ValidateRange(1,65535)][int]$ApiPort=3000,[string]$WorkspaceId,[string]$ManualFile)
$ErrorActionPreference='Stop'
$mode='status';$manual=$null
if($ManualFile){
 $f=Get-Item -LiteralPath $ManualFile;if($f.Length -gt 65536){throw 'Input too large'}
 $manual=Get-Content -LiteralPath $ManualFile -Raw -Encoding UTF8 | ConvertFrom-Json
 Write-Host 'Submit ONE authorized message to the existing Worker queue. It may generate an internal notification or configured Push. No Zalo send.'
 if((Read-Host 'Type SUBMIT to continue') -cne 'SUBMIT'){return};$mode='submit'
}
$email=Read-Host 'Zalo Auto Tutor account email (not Zalo login)'
$secret=Read-Host 'Zalo Auto Tutor password' -AsSecureString
$ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
$old=$OutputEncoding
try{
 $OutputEncoding=New-Object System.Text.UTF8Encoding($false)
 $arg=@{port=$ApiPort;mode=$mode;email=$email;password=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)}
 if($WorkspaceId){$arg.workspaceId=$WorkspaceId};if($manual){$arg.manual=$manual}
 $arg | ConvertTo-Json -Depth 8 -Compress | & node (Join-Path $PSScriptRoot 'g15-connection.mjs')
 if($LASTEXITCODE -ne 0){throw 'G15.1 connection check failed; inspect redacted error above'}
}finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr);$secret.Dispose();$arg=$null;$manual=$null;$OutputEncoding=$old}
