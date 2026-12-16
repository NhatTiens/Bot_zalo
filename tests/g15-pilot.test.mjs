import test from 'node:test';
import assert from 'node:assert/strict';
import {pilotReport,pilotJobSelect} from '../apps/api/src/integration/pilot.ts';
import {zaloConfig} from '../apps/api/src/integration/rules.ts';
import {allowed} from '../apps/customer-web/server.mjs';
const now=Date.parse('2026-12-16T08:00:00Z');
const base={botEnabled:true,workerEnabled:true,globalPaused:false,subscriptionAllowsWorker:true,heartbeatAt:new Date(now),configuredGroups:['private-group'],configuredGmfGroups:['private-group'],gmfConfigured:true,jobs:[],maxJobs:1000};
test('G15.2 redacted exact aggregate, not provider proof',()=>{
 const jobs=[{sourceKind:'ZALO_GMF',status:'DONE',createdAt:new Date(now-5000),message:'secret'},{sourceKind:'MANUAL_IMPORT',status:'PENDING',createdAt:new Date(now-10000),sourceSender:'private'},{sourceKind:'ZALO_GMF',status:'DEAD',createdAt:new Date(now-1000)}];
 const r=pilotReport({...base,jobs},now);assert.equal(r.gmfReady,true);assert.equal(r.providerConnectionVerified,false);assert.equal(r.externalZaloSend,false);assert.equal(r.queue.total,3);assert.equal(r.queue.pending,1);assert.equal(r.queue.dead,1);assert.equal(r.sources.gmf.count,2);assert.equal(r.sources.gmf.lastAcceptedAt,new Date(now-1000).toISOString());assert.doesNotMatch(JSON.stringify(r),/private|secret/);assert.deepEqual(Object.keys(pilotJobSelect).sort(),['createdAt','sourceKind','status']);
});
test('G15.2 readiness fails closed for paused, stale, no overlap, subscription and full history',()=>{
 const jobs=[{sourceKind:'MANUAL_IMPORT',status:'DONE',createdAt:new Date(now)}];
 const r=pilotReport({...base,jobs,maxJobs:1,globalPaused:true,subscriptionAllowsWorker:false,heartbeatAt:new Date(now-61000),configuredGmfGroups:['other']},now);assert.equal(r.manualReady,false);assert.equal(r.gmfReady,false);assert.deepEqual(r.blockers,['GLOBAL_STOP','SUBSCRIPTION_REQUIRED','HEARTBEAT_MISSING_OR_STALE','QUEUE_LIMIT']);assert.ok(r.gmfBlockers.includes('NO_AUTHORIZED_GROUP_OVERLAP'));
 assert.equal(pilotReport({...base,heartbeatAt:new Date(now+6000)},now).heartbeatRecent,false);
 assert.equal(pilotReport({...base,gmfConfigured:false},now).gmfReady,false);
});
test('G15.2 live config requires separate approval flag, no secrets in status',()=>{
 const e={APP_ENV:'development',ZALO_WEBHOOK_ENABLED:'true',ZALO_APP_ID:'a',ZALO_OA_ID:'o',ZALO_OA_SECRET:'synthetic-secret-only',ZALO_ALLOWED_GROUPS:'g',ZALO_OWNER_ID:'11111111-1111-4111-8111-111111111111',ZALO_WORKSPACE_ID:'22222222-2222-4222-8222-222222222222'};
 assert.equal(zaloConfig(e),null);assert.ok(zaloConfig({...e,G15_GMF_AUTHORIZED:'true'}));assert.ok(zaloConfig({...e,APP_ENV:'test'}));assert.equal(zaloConfig({...e,G15_GMF_AUTHORIZED:'true',ZALO_WEBHOOK_ENABLED:'false'}),null);
});
test('G15.2 customer proxy permits only redacted status and manual enqueue, not webhook or admin',()=>{
 assert.ok(allowed('GET','integrations/zalo/pilot'));assert.ok(allowed('POST','tutor-worker/jobs'));assert.ok(allowed('POST','tutor-bot/draft'));assert.ok(allowed('POST','tutor-worker/inbox/11111111-1111-4111-8111-111111111111/read'));for(const m of ['GET','POST','PUT','DELETE'])assert.equal(allowed(m,'integrations/zalo/webhook'),false);assert.equal(allowed('POST','integrations/zalo/pilot'),false);assert.equal(allowed('GET','admin'),false);
});
