import 'reflect-metadata';
import {NestFactory} from '@nestjs/core';
import {AppModule} from './app.module';
import {WorkerService} from './worker/worker.service';
import {PrismaService} from './database/prisma.service';
import {uuid} from './auth/security';
import {readConfig} from './foundation/config';
import {setTimeout as sleep} from 'node:timers/promises';
import {readFileSync,statSync} from 'node:fs';
import {isAbsolute} from 'node:path';
import {accountInput,FcmSender,pushEnabled,pushKey} from './integration/rules';
function pushSender(){if(!pushEnabled(process.env))return null;pushKey(process.env);const file=process.env.FCM_SERVICE_ACCOUNT_FILE;if(!file||!isAbsolute(file)||statSync(file).size>32768)throw new Error('Invalid FCM credential file');return new FcmSender(accountInput(JSON.parse(readFileSync(file,'utf8'))));}
async function main(){readConfig(process.env);const sender=pushSender();const actor={uid:uuid(process.env.WORKER_OWNER_ID),wid:uuid(process.env.WORKER_WORKSPACE_ID)};const app=await NestFactory.createApplicationContext(AppModule,{logger:false,abortOnError:false});let closing=false;const signal=new AbortController();const stop=()=>{closing=true;signal.abort();};process.on('SIGINT',stop);process.on('SIGTERM',stop);
 try{const service=app.get(WorkerService),db=app.get(PrismaService);let failures=0;console.log(JSON.stringify({event:'worker_started',externalActions:false}));while(!closing){let delay=2000;try{if(!await db.ready())throw new Error('not_ready');const state=await service.tick(actor);if(sender&&!closing){const claim=await service.claimPush(actor);if(claim){const result=closing||!await service.maySendPush(actor)?'SKIPPED':await sender.send(claim.token);await service.finishPush(actor,claim,result);console.log(JSON.stringify({event:'push_attempt',state:result}));}}failures=0;if(state!=='IDLE'){console.log(JSON.stringify({event:'worker_tick',state}));delay=250;}}catch{failures=Math.min(6,failures+1);delay=Math.min(60_000,2000*2**failures);console.error(JSON.stringify({event:'worker_unavailable',retryMs:delay}));}if(!closing)await sleep(delay,undefined,{signal:signal.signal}).catch(()=>{});}}
 finally{await app.close();console.log(JSON.stringify({event:'worker_stopped'}));}}
main().catch(()=>{console.error(JSON.stringify({event:'worker_start_failed'}));process.exitCode=1;});
