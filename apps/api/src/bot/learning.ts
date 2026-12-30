import { fields, invalid, uuid } from '../auth/security.ts';
import { ContractError } from '../foundation/contracts.ts';

export type Vote = { id: string; choice: 'LIKE' | 'SKIP' };
export type Memory = { version: number; enabled: boolean; votes: Vote[] };
export const emptyMemory = (): Memory => ({ version: 1, enabled: false, votes: [] });
export const MAX_EXAMPLES = 200;
export function readMemory(row: { version: number; enabled: boolean; votes: unknown } | null): Memory {
  if (!row) return emptyMemory();
  const { version, enabled, votes } = row;
  if (!Array.isArray(votes) || votes.length > MAX_EXAMPLES) throw invalid();
  const items: Vote[] = votes.map((x) => {
    const { id, choice } = fields(x, ['id', 'choice']);
    if (choice !== 'LIKE' && choice !== 'SKIP') throw invalid();
    return { id: uuid(id), choice };
  });
  if (new Set(items.map((x) => x.id)).size !== items.length) throw invalid();
  return { version, enabled, votes: items };
}
export function stats(m: Memory) {
  const liked = m.votes.filter((x) => x.choice === 'LIKE').length;
  return {
    version: m.version,
    enabled: m.enabled,
    count: m.votes.length,
    liked,
    skipped: m.votes.length - liked,
    limit: MAX_EXAMPLES,
  };
}
export function updateMemory(m: Memory, raw: unknown, mobile = false) {
  const b = fields(raw, ['action', 'version'], ['id', 'choice', 'confirm', 'enabled']);
  if (!Number.isSafeInteger(b.version)) throw invalid();
  if (b.version !== m.version) throw new ContractError(409, 'LEARNING_CHANGED', 'Reload preferences');
  const version = m.version + 1;
  if (!mobile && b.action === 'toggle') {
    fields(raw, ['action', 'version', 'enabled']);
    if (typeof b.enabled !== 'boolean') throw invalid();
    return { ...m, version, enabled: b.enabled };
  }
  if (!mobile && b.action === 'clear') {
    fields(raw, ['action', 'version', 'confirm']);
    if (b.confirm !== true) throw invalid();
    return { version, enabled: false, votes: [] as Vote[] };
  }
  if (b.action !== 'feedback') throw invalid();
  fields(raw, ['action', 'version', 'id', 'choice']);
  if (!m.enabled) throw new ContractError(403, 'LEARNING_DISABLED', 'Learning is off');
  const id = uuid(b.id),
    choice = b.choice;
  if (choice !== 'LIKE' && choice !== 'SKIP' && choice !== 'UNDO') throw invalid();
  const votes = m.votes.filter((x) => x.id !== id);
  if (choice !== 'UNDO') votes.unshift({ id, choice });
  return { version, enabled: true, votes: votes.slice(0, MAX_EXAMPLES) };
}

// No raw input, identity, source, profile names, address or protected traits.
// Missing features contribute zero similarity, never a match for another null.
type Numeric = number | null;
type Features = {
  subject: string;
  grade: Numeric;
  mode: string | null;
  pay: Numeric;
  fee: Numeric;
  days: number[];
  hour: Numeric;
  duration: Numeric;
};
const valid = (x: unknown, min: number, max: number): Numeric =>
  typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max ? x : null;
const known = [
  'Toan',
  'Ly',
  'Hoa',
  'Sinh',
  'Van',
  'Anh',
  'Su',
  'Dia',
  'Tin',
  'Cpp',
  'SQL',
  'Python',
  'DSA',
  'PLC',
];
export function features(raw: unknown): Features | null {
  const d = raw as {
    subject?: string;
    analysis?: {
      grade?: number;
      blocked?: boolean;
      mode?: string;
      duration?: number;
      fee?: number;
      days?: unknown;
    };
    decision?: {
      status?: string;
      rejected?: string[];
      review?: string[];
      perSession?: number;
      schedule?: { start: number }[];
    };
  };
  const a = d?.analysis,
    c = d?.decision;
  if (
    !d?.subject ||
    !known.includes(d.subject) ||
    !a ||
    a.blocked ||
    !c ||
    !['MATCHED', 'REVIEW'].includes(c.status ?? '') ||
    c.rejected?.length ||
    c.review?.some((x) =>
      [
        'CHECK_INTENT',
        'SPELLING_REVIEW',
        'MULTI_SUBJECT_TERMS',
        'AMBIGUOUS_FEE',
        'AMBIGUOUS_PAY_RANGE',
        'PAY_ESTIMATE',
      ].includes(x)
    )
  )
    return null;
  const days = Array.isArray(a.days)
    ? a.days.filter((k) => Number.isInteger(k) && k >= 1 && k <= 7).slice(0, 7)
    : [];
  return {
    subject: d.subject,
    mode: a.mode === 'ONLINE' || a.mode === 'OFFLINE' ? a.mode : null,
    grade: valid(a.grade, 1, 12),
    fee: valid(a.fee, 0, 100),
    pay: valid(c.perSession, 1000, 1e9),
    duration: valid(a.duration, 15, 360),
    hour: valid(c.schedule?.[0]?.start, 0, 1439),
    days: [...new Set<number>(days)],
  };
}
type Example = { id: string; choice: Vote['choice']; input: Features };
function affinity(a: Features, b: Features) {
  const near = (x: Numeric, y: Numeric, width: number) =>
    x === null || y === null ? 0 : Math.max(0, 1 - Math.abs(x - y) / width);
  const cap = Math.max(100000, a.pay ?? 0, b.pay ?? 0);
  const union = new Set([...a.days, ...b.days]);
  const by = {
    subject: a.subject === b.subject ? 25 : 0,
    mode: a.mode && a.mode === b.mode ? 16 : 0,
    grade: 12 * near(a.grade, b.grade, 4),
    pay: 18 * near(a.pay, b.pay, cap * 0.6),
    fee: 10 * near(a.fee, b.fee, 40),
    schedule:
      8 * near(a.hour, b.hour, 240) +
      5 * near(a.duration, b.duration, 120) +
      (6 * a.days.filter((k) => b.days.includes(k)).length) / Math.max(1, union.size),
  };
  return { by, value: Object.values(by).reduce((s, n) => s + n, 0) / 100 };
}
// Local instance-based learning. At most 9 neighbors, similarity weighted,
// with two neutral prior observations to limit swings on small samples.
export function buildModel(memory: Memory, rows: { id: string; details: unknown }[]) {
  const labels = new Map(memory.votes.map((x) => [x.id, x.choice]));
  const training: Example[] = [];
  // Query order is unspecified. Break equal similarities by the last feedback,
  // counting an ID only once even if the data source returns it twice.
  const history = new Map(rows.map((row) => [row.id, row.details]));
  if (memory.enabled)
    for (const [id, choice] of labels) {
      const input = features(history.get(id));
      if (input) training.push({ id, choice, input });
    }
  return (details: unknown, id?: string) => {
    const input = features(details);
    if (!memory.enabled || !input) return null;
    const top = training
      .filter((row) => row.id !== id)
      .map((row) => ({ ...affinity(input, row.input), like: row.choice === 'LIKE' }))
      .filter((x) => x.value >= 0.55)
      .sort((x, y) => y.value - x.value)
      .slice(0, 9);
    const count = top.length,
      liked = top.filter((x) => x.like).length;
    let total = 2,
      positive = 1;
    const factors: Record<string, number> = {};
    for (const t of top) {
      const w = t.value ** 3;
      total += w;
      if (t.like) positive += w;
      for (const [k, v] of Object.entries(t.by)) factors[k] = (factors[k] ?? 0) + w * v;
    }
    const score = count < 3 ? null : Math.round((positive * 100) / total);
    const similar = Object.keys(factors)
      .filter((k) => factors[k]! > 0)
      .sort((a, b) => factors[b]! - factors[a]!)
      .slice(0, 3);
    return {
      score,
      count,
      liked,
      similar,
      choice: id ? (labels.get(id) ?? null) : null,
      version: memory.version,
    };
  };
}
