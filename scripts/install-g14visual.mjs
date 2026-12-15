import {readFileSync,writeFileSync,existsSync,lstatSync,mkdirSync,mkdtempSync,renameSync,unlinkSync} from 'node:fs';import {join,dirname,resolve,basename} from 'node:path';import {fileURLToPath} from 'node:url';import {createHash,randomUUID} from 'node:crypto';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export const manifest={
  "apps/customer-web/public/app.js": {
    "old": [
      "be5f7805d2fd2b84d0b02d4a1346dea2cc70b88b28c2ad6f2b6125ab2b18a634",
      "65a54a18ce79525273ade057fef7507c97abe011fed43e0403a759490e882415",
      "a2634b15ae11d7e31934be9e35e445d6d1cdd55e08f32eb243dffe80612642a1"
    ],
    "new": "35c3d7aa1de506800b4cf9301e933373222b348ed63ee23675001610116d2742"
  },
  "apps/customer-web/public/style.css": {
    "old": [
      "8e569be26562ff6216a054e27532510a2fdd2dd9d1c782ef0acc6fe51d3448e4",
      "6954fb3638d277ae85047bbe7880df8d94cc32cc6513da66a7a4d97a2a791170",
      "c67a00aba5d836264bae589855f3c8672ad4ef91c735e39208b737f51d88b5db"
    ],
    "new": "1a64346d2a013385c7bc0bde372a5ea3c54436d525f8ff7b247e696cc4955824"
  },
  "apps/customer-web/public/index.html": {
    "old": [
      "b414e0f9435939a6505308877abb27cd78168f4bea7dd1e0b75ea7c8e3adfe3c",
      "090a81c50ce0766c9426511c6a106b234fdb8a966117584e60d08631a74c1a3c",
      "090a81c50ce0766c9426511c6a106b234fdb8a966117584e60d08631a74c1a3c"
    ],
    "new": "a458fe06842ff80a5bb135490892e109fa5bc1e7194cae9f587b1a4c6dd8e086"
  },
  "apps/customer-web/public/manifest.webmanifest": {
    "old": [
      "cd7d5c47c32392a23304b6fc69c97b7f19af1078ffce298d713979cf073492fd",
      "8eb4634dc071cf01c6203ab3e0f37939cfc733e3fcd308caf504ea572a233969",
      "8eb4634dc071cf01c6203ab3e0f37939cfc733e3fcd308caf504ea572a233969"
    ],
    "new": "64365685f1658bc57f4ff60ac3ebf03e5cd0e6f7f1e1f0e876519d93387d8428"
  }
};
const digest=b=>createHash('sha256').update(b).digest('hex'),norm=b=>Buffer.from(b.toString('utf8').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n'));
function safe(base,rel){let p=base;for(const x of rel.split('/')){if(!x||x==='..'||x==='.')throw Error('Invalid path');p=join(p,x);if(existsSync(p)&&lstatSync(p).isSymbolicLink())throw Error('Linked path refused: '+rel);}return p;}
export function inspect(base){return Object.entries(manifest).map(([rel,h])=>{const target=safe(base,rel);if(!existsSync(target))return {rel,state:'MISSING',sha256:null};const bytes=readFileSync(target),sha256=digest(norm(bytes));return {rel,state:sha256===h.new?'CURRENT':sha256===h.old[0]?'G14C2':sha256===h.old[1]?'RAVENO':sha256===h.old[2]?'MOTION':'UNKNOWN',sha256};});}
export function plan(base,payloadRoot=root){
 const changes=[];
 // Verify all payloads before examining or changing any installed files.
 const verified=Object.entries(manifest).map(([rel,h])=>{const bytes=readFileSync(safe(payloadRoot,'updates/g14visual/files/'+rel));if(digest(bytes)!==h.new)throw Error('Payload checksum: '+rel);return {rel,h,bytes};});
 for(const {rel,h,bytes} of verified){const target=safe(base,rel);if(!existsSync(target))throw Error('Install G14C.2 first: '+rel);const old=readFileSync(target),hash=digest(norm(old));if(hash===h.new)continue;if(!h.old.includes(hash))throw Error('Local edit refused: '+rel+' (normalized SHA256: '+hash+'). Run --diagnose; no files changed.');changes.push({rel,target,old,bytes});}
 for(const rel of ['apps/customer-web/public/teaching.js','apps/customer-web/server.mjs'])if(!existsSync(safe(base,rel)))throw Error('Install G14C.2 first: '+rel);
 return changes;
}
export function apply(base,payloadRoot=root){const changes=plan(base,payloadRoot);if(!changes.length)return {count:0,backup:null};const backup=mkdtempSync(join(dirname(base),basename(base)+'-g14visual-backup-'));for(const x of changes)if(x.old){const p=safe(backup,x.rel);mkdirSync(dirname(p),{recursive:true});writeFileSync(p,x.old,{flag:'wx'});}const done=[];try{for(const x of changes){if(x.old?!existsSync(x.target)||!readFileSync(x.target).equals(x.old):existsSync(x.target))throw Error('Concurrent change: '+x.rel);mkdirSync(dirname(x.target),{recursive:true});const tmp=x.target+'.tmp-'+randomUUID();try{if(x.old){writeFileSync(tmp,x.bytes,{flag:'wx'});renameSync(tmp,x.target);}else writeFileSync(x.target,x.bytes,{flag:'wx'});}finally{if(existsSync(tmp))unlinkSync(tmp);}done.push(x);}}catch(e){for(const x of done.reverse())if(existsSync(x.target)&&readFileSync(x.target).equals(x.bytes)){if(x.old)writeFileSync(x.target,x.old);else unlinkSync(x.target);}throw e;}return {count:done.length,backup};}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{const args=process.argv.slice(2);if(args.length>1||args.some(x=>!['--apply','--diagnose'].includes(x)))throw Error('Unknown option');if(args.includes('--diagnose'))console.table(inspect(root));else if(args.includes('--apply'))console.log(JSON.stringify(apply(root)));else console.log('Preview: '+plan(root).map(x=>x.rel).join('\n'));}catch(e){console.error(e.message);process.exitCode=1;}}
