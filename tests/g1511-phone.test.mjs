import test from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHub } from '../apps/phone-pwa/hub.mjs';
import { phoneServer } from '../apps/phone-pwa/server.mjs';
import { phoneStore, forgetPhone } from '../apps/phone-pwa/store.mjs';
import { fresh, slotId } from '../scripts/g158/storage.mjs';
import {
  defaults,
  quiet,
  phoneConfig,
  validatePolicy,
  summary,
  subscription,
} from '../apps/phone-pwa/rules.mjs';
import vm from 'node:vm';
const origin = 'https://pc.example.ts.net:8443',
  mode = 'DEMO';
function sub(endpoint = 'https://fcm.googleapis.com/fcm/send/' + randomUUID()) {
  return {
    endpoint,
    keys: {
      p256dh: createECDH('prime256v1').generateKeys().toString('base64url'),
      auth: randomBytes(16).toString('base64url'),
    },
  };
}
function fixture() {
  const state = { time: Date.parse('2026-12-23T10:00:00Z'), sent: [], allow: true, results: [] };
  state.store = {
    save: (x) => {
      state.saved = structuredClone(x);
    },
    load: () => structuredClone(state.saved),
  };
  state.make = () =>
    createHub({
      origin,
      mode,
      now: () => state.time,
      store: state.store,
      allowed: async () => state.allow,
      provider: {
        generate: () => ({ publicKey: 'demo-public', privateKey: 'demo-private' }),
        send: async (x) => {
          state.sent.push(x);
          return state.results.shift() ?? { status: 201 };
        },
      },
    });
  const hub = (state.hub = state.make());
  state.request = () => ({
    code: hub.admin({ action: 'code' }).code,
    platform: 'iPhone',
    subscription: sub(),
  });
  state.add = () => hub.pairDevice(state.request()).token;
  state.configure = (opts) => hub.admin({ action: 'policy', policy: { ...defaults, ...opts } });
  return state;
}
const offer = (more = {}) => ({
  id: randomUUID(),
  code: 'GS15101',
  subject: 'Toan',
  grade: 11,
  pay: 340000,
  net: 300000,
  score: 95,
  ...more,
});
test('G15.11 only accepts separate private HTTPS phone origins and ports', () => {
  assert.equal(phoneConfig(mode, origin).port, 3188);
  assert.equal(phoneConfig('PERSONAL', origin.replace('8443', '9443')).port, 3189);
  for (const x of [
    'https://evil.invalid:8443',
    origin + '/path',
    origin + '?x',
    origin.replace('https', 'http'),
    origin.replace('8443', '443'),
    origin.replace('pc', 'x@pc'),
  ])
    assert.throws(() => phoneConfig(mode, x));
  assert.throws(() => phoneConfig('PERSONAL', origin));
});
test('G15.11 Apple and FCM subscriptions require safe hosts, paths and valid keys', () => {
  for (const s of [sub(), sub('https://web.push.apple.com/abcdef_Q-12')])
    assert.deepEqual(subscription(s), s);
  for (const x of [
    'http://127.0.0.1',
    'https://localhost',
    'https://fcm.googleapis.com.evil/fcm/send/12345678',
    'https://fcm.googleapis.com@evil/fcm/send/12345678',
    'https://web.push.apple.com:443/abcdefgh',
    'https://web.push.apple.com/../../x',
    'https://web.push.apple.com/abcdefgh?url=evil',
  ])
    assert.throws(() => subscription(sub(x)));
  const bad = sub();
  bad.keys.p256dh = Buffer.alloc(65, 4).toString('base64url');
  assert.throws(() => subscription(bad));
  const other = sub();
  other.keys.auth = 'a';
  assert.throws(() => subscription(other));
});
test('G15.11 exact pairing, one use, cancel, five attempts and five-minute expiry', () => {
  const f = fixture(),
    a = f.request(),
    b = f.request();
  if (a.code !== b.code) assert.throws(() => f.hub.pairDevice(a));
  f.hub.pairDevice(b);
  assert.throws(() => f.hub.pairDevice(b));
  const c = f.request();
  f.time += 300000;
  assert.throws(() => f.hub.pairDevice(c));
  const d = f.request();
  for (let i = 0; i < 5; i++) assert.throws(() => f.hub.pairDevice({ ...d, code: 'bad' }));
  assert.throws(() => f.hub.pairDevice(d));
  const e = f.request();
  f.hub.admin({ action: 'cancel' });
  assert.throws(() => f.hub.pairDevice(e));
  assert.throws(() => f.hub.admin({ action: 'test', id: 'x', endpoint: 'secret' }));
});
test('G15.11 maximum five authorized devices, replace and revoke', () => {
  const f = fixture(),
    a = f.request(),
    t = f.hub.pairDevice(a).token;
  for (let i = 0; i < 4; i++) f.add();
  assert.throws(() => f.add(), /409/);
  const t2 = f.hub.pairDevice({ ...f.request(), subscription: a.subscription }).token;
  assert.throws(() => f.hub.inbox(t), /401/);
  f.hub.unlink(t2);
  assert.throws(() => f.hub.inbox(t2), /401/);
  assert.equal(f.hub.admin().devices.length, 4);
});
test('G15.11 quiet times use Vietnam start inclusive and end exclusive across midnight', () => {
  for (const [from, until, cases] of [
    [
      '22:00',
      '07:00',
      [
        ['14:59', false],
        ['15:00', true],
        ['23:59', true],
        ['00:00', false],
      ],
    ],
    [
      '08:00',
      '09:00',
      [
        ['01:00', true],
        ['02:00', false],
      ],
    ],
  ]) {
    for (const [hour, expected] of cases)
      assert.equal(quiet({ quiet: true, from, until }, Date.parse('2026-12-22T' + hour + ':00Z')), expected);
  }
  for (const extra of [
    { enabled: 1 },
    { from: '24:00' },
    { from: '07:00' },
    { minScore: 101 },
    { priorityPay: -1 },
    { minScore: 0.1 },
    { secret: true },
  ])
    assert.throws(() => validatePolicy({ ...defaults, ...extra }));
});
test('G15.11 only whitelisted and redacted fields enter inbox', () => {
  const out = summary(
    offer({
      code: '0900123456',
      subject: 'secret',
      message: 'secret',
      address: 'secret',
      sender: 'secret',
      rank: { contact: 'secret' },
      schedule: [
        { weekday: 2, start: 50, end: 90, label: 'secret' },
        { weekday: 0, start: 20, end: 0 },
      ],
    })
  );
  assert.equal(out.code, null);
  assert.ok(!JSON.stringify(out).includes('secret'));
  assert.equal(out.schedule.length, 1);
});
test('G15.11 high priority first, dedup per device, minimal payload and no old items for a new device', async () => {
  const f = fixture(),
    token = f.add(),
    o = offer(),
    high = offer({ pay: 350000 });
  f.hub.enqueue([o, o, high], {});
  f.hub.enqueue([o], {});
  const second = f.add();
  await Promise.all([f.hub.pump(), f.hub.pump()]);
  assert.deepEqual(
    f.sent.map((x) => x.payload.id),
    [high.id, o.id]
  );
  assert.deepEqual(Object.keys(f.sent[0].payload).sort(), ['demo', 'high', 'id', 'test', 'v']);
  assert.equal(f.hub.inbox(token).items.length, 2);
  assert.equal(f.hub.inbox(second).items.length, 0);
  const output = JSON.stringify([f.hub.admin(), f.hub.inbox(token)]);
  assert.ok(!/demo-private|endpoint|p256dh|hash|googleapis/.test(output));
  assert.ok(!JSON.stringify(f.saved).includes(token));
});
test('G15.11 score, preferred source and exact price threshold, no replay after quiet hours', async () => {
  const f = fixture(),
    t = f.add();
  f.configure({ priorityOnly: true, minScore: 95 });
  f.hub.enqueue(
    [
      offer(),
      offer({ pay: 350000 }),
      offer({ rank: { preferred: true } }),
      offer({ score: 94, pay: 900000 }),
    ],
    {}
  );
  await f.hub.pump();
  assert.equal(f.sent.length, 2);
  f.configure({ quiet: true });
  f.time += 6 * 3600000;
  f.hub.enqueue([offer()], {});
  f.time += 10 * 3600000;
  await f.hub.pump();
  assert.equal(f.hub.inbox(t).items.length, 2);
});
test('G15.11 test sends are rate limited, do not bypass quiet hours or worker gates', async () => {
  const f = fixture(),
    t = f.add(),
    id = f.hub.inbox(t).device.id;
  f.hub.admin({ action: 'test', id });
  await f.hub.pump();
  assert.ok(f.sent[0].payload.test);
  assert.throws(() => f.hub.admin({ action: 'test', id }), /429/);
  f.time += 10000;
  f.allow = false;
  f.hub.admin({ action: 'test', id });
  await f.hub.pump();
  assert.equal(f.sent.length, 1);
  f.time += 10000;
  f.configure({ enabled: false });
  assert.throws(() => f.hub.admin({ action: 'test', id }), /409/);
});
test('G15.11 emergency, config change, TTL and revoke stop queued work', async () => {
  const f = fixture(),
    t = f.add();
  f.hub.enqueue([offer()], {});
  f.allow = false;
  await f.hub.pump();
  f.allow = true;
  f.hub.enqueue([offer()], {});
  f.configure({ enabled: false });
  await f.hub.pump();
  f.configure({});
  f.hub.enqueue([offer()], {});
  f.time += 120000;
  await f.hub.pump();
  f.hub.enqueue([offer()], {});
  f.hub.unlink(t);
  await f.hub.pump();
  assert.equal(f.sent.length, 0);
});
test('G15.11 revoke while authorizing prevents dispatch', async () => {
  const f = fixture(),
    t = f.add();
  let release;
  f.allow = new Promise((r) => {
    release = r;
  });
  f.hub.enqueue([offer()], {});
  const pending = f.hub.pump();
  f.hub.unlink(t);
  release(true);
  await pending;
  assert.equal(f.sent.length, 0);
});
test('G15.11 429 respects retry-after and rechecks the gate on 5xx', async () => {
  const f = fixture();
  f.add();
  f.results = [{ status: 429, after: 9000 }, { status: 503 }];
  f.hub.enqueue([offer()], {});
  await f.hub.pump();
  f.time += 8000;
  await f.hub.pump();
  assert.equal(f.sent.length, 1);
  f.time += 1000;
  await f.hub.pump();
  assert.equal(f.sent.length, 2);
  f.allow = false;
  f.time += 20000;
  await f.hub.pump();
  assert.equal(f.sent.length, 2);
  assert.equal(f.hub.admin().pending, 0);
});
test('G15.11 unknown result never automatically retried, 404/410 revoke', async () => {
  for (const status of [0, 401, 403, 404, 410]) {
    const f = fixture(),
      t = f.add();
    f.results = [{ status }];
    f.hub.enqueue([offer()], {});
    await f.hub.pump();
    assert.equal(f.hub.admin().pending, 0);
    if (status === 404 || status === 410) assert.throws(() => f.hub.inbox(t), /401/);
    else assert.equal(f.hub.admin().totals.failed, 1);
  }
});
test('G15.11 restart retains access and redacted details, not pending sends. Retention 24h', async () => {
  const f = fixture(),
    t = f.add(),
    o = offer();
  f.hub.enqueue([o], {});
  await f.hub.close();
  const hub = f.make();
  hub.enqueue([o], {});
  await hub.pump();
  assert.equal(f.sent.length, 0);
  assert.equal(hub.inbox(t).items.length, 1);
  f.time += 86400000;
  assert.equal(hub.inbox(t).items.length, 0);
});
test('G15.11 storage failure stops access and dispatch', async () => {
  const f = fixture(),
    t = f.add();
  f.store.save = () => {
    throw Error('disk');
  };
  assert.throws(() => f.hub.enqueue([offer()], {}));
  await f.hub.pump();
  assert.throws(() => f.hub.inbox(t), /503/);
  assert.equal(f.sent.length, 0);
});
test('G15.11 encrypted device file bound to owner, generation and origin, damaged data fails closed', () => {
  const root = mkdtempSync(join(tmpdir(), 'mobile-qa-'));
  try {
    const s = { ...fresh(mode), active: slotId() },
      wid = randomUUID(),
      st = phoneStore(root, s, wid, origin),
      f = fixture();
    f.add();
    st.save(f.saved);
    assert.deepEqual(st.load(), f.saved);
    const file = join(root, 'phone-v1.bin'),
      b = readFileSync(file);
    assert.ok(!b.includes(Buffer.from('demo-private')));
    for (const alt of [
      phoneStore(root, s, randomUUID(), origin),
      phoneStore(root, { ...s, active: slotId() }, wid, origin),
      phoneStore(root, s, wid, origin + 'x'),
    ])
      assert.throws(() => alt.load());
    b[b.length - 1] ^= 1;
    writeFileSync(file, b);
    assert.throws(() => st.load());
    forgetPhone(root);
    assert.equal(st.load(), null);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test('G15.11 HTTPS proxy allowlist, no Dashboard, no cross-site pairing, no Funnel, no caching', async () => {
  const f = fixture(),
    server = phoneServer(origin, f.hub);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const get = (path, headers = {}, body) =>
      fetch('http://127.0.0.1:' + server.address().port + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          'x-forwarded-host': new URL(origin).host,
          'x-forwarded-proto': 'https',
          'content-type': 'application/json',
          ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    for (const path of ['/', '/manifest.webmanifest', '/ui.css', '/sw.js', '/192.png', '/m/info'])
      assert.equal((await get(path)).status, 200);
    for (const path of ['/api/v1/phone-admin', '/api/v1/auth/login', '/phone.js', '/m/inbox?token=x'])
      assert.equal((await get(path)).status, 404);
    for (const h of [
      { 'x-forwarded-host': 'wrong' },
      { 'x-forwarded-proto': 'http' },
      { 'tailscale-funnel-request': '?1' },
    ])
      assert.equal((await get('/', h)).status, 403);
    const body = f.request();
    assert.equal((await get('/m/pair', { origin: 'https://other.invalid' }, body)).status, 403);
    assert.equal((await get('/m/pair', {}, body)).status, 403);
    assert.equal((await get('/m/inbox')).status, 401);
    const { token } = await (await get('/m/pair', { origin }, body)).json();
    const r = await get('/m/inbox', { authorization: 'Bearer ' + token });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal((await get('/m/unlink', { origin, authorization: 'Bearer ' + token }, {})).status, 200);
    assert.equal((await get('/m/inbox', { authorization: 'Bearer ' + token })).status, 401);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
test('G15.11 service worker opens only a local class id, focuses an existing client and ignores injected URLs', async () => {
  const events = {},
    shown = [],
    opened = [],
    posts = [];
  let tabs = [];
  const self = {
    location: { origin },
    addEventListener: (n, cb) => (events[n] = cb),
    registration: { showNotification: (name, opts) => shown.push({ name, opts }) },
    clients: { matchAll: async () => tabs, openWindow: (url) => opened.push(url) },
  };
  vm.runInNewContext(readFileSync(new URL('../apps/phone-pwa/public/sw.js', import.meta.url), 'utf8'), {
    self,
    URL,
  });
  const id = randomUUID(),
    bad = 'https://evil.invalid';
  let wait;
  const waitUntil = (p) => {
    wait = p;
  };
  events.push({ data: { json: () => ({ id, v: 1, high: true, url: bad, message: 'secret' }) }, waitUntil });
  assert.equal(shown.length, 1);
  assert.ok(!JSON.stringify(shown).includes('secret'));
  function click(id) {
    events.notificationclick({ notification: { close() {}, data: { id, url: bad } }, waitUntil });
    return wait;
  }
  await click(id);
  assert.deepEqual(opened, [origin + '/#/lop/' + id]);
  tabs = [{ url: origin + '/', focus: async () => {}, postMessage: (m) => posts.push(m) }];
  await click(id);
  await click(bad);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].id, id);
});
