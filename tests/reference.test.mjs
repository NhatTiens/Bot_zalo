import test from 'node:test';import assert from 'node:assert/strict';import {parseMessage,parseCandidates} from '../reference/tutor-bot/parser.mjs';import {available} from '../reference/tutor-bot/engine.mjs';
const text='ZZ123 SV: Toán 10\nTg: 2b/tuần, 90p/b, tối T2,4\nHp: 200k/b\nOnline';
test('legacy reference parses synthetic class',()=>{const [c]=parseMessage(text);assert.equal(c.code,'ZZ123');assert.equal(c.duration,90);assert.equal(c.count,2);});
test('legacy reference splits multiple subjects',()=>assert.equal(parseCandidates(text.replace('Toán 10','Toán và Hóa 10')).length,2));
test('legacy reference 30-minute boundary',()=>assert.equal(available({day:2,start:720,end:800},[{day:2,start:600,end:690}],30),true));
