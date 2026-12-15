import {fields,invalid,uuid} from '../auth/security.ts';
import {dateOnly,integer,todayVN,clean} from '../tutor/rules.ts';
import {addDays,expand,missingScheduleDates,startsAfterNow,type ClassInfo,type Rule,type Exception} from '../calendar/rules.ts';
import {ContractError} from '../foundation/contracts.ts';
export const MAX=9000000000000000n;
export const conflict=(message:string)=>new ContractError(409,'FINANCE_CONFLICT',message);
export const unavailable=(message:string)=>new ContractError(422,'FINANCE_INCOMPLETE',message);
export function money(n:bigint){if(n>MAX||n< -MAX)throw unavailable('Amount exceeds safe VND range');return Number(n);}
export function amount(v:unknown){return integer(v,1,Number(MAX));}
export function monthRange(v:unknown){if(typeof v!=='string'||!/^\d{4}-\d{2}$/.test(v))throw invalid();const from=dateOnly(v+'-01');if(from<'1901-01-01'||from>'2099-12-01')throw invalid();const until=new Date(Date.UTC(+from.slice(0,4),+from.slice(5,7),1)).toISOString().slice(0,10);return {period:v,from,until};}
export function periodRange(f:unknown,u:unknown){const from=dateOnly(f),until=dateOnly(u);if(until<=from||until>addDays(from,366))throw invalid();return {from,until};}
export type Revision={id:string;from:string;until:string|null;price:bigint;policy:string};
export type Charge={key:string;kind:'MONTH'|'LESSON';revisionId:string;amountVnd:number;dueDate:string;eligible:boolean;originalKey:string|null;priceVnd:number;policy:string;duration:number|null};
export type Forecast={period:string;projectedVnd:number;elapsedVnd:number;earnedVnd:number;estimatedDueVnd:number;missingDates:string[];charges:Charge[];warnings:string[]};
export function hourly(rate:bigint,minutes:number){integer(minutes,1,1440);return (rate*BigInt(minutes)+30n)/60n;}
// Monthly price is a flat calendar-month obligation, not a per-session rate.
// Monthly earnings distribute the price over original scheduled lessons, remainder assigned in order.
export function forecast(input:{classInfo:ClassInfo;rules:Rule[];exceptions:Exception[];revisions:Revision[]},period:unknown,now:Date):Forecast {
 const {from,until,period:key}=monthRange(period),today=todayVN(now),c=input.classInfo;
 const state=[...c.states].sort((a,b)=>b.date.localeCompare(a.date)||b.version-a.version);
 const rev=(d:string)=>{const matches=input.revisions.filter(r=>r.from<=d&&(!r.until||d<r.until));if(matches.length!==1)throw unavailable('Missing or overlapping price revision');const r=matches[0]!;if(r.price<=0n||r.price>MAX||!['ADVANCE_MONTH','EARNED_SESSION','EARNED_HOUR'].includes(r.policy))throw unavailable('Unsupported price policy');return r;};
 const activeDates:string[]=[];for(let d=from;d<until;d=addDays(d,1))if(d>=c.startDate&&state.find(s=>s.date<=d)?.status==='ACTIVE')activeDates.push(d);
 const events=expand({classes:[c],rules:input.rules,busy:[],exceptions:input.exceptions,reservations:[]},from,until,now).filter(e=>e.kind==='LESSON');
 const relevant=[...new Set([...activeDates,...events.map(e=>e.date)])].sort();
 const revisions=relevant.map(rev);const monthly=revisions.some(r=>r.policy==='ADVANCE_MONTH');
 if(monthly&&(revisions.some(r=>r.policy!=='ADVANCE_MONTH')||new Set(revisions.map(r=>r.id)).size>1))throw unavailable('Monthly fee or policy changes within a month require manual reconciliation; use next-month effective dates');
 const missingDates=missingScheduleDates([c],input.rules,from,until);
 const warnings:string[]=[];if(missingDates.length)warnings.push('INCOMPLETE_SCHEDULE');if(monthly&&!events.length)warnings.push('NO_LESSONS_FOR_EARNED_ALLOCATION');
 const exceptionByKey=new Map(input.exceptions.map(e=>[`${e.classId}:${e.date}:${e.start}`,e]));
 let projected=0n,elapsed=0n,earned=0n,due=0n;const charges:Charge[]=[];
 const monthlyRev=monthly?revisions[0]:undefined;
 if(monthlyRev){projected=monthlyRev.price;const date=relevant[0]!;if(date<=today)due=monthlyRev.price;charges.push({key:`month:${key}`,kind:'MONTH',revisionId:monthlyRev.id,amountVnd:money(monthlyRev.price),dueDate:date,eligible:date<=today,originalKey:null,priceVnd:money(monthlyRev.price),policy:monthlyRev.policy,duration:null});}
 const monthlyUnit=monthlyRev&&events.length?monthlyRev.price/BigInt(events.length):0n;
 const remainder=monthlyRev&&events.length?monthlyRev.price%BigInt(events.length):0n;
 for(const [i,e] of events.entries()){
  const r=rev(e.date),duration=e.end-e.start;
  const fee=monthlyRev?monthlyUnit+(BigInt(i)<remainder?1n:0n):r.policy==='EARNED_HOUR'?hourly(r.price,duration):r.price;
  let status=e.attendance??'PLANNED',when={date:e.date,start:e.end,end:e.end};
  if(status==='ABSENT_FREE'){const x=exceptionByKey.get(e.id);if(x?.makeupDate&&x.makeupEnd!==null){status=x.makeupStatus??'PLANNED';when={date:x.makeupDate,start:x.makeupEnd,end:x.makeupEnd};}}
  if(!['PLANNED','ATTENDED','ABSENT_FREE','ABSENT_CHARGED'].includes(status))throw unavailable('Unknown attendance');
  const billable=status!=='ABSENT_FREE',ended=!startsAfterNow(when,now),actual=ended&&(status==='ATTENDED'||status==='ABSENT_CHARGED');
  if(!monthlyRev&&billable)projected+=fee;
  if(billable&&ended)elapsed+=fee;if(actual)earned+=fee;
  if(!monthlyRev&&billable&&fee>0n){if(ended)due+=fee;charges.push({key:`lesson:${e.id}`,kind:'LESSON',revisionId:r.id,amountVnd:money(fee),dueDate:when.date,eligible:ended,originalKey:e.id,priceVnd:money(r.price),policy:r.policy,duration});}
 }
 return {period:key,projectedVnd:money(projected),elapsedVnd:money(elapsed),earnedVnd:money(earned),estimatedDueVnd:money(due),missingDates,charges,warnings};
}
export type Entry={id:string;kind:string;amountVnd:bigint;reversesId:string|null;occurredOn:string};
export type Allocation={entryId:string;invoiceId:string;amountVnd:bigint;kind:string};
export function invoiceBalance(face:bigint,rows:Allocation[]){let allocated=0n,discount=0n,surcharge=0n;for(const a of rows){if(a.kind==='PAYMENT')allocated+=a.amountVnd;else if(a.kind==='REFUND')allocated-=a.amountVnd;else if(a.kind==='DISCOUNT')discount+=a.amountVnd;else if(a.kind==='DISCOUNT_REVERSAL')discount-=a.amountVnd;else if(a.kind==='SURCHARGE')surcharge+=a.amountVnd;else if(a.kind==='SURCHARGE_REVERSAL')surcharge-=a.amountVnd;else throw conflict('Invalid allocation kind');}if(allocated<0n||discount<0n||surcharge<0n||allocated+discount>face+surcharge)throw conflict('Invalid invoice balance');return {allocatedVnd:money(allocated),discountVnd:money(discount),outstandingVnd:money(face+surcharge-allocated-discount),...(surcharge?{surchargeVnd:money(surcharge)}:{})};}
export function receiptBalance(receipt:Entry,entries:Entry[],rows:Allocation[]){if(receipt.kind!=='RECEIPT')throw conflict('Expected receipt');const refunds=entries.filter(e=>e.kind==='REFUND'&&e.reversesId===receipt.id),ids=new Set(refunds.map(r=>r.id));const refunded=refunds.reduce((a,b)=>a+b.amountVnd,0n);const perInvoice=new Map<string,bigint>();for(const row of rows){if((row.kind==='PAYMENT'&&row.entryId===receipt.id)||(row.kind==='REFUND'&&ids.has(row.entryId)))perInvoice.set(row.invoiceId,(perInvoice.get(row.invoiceId)??0n)+(row.kind==='PAYMENT'?row.amountVnd:-row.amountVnd));}if([...perInvoice.values()].some(v=>v<0n))throw conflict('Invalid receipt allocation');const allocated=[...perInvoice.values()].reduce((a,b)=>a+b,0n),credit=receipt.amountVnd-refunded-allocated;if(credit<0n)throw conflict('Invalid receipt balance');return {refunded,allocated,credit,perInvoice};}
export function receiptInput(raw:unknown){const b=fields(raw,['classId','amountVnd','occurredOn'],['invoiceId']);return {classId:uuid(b.classId),amountVnd:amount(b.amountVnd),occurredOn:dateOnly(b.occurredOn),invoiceId:b.invoiceId===undefined?null:uuid(b.invoiceId)};}
export function allocateInput(raw:unknown){const b=fields(raw,['receiptId','invoiceId','amountVnd']);return {receiptId:uuid(b.receiptId),invoiceId:uuid(b.invoiceId),amountVnd:amount(b.amountVnd)};}
export function refundInput(raw:unknown){const b=fields(raw,['receiptId','amountVnd','occurredOn'],['invoiceId']);return {receiptId:uuid(b.receiptId),amountVnd:amount(b.amountVnd),occurredOn:dateOnly(b.occurredOn),invoiceId:b.invoiceId===undefined?null:uuid(b.invoiceId)};}
export function discountInput(raw:unknown){const b=fields(raw,['invoiceId','amountVnd','reason']);return {invoiceId:uuid(b.invoiceId),amountVnd:amount(b.amountVnd),reason:clean(b.reason,200)};}
export function expenseInput(raw:unknown){const b=fields(raw,['classId','amountVnd','occurredOn','category']);if(b.category!=='PLACEMENT_FEE'&&b.category!=='TEACHING_EXPENSE')throw invalid();return {classId:uuid(b.classId),amountVnd:amount(b.amountVnd),occurredOn:dateOnly(b.occurredOn),category:b.category};}
export function cashDate(d:string,now=new Date()){if(d>todayVN(now))throw invalid();return d;}
export function cashTotals(entries:Entry[],from:string,until:string){let receipts=0n,refunds=0n,expenses=0n;for(const e of entries){if(e.occurredOn<from||e.occurredOn>=until)continue;if(e.kind==='RECEIPT')receipts+=e.amountVnd;if(e.kind==='REFUND')refunds+=e.amountVnd;if(e.kind==='EXPENSE')expenses+=e.amountVnd;if(e.kind==='EXPENSE_REVERSAL')expenses-=e.amountVnd;}return {receiptsVnd:money(receipts),refundsVnd:money(refunds),expensesVnd:money(expenses),cashNetVnd:money(receipts-refunds),netAfterExpensesVnd:money(receipts-refunds-expenses)};}

// Full correction only: append a compensating entry; never edit the original.
export function reversalKind(original:Entry,entries:Entry[]){if(entries.some(e=>e.reversesId===original.id&&['DISCOUNT_REVERSAL','EXPENSE_REVERSAL','SURCHARGE_REVERSAL'].includes(e.kind)))throw conflict('Entry already reversed');if(original.kind==='DISCOUNT')return 'DISCOUNT_REVERSAL';if(original.kind==='EXPENSE')return 'EXPENSE_REVERSAL';if(original.kind==='SURCHARGE')return 'SURCHARGE_REVERSAL';throw conflict('Only discount, surcharge and expense can be reversed here');}
export function assertOpenCashDate(date:string,closed:string[]){if(closed.includes(dateOnly(date).slice(0,7)))throw conflict('Cash month already closed');}
export function packageInput(raw:unknown){const b=fields(raw,['classId','startsOn','expiresOn','sessions']);const startsOn=dateOnly(b.startsOn),expiresOn=dateOnly(b.expiresOn);if(expiresOn<startsOn||expiresOn>addDays(startsOn,366))throw invalid();return {classId:uuid(b.classId),startsOn,expiresOn,sessions:integer(b.sessions,1,1000)};}
export function packageBalance(sessions:number,used:number,expiresOn:string,today:string){integer(sessions,1,1000);integer(used,0,sessions);return {sessions,used,remaining:sessions-used,status:used===sessions?'EXHAUSTED':today>expiresOn?'EXPIRED':'ACTIVE'};}
export function assertPackageLesson(startsOn:string,expiresOn:string,date:string,actualDate:string,status:string,ended:boolean,remaining:number){if(date<startsOn||actualDate<date||actualDate>expiresOn||!ended||!['ATTENDED','ABSENT_CHARGED'].includes(status)||remaining<=0)throw conflict('Lesson not eligible for this package');}
