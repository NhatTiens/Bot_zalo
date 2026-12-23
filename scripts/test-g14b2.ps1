# Run in a separate PowerShell; only a disposable test database is provisioned.
param([switch]$LaunchDemo,[switch]$SkipBackend,[switch]$BuildAndroid,[ValidateRange(1024,65535)][int]$DbPort=55472,[ValidateRange(1024,65535)][int]$BackendDbPort=55470,[ValidateRange(1024,65535)][int]$AdminPort=3082)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
function Run([string]$Exe,[string[]]$Arguments){& $Exe @Arguments;if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"}}
if($DbPort -eq $BackendDbPort){throw 'Use distinct test ports'}
Run 'node' @('--test','scripts/install-g14b2.test.mjs','tests/g14b2-admin.test.mjs')
$prior=@('-NoProfile','-ExecutionPolicy','Bypass','-File','scripts/test-g14b1.ps1','-DbPort',[string]$BackendDbPort)
if($SkipBackend){$prior+='-SkipBackend'}
if($BuildAndroid){$prior+='-BuildAndroid'}
Run 'powershell' $prior
if(-not(Test-Path 'apps/api/package-lock.json')){throw 'Restore verified API lockfile before DB test.'}
if(-not(Test-Path 'apps/api/node_modules/pg/package.json')){Run 'npm.cmd' @('--prefix','apps/api','ci')}
$dirs=@(Get-ChildItem 'apps/api/prisma/migrations' -Directory|Sort-Object Name)
if(-not (($dirs.Count -eq 16 -and $dirs[-1].Name -eq '20261210150000_billing_sandbox') -or ($dirs.Count -eq 17 -and $dirs[-1].Name -eq '20261217150000_oa_direct'))){throw 'G14B1 baseline required'}
$project='tutor-g14b2-test-'+[guid]::NewGuid().ToString('N').Substring(0,12)
$env:POSTGRES_PASSWORD=[guid]::NewGuid().ToString('N');$env:TUTOR_APP_PASSWORD=[guid]::NewGuid().ToString('N');$env:DB_NAME='tutor_test';$env:DB_PORT=[string]$DbPort
$pw=[guid]::NewGuid().ToString('N');$env:G14B2_DB_URL="postgresql://tutor_billing_admin:${pw}@127.0.0.1:${DbPort}/tutor_test";$env:MIGRATION_DATABASE_URL="postgresql://tutor_migrator:$($env:POSTGRES_PASSWORD)@127.0.0.1:${DbPort}/tutor_test";$env:G14B2_PORT=[string]$AdminPort
$raw=(& node -e "const c=require('node:crypto');const token=c.randomBytes(32).toString('hex');console.log(JSON.stringify({token,hash:c.createHash('sha256').update(token).digest('hex')}))")
if($LASTEXITCODE -ne 0){throw 'Cannot generate demo token'}
$credentials=$raw|ConvertFrom-Json;$env:G14B2_ADMIN_HASH=$credentials.hash;$env:G14B2_TEST_TOKEN=$credentials.token
$compose=@('compose','-p',$project,'--env-file','infrastructure/.env.example')
function Sql([string]$Path){$local=(Resolve-Path -LiteralPath $Path -Relative).ToString();Run 'docker' ($compose+@('cp',$local,'db:/tmp/g14b2-step.sql'));Run 'docker' ($compose+@('exec','-T','db','psql','-v','ON_ERROR_STOP=1','-U','tutor_migrator','-d','tutor_test','-f','/tmp/g14b2-step.sql'))}
$started=$false;$passed=$false
try{$started=$true;Run 'docker' ($compose+@('up','-d','--wait','db'));foreach($dir in $dirs){Sql (Join-Path $dir.FullName 'migration.sql')};Sql 'tests/fixtures/g13-ops.sql';Sql 'infrastructure/admin-g14b2/provision.sql';Run 'docker' ($compose+@('exec','-T','db','psql','-v','ON_ERROR_STOP=1','-U','tutor_migrator','-d','tutor_test','-c',"ALTER ROLE tutor_billing_admin LOGIN PASSWORD '$pw';"));Run 'node' @('--test','tests/g14b2-db.test.mjs');$passed=$true;Write-Host 'G14B2 actual PostgreSQL synthetic Billing Admin / signed event checks PASS.'
 if($LaunchDemo){Write-Host "Demo URL: http://127.0.0.1:$AdminPort";Write-Host "Disposable demo token: $($credentials.token)";Remove-Item Env:G14B2_TEST_TOKEN;Remove-Item Env:MIGRATION_DATABASE_URL;Remove-Item Env:POSTGRES_PASSWORD;Remove-Item Env:TUTOR_APP_PASSWORD;Write-Host 'Ctrl+C to stop. No real payments.';Run 'node' @('apps/admin-billing/server.mjs')}
}finally{if($started){if($passed){Run 'docker' ($compose+@('down','-v'))}else{& docker @compose down;Write-Host "Synthetic test project $project stopped; volume retained."}};Remove-Item Env:G14B2_DB_URL,Env:G14B2_ADMIN_HASH,Env:G14B2_TEST_TOKEN,Env:MIGRATION_DATABASE_URL,Env:POSTGRES_PASSWORD,Env:TUTOR_APP_PASSWORD -ErrorAction SilentlyContinue}
