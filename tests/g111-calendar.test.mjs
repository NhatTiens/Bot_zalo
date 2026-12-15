import test from 'node:test';
import assert from 'node:assert/strict';
import {expand} from '../apps/api/src/calendar/rules.ts';
const cid='00000000-0000-4000-8000-000000000001';
const eid='00000000-0000-4000-8000-000000000002';
const date='2026-12-14';
const now=new Date('2026-12-14T03:00:00Z');
const base=()=>({classes:[{id:cid,startDate:date,states:[{date,status:'ACTIVE',version:1}]}],rules:[{id:'rule',classId:cid,effectiveFrom:date,slots:[{weekday:1,start:450,end:540}]}],busy:[],exceptions:[],reservations:[]});
function events(b,matching=false){return expand(b,date,'2026-12-21',now,matching,false);}
test('G11.1 normal planned event has no exception identifier',()=>{const [r]=events(base());assert.equal(r.exceptionId,undefined);assert.equal(r.version,1);});
test('G11.1 free absence exposes scoped exception ID and version for makeup',()=>{const b=base();b.exceptions.push({id:eid,classId:cid,date,start:450,status:'ABSENT_FREE',makeupDate:null,makeupStart:null,makeupEnd:null,version:2});const [r]=events(b);assert.equal(r.exceptionId,eid);assert.equal(r.hasMakeup,false);assert.equal(r.version,2);assert.equal(r.originalKey,`${cid}:${date}:450`);assert.deepEqual(events(b,true),[]);});
test('G11.1 existing makeup is identified and original not offered for another',()=>{const b=base();b.exceptions.push({id:eid,classId:cid,date,start:450,status:'ABSENT_FREE',makeupDate:'2026-12-15',makeupStart:600,makeupEnd:690,makeupStatus:'PLANNED',version:3});const rows=events(b);assert.equal(rows.length,2);assert.equal(rows[0].hasMakeup,true);assert.equal(rows[1].id,eid);assert.equal(rows[1].originalKey,rows[0].originalKey);assert.deepEqual(events(b,true),[]);});
test('G11.1 matching output does not expose exception ID on attended lesson',()=>{const b=base();b.exceptions.push({id:eid,classId:cid,date,start:450,status:'ATTENDED',makeupDate:null,makeupStart:null,makeupEnd:null,version:2});assert.equal(events(b,true)[0].exceptionId,undefined);});
