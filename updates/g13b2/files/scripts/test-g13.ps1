# Isolated G13 Admin Core test. Optional demo uses the same disposable synthetic DB.
param([switch]$SkipDatabase,[switch]$LaunchDemo,[ValidateRange(1024,65535)][int]$DbPort=55460,[ValidateRange(1024,65535)][int]$AdminPort=3080)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
function Run([string]$Exe,[string[]]$Arguments){& $Exe @Arguments;if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}}
if($SkipDatabase -and $LaunchDemo){throw 'Demo requires synthetic database'}
Run 'node' @('--test','scripts/install-g13.test.mjs','tests/g13-admin.test.mjs')
Run 'npm.cmd' @('test')
Run 'node' @('--experimental-strip-types','--disable-warning=ExperimentalWarning','--test','tests/g103-integration.test.mjs','tests/g111-calendar.test.mjs','tests/g12-intermediary.test.mjs','tests/g121-completion.test.mjs','tests/g121b-worker.test.mjs')
if($SkipDatabase){Write-Host 'G13A Node/HTTP-mock checks only; real PostgreSQL not run.';return}
if(-not(Test-Path 'apps/api/package-lock.json')){throw 'Missing audited API lockfile; restore it from your verified project before running G13.'}
if(-not(Test-Path 'apps/api/node_modules/pg/package.json')){Run 'npm.cmd' @('--prefix','apps/api','ci')}
$project='tutor-g13-test-'+[guid]::NewGuid().ToString('N').Substring(0,12)
$env:POSTGRES_PASSWORD=[guid]::NewGuid().ToString('N');$env:TUTOR_APP_PASSWORD=[guid]::NewGuid().ToString('N');$env:DB_NAME='tutor_test';$env:DB_PORT=[string]$DbPort
$env:G13_ADMIN_TOKEN=(& node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))");if($LASTEXITCODE -ne 0 -or $env:G13_ADMIN_TOKEN -notmatch '^[a-f0-9]{64}$'){throw 'Unable to generate demo token'};$readerPassword=[guid]::NewGuid().ToString('N');$env:G13_PORT=[string]$AdminPort
$env:G13_DB_URL="postgresql://tutor_ops_reader:${readerPassword}@127.0.0.1:${DbPort}/tutor_test"
$env:G13_TEST_APP_URL="postgresql://tutor_app:$($env:TUTOR_APP_PASSWORD)@127.0.0.1:${DbPort}/tutor_test"
$compose=@('compose','-p',$project,'--env-file','infrastructure/.env.example')
function Sql([string]$Path){$local=(Resolve-Path -LiteralPath $Path -Relative).ToString();Run 'docker' ($compose+@('cp',$local,'db:/tmp/g13-step.sql'));Run 'docker' ($compose+@('exec','-T','db','psql','-v','ON_ERROR_STOP=1','-U','tutor_migrator','-d','tutor_test','-f','/tmp/g13-step.sql'))}
$started=$false;$passed=$false
try{
 $dirs=@(Get-ChildItem 'apps/api/prisma/migrations' -Directory|Sort-Object Name);if($dirs.Count -eq 14 -and $dirs[-1].Name -eq '20261210130000_global_worker_gate'){$dirs=@($dirs|Select-Object -First 13)};if($dirs.Count -ne 13 -or $dirs[-1].Name -ne '20261210120000_intermediary_worker_data'){throw 'G12.1B baseline required'}
 $started=$true;Run 'docker' ($compose+@('up','-d','--wait','db'))
 foreach($dir in $dirs){Sql (Join-Path $dir.FullName 'migration.sql')}
 Sql 'tests/fixtures/g13-ops.sql';Sql 'infrastructure/admin-g13/provision.sql'
 # Generated test password only, no real credentials in arguments or files.
 Run 'docker' ($compose+@('exec','-T','db','psql','-v','ON_ERROR_STOP=1','-U','tutor_migrator','-d','tutor_test','-c',"ALTER ROLE tutor_ops_reader LOGIN PASSWORD '$readerPassword';"))
 Run 'node' @('--test','tests/g13-db.test.mjs')
 $passed=$true;Write-Host 'G13A actual PostgreSQL reader/HTTP checks PASS (synthetic DB).'
 if($LaunchDemo){Write-Host "Demo URL: http://127.0.0.1:$AdminPort";Write-Host "Local synthetic demo login token: $env:G13_ADMIN_TOKEN";Write-Host 'This console uses disposable test records; API status is a separate local probe. Ctrl+C to stop.';Run 'node' @('apps/admin-web/server.mjs')}
}finally{
 if($started){if($passed){Run 'docker' ($compose+@('down','-v'))}else{& docker @compose down;Write-Host "Test project $project stopped; synthetic volume retained."}}
 Remove-Item Env:G13_ADMIN_TOKEN,Env:G13_DB_URL,Env:G13_TEST_APP_URL -ErrorAction SilentlyContinue
}
