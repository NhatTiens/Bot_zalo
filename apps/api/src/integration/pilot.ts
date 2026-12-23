/** G15.2: pure, redacted operational snapshot; configuration is not proof of OA delivery. */
export const pilotJobSelect={sourceKind:true,status:true,createdAt:true} as const;
type Job={sourceKind:string;status:string;createdAt:Date};
type ReportInput={botEnabled:boolean;workerEnabled:boolean;globalPaused:boolean;subscriptionAllowsWorker:boolean;heartbeatAt:Date|null;configuredGroups:readonly string[];configuredGmfGroups:readonly string[];gmfConfigured:boolean;oaDirectConfigured?:boolean;oaDirectMode?:string;oaDirectGroup?:string;oaDirectAllowedSenders?:readonly string[];configuredSenders?:readonly string[];botPlatformConfigured?:boolean;botPlatformGroup?:string;botPlatformSender?:string;botPlatformState?:string;botPlatformVerified?:boolean;botPlatformDuplicates?:number;botPlatformIgnored?:number;botPlatformLastPollAt?:string|null;jobs:readonly Job[];maxJobs:number};
export function pilotReport(input:ReportInput,now=Date.now()){
 const heartbeat=input.heartbeatAt?.getTime()??NaN;
 const heartbeatRecent=Number.isFinite(heartbeat)&&heartbeat<=now+5000&&now-heartbeat<=60000;
 const overlap=new Set(input.configuredGroups.filter(g=>input.configuredGmfGroups.includes(g))).size;
 const queue={pending:0,running:0,done:0,dead:0,total:input.jobs.length,oldestOutstandingAt:null as string|null};
 const sources={manual:{count:0,lastAcceptedAt:null as string|null},gmf:{count:0,lastAcceptedAt:null as string|null},oaDirect:{count:0,lastAcceptedAt:null as string|null},botPlatform:{count:0,lastAcceptedAt:null as string|null}};
 for(const j of input.jobs){
  const stamp=j.createdAt.toISOString();
  if(j.status==='PENDING'||j.status==='RUNNING'){
   if(j.status==='PENDING')queue.pending++;else queue.running++;
   if(!queue.oldestOutstandingAt||stamp<queue.oldestOutstandingAt)queue.oldestOutstandingAt=stamp;
  }else if(j.status==='DONE')queue.done++;else if(j.status==='DEAD')queue.dead++;
  const source=j.sourceKind==='ZALO_GMF'?sources.gmf:j.sourceKind==='ZALO_OA_DIRECT'?sources.oaDirect:j.sourceKind==='MANUAL_IMPORT'?sources.manual:j.sourceKind==='ZALO_BOT_PLATFORM'?sources.botPlatform:null;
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
 const oaDirectBlockers=[...blockers];
 const oaSenders=(input.oaDirectAllowedSenders??[]).filter(s=>!input.configuredSenders?.length||input.configuredSenders.includes(s));
 if(!input.oaDirectConfigured)oaDirectBlockers.push('OA_DIRECT_NOT_CONFIGURED_OR_APPROVED');
 else{
  if(!input.oaDirectGroup||!input.configuredGroups.includes(input.oaDirectGroup))oaDirectBlockers.push('OA_DIRECT_SOURCE_NOT_ALLOWED');
  if(!oaSenders.length)oaDirectBlockers.push('NO_AUTHORIZED_OA_SENDER_OVERLAP');
 }
 const botPlatformBlockers=[...blockers];
 if(!input.botPlatformConfigured)botPlatformBlockers.push('BOT_PLATFORM_NOT_CONFIGURED');
 else{
  if(!input.botPlatformGroup||!input.configuredGroups.includes(input.botPlatformGroup))botPlatformBlockers.push('BOT_PLATFORM_SOURCE_NOT_ALLOWED');
  if(!input.botPlatformSender||!input.configuredSenders?.includes(input.botPlatformSender))botPlatformBlockers.push('BOT_PLATFORM_SENDER_NOT_ALLOWED');
 }
 return {botPlatformConfigured:!!input.botPlatformConfigured,botPlatformReady:!botPlatformBlockers.length,botPlatformBlockers,botPlatformState:input.botPlatformState??'DISABLED',botPlatformVerified:!!input.botPlatformVerified,botPlatformDuplicates:input.botPlatformDuplicates??0,botPlatformIgnored:input.botPlatformIgnored??0,botPlatformLastPollAt:input.botPlatformLastPollAt??null,oaDirectMode:input.oaDirectMode??null,oaDirectReady:!oaDirectBlockers.length,oaDirectBlockers,approvedOaDirectSenderCount:new Set(oaSenders).size,mode:'INBOUND_PILOT',manualReady:!blockers.length,gmfReady:!gmfBlockers.length,blockers,gmfBlockers,
  heartbeatRecent,heartbeatAt:input.heartbeatAt?.toISOString()??null,globalPaused:input.globalPaused,
  allowedGroupCount:new Set(input.configuredGroups).size,approvedGmfGroupCount:overlap,queue,sources,
  providerConnectionVerified:false,personalQrSupported:false,externalZaloSend:false};
}
