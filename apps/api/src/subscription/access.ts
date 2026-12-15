import type {Prisma} from '@prisma/client';
import {ContractError} from '../foundation/contracts';
import {entitlement,type Kind,type Event,type Feature} from './rules';
type Tx=Prisma.TransactionClient;
// Only called inside authenticated workspace transactions which already lock the workspace.
export async function subscriptionSnapshot(tx:Tx,wid:string,kind:Kind){
 const rows=await tx.$queryRaw<Array<{now:Date;plan:string|null;version:number|null;enforce:boolean|null;expiresAt:Date|null}>>`SELECT clock_timestamp() AS now, e.plan,e.version,e.enforce,e.expires_at AS "expiresAt" FROM (SELECT 1) s LEFT JOIN LATERAL (SELECT plan,version,enforce,expires_at FROM ops_subscription.events WHERE workspace_id=${wid}::uuid ORDER BY version DESC LIMIT 1) e ON true`;
 const r=rows[0];if(!r||rows.length!==1)throw Error('Entitlement unavailable');
 const event:Event|null=r.plan===null?null:{plan:r.plan,version:r.version!,enforce:r.enforce!,expiresAt:r.expiresAt};
 return entitlement(kind,event,r.now);
}
export async function subscriptionAllowed(tx:Tx,wid:string,feature:Feature){const kind=feature==='TUTOR_WORKER'?'PERSONAL':'ORG',e=await subscriptionSnapshot(tx,wid,kind);return feature==='TUTOR_WORKER'?e.features.tutorWorker:e.features.orgReplyWorker;}
export async function requireSubscription(tx:Tx,wid:string,feature:Feature){if(!await subscriptionAllowed(tx,wid,feature))throw new ContractError(403,'SUBSCRIPTION_REQUIRED','Active automation entitlement required');}
