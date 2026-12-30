import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { blankPlan, HOME, updatePlan } from '../apps/api/src/bot/planning.ts';
import { adjacent, location, limits, network, optimize, projection } from '../apps/api/src/bot/optimizer.ts';
import { datedSchedule } from '../apps/api/src/application/rules.ts';
const it = (s, f) => test('G15.20 ' + s, f);
const net = network(blankPlan(), {}, 30),
  trip = net.trip(HOME);
const rule = {
  action: 'optimize',
  version: 1,
  objective: 'NET',
  target: 0,
  costKm: 2000,
  weekHours: 12,
  maxClasses: 3,
  ids: [randomUUID()],
};
const schedule = [
  { weekday: 2, start: 1170, end: 1260 },
  { weekday: 4, start: 1170, end: 1260 },
];
const terms = { unit: 'SESSION', feePercent: 0, priceVnd: 380000, schedule };
function option(id, price, starts = 1170, days = [2, 4], probability = null, duration = 90) {
  const schedule = days.map((weekday) => ({ weekday, start: starts, end: starts + duration }));
  return {
    id,
    offer: id,
    identity: id,
    post: id,
    schedule,
    loc: HOME,
    route: trip,
    slots: datedSchedule(schedule, '2026-12-27', '2027-01-24'),
    ...projection({ ...terms, schedule, priceVnd: price }, trip, 0, probability),
  };
}
const a = option('A', 380000),
  b = option('B', 420000),
  c = option('C', 320000, 1170, [3, 5]);
const list = [a, b, c];
const leg = (s, from, to, minutes, both = false) =>
  updatePlan(s, { action: 'leg', version: 1, from, to, minutes, km: 4.5, peak: 0, both }, 1, new Date());
const travel = leg(leg(blankPlan(), HOME, 'Q1', 25, true), HOME, 'Q3', 30, true);
it('three example postings yield the two best compatible classes', () => {
  const r = optimize(list, rule, net);
  assert.deepEqual(r.ids, ['B', 'C']);
  assert.equal(r.net, 5920000);
  assert.equal(r.weekMinutes, 360);
  assert.equal(r.sessions, 16);
  assert.equal(r.omissions[0].reason, 'OVERLAP');
});
it('two medium offers beat the single largest offer spanning both dates', () => {
  const x = option('X', 500000, 510, [1]),
    y = option('Y', 500000, 510, [2]),
    z = option('Z', 400000, 510, [1, 2]);
  assert.deepEqual(optimize([z, x, y], rule, net).ids, ['X', 'Y']);
});
it('exact one-way cost, hourly conversion, fee and four-week sessions', () => {
  const m = projection(
    { ...terms, unit: 'HOUR', priceVnd: 250000, feePercent: 20 },
    network(travel, {}, 0).trip('Q.1'),
    2000,
    60
  );
  assert.deepEqual(
    [m.gross, m.fee, m.travel, m.net, m.expected, m.weekMinutes],
    [3000000, 600000, 144000, 2256000, 1353600, 280]
  );
});
it('different duration every weekday and partial hourly amounts rounded per session', () => {
  const r = projection(
    {
      ...terms,
      priceVnd: 100001,
      unit: 'HOUR',
      schedule: [
        { start: 0, end: 90 },
        { start: 0, end: 40 },
      ],
    },
    trip,
    0,
    null
  );
  assert.equal(r.gross, (150002 + 66667) * 4);
  assert.equal(r.expected, null);
});
it('AI objective ignores unknown forecasts, never invents probabilities', () => {
  const low = option('D', 700000, 1170, [2, 4], 10),
    high = option('E', 380000, 1170, [2, 4], 75);
  const plan = optimize([low, high, c], { ...rule, objective: 'EXPECTED' }, net);
  assert.deepEqual(plan.ids, ['E']);
  assert.equal(plan.expected, 2280000);
  assert.equal(plan.omissions.find((x) => x.id === 'C').reason, 'NO_FORECAST');
});
it('minimum time stops after reaching target, unreachable returns maximum net', () => {
  const r = optimize(list, { ...rule, objective: 'TIME', target: 3000000 }, net);
  assert.deepEqual(r.ids, ['B']);
  assert.equal(r.reached, true);
  const f = optimize(list, { ...rule, objective: 'TIME', target: 6000000 }, net);
  assert.deepEqual(f.ids, ['B', 'C']);
  assert.equal(f.reached, false);
});
it('hours cap includes travel, class cap independent', () => {
  assert.equal(optimize(list, { ...rule, weekHours: 2 }, net).ids.length, 0);
  assert.deepEqual(optimize(list, { ...rule, maxClasses: 1 }, net).ids, ['B']);
  assert.deepEqual(optimize(list, { ...rule, weekHours: 6 }, net).ids, ['B', 'C']);
});
it('same posting with different subjects cannot be selected twice', () => {
  const r = optimize([a, { ...c, post: a.post }], rule, net);
  assert.equal(r.ids.length, 1);
  assert.equal(r.omissions[0].reason, 'ALTERNATIVE');
});
it('last week overlap alone invalidates the combination', () => {
  const alt = { ...c, slots: [...c.slots, a.slots.at(-1)] };
  assert.deepEqual(optimize([a, alt], rule, net).ids, ['A']);
});
it('missing trip, unknown mode and same district never silently assume zero', () => {
  const n = network(travel, {}, 30);
  assert.equal(n.trip('Q2'), null);
  assert.equal(n.between('Q1', 'Q1'), 50);
  assert.equal(location({ analysis: { mode: 'OFFLINE' } }), undefined);
  assert.equal(location({ analysis: { mode: 'UNKNOWN' } }), undefined);
});
it('exact directional transfer boundary plus rest, reverse may differ', () => {
  const s = leg(leg(travel, 'Q1', 'Q3', 25), 'Q3', 'Q1', 26);
  const n = network(s, { advanced: { enabled: true, rest: 10, zones: [], places: [], routes: [] } }, 15);
  const x = { ...option('X', 340000, 560, [2]), loc: 'Q1' },
    y = { ...option('Y', 380000, 685, [2]), loc: 'Q3' };
  assert.equal(optimize([x, y], rule, n).ids.length, 2);
  assert.equal(
    optimize(
      [
        { ...x, loc: 'Q3' },
        { ...y, loc: 'Q1' },
      ],
      rule,
      n
    ).ids.length,
    1
  );
});
it('rest on either side of an assigned class and unknown reservations', () => {
  const n = network(
    travel,
    {
      advanced: { enabled: true, rest: 10, zones: [], routes: [], places: [{ classId: 'old', zone: 'Q1' }] },
    },
    15
  );
  const slot = a.slots[0],
    e = { kind: 'LESSON', classId: 'old', date: slot.date, start: 900, end: 1135 };
  const fits = (other, holds = new Map()) =>
    adjacent(n, { events: [other], missingDates: [] }, holds)([slot], HOME);
  assert.ok(fits(e));
  assert.equal(fits({ ...e, end: 1136 }), false);
  assert.equal(fits({ ...e, start: 1294, end: 1340 }), false);
  assert.ok(fits({ ...e, start: 1295, end: 1340 }));
  assert.equal(fits({ ...e, kind: 'RESERVATION', id: 'r' }), false);
  assert.ok(fits({ ...e, kind: 'RESERVATION', id: 'r' }, new Map([['r', 'Q1']])));
  assert.ok(fits({ ...e, end: 1169, attendance: 'ABSENT_FREE' }));
});
it('missing neighboring date matters when journey crosses midnight', () => {
  const n = network(travel, {}, 0);
  const fits = adjacent(n, { events: [], missingDates: ['2026-12-31'] }, new Map());
  assert.equal(fits([{ date: '2027-01-01', start: 20, end: 125 }], 'Q1'), false);
  assert.equal(fits([{ date: '2027-01-01', start: 25, end: 125 }], 'Q1'), true);
});
it('overnight gap and unprofitable candidates excluded', () => {
  const x = option('X', 310000, 1350, [1], null, 80),
    y = option('Y', 340000, 10, [2], null, 90);
  assert.equal(optimize([x, y], rule, net).ids.length, 1);
  assert.equal(optimize([{ ...a, net: -1 }], rule, net).ids.length, 0);
});
it('limits fail on duplicates, fake client price or schedule, blank ids, unknown mode and invalid target', () => {
  assert.equal(limits(rule).weekHours, 12);
  for (const o of [
    { ids: [] },
    { ids: [...rule.ids, ...rule.ids] },
    { ids: Array.from({ length: 13 }, () => randomUUID()) },
    { price: 0 },
    { slots: [] },
    { objective: 'UNKNOWN' },
    { objective: 'TIME', target: 0 },
    { weekHours: 200 },
    { maxClasses: 13 },
    { costKm: -1 },
  ])
    assert.throws(() => limits({ ...rule, ...o }));
});
it('all 4096 subsets of twelve independent options are reachable', () => {
  const items = Array.from({ length: 12 }, (_, i) => option(String(i), 120000, 60 + i * 110, [2], null, 60));
  const r = optimize(items, { ...rule, weekHours: 24, maxClasses: 12 }, net);
  assert.equal(r.tested, 4096);
  assert.equal(r.ids.length, 12);
  assert.throws(() => optimize([...items, a], rule, net));
});
it('brute force cross-check on deterministic small sets with overlaps', () => {
  for (let seed = 1; seed <= 15; seed++) {
    const items = Array.from({ length: 7 }, (_, i) =>
      option(
        String(i),
        100000 + 10000 * ((seed + 3 * i) % 7),
        500 + ((seed * 11 + i * 3) % 12) * 35,
        [1],
        null,
        60
      )
    );
    let best = 0;
    for (let mask = 0; mask < 128; mask++) {
      const subset = items.filter((_, i) => mask & (1 << i));
      if (
        subset.length > 3 ||
        subset.some((x, i) =>
          subset.slice(i + 1).some((y) => Math.abs(x.schedule[0].start - y.schedule[0].start) < 90)
        )
      )
        continue;
      best = Math.max(
        best,
        subset.reduce((n, x) => n + x.net, 0)
      );
    }
    assert.equal(optimize(items, rule, net).net, best);
  }
});
import { allowedTrip } from '../apps/api/src/bot/optimizer.ts';
it('measured km and effective cost recheck the accepted profile before optimizing', () => {
  const p = {
    enabled: true,
    profiles: [{ name: 'x', maxKm: 4 }],
    rest: 10,
    zones: [],
    routes: [],
    costKm: 1000,
  };
  const n = network(travel, { advanced: p }, 0);
  const d = { advanced: { profile: 'x', floors: { minNet: 360000 } } };
  assert.equal(allowedTrip(d, n, terms, n.trip('Q1'), 0), false);
  p.profiles[0].maxKm = 5;
  assert.equal(allowedTrip(d, n, terms, n.trip('Q1'), 100), true);
  assert.equal(allowedTrip(d, n, terms, n.trip('Q1'), 3000), false);
});
