import test from 'node:test';
import assert from 'node:assert/strict';
import {botPlatformConfig,botPlatformSource,botPlatformSourceAllowed,verifyBot,verifyNoWebhook,preflightBotPolling,botErrorLabel,nextBotUpdate,readBotText,isPairingMessage,mapBotUpdate,BotProviderError} from '../apps/api/src/integration/bot-platform.ts';
import {ingress} from '../apps/api/src/worker/rules.ts';
import {pilotReport} from '../apps/api/src/integration/pilot.ts';
import {readConfig} from '../apps/api/src/foundation/config.ts';
const now=Date.now(),uid='10000000-0000-4000-8000-000000000001',wid='20000000-0000-4000-8000-000000000001',token='fake:synthetic_bot_token',bid='1234567890123456789',sender='user.test_1',chat=sender;
const env={APP_ENV:'test',HOST:'127.0.0.1',EXTERNAL_ACTIONS:'false',G156_LOCAL_DISPOSABLE:'true',G156_BOT_ENABLED:'true',G156_BOT_AUTHORIZED:'true',G156_BOT_TOKEN:token,G156_BOT_ID:bid,G156_CHAT_ID:chat,G156_SENDER_ID:sender,G156_CHAT_TYPE:'PRIVATE',G156_POLL_FROM:String(now-1000),G156_OWNER_ID:uid,G156_WORKSPACE_ID:wid,DATABASE_URL:'postgresql://tutor_app:fake@127.0.0.1:55480/tutor_test'};
const cfg=botPlatformConfig(env),group=botPlatformConfig({...env,G156_CHAT_TYPE:'GROUP',G156_CHAT_ID:'group.test',G156_GROUP_CONSENT:'true'});
const msg={event_name:'message.text.received',message:{message_id:'m1',date:now,message_type:'CHAT_TEXT',from:{id:sender,is_bot:false},chat:{id:chat,chat_type:'PRIVATE'},text:'BH156. Toán 11\nOnline\nYêu cầu: SV nam KN\nLịch: 2b/tuần 90p/b, T2,4 tối 7h30\nHP: 250k/b\nPhí: 0%'}};
const event=(m)=>({...msg,message:{...msg.message,...m}});
const res=(result)=>new Response(JSON.stringify({ok:true,result}));
const rejectCode=(code)=>e=>e instanceof BotProviderError&&e.code===code&&!e.message.includes(token);
test('default off and narrow isolated runtime',()=>{
 assert.equal(botPlatformConfig({}),null);assert.equal(botPlatformConfig({...env,G156_BOT_AUTHORIZED:'false'}),null);
 assert.equal(cfg.chatType,'PRIVATE');assert.equal(group.chatType,'GROUP');
 for(const [k,v] of Object.entries({G154_STAGING:'true',G15_PILOT_DISPOSABLE:'true',G153_DISPOSABLE:'true',G155_LOCAL_DISPOSABLE:'true',G156_LOCAL_DISPOSABLE:'false',PUSH_ENABLED:'true',ZALO_WEBHOOK_ENABLED:'true',G15_GMF_AUTHORIZED:'true',ZALO_OA_DIRECT_ENABLED:'true',G155_OA_DIRECT_AUTHORIZED:'true',EXTERNAL_ACTIONS:'true',HOST:'0.0.0.0',APP_ENV:'production',G156_BOT_TOKEN:'https://evil.test',G156_CHAT_ID:'different',G156_POLL_FROM:String(now+60000)}))assert.throws(()=>botPlatformConfig({...env,[k]:v}),undefined,k);
 assert.throws(()=>botPlatformConfig({...env,G156_CHAT_TYPE:'GROUP',G156_CHAT_ID:'group.test'}));
 assert.throws(()=>readConfig({...env,DATABASE_URL:'postgresql://tutor_app:fake@127.0.0.1:55480/tutor_dev'}));
 assert.throws(()=>readConfig({...env,G154_STAGING:'true'}));assert.equal(readConfig(env).host,'127.0.0.1');
});
test('stable hashed source, exact actor and provider provenance',()=>{
 assert.deepEqual(botPlatformSource(bid,'PRIVATE',chat,sender),{group:cfg.group,sender:cfg.sender});
 assert.ok(cfg.group.length<=100&&cfg.sender.length<=100);assert.ok(!cfg.group.includes(chat));assert.ok(!cfg.sender.includes(sender));
 assert.ok(botPlatformSourceAllowed(cfg,{uid,wid},cfg.group,cfg.sender));
 assert.equal(botPlatformSourceAllowed(cfg,{uid,wid:'another'},cfg.group,cfg.sender),false);
 assert.equal(botPlatformSourceAllowed(cfg,{uid,wid},cfg.group,'another'),false);
 const mapped=mapBotUpdate(msg,cfg,now);assert.ok(mapped);assert.equal(mapped.source,'ZALO_BOT_PLATFORM');
 assert.throws(()=>ingress(mapped));assert.equal(ingress(mapped,'ZALO_BOT_PLATFORM').source,'ZALO_BOT_PLATFORM');
 assert.deepEqual(mapBotUpdate(msg,cfg,now),mapped);
 assert.notEqual(mapBotUpdate(event({message_id:'m2'}),cfg,now).eventId,mapped.eventId);
});
test('private pairing only with fresh exact challenge; never ingest pairing',()=>{
 const challenge='G156-PAIR-'+'a'.repeat(24),p=readBotText(event({text:challenge}),now,now-1000);
 assert.ok(isPairingMessage(p,challenge,'PRIVATE'));assert.ok(!isPairingMessage(p,challenge,'GROUP'));
 assert.ok(!isPairingMessage({...p,text:'x '+challenge},challenge,'PRIVATE'));
 assert.equal(mapBotUpdate(event({text:challenge}),cfg,now),null);
 assert.equal(readBotText(event({date:now-1001}),now,now-1000),null);
 assert.equal(readBotText(event({date:now+61000}),now),null);
});
test('ignore other chats/senders, bots, attachments, invalid timestamps and old updates',()=>{
 for(const v of [
  {...msg,event_name:'message.image.received'},event({from:{id:sender,is_bot:true}}),event({from:{id:'other',is_bot:false},chat:{id:'other',chat_type:'PRIVATE'}}),
  event({chat:{id:'other',chat_type:'PRIVATE'}}),event({chat:{id:'group.test',chat_type:'GROUP'}}),
  event({message_type:'CHAT_PHOTO'}),event({text:'\0'}),event({text:' '.repeat(20)}),event({text:'x'.repeat(12001)}),
  event({date:now-1001}),event({date:now+61000}),event({date:'123'}),event({message_id:'a/b'}),event({from:{id:sender}})
 ])assert.equal(mapBotUpdate(v,cfg,now),null);
});
test('group beta is a distinct approved chat + sender; strip mention line for parser',()=>{
 const challenge='G156-PAIR-'+'b'.repeat(24),groupEvent=event({chat:{id:'group.test',chat_type:'GROUP'},text:'@Bot Test '+challenge});
 assert.ok(isPairingMessage(readBotText(groupEvent,now),challenge,'GROUP'));
 assert.equal(mapBotUpdate(groupEvent,group,now),null);
 const listing=event({chat:{id:'group.test',chat_type:'GROUP'},text:'@Bot Tutor\n'+msg.message.text});
 assert.equal(mapBotUpdate(listing,group,now).message,msg.message.text);
 assert.equal(mapBotUpdate(listing,cfg,now),null);
 assert.equal(mapBotUpdate({...listing,message:{...listing.message,from:{id:'outsider',is_bot:false}}},group,now),null);
});
test('fixed HTTPS endpoint and method, no redirects, no outbound',async()=>{
 const calls=[];const http=async(url,o)=>{calls.push([url,o]);return url.endsWith('/getMe')?res({id:bid,can_join_groups:false}):url.endsWith('/getWebhookInfo')?res({url:''}):res(msg);};
 assert.deepEqual(await verifyBot(token,undefined,http),{botId:bid,canJoinGroups:false});await verifyNoWebhook(token,undefined,http);
 assert.deepEqual(await nextBotUpdate(token,undefined,http),msg);
 assert.deepEqual(calls.map(([u])=>u),['getMe','getWebhookInfo','getUpdates'].map(m=>'https://bot-api.zaloplatforms.com/bot'+token+'/'+m));
 for(const [,o] of calls)assert.equal(o.method,'POST'),assert.equal(o.redirect,'error'),assert.ok(o.signal);
 assert.deepEqual(JSON.parse(calls[2][1].body),{timeout:10});
});
test('normal empty poll HTTP or JSON 408, malformed and secret-safe failures',async()=>{
 assert.equal(await nextBotUpdate(token,undefined,async()=>new Response(null,{status:408})),null);
 assert.equal(await nextBotUpdate(token,undefined,async()=>new Response(JSON.stringify({ok:false,error_code:408}))),null);
 assert.equal(await nextBotUpdate(token,undefined,async()=>res(null)),null);
 await assert.rejects(verifyBot(token,undefined,async()=>new Response(null,{status:401})),rejectCode('TOKEN_REJECTED'));
 await assert.rejects(nextBotUpdate(token,undefined,async()=>new Response(null,{status:429})),rejectCode('RATE_LIMITED'));
 await assert.rejects(nextBotUpdate(token,undefined,async()=>{throw Error('secret '+token);}),rejectCode('NETWORK_ERROR'));
 await assert.rejects(nextBotUpdate(token,undefined,async()=>res({})),rejectCode('UNKNOWN_SCHEMA'));
 await assert.rejects(nextBotUpdate(token,undefined,async()=>new Response('x'.repeat(270000))),rejectCode('UNKNOWN_SCHEMA'));
 await assert.rejects(verifyNoWebhook(token,undefined,async()=>res({url:'https://private.example/webhook'})),rejectCode('WEBHOOK_ACTIVE'));
});
test('dashboard aggregate counts, no identifiers or secret, blocks denied sender or stop',()=>{
 const base={botEnabled:true,workerEnabled:true,globalPaused:false,subscriptionAllowsWorker:true,heartbeatAt:new Date(now),configuredGroups:[cfg.group],configuredSenders:[cfg.sender],configuredGmfGroups:[],gmfConfigured:false,botPlatformConfigured:true,botPlatformGroup:cfg.group,botPlatformSender:cfg.sender,botPlatformVerified:true,botPlatformState:'CONNECTED',jobs:[{sourceKind:'ZALO_BOT_PLATFORM',status:'DONE',createdAt:new Date(now)}],maxJobs:1000};
 const v=pilotReport(base,now);assert.equal(v.botPlatformReady,true);assert.equal(v.botPlatformVerified,true);assert.equal(v.sources.botPlatform.count,1);assert.equal(v.externalZaloSend,false);assert.ok(!JSON.stringify(v).includes(cfg.group));assert.ok(!JSON.stringify(v).includes(token));
 assert.equal(pilotReport({...base,globalPaused:true},now).botPlatformReady,false);assert.equal(pilotReport({...base,configuredSenders:[]},now).botPlatformReady,false);
});

test('webhook preflight failure exposes only method and numeric status, strict by default',async()=>{
 const body=JSON.stringify({ok:false,error_code:'404',description:'secret '+token+' https://private.example/webhook'});
 await assert.rejects(preflightBotPolling(token,false,undefined,async()=>new Response(body,{status:404})),e=>{
  assert.equal(botErrorLabel(e),'PROVIDER_REJECTED method=getWebhookInfo HTTP=404 providerCode=404');
  assert.ok(!JSON.stringify(e).includes(token));assert.ok(!botErrorLabel(e).includes('private.example'));return true;
 });
 await assert.rejects(nextBotUpdate(token,undefined,async()=>new Response(body)),e=>{
  assert.equal(botErrorLabel(e),'PROVIDER_REJECTED method=getUpdates HTTP=200 providerCode=404');return true;
 });
});
test('explicit dedicated-polling fallback is limited to inconclusive webhook read, not a false OK',async()=>{
 const calls=[];
 const http=async(url,o)=>{calls.push([url.split('/').at(-1),o.method]);return new Response(JSON.stringify({ok:false,error_code:400,description:token}));};
 assert.deepEqual(await preflightBotPolling(token,true,undefined,http),{state:'UNCONFIRMED',diagnostic:'PROVIDER_REJECTED method=getWebhookInfo HTTP=200 providerCode=400'});
 assert.deepEqual(calls,[['getWebhookInfo','POST']]);
 assert.deepEqual(await preflightBotPolling(token,true,undefined,async()=>new Response(null,{status:404})),{state:'UNCONFIRMED',diagnostic:'PROVIDER_REJECTED method=getWebhookInfo HTTP=404'});
 assert.deepEqual(await preflightBotPolling(token,false,undefined,async()=>res({url:''})),{state:'CONFIRMED'});
 assert.deepEqual(await preflightBotPolling(token,false,undefined,async()=>res(null)),{state:'CONFIRMED'});
 // Fallback authorizes no settings changes and does not suppress the provider's polling error.
 await assert.rejects(nextBotUpdate(token,undefined,async()=>new Response(null,{status:400})),rejectCode('PROVIDER_REJECTED'));
});
test('opt-in never proceeds after explicit active webhook, auth, quota, maintenance or unknown schema',async()=>{
 const cases=[
  ['WEBHOOK_ACTIVE',()=>res({url:'https://private.example/webhook'})],
  ['WEBHOOK_ACTIVE',()=>new Response(JSON.stringify({ok:false,error_code:400,result:{url:'https://private.example/webhook'}}),{status:400})],
  ['TOKEN_REJECTED',()=>new Response(null,{status:401})],
  ['TOKEN_REJECTED',()=>new Response(JSON.stringify({ok:false,error_code:401}),{status:400})],
  ['RATE_LIMITED',()=>new Response(JSON.stringify({ok:false,error_code:429}))],
  ['PROVIDER_REJECTED',()=>new Response(null,{status:503})],
  ['PROVIDER_REJECTED',()=>new Response(JSON.stringify({ok:false,error_code:503}),{status:403})],
  ['PROVIDER_REJECTED',()=>new Response(JSON.stringify({ok:false,error_code:token}))],
  ['UNKNOWN_SCHEMA',()=>res({})],
  ['UNKNOWN_SCHEMA',()=>new Response('unrecognized')],
  ['NETWORK_ERROR',()=>{throw Error(token)}]
 ];
 for(const [code,http] of cases)await assert.rejects(preflightBotPolling(token,true,undefined,http),rejectCode(code));
 const ac=new AbortController();ac.abort();
 await assert.rejects(preflightBotPolling(token,true,ac.signal,async()=>new Response(null,{status:404})),rejectCode('PROVIDER_REJECTED'));
});
