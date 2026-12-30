import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { intake, sender } from '../apps/zalo-personal/intake.mjs';
import { createBridge } from '../apps/zalo-personal/bridge.mjs';
import { bench } from '../scripts/g158/bench.mjs';
import { operations, distribution } from '../scripts/g158/operations.mjs';
import { matchMessage } from '../apps/api/src/bot/matching.ts';
import { botDefaults } from '../apps/api/src/bot/rules.ts';
import { inspectPersonal } from '../apps/api/src/integration/personal.ts';
import { desk } from '../apps/local-ocr/desk.mjs';
import { riskModel } from '../apps/api/src/bot/safety.ts';
const source = { group: 'pq:' + 'a'.repeat(64), sender: 'pu:' + 'b'.repeat(64), eventId: 'c'.repeat(64) };
const listing = 'QT523. Toán 11 online\nSV nam\nT3,5 19h30-21h\nHP 400k/b\nPhí 0%';
test('G15.23 parse once preserves individual flags including contacts, terms, identity and rankings', () => {
  const msg = listing + '\nLiên hệ: gửi mã OTP\n' + listing.replace('QT523', 'QT524');
  const { event, parsed } = inspectPersonal({ ...source, message: msg }, true, true);
  assert.equal(parsed.listings.length, 2);
  assert.deepEqual(parsed.flags, [['SECRET'], []]);
  assert.equal(inspectPersonal({ ...source, message: 'Hello' }, true, true), null);
  const args = [
    {
      ...botDefaults(),
      enabled: true,
      groups: [source.group],
      subjects: ['Toan'],
      grades: [11],
      roles: ['SV'],
      gender: 'NAM',
    },
    event,
    { events: [], missingDates: [], gap: 0, includeMakeups: false },
    '2026-12-30',
    new Date('2026-12-29T13:00Z'),
    true,
    undefined,
    true,
  ];
  assert.deepEqual(matchMessage(...args, parsed), matchMessage(...args));
  assert.throws(() => inspectPersonal({ ...source, message: listing, parsed }, true, true));
});
test('G15.23 median reference excludes every version of the target and reuses identical prices', () => {
  const detail = (code, p) => ({
    code,
    subject: 'Toan',
    analysis: { grade: 11, mode: 'ONLINE' },
    decision: { perHour: p, status: 'MATCHED', pay: { unit: 'HOUR' } },
  });
  const values = [100, 100, 150, 180, 210, 250, 280];
  const peers = values.map((n, i) => ({ id: String(i), details: detail('Q' + i, n) }));
  const model = riskModel([...peers, { id: 'old', details: detail('Q2', 800) }]);
  for (const p of peers) {
    const prices = values.filter((_, i) => String(i) !== p.id).sort((x, y) => x - y);
    const b = model(p.id, p.details).baseline;
    assert.equal(b.count, 6);
    assert.equal(b.median, (prices[2] + prices[3]) / 2);
  }
});
test('G15.23 priority bounded by four events, low-priority messages are never filtered out', async () => {
  const q = intake(),
    order = [];
  const submit = (message, i) =>
    q.offer({ message }, async () => {
      order.push(i);
      return i;
    });
  const a = submit('Xin chào', 0);
  const b = Array.from({ length: 8 }, (_, i) => submit('HP 300k/b', i + 1));
  assert.deepEqual(await Promise.all([a, ...b]), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(order, [1, 2, 3, 4, 0, 5, 6, 7, 8]);
  assert.equal(q.status().pending, 0);
  assert.equal(q.status().bytes, 0);
});
test('G15.23 count and byte budgets include active work, overflow is observable', async () => {
  const q = intake({ limit: 2 }),
    job = Promise.withResolvers();
  const a = q.offer({ message: 'x' }, () => job.promise);
  await Promise.resolve();
  const b = q.offer({ message: 'y' }, () => 2);
  assert.equal(
    q.offer({ message: 'z' }, () => 3),
    undefined
  );
  assert.equal(q.status().pending, 2);
  assert.equal(q.status().dropped, 1);
  job.resolve(1);
  assert.deepEqual(await Promise.all([a, b]), [1, 2]);
  const small = intake({ capacity: 516 });
  assert.equal(
    small.offer({ message: 'abc' }, () => 1),
    undefined
  );
  assert.equal(small.status().dropped, 1);
});
test('G15.23 clear resolves all queued promises even if a handler fails', async () => {
  const q = intake();
  let calls = 0;
  const jobs = Array.from({ length: 20 }, () => q.offer({ message: 'tin' }, () => calls++));
  q.clear();
  await q.wait();
  await Promise.all(jobs);
  assert.equal(calls, 0);
  assert.equal(q.status().discarded, 20);
  const err = q.offer({ message: 'b' }, () => {
    throw Error('test');
  });
  const ok = q.offer({ message: 'b' }, () => 22);
  await assert.rejects(err);
  assert.equal(await ok, 22);
  await q.wait();
  assert.equal(q.status().bytes, 0);
});
test('G15.23 SDK child coalesces backpressure warnings without echoing any message', () => {
  const sent = [],
    callbacks = [];
  const emit = sender((data, cb) => {
    sent.push(data);
    if (cb) callbacks.push(cb);
  });
  for (let i = 0; i < 100; i++) emit({ kind: 'text', input: { message: 'do not return' }, epoch: 4 });
  assert.equal(sent.length, 64);
  emit({ kind: 'offline' });
  assert.equal(sent.length, 65);
  callbacks.forEach((fn) => fn());
  assert.deepEqual(sent.at(-1), { kind: 'overload', count: 36, epoch: 4 });
  assert.equal(sent.length, 66);
});
test('G15.23 bridge pause invalidates active and queued work, notifications never escape', async () => {
  const a = Promise.withResolvers();
  let n = 0,
    sends = 0;
  const bridge = createBridge({ demo: true, onMatches: () => sends++ });
  bridge.bind(async () => {
    n++;
    await a.promise;
    return { state: 'DONE', matches: [{}] };
  });
  bridge.connect(false);
  const s = bridge.snapshot();
  bridge.watch([s.items[0].key], s.epoch);
  for (let i = 0; i < 120; i++) bridge.simulate('sample');
  await Promise.resolve();
  bridge.pause();
  a.resolve();
  await bridge.close();
  assert.equal(n, 1);
  assert.equal(sends, 0);
  assert.equal(bridge.load().dropped, 20);
  assert.equal(bridge.load().discarded, 99);
  assert.equal(bridge.load().pending, 0);
  assert.equal(bridge.load().bytes, 0);
});
test('G15.23 manual and group OCR share a single slot, no raw images in metrics', async () => {
  const image = readFileSync(new URL('./fixtures/g1515/lop-mau.png', import.meta.url)).toString('base64');
  const gate = Promise.withResolvers(),
    stats = [];
  let ticket;
  const d = desk({
    snapshot: () => ({ phase: 'WATCHING', epoch: 2, selected: [source.group] }),
    switchMode: (v) => (ticket = v),
    allowed: async () => true,
    run: () => gate.promise,
    observe: (...args) => stats.push(args),
  });
  await d.handle({ action: 'on', epoch: 2, confirm: true }, true);
  const running = d.handle({ action: 'file', image }, true);
  await d.capture({ ticket, epoch: 2, image, input: source });
  assert.equal(d.load().dropped, 1);
  gate.resolve({ text: 'sensitive', confidence: 80 });
  await running;
  assert.equal(stats.length, 1);
  assert.equal(stats[0][0], 'ocr');
  assert.equal(typeof stats[0][1], 'number');
  assert.doesNotMatch(JSON.stringify(d.load()), /sensitive|pq:/);
  d.reset();
});
test('G15.23 p95 nearest rank and rolling memory stay bounded', () => {
  const d = distribution(20);
  assert.equal(d.view().p95, null);
  for (let i = 1; i <= 1000; i++) d.add(i);
  d.add(NaN);
  d.add(-2);
  assert.deepEqual(d.view(), { count: 1000, size: 20, p50: 990, p95: 999, max: 1000 });
});
test('G15.23 CPU per core and 10 min low-water increase, warning without restart for modest RSS', () => {
  let t = 0,
    i = 0;
  const alerts = [];
  const op = operations({
    mono: () => t,
    clock: () => t,
    cpu: () => ({ user: t * 100, system: 0 }),
    memory: () => ({ rss: 240 * 1048576, heapUsed: (10 + i) * 1048576 }),
    alert: (k) => alerts.push(k),
  });
  for (i = 0; i < 135; i++) {
    t += 5000;
    op.sample();
  }
  const s = op.snapshot();
  assert.equal(s.samples.length, 121);
  assert.equal(s.samples.at(-1).cpu, 10);
  assert.equal(s.growth, 109);
  assert.equal(s.risk, true);
  assert.equal(op.pressured(), false);
  assert.ok(alerts.includes('MEMORY'));
});
test('G15.23 large synthetic roster split into authorized cohorts, input validation', async () => {
  const r = await bench(500, 500);
  assert.equal(r.cohorts, 10);
  assert.equal(r.dropped, 0);
  assert.equal(r.matched, 100);
  assert.equal(r.unsafe, 25);
  assert.equal(r.filtered, 50);
  await assert.rejects(bench(100, 101));
  await assert.rejects(bench(1000, 501));
});
