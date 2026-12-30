import { understand } from './language.ts';
import { preferencesInput, type Preferences } from './preferences.ts';
import { areaLabel, areaMatches, canonical, splitPosts, type Block } from './vietnamese.ts';
import { fields, invalid, text } from '../auth/security.ts';
import { clean, integer, dateOnly, todayVN } from '../tutor/rules.ts';
import {
  addDays,
  weekday,
  clashes,
  blockers,
  startsAfterNow,
  type DatedSlot,
  type Event,
  type Slot,
} from '../calendar/rules.ts';
import { requestHash } from '../foundation/contracts.ts';
export const norm = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();
const trim = (s: string) => norm(s).trim().replace(/\s+/g, ' ');
const subjectPatterns: [string, RegExp][] = [
  ['Toan', /\btoan\b/],
  ['Van', /\bvan\b/],
  ['Anh', /\b(?:tieng anh|anh|ta)\b/],
  ['Ly', /\b(?:vat ly|vat li|ly|li)\b/],
  ['Hoa', /\bhoa\b/],
  ['Sinh', /\bsinh\b(?!\s*vien)/],
  ['Su', /\b(?:lich su|su)\b/],
  ['Dia', /\b(?:dia ly|dia li|dialy)\b/],
  ['Tin', /\btin hoc\b/],
  ['Python', /\bpython\b/],
  ['Cpp', /c\+\+|\bcpp\b/],
  ['DSA', /\bdsa\b/],
  ['SQL', /\bsql\b/],
  ['PLC', /\bplc\b/],
];
const rolePatterns: [string, RegExp][] = [
  ['SV', /\b(?:sv|sinh vien|svsp)\b/],
  ['GV', /\b(?:gv|giao vien)\b/],
  ['GSTN', /\b(?:gstn|tot nghiep|cu nhan)\b/],
];
type Option = { days: number[]; start: number; last: number };
export type Pay = {
  amount: number;
  unit: 'SESSION' | 'HOUR' | 'MONTH' | 'BUNDLE';
  count: number;
  role: string | null;
};
export type Listing = {
  code: string | null;
  subjects: string[];
  grade: number | null;
  roles: string[];
  denied: string[];
  excludedGender: string[];
  gender: string | null;
  experience: boolean;
  years: number;
  mode: string;
  area: string | null;
  count: number | null;
  duration: number | null;
  days: number[];
  options: Option[];
  flexible: boolean;
  pay: Pay[];
  fee: number | null;
  issues: string[];
  insight?: {
    category: string;
    conditions: string[];
    spell: boolean;
    expanded: boolean;
    fixedFee: number | null;
    window: boolean;
  };
  fingerprint: string;
};
const uniq = <T>(a: T[]) => [...new Set(a)];
export function money(raw: string): number | null {
  const s = trim(raw).replace(/\s/g, '').replace(/[d₫]$/, '');
  let n: number;
  const tr = s.match(/^(\d+)(?:[.,](\d+))?tr(\d{1,3})?$/);
  const k = s.match(/^(\d+(?:[.,]\d+)?)k$/);
  if (tr) {
    if (tr[2] && tr[3]) return null;
    n = Number(tr[1]) * 1e6 + Number('0.' + (tr[2] ?? tr[3] ?? '0')) * 1e6;
  } else if (k) n = Number(k[1]!.replace(',', '.')) * 1000;
  else if (/^\d+$/.test(s)) n = Number(s);
  else if (/^\d{1,3}(?:\.\d{3})+$/.test(s)) n = Number(s.replace(/\./g, ''));
  else return null;
  return Number.isSafeInteger(n) && n >= 1000 && n <= 1000000000 ? n : null;
}
export function days(s: string) {
  const a: number[] = [];
  for (const m of s.matchAll(/\bt(?:hu\s*)?\s*([2-7](?:\s*[,/]\s*(?:t\s*)?[2-7])*)|\b(cn|chu nhat)\b/g)) {
    if (m[1]) a.push(...(m[1].match(/[2-7]/g) ?? []).map((x) => Number(x) - 1));
    else a.push(7);
  }
  return uniq(a).sort((a, b) => a - b);
}
function clock(h: string, m: string | undefined, period: string | null) {
  let hour = Number(h),
    min = Number(m ?? 0);
  if ((period === 'toi' || period === 'chieu') && hour < 12) hour += 12;
  return hour >= 0 && hour < 24 && min >= 0 && min < 60 ? hour * 60 + min : null;
}
function options(s: string, duration: number | null, issues: string[]): Option[] {
  if (!duration) return [];
  const out: Option[] = [];
  const common = s.match(
    /^(?:(?:sx|sap xep)\s+)?(toi|sang|chieu)\s+(.+?)\s+\1\s+(\d{1,2})(?:h|:)\s*(\d{2})?$/
  );
  if (common) {
    const start = clock(common[3]!, common[4], common[1]!);
    const ds = days(common[2]!);
    if (start !== null && ds.length && start + duration <= 1440) return [{ days: ds, start, last: start }];
  }
  const parts = s.split(/\s+va\s+|,\s*(?=(?:t\s*[2-7]|cn)\s+(?:tu\s+|\d|sang\b|chieu\b|toi\b))/);
  for (const seg of parts) {
    const ds = days(seg);
    if (!ds.length) continue;
    const ps = uniq([...seg.matchAll(/\b(toi|sang|chieu)\b/g)].map((m) => m[1]!));
    if (ps.length > 1) {
      issues.push('AMBIGUOUS_TIME');
      continue;
    }
    const p = ps[0] ?? null;
    const times = [...seg.matchAll(/\b(\d{1,2})\s*(?:h|:)\s*(\d{2})?(?!\d)/g)];
    let start: number | null = null,
      last: number | null = null;
    if (times.length) {
      start = clock(times[0]![1]!, times[0]![2], p);
      if (start === null || times.length > 2) {
        issues.push('AMBIGUOUS_TIME');
        continue;
      }
      if (times.length === 2) {
        const end = clock(times[1]![1]!, times[1]![2], p);
        if (end === null || end - start !== duration) {
          issues.push('AMBIGUOUS_TIME');
          continue;
        }
      }
      if (/\btu\s*\d/.test(seg)) {
        const limit =
          p === 'sang' || (!p && start < 720) ? 720 : p === 'chieu' || (!p && start < 1020) ? 1020 : 1380;
        last = limit - duration;
        if (times.length > 1) {
          issues.push('AMBIGUOUS_TIME');
          continue;
        }
      } else last = start;
      if (!p && start < 420) {
        issues.push('AMBIGUOUS_TIME');
        continue;
      }
    } else if (p === 'sang') {
      start = 420;
      last = 720 - duration;
    } else if (p === 'chieu') {
      start = 810;
      last = 1020 - duration;
    } else if (p === 'toi') {
      start = 1170;
      last = 1170;
      issues.push('PROPOSED_SCHEDULE');
    } else {
      issues.push('MISSING_TIME');
      continue;
    }
    if (start === null || last === null || last < start || last + duration > 1440) {
      issues.push('INVALID_TIME');
      continue;
    }
    out.push({ days: ds, start, last });
  }
  return out;
}
const dayToken = /\b(?:t[2-7]|cn)\b/;
const timePair = /\b(\d{1,2})(?:h|:)(\d{2})?\s*(?:-|den)\s*(\d{1,2})(?:h|:)(\d{2})?(?!\d)/g;
function parseSchedule(lines: string[], issues: string[]) {
  const all = lines.join('\n');
  const counts = uniq([...all.matchAll(/\b([1-7])b\/tuan\b/g)].map((m) => Number(m[1])));
  const durations = uniq(
    [...all.matchAll(/\b(\d+(?:[.,]\d+)?)\s*(p|phut|h|gio)\s*\/b\b/g)].map(
      (m) => Number(m[1]!.replace(',', '.')) * (m[2] === 'h' || m[2] === 'gio' ? 60 : 1)
    )
  );
  const scheduleLines = lines.filter(
    (x) => dayToken.test(x) || x.includes('lich:') || /^(?:toi |sang |chieu )?\d{1,2}(?:h|:)\d{0,2}\b/.test(x)
  );
  if (!durations.length) {
    for (const m of all.matchAll(/\b(\d{2,3})\s*(?:phut|p)\b/g)) durations.push(Number(m[1]));
  }
  const fragments = scheduleLines
    .map((x) =>
      x
        .replace(/^.*?\blich:\s*/, '')
        .replace(/^.*?\b(?:yeu cau:|hp:|dc:)[^\n]*?(?=\b(?:t[2-7]|cn)\b)/, '')
        .split(/\b(?:yeu cau|hp|dc|phi|lien he|zalo|sdt|ib)\b/)[0]!
        .replace(/\b[1-7]b\/tuan\b|\b\d+(?:[.,]\d+)?\s*(?:phut|p|gio|h)\/b\b|\b\d{2,3}\s*(?:phut|p)\b/g, ' ')
        .replace(/\b\d+(?:[.,]\d+)?(?:k|tr)?\/(?:b|h|thang)\b/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/^[,.\s]+|[,.\s]+$/g, '')
    )
    .filter(Boolean);
  if (fragments.length > 28) throw invalid();
  let schedule = fragments
    .join(' ')
    .replace(/\s+(?=(?:t[2-7]|cn)\s)/g, (spaces, offset: number, str: string) =>
      /\d(?:h\d{0,2}|:\d{2})$/.test(str.slice(0, offset)) ? ', ' : spaces
    );
  // A bounded window is availability, not the duration of one class.
  // Only expand weekday ranges when the author explicitly allows a choice.
  const selectable = /\b(?:chon|linh hoat|sap xep|tuy chon|sx)\b/.test(schedule);
  if (selectable)
    schedule = schedule.replace(/\bt([2-7]) den t?([2-7])\b/g, (raw, a, b) => {
      if (Number(a) >= Number(b)) return raw;
      return 't' + Array.from({ length: Number(b) - Number(a) + 1 }, (_, i) => Number(a) + i).join(',');
    });
  const interval =
    /\b(?:khung|trong khoang|khoang gio)\s*(?:tu\s*)?(\d{1,2})(?:h|:)(\d{2})?\s*(?:-|den)\s*(\d{1,2})(?:h|:)(\d{2})?(?!\d)/.exec(
      schedule
    );
  const window = !!interval;
  if (!window)
    for (const pair of schedule.matchAll(timePair)) {
      const a = clock(pair[1]!, pair[2], null),
        b = clock(pair[3]!, pair[4], null);
      if (a === null || b === null || b <= a) issues.push('AMBIGUOUS_TIME');
      else durations.push(b - a);
    }
  const ds = days(schedule),
    flexible = window || /\b(?:sx|sap xep|ranh|linh hoat|thoa thuan|tuy chon|chon)\b/.test(schedule);
  const durs = uniq(durations);
  const duration =
    durs.length === 1 && Number.isInteger(durs[0]) && durs[0]! >= 15 && durs[0]! <= 360 ? durs[0]! : null;
  const count =
    counts.length === 1 ? counts[0]! : counts.length === 0 && !flexible && ds.length ? ds.length : null;
  if (schedule.length > 1500) throw invalid();
  if (
    counts.length > 1 ||
    durs.length > 1 ||
    (!flexible && count && ds.length && ds.length !== count) ||
    /\bhoac\b|\bt[2-7] den t?[2-7]\b/.test(schedule) ||
    /\b(?:luan phien|cach tuan|tuan le|tuan chan)\b|\b[1-7]\s*-\s*[1-7]b\/tuan/.test(all)
  )
    issues.push('CONFLICTING_SCHEDULE');
  if (!count) issues.push('MISSING_COUNT');
  if (!duration) issues.push('MISSING_DURATION');
  let opts: Option[] = [];
  if (interval) {
    const start = clock(interval[1]!, interval[2], null),
      end = clock(interval[3]!, interval[4], null);
    const extra = schedule.replace(interval[0], '');
    if (
      !duration ||
      start === null ||
      end === null ||
      start < 420 ||
      end - start < duration ||
      !ds.length ||
      /\d(?:h|:)|\b(?:sang|chieu|toi|tru|ngoai|khong|luan phien|sau|truoc|cach tuan)\b/.test(extra)
    ) {
      issues.push('AMBIGUOUS_TIME');
    } else opts = [{ days: ds, start, last: end - duration }];
  } else opts = options(schedule, duration, issues);
  if (opts.length > 20) throw invalid();
  if (!ds.length || !opts.length || ds.some((d) => !opts.some((o) => o.days.includes(d))))
    issues.push('MISSING_SCHEDULE');
  return { count, duration, days: ds, options: opts, flexible, window };
}
function parseTerms(s: string, issues: string[]) {
  const pay: Pay[] = [];
  for (const m of s.matchAll(
    /\b(?:(sv|gv|gstn)\s*[:#]?\s*)?(\d+(?:[.,]\d+)*(?:tr\d*|k|d|₫)?)\s*\/\s*(thang|\d+\s*b|b|h|gio)\b/g
  )) {
    const amount = money(m[2]!),
      n = Number(m[3]!.match(/^\d+/)?.[0] ?? 1);
    if (amount && n >= 1 && n <= 100)
      pay.push({
        amount,
        unit:
          m[3] === 'thang'
            ? 'MONTH'
            : m[3] === 'b'
              ? 'SESSION'
              : m[3] === 'h' || m[3] === 'gio'
                ? 'HOUR'
                : 'BUNDLE',
        count: n,
        role: m[1]?.toUpperCase() ?? null,
      });
  }
  const amounts = uniq(pay.map((p) => JSON.stringify(p))).map((x) => JSON.parse(x) as Pay);
  if (!amounts.length) issues.push('MISSING_PAY');
  if (/\b\d+(?:[.,]\d+)?\s*(?:k|tr|d)?\s*(?:-|den|~|hoac)\s*\d+(?:[.,]\d+)?(?:k|tr|d)?\s*\//.test(s))
    issues.push('AMBIGUOUS_PAY_RANGE');
  if (/\b(?:tam tinh|khoang|thuong luong|thoa thuan|du kien|tu)\s*(?:\d+(?:[.,]\d+)?(?:k|tr|d))\b/.test(s))
    issues.push('PAY_ESTIMATE');
  const fees = uniq(
    [...s.matchAll(/\bphi\s*[:=]?\s*(\d+(?:[.,]\d+)?)\s*%/g)].map((m) => Number(m[1]!.replace(',', '.')))
  );
  // A later percentage can change the fee even if the author omits the second label.
  const tiered =
    fees.length > 0 &&
    (uniq([...s.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)].map((m) => Number(m[1]!.replace(',', '.')))).length > 1 ||
      /\bphi\s*[:=]?\s*\d+(?:[.,]\d+)?\s*%\s*(?:cho |chi )?(?:thang (?:dau|thu|sau|1)|buoi dau|tuan dau|neu|khi)\b/.test(
        s
      ));
  const fee = !tiered && fees.length === 1 && fees[0]! >= 0 && fees[0]! <= 100 ? fees[0]! : null;
  if (
    (fees.length && fee === null) ||
    /\bphi\s*[:=]?\s*(?:chua ro|co dinh|thoa thuan|\d+(?:[.,]\d+)?\s*(?:k|tr|d|%?\s*[-~]\s*\d))|(?:hoc thu|buoi dau|tai lieu)\s+phi 0%|giam\s+\d+\s*%|\bphi\s*[:=]?\s*\d+\s*%?\s*(?:den|hoac)\s*\d/.test(
      s
    )
  )
    issues.push('AMBIGUOUS_FEE');
  return { pay: amounts, fee };
}
function parseBlock(block: Block, group: string): Listing {
  const { code } = block,
    issues: string[] = [];
  const lang = understand(block.lines);
  issues.push(...lang.issues);
  const lines = lang.lines.map(canonical).filter(Boolean);
  const s = lines.join('\n');
  const mon = lines.find((l) => /^mon\s*:/.test(l));
  const headline =
    mon ??
    lines.find(
      (l) =>
        !/^(?:dc:|yeu cau:|lich:|hp:|phi |phi:|online$|offline$|t[2-7]\b)/.test(l) &&
        subjectPatterns.some(([, r]) => r.test(l.replace(/\bgia su\b/g, '')))
    ) ??
    lines[0] ??
    '';
  const desc = headline
    .replace(
      /^(?:(?:can tim|tim gap|can|tim|tuyen)\s+)?(?:(?:gs|gia su)\s+(?:la\s+)?)?(?:gv|sv|giao vien|sinh vien|gstn)\s+(?:(?:nam|nu)\s+)?(?:(?:day kem|day|kem)\s+)?/,
      ''
    )
    .split(
      /\b(?:yeu cau:|hp:|dc:|lich:|phi\b|sv\b|gv\b|offline|online|tai nha|lien he)\s*|\.\s+|\b\d+\s*b\/tuan/
    )[0]!
    .replace(/\bgia su\b|\bhoc sinh\b/g, '')
    .replace(/\bdia (?:ly|li)\b/g, 'dialy');
  const subjects = subjectPatterns.filter(([, r]) => r.test(desc)).map(([name]) => name);
  const gradeText = [desc, ...lines.filter((l) => /^(?:lop|khoi)\s*:?\s*\d/.test(l))].join(' ');
  const grades = uniq(
    [
      ...gradeText
        .replace(/\b(?:t[2-7]|cn|q\.?\s*\d|quan\s*\d|nam|[1-7]\s+buoi)\b.*|\d+\s*[:h]\d{2}/g, ' ')
        .matchAll(/\b(1[0-2]|[1-9])\b/g),
    ].map((m) => Number(m[1]))
  );
  const grade = grades.length === 1 ? grades[0]! : null;
  if (grades.length > 1) issues.push('AMBIGUOUS_GRADE');
  const req = lines
    .flatMap((l) => l.split(/\s+-\s+|,\s+(?=[a-z])|\.\s+/))
    .filter((l) =>
      /\b(?:yeu cau|gv|sv|svsp|gstn|giao vien|sinh vien|cu nhan|tot nghiep|kn|uu tien|chuyen nganh|su pham|dung lop|nam|nu)\b/.test(
        l
      )
    )
    .map((l) =>
      l
        .replace(/\bdc:.*$/, '')
        .replace(/\bhp:.*$/, '')
        .replace(/\bphi\b.*$/, '')
    )
    .join(' ');
  const denied = rolePatterns
    .filter(([, r]) => new RegExp('khong (?:nhan|lay) (?:gs )?' + r.source).test(req))
    .map(([role]) => role);
  const roles = rolePatterns
    .filter(([, r]) => r.test(req))
    .map(([name]) => name)
    .filter((x) => !denied.includes(x));
  const noGender = /\bkhong (?:(?:nhan|lay|tuyen|chap nhan) )?(?:(?:gia su|gs|sv|gv) )?(nam|nu)\b/g;
  const excludedGender = uniq([...req.matchAll(noGender)].map((m) => (m[1] === 'nu' ? 'NU' : 'NAM')));
  const genderText = req
    .replace(noGender, '')
    .replace(/\b(?:sinh vien )?nam (?:thu )?[1-6]\b(?![.,][0-9]| nam)/g, '')
    .replace(/\b\d+\s*nam\b|(?:kinh nghiem|kn) nhieu nam\b/g, '');
  const male = /\bnam\b/.test(genderText),
    female = /\bnu\b/.test(genderText);
  const preferredGender = /\buu tien (?:gs |gv |sv )?(?:nam|nu)\b/.test(req);
  const gender = male === female || preferredGender ? null : male ? 'NAM' : 'NU';
  const yearsAll = uniq(
    [...req.matchAll(/\b(?:(\d{1,2})\s*nam\s*kn|kn\s*(?:tu\s*)?(\d{1,2})\s*nam)\b/g)].map((m) =>
      Number(m[1] ?? m[2])
    )
  );
  const years = Math.max(0, ...yearsAll);
  const experience = years > 0 || (/\bkn\b/.test(req) && !/\bkhong (?:can|yeu cau) (?:co )?kn\b/.test(req));
  if (
    req.includes('khong yeu cau gioi tinh') ||
    /(\bnam\b|\bnu\b).*(?:hoac|va) (?:gv|sv)/.test(req) ||
    yearsAll.length > 1 ||
    /\b(?:sv|sinh vien) nam (?:thu )?[1-6]\b(?![.,][0-9]| nam)/.test(req) ||
    /\b(?:chi nhan|chi lay|yeu cau rieng|uu tien|svsp|su pham|dung lop|chuyen nganh|bat buoc|chung chi|ielts|tot nghiep|co bang|truong chuyen|song ngu|kinh nghiem thuc te|dai hoc|nam cuoi|gioi tinh|khong nhan|khong lay|khong phai|khong tuyen|khong chap nhan|khong (?:nam|nu))\b/.test(
      s
    ) ||
    /\b(?:gv|sv) (?:nam|nu).*(?:gv|sv) (?:nam|nu)\b/.test(req) ||
    /\b\d+\s*-\s*\d+\s*nam\b/.test(req)
  )
    issues.push('REVIEW_REQUIREMENT');
  if (
    /\b(?:da chot|da co (?:gs|gia su)|ngung tuyen|da nhan|da giao|lop da dong|huy lop|da huy|het lop|da co nguoi nhan|da tim duoc|da du (?:gs|gia su)|ngung nhan)\b/.test(
      s
    )
  )
    issues.push('CLOSED_LISTING');
  const online = /\b(?:online|zoom|google meet)\b/.test(s),
    offline = /\b(?:offline|truc tiep)\b/.test(s);
  const address = s
    .match(/\bdc:\s*([^\n]{1,180})/)?.[1]
    ?.split(/\b(?:lich:|hp:|yeu cau:|phi\b|lh\b|sdt|zalo|lien he|ib|t[2-7]\b|online|offline)/)[0]
    ?.trim();
  const area = address || areaLabel(s) || null;
  const mode =
    online && (offline || area) ? 'UNKNOWN' : online ? 'ONLINE' : offline || area ? 'OFFLINE' : 'UNKNOWN';
  if (mode === 'UNKNOWN') issues.push('MISSING_MODE');
  if (/\bkhong (?:duoc |day |hoc )?(?:online|offline|truc tiep)\b/.test(s)) issues.push('REVIEW_MODE');
  if (!code) issues.push('MISSING_CODE');
  if (!subjects.length) issues.push('MISSING_SUBJECT');
  if (!grade && subjects.some((x) => ['Toan', 'Ly', 'Hoa', 'Sinh', 'Anh', 'Van', 'Su', 'Dia'].includes(x)))
    issues.push('GRADE_UNKNOWN');
  if (subjects.length > 1) issues.push('MULTI_SUBJECT_TERMS');
  const fixed = uniq(
    [...s.matchAll(/\bphi\s*[:=]?\s*(?:co dinh\s*)?(\d+(?:[.,]\d+)*(?:k|tr\d*|d|₫)?)(?![a-z0-9.,]|\s*%)/g)]
      .map((m) => money(m[1]!))
      .filter((m): m is number => m !== null)
  );
  if (fixed.length) issues.push('AMBIGUOUS_FEE');
  const { window, ...schedule } = parseSchedule(lines, issues),
    terms = parseTerms(s, issues);
  return {
    code,
    subjects,
    grade,
    roles,
    denied,
    excludedGender,
    gender,
    experience,
    years,
    mode,
    area,
    ...schedule,
    ...terms,
    issues: uniq(issues),
    insight: {
      category: lang.category,
      conditions: lang.conditions,
      spell: lang.spell,
      expanded: lang.expanded,
      fixedFee: fixed.length === 1 ? fixed[0]! : null,
      window,
    },
    fingerprint: requestHash({ group, code, text: trim(block.lines.map(canonical).join(' ')) }),
  };
}
export function parseMessage(raw: unknown, group: string, centers?: string[],observe?:(lines:string[])=>void): Listing[] {
  const blocks = splitPosts(text(raw, 1, 12000),observe);
  if (!blocks.length) return [];
  const listings = blocks.map((b) => {
    centers?.push(b.center ?? '');
    return parseBlock(b, group);
  });
  if (listings.reduce((n, c) => n + Math.max(c.subjects.length, 1), 0) > 24) throw invalid();
  return listings;
}
export function looksLikeListing(x: Listing) {
  return !!(
    x.subjects.length &&
    (x.code ||
      x.pay.length ||
      x.count ||
      (x.days.length && x.duration) ||
      (x.grade && (x.mode !== 'UNKNOWN' || x.roles.length || x.days.length)))
  );
}
export function botDefaults() {
  return {
    enabled: false,
    groups: [] as string[],
    senders: [] as string[],
    roles: [] as string[],
    gender: null as string | null,
    subjects: [] as string[],
    grades: [] as number[],
    modes: ['ONLINE'],
    areas: [] as string[],
    experienceYears: 0,
    minSession: 0,
    minHourly: 0,
    minMonth: 0,
    maxFee: 30,
    defaultFee: 30,
    prioritizeFree: true,
  };
}
export type Config = ReturnType<typeof botDefaults> & { advanced?: Preferences };
function strList(v: unknown, max = 60) {
  if (!Array.isArray(v) || v.length > max) throw invalid();
  return uniq(v.map((x) => clean(x, 100)));
}
export function configInput(raw: unknown): Config {
  const d = botDefaults(),
    b = fields(raw, Object.keys(d), ['advanced']);
  // Reserve room for up to 60 pseudonymous group keys when watch selection changes.
  if (
    b.advanced !== undefined &&
    (Buffer.byteLength(JSON.stringify(raw), 'utf8') > 60000 ||
      Buffer.byteLength(JSON.stringify({ ...b, groups: [] }), 'utf8') > 54000)
  )
    throw invalid();
  if (
    typeof b.enabled !== 'boolean' ||
    typeof b.prioritizeFree !== 'boolean' ||
    (b.gender !== null && (typeof b.gender !== 'string' || !['NAM', 'NU'].includes(b.gender))) ||
    !Array.isArray(b.grades) ||
    b.grades.length > 12
  )
    throw invalid();
  const roles = strList(b.roles),
    modes = strList(b.modes),
    subjects = strList(b.subjects);
  if (
    roles.some((x) => !rolePatterns.some(([n]) => n === x)) ||
    modes.some((x) => !['ONLINE', 'OFFLINE'].includes(x)) ||
    subjects.some((x) => !subjectPatterns.some(([n]) => n === x))
  )
    throw invalid();
  return {
    ...(Object.hasOwn(b, 'advanced')
      ? {
          advanced: preferencesInput(
            b.advanced,
            subjectPatterns.map(([s]) => s)
          ),
        }
      : {}),
    enabled: b.enabled,
    groups: strList(b.groups),
    senders: strList(b.senders),
    roles,
    gender: b.gender as string | null,
    subjects,
    grades: uniq(b.grades.map((x) => integer(x, 1, 12))),
    modes,
    areas: strList(b.areas),
    experienceYears: integer(b.experienceYears, 0, 80),
    minSession: integer(b.minSession, 0, 1000000000),
    minHourly: integer(b.minHourly, 0, 1000000000),
    minMonth: integer(b.minMonth, 0, 1000000000),
    maxFee: integer(b.maxFee, 0, 100),
    defaultFee: integer(b.defaultFee, 0, 100),
    prioritizeFree: b.prioritizeFree,
  };
}
export type Calendar = { events: Event[]; missingDates: string[]; gap: number; includeMakeups: boolean };
export function propose(
  c: Listing,
  cal: Calendar,
  from: string,
  now: Date,
  accept?: (slot: DatedSlot) => boolean
) {
  dateOnly(from);
  if (
    !c.count ||
    !c.duration ||
    !c.days.length ||
    (!c.flexible && c.days.length !== c.count) ||
    c.days.length < c.count
  )
    return null;
  const duration = c.duration;
  const limit = addDays(from, 28),
    missing = new Set(cal.missingDates),
    existingByDate = new Map<string, Event[]>();
  for (const e of blockers(cal.events)) {
    const a = existingByDate.get(e.date) ?? [];
    a.push(e);
    existingByDate.set(e.date, a);
  }
  const byDay = new Map<number, Slot[]>();
  for (const o of c.options)
    for (const day of o.days) {
      for (let start = o.start; start <= o.last; start += 15) {
        const slot = { weekday: day, start, end: start + duration };
        const dates: DatedSlot[] = [];
        for (let d = from; d < limit; d = addDays(d, 1))
          if (weekday(d) === day) dates.push({ date: d, start, end: slot.end });
        if (
          dates.some(
            (s) =>
              !startsAfterNow(s, now) ||
              missing.has(s.date) ||
              (s.start < cal.gap && missing.has(addDays(s.date, -1))) ||
              (1440 - s.end < cal.gap && missing.has(addDays(s.date, 1))) ||
              [addDays(s.date, -1), s.date, addDays(s.date, 1)].some((d) =>
                (existingByDate.get(d) ?? []).some((e) => clashes(s, e, cal.gap))
              ) ||
              (accept && !accept(s))
          )
        )
          continue;
        const a = byDay.get(day) ?? [];
        if (!a.some((x) => x.start === start)) a.push(slot);
        byDay.set(day, a);
      }
    }
  const ds = [...byDay.keys()].sort((a, b) => a - b);
  if (ds.length < c.count || (!c.flexible && c.days.some((d) => !byDay.has(d)))) return null;
  const chosen: Slot[] = [];
  let explored = 0;
  const fits = (a: Slot, b: Slot) => {
    const gap = cal.gap;
    const x = (a.weekday - 1) * 1440 + a.start,
      y = (b.weekday - 1) * 1440 + b.start;
    return [-10080, 0, 10080].every(
      (shift) => !(x < y + shift + (b.end - b.start) + gap && y + shift < x + (a.end - a.start) + gap)
    );
  };
  function search(i: number): boolean {
    if (chosen.length === c.count) return true;
    if (i >= ds.length || ds.length - i < c.count! - chosen.length || ++explored > 10000) return false;
    for (const slot of byDay.get(ds[i]!) ?? []) {
      if (chosen.every((x) => fits(x, slot))) {
        chosen.push(slot);
        if (search(i + 1)) return true;
        chosen.pop();
      }
    }
    return c.flexible && search(i + 1);
  }
  return search(0) ? [...chosen] : null;
}
export function evaluate(
  c: Listing,
  cfg: Config,
  source: { group: string; sender: string },
  cal: Calendar,
  from: string,
  now: Date,
  computed?: Slot[] | null
) {
  const rejected: string[] = [],
    review = c.issues.filter((i) => i !== 'CLOSED_LISTING');
  if (c.issues.includes('CLOSED_LISTING')) rejected.push('CLOSED_LISTING');
  if (!cfg.enabled) rejected.push('STOPPED');
  if (!cfg.groups.includes(source.group)) rejected.push('GROUP_NOT_ALLOWED');
  if (cfg.senders.length && !cfg.senders.includes(source.sender)) rejected.push('SENDER_NOT_ALLOWED');
  if (!cfg.subjects.length) review.push('PROFILE_SUBJECTS_MISSING');
  else if (!c.subjects.every((x) => cfg.subjects.includes(x))) rejected.push('SUBJECT');
  if (c.grade !== null && cfg.grades.length && !cfg.grades.includes(c.grade)) rejected.push('GRADE');
  if (c.grade === null && cfg.grades.length) review.push('GRADE_UNKNOWN');
  const role = cfg.roles.find((r) => !c.denied.includes(r) && (!c.roles.length || c.roles.includes(r)));
  if (!cfg.roles.length) review.push('PROFILE_ROLE_MISSING');
  else if (!role) rejected.push('ROLE');
  if ((c.gender || c.excludedGender?.length) && !cfg.gender) review.push('PROFILE_GENDER_MISSING');
  else if ((c.gender && c.gender !== cfg.gender) || (cfg.gender && c.excludedGender?.includes(cfg.gender)))
    rejected.push('GENDER');
  if (c.experience && cfg.experienceYears < Math.max(1, c.years)) rejected.push('EXPERIENCE');
  if (c.mode !== 'UNKNOWN' && !cfg.modes.includes(c.mode)) rejected.push('MODE');
  if (c.mode === 'OFFLINE') {
    if (!c.area || !cfg.areas.length) review.push('AREA_UNKNOWN');
    else if (!cfg.areas.some((x) => areaMatches(c.area!, x))) rejected.push('AREA');
    review.push('TRAVEL_REVIEW');
  }
  const pays = c.pay.filter((p) => p.role === role || p.role === null);
  const specific = pays.filter((p) => p.role !== null);
  const selected = specific.length ? specific : pays;
  const pay = selected.length === 1 && !c.issues.includes('AMBIGUOUS_PAY_RANGE') ? selected[0]! : null;
  const fee = c.fee ?? cfg.defaultFee;
  if (c.fee === null) review.push('FEE_ASSUMED');
  if (c.fee !== null && fee > cfg.maxFee && !c.issues.includes('AMBIGUOUS_FEE')) rejected.push('FEE_LIMIT');
  let perSession: number | null = null,
    perHour: number | null = null;
  if (pay) {
    if (pay.unit === 'SESSION') perSession = pay.amount;
    if (pay.unit === 'BUNDLE') perSession = Math.floor(pay.amount / pay.count);
    if (pay.unit === 'HOUR' && c.duration) perSession = Math.floor((pay.amount * c.duration) / 60);
    if (pay.unit === 'HOUR') perHour = pay.amount;
    else if (perSession !== null && c.duration) perHour = Math.floor((perSession * 60) / c.duration);
    if (cfg.minMonth && pay.unit === 'MONTH' && pay.amount < cfg.minMonth) rejected.push('MIN_MONTH');
    else if (cfg.minMonth && pay.unit !== 'MONTH') review.push('MONTH_NOT_COMPARABLE');
    if ((cfg.minSession && perSession === null) || (cfg.minHourly && perHour === null))
      review.push('PAY_NOT_COMPARABLE');
    if ((perSession !== null && perSession < cfg.minSession) || (perHour !== null && perHour < cfg.minHourly))
      rejected.push('PAY_LIMIT');
  } else review.push('PAY_AMBIGUOUS');
  const schedule = computed === undefined ? propose(c, cal, from, now) : computed;
  if (!schedule) {
    if (
      review.some((r) =>
        [
          'MISSING_COUNT',
          'MISSING_DURATION',
          'MISSING_SCHEDULE',
          'MISSING_TIME',
          'AMBIGUOUS_TIME',
          'CONFLICTING_SCHEDULE',
          'INVALID_TIME',
        ].includes(r)
      )
    )
      review.push('CHECK_SCHEDULE');
    else if (cal.missingDates.length) review.push('CALENDAR_INCOMPLETE_OR_CONFLICT');
    else rejected.push('NO_FULL_SCHEDULE');
  }
  if (schedule && (c.flexible || c.options.some((o) => o.start !== o.last))) review.push('PROPOSED_SCHEDULE');
  const status = rejected.length ? 'REJECTED' : review.length ? 'REVIEW' : 'MATCHED';
  return {
    status,
    rejected: uniq(rejected),
    review: uniq(review),
    role: role ?? null,
    pay,
    fee,
    feeAssumed: c.fee === null,
    perSession,
    perHour,
    priority: cfg.prioritizeFree && c.fee === 0 ? 1 : 0,
    schedule,
    checkedFrom: from,
    checkedUntilExclusive: addDays(from, 28),
    makeupsExcluded: !cal.includeMakeups,
    externalActions: false,
  };
}
export function simulationInput(raw: unknown) {
  const b = fields(raw, ['message', 'group', 'sender']);
  return { message: text(b.message, 1, 12000), group: clean(b.group, 100), sender: clean(b.sender, 100) };
}
export const fmt = (n: number) =>
  `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
export function draft(c: Listing, subject: string, schedule: Slot[]) {
  if (!c.code || !c.subjects.includes(subject) || !schedule.length) throw invalid();
  return `Em xin đăng ký lớp ${c.code}, môn ${subject}. Lịch có thể sắp xếp: ${schedule.map((x) => `${x.weekday === 7 ? 'CN' : 'T' + (x.weekday + 1)} ${fmt(x.start)}–${fmt(x.end)}`).join(', ')}. Anh/chị xác nhận lại điều kiện và lịch giúp em ạ.`;
}
export const tomorrow = (now = new Date()) => addDays(todayVN(now), 1);
