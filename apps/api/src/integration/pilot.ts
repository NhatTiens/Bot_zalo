/** G15.2: pure, redacted operational snapshot; configuration is not proof of OA delivery. */
export const pilotJobSelect={sourceKind:true,status:true,createdAt:true} as const;
type Job={sourceKind:string;status:string;createdAt:Date};
type ReportInput={botEnabled:boolean;workerEnabled:boolean;globalPaused:boolean;subscriptionAllowsWorker:boolean;heartbeatAt:Date|null;configuredGroups:readonly string[];configuredGmfGroups:readonly string[];gmfConfigured:boolean;jobs:readonly Job[];maxJobs:number};
export function pilotReport(input:ReportInput,now=Date.now()){
 const heartbeat=input.heartbeatAt?.getTime()??NaN;
 const heartbeatRecent=Number.isFinite(heartbeat)&&heartbeat<=now+5000&&now-heartbeat<=60000;
 const overlap=new Set(input.configuredGroups.filter(g=>input.configuredGmfGroups.includes(g))).size;
 const queue={pending:0,running:0,done:0,dead:0,total:input.jobs.length,oldestOutstandingAt:null as string|null};
 const sources={manual:{count:0,lastAcceptedAt:null as string|null},gmf:{count:0,lastAcceptedAt:null as string|null}};
 for(const j of input.jobs){
  const stamp=j.createdAt.toISOString();
  if(j.status==='PENDING'||j.status==='RUNNING'){
   if(j.status==='PENDING')queue.pending++;else queue.running++;
   if(!queue.oldestOutstandingAt||stamp<queue.oldestOutstandingAt)queue.oldestOutstandingAt=stamp;
  }else if(j.status==='DONE')queue.done++;else if(j.status==='DEAD')queue.dead++;
  const source=j.sourceKind==='ZALO_GMF'?sources.gmf:j.sourceKind==='MANUAL_IMPORT'?sources.manual:null;
  if(source){source.count++;if(!source.lastAcceptedAt||stamp>source.lastAcceptedAt)source.lastAcceptedAt=stamp;}
 }
 const blockers:string[]=[];
 if(!input.botEnabled)blockers.push('BOT_DISABLED');
 if(!input.workerEnabled)blockers.push('WORKER_DISABLED');
 if(input.globalPaused)blockers.push('GLOBAL_STOP');
 if(!input.subscriptionAllowsWorker)blockers.push('SUBSCRIPTION_REQUIRED');
 if(!input.configuredGroups.length)blockers.push('NO_GROUPS_CONFIGURED');
 if(!heartbeatRecent)blockers.push('HEARTBEAT_MISSING_OR_STALE');
 if(queue.total>=input.maxJobs)blockers.push('QUEUE_LIMIT');
 const gmfBlockers=[...blockers];
 if(!input.gmfConfigured)gmfBlockers.push('GMF_NOT_CONFIGURED_OR_APPROVED');
 else if(!overlap)gmfBlockers.push('NO_AUTHORIZED_GROUP_OVERLAP');
 return {mode:'INBOUND_PILOT',manualReady:!blockers.length,gmfReady:!gmfBlockers.length,blockers,gmfBlockers,
  heartbeatRecent,heartbeatAt:input.heartbeatAt?.toISOString()??null,globalPaused:input.globalPaused,
  allowedGroupCount:new Set(input.configuredGroups).size,approvedGmfGroupCount:overlap,queue,sources,
  providerConnectionVerified:false,personalQrSupported:false,externalZaloSend:false};
}
