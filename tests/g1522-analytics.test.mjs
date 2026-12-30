import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { aggregate, percentage, windowInput } from '../apps/api/src/bot/metrics.ts';
import { emptyDirectory, centerKey, changeDirectory } from '../apps/api/src/bot/directory.ts';
import { workbook } from '../apps/api/src/data/xlsx.ts';
const now = new Date('2026-12-27T17:00:00Z');
const query = { range: 7, grain: 'DAY' },
  window = windowInput(query, now),
  day = '2026-12-28',
  directory = emptyDirectory();
const offer = {
  id: 'a',
  day,
  hour: 19,
  status: 'MATCHED',
  pay: 420000,
  fee: 0,
  unit: 'SESSION',
  sessions: 2,
  sourceGroup: 'private-source',
  centerKey: centerKey('Sao Mai'),
};
const app = {
  id: '1',
  decisionId: 'a',
  day,
  status: 'WAITING',
  sourceGroup: offer.sourceGroup,
  centerKey: offer.centerKey,
};
function tally(rows = [offer], apps = [], labels = new Map(), cash = [], jobs = []) {
  return aggregate(window, directory, rows, jobs, apps, labels, cash);
}
test('G15.22 Vietnam midnight, date range and Monday/month boundaries', () => {
  assert.equal(window.until, '2026-12-29');
  assert.equal(window.from, '2026-12-22');
  assert.equal(windowInput(query, new Date(now - 1)).until, '2026-12-28');
  for (const grain of ['DAY', 'WEEK', 'MONTH']) {
    const w = windowInput({ grain, range: 28 }, now);
    const r = aggregate(
      w,
      directory,
      [offer, { ...offer, day: w.until }, { ...offer, day: '2026-11-30' }],
      [],
      [],
      new Map(),
      []
    );
    assert.equal(r.offers, 1);
    assert.equal(r.series.at(-1).period, grain === 'MONTH' ? '2026-12' : day);
    assert.equal(r.series.length, { DAY: 28, WEEK: 5, MONTH: 1 }[grain]);
  }
});
test('G15.22 rejects unbounded, fractional, unknown and cross-workspace inputs', () => {
  for (const changes of [
    { grain: 'day' },
    { range: '7' },
    { range: 4000 },
    { range: 0 },
    { range: 1.1 },
    { workspaceId: randomUUID() },
    { payload: {} },
  ])
    assert.throws(() => windowInput({ ...query, ...changes }, now));
});
test('G15.22 empty report has no made-up ratios, hours or income', () => {
  const a = tally([]);
  assert.equal(a.matchRate, null);
  assert.equal(a.peak, null);
  assert.equal(a.applyRate, null);
  assert.equal(a.winRate, null);
  assert.equal(a.net, 0);
  assert.equal(a.series.length, 7);
  assert.equal(a.hours.length, 24);
  assert.equal(percentage(1, 3), 33.3);
});
test('G15.22 one received message can produce several subject decisions and a separate manual record', () => {
  const r = tally(
    [offer, { ...offer, id: 'b', status: 'REJECTED' }, { ...offer, id: 'c', status: 'REVIEW' }],
    [app],
    new Map(),
    [],
    [{ day, count: 1 }]
  );
  assert.deepEqual([r.messages, r.offers, r.matched, r.review, r.rejected, r.applyRate], [1, 3, 1, 1, 1, 100]);
  assert.equal(r.peak, 19);
  assert.equal(r.hours[19].matched, 1);
  assert.equal(r.matchRate, 33.3);
  assert.equal(r.winRate, null);
  assert.equal(r.unknown, 1);
});
test('G15.22 edits replace observations, expired/cancelled holds do not self-label, assigned wins', () => {
  const apps = ['EXPIRED', 'CANCELLED', 'ASSIGNED', 'FEE_PAID', 'WAITING'].map((status, i) => ({
    ...app,
    status,
    id: String(i),
    decisionId: i === 0 ? 'a' : null,
  }));
  const labels = new Map([
    ['4', true],
    ['2', false],
  ]);
  let r = tally([offer], apps, labels);
  assert.deepEqual([r.applied, r.won, r.lost, r.unknown, r.winRate], [5, 3, 0, 2, 100]);
  labels.set('4', false);
  r = tally([offer], apps, labels);
  assert.equal(r.won, 2);
  assert.equal(r.lost, 1);
  assert.equal(r.winRate, 66.7);
  labels.delete('4');
  r = tally([offer], apps, labels);
  assert.equal(r.won, 2);
  assert.equal(r.converted, 1);
  assert.equal(r.net, 0);
});
test('G15.22 observed potential differs from optimal and ledger net, unknown terms skipped', () => {
  const rows = [380000, 420000, 320000].map((pay, i) => ({ ...offer, id: String(i), pay }));
  assert.equal(tally(rows).potential, 8960000);
  const r = tally([
    { ...offer, fee: 25 },
    { ...offer, unit: 'MONTH' },
    { ...offer, fee: null },
    { ...offer, sessions: 0 },
    { ...offer, status: 'REJECTED' },
  ]);
  assert.equal(r.valued, 1);
  assert.equal(r.potential, 2520000);
  assert.equal(r.net, 0);
  const cash = [
    { day, receipts: 600000n, refunds: 70000n, expenses: 100000n },
    { day, receipts: 0n, refunds: 0n, expenses: -30000n },
  ];
  const a = tally([], [], new Map(), cash);
  assert.equal(a.net, 460000);
  assert.equal(a.series.at(-1).cash, 460000);
  assert.equal(a.expenses, 70000);
});
test('G15.22 named centre aliases merge, source identifiers and private notes do not escape', () => {
  const d = changeDirectory(directory, {
    action: 'save',
    version: 1,
    kind: 'CENTER',
    name: 'Sao Mai',
    stars: 4,
    policy: 'NORMAL',
    aliases: ['Bình Minh'],
    note: 'private note',
  });
  const r = aggregate(
    window,
    d,
    [offer, { ...offer, id: 'b', centerKey: centerKey('Bình Minh') }],
    [],
    [app],
    new Map([['1', true]]),
    []
  );
  assert.equal(r.centers.length, 1);
  assert.equal(r.centers[0].name, 'Sao Mai');
  assert.equal(r.centers[0].matched, 2);
  assert.equal(r.centers[0].winRate, 100);
  assert.equal(r.groups.length, 1);
  assert.doesNotMatch(
    JSON.stringify(r),
    /private note|private-source|centerKey|sourceSender|sourceGroup|decisionId/
  );
});
test('G15.22 workbook uses numbers, safe inline text, frozen row and filters without formulas', () => {
  const xml = workbook({ Nhom: [{ Ten: '=BAD<&>', Lop: 17 }] }, true).toString();
  assert.match(xml, /&lt;&amp;&gt;/);
  assert.match(xml, /<v>17<\/v>/);
  assert.match(xml, /autoFilter ref="A1:B2"/);
  assert.match(xml, /state="frozen"/);
  assert.doesNotMatch(xml, /<f[ >]|externalLink|vbaProject/);
});
