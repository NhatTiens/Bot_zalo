// CPU-only workload: synthetic source gate → bounded intake → real parser, risk rules & matcher.
// No database, Zalo, provider, local profile or browser required.
import { setImmediate as yieldNow } from 'node:timers/promises';
import { selectText, groupKey } from '../../apps/zalo-personal/source.mjs';
import { intake } from '../../apps/zalo-personal/intake.mjs';
import { inspectPersonal } from '../../apps/api/src/integration/personal.ts';
import { matchMessage } from '../../apps/api/src/bot/matching.ts';
import { riskModel } from '../../apps/api/src/bot/safety.ts';
import { botDefaults } from '../../apps/api/src/bot/rules.ts';
import { distribution } from './operations.mjs';
import { fileURLToPath } from 'node:url';
import { relative } from 'node:path';
export async function bench(count = 100000, groups = 500) {
  if (
    !Number.isInteger(count) ||
    count < 100 ||
    count > 1000000 ||
    !Number.isInteger(groups) ||
    groups < 1 ||
    groups > 500 ||
    groups > count
  )
    throw Error('Expected 100–1000000 events, 1–500 groups, at least one event per group');
  const owner = '777',
    now = 1798452000000,
    queue = intake(),
    delay = distribution(4096);
  const cal = { events: [], missingDates: [], gap: 0, includeMakeups: false };
  const names = Array.from({ length: groups }, (_, i) => String(10000 + i));
  const sets = [];
  for (let i = 0; i < groups; i += 50)
    sets.push(new Set(names.slice(i, i + 50).map((id) => groupKey(owner, id))));
  const filters = sets.map((set) => ({
    ...botDefaults(),
    enabled: true,
    groups: [...set],
    grades: [11],
    gender: 'NAM',
    roles: ['SV'],
    modes: ['ONLINE'],
    minSession: 250000,
    subjects: ['Toan'],
  }));
  let filtered = 0,
    offers = 0,
    matched = 0,
    unsafe = 0,
    peak = 0;
  const memory = () => Math.round(process.memoryUsage.rss() / 1048576);
  const before = memory(),
    start = performance.now(),
    cpu = process.cpuUsage(),
    score = riskModel([]);
  for (let b = 0; b < count; b += 32) {
    const work = [];
    for (let i = b; i < Math.min(b + 32, count); i++) {
      const j = i % groups,
        cohort = Math.floor(j / 50),
        threadId = names[j];
      const content =
        i % 5 === 0
          ? 'QT' +
            (10000 + i) +
            '. Toán 11 online\nSV nam\nT3,5 19h30-21h\nHP 300k/b\nPhí 0%' +
            (i % 20 === 0 ? '\nLiên hệ: chuyển khoản trước' : '')
          : 'Cảm ơn bạn nhé';
      const ev = {
        type: 1,
        isSelf: i % 10 === 1,
        threadId,
        data: { msgId: String(i + 1), uidFrom: '888', ts: String(now), idTo: threadId, content },
      };
      const input = selectText(ev, owner, sets[cohort], now, now);
      if (!input) {
        filtered++;
        continue;
      }
      work.push(
        queue.offer(input, () => {
          const t = performance.now();
          const p = inspectPersonal(input, true, true);
          if (!p) return;
          const result = matchMessage(
            filters[cohort],
            p.event,
            cal,
            '2026-12-29',
            new Date(now),
            true,
            undefined,
            true,
            p.parsed
          );
          for (const x of result.results) {
            offers++;
            if (x.decision.status === 'MATCHED') matched++;
            if (score('demo', { ...x, code: x.listing.code }).level === 'HIGH') unsafe++;
          }
          delay.add(performance.now() - t);
        })
      );
    }
    await Promise.all(work);
    peak = Math.max(peak, memory());
    if (b % 512 === 0) await yieldNow();
  }
  const elapsed = performance.now() - start,
    used = process.cpuUsage(cpu),
    q = queue.status();
  if (
    q.dropped ||
    q.pending ||
    offers !== Math.ceil(count / 5) ||
    matched !== offers ||
    unsafe !== Math.ceil(count / 20) ||
    filtered !== Math.floor((count + 8) / 10)
  )
    throw Error('G15.23 BENCHMARK COUNT MISMATCH ' + JSON.stringify({ offers, matched, unsafe, filtered }));
  return {
    events: count,
    groups,
    cohorts: sets.length,
    maxActive: Math.min(50, groups),
    filtered,
    offers,
    matched,
    unsafe,
    queuePeak: q.peak,
    dropped: q.dropped,
    elapsedSeconds: +(elapsed / 1000).toFixed(2),
    eventsPerSecond: Math.round((count * 1000) / elapsed),
    cpuSeconds: +((used.user + used.system) / 1e6).toFixed(2),
    rssMiB: { before, peak, after: memory() },
    listingMs: delay.view(),
  };
}
if (process.argv[1] && relative(process.argv[1], fileURLToPath(import.meta.url)) === '') {
  const [n = '100000', g = '500'] = process.argv.slice(2);
  console.log('G15.23 SYNTHETIC / parser + matching + risk, no DB or delivery');
  console.log(JSON.stringify(await bench(Number(n), Number(g)), null, 2));
  console.log('G15.23 SYNTHETIC COUNTS PASS');
}
