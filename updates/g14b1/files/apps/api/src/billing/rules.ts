export type Kind='PERSONAL'|'ORG';
export type PaidPlan='TUTOR_PRO'|'INTERMEDIARY'|'CENTER';
export type OrderInput={requestId:string;plan:PaidPlan;days:30|365;priceVersion:number;amountVnd:number};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function compatible(kind:Kind,plan:unknown):plan is PaidPlan{return kind==='PERSONAL'?plan==='TUTOR_PRO':kind==='ORG'&&(plan==='INTERMEDIARY'||plan==='CENTER');}
export function parseOrder(kind:Kind,value:unknown):OrderInput{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid order');const b=value as Record<string,unknown>;
 if(Object.keys(b).length!==5||typeof b.requestId!=='string'||!uuid.test(b.requestId)||!compatible(kind,b.plan)||(b.days!==30&&b.days!==365)||typeof b.priceVersion!=='number'||!Number.isInteger(b.priceVersion)||b.priceVersion<1||b.priceVersion>=2147483647||typeof b.amountVnd!=='number'||!Number.isInteger(b.amountVnd)||b.amountVnd<1||b.amountVnd>100000000)throw Error('Invalid order');
 return {requestId:b.requestId.toLowerCase(),plan:b.plan,days:b.days,priceVersion:b.priceVersion,amountVnd:b.amountVnd};
}
export function sameQuote(a:OrderInput,b:OrderInput){return a.requestId===b.requestId&&a.plan===b.plan&&a.days===b.days&&a.priceVersion===b.priceVersion&&a.amountVnd===b.amountVnd;}
export function orderState(settled:boolean,expires:Date,now:Date){if(!Number.isFinite(+expires)||!Number.isFinite(+now))throw Error('Invalid clock');return settled?'SIMULATED':+expires<=+now?'EXPIRED':'PENDING';}
