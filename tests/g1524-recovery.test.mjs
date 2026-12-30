import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { journal, backupSchedule, operations } from '../scripts/g158/operations.mjs';
import { budget, watchdog, recoveryReason } from '../scripts/g158/watchdog.mjs';
import { supervise, ensureDocker } from '../scripts/g158/supervisor.mjs';
import { coordinator } from '../scripts/g158/automation.mjs';
test('G15.24 watchdog only acts after READY and never during graceful shutdown', () => {
  let t = 0;
  const w = watchdog({ now: () => t });
  t += 500000;
  assert.equal(w.check(), undefined);
  w.message({ kind: 'ready' });
  t += 85000;
  w.message({ kind: 'pulse' });
  t += 89999;
  assert.equal(w.check(), undefined);
  t++;
  assert.equal(w.check(), 'request');
  t += 59999;
  assert.equal(w.check(), undefined);
  t++;
  assert.equal(w.check(), 'terminate');
  assert.equal(w.exit(1), 'HUNG');
  w.message({ kind: 'closing' });
  t += 90000;
  assert.equal(w.check(), undefined);
  w.stop();
  assert.equal(w.exit(1), null);
});
test('G15.24 never retry startup with missing volume, access, schema or unknown profile error', () => {
  for (const code of [
    'MISSING_VOLUME_RESTORE_REQUIRED',
    'OWNER_INVALID',
    'MIGRATION_FAILED',
    'PORT_IN_USE',
    'INVALID_PROFILE',
    'UNKNOWN',
  ]) {
    const w = watchdog();
    w.message({ kind: 'failed', code });
    assert.equal(w.exit(1), null);
  }
  const w = watchdog();
  w.message({ kind: 'failed', code: 'START_DOCKER_DESKTOP' });
  assert.equal(w.exit(1), 'WAIT_DOCKER');
});
test('G15.24 three recovery attempts per rolling quarter hour, cooldown and unknown reason', () => {
  let t = 0;
  const b = budget(() => t);
  assert.equal(b.request('unknown'), null);
  assert.deepEqual(['CRASH', 'STALLED', 'API_DOWN', 'MEMORY'].map(b.request), [5000, 15000, 45000, null]);
  t = 899999;
  assert.equal(b.request('CRASH'), null);
  t++;
  assert.equal(b.request('CRASH'), 5000);
});
test('G15.24 sustained failures and pressure recovery respect backup, OCR review and pending work', () => {
  const p = { failures: { API: 0, WORKER: 0 }, load: { pending: 0, ocr: {} }, pressure: false, phone: {} };
  assert.equal(recoveryReason(p), null);
  for (const [kind, n] of [
    ['WORKER', 4],
    ['API', 3],
  ]) {
    assert.equal(recoveryReason({ ...p, failures: { [kind]: n - 1 } }), null);
    assert.equal(recoveryReason({ ...p, failures: { [kind]: n } }), kind + '_DOWN');
  }
  assert.equal(recoveryReason({ ...p, stalled: true }), 'STALLED');
  p.pressure = true;
  for (const arg of [
    { backup: true },
    { load: { pending: 1 } },
    { load: { ocr: { pending: 2 } } },
    { load: { ocr: { busy: true } } },
    { phone: { busy: true } },
    { phone: { pending: 1 } },
  ])
    assert.equal(recoveryReason({ ...p, ...arg }), null);
  assert.equal(recoveryReason(p), 'MEMORY');
});
test('G15.24 warning before sustained RSS pressure, clears after pressure decreases', () => {
  let t = 0,
    rss = 800;
  const alerts = [];
  const op = operations({
    clock: () => t,
    mono: () => t,
    cpu: () => ({ user: 0, system: 0 }),
    memory: () => ({ rss: rss * 1048576, heapUsed: 0 }),
    alert: (k) => alerts.push(k),
  });
  for (let i = 0; i < 11; i++) {
    t += 5000;
    op.sample();
  }
  assert.equal(op.pressured(), false);
  assert.deepEqual(alerts, ['MEMORY']);
  t += 5000;
  op.sample();
  assert.equal(op.pressured(), true);
  rss = 256;
  t += 5000;
  op.sample();
  assert.equal(op.pressured(), false);
  assert.equal(op.snapshot().risk, false);
});
test('G15.24 idle pacing, burst recovery and alert deduplication', () => {
  const alerts = [];
  const op = operations({ alert: (x) => alerts.push(x) });
  assert.deepEqual(['IDLE', 'IDLE', 'IDLE', 'DONE', 'ERROR'].map(op.idle), [3000, 6000, 6000, 250, 1500]);
  op.health('WORKER', false);
  op.health('WORKER', false);
  op.health('WORKER', false);
  assert.equal(op.failures().WORKER, 3);
  op.health('WORKER', true);
  assert.equal(op.failures().WORKER, 0);
  assert.deepEqual(alerts, ['WORKER', 'RECOVERED']);
  op.observe('overflow', 3);
  op.observe('overflow');
  op.observe('processingError');
  assert.equal(op.snapshot().overflows, 4);
  assert.equal(op.snapshot().errors, 1);
  assert.equal(alerts.filter((x) => x === 'OVERFLOW').length, 1);
});
test('G15.24 journal allowlist, rotation, corrupt data and foreign fields', () => {
  const root = mkdtempSync(join(tmpdir(), 'op-tests-'));
  try {
    const file = join(root, 'operations-v1.json');
    writeFileSync(file, '[{"kind":"START","at":1,"secret":"no"},{"kind":"PASSWORD","at":2}]');
    const l = journal(root);
    assert.deepEqual(l.list(), [{ kind: 'START', at: 1 }]);
    assert.equal(l.add('sensitive'), false);
    for (let i = 0; i < 83; i++) l.add('STOP');
    assert.equal(journal(root).list().length, 30);
    const data = readFileSync(file, 'utf8');
    assert.doesNotMatch(data, /secret|PASSWORD/);
    assert.equal(JSON.parse(data).length, 80);
    writeFileSync(file, '?');
    const damaged = journal(root);
    assert.equal(damaged.failed(), true);
    damaged.add('START');
    assert.equal(journal(root).failed(), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test('G15.24 overdue backup starts promptly and retries with backoff, overlapping runs coalesce', async () => {
  let t = 24 * 3600000,
    attempts = 0;
  const ops = operations({ clock: () => t });
  const b = backupSchedule(
    {
      status: () => ({ lastAt: new Date(10000).toISOString() }),
      async run() {
        if (++attempts < 3) throw Error('private');
      },
    },
    ops,
    () => t
  );
  await Promise.all([b.run(), b.run()]);
  assert.equal(attempts, 1);
  assert.equal(b.status().next, t + 60000);
  t += 59999;
  await b.run();
  assert.equal(attempts, 1);
  t++;
  await b.run();
  assert.equal(b.status().next, t + 120000);
  t += 120000;
  await b.run();
  assert.equal(b.status().failures, 0);
  assert.equal(b.status().next, t + 21600000);
  assert.doesNotMatch(JSON.stringify(ops.snapshot()), /private/);
});
test('G15.24 service waits for Docker, only starts once and stops on unsafe contexts', async () => {
  let count = 0,
    opened = 0;
  assert.ok(
    await ensureDocker(
      () => false,
      async () => true,
      async () => {
        if (count++ < 3) throw Error('START_DOCKER_DESKTOP');
      },
      () => opened++
    )
  );
  assert.equal(opened, 1);
  assert.equal(count, 4);
  assert.equal(
    await ensureDocker(
      () => false,
      async () => true,
      async () => {
        throw Error('LOCAL_DOCKER_REQUIRED');
      },
      () => opened++
    ),
    false
  );
  assert.equal(opened, 1);
  assert.equal(
    await ensureDocker(
      () => true,
      async () => true,
      async () => assert.fail()
    ),
    false
  );
});
function fake(scenarios, stopped = () => false) {
  let t = 0;
  const marks = [],
    logs = [],
    calls = [];
  const run = () =>
    supervise({
      start: (n) => {
        calls.push(n);
        const proc = new EventEmitter();
        const scenario = scenarios.shift();
        queueMicrotask(() => {
          for (const event of scenario.messages) proc.emit('message', event);
          proc.emit('exit', scenario.exit);
        });
        return proc;
      },
      now: () => t,
      wait: async (ms) => {
        t += ms;
      },
      poll: 100,
      stopped: () => stopped(t),
      report: (v) => marks.push(v),
      log: { add: (k) => logs.push(k) },
    });
  return { marks, logs, calls, run };
}
const crash = { messages: [{ kind: 'ready' }], exit: 1 },
  normal = { messages: [{ kind: 'ready' }, { kind: 'closing' }], exit: 0 };
test('G15.24 supervisor restart keeps single ownership, no restart after clean exit', async () => {
  const f = fake([
    crash,
    { messages: [{ kind: 'ready' }, { kind: 'recover', reason: 'WORKER_DOWN' }, { kind: 'closing' }], exit: 0 },
    normal,
  ]);
  await f.run();
  assert.deepEqual(f.logs, ['CRASH', 'RESTART', 'WORKER_DOWN', 'RESTART']);
  assert.deepEqual(f.calls, [0, 1, 2]);
});
test('G15.24 explicit stop while waiting wins over recovery', async () => {
  const f = fake([crash], (t) => t >= 2000);
  await f.run();
  assert.deepEqual(f.calls, [0]);
  assert.deepEqual(f.logs, ['CRASH']);
});
test('G15.24 repeated crashes reach hard limit and bad startup is terminal', async () => {
  const f = fake([crash, crash, crash, crash]);
  await assert.rejects(f.run(), /RESTART_LIMIT/);
  assert.equal(f.logs.at(-1), 'LIMIT');
  assert.equal(f.calls.length, 4);
  const bad = fake([{ messages: [{ kind: 'failed', code: 'PROFILE_INVALID' }], exit: 1 }]);
  await assert.rejects(bad.run(), /REVIEW_RUNTIME/);
  assert.equal(bad.calls.length, 1);
});
test('G15.24 two real child processes with IPC, unexpected exit and bounded relaunch', async () => {
  const log = [];
  let t = 0;
  await supervise({
    start: (n) =>
      spawn(process.execPath, ['-e', "process.send({kind:'ready'},()=>process.exit(" + Number(!n) + '))'], {
        stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
      }),
    now: () => t,
    wait: async (ms) => {
      t += ms;
    },
    poll: 1000,
    stopped: () => false,
    report: () => {},
    log: { add: (k) => log.push(k) },
  });
  assert.deepEqual(log, ['CRASH', 'RESTART']);
});
test('G15.24 reboot may never re-arm after Emergency Stop or mismatched Worker version', async () => {
  for (const change of [{ enabled: false }, { controlVersion: 8 }]) {
    let clear = false,
      saved = 'nonce';
    const c = coordinator({
      managed: true,
      bridge: {
        snapshot: () => ({ phase: 'IDLE', remember: true, hasSaved: true }),
        close: () => {
          clear = true;
        },
        connect: () => assert.fail(),
      },
      hub: {
        watch: () => ({ nonce: 'nonce', version: 7, tag: 'account', groups: ['allowed'] }),
        saveWatch: (x) => assert.equal(x, null),
        alert: () => {},
      },
      state: async () => ({ enabled: true, controlVersion: 7, hb: Date.now(), groups: ['allowed'], ...change }),
      consent: {
        read: () => saved,
        write: (v) => {
          saved = v;
        },
      },
    });
    await c.step();
    assert.equal(clear, true);
    assert.equal(saved, null);
    assert.equal(c.inspect().automatic, false);
  }
});
