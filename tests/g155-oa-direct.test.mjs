import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {oaDirectConfig,signedOaDirect,oaDirectSourceAllowed} from '../apps/api/src/integration/oa-direct.ts';
import {pollConversation,parseConversation,lookupTaggedTestUser} from '../apps/api/src/integration/oa-poll.ts';
import {ingress} from '../apps/api/src/worker/rules.ts';
import {pilotReport} from '../apps/api/src/integration/pilot.ts';
import {allowed} from '../apps/customer-web/server.mjs';
const now=Date.now(),uid='11111111-1111-4111-8111-111111111111',wid='22222222-2222-4222-8222-222222222222';
const oa='9123456789123456789',sender='8123456789123456789',token='synthetic-test-token',secret='synthetic-secret-not-live';
const env={APP_ENV:'test',EXTERNAL_ACTIONS:'false',ZALO_OA_DIRECT_ENABLED:'true',G155_OA_DIRECT_AUTHORIZED:'true',ZALO_DIRECT_APP_ID:'1234',ZALO_DIRECT_OA_ID:oa,ZALO_DIRECT_ALLOWED_SENDERS:sender,ZALO_DIRECT_OWNER_ID:uid,ZALO_DIRECT_WORKSPACE_ID:wid,ZALO_DIRECT_MODE:'LOCAL_POLL',ZALO_DIRECT_ACCESS_TOKEN:token,ZALO_DIRECT_POLL_FROM:String(now-5000)};
const poll=oaDirectConfig(env),web=oaDirectConfig({...env,ZALO_DIRECT_MODE:'WEBHOOK',ZALO_DIRECT_OA_SECRET:secret});
const msg={src:1,time:now,type:'text',message:'BH123. Toán 11',message_id:'msg-1',from_id:sender,to_id:oa};
const event={app_id:'1234',recipient:{id:oa},sender:{id:sender},event_name:'user_send_text',message:{msg_id:'msg-1',text:msg.message},timestamp:String(now)};
function signed(e=event){const raw=Buffer.from(JSON.stringify(e));return [raw,'mac='+createHash('sha256').update(e.app_id).update(raw).update(e.timestamp).update(secret).digest('hex')];}
const res=(data)=>new Response(JSON.stringify({error:0,data}));
test('explicit authorization, mode, isolated staging, exact one sender and no push/GMF',()=>{
 assert.equal(oaDirectConfig({...env,ZALO_OA_DIRECT_ENABLED:'false'}),null);assert.equal(oaDirectConfig({...env,G155_OA_DIRECT_AUTHORIZED:'false'}),null);
 for(const k of ['G154_STAGING','G15_PILOT_DISPOSABLE','G153_DISPOSABLE'])assert.equal(oaDirectConfig({...env,[k]:'true'}),null);
 for(const x of [{PUSH_ENABLED:'true'},{ZALO_WEBHOOK_ENABLED:'true'},{ZALO_DIRECT_ALLOWED_SENDERS:sender+',123'},{ZALO_DIRECT_ACCESS_TOKEN:''},{ZALO_DIRECT_POLL_FROM:String(now+10000)},{ZALO_DIRECT_ALLOWED_SENDERS:'0123'}])assert.throws(()=>oaDirectConfig({...env,...x}));
 assert.equal(poll.mode,'LOCAL_POLL');assert.equal(web.mode,'WEBHOOK');assert.equal(oaDirectSourceAllowed(poll,{uid,wid},poll.group,sender),true);assert.equal(oaDirectSourceAllowed(poll,{uid,wid},poll.group,'other'),false);
});
test('official raw signature and 1-to-1 fields, mode isolation and freshness',()=>{
 const input=signedOaDirect(...signed(),web,now);
 assert.equal(input.source,'ZALO_OA_DIRECT');assert.equal(input.group,'oa-direct:'+oa);
 assert.throws(()=>signedOaDirect(...signed(),poll,now));
 assert.throws(()=>signedOaDirect(signed()[0],'mac='+'0'.repeat(64),web,now));
 const [raw,sig]=signed();assert.throws(()=>signedOaDirect(Buffer.concat([raw,Buffer.from(' ')]),sig,web,now));
 assert.throws(()=>signedOaDirect(...signed({...event,recipient:{id:'wrong'}}),web,now));
 assert.throws(()=>signedOaDirect(...signed({...event,timestamp:String(now-301000)}),web,now));
 assert.throws(()=>signedOaDirect(...signed({...event,oa_id:'wrong'}),web,now));
 assert.equal(signedOaDirect(...signed({...event,sender:{id:'no-consent'}}),web,now),null);
 assert.equal(signedOaDirect(...signed({...event,event_name:'user_send_group_text'}),web,now),null);
 assert.equal(signedOaDirect(...signed({...event,event_name:'oa_send_text'}),web,now),null);
 assert.throws(()=>signedOaDirect(...signed({...event,message:{...event.message,attachments:[]}}),web,now));
});
test('conversation filters non-inbound, other users, links/media and old data without ID rounding',()=>{
 const result=parseConversation([msg,{...msg,src:0},{...msg,from_id:'other'},{...msg,to_id:'other'},{...msg,time:now-6000},{...msg,type:'link'},{...msg,from_id:Number(sender)},{...msg,time:now+61000}],poll,now);
 assert.equal(result.length,1);assert.deepEqual(result[0],signedOaDirect(...signed(),web,now));
 assert.throws(()=>ingress(result[0]));assert.equal(ingress(result[0],'ZALO_OA_DIRECT').source,'ZALO_OA_DIRECT');
});
test('official GET profile and one exact conversation; no outbound calls, redirects or credentials in URL',async()=>{
 const calls=[];
 const inputs=await pollConversation(poll,async(url,init)=>{calls.push({url,init});return res(calls.length===1?{oaid:oa}:[msg]);},now);
 assert.equal(inputs.length,1);assert.equal(calls.length,2);
 assert.equal(calls[0].url,'https://openapi.zalo.me/v2.0/oa/getoa');
 const u=new URL(calls[1].url);assert.equal(u.origin,'https://openapi.zalo.me');assert.equal(u.pathname,'/v2.0/oa/conversation');assert.equal(u.searchParams.get('data'),'{"user_id":'+sender+',"offset":0,"count":10}');
 for(const c of calls){assert.equal(c.init.method,'GET');assert.equal(c.init.headers.access_token,token);assert.equal(c.init.redirect,'error');assert.ok(!c.url.includes(token));}
});
test('mismatched OA, API rejection, huge response or network failure stop safely',async()=>{
 let calls=0;
 await assert.rejects(()=>pollConversation(poll,async()=>{calls++;return res({oaid:'other'});}),e=>e.code==='OA_ID_MISMATCH_OR_UNKNOWN');assert.equal(calls,1);
 await assert.rejects(()=>pollConversation(poll,async()=>{throw Error('accidental '+token);}),e=>e.code==='OA_API_UNAVAILABLE'&&!e.message.includes(token));
 await assert.rejects(()=>pollConversation(poll,async()=>new Response(JSON.stringify({error:123,message:token}))),e=>e.code==='OA_API_REJECTED'&&!e.message.includes(token));
 await assert.rejects(()=>pollConversation(poll,async()=>res({oaid:oa,filler:'x'.repeat(262145)})));
});
test('redacted dashboard distinguishes OA direct source, config and readiness; webhook stays excluded',()=>{
 const base={botEnabled:true,workerEnabled:true,globalPaused:false,subscriptionAllowsWorker:true,heartbeatAt:new Date(now),configuredGroups:[poll.group],configuredGmfGroups:[],gmfConfigured:false,oaDirectConfigured:true,oaDirectMode:'LOCAL_POLL',oaDirectGroup:poll.group,oaDirectAllowedSenders:[sender],configuredSenders:[sender],jobs:[{sourceKind:'ZALO_OA_DIRECT',status:'DONE',createdAt:new Date(now)}],maxJobs:1000};
 const report=pilotReport(base,now);assert.equal(report.oaDirectReady,true);assert.equal(report.sources.oaDirect.count,1);assert.equal(report.sources.gmf.count,0);assert.equal(report.providerConnectionVerified,false);assert.ok(!JSON.stringify(report).includes(oa));assert.ok(!JSON.stringify(report).includes(sender));
 assert.equal(pilotReport({...base,globalPaused:true},now).oaDirectReady,false);assert.equal(pilotReport({...base,configuredSenders:['other']},now).oaDirectReady,false);
 assert.equal(allowed('POST','integrations/zalo/oa/poll'),true);assert.equal(allowed('POST','integrations/zalo/oa/webhook'),false);
});

test('optional UID lookup is limited to an explicitly labelled unique test user',async()=>{
 const calls=[];
 const mock=async(url,init)=>{calls.push(new URL(url));assert.equal(init.method,'GET');return res(calls.length===1?{oaid:oa}:{total:1,users:[{user_id:sender}]});};
 assert.equal(await lookupTaggedTestUser(poll,'G155-TEST-TUTOR',mock),sender);
 assert.equal(calls[1].pathname,'/v3.0/oa/user/getlist');
 assert.deepEqual(JSON.parse(calls[1].searchParams.get('data')),{offset:0,count:2,tag_name:'G155-TEST-TUTOR'});
 await assert.rejects(()=>lookupTaggedTestUser(poll,'',mock),e=>e.code==='OA_TEST_TAG_INVALID');
 let n=0;await assert.rejects(()=>lookupTaggedTestUser(poll,'G155-TEST-TUTOR',async()=>res(++n===1?{oaid:oa}:{total:2,users:[{user_id:sender},{user_id:'123'}]})),e=>e.code==='OA_TEST_TAG_NOT_UNIQUE');
});
