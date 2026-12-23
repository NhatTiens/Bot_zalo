import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {groupKey,loadGroups,validSelection,selectText} from '../apps/zalo-personal/source.mjs';
import {runProvider} from '../apps/zalo-personal/provider.mjs';
import {createBridge} from '../apps/zalo-personal/bridge.mjs';
import {personalCommand,preparePersonal} from '../apps/api/src/integration/personal.ts';
import {ingress} from '../apps/api/src/worker/rules.ts';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const t=Date.now(),owner='123456',id='9876543210011223344',key=groupKey(owner,id),selected=new Set([key]);
const message={type:1,isSelf:false,threadId:id,data:{uidFrom:'2222',msgId:'451',idTo:id,ts:String(t),content:'BH157. Toán 11\nOnline\nHP: 350k/b'}};
const read=e=>selectText(e,owner,selected,t-1000,t);
const update=fields=>({...message,data:{...message.data,...fields}});
const item=read(message);
test('selected incoming text, no mention, separate sender, no raw ID forwarded',()=>{
 assert.equal(item.group,key);assert.equal(item.message,message.data.content);
 assert.equal(read(update({uidFrom:'3333'})).group,key);
 assert.notEqual(item.sender,read(update({uidFrom:'3333'})).sender);
 assert.ok(!JSON.stringify(item).includes(id));
 assert.notEqual(groupKey('555',id),key);
 assert.deepEqual(item,read(message));
 assert.notEqual(item.eventId,read(update({msgId:'452'})).eventId);
});
test('reject private, self, unknown, stale, media and revoked group before parsing',()=>{
 for(const e of [{...message,type:0},{...message,isSelf:true},update({uidFrom:owner}),update({uidFrom:'0'}),
  update({ts:String(t-400000)}),update({ts:'x'}),update({ts:t+40000}),update({msgId:''}),update({idTo:'999'}),
  update({content:{title:'abc'}}),update({content:' '}),update({content:'a'.repeat(12001)})])assert.equal(read(e),null);
 assert.equal(read({type:1,threadId:'222',isSelf:false,get data(){throw Error('Do not inspect');}}),null);
 assert.equal(selectText(message,owner,new Set(),t-1000,t),null);
});
test('load groups in batches and never return membership or contact data',async()=>{
 const ids=Array.from({length:43},(_,i)=>String(i+10)),sizes=[];
 const result=await loadGroups({getAllGroups:async()=>({gridVerMap:Object.fromEntries(ids.map(id=>[id,'0']))}),
 getGroupInfo:async p=>{sizes.push(p.length);return {gridInfoMap:Object.fromEntries(p.map(id=>[id,{name:'Tên '+id,groupId:id,memVerList:['SECRET']}]))};}},owner);
 assert.deepEqual(sizes,[20,20,3]);assert.equal(result.items.length,43);assert.equal(result.missing,0);
 assert.ok(!JSON.stringify(result).includes('SECRET'));
 assert.ok(validSelection([result.items[0].key],result.items));
 for(const bad of [[],[key],[key,key],null])assert.equal(validSelection(bad,result.items),false);
});
test('commands cannot submit credentials or synthesize live events',()=>{
 assert.equal(personalCommand({action:'watch',groups:[key],epoch:1}).action,'watch');
 assert.equal(personalCommand({action:'pause'}).action,'pause');
 for(const cmd of [{action:'watch'},{action:'watch',groups:[id],epoch:1},{action:'connect',cookie:'no'},{action:'send'},{action:'connect',message:'hi'}])assert.throws(()=>personalCommand(cmd));
 assert.equal(preparePersonal(item,false).source,'ZALO_PERSONAL_QR');
 assert.equal(preparePersonal(item,true).source,'PERSONAL_DEMO');
 assert.equal(preparePersonal({...item,message:'Chào cả nhà'},false),null);
 assert.throws(()=>ingress({...item,source:'ZALO_PERSONAL_QR',authorized:true}));
});
const events={QRCodeGenerated:0,QRCodeExpired:1,QRCodeScanned:2,QRCodeDeclined:3,GotLoginInfo:4};
function fixture(){
 const stream=new EventEmitter(),out=[],failures=[],saved=[];
 stream.start=()=>stream.emit('connected');
 const api={getOwnId:()=>owner,getAllGroups:async()=>({gridVerMap:{[id]:1}}),getGroupInfo:async()=>({gridInfoMap:{[id]:{name:'Toán'}}}),listener:stream};
 const f={events,api,stream,out,failures,saved,remember:true,resume:false,
  vault:{saveVault:x=>saved.push(x),readVault:()=>saved.at(-1)},
  client:{loginQR:async(_,cb)=>{cb({type:0,data:{image:'test-image',token:'PRIVATE'}});cb({type:2,data:{display_name:'PRIVATE'}});cb({type:4,data:{cookie:['PRIVATE']}});return api;}},
  emit:m=>out.push(m),fail:s=>failures.push(s),listen:cb=>f.command=cb};
 return f;
}
test('simulated QR, groups, explicit watch, first listing and pause. No session in IPC',async()=>{
 const f=fixture();await runProvider(f);
 assert.equal(f.saved.length,1);assert.deepEqual(f.failures,[]);
 assert.deepEqual(f.out.map(x=>x.kind),['qr','scanned','loading','groups']);
 const emit=()=>f.stream.emit('message',update({ts:Date.now()}));
 emit();assert.ok(!f.out.some(m=>m.kind==='text'));
 f.command({kind:'watch',groups:[key],epoch:2});emit();
 f.command({kind:'pause'});emit();
 assert.equal(f.out.filter(m=>m.kind==='text').length,1);
 assert.equal(f.out.at(-1).epoch,2);assert.ok(!JSON.stringify(f.out).includes('PRIVATE'));
 assert.deepEqual(f.saved.at(-1).groups,[key]);
});
test('remembered account restores choices without starting a listener and blocks account mismatch',async()=>{
 const f=fixture();await runProvider(f);
 f.command({kind:'watch',groups:[key],epoch:1});f.resume=true;
 f.client.login=async()=>f.api;await runProvider(f);
 assert.deepEqual(f.out.at(-1).suggested,[key]);
 f.api.getOwnId=()=>'777';await runProvider(f);assert.equal(f.failures.at(-1),'SESSION_EXPIRED');
});
test('expiry and denial return fixed errors without secret logging or disk fallback',async()=>{
 for(const [type,label] of [[1,'QR_EXPIRED'],[3,'QR_DECLINED']]){
  const f=fixture();f.client.loginQR=async(_,cb)=>cb({type,actions:{abort(){throw Error('PRIVATE');}}});
  await runProvider(f);assert.deepEqual(f.failures,[label]);assert.equal(f.saved.length,0);
 }
 const f=fixture();f.remember=false;await runProvider(f);assert.equal(f.saved.length,0);
 const g=fixture();g.vault.saveVault=()=>{throw Error('PRIVATE');};await runProvider(g);
 assert.ok(g.out.some(m=>m.kind==='vaultError'));assert.ok(!JSON.stringify(g.out).includes('PRIVATE'));
});
test('disconnect clears QR, pause discards queued work, stale commands cannot restart',async()=>{
 const child=Object.assign(new EventEmitter(),{connected:true,send(){},kill(){}});
 const b=createBridge({spawn:()=>child}),received=[];
 b.bind(async x=>{received.push(x);return {state:'DONE',matches:[]};});
 b.connect(false);child.emit('message',{kind:'qr',image:'iVBORw0KGgoAAA'});
 assert.equal(b.snapshot().phase,'QR');b.disconnect();assert.equal(b.snapshot().qr,null);
 b.connect(false);child.emit('message',{kind:'groups',items:[{key,name:'A'}],suggested:[],missing:0,tag:'test'});
 const epoch=b.snapshot().epoch;
 assert.equal(b.watch([key],epoch-1),false);assert.equal(b.watch([key],epoch),true);
 const n=b.snapshot().epoch;child.emit('message',{kind:'online',epoch:n});
 child.emit('message',{kind:'text',epoch:n,input:item});b.pause();
 await new Promise(r=>setImmediate(r));assert.deepEqual(received,[]);
 assert.equal(b.simulate('sample'),false);b.disconnect();child.emit('message',{kind:'online',epoch:n});
 assert.equal(b.snapshot().phase,'IDLE');assert.equal(b.snapshot().items.length,0);
});
test('DPAPI local round trip with a synthetic session only',{skip:process.platform!=='win32'},async()=>{
 const temp=mkdtempSync(join(tmpdir(),'tutor-vault-test-')),old=process.env.LOCALAPPDATA;
 try{
  process.env.LOCALAPPDATA=temp;
  const v=await import('../apps/zalo-personal/vault.mjs');
  const data={v:1,session:{fake:'TEST_MARKER_FOR_WINDOWS'},groups:[key]};
  v.saveVault(data);assert.deepEqual(v.readVault(),data);
  assert.ok(!readFileSync(join(temp,'AutoTutor','G157','personal-v1.bin')).includes('TEST_MARKER_FOR_WINDOWS'));
  v.forgetVault();assert.equal(v.hasVault(),false);
 }finally{if(old===undefined)delete process.env.LOCALAPPDATA;else process.env.LOCALAPPDATA=old;rmSync(temp,{recursive:true,force:true});}
});
