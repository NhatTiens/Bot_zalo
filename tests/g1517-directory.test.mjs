import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  changeDirectory,
  emptyDirectory,
  centerKey,
  combined,
  readDirectory,
  indexDirectory,
  overview,
  badges,
} from '../apps/api/src/bot/directory.ts';
import { botDefaults } from '../apps/api/src/bot/rules.ts';
import { matchMessage } from '../apps/api/src/bot/matching.ts';
import { sample1514 } from '../apps/customer-web/public/examples.js';
const it = (name, fn) => test('G15.17 ' + name, fn);
const first = {
  action: 'save',
  name: 'Sao Mai',
  aliases: ['Ánh Dương'],
  kind: 'CENTER',
  stars: 4,
  note: 'Tư vấn rõ',
  policy: 'PREFER',
  version: 1,
};
const save = (patch = {}, d = emptyDirectory(), row) =>
  changeDirectory(d, { ...first, version: d.version, ...patch }, row);
const d = save(),
  id = d.entries[0].id;
const source = {
  sourceGroup: 'pq:' + '1'.repeat(64),
  sourceSender: 'pu:' + '2'.repeat(64),
  centerKey: centerKey('Sao Mai'),
};
const linked = (kind, policy, directory = d) =>
  save({ kind, policy, name: 'Tên gợi nhớ', aliases: [], decisionId: randomUUID() }, directory, source);
const cfg = {
  ...botDefaults(),
  enabled: true,
  subjects: ['Toan'],
  grades: [11],
  roles: ['SV'],
  gender: 'NAM',
  experienceYears: 2,
  groups: [source.sourceGroup],
  minSession: 250000,
};
const [hi, other, , , , low] = sample1514.split('\n');
const match = (directory, message, patch = {}) =>
  matchMessage(
    { ...cfg, ...patch },
    { message, group: source.sourceGroup, sender: source.sourceSender },
    { events: [], gap: 30, includeMakeups: false, missingDates: [] },
    '2026-12-26',
    new Date('2026-12-25T03:00Z'),
    true,
    directory
  ).results;
const post = (c, h = hi) => 'Trung tâm: ' + c + '\n' + h;
it('diacritics, canonical center name, abbreviations and aliases have an exact boundary', () => {
  assert.equal(centerKey('SAO MAI'), centerKey('TTGS: Sao Mai'));
  assert.notEqual(centerKey('Sao Mai'), centerKey('Sao Mai Quận 10'));
  assert.equal(match(d, post('ANH DUONG'))[0].sourcePolicy, 'PREFER');
  assert.equal(match(d, post('Sao Mai Chi Nhánh'))[0].sourcePolicy, 'NORMAL');
  assert.equal(match(d, hi + '\nLiên hệ Sao Mai')[0].sourcePolicy, 'NORMAL');
});
it('separate centers in a multi-offer do not leak policy across postings', () => {
  const r = match(d, post('Mặt Trời', other) + '\n\n' + post('Sao Mai'));
  assert.equal(r.length, 2);
  assert.equal(r[0].listing.code, 'AI1401');
  assert.equal(r[0].sourcePolicy, 'PREFER');
  assert.equal(r[1].sourcePolicy, 'NORMAL');
});
it('block at either group or sender beats preferred center even without advanced settings', () => {
  for (const kind of ['GROUP', 'SENDER']) {
    const b = linked(kind, 'BLOCK');
    const [row] = match(b, post('Sao Mai'));
    assert.equal(row.sourcePolicy, 'BLOCK');
    assert.equal(row.decision.status, 'REJECTED');
    assert.equal(row.analysis.score, 0);
    assert.ok(row.decision.rejected.includes('CENTER_BLOCKED'));
  }
});
it('stars alone do not drive admission and preferred sources cannot bypass price or authorized groups', () => {
  assert.equal(match(save({ stars: 5, policy: 'NORMAL' }), post('Sao Mai'))[0].sourcePolicy, 'NORMAL');
  assert.equal(match(d, post('Sao Mai', low))[0].decision.status, 'REJECTED');
  assert.equal(match(d, post('Sao Mai'), { groups: [] })[0].decision.status, 'REJECTED');
  assert.equal(combined(d.entries, 'BLOCK'), 'BLOCK');
});
it('edits update policy and name, version conflicts and delete confirmation are enforced', () => {
  const next = save({ id, policy: 'BLOCK', name: 'Thành Công' }, d);
  assert.equal(next.version, 3);
  assert.equal(next.entries.length, 1);
  assert.equal(match(next, post('Sao Mai'))[0].sourcePolicy, 'NORMAL');
  assert.throws(() => changeDirectory(next, { ...first, id }));
  assert.throws(() => changeDirectory(next, { action: 'delete', version: 3, id, confirm: false }));
  const gone = changeDirectory(next, { action: 'delete', version: 3, id, confirm: true });
  assert.deepEqual(gone.entries, []);
  assert.equal(gone.version, 4);
});
it('duplicate keys and aliases do not silently merge existing centers', () => {
  for (const patch of [{ name: 'Sao Mai' }, { name: 'Anh Duong' }, { name: 'Thu Hà', aliases: ['sao mai'] }])
    assert.throws(() => save(patch, d));
  assert.throws(() => save({ aliases: ['SAO MAI'] }));
  assert.throws(() => save({ aliases: Array(6).fill('x') }));
});
it('rejects phone numbers, unsafe display fields, unknown policies and out of range ratings', () => {
  for (const p of [
    { note: '0912 123 456' },
    { note: 'HTTPS://demo.test' },
    { note: '<script>' },
    { stars: 6 },
    { stars: -1 },
    { stars: 3.4 },
    { stars: '5' },
    { name: '  ' },
    { name: '1234' },
    { kind: 'ZALO_ID' },
    { policy: 'ALWAYS_ALLOW' },
    { name: 'x'.repeat(61) },
    { email: 'demo' },
  ])
    assert.throws(() => save(p));
});
it('group and sender keys derive only from the server-side decision and stay out of public projections', () => {
  assert.throws(() => save({ kind: 'GROUP', aliases: [], decisionId: randomUUID() }));
  assert.throws(() => save({ kind: 'SENDER', key: source.sourceSender }, d, source));
  const all = linked('GROUP', 'PREFER', linked('SENDER', 'BLOCK'));
  assert.equal(indexDirectory(all)(source).length, 3);
  const views = [badges(all.entries), overview(all, [])];
  assert.doesNotMatch(JSON.stringify(views), /pu:|pq:|keys|centerKey|sourceGroup|sourceSender/);
  for (const e of badges(all.entries))
    assert.deepEqual(Object.keys(e).sort(), ['kind', 'name', 'policy', 'stars']);
});
it('statistics count distinct decisions independently by source with unknown center ignored', () => {
  const a = linked('GROUP', 'NORMAL');
  const s = overview(a, [
    { ...source, status: 'MATCHED', count: 2 },
    { ...source, status: 'REVIEW', count: 1 },
    { ...source, status: 'REJECTED', count: 3, centerKey: null },
  ]);
  assert.deepEqual(s.entries[0].stats, { total: 6, matched: 2, review: 1, rejected: 3 });
  assert.deepEqual(s.entries[1].stats, { total: 3, matched: 2, review: 1, rejected: 0 });
});
it('directory drops deleted keys and rejects a corrupted stored entry or unknown identity', () => {
  assert.throws(() => readDirectory({ ...d, entries: [{ ...d.entries[0], keys: ['1'.repeat(64)] }] }));
  assert.throws(() => save({ id: randomUUID() }, d));
  assert.throws(() => readDirectory({ version: 4, entries: Array(101).fill({}) }));
});
it('database migration enforces private owner and row security', () => {
  const raw = readFileSync(
    new URL('../apps/api/prisma/migrations/20261225190000_source_directory/migration.sql', import.meta.url),
    'utf8'
  );
  for (const s of [
    'FORCE ROW LEVEL SECURITY',
    'ENABLE ROW LEVEL SECURITY',
    "w.kind='PERSONAL'",
    "m.role='OWNER'",
    'app.user_id',
    'app.workspace_id',
    'jsonb_array_length(entries)<=100',
  ])
    assert.ok(raw.includes(s));
});
