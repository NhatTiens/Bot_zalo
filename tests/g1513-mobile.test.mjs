import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, createECDH, randomBytes } from 'node:crypto';
import { createHub } from '../apps/phone-pwa/hub.mjs';
import { phoneServer } from '../apps/phone-pwa/server.mjs';
import { change, profileView, listing } from '../scripts/g158/panel.mjs';
import { defaults } from '../apps/phone-pwa/rules.mjs';
const origin = 'https://pc.qa.ts.net:8443';
function fixture(features = async () => ({ ok: true })) {
  let data;
  const f = { sent: [], time: Date.now(), allow: true };
  const hub = (f.hub = createHub({
    mode: 'DEMO',
    origin,
    features,
    now: () => f.time,
    provider: {
      generate: () => ({}),
      send: async (x) => {
        f.sent.push(x.payload);
        return { status: 201 };
      },
    },
    allowed: async () => f.allow,
    store: { save: (v) => (data = structuredClone(v)), load: () => data },
  }));
  f.add = () => {
    const code = hub.admin({ action: 'code' }).code;
    const { token } = hub.pairDevice({
      code,
      platform: 'iPhone',
      subscription: {
        endpoint: 'https://fcm.googleapis.com/fcm/send/' + randomUUID(),
        keys: {
          auth: randomBytes(16).toString('base64url'),
          p256dh: createECDH('prime256v1').generateKeys().toString('base64url'),
        },
      },
    });
    const id = hub.inbox(token).device.id;
    return {
      token,
      id,
      call: (action, b = {}) => hub.panel(token, { action, ...b }),
      grant: (...grants) => hub.admin({ action: 'access', id, grants }),
    };
  };
  return f;
}
test('G15.13 current, old and newly paired phones have no expanded grants by default', async () => {
  const f = fixture(),
    d = f.add();
  assert.deepEqual(f.hub.inbox(d.token).device.grants, []);
  for (const action of ['history', 'calendar', 'income', 'profiles', 'save', 'drop', 'preferences', 'pause'])
    await assert.rejects(d.call(action), /403/);
  for (const action of [
    'access',
    'watch',
    'forget',
    'arm',
    'connect',
    'resume',
    'one',
    '__proto__',
    'constructor',
  ])
    await assert.rejects(d.call(action), /400/);
  for (const grants of [['edit'], ['pause', 'pause'], ['start'], ['worker']])
    assert.throws(() => d.grant(...grants), /400/);
});
test('G15.13 permissions are independent per device, read-only access never implies edit', async () => {
  const f = fixture(),
    a = f.add(),
    b = f.add();
  a.grant('profiles', 'finance');
  await a.call('profiles');
  await a.call('income');
  await assert.rejects(a.call('save'), /403/);
  await assert.rejects(b.call('income'), /403/);
  a.grant('profiles', 'edit');
  await a.call('save');
  await assert.rejects(a.call('income'), /403/);
  a.grant();
  await assert.rejects(a.call('profiles'), /403/);
});
test('G15.13 permissions are rechecked during requests, even if granted again', async () => {
  let done;
  const f = fixture(() => new Promise((r) => (done = r))),
    a = f.add();
  a.grant('history');
  const p = a.call('history');
  await assert.rejects(a.call('history'), /429/);
  a.grant();
  a.grant('history');
  done({ items: [] });
  await assert.rejects(p, /403/);
  const q = a.call('history');
  f.hub.unlink(a.token);
  done({ items: [] });
  await assert.rejects(q, /401/);
});
test('G15.13 favorites persist beyond the inbox but never across devices', async () => {
  const f = fixture(),
    a = f.add(),
    id = randomUUID();
  f.hub.enqueue([{ id, subject: 'Toan', secret: 'never' }], {});
  const b = f.add();
  await assert.rejects(b.call('star', { id, value: true }), /403/);
  await a.call('star', { id, value: true });
  await a.call('star', { id, value: true });
  f.time += 86400001;
  assert.equal(f.hub.inbox(a.token).items.length, 0);
  const s = await a.call('stars');
  assert.equal(s.items.length, 1);
  assert.doesNotMatch(JSON.stringify(s), /never/);
  assert.equal((await b.call('stars')).items.length, 0);
  await a.call('star', { id, value: false });
  assert.equal((await a.call('stars')).items.length, 0);
});
test('G15.13 archive access is bounded and removal clears archive stars', async () => {
  const f = fixture(async (b) => ({ id: b.id })),
    d = f.add();
  d.grant('history');
  for (let n = 0; n < 50; n++) await d.call('star', { id: randomUUID(), value: true });
  await assert.rejects(d.call('star', { id: randomUUID(), value: true }), /409/);
  assert.equal((await d.call('stars')).items.length, 50);
  d.grant();
  assert.equal((await d.call('stars')).items.length, 0);
});
test('G15.13 projection excludes free text, addresses, source, identity and unknown reasons', () => {
  const x = listing({
    id: randomUUID(),
    status: 'REJECTED',
    createdAt: new Date(),
    details: {
      code: '0901234567',
      subject: 'private',
      sourceGroup: 'private',
      sourceSender: 'private',
      analysis: { score: 240, grade: 5, fee: 90, mode: 'private' },
      decision: {
        perSession: 300000,
        rejected: ['NET_LIMIT', 'private', '__proto__'],
        schedule: [{ weekday: 2, start: 600, end: 660, contact: 'private' }],
      },
    },
  });
  assert.doesNotMatch(JSON.stringify(x), /private|__proto__|0901234567/);
  assert.equal(x.reasons[0], 'Thực nhận thấp');
  assert.equal(x.pay, 300000);
});
const item = {
  name: 'Toán online',
  enabled: true,
  subjects: ['Toan'],
  grades: [],
  modes: ['ONLINE'],
  minNet: 0,
  minHourly: 0,
  minSession: 0,
  minMonth: 0,
  maxFee: 20,
  maxKm: 0,
};
test('G15.13 profile write checks version, preserves private rules and rejects injected fields', () => {
  const cfg = {
    version: 9,
    settings: {
      groups: ['private'],
      advanced: {
        enabled: true,
        ranking: 'FEE',
        routes: ['private'],
        sources: ['private'],
        profiles: [{ ...item, rates: ['private'], areas: ['private'] }],
      },
    },
  };
  assert.doesNotMatch(JSON.stringify(profileView(cfg)), /private/);
  const b = { action: 'save', profile: { ...item, minNet: 5000 }, version: 9, index: 0 };
  const out = change(cfg, b);
  assert.equal(out.advanced.profiles[0].minNet, 5000);
  assert.equal(cfg.settings.advanced.profiles[0].minNet, 0);
  assert.deepEqual(out.advanced.profiles[0].rates, ['private']);
  assert.deepEqual(out.groups, ['private']);
  assert.throws(() => change(cfg, { ...b, profile: { ...item, groups: [] } }), /400/);
  assert.throws(() => change(cfg, { ...b, version: 8 }), /409/);
  assert.throws(() => change(cfg, { ...b, index: -1 }), /400/);
  assert.throws(() => change(cfg, { action: 'drop', index: 0, version: 9, confirm: false }), /400/);
});
test('G15.12 health messages use generic payload, cooldown, policy, permissions and worker gate', async () => {
  const f = fixture(),
    a = f.add();
  f.add();
  a.grant('health');
  f.hub.alert('SESSION');
  f.hub.alert('SESSION');
  await f.hub.pump();
  assert.equal(f.sent.length, 1);
  assert.equal(f.sent[0].health, true);
  assert.doesNotMatch(JSON.stringify(f.sent), /SESSION|phone|auth|key/);
  f.hub.alert('ROUTE');
  a.grant();
  await f.hub.pump();
  a.grant('health');
  f.allow = false;
  f.hub.alert('WORKER');
  await f.hub.pump();
  f.allow = true;
  f.hub.admin({ action: 'policy', policy: { ...defaults, enabled: false } });
  f.hub.alert('GROUPS');
  await f.hub.pump();
  assert.equal(f.sent.length, 1);
});
test('G15.13 POST endpoint checks origin, bearer, size and explicit grants, no cache', async () => {
  const f = fixture(),
    d = f.add(),
    srv = phoneServer(origin, f.hub);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const post = async (body, extra = {}) => {
      const r = await fetch('http://127.0.0.1:' + srv.address().port + '/m/panel', {
        method: 'POST',
        headers: {
          'x-forwarded-host': new URL(origin).host,
          origin,
          authorization: 'Bearer ' + d.token,
          'content-type': 'application/json',
          ...extra,
        },
        body: JSON.stringify(body),
      });
      await r.arrayBuffer();
      assert.equal(r.headers.get('cache-control'), 'no-store');
      return r.status;
    };
    const b = { action: 'history', cursor: null };
    assert.equal(await post(b), 403);
    d.grant('history');
    assert.equal(await post(b), 200);
    assert.equal(await post(b, { origin: 'https://elsewhere.invalid' }), 403);
    assert.equal(await post(b, { authorization: '' }), 401);
    assert.equal(await post(b, { 'tailscale-funnel-request': 'true' }), 403);
    assert.equal(await post({ x: 'a'.repeat(4100) }), 413);
  } finally {
    srv.closeAllConnections();
    await new Promise((r) => srv.close(r));
  }
});

test('G15.14 feedback is a separate revocable grant and history alone hides private labels', async () => {
  const f = fixture(async (b) =>
    b.action === 'history'
      ? { items: [{ code: 'AX14', preference: { choice: 'LIKE', score: 75 } }], next: null }
      : { ok: true }
  );
  const a = f.add(),
    b = f.add();
  assert.throws(() => a.grant('feedback'), /400/);
  a.grant('history', 'feedback');
  b.grant('history');
  assert.equal((await a.call('history')).items[0].preference.choice, 'LIKE');
  assert.deepEqual((await b.call('history')).items, [{ code: 'AX14' }]);
  await a.call('feedback');
  await assert.rejects(b.call('feedback'), /403/);
  a.grant('history');
  await assert.rejects(a.call('feedback'), /403/);
  assert.deepEqual((await a.call('history')).items, [{ code: 'AX14' }]);
  for (const op of ['toggle', 'clear', 'learning']) await assert.rejects(a.call(op), /400/);
});

test('G15.16 quick apply is not implied by history, stars, feedback or edit, and revocation takes effect immediately', async () => {
  const f = fixture(),
    d = f.add(),
    e = f.add();
  const req = { request: { action: 'preview', id: randomUUID(), style: 'FULL', ttl: 15 } };
  assert.throws(() => d.grant('quick'), /400/);
  e.grant('history', 'edit', 'profiles', 'feedback');
  await assert.rejects(e.call('quick', req), /403/);
  await assert.rejects(d.call('quick', req), /403/);
  d.grant('history', 'quick');
  assert.ok((await d.call('quick', req)).ok);
  d.grant('history');
  await assert.rejects(d.call('quick', req), /403/);
});
