import 'reflect-metadata';
import {NestFactory} from '@nestjs/core';
import {AppModule} from './app.module';
import {IntermediaryService} from './intermediary/intermediary.service';
import {PrismaService} from './database/prisma.service';
import {workerActor} from './intermediary/worker-rules';
import {readConfig} from './foundation/config';
import {setTimeout as sleep} from 'node:timers/promises';
async function main(){readConfig(process.env);if(!workerActor(process.env))throw new Error('Organization worker disabled');const app=await NestFactory.createApplicationContext(AppModule,{logger:false,abortOnError:false});const signal=new AbortController(),stop=()=>signal.abort();process.on('SIGINT',stop);process.on('SIGTERM',stop);try{const db=app.get(PrismaService),service=app.get(IntermediaryService);let failures=0;console.log(JSON.stringify({event:'org_worker_started',externalActions:false}));while(!signal.signal.aborted){let delay=2000;try{if(!await db.ready())throw new Error('not_ready');const r=await service.trustedTick();failures=0;if(r.processed||r.redacted)console.log(JSON.stringify({event:'org_worker_batch',processed:r.processed,redacted:r.redacted}));if(!r.enabled)delay=5000;}catch{failures=Math.min(6,failures+1);delay=Math.min(60000,2000*2**failures);console.error(JSON.stringify({event:'org_worker_unavailable',retryMs:delay}));}if(!signal.signal.aborted)await sleep(delay,undefined,{signal:signal.signal}).catch(()=>{});}}finally{await app.close();console.log(JSON.stringify({event:'org_worker_stopped'}));}}
main().catch(()=>{console.error(JSON.stringify({event:'org_worker_start_failed'}));process.exitCode=1;});
