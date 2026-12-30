import { absolute, blockers, weekday, addDays, type Event, type DatedSlot } from '../calendar/rules.ts';
import { propose, type Calendar, type Listing } from './rules.ts';
import { areaKey, areaLabel, areaMatches } from './vietnamese.ts';
import type { Preferences } from './preferences.ts';

type Zone = Preferences['zones'][number];
type Edge = { at: number; zone: Zone | null | undefined };
type Transfer = {
  date: string;
  direction: 'BEFORE' | 'AFTER';
  available: number;
  required: number;
  minutes: number | null;
  method: 'HOME' | 'DIRECT' | 'VIA_HOME' | 'UNKNOWN';
};

export function destination(c: Listing, p: Preferences) {
  if (c.mode === 'ONLINE') return null;
  if (c.mode !== 'OFFLINE' || !c.area) return undefined;
  const districts = new Set([...areaKey(c.area).matchAll(/\bquan (\d+)\b/g)].map((m) => m[1]));
  if (districts.size > 1) return undefined;
  const found = p.zones.filter((z) => areaMatches(c.area!, z.name));
  // A city fallback must not mask a more precise district or several possible destinations.
  if (districts.size && !found.some((z) => areaLabel(z.name) === areaLabel(c.area))) return undefined;
  const specific = new Set(
    found
      .map((z) => areaLabel(z.name))
      .filter(
        (x) =>
          x && !['TP.HCM', 'Hà Nội', 'Bình Dương', 'Đồng Nai', 'Đà Nẵng', 'Hải Phòng', 'Cần Thơ'].includes(x)
      )
  );
  if (specific.size > 1) return undefined;
  const exact = found.filter((z) => areaLabel(z.name) === areaLabel(c.area));
  const candidates = exact.length ? exact : found;
  if (candidates.length === 1) return candidates[0];
  const longest = candidates.sort((a, b) => areaKey(b.name).length - areaKey(a.name).length)[0];
  return longest && candidates.every((z) => areaMatches(longest.name, z.name)) ? longest : undefined;
}
function boundary(edges: Edge[], at: number, prior: boolean) {
  let lo = 0,
    hi = edges.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (edges[mid]!.at < at || (prior && edges[mid]!.at === at)) lo = mid + 1;
    else hi = mid;
  }
  const pos = prior ? lo - 1 : lo;
  const first = edges[pos];
  if (!first) return [];
  const result = [first];
  const step = prior ? -1 : 1;
  for (let i = pos + step; edges[i]?.at === first.at; i += step) result.push(edges[i]!);
  return result;
}
export function commuteIndex(cal: Calendar, p: Preferences) {
  const zones = new Map(p.zones.map((z) => [z.name, z]));
  const places = new Map(p.places.map((x) => [x.classId, x.zone === null ? null : zones.get(x.zone)]));
  const location = (e: Event) => (e.kind === 'BUSY' ? null : e.classId ? places.get(e.classId) : undefined);
  const events = blockers(cal.events);
  const edges = (key: 'start' | 'end') =>
    events.map((e) => ({ at: absolute(e.date, e[key]), zone: location(e) })).sort((a, b) => a.at - b.at);
  const ends = edges('end'),
    starts = edges('start');
  const routeKey = (a: string, b: string) => JSON.stringify([a, b].sort());
  const routes = new Map(p.routes.map((x) => [routeKey(x.from, x.to), x.minutes]));
  const missing = new Set(cal.missingDates);
  return (c: Listing, from: string, now: Date) => {
    const zone = destination(c, p);
    const transfers = (s: DatedSlot) => {
      const result: Transfer[] = [];
      const start = absolute(s.date, s.start),
        end = absolute(s.date, s.end);
      const check = (e: Edge, before: boolean) => {
        const available = before ? start - e.at : e.at - end;
        if (available > 360 + p.rest) return;
        let minutes: number | null = null,
          method: Transfer['method'] = 'UNKNOWN';
        if (zone !== undefined && e.zone !== undefined) {
          if (!zone || !e.zone) {
            minutes = zone?.minutes ?? e.zone?.minutes ?? 0;
            method = 'HOME';
          } else {
            const direct = routes.get(routeKey(zone.name, e.zone.name));
            minutes = direct ?? zone.minutes + e.zone.minutes;
            method = direct === undefined ? 'VIA_HOME' : 'DIRECT';
          }
        }
        // Unknown places only affect a nearby transition. Never guess that travel is zero.
        const required = Math.max(cal.gap, p.rest + (minutes ?? 0));
        if (
          minutes === null &&
          available >= Math.max(cal.gap, p.rest + 180 + (zone?.minutes ?? (zone === null ? 0 : 180)))
        )
          return;
        if (minutes === 0 && required <= cal.gap) return;
        result.push({
          date: s.date,
          direction: before ? 'BEFORE' : 'AFTER',
          available,
          required,
          minutes,
          method,
        });
      };
      for (const e of boundary(ends, start, true)) check(e, true);
      for (const e of boundary(starts, end, false)) check(e, false);
      const border = Math.max(cal.gap, p.rest + 180 + (zone?.minutes ?? (zone === null ? 0 : 180)));
      if (
        (s.start < border && missing.has(addDays(s.date, -1))) ||
        (1440 - s.end < border && missing.has(addDays(s.date, 1)))
      ) {
        result.push({
          date: s.date,
          direction: s.start < border ? 'BEFORE' : 'AFTER',
          available: 0,
          required: 0,
          minutes: null,
          method: 'UNKNOWN',
        });
      }
      return result;
    };
    const base = propose(c, cal, from, now);
    let schedule = base;
    let conflict: Transfer | null = null,
      closest: Transfer | null = null,
      uncertain = false;
    if (base) {
      const extra = { ...cal, gap: Math.max(cal.gap, p.rest) };
      const allowed = (s: DatedSlot, strict: boolean) => {
        const items = transfers(s);
        const no = items.find((t) => t.available < t.required);
        if (no) {
          conflict ??= no;
          return false;
        }
        return !strict || items.every((t) => t.minutes !== null);
      };
      schedule =
        propose(c, extra, from, now, (s) => allowed(s, true)) ??
        propose(c, extra, from, now, (s) => allowed(s, false));
      if (schedule) {
        for (let day = 0; day < 28; day++) {
          const date = addDays(from, day);
          const slot = schedule.find((x) => x.weekday === weekday(date));
          if (!slot) continue;
          for (const t of transfers({ ...slot, date })) {
            if (t.minutes === null) uncertain = true;
            if (
              !closest ||
              t.minutes === null ||
              (closest.minutes !== null && t.available - t.required < closest.available - closest.required)
            )
              closest = t;
          }
        }
      }
    }
    return {
      zone,
      schedule,
      conflict: !!base && !schedule,
      uncertain,
      transfer: schedule ? closest : conflict,
    };
  };
}
