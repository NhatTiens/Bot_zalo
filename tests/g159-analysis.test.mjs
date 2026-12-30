import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMessage, botDefaults, evaluate, looksLikeListing } from '../apps/api/src/bot/rules.ts';
import { areaLabel, areaMatches } from '../apps/api/src/bot/vietnamese.ts';
import { personalIdentity, summarize } from '../apps/api/src/bot/insights.ts';
import { preparePersonal } from '../apps/api/src/integration/personal.ts';
import { batch159, offline159 } from '../apps/customer-web/public/examples.js';
import { createBridge } from '../apps/zalo-personal/bridge.mjs';

const baseline =
  'BH15801. Toán 11\nOnline\nYêu cầu: SV nam KN\nLịch: 2b/tuần 90p/b, T2,4 tối 7h30\nHP: 350k/b\nPhí: 0%';
const parse = (post = baseline, g = 'A') => parseMessage(post, g)[0];
const cfg = {
  ...botDefaults(),
  enabled: true,
  groups: ['A', 'B'],
  roles: ['SV'],
  subjects: ['Toan'],
  grades: [11],
  gender: 'NAM',
  experienceYears: 2,
  minSession: 270000,
};
const empty = { events: [], missingDates: [], gap: 30, includeMakeups: false };
function result(post = baseline, changes = {}, calendar = empty) {
  const c = typeof post === 'string' ? parse(post) : post;
  const d = evaluate(
    c,
    { ...cfg, ...changes },
    { group: 'A', sender: 'demo' },
    calendar,
    '2026-12-24',
    new Date('2026-12-23T06:00:00Z')
  );
  return { ...d, ...summarize(c, d) };
}
const source = { group: 'pq:' + '0'.repeat(64), sender: 'pu:' + 'b'.repeat(64), eventId: 'f'.repeat(64) };
const post = (part, repl) => baseline.replace(part, repl);
test('G15.9 H12 original and unaccented input still match at the expected time', () => {
  for (const text of [
    baseline,
    baseline.normalize('NFD'),
    baseline.replace('Toán', 'Toan').replace('Online', 'onl').replace('Lịch', 'TG'),
  ]) {
    const r = result(text);
    assert.equal(r.status, 'MATCHED');
    assert.equal(r.score, 100);
    assert.equal(r.perSession, 350000);
    assert.deepEqual(
      r.schedule.map((s) => [s.weekday, s.start, s.end]),
      [
        [1, 1170, 1260],
        [3, 1170, 1260],
      ]
    );
  }
});
test('G15.9 mixed emoji post keeps each price, role, fee and timetable separate', () => {
  const xs = parseMessage(batch159, 'A');
  assert.deepEqual(
    xs.map((c) => c.code),
    ['GS15901', 'GS15902', 'GS15903']
  );
  assert.deepEqual(
    xs.map((x) => result(x).status),
    ['MATCHED', 'REJECTED', 'REVIEW']
  );
  assert.deepEqual(
    xs.map((x) => result(x).score),
    [100, 80, 90]
  );
  assert.deepEqual(
    xs.map((x) => result(x).perSession),
    [350000, 100000, 350000]
  );
  assert.deepEqual(
    xs.map((c) => c.fee),
    [0, 0, null]
  );
  assert.ok(result(xs[2]).review.includes('FEE_ASSUMED'));
  assert.ok(result(xs[1]).rejected.includes('PAY_LIMIT'));
});
test('G15.9 marker formats do not create phantom classes from headers or contacts', () => {
  for (const header of [
    '#BH15801',
    'Mã số: BH-15801',
    'Mã lớp BH15801',
    '[MS: BH15801]',
    '1) BH15801',
    '🔥 BH15801',
    'ML: BH15801',
    '[BH15801]',
  ]) {
    const xs = parseMessage(
      'Tổng hợp các lớp mới\n' + post('BH15801', header) + '\nLH: 0900000000\n0900000000. Liên hệ',
      'A'
    );
    assert.equal(xs.length, 1, header);
    assert.equal(xs[0].code, 'BH15801', header);
  }
});
test('G15.9 two numbered offers without codes stay separate and require review', () => {
  const xs = parseMessage('1. Toán 11 online | HP 350k/b\n2. Tiếng Anh 10 online | HP 400k/b', 'A');
  assert.equal(xs.length, 2);
  assert.deepEqual(
    xs.map((x) => x.pay[0].amount),
    [350000, 400000]
  );
  assert.ok(result(xs[0]).review.includes('MISSING_CODE'));
});
test('G15.9 subject names are not inferred from the words gia sư, học sinh, địa lý or sinh viên', () => {
  for (const [header, expected] of [
    ['Tìm gia sư Toán lớp 11', 'Toan'],
    ['Cần GV nữ dạy Toán lớp 11', 'Toan'],
    ['Tìm gia sư là SV nam dạy kèm Tiếng Anh 11', 'Anh'],
    ['Địa lý 11', 'Dia'],
    ['Lịch sử 11', 'Su'],
    ['Tiếng Anh 11', 'Anh'],
    ['T.Anh 11', 'Anh'],
    ['Vật lí 11', 'Ly'],
    ['Toán11', 'Toan'],
    ['Toann lớp 11', 'Toan'],
  ]) {
    assert.deepEqual(parse(post('Toán 11', header)).subjects, [expected], header);
  }
});
test('G15.9 written weekdays, multiple delimiters and duration from explicit ranges', () => {
  for (const when of [
    'Thứ hai và thứ tư từ 19h30 đến 21h',
    'T2-T4 19:30–21:00',
    'T2 & T4 19g30-21g',
    'T2/4 19h30-21h',
    'T2, T4 tối 7h30–9h',
  ]) {
    const r = result(post('2b/tuần 90p/b, T2,4 tối 7h30', when));
    assert.equal(r.status, 'MATCHED', when);
    assert.deepEqual(r.days, [1, 3]);
    assert.equal(r.duration, 90);
  }
});
test('G15.9 conflicting schedule, absent time or no duration cannot match', () => {
  for (const when of [
    '2b/t, T2-T4 19h30',
    'T2-T4 tối',
    '3b/t 90p/b T2-T4 19h30',
    'T2,T4 19h30-21h 60p/b',
    '2b/t T2 T4 25h-27h',
    'T2-T4 19h30-21h hoặc T7 8h-9h30',
  ]) {
    const r = result(post('2b/tuần 90p/b, T2,4 tối 7h30', when));
    assert.equal(r.status, 'REVIEW', when);
    assert.ok(r.score <= 75);
  }
});
test('G15.9 common session units with spacing and valid VND grouping', () => {
  for (const hp of [
    '350k/buổi',
    '350.000đ/buổi',
    '350,000 VND/ca',
    '350 nghìn/b',
    '350 ngàn/buổi',
    '350k/90p',
    '3tr5/10b',
    '3,5 triệu/10 buổi',
  ]) {
    const r = result(post('350k/b', hp));
    assert.equal(r.perSession, 350000, hp);
    assert.equal(r.status, 'MATCHED', hp);
  }
});
test('G15.9 hour rate uses duration, monthly amount is never divided by a guessed month', () => {
  assert.equal(result(post('350k/b', '200k/giờ')).perSession, 300000);
  const r = result(post('350k/b', '3 triệu/tháng'));
  assert.equal(r.pay.unit, 'MONTH');
  assert.equal(r.perSession, null);
  assert.equal(r.status, 'REVIEW');
});
test('G15.9 ambiguous fees, price ranges and estimates never silently match', () => {
  for (const term of ['300-400k/b', '300k đến 400k/b', 'khoảng 350k/b', 'thỏa thuận', '350k/b hoặc 500k/b']) {
    assert.notEqual(result(post('350k/b', term)).status, 'MATCHED', term);
  }
  for (const fee of [
    'Phí 0-30%',
    'Phí 10% hoặc 30%',
    'Phí 5% và phí 8%',
    'Phí 200k',
    'Phí thỏa thuận',
    'Phí 101%',
    '',
  ]) {
    assert.equal(result(post('Phí: 0%', fee)).status, 'REVIEW', fee);
  }
  assert.ok(result(post('Phí: 0%', 'Phí nhận lớp 40%')).rejected.includes('FEE_LIMIT'));
  assert.equal(result(post('Phí: 0%', ''), { maxFee: 10 }).status, 'REVIEW');
});
test('G15.9 role-specific hourly and session rates are kept apart', () => {
  const t = post('350k/b', 'SV 300k/b, GV 450k/b').replace('SV nam KN', 'SV/GV nam');
  assert.equal(result(t).perSession, 300000);
  assert.equal(result(t, { roles: ['GV'] }).perSession, 450000);
});
test('G15.9 experience, gender, denied roles, closed offers and conditions', () => {
  assert.equal(parse(post('SV nam KN', 'SV nữ 3 năm kinh nghiệm')).gender, 'NU');
  assert.ok(result(post('SV nam KN', 'SV nam 3 năm kinh nghiệm')).rejected.includes('EXPERIENCE'));
  assert.ok(result(post('SV nam KN', 'không nhận SV')).rejected.includes('ROLE'));
  assert.equal(result(post('SV nam KN', 'SV nữ có KN')).status, 'REJECTED');
  assert.equal(result(post('SV nam KN', 'ưu tiên SV sư phạm')).status, 'REVIEW');
  assert.equal(result(post('SV nam KN', 'SV nam bắt buộc có IELTS')).status, 'REVIEW');
  assert.equal(result(baseline + '\nĐã có gia sư').score, 0);
  assert.ok(result(baseline + '\nĐã chốt').rejected.includes('CLOSED_LISTING'));
});
test('G15.9 offline area recognizes Q.10 without conflating it with Q.1', () => {
  const c = parse(offline159);
  assert.equal(c.mode, 'OFFLINE');
  assert.equal(areaLabel(c.area), 'Quận 10');
  assert.equal(areaMatches(c.area, 'Quận 1'), false);
  assert.ok(areaMatches(c.area, 'q10'));
  const r = result(c, { roles: ['GV'], gender: 'NU', experienceYears: 3, modes: ['OFFLINE'], areas: ['Q10'] });
  assert.equal(r.status, 'REVIEW');
  assert.equal(r.perSession, 375000);
  assert.ok(r.review.includes('TRAVEL_REVIEW'));
  assert.equal(areaLabel('12 đường X, Bình Thạnh, TP.HCM'), 'Bình Thạnh');
});
test('G15.9 safe summary excludes raw address, original message and contact information', () => {
  const c = parse(post('Online', 'ĐC: 12 Đường Riêng, Quận 10, LH 0901234567\nOffline') + '\nSDT: 0901234567');
  const data = JSON.stringify(result(c));
  assert.ok(!/0901234567|duong rieng|BH15801|Đường Riêng/i.test(data));
  assert.ok(data.includes('Quận 10'));
});
test('G15.9 source restrictions, stopped bot and four-week calendar override the score', () => {
  for (const patch of [{ groups: [] }, { enabled: false }, { senders: ['x'] }]) {
    const r = result(baseline, patch);
    assert.equal(r.score, 0);
    assert.equal(r.status, 'REJECTED');
  }
  const r = result(
    baseline,
    {},
    { ...empty, events: [{ id: 'b', kind: 'BUSY', date: '2027-01-18', start: 1170, end: 1260 }] }
  );
  assert.ok(r.rejected.includes('NO_FULL_SCHEDULE'));
  assert.equal(r.score, 75);
});
test('G15.9 cross-group identity requires full terms. Pay, location, requirements and times matter', () => {
  const id = (m, g = 'A') => personalIdentity(parse(m, g), 'Toan');
  assert.equal(id(baseline), id(post('350k/b', '350.000đ/buổi'), 'B'));
  for (const msg of [
    post('350k', '400k'),
    post('nam', 'nữ'),
    post('T2,4', 'T3,5'),
    post('11', '10'),
    post('0%', '5%'),
    post('Online', 'Địa chỉ: Thủ Đức'),
  ]) {
    assert.notEqual(id(baseline), id(msg, 'B'));
  }
  const incomplete = post('Phí: 0%', '');
  assert.notEqual(id(incomplete), id(incomplete, 'B'));
  assert.equal(id(incomplete), id(incomplete));
  assert.notEqual(personalIdentity(parse(), 'Ly'), id(baseline));
});
test('G15.9 personal prefilter and strict command boundary', () => {
  for (const message of [
    'chào buổi tối',
    'Mọi người khỏe không?',
    'Liên hệ Zalo 0901234567',
    'Cho mình hỏi bài Toán 11',
  ]) {
    assert.equal(preparePersonal({ ...source, message }, false), null, message);
  }
  assert.ok(looksLikeListing(parse()));
  assert.ok(preparePersonal({ ...source, message: batch159 }, false));
  assert.equal(createBridge({ demo: false }).simulate('batch159'), false);
});
test('G15.9 limits and malformed inputs', () => {
  assert.throws(() => parse('a'.repeat(12001)));
  assert.throws(() => parse(Array(13).fill(baseline).join('\n')));
  assert.equal(parseMessage(Array(12).fill(baseline).join('\n'), 'A').length, 12);
  assert.throws(() => parse(Array(12).fill(post('Toán 11', 'Toán Lý Hóa 11')).join('\n')));
  assert.equal(parse('BH123. Toán 11\nOnline\nHP: 250k/b').count, null);
});
test('G15.9 explicit negatives and preferences never become positive gender or experience requirements', () => {
  const none = post('SV nam KN', 'SV nam, không yêu cầu kinh nghiệm');
  assert.equal(parse(none).experience, false);
  assert.equal(result(none, { experienceYears: 0 }).status, 'MATCHED');
  const excluded = post('SV nam KN', 'SV, không nhận gia sư nữ');
  assert.ok(result(excluded, { gender: 'NU' }).rejected.includes('GENDER'));
  assert.equal(result(excluded, { gender: 'NAM' }).status, 'REVIEW');
  assert.equal(result(post('SV nam KN', 'SV, ưu tiên nữ')).status, 'REVIEW');
  assert.ok(result(post('SV nam KN', 'SV nam KN ít nhất 3 năm')).rejected.includes('EXPERIENCE'));
  assert.equal(result(post('Phí: 0%', 'Không miễn phí')).status, 'REVIEW');
});
test('G15.9 day ranges, ambiguous conditions and compact field order', () => {
  const c = parse('Toán11 online | SV nam | T2-T4 19h-20h30 | 300k/b | phí 0%');
  assert.equal(c.code, null);
  assert.ok(c.subjects.includes('Toan'));
  assert.equal(
    result('MS15901. Toán 11 Online, 2b/t, T2,T4 19h30-21h, 350k/b, miễn phí, chỉ nhận GV').status,
    'REJECTED'
  );
  assert.equal(parse('MS15901. Toán 11 online').code, 'MS15901');
  assert.equal(result(post('Phí: 0%', 'Phí 0,5%')).fee, 0.5);
  assert.equal(result(post('350k/b', '350k/1.5h')).perSession, 350000);
  assert.equal(result(post('SV nam KN', 'GV hoặc SV')).status, 'MATCHED');
  assert.equal(result(baseline + '\nLớp đã có người nhận').status, 'REJECTED');
});
