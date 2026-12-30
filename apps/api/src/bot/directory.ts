import { randomUUID } from 'node:crypto';
import { fields, invalid, uuid, text } from '../auth/security.ts';
import { requestHash, ContractError } from '../foundation/contracts.ts';
import { areaKey } from './vietnamese.ts';

export type Policy = 'NORMAL' | 'PREFER' | 'BLOCK';
export type Kind = 'CENTER' | 'GROUP' | 'SENDER';
export type Entry = {
  id: string;
  name: string;
  kind: Kind;
  stars: number;
  policy: Policy;
  aliases: string[];
  note: string;
  keys: string[];
};
export type Directory = { version: number; entries: Entry[] };
export type Origin = { sourceGroup?: string; sourceSender?: string; centerKey?: string | null };
export const emptyDirectory = (): Directory => ({ version: 1, entries: [] });
export const clash = () => new ContractError(409, 'SOURCE_CHANGED', 'Reload source book');
const digest = (s: string) => /^[a-f0-9]{64}$/.test(s);
function clean(x: unknown, max: number, empty = false) {
  const s = text(x, empty ? 0 : 2, max)
    .normalize('NFC')
    .trim();
  if (
    (!empty && !s) ||
    /[^\p{L}\p{M}\p{N} .,()&+!?'/-]/u.test(s) ||
    s.replace(/\D/g, '').length >= 7 ||
    /https?|www\./i.test(s)
  )
    throw invalid();
  return s;
}
export function centerKey(label: string) {
  const normalized = areaKey(label).replace(/^(?:(?:trung tam(?: gia su)?|ttgs|nguon|tt) )/, '');
  return normalized.length >= 2 &&
    normalized.length <= 100 &&
    /[a-z]/.test(normalized) &&
    normalized.replace(/\D/g, '').length < 7
    ? requestHash({ center: normalized })
    : null;
}
function originKey(kind: Kind, d: Origin) {
  const v = kind === 'GROUP' ? d.sourceGroup : d.sourceSender;
  if (kind === 'CENTER') return d.centerKey && digest(d.centerKey) ? d.centerKey : null;
  return v ? requestHash({ kind, v }) : null;
}
function parse(raw: unknown): Entry {
  const { id, kind, name, stars, policy, aliases, note, keys } = fields(raw, [
    'id',
    'kind',
    'name',
    'stars',
    'policy',
    'aliases',
    'note',
    'keys',
  ]);
  if (kind !== 'GROUP' && kind !== 'SENDER' && kind !== 'CENTER') throw invalid();
  if (policy !== 'NORMAL' && policy !== 'BLOCK' && policy !== 'PREFER') throw invalid();
  if (typeof stars !== 'number' || !Number.isInteger(stars) || stars < 0 || stars > 5) throw invalid();
  if (
    !Array.isArray(keys) ||
    !keys.length ||
    keys.length > 6 ||
    keys.some((k) => typeof k !== 'string' || !digest(k)) ||
    new Set(keys).size !== keys.length
  )
    throw invalid();
  if (
    !Array.isArray(aliases) ||
    aliases.length > 5 ||
    keys.length !== aliases.length + 1 ||
    (kind !== 'CENTER' && aliases.length)
  )
    throw invalid();
  const result = {
    id: uuid(id),
    kind,
    name: clean(name, 60),
    stars,
    policy,
    aliases: aliases.map((x) => clean(x, 60)),
    note: clean(note, 160, true),
    keys,
  } as Entry;
  if (!centerKey(result.name)) throw invalid();
  if (kind === 'CENTER' && [result.name, ...result.aliases].some((a, i) => centerKey(a) !== keys[i]))
    throw invalid();
  return result;
}
export function readDirectory(row: { version: number; entries: unknown } | null): Directory {
  if (!row) return emptyDirectory();
  if (
    !Array.isArray(row.entries) ||
    row.entries.length > 100 ||
    !Number.isSafeInteger(row.version) ||
    row.version < 1
  )
    throw invalid();
  const entries = row.entries.map(parse);
  const keys = entries.flatMap((e) => e.keys);
  if (new Set(keys).size !== keys.length || new Set(entries.map((x) => x.id)).size !== entries.length)
    throw clash();
  return { version: row.version, entries };
}
export function changeDirectory(d: Directory, raw: unknown, link?: Origin): Directory {
  const b = fields(
    raw,
    ['action', 'version'],
    ['id', 'name', 'kind', 'stars', 'policy', 'note', 'aliases', 'decisionId', 'confirm']
  );
  if (b.version !== d.version) throw clash();
  const id = b.id === undefined ? randomUUID() : uuid(b.id),
    old = d.entries.find((e) => e.id === id);
  if (b.id !== undefined && !old) throw clash();
  const other = d.entries.filter((e) => e.id !== id);
  if (b.action === 'delete') {
    fields(raw, ['action', 'id', 'version', 'confirm']);
    if (!old || b.confirm !== true) throw invalid();
    return { version: d.version + 1, entries: other };
  }
  fields(
    raw,
    ['action', 'version', 'kind', 'name', 'stars', 'policy', 'aliases', 'note'],
    ['id', 'decisionId']
  );
  if (
    b.action !== 'save' ||
    (old && old.kind !== b.kind) ||
    !Array.isArray(b.aliases) ||
    b.aliases.length > 5
  )
    throw invalid();
  let keys;
  if (b.kind === 'CENTER') {
    if (b.decisionId !== undefined) throw invalid();
    keys = [b.name, ...b.aliases].map((x) => centerKey(clean(x, 60)));
  } else if (old) {
    if (b.decisionId !== undefined) throw invalid();
    keys = old.keys;
  } else {
    if (!link || (b.kind !== 'SENDER' && b.kind !== 'GROUP')) throw invalid();
    uuid(b.decisionId);
    keys = [originKey(b.kind, link)];
  }
  return readDirectory({
    version: d.version + 1,
    entries: [
      {
        id,
        name: b.name,
        policy: b.policy,
        kind: b.kind,
        aliases: b.aliases,
        stars: b.stars,
        note: b.note,
        keys,
      },
      ...other,
    ],
  });
}
export function indexDirectory(book: Directory) {
  const byKey = new Map(book.entries.flatMap((x) => x.keys.map((k) => [k, x] as const)));
  return (src: Origin) => {
    const all: Entry[] = [];
    for (const kind of ['CENTER', 'GROUP', 'SENDER'] as const) {
      const k = originKey(kind, src),
        e = k && byKey.get(k);
      if (e && e.kind === kind) all.push(e);
    }
    return all;
  };
}
export function combined(entries: Entry[], base: Policy = 'NORMAL'): Policy {
  const policies = [base, ...entries.map((e) => e.policy)];
  return policies.includes('BLOCK') ? 'BLOCK' : policies.includes('PREFER') ? 'PREFER' : 'NORMAL';
}
export function badges(entries: Entry[]) {
  return entries.map(({ name, kind, stars, policy }) => ({ name, kind, stars, policy }));
}
export function overview(book: Directory, rows: (Origin & { status: string; count: number })[]) {
  const stats = new Map(book.entries.map((x) => [x.id, { total: 0, matched: 0, review: 0, rejected: 0 }]));
  const lookup = indexDirectory(book);
  for (const r of rows)
    for (const e of lookup(r)) {
      const s = stats.get(e.id)!;
      s.total += r.count;
      if (r.status === 'MATCHED') s.matched += r.count;
      if (r.status === 'REJECTED') s.rejected += r.count;
      if (r.status === 'REVIEW') s.review += r.count;
    }
  return {
    version: book.version,
    entries: book.entries.map(({ keys, ...e }) => ({ ...e, stats: stats.get(e.id) })),
  };
}
