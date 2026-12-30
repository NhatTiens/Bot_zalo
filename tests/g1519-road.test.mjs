import test from 'node:test';
import assert from 'node:assert/strict';
import { blankPlan, updatePlan, readPlan, travelMinutes, HOME } from '../apps/api/src/bot/planning.ts';
import { routePoints, roadService } from '../apps/api/src/bot/road.ts';
import { network } from '../apps/api/src/bot/optimizer.ts';
const it = (s, f) => test('G15.19 ' + s, f);
const now = new Date('2026-12-26T10:00:00Z'),
  change = (s, b) => updatePlan(s, { version: 1, ...b }, 1, now);
const pin = (s, name, lat, lon) => change(s, { action: 'point', point: { name, lat, lon }, confirm: true });
const state = pin(pin(blankPlan(), HOME, 10.7801, 106.6951), 'Quận 1', 10.7732, 106.6984);
const req = { action: 'route', from: HOME, to: 'Q.1', version: 1, consent: true };
const leg = { action: 'leg', from: HOME, to: 'Quận 1', km: 4.3, minutes: 20, peak: 5, both: false };
const pair = routePoints(state, req, 1);
const ok = {
  code: 'Ok',
  waypoints: [{ distance: 1 }, { distance: 5 }],
  routes: [
    {
      distance: 1432,
      duration: 121,
      geometry: {
        type: 'LineString',
        coordinates: [
          [106.695, 10.78],
          [106.698, 10.773],
        ],
      },
    },
  ],
};
const mock = async (response) => roadService(async () => response)(pair);
it('rounds points, folds district aliases and keeps districts distinct', () => {
  assert.equal(pair.start.lat, 10.78);
  assert.equal(pair.end.lon, 106.698);
  assert.throws(() => routePoints(state, { ...req, to: 'Quận 10' }, 1));
});
it('requires two unique pins, explicit consent and current revision, arbitrary URLs refused', () => {
  for (const f of [
    { to: HOME },
    { from: 'Quận 2' },
    { consent: false },
    { version: 2 },
    { url: 'https://example.com' },
    { cookie: 'x' },
  ])
    assert.throws(() => routePoints(state, { ...req, ...f }, 1));
});
it('coordinates, place names and sizes bounded', () => {
  for (const p of [
    ['Test', 91, 0],
    ['Test', 0, 181],
    ['Test', NaN, 1],
    ['<script>', 11, 12],
    ['0909999999', 10, 10],
  ])
    assert.throws(() => pin(state, ...p));
  assert.throws(() => readPlan({ ...state, points: [...state.points, ...state.points] }));
});
it('sends coordinates only to fixed host and rounds up distance and time', async () => {
  const route = roadService(async (url, params) => {
    assert.equal(new URL(url).hostname, 'routing.openstreetmap.de');
    assert.match(url, /106\.695,10\.780;106\.698,10\.773/);
    assert.doesNotMatch(url, /home|Quận/);
    assert.equal(params.redirect, 'error');
    assert.equal(params.credentials, 'omit');
    assert.equal(params.headers.authorization, undefined);
    return Response.json(ok);
  });
  const r = await route(pair);
  assert.equal(r.km, 1.5);
  assert.equal(r.minutes, 3);
  assert.equal(r.line.length, 2);
});
it('bad provider route, snapped point too far, out-of-bounds coordinates or duration refused', async () => {
  for (const payload of [
    { ...ok, code: 'NoRoute' },
    { ...ok, waypoints: [{ distance: 900 }, { distance: 2 }] },
    { routes: [] },
    { ...ok, routes: [{ ...ok.routes[0], duration: -1 }] },
    {
      ...ok,
      routes: [
        {
          ...ok.routes[0],
          geometry: {
            type: 'LineString',
            coordinates: [
              [999, 0],
              [0, 0],
            ],
          },
        },
      ],
    },
  ])
    await assert.rejects(mock(Response.json(payload)), { code: 'ROUTE_UNAVAILABLE' });
});
it('fixed errors suppress external diagnostics and enforce size caps', async () => {
  await assert.rejects(
    roadService(async () => {
      throw Error('PRIVATE');
    })(pair),
    (e) => e.status === 503 && !String(e).includes('PRIVATE')
  );
  await assert.rejects(
    mock(new Response('a'.repeat(258000), { headers: { 'content-type': 'application/json' } })),
    { status: 503 }
  );
  await assert.rejects(mock(new Response('bad')), { status: 503 });
});
it('provider throttling and local request rate enforced', async () => {
  let now = 1,
    calls = 0;
  const f = roadService(
    async () => {
      calls++;
      return new Response('', { status: 429 });
    },
    () => now
  );
  await assert.rejects(f(pair));
  now += 2000;
  await assert.rejects(f(pair), { status: 429 });
  assert.equal(calls, 1);
  now += 60000;
  await assert.rejects(f(pair));
  assert.equal(calls, 2);
});
it('different time outbound and inbound, no inferred reverse', () => {
  const s = change(state, leg);
  assert.equal(network(s, {}, 0).trip('Q1'), null);
  const r = change(s, { ...leg, from: leg.to, to: leg.from, minutes: 12, km: 5.1 });
  const n = network(r, {}, 0);
  assert.equal(n.trip('Q.1').minutes, 42);
  assert.equal(n.trip('Q.1').km, 9.4);
  assert.equal(n.between(HOME, 'Q1'), 25);
  assert.equal(n.between('Q1', HOME), 17);
});
it('rolling upper median of latest seven observations per direction, buffer added once', () => {
  let s = change(state, { ...leg, both: true });
  for (const minutes of [100, 11, 13, 12, 15, 18, 19, 16])
    s = change(s, { action: 'measure', from: HOME, to: 'Q1', minutes });
  assert.equal(s.legs[0].observed.length, 7);
  assert.equal(travelMinutes(s.legs[0]), 20);
  assert.equal(travelMinutes(s.legs[1]), 25);
});
it('changing a pin invalidates related legs, same rounded location is stable', () => {
  const s = change(state, { ...leg, both: true });
  assert.equal(pin(s, HOME, 10.7802, 106.6952).legs.length, 2);
  assert.equal(pin(s, HOME, 10.781, 106.695).legs.length, 0);
  assert.equal(change(s, { action: 'unpin', name: 'Q.1', confirm: true }).legs.length, 0);
});
it('removing only one direction preserves reverse', () => {
  const s = change(state, { ...leg, both: true });
  const next = change(s, { action: 'remove', from: HOME, to: 'Q.1' });
  assert.equal(next.legs.length, 1);
  assert.equal(next.legs[0].to, HOME);
});
it('rejects ambiguous or malformed chặng data and unknown operations', () => {
  for (const f of [
    { km: 0 },
    { minutes: 0 },
    { minutes: 355, peak: 6 },
    { both: 1 },
    { to: HOME },
    { provider: 'fake' },
    { action: 'import' },
  ])
    assert.throws(() => change(state, { ...leg, ...f }));
});
it('profile defaults remain available and saved legs take priority', () => {
  const cfg = {
    advanced: { enabled: true, rest: 10, zones: [{ name: 'Q1', minutes: 22, km: 3 }], routes: [] },
  };
  const n = network(change(state, leg), cfg, 20);
  assert.equal(n.trip('Quận 1').minutes, 47);
  assert.equal(n.required(HOME, 'Q1'), 35);
  assert.equal(n.required('Q1', HOME), 32);
  assert.equal(n.trip('Q10'), null);
});
import { profileZone } from '../apps/api/src/bot/planning.ts';
it('explicit profile sync folds the slower direction and longer distance into the current area', () => {
  const x = change(state, { ...leg, both: true }),
    s = change(x, { ...leg, from: 'Quận 1', to: HOME, minutes: 31, km: 3.8 });
  const cmd = { action: 'sync', version: 1, configVersion: 2, name: 'Quận 1', confirm: true };
  assert.deepEqual(profileZone(s, cmd, 1), { name: 'Quận 1', km: 4.3, minutes: 36 });
  assert.throws(() => profileZone(s, cmd, 2));
  assert.throws(() => profileZone(s, { ...cmd, confirm: false }, 1));
  assert.throws(() => profileZone(change(state, leg), cmd, 1));
});
