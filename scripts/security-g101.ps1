# G10.1-S phase A3: staged NestJS update. Run from a child PowerShell.
# No database, Flutter, .env or installed dependency changes by this script.
[CmdletBinding()]
param([switch]$PreviewOnly)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
Set-Location $root
$api=Join-Path $root 'apps/api'
$manifest=Join-Path $api 'package.json'
$lock=Join-Path $api 'package-lock.json'
$helper=Join-Path $PSScriptRoot 'security-g101-check.mjs'
if(!(Test-Path $manifest) -or !(Test-Path $lock)){throw 'Missing G10 manifest or lockfile. Keep the tested G10 package-lock.json.'}
function Run([string]$Exe,[string[]]$Arguments){ & $Exe @Arguments; if($LASTEXITCODE -ne 0){throw "$Exe failed ($LASTEXITCODE)"} }
$tag=(Get-Date -Format 'yyyyMMdd-HHmmss')+'-'+[guid]::NewGuid().ToString('N').Substring(0,8)
$work=Join-Path $root "reports/security-g101-$tag"
$backup=Join-Path $work 'original'
# Keep npm staging outside the repository (and outside any nested npm package).
$stageRoot=Join-Path ([IO.Path]::GetPathRoot($root)) 'DevCache/G101-Security'
$candidate=Join-Path $stageRoot $tag
New-Item -ItemType Directory -Path $backup,$candidate -Force | Out-Null
Copy-Item -LiteralPath $manifest,$lock -Destination $backup
$originalManifest=Join-Path $backup 'package.json'
$originalLock=Join-Path $backup 'package-lock.json'
$candidateManifest=Join-Path $candidate 'package.json'
$candidateLock=Join-Path $candidate 'package-lock.json'
Write-Host "Original backup: $backup"
Write-Host "External candidate: $candidate"
Run 'node' @($helper,'outside',$root,$candidate)
$mh=(Get-FileHash -LiteralPath $originalManifest -Algorithm SHA256).Hash
$lh=(Get-FileHash -LiteralPath $originalLock -Algorithm SHA256).Hash
Run 'node' @($helper,'prepare',$originalManifest,$candidateManifest)
Run 'node' @($helper,'seed',$originalManifest,$originalLock,$candidateLock)
# Run npm from the actual candidate directory, not --prefix from the parent.
# Some npm invocations otherwise treat the parent project as a local dependency.
function Audit([string]$Name,[string[]]$Extra){
 $report=Join-Path $work $Name
 & npm.cmd audit --json --global=false --workspaces=false @Extra | Set-Content -LiteralPath $report -Encoding UTF8
 $code=$LASTEXITCODE
 Run 'node' @($helper,'audit',$report,[string]$code)
}
Push-Location -LiteralPath $candidate
try {
 # Check npm agrees with the current local project before resolution.
 $npmPrefix = & npm.cmd prefix --global=false --workspaces=false
 if($LASTEXITCODE -ne 0){throw 'npm prefix failed'}
 if([IO.Path]::GetFullPath(([string]$npmPrefix).Trim()) -ne [IO.Path]::GetFullPath($candidate)){throw "Unexpected npm project directory: $npmPrefix"}
 Run 'npm.cmd' @('install','--package-lock-only','--package-lock=true','--lockfile-version=3','--ignore-scripts','--strict-peer-deps','--legacy-peer-deps=false','--force=false','--global=false','--workspaces=false','--no-audit','--no-fund')
 Run 'node' @($helper,'lock',$originalManifest,$candidateManifest,$candidateLock)
 Audit 'candidate-audit-all.json' @()
 Audit 'candidate-audit-runtime.json' @('--omit=dev')
} finally { Pop-Location }
$record=Join-Path $work 'candidate'
New-Item -ItemType Directory -Path $record | Out-Null
Copy-Item -LiteralPath $candidateManifest,$candidateLock -Destination $record
Write-Host "Candidate checks passed. Reports and original files: $work"
if($PreviewOnly){Write-Host 'Preview only: project unchanged.';exit 0}
if((Get-FileHash -LiteralPath $manifest -Algorithm SHA256).Hash -ne $mh -or (Get-FileHash -LiteralPath $lock -Algorithm SHA256).Hash -ne $lh){throw 'Project dependency files changed during staging. No update applied.'}
try{
 Copy-Item -LiteralPath $candidateManifest -Destination $manifest -Force
 Copy-Item -LiteralPath $candidateLock -Destination $lock -Force
}catch{
 Copy-Item -LiteralPath $originalManifest -Destination $manifest -Force
 Copy-Item -LiteralPath $originalLock -Destination $lock -Force
 throw
}
Write-Host 'Phase A manifest and lockfile applied. Existing node_modules are unchanged.'
Write-Host 'Do not start backend/worker yet. Run scripts/test-g10.ps1 to install and verify.'
Write-Host "Rollback files: $backup"
Write-Host 'Prisma advisories (if present) remain open. Not a production security approval.'
