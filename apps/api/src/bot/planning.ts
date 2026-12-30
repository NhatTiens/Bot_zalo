import { fields, uuid, invalid } from '../auth/security.ts';
import { integer } from '../tutor/rules.ts';
import { areaKey } from './vietnamese.ts';
import { conflict } from '../application/rules.ts';
export const HOME = '@home';
export type Point = { name: string; lat: number; lon: number };
export type Leg = {
  from: string;
  to: string;
  km: number;
  minutes: number;
  peak: number;
  observed: number[];
  updated: string;
};
export type RecordResult = { id: string; won: boolean };
export type Planning = { enabled: boolean; points: Point[]; legs: Leg[]; labels: RecordResult[] };
export function blankPlan(): Planning {
  return { enabled: false, points: [], legs: [], labels: [] };
}
export const key = (s: string) => (s === HOME ? s : areaKey(s));
export function zone(s: unknown) {
  if (s === HOME) return s;
  if (
    typeof s !== 'string' ||
    s.trim().length < 2 ||
    s.length > 48 ||
    !key(s) ||
    !/^[-., \p{L}\p{N}]+$/u.test(s) ||
    /\d{5}/.test(s)
  )
    throw invalid();
  return s.trim();
}
function num(n: unknown, min: number, max: number) {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) throw invalid();
  return n;
}
export function point(v: unknown) {
  const p = fields(v, ['name', 'lat', 'lon']);
  return { name: zone(p.name), lat: +num(p.lat, -85, 85).toFixed(3), lon: +num(p.lon, -180, 180).toFixed(3) };
}
export function pair(a: unknown, b: unknown) {
  const from = zone(a),
    to = zone(b);
  if (key(from) === key(to)) throw invalid();
  return { from, to };
}
function leg(v: unknown): Leg {
  const a = fields(v, ['from', 'to', 'km', 'minutes', 'peak', 'observed', 'updated']);
  if (
    !Array.isArray(a.observed) ||
    a.observed.length > 7 ||
    typeof a.updated !== 'string' ||
    !Number.isFinite(Date.parse(a.updated))
  )
    throw invalid();
  const minutes = integer(a.minutes, 1, 360);
  return {
    ...pair(a.from, a.to),
    km: Math.round(num(a.km, 0.1, 300) * 10) / 10,
    minutes,
    peak: integer(a.peak, 0, 360 - minutes),
    observed: a.observed.map((n) => integer(n, 1, 360)),
    updated: a.updated,
  };
}
const edge = (a: string, b: string) => JSON.stringify([key(a), key(b)]);
export function getLeg(s: Planning, a: string, b: string) {
  return s.legs.find((x) => edge(a, b) === edge(x.from, x.to));
}
export function travelMinutes(l: Leg) {
  const sorted = l.observed.slice().sort((a, b) => a - b);
  // Upper median deliberately keeps an even sample conservative.
  return Math.min(360, (sorted[Math.floor(sorted.length / 2)] ?? l.minutes) + l.peak);
}
function bounded<T>(v: unknown, max: number, read: (x: unknown) => T, identity: (x: T) => string) {
  if (!Array.isArray(v) || v.length > max) throw invalid();
  const rows = v.map(read);
  if (new Set(rows.map(identity)).size !== rows.length) throw invalid();
  return rows;
}
export function readPlan(v: unknown): Planning {
  const a = fields(v, ['enabled', 'points', 'legs', 'labels']);
  if (typeof a.enabled !== 'boolean') throw invalid();
  const points = bounded(a.points, 41, point, (p) => key(p.name));
  const legs = bounded(a.legs, 120, leg, (l) => edge(l.from, l.to));
  const labels = bounded(
    a.labels,
    500,
    (r) => {
      const b = fields(r, ['id', 'won']);
      if (typeof b.won !== 'boolean') throw invalid();
      return { id: uuid(b.id), won: b.won };
    },
    (x) => x.id
  );
  return { enabled: a.enabled, points, legs, labels };
}
export function guardVersion(raw: unknown, version: number) {
  if ((raw as { version?: unknown })?.version !== version) throw conflict('Planner changed');
}
export function updatePlan(
  original: Planning,
  raw: unknown,
  version: number,
  now: Date,
  validApplication = false
) {
  guardVersion(raw, version);
  const s = structuredClone(original);
  const input = (...keys: string[]) => fields(raw, ['action', 'version', ...keys]);
  switch ((raw as { action?: string }).action) {
    case 'learning': {
      const { enabled } = input('enabled');
      if (typeof enabled !== 'boolean') throw invalid();
      s.enabled = enabled;
      break;
    }
    case 'forget': {
      if (input('confirm').confirm !== true) throw invalid();
      s.enabled = false;
      s.labels = [];
      break;
    }
    case 'outcome': {
      const a = input('id', 'value', 'confirm'),
        id = uuid(a.id);
      if (
        !validApplication ||
        !s.enabled ||
        a.confirm !== true ||
        !['WON', 'LOST', 'UNDO'].includes(String(a.value)) ||
        typeof a.value !== 'string'
      )
        throw invalid();
      s.labels = s.labels.filter((b) => b.id !== id);
      if (a.value !== 'UNDO') s.labels.push({ id, won: a.value === 'WON' });
      break;
    }
    case 'point':
    case 'unpin': {
      const remove = (raw as { action: string }).action === 'unpin';
      const p = remove ? null : point(input('point', 'confirm').point);
      const name = p?.name ?? zone(input('name', 'confirm').name);
      if ((raw as { confirm?: unknown }).confirm !== true) throw invalid();
      const old = s.points.find((x) => key(x.name) === key(name));
      if (remove && !old) throw invalid();
      if (remove || (old && (old.lat !== p?.lat || old.lon !== p.lon)))
        s.legs = s.legs.filter((l) => key(l.from) !== key(name) && key(l.to) !== key(name));
      s.points = s.points.filter((x) => key(x.name) !== key(name));
      if (p) s.points.push(p);
      break;
    }
    case 'leg': {
      const a = input('from', 'to', 'km', 'minutes', 'peak', 'both');
      if (typeof a.both !== 'boolean') throw invalid();
      const { from, to } = pair(a.from, a.to);
      const save = (from: string, to: string) => {
        s.legs = s.legs.filter((l) => edge(from, to) !== edge(l.from, l.to));
        s.legs.push(
          leg({
            from,
            to,
            km: a.km,
            minutes: a.minutes,
            peak: a.peak,
            observed: [],
            updated: now.toISOString(),
          })
        );
      };
      save(from, to);
      if (a.both) save(to, from);
      break;
    }
    case 'measure': {
      const a = input('from', 'to', 'minutes'),
        l = getLeg(s, zone(a.from), zone(a.to));
      if (!l) throw invalid();
      l.observed = [...l.observed, integer(a.minutes, 1, 360 - l.peak)].slice(-7);
      l.updated = now.toISOString();
      break;
    }
    case 'remove': {
      const a = input('from', 'to'),
        l = getLeg(s, zone(a.from), zone(a.to));
      if (!l) throw invalid();
      s.legs = s.legs.filter((x) => x !== l);
      break;
    }
    default:
      throw invalid();
  }
  return readPlan(s);
}

// The earlier matcher uses a single conservative value in both directions.
export function profileZone(data: Planning, raw: unknown, version: number) {
  guardVersion(raw, version);
  const b = fields(raw, ['action', 'name', 'version', 'configVersion', 'confirm']);
  const name = zone(b.name);
  if (name === HOME || b.action !== 'sync' || b.confirm !== true) throw invalid();
  const a = getLeg(data, HOME, name),
    r = getLeg(data, name, HOME);
  if (!a || !r) throw invalid();
  const minutes = Math.max(travelMinutes(a), travelMinutes(r));
  if (minutes > 180) throw invalid();
  return { name, km: Math.max(a.km, r.km), minutes };
}
