import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const baseline={'@nestjs/common':'11.1.6','@nestjs/core':'11.1.6','@nestjs/platform-express':'11.1.6','@nestjs/swagger':'11.2.0'};
const target={'@nestjs/common':'11.2.12','@nestjs/core':'11.2.12','@nestjs/platform-express':'11.2.12','@nestjs/swagger':'11.4.8'};
const known=new Set(['prisma','@prisma/config','deepmerge-ts','effect']);
const knownAdvisories=new Set([1145093,1115356,1248071]);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const localSpec=v=>typeof v==='string'&&/^(?:file:|link:|workspace:|\.{1,2}(?:[\\/]|$)|[\\/]|[a-z]:[\\/])/i.test(v.trim());
function checkSpecs(entry){
 for(const field of ['dependencies','devDependencies','optionalDependencies','peerDependencies']){
  for(const [name,spec] of Object.entries(entry[field]??{}))assert.ok(!localSpec(spec),`Unexpected local dependency spec: ${name}`);
 }
}
export function verifyTree(lock){
 assert.ok(lock&&lock.lockfileVersion>=2&&lock.packages&&typeof lock.packages==='object'&&!Array.isArray(lock.packages)&&lock.packages[''],'Invalid lock structure');
 for(const [key,entry] of Object.entries(lock.packages)){
  assert.ok(entry&&typeof entry==='object','Invalid lock entry');checkSpecs(entry);
  if(!key)continue;
  assert.ok(key.startsWith('node_modules/')&&!key.split('/').some(s=>s==='..'||s==='.')&&!entry.link&&!localSpec(entry.resolved),`Unexpected local dependency: ${key}`);
 }
}
export function seedLock(original,lock){
 try{
  verifyTree(lock);assert.equal(lock.name,original.name);assert.equal(lock.version,original.version);
  assert.deepEqual(lock.packages[''].dependencies,original.dependencies);assert.deepEqual(lock.packages[''].devDependencies,original.devDependencies);
  return true;
 }catch{return false;}
}
export function verifyOutside(root,candidate){
 const base=fs.realpathSync(root), dir=fs.realpathSync(candidate), rel=path.relative(base,dir);
 assert.ok(rel&&(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel)),'Candidate must be outside project');
}
export function prepare(p){
 checkSpecs(p);
 assert.equal(p.name,'@zalo-auto-tutor/api');assert.equal(p.version,'0.11.0');
 assert.equal(p.dependencies['@prisma/client'],'6.19.0');assert.equal(p.devDependencies.prisma,'6.19.0');
 for(const [k,v] of Object.entries(baseline))assert.ok([v,target[k]].includes(p.dependencies[k]),`Unexpected version: ${k}`);
 assert.ok(!p.overrides,'Existing overrides require manual review');
 return {...p,dependencies:{...p.dependencies,...target}};
}
export function verifyLock(original,p,lock){
 assert.deepEqual(p,prepare(original),'Unexpected manifest change');
 assert.ok(lock.lockfileVersion>=2);assert.equal(lock.name,p.name);assert.equal(lock.version,p.version);
 verifyTree(lock);
 const root=lock.packages[''];assert.deepEqual(root.dependencies,p.dependencies);assert.deepEqual(root.devDependencies,p.devDependencies);
 for(const [k,v] of Object.entries({...target,'@prisma/client':'6.19.0',prisma:'6.19.0'}))assert.equal(lock.packages[`node_modules/${k}`]?.version,v,`Unexpected resolved version: ${k}`);
}
export function verifyAudit(r,exit){
 assert.ok(exit===0||exit===1,`Unexpected npm exit: ${exit}`);
 assert.equal(r.auditReportVersion,2);assert.ok(!r.error,'Audit error');
 assert.ok(r.vulnerabilities&&typeof r.vulnerabilities==='object'&&!Array.isArray(r.vulnerabilities));
 const counts=r.metadata?.vulnerabilities;assert.ok(counts);
 const rows=Object.entries(r.vulnerabilities);assert.equal(counts.total,rows.length);assert.equal(exit,rows.length?1:0);
 for(const s of ['info','low','moderate','high','critical'])assert.equal(counts[s],rows.filter(([,v])=>v.severity===s).length);
 for(const [name,v] of rows){
  assert.ok(known.has(name),`Unresolved or new package: ${name}`);
  assert.ok(Array.isArray(v.via)&&v.via.length>0);
  for(const item of v.via){
   if(typeof item==='string')assert.ok(known.has(item),`New advisory chain: ${item}`);
   else assert.ok(item&&knownAdvisories.has(item.source),`New advisory for ${name}`);
  }
 }
 return counts;
}
function main(){const [mode,...a]=process.argv.slice(2);
 if(mode==='prepare'){const p=prepare(read(a[0]));fs.writeFileSync(a[1],JSON.stringify(p,null,2)+'\n');}
 else if(mode==='seed'){const original=read(a[0]);prepare(original);let use=false;try{use=seedLock(original,read(a[1]))}catch{};if(use){fs.copyFileSync(a[1],a[2],fs.constants.COPYFILE_EXCL);console.log('Clean original lock copied to candidate.')}else{console.log('Original lock unsuitable or contains local entries: generating a fresh candidate lock. Original files preserved.');}}
 else if(mode==='outside'){verifyOutside(a[0],a[1]);}
 else if(mode==='lock'){verifyLock(read(a[0]),read(a[1]),read(a[2]));console.log('Pinned manifest and lockfile OK');}
 else if(mode==='audit'){const c=verifyAudit(read(a[0]),Number(a[1]));console.log(JSON.stringify(c));}
 else throw new Error('Invalid mode');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{main()}catch(e){console.error(e.message);process.exitCode=1}}
