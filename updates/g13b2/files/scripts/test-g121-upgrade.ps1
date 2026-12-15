# Synthetic nonempty migration rehearsal. Never uses a production or existing project/database.
param([ValidateRange(1024,65535)][int]$DbPort=55454)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
function Run([string]$Exe,[string[]]$Arguments){& $Exe @Arguments;if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}}
$project='tutor-g121-upgrade-'+[guid]::NewGuid().ToString('N').Substring(0,12)
$env:POSTGRES_PASSWORD=[guid]::NewGuid().ToString('N');$env:TUTOR_APP_PASSWORD=[guid]::NewGuid().ToString('N');$env:DB_NAME='tutor_test';$env:DB_PORT=[string]$DbPort
$compose=@('compose','-p',$project,'--env-file','infrastructure/.env.example')
function Sql([string]$Path){$local=(Resolve-Path -LiteralPath $Path -Relative).ToString();Run 'docker' ($compose+@('cp',$local,'db:/tmp/g121-step.sql'));Run 'docker' ($compose+@('exec','-T','db','psql','-v','ON_ERROR_STOP=1','-U','tutor_migrator','-d','tutor_test','-f','/tmp/g121-step.sql'))}
$started=$false;$passed=$false
try{
 $dirs=@(Get-ChildItem 'apps/api/prisma/migrations' -Directory | Sort-Object Name)
 if($dirs.Count -eq 14 -and $dirs[-1].Name -eq '20261210130000_global_worker_gate'){$dirs=@($dirs|Select-Object -First 13)}
 if($dirs.Count -ne 13 -or $dirs[-2].Name -ne '20261210110000_intermediary_completion' -or $dirs[-1].Name -ne '20261210120000_intermediary_worker_data'){throw 'Unexpected migration sequence'}
 $started=$true;Run 'docker' ($compose+@('up','-d','--wait','db'))
 foreach($dir in $dirs | Select-Object -First 11){Sql (Join-Path $dir.FullName 'migration.sql')}
 Sql 'tests/fixtures/g121-legacy-fees.sql';Sql (Join-Path $dirs[-2].FullName 'migration.sql');Sql 'tests/fixtures/g121-upgrade-assert.sql';Sql 'tests/fixtures/g121b-legacy-profile.sql';Sql (Join-Path $dirs[-1].FullName 'migration.sql');Sql 'tests/fixtures/g121-upgrade-assert.sql';Sql 'tests/fixtures/g121b-upgrade-assert.sql'
 $passed=$true;Write-Host 'G12.1A/B legacy fee and privacy upgrade rehearsal PASS (synthetic paid + unpaid assignments).'
}finally{if($started){if($passed){Run 'docker' ($compose+@('down','-v'))}else{& docker @compose down;Write-Host "Test project $project stopped; synthetic volume retained."}}}
