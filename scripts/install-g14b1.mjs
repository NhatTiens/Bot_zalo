import {readFileSync,writeFileSync,existsSync,lstatSync,mkdirSync,copyFileSync,renameSync,rmSync,mkdtempSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export const digest=b=>createHash('sha256').update(b).digest('hex');
const normalized=b=>Buffer.from(b.toString('utf8').replace(/\r\n/g,'\n'));
const replaced=new Set(["apps/api/src/app.module.ts", "apps/api/src/database/prisma.service.ts", "apps/mobile/lib/ui/home.dart"]);
const added=new Set(["apps/api/prisma/migrations/20261210150000_billing_sandbox/migration.sql", "apps/api/src/billing/billing.controller.ts", "apps/api/src/billing/package.json", "apps/api/src/billing/rules.ts", "apps/api/test/billing.test.cjs", "apps/mobile/lib/ui/billing_panel.dart", "apps/mobile/test/g14_billing_test.dart", "docs/G14B1/README.md", "scripts/billing-pilot.mjs", "scripts/test-g14b1.ps1", "tests/g14b-billing.test.mjs"]);
export const anchors={"apps/api/prisma/migrations/20261210140000_subscription_pilot/migration.sql": "ab5493cfc98822e0aeb5e388d7bb366509885e08ddaa9f1343dca585a0d8d226", "apps/api/src/subscription/access.ts": "801a5474897192b52a35765d4027b7d5bf044646a0ab3155ee310f67584d90ea", "apps/api/src/subscription/rules.ts": "74fb3e37e368f00f765eb68ef4bd4791528c2bd0703a4e082510d34a8177f89a", "scripts/subscription-pilot.mjs": "90857da7969df7b14edb2425d440f8d893096093bea669c87c179dd32928b547"};
function safe(base,rel){let p=base;for(const x of rel.split('/')){if(!x||x==='..'||x==='.')throw Error('Invalid relative path');p=join(p,x);if(existsSync(p)&&lstatSync(p).isSymbolicLink())throw Error(`Refusing linked file: ${rel}`);}return p;}
const expectedBase={"apps/api/prisma/migrations/20261210150000_billing_sandbox/migration.sql": null, "apps/api/src/app.module.ts": "a1a50511fe82ab5e79b2ce8baeabb527a5b97e0b4e4e5b27ae18dad502ebc10c", "apps/api/src/billing/billing.controller.ts": null, "apps/api/src/billing/package.json": null, "apps/api/src/billing/rules.ts": null, "apps/api/src/database/prisma.service.ts": "94dd8762f682d2305714479444b9dc1098e55e707f13c2b2aa8ec857d7f13cb0", "apps/api/test/billing.test.cjs": null, "apps/mobile/lib/ui/billing_panel.dart": null, "apps/mobile/lib/ui/home.dart": "1e09f4619435d36a3190b3a02f8cce447e74b81a3869ef6d1a4e227179c8a624", "apps/mobile/test/g14_billing_test.dart": null, "docs/G14B1/README.md": null, "scripts/billing-pilot.mjs": null, "scripts/test-g14b1.ps1": null, "tests/g14b-billing.test.mjs": null};
const homePath='apps/mobile/lib/ui/home.dart';
const homeButton="if(w.role=='OWNER')OutlinedButton(onPressed:s.busy?null:()=>Navigator.of(context).push(MaterialPageRoute<void>(builder:(_)=>BillingPanel(session:s,workspace:w))),child:const Text('Gói dịch vụ và đơn thử nghiệm')),";
const homeImport="import 'billing_panel.dart';";
function matches(s,re){return [...s.matchAll(re)];}
function unique(s,re,name){const m=matches(s,re);if(m.length!==1)throw Error(`Home anchor ${name}: expected one, found ${m.length}`);return m[0];}
export function patchHome(s){
 const nl=s.includes('\r\n')?'\r\n':'\n';
 const org=unique(s,/^[ \t]*import\s+'organization_hub\.dart'\s*;[ \t]*(?=\r?$)/gm,'organization import');
 unique(s,/\bfinal\s+s\s*=\s*widget\.session\s*,\s*w\s*=\s*s\.selected\s*;/g,'session/workspace');
 const account=unique(s,/else\s+if\s*\(\s*tab\s*==\s*3\s*\)\s*\{\s*body\s*=\s*ListView\s*\(/g,'account branch');
 const next=unique(s,/else\s+if\s*\(\s*!personal\s*\)\s*\{\s*body\s*=\s*OrganizationHub\s*\(/g,'organization branch');
 const footer=unique(s,/^[ \t]*const\s+Text\(\s*'G12 • Bản thử nghiệm\. Kết nối Zalo cá nhân và Push thật chưa nghiệm thu\.'\s*,?\s*\)\s*,/gm,'account footer');
 if(!(org.index<account.index&&account.index<footer.index&&footer.index<next.index))throw Error('Home account anchor outside expected branch');
 const area=s.slice(account.index,next.index);
 unique(area,/OutlinedButton\(\s*onPressed\s*:\s*s\.busy\s*\?\s*null\s*:\s*logout\s*,\s*child\s*:\s*const\s+Text\(\s*'Đăng xuất'\s*,?\s*\)\s*,?\s*\)/g,'account logout');
 const imports=matches(s,/^[ \t]*import\s+'billing_panel\.dart'\s*;[ \t]*(?=\r?$)/gm);
 // Recognize the precise owner-only button, including Dart formatter line breaks/trailing commas.
 const buttons=matches(area,/if\s*\(\s*w\.role\s*==\s*'OWNER'\s*\)\s*OutlinedButton\(\s*onPressed\s*:\s*s\.busy\s*\?\s*null\s*:\s*\(\s*\)\s*=>\s*Navigator\.of\(\s*context\s*\)\.push\(\s*MaterialPageRoute<void>\(\s*builder\s*:\s*\(\s*_\s*\)\s*=>\s*BillingPanel\(\s*session\s*:\s*s\s*,\s*workspace\s*:\s*w\s*,?\s*\)\s*,?\s*\)\s*,?\s*\)\s*,\s*child\s*:\s*const\s+Text\(\s*'Gói dịch vụ và đơn thử nghiệm'\s*,?\s*\)\s*,?\s*\)\s*,/g);
 if(/\bbilling_panel\.dart\b|\bBillingPanel\b|Gói dịch vụ và đơn thử nghiệm/.test(s)){
   if(imports.length!==1||buttons.length!==1||matches(s,/\bBillingPanel\b/g).length!==1||matches(s,/\bbilling_panel\.dart\b/g).length!==1||matches(s,/Gói dịch vụ và đơn thử nghiệm/g).length!==1||imports[0].index>=account.index||account.index+buttons[0].index>=footer.index)throw Error('Partial or conflicting G14B1 Home integration');
   return s;
 }
 const indent=footer[0].match(/^[ \t]*/)[0];
 // Insert only the two new elements; all existing bytes and line endings survive.
 s=s.slice(0,footer.index)+indent+homeButton+nl+s.slice(footer.index);
 const at=org.index+org[0].length;
 return s.slice(0,at)+nl+homeImport+s.slice(at);
}
export function plan(base){
 for(const [rel,hash] of Object.entries(anchors)){const p=safe(base,rel);if(!existsSync(p)||digest(normalized(readFileSync(p)))!==hash)throw Error('G14A baseline missing or modified: '+rel);}
 const m=JSON.parse(readFileSync(safe(base,'updates/g14b1/manifest.json'),'utf8'));
 if(!m||typeof m!=='object'||Array.isArray(m)||Object.keys(m).length!==replaced.size+added.size)throw Error('Unexpected payload count');
 // Validate the entire manifest first; a local difference must not mask invalid entries.
 for(const [rel,item] of Object.entries(m)){if(!replaced.has(rel)&&!added.has(rel))throw Error('Unexpected file');if(!item||item.base!==expectedBase[rel]||!/^([a-f0-9]{64})$/.test(item.sha256)||(replaced.has(rel)?!/^([a-f0-9]{64})$/.test(item.base):item.base!==null))throw Error('Invalid manifest entry');}
 const files=new Map();
 for(const [rel,item] of Object.entries(m)){
   const b=readFileSync(safe(base,'updates/g14b1/files/'+rel));if(digest(b)!==item.sha256)throw Error(`Payload checksum: ${rel}`);
   const p=safe(base,rel);
   if(rel===homePath){
     if(!existsSync(p))throw Error(`Missing baseline: ${rel}`);
     const old=readFileSync(p);const patched=Buffer.from(patchHome(old.toString('utf8')));
     // On the canonical baseline the structural patch must reproduce the reviewed payload exactly.
     if(digest(normalized(old))===item.base&&!normalized(patched).equals(normalized(b)))throw Error('Home reference patch mismatch');
     files.set(rel,patched);continue;
   }
   if(existsSync(p)){const old=readFileSync(p);if(digest(normalized(old))!==digest(normalized(b))&&(!replaced.has(rel)||digest(normalized(old))!==item.base))throw Error(`Local file differs, not overwritten: ${rel}`);}else if(replaced.has(rel))throw Error(`Missing baseline: ${rel}`);
   files.set(rel,b);
 }
 return files;
}
export function apply(base,files){const changed=[...files].filter(([p,b])=>!existsSync(safe(base,p))||!normalized(readFileSync(safe(base,p))).equals(normalized(b)));if(!changed.length)return null;const parent=join(dirname(base),'G14B1-backups');mkdirSync(parent,{recursive:true});const backup=mkdtempSync(join(parent,'g14b1-'));const records=[];for(const [p] of changed){const dest=safe(base,p),old=existsSync(dest);if(old){mkdirSync(dirname(join(backup,p)),{recursive:true});copyFileSync(dest,join(backup,p));}records.push({p,old});}writeFileSync(join(backup,'manifest.json'),JSON.stringify(records,null,2));const done=[];try{for(const [p,b] of changed){const dest=safe(base,p);mkdirSync(dirname(dest),{recursive:true});const tmp=dest+'.g14b1-tmp';writeFileSync(tmp,b,{flag:'wx'});try{renameSync(tmp,dest);done.push(records.find(r=>r.p===p));}finally{if(existsSync(tmp))rmSync(tmp);}}}catch(e){for(const {p,old} of done.reverse()){if(old)copyFileSync(join(backup,p),safe(base,p));else rmSync(safe(base,p));}throw e;}return backup;}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{const files=plan(root);const changes=[...files].filter(([p,b])=>!existsSync(safe(root,p))||!normalized(readFileSync(safe(root,p))).equals(normalized(b)));if(!changes.length)console.log('G14B1 already installed.');else if(!process.argv.includes('--apply'))console.log('Preview only:\n'+changes.map(([p])=>p).join('\n'));else console.log('G14B1 applied. Backup: '+apply(root,files));}catch(e){console.error(e.message);process.exitCode=1;}}
