// Success is an explicitly reported outcome, not a favourite, a held slot, or the end of a timer.
import { features } from './learning.ts';
import type { Stored } from './quick.ts';
type X = NonNullable<ReturnType<typeof features>>;
export type Sample = { id: string; details: Stored; won: boolean };
const ratio = (a: number, b: number) => Math.min(a, b) / Math.max(1, a, b);
function similarity(a: X, b: X, sameCentre: boolean) {
  if (!a.mode || !b.mode || a.subject !== b.subject || a.mode !== b.mode) return 0;
  const near = (x: number | null, y: number | null, span: number) =>
    x === null || y === null ? 0 : Math.max(0, 1 - Math.abs(x - y) / span);
  const common = a.days.filter((x) => b.days.includes(x)).length;
  return (
    0.35 +
    0.15 * near(a.grade, b.grade, 4) +
    0.14 * (a.pay && b.pay ? ratio(a.pay, b.pay) : 0) +
    0.1 * near(a.fee, b.fee, 35) +
    0.08 * near(a.hour, b.hour, 300) +
    0.05 * near(a.duration, b.duration, 90) +
    (0.05 * common) / Math.max(1, new Set([...a.days, ...b.days]).size) +
    0.08 * Number(sameCentre)
  );
}
export function chanceModel(enabled: boolean, history: Sample[]) {
  const unique = new Map<string, Sample>();
  if (enabled)
    for (const x of history)
      if (!unique.has(x.id) && x.details.decision?.status === 'MATCHED') unique.set(x.id, x);
  const data = [...unique.values()]
    .map((x) => ({ ...x, x: features(x.details) }))
    .filter((row) => row.x && row.x.mode);
  const totals = { count: data.length, won: data.filter((x) => x.won).length };
  return {
    ...totals,
    estimate(id: string, details: Stored) {
      const empty = (reason: string, count = 0) => ({
        percent: null,
        reason,
        count,
        won: 0,
        low: null,
        high: null,
      });
      if (!enabled) return empty('DISABLED');
      const x = features(details);
      if (!x || details.decision?.status !== 'MATCHED' || !x.mode) return empty('UNAVAILABLE');
      const others = data.filter((d) => d.id !== id);
      if (others.length < 8) return empty('TOO_FEW', others.length);
      const neighbors = others
        .map((row) => ({
          won: row.won,
          score: similarity(x, row.x!, !!details.centerKey && row.details.centerKey === details.centerKey),
        }))
        .filter((n) => n.score >= 0.62)
        .sort((a, b) => b.score - a.score)
        .slice(0, 24);
      if (neighbors.length < 5) return empty('NO_NEIGHBORS', neighbors.length);
      const won = neighbors.filter((n) => n.won).length;
      const weight = neighbors.reduce((s, n) => s + n.score ** 2, 0);
      const successes = neighbors.reduce((s, n) => s + (n.won ? n.score ** 2 : 0), 0);
      // Laplace smoothing, plus an indicative Wilson interval on the unweighted neighbor outcomes.
      const k = neighbors.length,
        z = 1.96,
        p = won / k,
        c = (p + (z * z) / (2 * k)) / (1 + (z * z) / k);
      const r = (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * k)) / k)) / (1 + (z * z) / k);
      return {
        percent: Math.round((100 * (successes + 1)) / (weight + 2)),
        reason: 'ESTIMATE',
        count: k,
        won,
        low: Math.max(0, Math.floor((c - r) * 100)),
        high: Math.min(100, Math.ceil((c + r) * 100)),
      };
    },
  };
}

// Deliberately separate from workspace examples. No DB input and no write.
export function demoChance() {
  const d = {
    subject: 'Toan',
    analysis: { mode: 'ONLINE', grade: 11, fee: 0, days: [2, 4], duration: 90 },
    decision: { status: 'MATCHED', perSession: 380000, schedule: [{ start: 1170 }] },
  };
  const examples = Array.from({ length: 10 }, (_, i) => ({
    id: 'test-' + i,
    won: i < 7,
    details: { ...d, decision: { ...d.decision, perSession: 380000 + (i - 5) * 10000 } },
  }));
  return chanceModel(true, examples).estimate('target', d);
}
