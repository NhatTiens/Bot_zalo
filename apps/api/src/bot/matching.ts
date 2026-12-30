import {
  type Listing,
  type Calendar,
  type Config,
  evaluate,
  parseMessage,
  looksLikeListing,
} from './rules.ts';
import { areaKey } from './vietnamese.ts';
import { summarize } from './insights.ts';
import { commuteIndex } from './commute.ts';
import type { Preferences, Profile } from './preferences.ts';
import { requestHash } from '../foundation/contracts.ts';
import { indexDirectory, combined, centerKey, badges, emptyDirectory, type Directory } from './directory.ts';
type Source = { group: string; sender: string };
type Decision = ReturnType<typeof evaluate>;
type Plan = ReturnType<ReturnType<typeof commuteIndex>>;
const efficiency = (n: number | null, minutes: number | null) =>
  n !== null && minutes ? Math.floor((n * 60) / minutes) : null;

export function floorsFor(p: Profile, c: Listing) {
  const rates = p.rates.filter(
    (r) =>
      (r.subject === '*' || r.subject === c.subjects[0]) &&
      (!r.grade || r.grade === c.grade) &&
      (r.mode === '*' || r.mode === c.mode)
  );
  return {
    minSession: Math.max(p.minSession, ...rates.map((r) => r.minSession)),
    minHourly: Math.max(p.minHourly, ...rates.map((r) => r.minHourly)),
    minMonth: Math.max(p.minMonth, ...rates.map((r) => r.minMonth)),
    minNet: Math.max(p.minNet, ...rates.map((r) => r.minNet)),
    applied: rates.length,
  };
}
export function sourcePolicy(p: Preferences, s: Source, center: string) {
  const normalized = ' ' + areaKey(center) + ' ';
  let policy: 'BLOCK' | 'PREFER' | 'NORMAL' = 'NORMAL';
  for (const x of p.sources) {
    const matches =
      x.kind === 'GROUP'
        ? x.value === s.group
        : x.kind === 'SENDER'
          ? x.value === s.sender
          : normalized.includes(' ' + areaKey(x.value).replace(/^(?:trung tam(?: gia su)?|ttgs) /, '') + ' ');
    if (!matches) continue;
    if (x.policy === 'BLOCK') return 'BLOCK' as const;
    policy = 'PREFER';
  }
  return policy;
}
// The fee is an apportioned estimate for the initial period, never an accounting entry.
// A monthly quote has no implied session count. Do not invent net amounts when terms are uncertain.
function earnings(c: Listing, d: Decision, km: number | null, minutes: number | null, unitCost: number) {
  const reliable =
    c.fee !== null &&
    !c.issues.some((i) =>
      [
        'AMBIGUOUS_FEE',
        'PAY_ESTIMATE',
        'AMBIGUOUS_PAY_RANGE',
        'CONFLICTING_SCHEDULE',
        'MULTI_SUBJECT_TERMS',
      ].includes(i)
    );
  const gross = d.perSession,
    fee = reliable ? c.fee : null;
  const feeOn = (n: number) => Math.round(n * (fee! / 100));
  const placement = gross !== null && fee !== null ? feeOn(gross) : null;
  const travel = km === null ? null : Math.round(km * 2 * unitCost);
  const afterFee = gross === null || placement === null ? null : gross - placement;
  const net = afterFee === null || travel === null ? null : afterFee - travel;
  const netHourly = efficiency(net, c.duration && minutes !== null ? c.duration + 2 * minutes : null);
  const monthly = d.pay?.unit === 'MONTH' && fee !== null ? d.pay.amount - feeOn(d.pay.amount) : null;
  const count = d.schedule && c.count ? c.count * 4 : null;
  return {
    gross,
    placement,
    travel,
    afterFee,
    net,
    netHourly,
    monthly,
    count,
    net28: net !== null && count ? net * count : null,
  };
}
function checkProfile(
  c: Listing,
  cfg: Config,
  p: Preferences,
  profile: Profile,
  policy: ReturnType<typeof sourcePolicy>,
  plan: Plan,
  source: Source,
  cal: Calendar,
  from: string,
  now: Date
) {
  const floors = floorsFor(profile, c);
  const areas = profile.areas.length ? profile.areas : p.zones.map((x) => x.name);
  const effective: Config = {
    ...cfg,
    subjects: profile.subjects,
    grades: profile.grades,
    modes: profile.modes,
    areas,
    minSession: floors.minSession,
    minHourly: floors.minHourly,
    minMonth: floors.minMonth,
    maxFee: profile.maxFee,
  };
  const d = evaluate(c, effective, source, cal, from, now, plan.schedule);
  const reject = (r: string) => {
    if (!d.rejected.includes(r)) d.rejected.push(r);
  };
  const review = (r: string) => {
    if (!d.review.includes(r)) d.review.push(r);
  };
  if (policy === 'BLOCK') reject('CENTER_BLOCKED');
  if (plan.conflict) {
    d.rejected = d.rejected.filter((r) => r !== 'NO_FULL_SCHEDULE');
    d.review = d.review.filter((r) => r !== 'CALENDAR_INCOMPLETE_OR_CONFLICT');
    reject('COMMUTE_CONFLICT');
  }
  if (plan.uncertain) review('CLASS_LOCATION_UNKNOWN');
  const km = plan.zone === null ? 0 : (plan.zone?.km ?? null);
  const minutes = plan.zone === null ? 0 : (plan.zone?.minutes ?? null);
  if (c.mode === 'OFFLINE') {
    if (plan.zone) {
      d.review = d.review.filter((r) => r !== 'TRAVEL_REVIEW');
      if (profile.areas.length && !profile.areas.includes(plan.zone.name)) reject('AREA');
      if (profile.maxKm > 0 && plan.zone.km > profile.maxKm) reject('DISTANCE_LIMIT');
    } else {
      if (!profile.areas.length) d.rejected = d.rejected.filter((r) => r !== 'AREA');
      review('ZONE_UNKNOWN');
    }
  }
  const income = earnings(c, d, km, minutes, p.costKm);
  if (floors.minNet) {
    if (income.net === null) review('NET_UNKNOWN');
    else if (income.net < floors.minNet) reject('NET_LIMIT');
  }
  if (income.net !== null && income.net < 0) reject('NEGATIVE_NET');
  d.status = d.rejected.length ? 'REJECTED' : d.review.length ? 'REVIEW' : 'MATCHED';
  const analysis = summarize(c, d);
  const advanced = {
    profile: profile.name,
    policy,
    floors,
    km,
    minutes,
    transfer: plan.transfer,
    income,
    ranking: p.ranking,
  };
  return { decision: d, analysis, advanced };
}
type Quality = {
  decision: Decision;
  analysis: ReturnType<typeof summarize>;
  advanced?: ReturnType<typeof checkProfile>['advanced'];
};
const order = ['MATCHED', 'REVIEW', 'REJECTED'];
function numeric(a: number | null, b: number | null, desc = false) {
  if (a === null || b === null) return Number(a === null) - Number(b === null);
  return desc ? b - a : a - b;
}
export type OfferRank = {
  preferred: boolean;
  net: number | null;
  netHourly: number | null;
  monthly: number | null;
  km: number | null;
  fee: number | null;
};
export function compareOffers(x: OfferRank, y: OfferRank, ranking: Preferences['ranking']) {
  const preferred = Number(y.preferred) - Number(x.preferred);
  const pay =
    numeric(x.netHourly, y.netHourly, true) ||
    numeric(x.net, y.net, true) ||
    numeric(x.monthly, y.monthly, true);
  const near = numeric(x.km, y.km);
  const fee = numeric(x.fee, y.fee);
  return preferred || (ranking === 'NEAR' ? near : ranking === 'FEE' ? fee : pay) || pay || near || fee;
}
export function offerRank(x: NonNullable<Quality['advanced']>, fee: number | null): OfferRank {
  return {
    preferred: x.policy === 'PREFER',
    net: x.income.net,
    netHourly: x.income.netHourly,
    monthly: x.income.monthly,
    km: x.km,
    fee,
  };
}
export function compareMatches(a: Quality, b: Quality) {
  const status = order.indexOf(a.decision.status) - order.indexOf(b.decision.status);
  const score = b.analysis.score - a.analysis.score;
  const x = a.advanced,
    y = b.advanced;
  if (!x || !y) return status || score || b.decision.priority - a.decision.priority;
  return (
    status || score || compareOffers(offerRank(x, a.analysis.fee), offerRank(y, b.analysis.fee), x.ranking)
  );
}
import {scan,evidence} from './safety.ts';
// Ephemeral parser output, passed within one event, never accepted from request data.
export function prepareListings(message:string,group:string,screen:boolean) {
  const centers:string[]=[],flags:ReturnType<typeof scan>[]=[];
  const listings=parseMessage(message,group,centers,screen?lines=>flags.push(scan(lines)):undefined);
  return {listings,centers,flags};
}
export function matchMessage(
  cfg: Config,
  b: Source & { message: string },
  cal: Calendar,
  from: string,
  now: Date,
  personal = false,
  directory: Directory = emptyDirectory(),screen=false,prepared?:ReturnType<typeof prepareListings>
) {
  const lookup = indexDirectory(directory);
  const p = cfg.advanced?.enabled ? cfg.advanced : undefined;
  const planner = p ? commuteIndex(cal, p) : undefined;
  const {centers,flags,listings}=prepared??prepareListings(b.message,b.group,screen);
  let totalPosts = 0;
  const results = listings
    .flatMap((listing, index) => {
      if (personal && !looksLikeListing(listing)) return [];
      const post = ++totalPosts;
      const plan = planner?.(listing, from, now);
      const key = centerKey(centers[index] ?? '');
      const linked = lookup({ sourceGroup: b.group, sourceSender: b.sender, centerKey: key });
      const policy = combined(linked, p ? sourcePolicy(p, b, centers[index] ?? '') : 'NORMAL');
      const stamp = { ...(screen?{safety:evidence(listing,flags[index]??[])}:{}),centerKey: key, sources: badges(linked), sourcePolicy: policy };
      return (listing.subjects.length ? listing.subjects : [null]).map((subject) => {
        const c = subject ? { ...listing, subjects: [subject] } : listing;
        const identity = requestHash({ group: b.group, code: listing.code ?? listing.fingerprint, subject });
        if (!p || !plan) {
          const decision = evaluate(c, cfg, b, cal, from, now);
          if (policy === 'BLOCK') {
            decision.rejected.push('CENTER_BLOCKED');
            decision.status = 'REJECTED';
          }
          return {
            listing,
            ...stamp,
            subject,
            post,
            decision,
            analysis: summarize(listing, decision),
            identity,
            advanced: undefined,
          };
        }
        // When every profile rejects a class, explain it using the closest applicable subject, mode and grade.
        const mismatch = (x: Quality) =>
          x.decision.rejected.filter((r) => ['SUBJECT', 'MODE', 'GRADE'].includes(r)).length;
        const checks = p.profiles
          .filter((x) => x.enabled)
          .map((x) => checkProfile(c, cfg, p, x, policy, plan, b, cal, from, now))
          .sort(
            (a, b) =>
              order.indexOf(a.decision.status) - order.indexOf(b.decision.status) ||
              mismatch(a) - mismatch(b) ||
              compareMatches(a, b)
          );
        const best = checks[0]!;
        const advanced = {
          ...best.advanced,
          comparisons: checks.map((x) => ({
            name: x.advanced.profile,
            status: x.decision.status,
            score: x.analysis.score,
            reasons: [...x.decision.rejected, ...x.decision.review],
          })),
        };
        return {
          listing,
          ...stamp,
          subject,
          post,
          decision: best.decision,
          analysis: { ...best.analysis, version: 'G15.10' },
          identity,
          advanced,
        };
      });
    })
    .sort(
      (a, b) =>
        order.indexOf(a.decision.status) - order.indexOf(b.decision.status) ||
        Number(b.sources.some((x) => x.policy === 'PREFER')) -
          Number(a.sources.some((x) => x.policy === 'PREFER')) ||
        compareMatches(a, b) ||
        a.post - b.post
    );
  return { results, totalPosts };
}
