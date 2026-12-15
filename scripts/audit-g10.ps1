# Read-only dependency audit. Does not change versions or run audit fix.
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
if(!(Test-Path 'apps/api/package-lock.json')){throw 'Run test-g10.ps1 first to create the backend lockfile.'}
$folder=Join-Path (Get-Location) 'reports'
New-Item -ItemType Directory -Force $folder | Out-Null
$all=Join-Path $folder 'g10-audit-all.json';$prod=Join-Path $folder 'g10-audit-runtime.json'
& npm.cmd --prefix apps/api audit --json | Set-Content -Encoding UTF8 $all
$allCode=$LASTEXITCODE
& npm.cmd --prefix apps/api audit --omit=dev --json | Set-Content -Encoding UTF8 $prod
$prodCode=$LASTEXITCODE
foreach($path in @($all,$prod)){try{$r=Get-Content -Raw $path | ConvertFrom-Json;if($r.error -or !$r.metadata.vulnerabilities){throw 'Audit result unavailable'};Write-Host $path; $r.metadata.vulnerabilities | Format-List}catch{throw "Audit failed or incomplete: $path"}}
Write-Host "Audit exit codes: all=$allCode runtime=$prodCode. Review advisories; no dependency upgrades applied."
if($allCode -ne 0 -or $prodCode -ne 0){exit 1}
