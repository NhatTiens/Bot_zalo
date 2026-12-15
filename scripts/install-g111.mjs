import {readFileSync,writeFileSync,existsSync,mkdirSync,mkdtempSync,copyFileSync,rmSync,renameSync,lstatSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const digest=b=>createHash('sha256').update(b).digest('hex');
export function once(s,re,replacement){const matches=[...s.matchAll(new RegExp(re.source,re.flags.replace('g','')+'g'))];if(matches.length!==1)throw Error(`Expected exactly one G11 anchor (${matches.length}): ${re.source}`);return s.replace(re,m=>typeof replacement==='function'?replacement(m):replacement);}
export function patchHub(s){
 if(s.includes('// G111 advanced entry')){if(!s.includes('G111Panel('))throw Error('Incomplete G111 hub');return s;}
 s=once(s,/import\s+'g11_push_entry\.dart'\s*;/,m=>m+"\nimport 'g111_panel.dart';\nimport 'g111_push_host.dart';");
 s=once(s,/pageButton\(\s*'integration'\s*,\s*'Kết nối & thiết bị'\s*,\s*Icons\.link\s*\)/,m=>`// G111 advanced entry\n        Card(child:ListTile(leading:const Icon(Icons.dashboard_customize_outlined),title:const Text('Gia sư nâng cao'),trailing:const Icon(Icons.chevron_right),onTap:busy?null:()=>Navigator.of(context).push(MaterialPageRoute<void>(builder:(_)=>G111Panel(session:widget.session,workspace:widget.workspace))))),${m}`);
 s=once(s,/if\(\s*j\['deviceRegistered'\]\s*==\s*true\s*\)\s*button\(\s*'Thu hồi thiết bị'/,m=>m.replace(/if\(\s*/, 'if(!nativePushEnabled && '));
 return once(s,/'ADVANCE_MONTH'\s*:\s*'Theo tháng'\s*,?\s*\}\s*\)/,m=>m.replace(/,?\s*\}\s*\)$/ ,",'PACKAGE':'Theo gói'})"));
}
export function patchApi(s){
 if(s.includes('// G111 XLSX export'))return s;
 s=once(s,/req\.headers\['Accept'\]\s*=\s*'application\/json'\s*;/,`// G111 XLSX export: only this authenticated POST can return a binary envelope.
    final xlsx = method == 'POST' && path == 'data/export' && body?['format'] == 'xlsx';
    req.headers['Accept'] = xlsx ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/json';`);
 return once(s,/return\s+object\(jsonDecode\(utf8\.decode\(res\.bodyBytes\)\)\)\s*;/,`if (xlsx) {
        final contentType = (res.headers['content-type'] ?? '').split(';').first.trim().toLowerCase();
        final b = res.bodyBytes;
        if (contentType != 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || b.length < 4 || b[0] != 0x50 || b[1] != 0x4b || b[2] != 3 || b[3] != 4) {
          throw const ApiFailure(502);
        }
        return {'xlsxBase64': base64Encode(b)};
      }
      return object(jsonDecode(utf8.decode(res.bodyBytes)));`);
}
export function patchCalendar(s){
 if(s.includes('exceptionId?:string;hasMakeup?:boolean;'))return s;
 s=once(s,/originalKey\?:string;version\?:number(?=;?})/,'originalKey?:string;version?:number;exceptionId?:string;hasMakeup?:boolean;');
 return once(s,/originalKey:id,version:e\?\.version\?\?1\}/,'originalKey:id,version:e?.version??1,...(!matching&&e?{exceptionId:e.id,hasMakeup:e.makeupDate!==null}:{})}');
}
export function patchCalendarHttp(s){
 if(s.includes('// G111 calendar metadata'))return s;
 s=once(s,/const eid=r\.data\.id;/,m=>m+`\n // G111 calendar metadata\n const missed=await req(a,'GET',\`/calendar/lessons?from=\${d}&until=\${until}\`);assert.equal(missed.status,200);const original=missed.data.items.find(x=>x.id===lesson.id);assert.equal(original.exceptionId,eid);assert.equal(original.hasMakeup,false);assert.equal(original.version,2);`);
 return once(s,/assert\.equal\(r\.data\.items\.find\(x=>x\.kind==='MAKEUP'\)\.originalKey,lesson\.id\);/,m=>m+`assert.equal(r.data.items.find(x=>x.id===lesson.id).hasMakeup,true);`);
}
export function patchMain(s){
 if(s.includes("import 'ui/g111_push_host.dart';"))return s;
 s=once(s,/import\s+'ui\/home\.dart'\s*;/,m=>m+"\nimport 'ui/g111_push_host.dart';");
 return once(s,/return\s+Home\(session:\s*s\s*,\s*key:\s*ValueKey\(s\.generation\)\s*,\s*theme:\s*ref\.watch\(themeProvider\)\s*,\s*onTheme:\s*\(mode\)\s*=>\s*ref\.read\(themeProvider\.notifier\)\.state\s*=\s*mode\s*,?\s*\)\s*;/,m=>`return G111PushHost(session:s,key:ValueKey(s.generation),child:${m.replace(/^return\s+/,'').replace(/;\s*$/,'')});`);
}
function safeFile(directory,rel){const parts=rel.split('/');let d=directory;for(const part of parts){d=join(d,part);if(existsSync(d)&&lstatSync(d).isSymbolicLink())throw Error(`Refusing symlink ${rel}`);}return d;}
const patchers={'apps/mobile/lib/ui/tutor_hub.dart':patchHub,'apps/mobile/lib/core/api.dart':patchApi,'apps/mobile/lib/main.dart':patchMain,'apps/api/src/calendar/rules.ts':patchCalendar,'apps/api/test/calendar.test.cjs':patchCalendarHttp};
const permitted=new Set(['apps/mobile/lib/ui/g111_panel.dart','apps/mobile/lib/ui/g111_files.dart','apps/mobile/lib/ui/g111_push_host.dart','apps/mobile/test/g111_panel_test.dart','tests/g111-calendar.test.mjs']);
export function plan(directory){const manifest=JSON.parse(readFileSync(join(directory,'updates/g111/manifest.json'),'utf8'));if(Object.keys(manifest).length!==permitted.size)throw Error('Unexpected payload count');const files=new Map();for(const [rel,hash] of Object.entries(manifest)){if(!permitted.has(rel)||!/^\w{64}$/.test(hash))throw Error('Unexpected payload');const b=readFileSync(safeFile(directory,'updates/g111/files/'+rel));if(digest(b)!==hash)throw Error(`Payload checksum mismatch: ${rel}`);const dest=safeFile(directory,rel);if(existsSync(dest)&&!readFileSync(dest).equals(b))throw Error(`Existing G111 file differs: ${rel}`);files.set(rel,b);}for(const [rel,patch] of Object.entries(patchers)){const dest=safeFile(directory,rel);files.set(rel,Buffer.from(patch(readFileSync(dest,'utf8'))));}return files;}
export function apply(directory,files){const changed=[...files].filter(([p,b])=>!existsSync(join(directory,p))||!readFileSync(join(directory,p)).equals(b));if(!changed.length)return null;
 const cache=join(dirname(directory),'G111-backups');mkdirSync(cache,{recursive:true});const backup=mkdtempSync(join(cache,'g111-'));const records=[];
 // Complete backup before any mutation; preserve all files outside the explicit plan.
 for(const [p] of changed){const dest=safeFile(directory,p),old=existsSync(dest);if(old){mkdirSync(dirname(join(backup,p)),{recursive:true});copyFileSync(dest,join(backup,p));}records.push({p,old});}
 writeFileSync(join(backup,'manifest.json'),JSON.stringify(records,null,2));
 const done=[];try{for(const [p,b] of changed){const dest=safeFile(directory,p);mkdirSync(dirname(dest),{recursive:true});const temp=dest+'.g111-tmp';writeFileSync(temp,b,{flag:'wx'});try{renameSync(temp,dest);done.push(records.find(r=>r.p===p));}finally{if(existsSync(temp))rmSync(temp);}}return backup;}catch(e){for(const {p,old} of done.reverse()){if(old)copyFileSync(join(backup,p),join(directory,p));else rmSync(join(directory,p));}throw e;}}
function main(){const files=plan(root);const changed=[...files].filter(([p,b])=>!existsSync(join(root,p))||!readFileSync(join(root,p)).equals(b));if(!changed.length){console.log('G11.1 already installed.');return;}if(!process.argv.includes('--apply')){console.log('Preview only:\n'+changed.map(([p])=>p).join('\n'));return;}console.log(`G11.1 applied. Backup: ${apply(root,files)}`);}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{main();}catch(e){console.error(e.message);process.exitCode=1;}}
