import {fields,invalid,uuid} from '../auth/security.ts';
import {dateOnly,integer,todayVN,clean} from '../tutor/rules.ts';
import {ContractError} from '../foundation/contracts.ts';
export const HORIZON=90, DAY=86400000;
export type Slot={weekday:number;start:number;end:number};
export type DatedSlot={date:string;start:number;end:number};
export type Event=DatedSlot&{id:string;kind:'LESSON'|'MAKEUP'|'BUSY'|'RESERVATION';classId?:string;attendance?:string;originalKey?:string;version?:number;exceptionId?:string;hasMakeup?:boolean;};
export type Rule={id:string;classId:string;effectiveFrom:string;slots:Slot[]};
export type ClassInfo={id:string;startDate:string;states:{date:string;status:string;version:number}[]};
export type Busy={id:string;from:string;until:string;weekdays:number[];start:number;end:number};
export type Exception={id:string;classId:string;date:string;start:number;status:string;makeupDate:string|null;makeupStart:number|null;makeupEnd:number|null;makeupStatus?:string;version?:number};
export type Reservation={id:string;slots:DatedSlot[];expiresAt:Date;status:string};
export const conflict=(message='Calendar conflict')=>new ContractError(409,'CALENDAR_CONFLICT',message);
export function addDays(date:string,n:number){return new Date(Date.parse(dateOnly(date)+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);}
export function weekday(date:string){return new Date(dateOnly(date)+'T00:00:00Z').getUTCDay()||7;}
export function interval(start:unknown,end:unknown){const a=integer(start,0,1439),b=integer(end,1,1440);if(b<=a)throw invalid();return {start:a,end:b};}
export function dated(raw:unknown):DatedSlot{const b=fields(raw,['date','start','end']);return {date:dateOnly(b.date),...interval(b.start,b.end)};}
export function weekly(raw:unknown,allowEmpty=false):Slot[]{if(!Array.isArray(raw)||raw.length>28||(!allowEmpty&&!raw.length))throw invalid();const out=raw.map(x=>{const b=fields(x,['weekday','start','end']);return {weekday:integer(b.weekday,1,7),...interval(b.start,b.end)};}).sort((a,b)=>a.weekday-b.weekday||a.start-b.start);for(let i=1;i<out.length;i++){const a=out[i-1]!,b=out[i]!;if(a.weekday===b.weekday&&a.end>b.start)throw conflict('Weekly slots overlap');}return out;}
export function candidates(raw:unknown):DatedSlot[]{if(!Array.isArray(raw)||!raw.length||raw.length>90)throw invalid();return raw.map(dated);}
export function queryRange(from:unknown,until:unknown){const a=dateOnly(from),b=dateOnly(until);if(b<=a||b>addDays(a,HORIZON))throw invalid();return {from:a,until:b};}
export function futureRange(from:string,until:string,now=new Date()){const today=todayVN(now);if(from<today||until>addDays(today,HORIZON))throw new ContractError(422,'HORIZON_EXCEEDED','Future calendar check limited to 90 days');}
export function futureDate(date:string,now=new Date()){const t=todayVN(now);if(date<=t||date>=addDays(t,HORIZON))throw new ContractError(422,'INVALID_EFFECTIVE_DATE','Choose a future date inside 90 days');}
export function absolute(date:string,minute:number){return Date.parse(date+'T00:00:00Z')/60000+minute;}
export function startsAfterNow(s:DatedSlot,now:Date){return absolute(s.date,s.start)*60000-7*3600000>now.getTime();}
export function clashes(a:DatedSlot,b:DatedSlot,gap:number){const x=absolute(a.date,a.start),y=absolute(b.date,b.start);return x<absolute(b.date,b.end)+gap&&y<absolute(a.date,a.end)+gap;}
export function conflictsFor(proposed:DatedSlot[],existing:Event[],gap:number){integer(gap,0,1440);const hits:{candidate:number;otherId:string;kind:string}[]=[];for(let i=0;i<proposed.length;i++){for(let j=0;j<i;j++)if(clashes(proposed[i]!,proposed[j]!,gap))hits.push({candidate:i,otherId:String(j),kind:'CANDIDATE'});for(const e of existing)if(clashes(proposed[i]!,e,gap)){hits.push({candidate:i,otherId:e.id,kind:e.kind});if(hits.length>=1000)return hits;}}return hits;}
export const lessonKey=(classId:string,date:string,start:number)=>`${classId}:${date}:${start}`;
export function expand(input:{classes:ClassInfo[];rules:Rule[];busy:Busy[];exceptions:Exception[];reservations:Reservation[]},from:string,until:string,now:Date,matching=false,includeMakeups=false):Event[]{
 const events:Event[]=[];const ex=new Map(input.exceptions.map(e=>[lessonKey(e.classId,e.date,e.start),e]));const rules=new Map<string,Rule[]>();for(const r of input.rules){const a=rules.get(r.classId)??[];a.push(r);rules.set(r.classId,a);}for(const a of rules.values())a.sort((x,y)=>y.effectiveFrom.localeCompare(x.effectiveFrom));
 const states=new Map(input.classes.map(c=>[c.id,[...c.states].sort((a,b)=>b.date.localeCompare(a.date)||b.version-a.version)]));const active=(id:string,d:string)=>states.get(id)?.find(s=>s.date<=d)?.status==='ACTIVE';
 for(let d=from;d<until;d=addDays(d,1)){
  for(const c of input.classes){if(d<c.startDate)continue;const r=rules.get(c.id)?.find(x=>x.effectiveFrom<=d);for(const s of r?.slots??[]){if(s.weekday!==weekday(d))continue;const id=lessonKey(c.id,d,s.start),e=ex.get(id),attendance=e?.status??'PLANNED';if(!active(c.id,d)&&(!e||attendance==='PLANNED'))continue;if(matching&&attendance.startsWith('ABSENT'))continue;events.push({id,kind:'LESSON',classId:c.id,date:d,start:s.start,end:s.end,attendance,originalKey:id,version:e?.version??1,...(!matching&&e?{exceptionId:e.id,hasMakeup:e.makeupDate!==null}:{})});}}
  for(const b of input.busy)if(d>=b.from&&d<b.until&&b.weekdays.includes(weekday(d)))events.push({id:b.id+':'+d,kind:'BUSY',date:d,start:b.start,end:b.end});
  for(const e of input.exceptions)if(e.makeupDate===d&&e.makeupStart!==null&&e.makeupEnd!==null&&(!matching||includeMakeups))events.push({id:e.id,kind:'MAKEUP',classId:e.classId,date:d,start:e.makeupStart,end:e.makeupEnd,originalKey:lessonKey(e.classId,e.date,e.start),attendance:e.makeupStatus??'PLANNED',version:e.version??1});
 }
 for(const r of input.reservations)if(r.status==='ACTIVE'&&r.expiresAt>now)for(const s of r.slots)if(s.date>=from&&s.date<until)events.push({...s,id:r.id,kind:'RESERVATION'});
 if(events.length>12000)throw new ContractError(422,'CALENDAR_LIMIT','Calendar too large for requested range');return events.sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start||a.id.localeCompare(b.id));
}
// A class with no effective rule is unknown, not free. Explicit empty rule means intentionally unscheduled.
export function missingScheduleDates(classes:ClassInfo[],rules:Rule[],from:string,until:string){const out=new Set<string>();const first=new Map<string,string>();for(const r of rules){const prev=first.get(r.classId);if(!prev||r.effectiveFrom<prev)first.set(r.classId,r.effectiveFrom);}for(const c of classes){const state=[...c.states].sort((a,b)=>b.date.localeCompare(a.date)||b.version-a.version);for(let d=from;d<until;d=addDays(d,1))if(d>=c.startDate&&state.find(x=>x.date<=d)?.status==='ACTIVE'&&(!first.has(c.id)||first.get(c.id)!>d))out.add(d);}return [...out].sort();}
export function assertComplete(dates:string[],slots:DatedSlot[],gap:number){const missing=new Set(dates);if(slots.some(s=>missing.has(s.date)||(s.start<gap&&missing.has(addDays(s.date,-1)))||(1440-s.end<gap&&missing.has(addDays(s.date,1)))))throw new ContractError(422,'CALENDAR_INCOMPLETE','Active class has no effective schedule');}
export function blockers(events:Event[]){return events.filter(e=>!e.attendance?.startsWith('ABSENT'));}
export function freeWindows(date:string,events:Event[],gap:number,start:number,end:number,duration:number){const bounds=interval(start,end);integer(duration,1,1440);integer(gap,0,1440);const base=absolute(date,0);const blocks=blockers(events).map(e=>({start:Math.max(bounds.start,absolute(e.date,e.start)-base-gap),end:Math.min(bounds.end,absolute(e.date,e.end)-base+gap)})).filter(e=>e.start<e.end).sort((a,b)=>a.start-b.start);let p=bounds.start;const out:DatedSlot[]=[];for(const b of blocks){if(b.start-p>=duration)out.push({date,start:p,end:b.start});p=Math.max(p,b.end);}if(bounds.end-p>=duration)out.push({date,start:p,end:bounds.end});return out;}
export function ruleInput(raw:unknown){const b=fields(raw,['classId','effectiveFrom','slots']);return {classId:uuid(b.classId),effectiveFrom:dateOnly(b.effectiveFrom),slots:weekly(b.slots)};}
export function busyInput(raw:unknown){const b=fields(raw,['from','until','weekdays','start','end'],['label','allowOverlap']);const {from,until}=queryRange(b.from,b.until);if(!Array.isArray(b.weekdays)||!b.weekdays.length||b.weekdays.length>7)throw invalid();if(b.allowOverlap!==undefined&&typeof b.allowOverlap!=='boolean')throw invalid();return {from,until,weekdays:[...new Set(b.weekdays.map(x=>integer(x,1,7)))].sort(),...interval(b.start,b.end),label:b.label===undefined?'Bận':clean(b.label,100),allowOverlap:b.allowOverlap===true};}
export function attendanceInput(raw:unknown){const b=fields(raw,['classId','date','start','status']);if(typeof b.status!=='string'||!['PLANNED','ATTENDED','ABSENT_FREE','ABSENT_CHARGED'].includes(b.status))throw invalid();return {classId:uuid(b.classId),date:dateOnly(b.date),start:integer(b.start,0,1439),status:b.status};}
export function reservationInput(raw:unknown){const b=fields(raw,['slots','ttlMinutes']);return {slots:candidates(b.slots),ttlMinutes:integer(b.ttlMinutes,1,120)};}
