import {fields,invalid,uuid} from '../auth/security.ts';
import {clean,integer} from '../tutor/rules.ts';
import {ContractError} from '../foundation/contracts.ts';
export const conflict=(message='Invalid recruitment transition')=>new ContractError(409,'CONFLICT',message);
export function permit(role:string,manager=false){if(!(manager?['OWNER','MANAGER']:['OWNER','MANAGER','RECRUITER']).includes(role))throw new ContractError(403,'FORBIDDEN','Permission denied');}
const choice=<T extends string>(v:unknown,allowed:readonly T[]):T=>{if(typeof v!=='string'||!allowed.includes(v as T))throw invalid();return v as T;};
const key=(v:unknown)=>{const s=clean(v,64).toUpperCase();if(!/^[A-Z0-9_-]+$/.test(s))throw invalid();return s;};
const subject=(v:unknown)=>clean(v,80).toLowerCase();
const mode=(v:unknown)=>choice(v,['ONLINE','OFFLINE'] as const);
const grade=(v:unknown)=>integer(v,0,12); // 0 = adult / non-school subject
export function recruitmentInput(raw:unknown){const b=fields(raw,['code','title','subject','grade','mode','sessionsPerWeek','duration','payVnd','feeVnd','minExperienceYears']);return {code:key(b.code),title:clean(b.title,120),terms:{subject:subject(b.subject),grade:grade(b.grade),mode:mode(b.mode),sessionsPerWeek:integer(b.sessionsPerWeek,1,7),duration:integer(b.duration,30,240),payVnd:integer(b.payVnd,1,100000000),feeVnd:integer(b.feeVnd,0,100000000),minExperienceYears:integer(b.minExperienceYears,0,80)}};}
export function applicantInput(raw:unknown){const b=fields(raw,['sourceRef','alias','subject','grade','mode','experienceYears','minPayVnd','availabilityConfirmed','consentConfirmed']);if(b.consentConfirmed!==true||typeof b.availabilityConfirmed!=='boolean')throw invalid();const sourceRef=key(b.sourceRef);if(sourceRef.startsWith('ERASED-'))throw invalid();return {sourceRef,alias:clean(b.alias,80),details:{subject:subject(b.subject),grade:grade(b.grade),mode:mode(b.mode),experienceYears:integer(b.experienceYears,0,80),minPayVnd:integer(b.minPayVnd,0,100000000),availabilityConfirmed:b.availabilityConfirmed}};}
export type Terms=ReturnType<typeof recruitmentInput>['terms'];
export type Details=ReturnType<typeof applicantInput>['details'];
export function matching(t:Terms,d:Details){const reasons:string[]=[];if(t.subject!==d.subject)reasons.push('SUBJECT');if(t.grade!==d.grade)reasons.push('GRADE');if(t.mode!==d.mode)reasons.push('MODE');if(d.experienceYears<t.minExperienceYears)reasons.push('EXPERIENCE');if(d.minPayVnd>t.payVnd)reasons.push('PAY');if(!d.availabilityConfirmed)reasons.push('AVAILABILITY_UNCONFIRMED');return {eligible:reasons.length===0,reasons,manualReviewRequired:true};}
export const actions=['OPEN','REVIEW','OFFER','DECLINE','ASSIGN','REOPEN','CANCEL','FEE_RECEIVED'] as const;
export type Action=typeof actions[number];
export function actionInput(raw:unknown){const b=fields(raw,['action','confirm'],['applicantId']);if(b.confirm!==true)throw invalid();const action=choice(b.action,actions);if((action==='OFFER')!==Object.hasOwn(b,'applicantId'))throw invalid();return {action,applicantId:action==='OFFER'?uuid(b.applicantId):null};}
export function nextState(state:string,action:Action){const map:Record<Action,Record<string,string>>={OPEN:{DRAFT:'OPEN'},REVIEW:{OPEN:'REVIEWING'},OFFER:{REVIEWING:'OFFERED'},DECLINE:{OFFERED:'OPEN'},ASSIGN:{OFFERED:'FILLED'},REOPEN:{FILLED:'OPEN'},CANCEL:{DRAFT:'CANCELLED',OPEN:'CANCELLED',REVIEWING:'CANCELLED'},FEE_RECEIVED:{FILLED:'FILLED'}};const next=map[action][state];if(!next)throw conflict();return next;}
export function reviewInput(raw:unknown){const b=fields(raw,['status','confirm']);if(b.confirm!==true)throw invalid();return choice(b.status,['SHORTLISTED','REJECTED','WITHDRAWN'] as const);}
export function canReview(recruitment:string,applicant:string,next:string){if(!['OPEN','REVIEWING'].includes(recruitment)||!['APPLIED','SHORTLISTED'].includes(applicant)||applicant===next)throw conflict();}
export function replyDraft(code:string,status:string,raw:unknown){const b=fields(raw,['code','intent','confirm']);if(b.confirm!==true||key(b.code)!==code||b.intent!=='APPLY')throw invalid();if(status!=='FILLED')throw conflict('Recruitment is not filled');return {text:`Lớp ${code} hiện đã được giao gia sư. Cảm ơn bạn đã quan tâm.`,delivered:false,externalActions:false};}
