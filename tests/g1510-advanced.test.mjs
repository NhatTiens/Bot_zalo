import test from 'node:test';
import assert from 'node:assert/strict';
import { botDefaults, configInput } from '../apps/api/src/bot/rules.ts';
import { matchMessage } from '../apps/api/src/bot/matching.ts';
import { sample1510, exampleSettings, minimums } from '../apps/customer-web/public/advanced-sample.js';
import { batch159 } from '../apps/customer-web/public/examples.js';
import { startBound } from '../scripts/g158/docker.mjs';
import { LocalError } from '../scripts/g158/storage.mjs';
import { createBridge } from '../apps/zalo-personal/bridge.mjs';
import { personalCommand } from '../apps/api/src/integration/personal.ts';
const base = {
  ...botDefaults(),
  groups: ['g'],
  enabled: true,
  roles: ['SV'],
  gender: 'NAM',
  experienceYears: 2,
  subjects: ['Toan'],
  grades: [11],
  minSession: 270000,
};
const from = '2026-12-24',
  now = new Date('2026-12-23T00:00:00Z');
const id = '452d0f9d-07d7-4c76-8075-acfad174101a';
const online = 'GS15110. Toán 11\nOnline\nSV nam 2 năm KN\nT2,T4 19h30-21h\nHP: 400k/b\nPhí 20%';
const local = online.replace('Online', 'Offline\nĐC: Quận 10');
const prior = { id: 'a', kind: 'LESSON', classId: id, date: '2026-12-28', start: 1020, end: 1135 };
function config(edit = () => {}, patch = {}) {
  const a = exampleSettings();
  edit(a);
  return configInput({ ...base, ...patch, advanced: a });
}
function run(message = sample1510, edit = () => {}, events = [], patch = {}, cal = {}) {
  return matchMessage(
    config(edit, patch),
    { message, group: 'g', sender: 's' },
    { gap: 30, includeMakeups: false, events, missingDates: [], ...cal },
    from,
    now
  );
}
const one = (...args) => run(...args).results[0];
const onMap = (a) => {
  a.places = [{ classId: id, zone: 'Quận 1' }];
};
test('G15.10 old config and disabled advanced profiles preserve G15.9 behavior', () => {
  assert.deepEqual(configInput(base), base);
  const { results } = run(batch159, (a) => (a.enabled = false));
  assert.deepEqual(
    results.map((x) => x.analysis.score),
    [100, 90, 80]
  );
  assert.equal(results[0].advanced, undefined);
  assert.equal(
    one(local, (a) => (a.enabled = false), [], { modes: ['OFFLINE'], areas: ['Quận 10'] }).decision.status,
    'REVIEW'
  );
});
test('G15.10 five posts, two profiles and one decision per subject', () => {
  const { results, totalPosts } = run();
  assert.equal(totalPosts, 5);
  assert.deepEqual(
    results.map((x) => [x.listing.code, x.decision.status]),
    [
      ['GS15102', 'MATCHED'],
      ['GS15101', 'MATCHED'],
      ['GS15105', 'REVIEW'],
      ['GS15103', 'REJECTED'],
      ['GS15104', 'REJECTED'],
    ]
  );
  assert.equal(results[1].advanced.profile, 'Dạy gần nhà');
  assert.equal(results[0].advanced.comparisons.length, 2);
  assert.ok(results[3].decision.rejected.includes('DISTANCE_LIMIT'));
  assert.equal(results[4].advanced.floors.minSession, 330000);
});
test('G15.10 overlapping profiles select the accepted one before rejected or lower match', () => {
  const { results } = run(online, (a) => {
    a.profiles[0].minNet = 350000;
    a.profiles.push({ ...a.profiles[0], name: 'Khác', minNet: 300000 });
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].advanced.profile, 'Khác');
  assert.equal(results[0].decision.status, 'MATCHED');
});
test('G15.10 multiple subject, grade and mode floors use highest applicable value independently', () => {
  const edit = (a) => {
    const p = a.profiles[0];
    p.grades = [];
    p.subjects.push('Anh');
    p.rates.push(
      { subject: 'Toan', grade: 0, mode: '*', ...minimums(), minHourly: 265000 },
      { subject: '*', grade: 11, mode: '*', ...minimums(), minSession: 401000 }
    );
  };
  const r = one(online, edit);
  assert.equal(r.advanced.floors.applied, 3);
  assert.equal(r.advanced.floors.minHourly, 265000);
  assert.ok(r.decision.rejected.includes('PAY_LIMIT'));
  assert.equal(one(online.replace('Toán 11', 'Anh 10'), edit).advanced.floors.applied, 0);
});
test('G15.10 modes do not use rules of the other profile', () => {
  assert.equal(one(local).advanced.floors.minSession, 320000);
  assert.equal(one(online).advanced.floors.minSession, 330000);
  assert.equal(one(online, (a) => (a.profiles[0].enabled = false)).decision.status, 'REJECTED');
});
test('G15.10 validates bounded settings and refuses missing permissions, invalid or duplicate inputs', () => {
  for (const edit of [
    (a) => (a.profiles = []),
    (a) => (a.profiles[0].subjects = ['bad']),
    (a) => (a.profiles[0].enabled = 'no'),
    (a) => (a.profiles[0].maxFee = 101),
    (a) => (a.profiles[0].minNet = -1),
    (a) => (a.profiles[0].areas = ['missing']),
    (a) => a.profiles.push(a.profiles[0]),
    (a) => a.profiles[0].rates.push(a.profiles[0].rates[0]),
    (a) => (a.profiles[0].rates[0].grade = 10),
    (a) => a.sources.push(a.sources[0]),
    (a) => a.routes.push({ from: 'Quận 1', to: 'Quận 10', minutes: 1 }),
    (a) => (a.zones[0].km = 4.55),
    (a) => a.zones.push({ name: 'Q.10', km: 2, minutes: 8 }),
    (a) => (a.zones[0].minutes = 0),
    (a) => (a.places = [{ classId: 'bad', zone: null }]),
    (a) => (a.profiles[0].groups = ['bad']),
    (a) => (a.enableSend = true),
    (a) => (a.ranking = 'other'),
    (a) => (a.rest = 1000),
    (a) => (a.costKm = NaN),
  ]) {
    assert.throws(() => config(edit), /Invalid input/, String(edit));
  }
});
test('G15.10 calculated income uses both directions and fee allocation in first period', () => {
  const { income } = one(local).advanced;
  assert.deepEqual(income, {
    gross: 400000,
    placement: 80000,
    travel: 16000,
    afterFee: 320000,
    net: 304000,
    netHourly: 140307,
    monthly: null,
    count: 8,
    net28: 2432000,
  });
  assert.equal(one(online).advanced.income.net, 320000);
});
test('G15.10 exact net threshold, insufficient net, negative income', () => {
  assert.equal(one(local, (a) => (a.profiles[1].minNet = 304000)).decision.status, 'MATCHED');
  assert.ok(one(local, (a) => (a.profiles[1].minNet = 304001)).decision.rejected.includes('NET_LIMIT'));
  assert.ok(one(local, (a) => (a.costKm = 90000)).decision.rejected.includes('NEGATIVE_NET'));
});
test('G15.10 no fictional sessions for monthly compensation', () => {
  const r = one(online.replace('400k/b', '4tr/tháng'));
  assert.equal(r.advanced.income.monthly, 3200000);
  assert.equal(r.advanced.income.net, null);
  assert.equal(r.advanced.income.net28, null);
  assert.ok(r.decision.review.includes('PAY_NOT_COMPARABLE'));
});
test('G15.10 hourly and package terms apply the same estimate', () => {
  assert.equal(one(online.replace('400k/b', '300k/giờ')).advanced.income.net, 360000);
  assert.equal(one(online.replace('400k/b', '4tr/10b')).advanced.income.net, 320000);
  assert.equal(one(online.replace('20%', '12,5%')).advanced.income.net, 350000);
});
test('G15.10 never treats assumed fee or conflicting terms as confirmed take-home', () => {
  for (const msg of [
    local.replace('Phí 20%', ''),
    local.replace('Phí 20%', 'Phí 10% hoặc 20%'),
    local.replace('400k', '400-500k'),
  ]) {
    const r = one(msg);
    assert.equal(r.advanced.income.net, null);
    assert.notEqual(r.decision.status, 'MATCHED');
  }
});
test('G15.10 distance boundaries and unresolved district', () => {
  assert.equal(one(local, (a) => (a.profiles[1].maxKm = 4)).decision.status, 'MATCHED');
  assert.ok(one(local, (a) => (a.profiles[1].maxKm = 3.9)).decision.rejected.includes('DISTANCE_LIMIT'));
  assert.equal(one(local.replace('Quận 10', 'Quận 7')).decision.status, 'REVIEW');
  assert.ok(one(local, (a) => (a.profiles[1].areas = ['Quận 1'])).decision.rejected.includes('AREA'));
});
test('G15.10 closest previous class exact transfer 25 + 10 accepted, short by one minute rejected', () => {
  const r = one(local, onMap, [prior]);
  assert.equal(r.decision.status, 'MATCHED');
  assert.equal(r.advanced.transfer.required, 35);
  assert.equal(r.advanced.transfer.direction, 'BEFORE');
  const blocked = one(local, onMap, [{ ...prior, end: 1136 }]);
  assert.ok(blocked.decision.rejected.includes('COMMUTE_CONFLICT'));
  assert.equal(blocked.advanced.transfer.available, 34);
  assert.equal(blocked.decision.schedule, null);
});
test('G15.10 catches next-class transfer in fourth week and routes are bidirectional', () => {
  const next = { ...prior, date: '2027-01-18', start: 1294, end: 1380 };
  const r = one(local, onMap, [next]);
  assert.equal(r.advanced.transfer.direction, 'AFTER');
  assert.equal(r.advanced.transfer.method, 'DIRECT');
  assert.ok(r.decision.rejected.includes('COMMUTE_CONFLICT'));
  assert.equal(one(local, onMap, [{ ...next, start: 1295 }]).decision.status, 'MATCHED');
});
test('G15.10 fallback via home and assigned online class', () => {
  const r = one(
    local,
    (a) => {
      onMap(a);
      a.routes = [];
    },
    [prior]
  );
  assert.equal(r.advanced.transfer.required, 65);
  assert.equal(r.advanced.transfer.method, 'VIA_HOME');
  assert.equal(r.decision.status, 'REJECTED');
  assert.equal(
    one(local, (a) => (a.places = [{ classId: id, zone: null }]), [prior]).decision.status,
    'MATCHED'
  );
});
test('G15.10 return home to teach online, busy time and rest restrictions', () => {
  assert.ok(one(online, onMap, [prior]).decision.rejected.includes('COMMUTE_CONFLICT'));
  assert.equal(one(online, onMap, [{ ...prior, end: 1125 }]).decision.status, 'MATCHED');
  assert.equal(one(local, (a) => (a.rest = 20), [{ ...prior, kind: 'BUSY' }]).decision.status, 'REJECTED');
  assert.equal(one(online, (a) => (a.rest = 36), [{ ...prior, kind: 'BUSY' }]).decision.status, 'REJECTED');
});
test('G15.10 unknown adjacent lesson or reservation is reviewable, past absence is ignored', () => {
  for (const e of [prior, { ...prior, kind: 'RESERVATION', classId: undefined }]) {
    const r = one(local, undefined, [e]);
    assert.equal(r.decision.status, 'REVIEW');
    assert.ok(r.decision.review.includes('CLASS_LOCATION_UNKNOWN'));
  }
  assert.equal(one(local, undefined, [{ ...prior, attendance: 'ABSENT_FREE' }]).decision.status, 'MATCHED');
});
test('G15.10 actual clashes and missing calendar cannot be erased by high rankings', () => {
  assert.ok(one(local, onMap, [{ ...prior, end: 1250 }]).decision.rejected.includes('NO_FULL_SCHEDULE'));
  assert.notEqual(one(local, onMap, [], {}, { missingDates: ['2026-12-28'] }).decision.status, 'MATCHED');
});
test('G15.10 priority or block from explicit centre labels, no contact or lesson name leakage', () => {
  const r = one('Trung tâm: Mẫu Chặn\n' + online);
  assert.equal(r.decision.status, 'REJECTED');
  assert.equal(r.analysis.score, 0);
  assert.equal(r.advanced.policy, 'BLOCK');
  assert.equal(one('TTGS: SAO MAI\n' + online).advanced.policy, 'PREFER');
  assert.equal(one(online + '\nHọc viên tên Sao Mai').advanced.policy, 'NORMAL');
  const raw = one(local.replace('Quận 10', '18 Đường Bí Mật, Quận 10') + '\nLH: 0900000000', onMap, [prior]);
  assert.doesNotMatch(
    JSON.stringify([raw.advanced, raw.analysis, raw.decision]),
    /0900000000|bi mat|452d0f9d|Đường Bí Mật/i
  );
});
test('G15.10 blocked sender wins over preferred group and cannot override shared admission rules', () => {
  const prefer = (a) => a.sources.push({ kind: 'GROUP', value: 'g', policy: 'PREFER' });
  const r = one(online, (a) => {
    prefer(a);
    a.sources.push({ kind: 'SENDER', value: 's', policy: 'BLOCK' });
  });
  assert.equal(r.advanced.policy, 'BLOCK');
  assert.equal(r.decision.status, 'REJECTED');
  for (const patch of [
    { groups: [] },
    { senders: ['other'] },
    { enabled: false },
    { roles: ['GV'] },
    { experienceYears: 0 },
    { gender: 'NU' },
  ]) {
    assert.equal(one(online, prefer, [], patch).decision.status, 'REJECTED');
  }
});
test('G15.10 selectable sorting by net hourly, distance or fee never promotes rejected classes', () => {
  const first = online.replace('400k', '380k');
  const second = local.replace('GS15110', 'GS15111').replace('400k', '600k').replace('20%', '10%');
  const msg = [first, second].join('\n\n');
  for (const [rank, code] of [
    ['NET', 'GS15111'],
    ['NEAR', 'GS15110'],
    ['FEE', 'GS15111'],
  ]) {
    const r = run(msg, (a) => (a.ranking = rank));
    assert.equal(r.results[0].listing.code, code);
  }
  assert.equal(run(msg, (a) => (a.profiles[1].maxFee = 0)).results[0].listing.code, 'GS15110');
});
test('G15.10 simulated multi-offer cannot inject real personal events', () => {
  assert.equal(createBridge({ demo: false }).simulate('batch1510'), false);
  assert.throws(() => personalCommand({ action: 'batch1510', message: online }));
  assert.equal(personalCommand({ action: 'batch1510' }).action, 'batch1510');
});
test('G15.10 Windows Compose retry skips Web port and releases failed bindings', async () => {
  const calls = [];
  const selected = await startBound(
    55482,
    true,
    15482,
    async (p) => {
      calls.push(p);
      if (p === 55482) throw new LocalError('DB_PORT_IN_USE_OR_RESERVED');
    },
    async () => calls.push('closed')
  );
  assert.equal(selected, 25482);
  assert.deepEqual(calls, [55482, 'closed', 25482]);
});
test('G15.10 explicit DB ports and non-port failures never change port silently', async () => {
  for (const [auto, code] of [
    [false, 'DB_PORT_IN_USE_OR_RESERVED'],
    [true, 'DB_IMAGE_PULL_FAILED'],
  ]) {
    let count = 0;
    await assert.rejects(
      startBound(
        55482,
        auto,
        3088,
        async () => {
          count++;
          throw new LocalError(code);
        },
        async () => {}
      ),
      new RegExp(code)
    );
    assert.equal(count, 1);
  }
});
test('G15.10 ambiguous alternative districts do not select the nearest by accident', () => {
  const x = one(local.replace('Quận 10', 'Quận 10 hoặc Quận 1'));
  assert.equal(x.decision.status, 'REVIEW');
  assert.equal(x.advanced.km, null);
  assert.equal(x.advanced.income.net, null);
});
test('G15.10 travel across midnight includes the previous calendar day', () => {
  const late = { ...prior, date: '2026-12-27', start: 1300, end: 1420 };
  const r = one(local.replace('19h30-21h', 'sáng 00h10-01h40'), onMap, [late]);
  assert.ok(r.decision.rejected.includes('COMMUTE_CONFLICT'));
  assert.equal(r.advanced.transfer.available, 30);
});
test('G15.10 flexible slot selects usable days instead of silently skipping transfers', () => {
  const msg = local.replace('T2,T4 19h30-21h', '2b/tuần 90p/b, Sx tối T2,4,6 tối 7h30');
  const r = one(msg, onMap, [{ ...prior, end: 1139 }]);
  assert.deepEqual(
    r.decision.schedule.map((x) => x.weekday),
    [3, 5]
  );
  assert.ok(r.decision.review.includes('PROPOSED_SCHEDULE'));
});
test('G15.10 priority center is per posting and shared source gates still win', () => {
  const msg = [
    online,
    'TTGS: Khác',
    '',
    online.replace('15110', '15111').replace('400k', '380k'),
    'TTGS: Sao Mai',
  ].join('\n');
  const list = run(msg).results;
  assert.equal(list.length, 2);
  assert.equal(list[0].advanced.policy, 'PREFER');
  assert.equal(list[0].listing.code, 'GS15111');
  assert.equal(list[1].advanced.policy, 'NORMAL');
});
test('G15.10 exhausted bind attempts remain a controlled error and cleanup failure stops retry', async () => {
  let calls = 0;
  const fail = async () => {
    calls++;
    throw new LocalError('DB_PORT_IN_USE_OR_RESERVED');
  };
  await assert.rejects(
    startBound(55482, true, 3088, fail, async () => {}),
    /DB_PORT_IN_USE_OR_RESERVED/
  );
  assert.equal(calls, 5);
  calls = 0;
  await assert.rejects(
    startBound(55482, true, 3088, fail, async () => {
      throw new LocalError('DB_SHUTDOWN_FAILED');
    }),
    /DB_SHUTDOWN_FAILED/
  );
  assert.equal(calls, 1);
});
