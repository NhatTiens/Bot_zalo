import { fields, invalid, uuid } from '../auth/security.ts';
import { integer } from '../tutor/rules.ts';
import { addDays, absolute, blockers, type DatedSlot, type Slot } from '../calendar/rules.ts';
import { hourly, money } from '../finance/rules.ts';
import { type Terms } from '../application/rules.ts';
import type { Stored } from './quick.ts';
import type { Config, Calendar } from './rules.ts';
import { HOME, key, getLeg, travelMinutes, type Planning } from './planning.ts';

export function location(d: Stored) {
  const a = d.analysis;
  if (a?.mode === 'ONLINE') return HOME;
  if (a?.mode === 'OFFLINE' && a.area) return a.area;
  return undefined;
}
export function network(state: Planning, cfg: Config, gap: number) {
  const advanced = cfg.advanced?.enabled ? cfg.advanced : null;
  const zones = new Map(advanced?.zones.map((z) => [key(z.name), z]));
  const rest = advanced?.rest ?? 0;
  function home(from: string, to: string) {
    if (from === HOME && to === HOME) return { minutes: 0, km: 0, kind: 'ONLINE' };
    const leg = getLeg(state, from, to);
    if (leg)
      return { minutes: travelMinutes(leg), km: leg.km, kind: leg.observed.length ? 'MEASURED' : 'SAVED' };
    const z = zones.get(key(from === HOME ? to : from));
    return z ? { minutes: z.minutes, km: z.km, kind: 'PROFILE' } : null;
  }
  function trip(name: string | undefined) {
    if (!name) return null;
    const out = home(HOME, name),
      back = home(name, HOME);
    return out && back
      ? { out, back, minutes: out.minutes + back.minutes, km: Math.round((out.km + back.km) * 10) / 10 }
      : null;
  }
  function between(a: string | undefined, b: string | undefined) {
    if (!a || !b) return null;
    if (a === HOME || b === HOME) return home(a, b)?.minutes ?? null;
    const direct = getLeg(state, a, b);
    if (direct) return travelMinutes(direct);
    const route = advanced?.routes.find(
      (r) =>
        (key(r.from) === key(a) && key(r.to) === key(b)) || (key(r.from) === key(b) && key(r.to) === key(a))
    );
    if (route) return route.minutes;
    // Two classes in the same district need not be in the same building.
    const first = home(a, HOME),
      second = home(HOME, b);
    return first && second ? first.minutes + second.minutes : null;
  }
  function required(a: string | undefined, b: string | undefined) {
    const minutes = between(a, b);
    return Math.max(gap, rest + (minutes ?? 720));
  }
  return { trip, required, between, advanced, rest, gap };
}
type Network = ReturnType<typeof network>;
export function adjacent(net: Network, cal: Calendar, holds: Map<string, string | undefined>) {
  const places = new Map(net.advanced?.places.map((x) => [x.classId, x.zone ?? HOME]));
  const events = blockers(cal.events).map((e) => ({
    start: absolute(e.date, e.start),
    end: absolute(e.date, e.end),
    loc:
      e.kind === 'BUSY'
        ? HOME
        : e.kind === 'RESERVATION'
          ? holds.get(e.id)
          : e.classId
            ? places.get(e.classId)
            : undefined,
  }));
  const starts = events.slice().sort((a, b) => a.start - b.start),
    ends = events.sort((a, b) => a.end - b.end);
  function check(slot: DatedSlot, loc: string, prior: boolean) {
    const ordered = prior ? ends : starts,
      at = absolute(slot.date, prior ? slot.start : slot.end),
      k = prior ? 'end' : 'start';
    let l = 0,
      r = ordered.length;
    while (l < r) {
      const m = (l + r) >>> 1;
      if (ordered[m]![k] < at || (prior && ordered[m]![k] === at)) l = m + 1;
      else r = m;
    }
    let i = prior ? l - 1 : l;
    const x = ordered[i];
    if (!x) return true;
    const available = Math.abs(x[k] - at);
    for (; ordered[i]?.[k] === x[k]; i += prior ? -1 : 1) {
      const there = ordered[i]!.loc;
      if (available < (prior ? net.required(there, loc) : net.required(loc, there))) return false;
    }
    return true;
  }
  const missing = new Set(cal.missingDates);
  return (slots: DatedSlot[], loc: string) => {
    const travel = net.trip(loc);
    if (!travel) return false;
    const before = Math.max(net.gap, travel.out.minutes + net.rest),
      after = Math.max(net.gap, travel.back.minutes + net.rest);
    return slots.every(
      (slot) =>
        !(slot.start < before && missing.has(addDays(slot.date, -1))) &&
        !(1440 - slot.end < after && missing.has(addDays(slot.date, 1))) &&
        check(slot, loc, true) &&
        check(slot, loc, false)
    );
  };
}
export function limits(raw: unknown) {
  const a = fields(raw, [
    'action',
    'version',
    'ids',
    'objective',
    'maxClasses',
    'weekHours',
    'costKm',
    'target',
  ]);
  if (a.action !== 'optimize' || !Array.isArray(a.ids) || a.ids.length < 1 || a.ids.length > 12)
    throw invalid();
  const ids = a.ids.map((id) => uuid(id));
  if (new Set(ids).size !== ids.length) throw invalid();
  const objective = a.objective;
  if (objective !== 'NET' && objective !== 'EXPECTED' && objective !== 'TIME') throw invalid();
  return {
    ids,
    objective,
    maxClasses: integer(a.maxClasses, 1, 12),
    weekHours: integer(a.weekHours, 1, 168),
    costKm: integer(a.costKm, 0, 100000),
    target: integer(a.target, objective === 'TIME' ? 1 : 0, 1000000000),
  };
}
export type Limits = ReturnType<typeof limits>;
type Travel = NonNullable<ReturnType<Network['trip']>>;
export function projection(terms: Terms, route: Travel, costKm: number, percent: number | null) {
  const sessions = terms.schedule.length * 4;
  let sum = 0n,
    teach = 0;
  for (const s of terms.schedule) {
    const minutes = s.end - s.start;
    sum += terms.unit === 'HOUR' ? hourly(BigInt(terms.priceVnd), minutes) : BigInt(terms.priceVnd);
    teach += minutes;
  }
  const gross = money(sum * 4n);
  const fee = money((sum * 4n * BigInt(terms.feePercent) + 50n) / 100n);
  const travel = Math.round(route.km * sessions * costKm);
  const net = gross - fee - travel;
  if (!Number.isSafeInteger(net) || Math.abs(net) > 100000000000) throw invalid();
  const weekMinutes = teach + route.minutes * terms.schedule.length;
  return {
    gross,
    fee,
    travel,
    net,
    weekMinutes,
    teach,
    sessions,
    expected: percent === null ? null : Math.round((net * percent) / 100),
    hourly: Math.floor((net * 60) / (weekMinutes * 4)),
  };
}
export type Candidate = {
  id: string;
  offer: string;
  identity: string;
  post: string;
  loc: string;
  slots: DatedSlot[];
  schedule: Slot[];
  route: Travel;
} & ReturnType<typeof projection>;
function pairIssue(a: Candidate, b: Candidate, net: Network) {
  if (a.identity === b.identity || a.post === b.post) return 'ALTERNATIVE';
  // All 28 days, including the last occurrence and consecutive dates across midnight.
  for (const x of a.slots)
    for (const y of b.slots) {
      const p = absolute(x.date, x.start),
        q = absolute(y.date, y.start);
      if (Math.abs(p - q) > 2880) continue;
      const first = p <= q,
        free = first ? q - absolute(x.date, x.end) : p - absolute(y.date, y.end);
      if (free < net.gap) return 'OVERLAP';
      if (free < (first ? net.required(a.loc, b.loc) : net.required(b.loc, a.loc))) return 'TRANSFER';
    }
  return null;
}
export function optimize(items: Candidate[], rules: Limits, net: Network) {
  if (items.length > 12 || new Set(items.map((i) => i.id)).size !== items.length) throw invalid();
  const links = items.map((x, i) => items.map((y, j) => (i === j ? null : pairIssue(x, y, net))));
  const allowed = items.map((x) => x.net > 0 && (rules.objective !== 'EXPECTED' || x.expected !== null));
  function evaluate(set: number[]) {
    const rows = set.map((i) => items[i]!);
    const total = (f: (x: Candidate) => number) => rows.reduce((s, x) => s + f(x), 0);
    return {
      ids: rows.map((x) => x.id),
      gross: total((x) => x.gross),
      net: total((x) => x.net),
      fee: total((x) => x.fee),
      travel: total((x) => x.travel),
      expected: rows.every((x) => x.expected !== null) ? total((x) => x.expected!) : null,
      weekMinutes: total((x) => x.weekMinutes),
      teach: total((x) => x.teach),
      sessions: total((x) => x.sessions),
    };
  }
  type Sum = ReturnType<typeof evaluate>;
  const score = (p: Sum) => (rules.objective === 'EXPECTED' ? (p.expected ?? 0) : p.net);
  function better(a: Sum, b: Sum) {
    if (rules.objective === 'TIME') {
      const goal = a.net >= rules.target;
      if (goal !== b.net >= rules.target) return goal;
      if (goal && a.weekMinutes !== b.weekMinutes) return a.weekMinutes < b.weekMinutes;
    }
    if (score(a) !== score(b)) return score(a) > score(b);
    return a.weekMinutes !== b.weekMinutes ? a.weekMinutes < b.weekMinutes : a.net > b.net;
  }
  let best = evaluate([]),
    tested = 0;
  // Exact bounded search. Feasibility is monotone under these conservative round-trip costs.
  function search(start: number, set: number[], minutes: number) {
    const value = evaluate(set);
    tested++;
    if (better(value, best)) best = value;
    if (set.length >= rules.maxClasses) return;
    for (let i = start; i < items.length; i++) {
      const t = minutes + items[i]!.weekMinutes;
      if (!allowed[i] || t > rules.weekHours * 60 || set.some((j) => links[i]![j])) continue;
      search(i + 1, [...set, i], t);
    }
  }
  search(0, [], 0);
  const chosen = items.map((x, i) => (best.ids.includes(x.id) ? i : -1)).filter((i) => i >= 0);
  const omissions = items.flatMap((x, i) => {
    if (chosen.includes(i)) return [];
    const j = chosen.find((j) => links[i]![j]);
    const reason =
      x.net <= 0
        ? 'UNPROFITABLE'
        : !allowed[i]
          ? 'NO_FORECAST'
          : j !== undefined
            ? links[i]![j]!
            : best.weekMinutes + x.weekMinutes > rules.weekHours * 60
              ? 'TIME_LIMIT'
              : chosen.length >= rules.maxClasses
                ? 'CLASS_LIMIT'
                : 'LOWER_VALUE';
    return [{ id: x.id, reason, other: j !== undefined ? items[j]!.offer : null }];
  });
  return {
    ...best,
    tested,
    omissions,
    reached: rules.objective === 'TIME' ? best.net >= rules.target : null,
  };
}

// A new measurement may tighten a saved filter. It cannot make an old rejection eligible.
export function allowedTrip(d: Stored, net: Network, terms: Terms, trip: Travel, cost: number) {
  const p = net.advanced;
  if (!p) return true;
  const max = p.profiles.find((x) => x.name === d.advanced?.profile)?.maxKm;
  if (max && Math.max(trip.out.km, trip.back.km) > max) return false;
  const floor = d.advanced?.floors?.minNet ?? 0;
  const projected = projection(terms, trip, Math.max(cost, p.costKm), null);
  return projected.net >= floor * projected.sessions;
}
