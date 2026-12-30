import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { blank, change, view, steps, validQuick, validate } from '../scripts/g1525/acceptance.mjs';
import { recorder, validateCycle, validateRun, withinBudget } from '../scripts/g1525/duration.mjs';
import { summary } from '../scripts/g1525/suite.mjs';
import { capture } from '../scripts/g1525/runner.mjs';
import { calibrate } from '../scripts/g1525/calibration.mjs';
import { evidenceStore, sourceDigest } from '../scripts/g1525/store.mjs';
import { operations } from '../scripts/g158/operations.mjs';

const it = (name, f) => test('G15.25 ' + name, f);
const build = 'a'.repeat(64);
const quality = { cases: 40, positives: 20, falsePositives: 0, missed: 0, terms: 0 };
const load = {
  ...quality,
  events: 100000,
  groups: 500,
  matched: 20000,
  unsafe: 5000,
  dropped: 0,
  rate: 2450,
  p95: 3,
};
const totals = { tests: 330, passed: 330, skipped: 0, files: 25 };
const quick = { ...totals, load };
const sample = (minutes = 1440) => ({
  minutes,
  cycles: 2 * minutes,
  parsed: 2 * minutes,
  fresh: minutes,
  repeats: minutes,
  pushes: minutes,
  seconds: 60 * minutes,
  maxGapMs: 30500,
  backups: Math.max(1, Math.floor(minutes / 360)),
  errors: 0,
  dropped: 0,
  idleSeconds: 30,
  idlePercent: 1.2,
  peakMiB: 223.4,
  memoryWarning: false,
  parseP95: 2,
  pushP95: 120,
});
const start = (s = blank(build), minutes = 0) => change(s, 'begin', { minutes });
const done = (minutes = 0, s = blank(build), override = {}) =>
  change(start(s, minutes), 'tested', {
    quick,
    minutes,
    run: minutes ? { ...sample(minutes), ...override } : undefined,
  });
const mark = (s, key, passed = true) => change(s, 'confirm', { key, passed });
const review = (s) => steps.reduce((v, key) => mark(v, key), s);
const final = (s) => change(s, 'finalize');
function temp(t) {
  const folder = mkdtempSync(join(tmpdir(), 'G1525-test-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}
it('forty labelled Vietnamese listings preserve price, schedule and rejection boundaries', () =>
  assert.deepEqual(calibrate(), quality));
it('no synthetic-only path to local stable', () => {
  const s = done(4320);
  assert.deepEqual(view(s).pending, steps);
  assert.throws(() => final(s), /ACCEPTANCE_PENDING/);
  assert.equal(view(done()).status, 'RC');
});
it('no implicit approval from HTTP client, unknown case or free-form answer', () => {
  assert.throws(() => mark(blank(build), 'S04'));
  assert.throws(() => mark(done(), 'all'));
  assert.throws(() => mark(done(), 'S08', 'yes'));
  assert.throws(() => change(done(), 'approve-all'));
});
it('an explicit failure holds the release until individually superseded', () => {
  const s = mark(review(done(1440)), 'S09', false);
  assert.deepEqual(view(s).pending, ['S09']);
  assert.throws(() => final(s));
  assert.equal(view(mark(s, 'S09')).status, 'READY');
});
it('24 and 72 hour runs both require explicit finalization', () => {
  for (const n of [1440, 4320]) {
    const s = review(done(n));
    assert.equal(view(s).status, 'READY');
    assert.equal(view(final(s)).status, 'STABLE');
  }
});
it('separate short runs do not add up to a long run', () => {
  const s = review(done(1439, done(1439)));
  assert.deepEqual(view(s).pending, ['S12']);
  assert.equal(s.long, null);
});
it('a new failed run, revocation or review invalidates the seal', () => {
  const stable = final(review(done(1440)));
  for (const x of [
    start(stable),
    change(start(stable), 'failed'),
    change(stable, 'revoke'),
    mark(stable, 'S11', false),
  ]) {
    assert.equal(view(x).status, 'RC');
    assert.equal(x.finalized, null);
  }
  assert.deepEqual(view(change(stable, 'revoke')).pending, steps);
});
it('a failed long run cannot reuse the previous duration', () => {
  const s = change(start(final(review(done(1440))), 4320), 'failed');
  assert.equal(s.long, null);
  assert.ok(view(done(0, s)).pending.includes('S12'));
});
it('a quick check has no power to manufacture a duration', () => {
  assert.throws(() => change(start(), 'tested', { quick, minutes: 0, run: sample() }));
  assert.throws(() => change(start(), 'tested', { quick, minutes: 4320, run: sample() }));
});
it('export cannot contain arbitrary nested data', () => {
  const s = review(done(1440));
  for (const obj of [s, s.quick.data, s.quick.data.load, s.checks.S08, s.long.data]) {
    obj.originalMessage = 'secret';
    assert.throws(() => view(s));
    delete obj.originalMessage;
  }
  assert.throws(() => validate({ ...done(), finalized: Date.now() }));
});
it('nonzero skips, failed assertions and malformed evidence block promotion', () => {
  for (const change of [
    { skipped: 1 },
    { passed: 1 },
    { files: 1 },
    { load: { ...load, missed: 1 } },
    { load: { ...load, unsafe: 0 } },
    { load: { ...load, dropped: 2 } },
  ])
    assert.ok(!validQuick({ ...quick, ...change }));
});
it('all performance limits are strict, including memory warning history', () => {
  assert.ok(withinBudget(sample()));
  for (const x of [
    { idlePercent: 3 },
    { peakMiB: 300 },
    { parseP95: 100 },
    { pushP95: 2000 },
    { memoryWarning: true },
  ]) {
    assert.deepEqual(view(review(done(1440, blank(build), x))).pending, ['PERFORMANCE']);
  }
});
it('missing cycles, missing end heartbeat, stale counters and long suspension cannot pass', () => {
  for (const field of [
    { cycles: 2879 },
    { parsed: 0 },
    { fresh: 0 },
    { repeats: 1 },
    { pushes: 0 },
    { seconds: 86399 },
    { seconds: 86461 },
    { maxGapMs: 60001 },
    { backups: 1 },
    { errors: 1 },
    { dropped: 1 },
    { idleSeconds: 15 },
    { pushP95: null },
    { peakMiB: Infinity },
    { minutes: 4321 },
  ]) {
    assert.equal(validateRun({ ...sample(), ...field }), false);
  }
});
it('time simulation only, 8640 events preserve slow early samples for the entire 72 hour window', () => {
  const n = 4320,
    r = recorder(n);
  for (let i = 0; i < n * 2; i++) {
    r.pulse(i * 30000, 1e12 + i * 30000);
    r.observe('parse', i < 500 ? 170 : 2);
    if (i % 2 === 0) r.observe('push', i < 500 ? 2001 : 1);
  }
  r.pulse(n * 60000, 1e12 + n * 60000);
  const out = r.finish(sample(n));
  assert.equal(out.parseP95, 170);
  assert.equal(out.pushP95, 2001);
  assert.equal(withinBudget(out), false);
});
it('sleep, clock rollback and divergence between clocks interrupt a run', () => {
  for (const [mono, wall] of [
    [61000, 61000],
    [1000, 140000],
    [-100, -100],
    [25000, 9000],
  ]) {
    const s = recorder(1);
    s.pulse(100, 900);
    assert.throws(() => s.pulse(mono + 100, wall + 900), /SOAK_INTERRUPTED/);
  }
});
it('bounded observation and incomplete sampling', () => {
  assert.throws(() => recorder(4321));
  assert.throws(() => recorder(0));
  const s = recorder(1);
  s.pulse(0, 0);
  s.observe('parse', 1);
  s.observe('parse', 1);
  assert.throws(() => s.observe('parse', 0));
  assert.throws(() => s.observe('push', NaN));
  s.pulse(60000, 60000);
  assert.throws(() => s.finish(sample(1)), /SOAK_INCOMPLETE/);
});
it('short worker faults between HTTP checks stay visible throughout the run', () => {
  const o = operations();
  o.health('WORKER', false);
  o.health('WORKER', true);
  o.health('API', false);
  o.health('API', true);
  o.note('BACKUP_FAILED');
  assert.equal(o.snapshot().failures.WORKER, 0);
  assert.equal(o.snapshot().faultCount, 3);
});
it('duplicate event cannot count as a new matching class', () => {
  const now = Date.now(),
    m = {
      phase: 'WATCHING',
      load: {},
      phone: {},
      backup: {},
      faultCount: 0,
      failures: {},
      received: 1,
      matched: 1,
      duplicates: 1,
    };
  const a = { enabled: true, heartbeat: new Date(now).toISOString(), metrics: m };
  validateCycle(a, 2, now);
  for (const heartbeat of ['bad', new Date(now - 61000), new Date(now + 6000)])
    assert.throws(() => validateCycle({ ...a, heartbeat }, 2, now));
  for (const x of [
    { received: 2, duplicates: 0 },
    { matched: 2 },
    { faultCount: 1 },
    { load: { discarded: 1 } },
    { journalFailed: true },
  ]) {
    assert.throws(() => validateCycle({ ...a, metrics: { ...m, ...x } }, 2, now));
  }
});
const suite = 'G15.25 SUITE PASS ' + JSON.stringify(totals),
  loadline = 'G15.25 LOAD PASS ' + JSON.stringify(load);
const lines = [
  suite,
  loadline,
  'G15.25 DATABASE, RESTORE, PRIVACY AND RECOVERY PASS',
  'G15.25 TEST PASS (isolated Demo)',
];
function collect(rows = lines, code = 0, n = 0) {
  const c = capture(n);
  rows.forEach(c.line);
  return c.finish(code);
}
it('status parser requires process success, actual DB completion and one summary per phase', () => {
  assert.deepEqual(collect().quick, quick);
  assert.throws(() => collect(lines, 1));
  for (const line of lines) assert.throws(() => collect(lines.filter((x) => x !== line)));
  assert.throws(() => collect([...lines, suite]));
  assert.throws(() => collect([...lines, 'G15.25 SOAK PASS bad']));
});
it('do not mix quick and soak results', () => {
  const out = [...lines, 'G15.25 SOAK PASS ' + JSON.stringify(sample(1440))];
  assert.equal(collect(out, 0, 1440).run.cycles, 2880);
  assert.throws(() => collect(out));
  assert.throws(() => collect(out, 0, 4320));
  assert.throws(() => collect(lines, 0, 1));
});
it('Windows CRLF suite and incomplete TAP summaries', () => {
  const tap = '# tests 330\r\n# pass 330\r\n# fail 0\r\n# skipped 0\r\n# todo 0\r\n# cancelled 0\r\n';
  assert.deepEqual(summary(tap, 25), totals);
  assert.throws(() => summary(tap + tap, 25));
  assert.throws(() => summary(tap.replace('# todo 0', '# todo 1'), 25));
  assert.throws(() => summary(tap.slice(0, 35), 25));
});
it('exported report is read-only and separate from the local protected state', (t) => {
  const folder = temp(t),
    codec = (b) => b,
    store = evidenceStore(folder, build, codec);
  const s = done();
  store.save(s);
  assert.deepEqual(store.read(), s);
  writeFileSync(store.report, JSON.stringify({ status: 'STABLE' }));
  assert.equal(view(store.read()).status, 'RC');
  assert.equal(view(evidenceStore(folder, 'b'.repeat(64), codec).read()).phase, 'NEW');
  writeFileSync(store.file, readFileSync(store.report));
  assert.throws(() => store.read());
});
it('oversize and unrecognized local files fail closed', (t) => {
  const folder = temp(t),
    store = evidenceStore(folder, build, (b) => b);
  writeFileSync(store.file, Buffer.alloc(33000));
  assert.throws(() => store.read());
  assert.throws(() => store.save(blank('c'.repeat(64))));
});
it('source digest normalizes LF and CRLF, binds file changes and blocks path escape', (t) => {
  const folder = temp(t);
  mkdirSync(join(folder, 'scripts/g1525'), { recursive: true });
  const names = Array.from({ length: 102 }, (_, i) => 'scripts/z' + i + '.js');
  for (const n of names) writeFileSync(join(folder, n), 'a\nb\n');
  const list = join(folder, 'scripts/g1525/sources.json');
  writeFileSync(list, JSON.stringify(names));
  const first = sourceDigest(folder);
  writeFileSync(join(folder, names[0]), 'a\r\nb\r\n');
  assert.equal(first, sourceDigest(folder));
  writeFileSync(join(folder, names[0]), 'a\nb\nc');
  assert.notEqual(first, sourceDigest(folder));
  writeFileSync(list, JSON.stringify(['scripts/../.env', ...names]));
  assert.throws(() => sourceDigest(folder));
});
it('staged quick report survives a read and revoked check fails a later finalization', (t) => {
  const folder = temp(t),
    store = evidenceStore(folder, build, (b) => b);
  const accepted = final(review(done(1440)));
  store.save(accepted);
  assert.equal(view(store.read()).status, 'STABLE');
  store.save(change(store.read(), 'revoke'));
  assert.throws(() => final(store.read()));
});
it('the published source list includes app, launcher, worker and test coverage', () => {
  const names = JSON.parse(readFileSync(new URL('../scripts/g1525/sources.json', import.meta.url), 'utf8'));
  for (const name of [
    'apps/api/src/worker/worker.service.ts',
    'apps/customer-web/public/release.js',
    'apps/phone-pwa/hub.mjs',
    'scripts/g158/soak.mjs',
    'scripts/test-g1525.ps1',
    'scripts/start-g158-local.ps1',
    'tests/fixtures/g1515/lop-mau.png',
    'tests/g1525-release.test.mjs',
  ])
    assert.ok(names.includes(name));
  assert.match(sourceDigest(), /^[a-f0-9]{64}$/);
});
test(
  'G15.25 Windows DPAPI protected acceptance state and synthetic tamper rejection',
  { skip: process.platform !== 'win32' },
  (t) => {
    const folder = temp(t),
      store = evidenceStore(folder, build);
    const rec = done();
    store.save(rec);
    assert.deepEqual(store.read(), rec);
    const bytes = readFileSync(store.file);
    assert.equal(bytes.includes(Buffer.from(build)), false);
    bytes[Math.floor(bytes.length / 2)] ^= 1;
    writeFileSync(store.file, bytes);
    assert.throws(() => store.read());
  }
);
