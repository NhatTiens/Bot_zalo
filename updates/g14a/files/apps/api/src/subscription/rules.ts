export type Kind='PERSONAL'|'ORG';
export type Plan='FREE'|'TUTOR_PRO'|'INTERMEDIARY'|'CENTER';
export type Feature='TUTOR_WORKER'|'ORG_REPLY_WORKER';
export const catalog=[
 {code:'FREE',label:'Free',kinds:['PERSONAL','ORG'],automation:[]},
 {code:'TUTOR_PRO',label:'Tutor Pro',kinds:['PERSONAL'],automation:['TUTOR_WORKER']},
 {code:'INTERMEDIARY',label:'Intermediary',kinds:['ORG'],automation:['ORG_REPLY_WORKER']},
 {code:'CENTER',label:'Center',kinds:['ORG'],automation:['ORG_REPLY_WORKER']},
] as const;
export type Event={plan:string;version:number;enforce:boolean;expiresAt:Date|null};
export function entitlement(kind:Kind,row:Event|null,now:Date){
 if(!Number.isFinite(+now))throw Error('Invalid entitlement clock');
 const def=row&&catalog.find(p=>p.code===row.plan&&(p.kinds as readonly string[]).includes(kind));
 if(row&&(!def||!Number.isInteger(row.version)||row.version<1||typeof row.enforce!=='boolean'||(row.plan==='FREE'?row.expiresAt!==null:!(row.expiresAt instanceof Date)||!Number.isFinite(+row.expiresAt))))throw Error('Invalid stored entitlement');
 const active=!!row&&row.plan!=='FREE'&&row.expiresAt!==null&&+row.expiresAt>+now;
 const effectivePlan:Plan=active?def!.code:'FREE';
 const enforce=row?.enforce??false;
 const feature=kind==='PERSONAL'?'TUTOR_WORKER':'ORG_REPLY_WORKER';
 return {kind,assignedPlan:def?.code??'FREE',effectivePlan,status:active?'ACTIVE':row&&row.plan!=='FREE'?'EXPIRED':'FREE',version:row?.version??0,enforcementEnabled:enforce,expiresAt:row?.expiresAt?.toISOString()??null,features:{basicManagement:true,tutorWorker:kind==='PERSONAL'&&(!enforce||active),orgReplyWorker:kind==='ORG'&&(!enforce||active)},requiredFeature:feature,checkoutEnabled:false,priceConfigured:false};
}
export function allowed(kind:Kind,row:Event|null,now:Date,feature:Feature){const e=entitlement(kind,row,now);return feature==='TUTOR_WORKER'?e.features.tutorWorker:e.features.orgReplyWorker;}
