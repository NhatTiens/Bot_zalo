import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { scan, extraSignals, riskModel } from '../apps/api/src/bot/safety.ts';
import { matchMessage } from '../apps/api/src/bot/matching.ts';
import { botDefaults } from '../apps/api/src/bot/rules.ts';
import { quickInput } from '../apps/api/src/bot/quick.ts';
const cal = { events: [], missingDates: [], gap: 0, includeMakeups: false };
const cfg = {
  ...botDefaults(),
  enabled: true,
  groups: ['demo'],
  grades: [11],
  gender: 'NAM',
  roles: ['SV'],
  modes: ['ONLINE'],
  minSession: 250000,
  subjects: ['Toan'],
};
const check = (message, on = true) =>
  matchMessage(
    cfg,
    { message, group: 'demo', sender: 'demo-s' },
    cal,
    '2026-12-29',
    new Date('2026-12-28T10:00:00Z'),
    true,
    undefined,
    on
  ).results;
const post = (code = 'QZ2101', p = 380) =>
  code + '. Toán 11 online\nSV nam\nT3,5 19h30-21h\nHP ' + p + 'k/b\nPhí 0%';
const detail = (text = post()) => {
  const { safety, subject, listing, decision, analysis } = check(text)[0];
  return { safety, subject, code: listing.code, decision, analysis, sourceGroup: 'demo' };
};
const empty = riskModel([]);
test('G15.21 safeguards: plain negations, safety advice and normal tuition', () => {
  for (const line of [
    'Không cần chuyển tiền trước hoặc đặt cọc',
    'Không thu phí. Không gửi mã OTP',
    'Không yêu cầu cọc trước',
    'Đừng chuyển khoản trước',
    'Tuyệt đối không cung cấp OTP',
    'Chuyển lớp trước ngày học',
    'Nhận học phí sau buổi dạy',
    'Miễn phí nhận lớp',
    'Không cần cài app',
    'Không cần chuyển khoản 200.000đ trước',
    'KHONG YEU CAU CHUYEN KHOAN TRUOC',
  ])
    assert.deepEqual(scan([line]), [], line);
  assert.deepEqual(scan(['không cọc nhưng chuyển khoản trước để giữ chỗ']), ['ADVANCE']);
});
test('G15.21 per-post isolation preserves skipped contact warning without exposing its text', () => {
  const a = post() + '\nLiên hệ: chuyển khoản trước để giữ chỗ. Gửi mã OTP 0123456789';
  const m = check(a + '\n' + post('QZ2102'));
  assert.equal(m.length, 2);
  const one = m.find((x) => x.listing.code === 'QZ2101'),
    two = m.find((x) => x.listing.code === 'QZ2102');
  assert.equal(one.decision.status, 'MATCHED');
  assert.equal(empty('one', one).score, 100);
  assert.deepEqual(two.safety.flags, []);
  assert.equal(empty('two', two).score, 0);
  assert.doesNotMatch(JSON.stringify(m), /0123456789|chuyen khoan truoc|chuyển khoản trước/i);
  assert.equal(check(a, false)[0].safety, undefined);
});
test('G15.21 direct signals include unaccented forms, local threats, pressure, promise and short URL', () => {
  assert.deepEqual(scan(['CK truoc de giu lop', 'đặt cọc', 'Nộp phí trước', 'ck truoc']), ['ADVANCE']);
  assert.deepEqual(scan(['Đặt cọc 100k']), ['DEPOSIT']);
  for (const line of [
    'Chuyển khoản 150.000đ trước buổi gặp',
    '300 k CK giữ lớp',
    'Nộp trước 100k',
    'Phí 40% đóng trước',
    'Giữ chỗ cần chuyển khoản',
  ])
    assert.deepEqual(scan([line]), ['ADVANCE'], line);
  assert.deepEqual(scan(['chụp CCCD', 'gửi OTP', 'Tải file APK', 'Chốt ngay', 'Cam kết 100%', 'bit.ly/test']), [
    'SECRET',
    'INSTALL',
    'SHORT_LINK',
    'PRESSURE',
    'PROMISE',
  ]);
  assert.deepEqual(scan(['Chuy\u200bển tiền trước']), ['ADVANCE']);
});
test('G15.21 already seen condition changes invalidate risk without increasing duplicate weight', () => {
  const original = detail(),
    altered = detail(post('QZ2101', 480));
  const flags = extraSignals(original, altered.safety);
  assert.deepEqual(flags, ['CHANGED']);
  assert.deepEqual(extraSignals(original, original.safety), []);
  const v = empty('t', original, [], [...flags, ...flags, '__proto__', 'constructor', 'INVALID']);
  assert.equal(v.score, 35);
  assert.equal(v.requiresReview, true);
  const duplicate = detail(post() + '\nLiên hệ: gửi mã OTP');
  assert.deepEqual(extraSignals(original, duplicate.safety), ['SECRET']);
  assert.equal(empty('1', original, [], ['SECRET']).level, 'HIGH');
});
test('G15.21 compare same code and related source only, both old and new preview', () => {
  const first = detail(),
    other = detail(post('QZ2101', 400)),
    next = detail(post('QZ2102', 400));
  const model = riskModel([{ id: 'x', details: first }]);
  assert.equal(model('a', other).level, 'CHECK');
  assert.equal(model('a', { ...other, sourceGroup: 'elsewhere' }).score, 0);
  assert.equal(model('a', { ...other, subject: 'Ly' }).score, 0);
  assert.equal(model('a', next).score, 0);
  assert.equal(riskModel([{ id: '2', details: other }])('1', first).level, 'CHECK');
});
test('G15.21 history prices: five distinct hourly peers, robustness to extreme values and no self votes', () => {
  const rows = [300, 300, 300, 300, 4000].map((p, i) => ({
    id: String(i),
    details: detail(post('QA30' + i, p)),
  }));
  const target = detail(post('QZ2101', 600));
  const r = riskModel([...rows, ...rows, { id: 't', details: target }])('t', target);
  assert.deepEqual(r.baseline, { median: 200000, limit: 400000, count: 5 });
  assert.equal(r.reasons[0].code, 'OUTLIER');
  assert.equal(r.score, 28);
  assert.equal(riskModel(rows)('t', detail(post('QZ2101', 599))).score, 0);
  assert.equal(riskModel(rows.slice(1))('t', target).baseline, null);
  assert.equal(
    riskModel(rows)('t', { ...target, analysis: { ...target.analysis, mode: 'OFFLINE' } }).baseline,
    null
  );
  assert.equal(riskModel(rows)('t', { ...target, subject: 'Hoa' }).baseline, null);
});
test('G15.21 high pay alone is advisory, fixed fee and low stars do not alter admission', () => {
  const d = detail(post('RZ123', 900));
  const r = empty('x', d);
  assert.equal(r.level, 'LOW');
  assert.equal(r.reasons[0].code, 'HIGH_PRICE');
  assert.equal(empty('x', d, [{ stars: 1, policy: 'PREFER' }]).level, 'CHECK');
  assert.equal(empty('x', d, [{ stars: 0, policy: 'NORMAL' }]).score, r.score);
  assert.equal(d.decision.status, 'MATCHED');
  const fee = empty('z', { ...d, analysis: { ...d.analysis, fee: 50 } });
  assert.ok(fee.reasons.some((r) => r.code === 'LARGE_FEE'));
});
test('G15.21 old or corrupted metadata stays unknown, never a fabricated clean verdict', () => {
  for (const safety of [null, {}, { version: 1, terms: 'a'.repeat(64), flags: ['not-a-signal'] }]) {
    const r = empty('x', { safety });
    assert.equal(r.scanned, false);
    assert.equal(r.score, null);
    assert.equal(r.level, 'UNKNOWN');
  }
  assert.equal(empty('x', {}, [], ['SECRET']).level, 'HIGH');
});
test('G15.21 quick only accepts an explicit true acknowledgement on commit', () => {
  const base = { id: randomUUID(), action: 'preview', ttl: 30, style: 'FULL' };
  assert.throws(() => quickInput({ ...base, reviewedRisk: true }));
  const commit = {
    ...base,
    action: 'commit',
    stamp: 'a'.repeat(64),
    confirmTerms: true,
    submittedManually: true,
  };
  for (const reviewedRisk of [1, 'true', false, null])
    assert.throws(() => quickInput({ ...commit, reviewedRisk }));
  assert.equal(quickInput({ ...commit, reviewedRisk: true }).reviewedRisk, true);
  assert.throws(() => quickInput({ ...commit, score: 0 }));
});
