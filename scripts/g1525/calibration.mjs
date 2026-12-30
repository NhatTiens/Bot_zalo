// Deterministic synthetic decisions. This corpus measures this release's matching
// behavior, not field accuracy and not the quality of a user's personal model.
import { botDefaults } from '../../apps/api/src/bot/rules.ts';
import { matchMessage } from '../../apps/api/src/bot/matching.ts';
import { bench } from '../g158/bench.mjs';
import { fileURLToPath } from 'node:url';
import { relative } from 'node:path';
export function calibrate() {
  const cfg = {
    ...botDefaults(),
    enabled: true,
    groups: ['sample'],
    roles: ['SV'],
    subjects: ['Toan'],
    grades: [11],
    gender: 'NAM',
    experienceYears: 2,
    minSession: 270000,
  };
  const cal = { events: [], missingDates: [], gap: 30, includeMakeups: false };
  const rows = [];
  for (const [subject, mode] of [
    ['Toán', 'Online'],
    ['Toan', 'onl'],
    ['TOÁN', 'ONLINE'],
    ['Toán'.normalize('NFD'), 'Online'],
  ]) {
    const form =
      'KT' +
      (25410 + rows.length) +
      '. ' +
      subject +
      ' 11\n' +
      mode +
      '\nYêu cầu: SV nam KN\nLịch: 2b/tuần 90p/b, T2,4 tối 7h30\nHP: 350k/b\nPhí: 0%';
    for (const p of ['350k/b', '270k/b', '300.000đ/buổi', '400k/b', '500k/b'])
      rows.push({ text: form.replace('350k/b', p), yes: true, pay: parseInt(p) * 1000 });
    for (const [a, b] of [
      ['350k/b', '269k/b'],
      [' 11', ' 10'],
      ['SV nam', 'SV nữ'],
      ['T2,4 tối 7h30', 'chưa rõ giờ'],
      ['350k/b', '250k-500k/b'],
    ])
      rows.push({ text: form.replace(a, b), yes: false });
  }
  let positives = 0,
    falsePositives = 0,
    missed = 0,
    terms = 0;
  for (const row of rows) {
    const { results } = matchMessage(
      cfg,
      { group: 'sample', sender: 'synthetic', message: row.text },
      cal,
      '2026-12-29',
      new Date('2026-12-28T00:00:00Z'),
      true,
      undefined,
      true
    );
    const accepted = results.filter((x) => x.decision.status === 'MATCHED');
    if (row.yes) {
      if (accepted.length === 1) {
        positives++;
        const d = accepted[0].decision;
        if (
          d.perSession !== row.pay ||
          d.schedule?.length !== 2 ||
          !d.schedule.every((v, i) => v.weekday === 1 + i * 2 && v.start === 1170 && v.end === 1260)
        )
          terms++;
      } else missed++;
    } else if (accepted.length) falsePositives++;
  }
  return { cases: rows.length, positives, falsePositives, missed, terms };
}
if (process.argv[1] && relative(process.argv[1], fileURLToPath(import.meta.url)) === '') {
  const c = calibrate();
  if (c.cases !== 40 || c.positives !== 20 || c.falsePositives || c.missed || c.terms)
    throw Error('CALIBRATION_FAILED ' + JSON.stringify(c));
  const b = await bench(100000, 500);
  console.log(
    'G15.25 LOAD PASS ' +
      JSON.stringify({
        ...c,
        events: b.events,
        groups: b.groups,
        matched: b.matched,
        unsafe: b.unsafe,
        dropped: b.dropped,
        rate: b.eventsPerSecond,
        p95: b.listingMs.p95,
      })
  );
}
