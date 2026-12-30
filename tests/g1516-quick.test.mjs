import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { quickInput, quickPlan, settingsKey } from '../apps/api/src/bot/quick.ts';
import { changeDirectory, emptyDirectory } from '../apps/api/src/bot/directory.ts';
import { matchMessage } from '../apps/api/src/bot/matching.ts';
import { botDefaults } from '../apps/api/src/bot/rules.ts';
import { sample1514 } from '../apps/customer-web/public/examples.js';
const now = new Date('2026-12-25T03:00:00Z'),
  from = '2026-12-26';
const group = 'pq:' + 'a'.repeat(64),
  sender = 'pu:' + 'b'.repeat(64),
  id = randomUUID();
const cfg = {
  ...botDefaults(),
  enabled: true,
  subjects: ['Toan'],
  grades: [11],
  roles: ['SV'],
  gender: 'NAM',
  experienceYears: 2,
  groups: [group],
  minSession: 250000,
};
const cal = { events: [], gap: 30, includeMakeups: false, missingDates: [] };
const config = { version: 4, settings: cfg };
const match = matchMessage(cfg, { message: sample1514, group, sender }, cal, from, now);
const row = (n) => {
  const x = match.results.find((r) => r.listing.code === 'AI140' + n);
  return {
    subject: x.subject,
    code: x.listing.code,
    decision: x.decision,
    analysis: x.analysis,
    sourceGroup: group,
    sourceSender: sender,
    configVersion: 4,
    configKey: settingsKey(cfg),
  };
};
const request = { action: 'preview', style: 'FULL', ttl: 30, id };
const plan = (r = request, d = row(1), c = config, book = emptyDirectory(), calendar = cal) =>
  quickPlan(quickInput(r), d, c, book, calendar, now);
const it = (name, fn) => test('G15.16 ' + name, fn);
it('full draft includes code, subject, grade, confirmed rate and all meeting times', () => {
  const p = plan();
  for (const s of ['AI1401', 'Toán 11', '360.000', 'T3 19:30', 'T5 19:30', '0%'])
    assert.ok(p.draft.includes(s), s);
  assert.equal(p.slots.length, 8);
  assert.equal(p.terms.priceVnd, 360000);
  assert.equal(p.terms.feePercent, 0);
  assert.doesNotMatch(p.draft, /pq:|pu:|id=|@|Zalo/);
});
it('short and question templates, style and duration are bound to preview', () => {
  const short = plan({ ...request, style: 'SHORT' }),
    ask = plan({ ...request, style: 'ASK' });
  assert.match(ask.draft, /còn tuyển/);
  assert.doesNotMatch(ask.draft, /đăng ký/);
  assert.ok(short.draft.length < plan().draft.length);
  assert.equal(new Set([short.stamp, ask.stamp, plan().stamp, plan({ ...request, ttl: 15 }).stamp]).size, 4);
});
it('strict request permits no recipient, terms, arbitrary text or simulated send operation', () => {
  for (const x of [
    { id: 'x' },
    { ttl: 40 },
    { ttl: '15' },
    { ttl: 0 },
    { style: 'other' },
    { action: 'send' },
    { address: 'x' },
    { priceVnd: 1 },
    { submittedManually: true },
    { draft: 'x' },
    { token: 'x' },
    { auto: true },
  ])
    assert.throws(() => quickInput({ ...request, ...x }));
});
it('commit requires manual submission and terms confirmation', () => {
  const commit = {
    ...request,
    action: 'commit',
    stamp: plan().stamp,
    submittedManually: true,
    confirmTerms: true,
  };
  assert.equal(quickInput(commit).action, 'commit');
  for (const p of [{ stamp: 'xyz' }, { submittedManually: false }, { confirmTerms: 1 }, { auto: true }])
    assert.throws(() => quickInput({ ...commit, ...p }));
});
it('rejected, spelling, tentative schedule and blocked rows cannot create a hold', () => {
  for (const d of [
    row(4),
    row(5),
    row(6),
    { ...row(1), analysis: { ...row(1).analysis, blocked: true } },
    { ...row(1), code: '' },
  ])
    assert.throws(() => plan(request, d));
});
it('monthly and bundle compensation, unknown or assumed fees are excluded', () => {
  const item = row(1);
  for (const bits of [
    { pay: { unit: 'MONTH', amount: 3500000, count: 1 } },
    { pay: { unit: 'BUNDLE', amount: 2900000, count: 8 } },
    { feeAssumed: true },
    { fee: 91 },
    { pay: null },
  ])
    assert.throws(() => plan(request, { ...item, decision: { ...item.decision, ...bits } }));
});
it('current filter, sender, group and worker stop take precedence over old recommendation', () => {
  for (const patch of [
    { enabled: false },
    { groups: ['gone'] },
    { senders: ['gone'] },
    { minSession: 900000 },
    { grades: [10] },
  ])
    assert.throws(() => plan(request, row(1), { settings: { ...cfg, ...patch }, version: 5 }));
  const same = plan(request, row(1), { settings: { ...cfg, groups: [group, 'new'] }, version: 5 });
  assert.notEqual(same.stamp, plan().stamp);
});
it('new block on known sender invalidates an old offer', () => {
  const book = changeDirectory(
    emptyDirectory(),
    {
      action: 'save',
      kind: 'SENDER',
      name: 'Đã chặn',
      aliases: [],
      version: 1,
      stars: 1,
      policy: 'BLOCK',
      note: '',
      decisionId: id,
    },
    row(1)
  );
  assert.throws(() => plan(request, row(1), config, book));
});
it('late conflicts, other holds and missing days reject stale offers', () => {
  for (const kind of ['BUSY', 'LESSON', 'RESERVATION']) {
    const event = { id: 'old', date: '2027-01-19', kind, start: 1170, end: 1260 };
    assert.throws(() => plan(request, row(1), config, emptyDirectory(), { ...cal, events: [event] }));
  }
  assert.throws(() =>
    plan(request, row(1), config, emptyDirectory(), { ...cal, missingDates: ['2026-12-29'] })
  );
});
it('calendar travel gap accepts exact threshold and denies one minute short', () => {
  const check = (end) =>
    plan(request, row(1), config, emptyDirectory(), {
      ...cal,
      events: [{ kind: 'BUSY', id: 'evt', date: '2026-12-29', start: 990, end }],
    });
  assert.doesNotThrow(() => check(1140));
  assert.throws(() => check(1141));
});
