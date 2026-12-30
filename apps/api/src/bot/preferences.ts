// Optional JSON section in the existing versioned workspace configuration.
import { fields, invalid, uuid } from '../auth/security.ts';
import { clean, integer } from '../tutor/rules.ts';
import { areaKey } from './vietnamese.ts';

const bool = (v: unknown) => {
  if (typeof v !== 'boolean') throw invalid();
  return v;
};
function choice<T extends string>(v: unknown, options: readonly T[]): T {
  if (typeof v !== 'string' || !options.includes(v as T)) throw invalid();
  return v as T;
}
function list<T>(v: unknown, max: number, parse: (item: unknown) => T, identity: (item: T) => string = String) {
  if (!Array.isArray(v) || v.length > max) throw invalid();
  const values = v.map((item) => parse(item));
  if (new Set(values.map(identity)).size !== values.length) throw invalid();
  return values;
}
function label(v: unknown, max = 48) {
  const s = clean(v, max);
  if (!areaKey(s) || /[\u200B-\u200F\u202A-\u202E\u2066-\u2069<>]/.test(s)) throw invalid();
  return s;
}
const mode = (v: unknown) => choice(v, ['ONLINE', 'OFFLINE'] as const);
const amount = (v: unknown) => integer(v, 0, 1_000_000_000);
function distance(v: unknown) {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 300 || !Number.isInteger(v * 10))
    throw invalid();
  return v;
}
function floors(o: Record<string, unknown>) {
  return {
    minSession: amount(o.minSession),
    minHourly: amount(o.minHourly),
    minMonth: amount(o.minMonth),
    minNet: amount(o.minNet),
  };
}
const minimums = ['minSession', 'minHourly', 'minMonth', 'minNet'];
export function preferencesInput(raw: unknown, subjectNames: string[]) {
  const o = fields(raw, [
    'enabled',
    'ranking',
    'costKm',
    'rest',
    'zones',
    'routes',
    'places',
    'sources',
    'profiles',
  ]);
  const subject = (value: unknown) => choice(value, subjectNames);
  const zones = list(
    o.zones,
    40,
    (v) => {
      const z = fields(v, ['name', 'km', 'minutes']);
      return { name: label(z.name), km: distance(z.km), minutes: integer(z.minutes, 1, 180) };
    },
    (z) => areaKey(z.name)
  );
  const zone = (v: unknown) =>
    choice(
      v,
      zones.map((z) => z.name)
    );
  const routes = list(
    o.routes,
    80,
    (v) => {
      const r = fields(v, ['from', 'to', 'minutes']);
      return { from: zone(r.from), to: zone(r.to), minutes: integer(r.minutes, 1, 360) };
    },
    (r) => JSON.stringify([r.from, r.to].sort())
  );
  // null is a class taught online from home. An absent assignment is unknown.
  const places = list(
    o.places,
    300,
    (v) => {
      const p = fields(v, ['classId', 'zone']);
      return { classId: uuid(p.classId), zone: p.zone === null ? null : zone(p.zone) };
    },
    (p) => p.classId
  );
  const sources = list(
    o.sources,
    100,
    (v) => {
      const s = fields(v, ['kind', 'value', 'policy']);
      const kind = choice(s.kind, ['GROUP', 'SENDER', 'CENTER'] as const);
      const value = kind === 'CENTER' ? label(s.value, 70) : clean(s.value, 100);
      if (kind === 'CENTER' && (areaKey(value).length < 2 || !/[a-z]/.test(areaKey(value)))) throw invalid();
      return { kind, value, policy: choice(s.policy, ['PREFER', 'BLOCK'] as const) };
    },
    (s) => s.kind + '|' + (s.kind === 'CENTER' ? areaKey(s.value) : s.value)
  );
  const profiles = list(
    o.profiles,
    8,
    (v) => {
      const p = fields(v, [
        'name',
        'enabled',
        'subjects',
        'grades',
        'modes',
        'areas',
        'maxKm',
        'maxFee',
        'rates',
        ...minimums,
      ]);
      const subjects = list(p.subjects, 30, subject);
      const grades = list(p.grades, 12, (g) => integer(g, 1, 12));
      const modes = list(p.modes, 2, mode);
      const areas = list(p.areas, 40, zone);
      if (!subjects.length || !modes.length) throw invalid();
      const rates = list(
        p.rates,
        32,
        (v) => {
          const r = fields(v, ['subject', 'grade', 'mode', ...minimums]);
          const s = r.subject === '*' ? '*' : subject(r.subject);
          const g = integer(r.grade, 0, 12);
          const m = r.mode === '*' ? ('*' as const) : mode(r.mode);
          if (
            (s === '*' && !g && m === '*') ||
            (s !== '*' && !subjects.includes(s)) ||
            (g && grades.length && !grades.includes(g)) ||
            (m !== '*' && !modes.includes(m))
          )
            throw invalid();
          return { subject: s, grade: g, mode: m, ...floors(r) };
        },
        (r) => [r.subject, r.grade, r.mode].join('|')
      );
      return {
        name: label(p.name),
        enabled: bool(p.enabled),
        subjects,
        grades,
        modes,
        areas,
        maxKm: distance(p.maxKm),
        maxFee: integer(p.maxFee, 0, 100),
        ...floors(p),
        rates,
      };
    },
    (p) => p.name.toLocaleLowerCase('vi')
  );
  const enabled = bool(o.enabled);
  if (enabled && !profiles.some((p) => p.enabled)) throw invalid();
  return {
    enabled,
    ranking: choice(o.ranking, ['NET', 'NEAR', 'FEE'] as const),
    costKm: integer(o.costKm, 0, 100000),
    rest: integer(o.rest, 0, 180),
    zones,
    routes,
    places,
    sources,
    profiles,
  };
}
export type Preferences = ReturnType<typeof preferencesInput>;
export type Profile = Preferences['profiles'][number];
