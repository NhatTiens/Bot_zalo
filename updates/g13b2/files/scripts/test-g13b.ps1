# Isolated G13B Admin Control test. Optional demo uses the same disposable synthetic DB.
param([switch]$SkipDatabase,[switch]$LaunchDemo,[ValidateRange(1024,65535)][int]$DbPort=55462,[ValidateRange(1024,65535)][int]$AdminPort=3081)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
function Run([string]$Exe,[string[]]$Arguments){& $Exe @Arguments;if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}}
if($SkipDatabase -and $LaunchDemo){throw 'Demo requires synthetic database'}
Run 'node' @('--test','scripts/install-g13b2.test.mjs','tests/g13-admin.test.mjs','tests/g13b-control.test.mjs','tests/g13b2-gate.test.mjs')
Run 'npm.cmd' @('test')
Run 'node' @('--experimental-strip-types','--disable-warning=ExperimentalWarning','--test','tests/g103-integration.test.mjs','tests/g111-calendar.test.mjs','tests/g12-intermediary.test.mjs','tests/g121-completion.test.mjs','tests/g121b-worker.test.mjs')
if($SkipDatabase){Write-Host 'G13B Node/HTTP-mock checks only; real PostgreSQL not run.';return}
if(-not(Test-Path 'apps/api/package-lock.json')){throw 'Missing audited API lockfile; restore it from your verified project before running G13.'}
if(-not(Test-Path 'apps/api/node_modules/pg/package.json')){Run 'npm.cmd' @('--prefix','apps/api','ci')}
$project='tutor-g13b-test-'+[guid]::NewGuid().ToString('N').Substring(0,12)
$env:POSTGRES_PASSWORD=[guid]::NewGuid().ToString('N');$env:TUTOR_APP_PASSWORD=[guid]::NewGuid().ToString('N');$env:DB_NAME='tutor_test';$env:DB_PORT=[string]$DbPort
$readerPassword=[guid]::NewGuid().ToString('N');$superPassword=[guid]::NewGuid().ToString('N');$operatorPassword=[guid]::NewGuid().ToString('N')
$env:G13B_PORT=[string]$AdminPort
$env:G13B_SUPER_DB_URL="postgresql://tutor_control_super:${superPassword}@127.0.0.1:${DbPort}/tutor_test"
$env:G13B_OPERATOR_DB_URL="postgresql://tutor_control_operator:${operatorPassword}@127.0.0.1:${DbPort}/tutor_test"
$env:G13B_SUPPORT_DB_URL="postgresql://tutor_ops_reader:${readerPassword}@127.0.0.1:${DbPort}/tutor_test"
$env:G13_TEST_APP_URL="postgresql://tutor_app:$($env:TUTOR_APP_PASSWORD)@127.0.0.1:${DbPort}/tutor_test"
# Generate disposable credentials; only hashes enter the admin config.
$raw=(& node -e "const c=require('node:crypto');const a=['SUPER','OPERATOR','SUPPORT'].map(role=>({id:role.toLowerCase(),role,token:c.randomBytes(32).toString('hex')}));process.stdout.write(JSON.stringify({accounts:a.map(x=>({id:x.id,role:x.role,hash:c.createHash('sha256').update(x.token).digest('hex')})),tokens:Object.fromEntries(a.map(x=>[x.id,x.token]))}))")
if($LASTEXITCODE -ne 0){throw 'Unable to generate test credentials'}
$credentials=$raw|ConvertFrom-Json
$env:G13B_ACCOUNTS_JSON=ConvertTo-Json -InputObject @($credentials.accounts) -Compress
$env:G13B_TEST_TOKENS=ConvertTo-Json -InputObject $credentials.tokens -Compress
$compose=@('compose','-p',$project,'--env-file','infrastructure/.env.example')
function Sql([string]$Path){$local=(Resolve-Path -LiteralPath $Path -Relative).ToString();Run 'docker' ($compose+@('cp',$local,'db:/tmp/g13-step.sql'));Run 'docker' ($compose+@('exec','-T','db','psql','-v','ON_ERROR_STOP=1','-U','tutor_migrator','-d','tutor_test','-f','/tmp/g13-step.sql'))}
$started=$false;$passed=$false
try{
 $dirs=@(Get-ChildItem 'apps/api/prisma/migrations' -Directory|Sort-Object Name);if($dirs.Count -ne 14 -or $dirs[-1].Name -ne '20261210130000_global_worker_gate'){throw 'G12.1B baseline required'}
 $started=$true;Run 'docker' ($compose+@('up','-d','--wait','db'))
 foreach($dir in $dirs){Sql (Join-Path $dir.FullName 'migration.sql')}
 Sql 'tests/fixtures/g13-ops.sql';Sql 'infrastructure/admin-g13/provision.sql';Sql 'tests/fixtures/g13b-control.sql';Sql 'infrastructure/admin-g13b/provision.sql';Sql 'infrastructure/admin-g13b2/provision.sql'
 # Generated test password only, no real credentials in arguments or files.
 Run 'docker' ($compose+@('exec','-T','db','psql','-v','ON_ERROR_STOP=1','-U','tutor_migrator','-d','tutor_test','-c',"ALTER ROLE tutor_ops_reader LOGIN PASSWORD '$readerPassword'; ALTER ROLE tutor_control_super LOGIN PASSWORD '$superPassword'; ALTER ROLE tutor_control_operator LOGIN PASSWORD '$operatorPassword';"))
 Run 'node' @('--test','tests/g13b-db.test.mjs');Run 'node' @('--test','tests/g13b2-db.test.mjs')
 $passed=$true;Write-Host 'G13B.2 actual PostgreSQL control/HTTP checks PASS (synthetic DB).'
 if($LaunchDemo){Write-Host "Demo URL: http://127.0.0.1:$AdminPort";foreach($a in $credentials.accounts){$id=$a.id;Write-Host "Demo $id token: $($credentials.tokens.$id)"};Remove-Item Env:G13B_TEST_TOKENS -ErrorAction SilentlyContinue;Write-Host 'Disposable database after test actions; do not share these tokens. Ctrl+C to stop.';Run 'node' @('apps/admin-control/server.mjs')}
}finally{
 if($started){if($passed){Run 'docker' ($compose+@('down','-v'))}else{& docker @compose down;Write-Host "Test project $project stopped; synthetic volume retained."}}
 Remove-Item Env:G13B_ACCOUNTS_JSON,Env:G13B_TEST_TOKENS,Env:G13B_SUPER_DB_URL,Env:G13B_OPERATOR_DB_URL,Env:G13B_SUPPORT_DB_URL,Env:G13_TEST_APP_URL,Env:POSTGRES_PASSWORD,Env:TUTOR_APP_PASSWORD -ErrorAction SilentlyContinue
}
