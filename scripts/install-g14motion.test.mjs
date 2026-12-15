import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync,existsSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {manifest,plan,apply,inspect} from './install-g14motion.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),rels=Object.keys(manifest),hash=b=>createHash('sha256').update(b).digest('hex');
const p='updates/g14motion';
const anchors=['apps/customer-web/public/teaching.js','apps/customer-web/server.mjs'];
function put(path,bytes){mkdirSync(dirname(path),{recursive:true});writeFileSync(path,bytes);}
function fixture(t,kind='core'){const top=mkdtempSync(join(tmpdir(),'g14motion2-')),base=join(top,'app'),payload=join(top,'payload');t.after(()=>rmSync(top,{recursive:true,force:true}));for(const rel of rels){put(join(base,rel),readFileSync(join(root,p,'fixtures',kind,rel)));put(join(payload,p,'files',rel),readFileSync(join(root,p,'files',rel)));}for(const rel of anchors)put(join(base,rel),'untouched '+rel);return {base,payload};}
function checkFinal(base){for(const rel of rels)assert.equal(hash(readFileSync(join(base,rel))),manifest[rel].new);for(const rel of anchors)assert.equal(readFileSync(join(base,rel),'utf8'),'untouched '+rel);}
test('four exact UI targets; fixture and payload hashes verified independently of installed project',()=>{assert.deepEqual(rels.map(r=>r.split('/').at(-1)),['app.js','style.css','index.html','manifest.webmanifest']);for(const rel of rels){assert.equal(hash(readFileSync(join(root,p,'files',rel))),manifest[rel].new);for(const [i,k] of ['core','raveno'].entries())assert.equal(hash(readFileSync(join(root,p,'fixtures',k,rel))),manifest[rel].old[i]);}});
for(const [kind,count] of [['core',4],['raveno',2]])test(`${kind}: upgrade, backup originals, no-op rerun, anchors preserved`,t=>{const {base,payload}=fixture(t,kind);const old=Object.fromEntries(rels.map(r=>[r,readFileSync(join(base,r))]));assert.equal(plan(base,payload).length,count);const result=apply(base,payload);assert.equal(result.count,count);for(const r of rels)if(hash(old[r])!==manifest[r].new)assert.deepEqual(readFileSync(join(result.backup,r)),old[r]);checkFinal(base);assert.equal(apply(base,payload).count,0);});
test('CRLF and UTF-8 BOM normalized for both supported baselines',t=>{for(const k of ['core','raveno']){const {base,payload}=fixture(t,k);for(const r of rels){const f=join(base,r);writeFileSync(f,'\uFEFF'+readFileSync(f,'utf8').replace(/\r?\n/g,'\r\n'));}assert.doesNotThrow(()=>apply(base,payload));assert.equal(plan(base,payload).length,0);}});
test('mixed known baseline and partially installed motion repaired without changing current targets',t=>{const {base,payload}=fixture(t);for(const r of [rels[0],rels[2]])put(join(base,r),readFileSync(join(root,p,'files',r)));assert.equal(apply(base,payload).count,2);checkFinal(base);});
test('unknown local edit refused; no other file changes',t=>{const {base,payload}=fixture(t);const file=join(base,rels[1]);writeFileSync(file,readFileSync(file,'utf8')+'\n/* local edit */');const before=rels.map(r=>readFileSync(join(base,r)));assert.throws(()=>apply(base,payload),/Local edit refused/);for(const [i,r] of rels.entries())assert.deepEqual(readFileSync(join(base,r)),before[i]);assert.equal(inspect(base)[1].state,'UNKNOWN');});
test('modified payload refused even if local file current',t=>{const {base,payload}=fixture(t);apply(base,payload);const f=join(payload,p,'files',rels[3]);writeFileSync(f,Buffer.concat([readFileSync(f),Buffer.from('x')]));assert.throws(()=>plan(base,payload),/Payload checksum/);checkFinal(base);});
test('missing baseline or required G14C2 anchor refused',t=>{const {base,payload}=fixture(t);rmSync(join(base,rels[3]));assert.throws(()=>plan(base,payload),/Install G14C.2 first/);put(join(base,rels[3]),readFileSync(join(root,p,'fixtures/core',rels[3])));rmSync(join(base,anchors[0]));assert.throws(()=>apply(base,payload),/Install G14C.2 first/);});
test('diagnostic distinguishes known baseline and missing targets without writes',t=>{const {base}=fixture(t);rmSync(join(base,rels[1]));assert.deepEqual(inspect(base).map(x=>x.state),['G14C2','MISSING','G14C2','G14C2']);assert.equal(existsSync(join(base,rels[1])),false);});
