import { requestHash } from '../foundation/contracts.ts';
import { areaKey, areaLabel } from './vietnamese.ts';
import type { Listing, evaluate } from './rules.ts';
type Decision = ReturnType<typeof evaluate>;

// Criteria are transparent, not trained probabilities. Only the decision opens a gate.
const weights = [
  [
    'class',
    20,
    [
      'CHECK_INTENT',
      'SPELLING_REVIEW',
      'MISSING_CODE',
      'SUBJECT',
      'MISSING_SUBJECT',
      'GRADE',
      'GRADE_UNKNOWN',
      'AMBIGUOUS_GRADE',
      'PROFILE_SUBJECTS_MISSING',
      'MULTI_SUBJECT_TERMS',
    ],
  ],
  [
    'profile',
    15,
    ['ROLE', 'GENDER', 'EXPERIENCE', 'REVIEW_REQUIREMENT', 'PROFILE_GENDER_MISSING', 'PROFILE_ROLE_MISSING'],
  ],
  [
    'place',
    10,
    [
      'MODE',
      'REVIEW_MODE',
      'MISSING_MODE',
      'AREA',
      'AREA_UNKNOWN',
      'TRAVEL_REVIEW',
      'ZONE_UNKNOWN',
      'DISTANCE_LIMIT',
    ],
  ],
  [
    'time',
    25,
    [
      'MISSING_TIME',
      'MISSING_COUNT',
      'MISSING_DURATION',
      'MISSING_SCHEDULE',
      'AMBIGUOUS_TIME',
      'INVALID_TIME',
      'NO_FULL_SCHEDULE',
      'CALENDAR_INCOMPLETE_OR_CONFLICT',
      'CONFLICTING_SCHEDULE',
      'PROPOSED_SCHEDULE',
      'CHECK_SCHEDULE',
      'COMMUTE_CONFLICT',
      'CLASS_LOCATION_UNKNOWN',
    ],
  ],
  [
    'pay',
    20,
    [
      'PAY_LIMIT',
      'NET_UNKNOWN',
      'NET_LIMIT',
      'NEGATIVE_NET',
      'MISSING_PAY',
      'MIN_MONTH',
      'MONTH_NOT_COMPARABLE',
      'AMBIGUOUS_PAY_RANGE',
      'PAY_AMBIGUOUS',
      'PAY_NOT_COMPARABLE',
      'PAY_ESTIMATE',
    ],
  ],
  ['fee', 10, ['FEE_LIMIT', 'FEE_ASSUMED', 'AMBIGUOUS_FEE']],
] as const;
export function summarize(c: Listing, d: Decision) {
  const reasons = new Set([...d.rejected, ...d.review]);
  const blocked = [
    'CLOSED_LISTING',
    'CENTER_BLOCKED',
    'STOPPED',
    'GROUP_NOT_ALLOWED',
    'SENDER_NOT_ALLOWED',
  ].some((r) => reasons.has(r));
  const criteria = weights.map(([key, points, codes]) => ({
    key,
    points,
    ok: !codes.some((r) => reasons.has(r)),
  }));
  const score = blocked ? 0 : criteria.reduce((sum, item) => sum + (item.ok ? item.points : 0), 0);
  return {
    version: 'G15.9',
    score,
    insight: c.insight,
    blocked,
    criteria,
    grade: c.grade,
    mode: c.mode,
    area: areaLabel(c.area),
    roles: c.roles,
    denied: c.denied,
    gender: c.gender,
    excludedGender: c.excludedGender,
    experience: c.experience,
    years: c.years,
    count: c.count,
    duration: c.duration,
    days: c.days,
    fee: c.fee,
  };
}

// Only complete coded classes can be recognized across groups. Same codes with
// different terms must remain distinct. A content digest isolates unclear cases.
export function personalIdentity(c: Listing, subject: string | null) {
  const complete =
    c.code &&
    subject &&
    c.grade &&
    c.subjects.length === 1 &&
    !c.issues.length &&
    !c.insight?.conditions.length &&
    c.count &&
    c.duration &&
    c.options.length &&
    c.pay.length === 1 &&
    c.fee !== null &&
    (c.mode === 'ONLINE' || (c.mode === 'OFFLINE' && c.area));
  if (!complete) return requestHash({ v: '159-local', content: c.fingerprint, subject });
  return requestHash({
    v: '159-cross',
    code: c.code,
    subject,
    grade: c.grade,
    mode: c.mode,
    area: c.area ? areaKey(c.area) : null,
    roles: [...c.roles].sort(),
    denied: [...c.denied].sort(),
    gender: c.gender,
    excludedGender: c.excludedGender,
    experience: c.experience,
    years: c.years,
    count: c.count,
    duration: c.duration,
    options: c.options.flatMap((o) => o.days.map((day) => [day, o.start, o.last])).sort(),
    flexible: c.flexible,
    pay: c.pay,
    fee: c.fee,
  });
}
