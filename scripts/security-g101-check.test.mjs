import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepare,verifyLock,verifyAudit,seedLock,verifyTree,verifyOutside} from './security-g101-check.mjs';
const old={name:'@zalo-auto-tutor/api',version:'0.11.0',dependencies:{'@nestjs/common':'11.1.6','@nestjs/core':'11.1.6','@nestjs/platform-express':'11.1.6','@nestjs/swagger':'11.2.0','@prisma/client':'6.19.0',express:'5.1.0'},devDependencies:{prisma:'6.19.0'}};
const report=(vulnerabilities={})=>({auditReportVersion:2,vulnerabilities,metadata:{vulnerabilities:{...Object.fromEntries(['info','low','moderate','high','critical'].map(s=>[s,Object.values(vulnerabilities).filter(v=>v.severity===s).length])),total:Object.keys(vulnerabilities).length}}});
test('only four pins changed, prisma and express intact',()=>{const p=prepare(old);assert.equal(p.dependencies['@nestjs/swagger'],'11.4.8');assert.equal(p.dependencies.express,'5.1.0');assert.equal(p.devDependencies.prisma,'6.19.0');assert.equal(old.dependencies['@nestjs/common'],'11.1.6')});
test('refuses version drift and overrides',()=>{assert.throws(()=>prepare({...old,version:'0.12.0'}));assert.throws(()=>prepare({...old,overrides:{}}));});
test('lockfile pin check',()=>{const p=prepare(old);const l={name:p.name,version:p.version,lockfileVersion:3,packages:{'':{dependencies:p.dependencies,devDependencies:p.devDependencies},...Object.fromEntries(Object.entries({...p.dependencies,...p.devDependencies}).map(([k,v])=>[`node_modules/${k}`,{version:v}]))}};verifyLock(old,p,l);l.packages['node_modules/prisma'].version='7.10.1';assert.throws(()=>verifyLock(old,p,l));});
test('zero findings allowed',()=>verifyAudit(report(),0));
test('known Prisma advisory allowed but remains reported',()=>assert.equal(verifyAudit(report({effect:{severity:'high',via:[{source:1115356}]}}),1).total,1));
test('unknown package or new advisory fails',()=>{assert.throws(()=>verifyAudit(report({multer:{severity:'high',via:[{source:1}]}}),1));assert.throws(()=>verifyAudit(report({effect:{severity:'high',via:[{source:999}]}}),1));});
test('malformed result or unexpected exit fails',()=>{assert.throws(()=>verifyAudit({},1));assert.throws(()=>verifyAudit(report(),1));assert.throws(()=>verifyAudit(report(),2));});

test('reject accidental parent dependency in candidate manifest or local link in lock',()=>{
 const p=prepare(old);const l={name:p.name,version:p.version,lockfileVersion:3,packages:{'':{dependencies:p.dependencies,devDependencies:p.devDependencies},...Object.fromEntries(Object.entries({...p.dependencies,...p.devDependencies}).map(([k,v])=>[`node_modules/${k}`,{version:v}]))}};
 assert.throws(()=>verifyLock(old,{...p,dependencies:{...p.dependencies,'zalo-auto-tutor-platform':'file:../../..'}},l),/Unexpected manifest change/);
 l.packages['node_modules/zalo-auto-tutor-platform']={resolved:'../../..',link:true};assert.throws(()=>verifyLock(old,p,l),/Unexpected local dependency/);
});
test('npm is invoked in candidate directory with no prefix override',async()=>{
 const {readFileSync}=await import('node:fs');const ps=readFileSync(new URL('./security-g101.ps1',import.meta.url),'utf8');
 assert.match(ps,/Push-Location -LiteralPath \$candidate/);assert.match(ps,/Run 'npm.cmd' @\('install','--package-lock-only'/);assert.match(ps,/finally \{ Pop-Location \}/);assert.doesNotMatch(ps,/@\('--prefix'/);assert.doesNotMatch(ps,/npm.cmd --prefix/);
});

const cleanLock=()=>({name:old.name,version:old.version,lockfileVersion:3,packages:{'':{dependencies:old.dependencies,devDependencies:old.devDependencies},...Object.fromEntries(Object.entries({...old.dependencies,...old.devDependencies}).map(([k,v])=>[`node_modules/${k}`,{version:v}]))}});
test('seed rejects original parent package key reported on Windows',()=>{
 const l=cleanLock();l.packages['../..']={name:'zalo-auto-tutor-platform',version:'0.11.0'};
 assert.equal(seedLock(old,l),false);assert.throws(()=>verifyTree(l),/Unexpected local dependency: ..\/../);
});
test('seed accepts clean matching lock and rejects stale roots',()=>{
 const l=cleanLock();assert.equal(seedLock(old,l),true);l.packages[''].dependencies={...old.dependencies,extra:'1.0.0'};assert.equal(seedLock(old,l),false);
});
test('refuse local manifest specs and relative resolved entries without link flag',()=>{
 assert.throws(()=>prepare({...old,dependencies:{...old.dependencies,extra:'file:../..'}}));
 const l=cleanLock();l.packages['node_modules/extra']={resolved:'../..'};assert.throws(()=>verifyTree(l));
});
test('external candidate path required',async()=>{
 const fs=await import('node:fs');const os=await import('node:os');const path=await import('node:path');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'g101-test-'));try{
  const root=path.join(tmp,'project'),nested=path.join(root,'candidate'),outside=path.join(tmp,'candidate');fs.mkdirSync(nested,{recursive:true});fs.mkdirSync(outside);
  assert.throws(()=>verifyOutside(root,nested));verifyOutside(root,outside);
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
});
test('A3 uses separate stage root and checks seed before npm',async()=>{
 const {readFileSync}=await import('node:fs');const ps=readFileSync(new URL('./security-g101.ps1',import.meta.url),'utf8');
 assert.match(ps,/\$candidate=Join-Path \$stageRoot \$tag/);assert.match(ps,/DevCache\/G101-Security/);assert.match(ps,/'outside',\$root,\$candidate/);assert.match(ps,/'seed',\$originalManifest,\$originalLock,\$candidateLock/);assert.doesNotMatch(ps,/Copy-Item -LiteralPath \$originalLock -Destination \$candidateLock/);
});
