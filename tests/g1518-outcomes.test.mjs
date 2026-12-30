import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chanceModel } from '../apps/api/src/bot/chance.ts';
import { blankPlan, readPlan, updatePlan } from '../apps/api/src/bot/planning.ts';
const it = (s, f) => test('G15.18 ' + s, f);
const details = {
  subject: 'Toan',
  analysis: { grade: 11, mode: 'ONLINE', duration: 90, fee: 0, days: [2, 4] },
  decision: { status: 'MATCHED', perSession: 400000, schedule: [{ start: 1170 }] },
};
const samples = (count = 10, wins = 6) =>
  Array.from({ length: count }, (_, i) => ({ id: randomUUID(), details, won: i < wins }));
const state = { ...blankPlan(), enabled: true };
const id = randomUUID(),
  a = { action: 'outcome', id, version: 1, value: 'WON', confirm: true };
const change = (s, b, ok = true) => updatePlan(s, b, 1, new Date(), ok);
it('disabled has no examples and no percent', () => {
  const m = chanceModel(false, samples());
  assert.equal(m.count, 0);
  assert.equal(m.estimate(id, details).percent, null);
});
it('cold start and self exclusion do not leak outcomes into a prediction', () => {
  const rows = samples(8);
  const m = chanceModel(true, rows);
  assert.equal(m.estimate(rows[0].id, details).reason, 'TOO_FEW');
  assert.ok(m.estimate(id, details).percent > 50);
});
it('similarity requires same mode and subject, excludes rejected and blocked offers', () => {
  const m = chanceModel(true, samples());
  assert.equal(m.estimate(id, { ...details, subject: 'Anh' }).percent, null);
  assert.equal(
    m.estimate(id, { ...details, analysis: { ...details.analysis, mode: 'OFFLINE' } }).reason,
    'NO_NEIGHBORS'
  );
  assert.equal(
    m.estimate(id, { ...details, analysis: { ...details.analysis, blocked: true } }).percent,
    null
  );
  assert.equal(m.estimate(id, { ...details, decision: { status: 'REJECTED' } }).percent, null);
});
it('deduplicates and ignores failed qualification, caps nearest neighbors at 24', () => {
  const rows = samples(30);
  const m = chanceModel(true, [
    ...rows,
    ...rows,
    { id: 'r', won: true, details: { ...details, decision: { status: 'REJECTED' } } },
  ]);
  assert.equal(m.count, 30);
  assert.equal(m.estimate(id, details).count, 24);
});
it('smoothed, deterministic estimates with evidence and nondegenerate range', () => {
  const x = chanceModel(true, samples(10, 8)).estimate(id, details);
  assert.equal(x.count, 10);
  assert.equal(x.won, 8);
  assert.ok(x.low < x.percent && x.percent < x.high);
  assert.deepEqual(chanceModel(true, samples(10, 8)).estimate(id, details), x);
  assert.ok(chanceModel(true, samples(9, 0)).estimate(id, details).percent > 0);
  assert.ok(chanceModel(true, samples(9, 9)).estimate(id, details).percent < 100);
});
it('near outcomes receive more weight than less similar ones', () => {
  const rows = samples(10, 5);
  for (const r of rows.slice(5))
    r.details = { ...details, analysis: { ...details.analysis, grade: 8, fee: 12 } };
  assert.ok(chanceModel(true, rows).estimate(id, details).percent > 50);
});
it('private posting data never appears in output', () => {
  const d = { ...details, sourceSender: 'private-sender', centerKey: 'secret', contact: 'hidden' };
  const x = chanceModel(
    true,
    samples().map((r) => ({ ...r, details: d }))
  ).estimate(id, d);
  assert.doesNotMatch(JSON.stringify(x), /private-sender|secret|hidden/);
});
it('outcomes require personal linked application, explicit choice, opt-in and confirmation', () => {
  assert.throws(() => change(blankPlan(), a));
  assert.throws(() => change(state, a, false));
  for (const f of [
    { confirm: false },
    { value: 'CANCELLED' },
    { id: '1' },
    { version: 2 },
    { status: 'ASSIGNED' },
  ])
    assert.throws(() => change(state, { ...a, ...f }));
});
it('revisions replace one label, undo and forget do not mutate original', () => {
  const won = change(state, a),
    lost = change(won, { ...a, value: 'LOST' });
  assert.deepEqual(lost.labels, [{ id, won: false }]);
  assert.equal(won.labels[0].won, true);
  assert.deepEqual(state.labels, []);
  assert.deepEqual(change(lost, { ...a, value: 'UNDO' }), state);
  assert.deepEqual(change(won, { action: 'forget', version: 1, confirm: true }), blankPlan());
  assert.throws(() => change(won, { action: 'forget', version: 1, confirm: false }));
});
it('pause preserves notes and corrupted duplicate labels fail closed', () => {
  const s = change(state, a);
  assert.deepEqual(change(s, { action: 'learning', version: 1, enabled: false }).labels, s.labels);
  assert.throws(() => readPlan({ ...s, labels: [...s.labels, ...s.labels] }));
  assert.throws(() => readPlan({ ...s, secret: 'extra' }));
});
