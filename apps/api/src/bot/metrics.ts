// All boundaries are civil dates in Vietnam. Keep the intake, decisions, applications and ledger distinct.
import { fields, invalid } from '../auth/security.ts';
import { todayVN } from '../tutor/rules.ts';
import { addDays } from '../calendar/rules.ts';
import { money } from '../finance/rules.ts';
import { requestHash } from '../foundation/contracts.ts';
import { indexDirectory, type Directory, type Origin } from './directory.ts';
export function windowInput(raw: unknown, now = new Date()) {
  const { range, grain } = fields(raw, ['range', 'grain']);
  if (range !== 7 && range !== 28 && range !== 90 && range !== 365) throw invalid();
  if (grain !== 'DAY' && grain !== 'WEEK' && grain !== 'MONTH') throw invalid();
  const until = addDays(todayVN(now), 1),
    from = addDays(until, -range);
  return { from, until, grain: String(grain), range } as const;
}
export type Window = ReturnType<typeof windowInput>;
type Point = {
  period: string;
  messages: number;
  offers: number;
  matched: number;
  applied: number;
  won: number;
  lost: number;
  cash: number;
};
export type Offer = Origin & {
  id: string;
  day: string;
  hour: number;
  status: string;
  fee: number | null;
  pay: number | null;
  sessions: number | null;
  unit: string | null;
};
export type Application = Origin & { id: string; day: string; decisionId: string | null; status: string };
export type Jobs = { day: string; count: number };
export type Cash = { day: string; receipts: bigint; refunds: bigint; expenses: bigint };
type Counts = { name: string; offers: number; matched: number; applied: number; won: number; lost: number };
export const percentage = (n: number, d: number) => (d > 0 ? Math.round((n * 1000) / d) / 10 : null);
export function aggregate(
  w: Window,
  book: Directory,
  offers: Offer[],
  jobs: Jobs[],
  apps: Application[],
  labels: Map<string, boolean>,
  cash: Cash[]
) {
  const lookup = indexDirectory(book),
    groups = new Map<string, Counts>(),
    centers = new Map<string, Counts>(),
    series = new Map<string, Point>();
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, offers: 0, matched: 0 }));
  const period = (day: string) =>
    w.grain === 'MONTH'
      ? day.slice(0, 7)
      : w.grain === 'WEEK'
        ? addDays(day, -((new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7))
        : day;
  const inRange = (day: string) => day >= w.from && day < w.until;
  for (let date = w.from; date < w.until; date = addDays(date, 1)) {
    const key = period(date);
    if (!series.has(key))
      series.set(key, {
        period: key,
        messages: 0,
        offers: 0,
        matched: 0,
        applied: 0,
        won: 0,
        lost: 0,
        cash: 0,
      });
  }
  const bucket = (day: string) => series.get(period(day))!;
  function source(row: Origin) {
    const known = lookup(row),
      list: Counts[] = [];
    for (const kind of ['GROUP', 'CENTER'] as const) {
      const key = kind === 'GROUP' ? row.sourceGroup : row.centerKey;
      if (!key) continue;
      const dict = kind === 'GROUP' ? groups : centers,
        entry = known.find((e) => e.kind === kind);
      const k = entry?.id ?? requestHash({ kind, key });
      if (!dict.has(k))
        dict.set(k, {
          name: entry?.name ?? (kind === 'GROUP' ? 'Nhóm ' : 'Trung tâm ') + k.slice(0, 6).toUpperCase(),
          offers: 0,
          matched: 0,
          applied: 0,
          won: 0,
          lost: 0,
        });
      list.push(dict.get(k)!);
    }
    return list;
  }
  let messages = 0,
    total = 0,
    matched = 0,
    review = 0,
    applied = 0,
    won = 0,
    lost = 0,
    converted = 0,
    valued = 0;
  let potential = 0n,
    receipts = 0n,
    refunds = 0n,
    expenses = 0n;
  const submitted = new Set(apps.flatMap((a) => (a.decisionId ? [a.decisionId] : [])));
  for (const job of jobs)
    if (inRange(job.day)) {
      messages += job.count;
      bucket(job.day).messages += job.count;
    }
  for (const r of offers) {
    if (!inRange(r.day)) continue;
    const yes = r.status === 'MATCHED',
      t = bucket(r.day),
      h = hours[r.hour]!;
    total++;
    t.offers++;
    h.offers++;
    for (const s of source(r)) {
      s.offers++;
      if (yes) s.matched++;
    }
    if (r.status === 'REVIEW') review++;
    if (!yes) continue;
    matched++;
    t.matched++;
    h.matched++;
    if (submitted.has(r.id)) converted++;
    if (
      (r.unit === 'HOUR' || r.unit === 'SESSION') &&
      Number.isSafeInteger(r.pay) &&
      r.pay! > 0 &&
      Number.isInteger(r.sessions) &&
      r.sessions! > 0 &&
      r.sessions! <= 7 &&
      Number.isInteger(r.fee) &&
      r.fee! >= 0 &&
      r.fee! <= 100
    ) {
      const gross = BigInt(r.pay!) * BigInt(r.sessions! * 4);
      potential += gross - (gross * BigInt(r.fee!) + 50n) / 100n;
      valued++;
    }
  }
  for (const a of apps) {
    if (!inRange(a.day)) continue;
    const value = ['ASSIGNED', 'FEE_PAID'].includes(a.status) ? true : labels.get(a.id);
    const t = bucket(a.day);
    applied++;
    t.applied++;
    if (value === true) {
      won++;
      t.won++;
    } else if (value === false) {
      lost++;
      t.lost++;
    }
    for (const s of source(a)) {
      s.applied++;
      if (value === true) s.won++;
      if (value === false) s.lost++;
    }
  }
  for (const r of cash)
    if (inRange(r.day)) {
      receipts += r.receipts;
      refunds += r.refunds;
      expenses += r.expenses;
      const t = bucket(r.day);
      t.cash = money(BigInt(t.cash) + r.receipts - r.refunds - r.expenses);
    }
  const rank = (m: Map<string, Counts>, success: boolean) =>
    [...m.values()]
      .map((s) => ({ ...s, winRate: percentage(s.won, s.won + s.lost) }))
      .sort(
        (a, b) =>
          (success ? (b.winRate ?? -1) - (a.winRate ?? -1) || b.won - a.won : 0) ||
          b.matched - a.matched ||
          b.offers - a.offers ||
          a.name.localeCompare(b.name, 'vi')
      );
  const peaks = hours.filter((h) => h.matched).sort((a, b) => b.matched - a.matched || a.hour - b.hour);
  return {
    window: w,
    messages,
    offers: total,
    matched,
    review,
    rejected: total - matched - review,
    matchRate: percentage(matched, total),
    applied,
    converted,
    applyRate: percentage(converted, matched),
    won,
    lost,
    unknown: applied - won - lost,
    winRate: percentage(won, won + lost),
    potential: money(potential),
    valued,
    receipts: money(receipts),
    refunds: money(refunds),
    expenses: money(expenses),
    net: money(receipts - refunds - expenses),
    series: [...series.values()],
    groups: rank(groups, false),
    centers: rank(centers, true),
    hours,
    peak: peaks[0]?.hour ?? null,
  };
}
