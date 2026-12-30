import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import { coordinator, consentFile } from '../scripts/g158/automation.mjs';
import { inspect, routeManager } from '../scripts/g158/route.mjs';
import { createBridge } from '../apps/zalo-personal/bridge.mjs';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
function setup() {
  const f = {
    time: 100000,
    nonce: null,
    watch: null,
    alerts: [],
    ops: [],
    x: { enabled: true, worker: true, bot: true, controlVersion: 4, groups: ['a', 'b'] },
    s: { remember: true, hasSaved: true, selected: ['b', 'a'], phase: 'WATCHING', epoch: 8, tag: 'owner' },
  };
  f.bridge = {
    snapshot: () => ({ ...f.s }),
    close() {
      f.ops.push('close');
      f.s.phase = 'IDLE';
    },
    connect(resume, groups, automatic) {
      assert.ok(resume && automatic);
      assert.deepEqual(groups, ['b', 'a']);
      f.ops.push('connect');
      f.s.phase = 'CONNECTING';
    },
    watch(groups, n, auto) {
      assert.equal(n, f.s.epoch);
      assert.ok(auto);
      f.ops.push('watch');
      f.s.phase = 'WATCHING';
      return true;
    },
  };
  f.make = (managed = true, state = async () => ({ hb: f.time, ...f.x })) =>
    coordinator({
      managed,
      state,
      now: () => f.time,
      bridge: f.bridge,
      consent: { write: (v) => (f.nonce = v), read: () => f.nonce },
      hub: {
        admin: () => ({}),
        saveWatch: (p) => (f.watch = p),
        watch: () => f.watch,
        alert: (k) => f.alerts.push(k),
      },
    });
  f.arm = () => f.make(false).admin({ action: 'arm', confirm: true });
  return f;
}
test('G15.12 never initiates a session without approval or for an interactive restart', async () => {
  const f = setup();
  const c = f.make();
  f.s.phase = 'IDLE';
  await c.step();
  await assert.rejects(f.arm(), /409/);
  f.s.phase = 'WATCHING';
  await f.arm();
  f.s.phase = 'IDLE';
  await f.make(false).step();
  f.nonce = 'invalidated';
  await f.make().step();
  assert.deepEqual(f.ops, []);
});
test('G15.12 requires remembered login, current worker and exact approved selection', async () => {
  for (const bad of [
    { hasSaved: false },
    { remember: false },
    { warning: 'VAULT_ERROR' },
    { selected: ['b'] },
    { selected: ['a', 'a'] },
    { phase: 'PAUSED' },
  ]) {
    const f = setup();
    Object.assign(f.s, bad);
    await assert.rejects(f.arm(), /409/);
  }
  const f = setup();
  f.x.hb = f.time - 60000;
  await assert.rejects(f.arm(), /409/);
  await assert.rejects(f.make().admin({ action: 'arm', confirm: true, groups: ['c'] }), /400/);
});
test('G15.12 validates account and all memberships again before automatically watching', async () => {
  const f = setup();
  await f.arm();
  f.s.phase = 'IDLE';
  const c = f.make();
  await c.step();
  assert.deepEqual(f.ops, ['connect']);
  f.s.phase = 'READY';
  await c.step();
  await c.step();
  assert.deepEqual(f.ops, ['connect', 'watch']);
  const report = await c.status();
  assert.ok(report.automatic);
  assert.doesNotMatch(JSON.stringify(report), /owner|nonce|groups|tag/);
});
test('G15.12 account, group, gate or control change disarms and discards old consent', async () => {
  for (const [target, changed] of [
    ['s', { tag: 'other' }],
    ['s', { selected: ['a'] }],
    ['s', { phase: 'SESSION_EXPIRED' }],
    ['s', { hasSaved: false }],
    ['x', { enabled: false }],
    ['x', { groups: ['b'] }],
    ['x', { controlVersion: 6 }],
  ]) {
    const f = setup();
    await f.arm();
    f.s.phase = 'READY';
    Object.assign(f[target], changed);
    const c = f.make();
    await c.step();
    await c.step();
    assert.equal(f.watch, null);
    assert.equal(f.nonce, null);
    assert.deepEqual(f.ops, ['close']);
  }
});
test('G15.12 bounded backoff, explicit disarm and no QR fallback', async () => {
  const f = setup();
  await f.arm();
  const c = f.make();
  for (let i = 0; i < 6; i++) {
    f.s.phase = 'DISCONNECTED';
    await c.step();
    const t = (await c.status()).retryAt;
    assert.ok(t > f.time && t <= f.time + 120000);
    f.time = t - 1;
    await c.step();
    assert.equal(f.ops.length, i);
    f.time++;
    await c.step();
    assert.equal(f.ops.length, i + 1);
  }
  f.s.phase = 'DISCONNECTED';
  await c.step();
  assert.equal(f.watch, null);
  assert.equal(f.ops[6], 'close');
});
test('G15.12 manual action wins while an old worker probe is still pending', async () => {
  const f = setup();
  await f.arm();
  let done;
  const c = f.make(true, () => new Promise((resolve) => (done = resolve)));
  f.s.phase = 'READY';
  const p = c.step();
  c.clear();
  done({ ...f.x, hb: f.time });
  await p;
  assert.deepEqual(f.ops, []);
});
test('G15.12 repeated worker outage closes listener and a failed probe exposes no raw errors', async () => {
  const f = setup();
  await f.arm();
  let down = true;
  const c = f.make(true, async () => {
    if (down) throw Error('private');
    return { ...f.x, hb: f.time };
  });
  await c.step();
  f.time += 30001;
  await c.step();
  assert.equal(f.watch, null);
  down = false;
  await c.step();
  assert.deepEqual(f.alerts, ['WORKER']);
});
test('G15.12 local pause, disconnect and forget cancel automatic consent, graceful close preserves it', async () => {
  let n = 0;
  const b = createBridge({ demo: true, onManual: () => n++ });
  b.connect(false);
  const s = b.snapshot();
  b.watch([s.items[0].key], s.epoch);
  b.pause();
  b.disconnect();
  b.forget();
  await b.close();
  assert.equal(n, 5);
});
test('G15.12 marker is separate from device encryption and revocable without credentials', () => {
  const root = mkdtempSync(join(tmpdir(), 'autotutor-'));
  try {
    const c = consentFile(root);
    assert.equal(c.read(), null);
    c.write('dummy');
    assert.equal(c.read(), 'dummy');
    c.write(null);
    assert.equal(c.read(), null);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
const host = 'test.hidden.ts.net:9443',
  https = 'https://' + host;
const good = {
  TCP: { 9443: { HTTPS: true } },
  Web: { [host]: { Handlers: { '/': { Proxy: 'http://127.0.0.1:3189' } } } },
};
test('G15.12 Serve inspects nested foreground routes, rejects other targets and Funnel on 9443', () => {
  assert.equal(inspect({ TCP: { 443: { HTTPS: true } } }, host), 'free');
  assert.equal(inspect({ Foreground: { x: good } }, host), 'ready');
  for (const x of [
    null,
    [],
    { TCP: { 9443: { HTTPS: true } } },
    { ...good, Web: {} },
    { ...good, AllowFunnel: { [host]: true } },
    { ...good, Foreground: { y: good } },
    { Web: { [host]: { Handlers: { '/': { Proxy: 'http://127.0.0.1:3088' } } } }, TCP: good.TCP },
  ])
    assert.equal(inspect(x, host), 'conflict');
});
test('G15.12 route closes only its own foreground process and never edits an existing one', async () => {
  for (const cfg of [good, {}, { AllowFunnel: { [host]: true } }]) {
    let killed = 0,
      started = 0;
    const r = routeManager(https, '', {
      read: async () => cfg,
      start() {
        started++;
        return Object.assign(new EventEmitter(), {
          kill() {
            killed++;
          },
        });
      },
    });
    if (cfg.AllowFunnel) await assert.rejects(r.open(), /CONFLICT/);
    else await r.open();
    await r.close();
    assert.equal(started, Object.keys(cfg).length ? 0 : 1);
    assert.equal(killed, started);
  }
});
test('G15.12 launcher is user controlled, uses a dedicated lock and graceful scoped stop only', () => {
  const ps = readFileSync(new URL('../scripts/g1512.ps1', import.meta.url), 'utf8');
  assert.match(ps, /GetFolderPath\('Startup'\)/);
  assert.match(ps, /launcher\.lock/);
  assert.match(ps, /stop-/);
  assert.doesNotMatch(ps, /Stop-Process|taskkill|schtasks|HKLM|RunAs|WindowStyle Hidden|serve reset|funnel/i);
});
test('G15.12 explicit network errors and invalid saved sessions have distinct safe outcomes', async () => {
  const { runProvider } = await import('../apps/zalo-personal/provider.mjs');
  for (const [code, expected] of [
    ['EAI_AGAIN', 'DISCONNECTED'],
    ['INVALID', 'SESSION_EXPIRED'],
  ]) {
    let outcome;
    await runProvider({
      resume: true,
      remember: true,
      client: {
        async login() {
          throw Object.assign(Error('private'), { cause: { code } });
        },
      },
      vault: { readVault: () => ({ session: {} }) },
      fail: (v) => (outcome = v),
    });
    assert.equal(outcome, expected);
  }
});
