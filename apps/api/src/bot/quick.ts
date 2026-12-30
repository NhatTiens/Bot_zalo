import { fields, uuid, invalid } from '../auth/security.ts';
import { requestHash } from '../foundation/contracts.ts';
import { termsInput, conflict, datedSchedule } from '../application/rules.ts';
import { addDays, assertComplete, blockers, conflictsFor, startsAfterNow } from '../calendar/rules.ts';
import { commuteIndex } from './commute.ts';
import { fmt, tomorrow, type Listing, type Config, type Calendar } from './rules.ts';
import { combined, indexDirectory, type Directory, type Origin } from './directory.ts';
export type Stored = Origin & {
  code?: string | null;
  subject?: string | null;
  configVersion?: number;
  configKey?: string;
  analysis?: { mode: string; area?: string | null; grade?: number; fee?: number; blocked?: boolean };
  decision?: {
    status?: string;
    pay?: { unit: string; amount: number; count: number };
    schedule?: unknown;
    fee?: number;
    feeAssumed?: boolean;
    review?: string[];
    rejected?: string[];
  };
  advanced?: { km?: number; minutes?: number;profile?:string;floors?:{minNet?:number} };
};
const subjects: Record<string, string> = {
  Toan: 'Toán',
  Van: 'Văn',
  Anh: 'Tiếng Anh',
  Ly: 'Vật lý',
  Hoa: 'Hóa học',
  Sinh: 'Sinh học',
  Su: 'Lịch sử',
  Dia: 'Địa lý',
  Tin: 'Tin học',
  Cpp: 'C++',
  SQL: 'SQL',
  Python: 'Python',
  PLC: 'PLC',
  DSA: 'DSA',
};
export function settingsKey({ groups, senders, enabled, ...rules }: Config) {
  return requestHash(rules);
}
export function quickInput(raw: unknown) {
  const o = fields(raw, ['action', 'id', 'style', 'ttl'], ['stamp', 'submittedManually', 'confirmTerms','reviewedRisk']);
  if (o.action !== 'preview' && o.action !== 'commit') throw invalid();
  if (o.style !== 'SHORT' && o.style !== 'FULL' && o.style !== 'ASK') throw invalid();
  if (typeof o.ttl !== 'number' || ![15, 30, 60, 120].includes(o.ttl)) throw invalid();
  if (o.action === 'commit') {
    if (
      (o.reviewedRisk!==undefined&&o.reviewedRisk!==true)||
      o.confirmTerms !== true ||
      o.submittedManually !== true ||
      typeof o.stamp !== 'string' ||
      !/^[0-9a-f]{64}$/.test(o.stamp)
    )
      throw invalid();
  } else fields(raw, ['action', 'id', 'style', 'ttl']);
  return { action: o.action, id: uuid(o.id), style: o.style, ttl: o.ttl, stamp: o.stamp,reviewedRisk:o.reviewedRisk===true };
}
export function quickPlan(
  req: ReturnType<typeof quickInput>,
  d: Stored,
  config: { version: number; settings: Config },
  book: Directory,
  cal: Calendar,
  now: Date
) {
  const { code, subject, decision: c, analysis: a, sourceGroup: group, sourceSender: sender } = d;
  const cfg = config.settings;
  if (
    !code ||
    !/^[A-Z0-9]{2,16}$/.test(code) ||
    !subject ||
    !Object.hasOwn(subjects, subject) ||
    !a ||
    a.blocked ||
    !c ||
    c.status !== 'MATCHED' ||
    !c.pay ||
    !c.schedule ||
    c.review?.length ||
    c.rejected?.length ||
    c.feeAssumed !== false ||
    c.fee !== a.fee ||
    c.pay.count !== 1 ||
    !group ||
    !sender ||
    !cfg.enabled ||
    !cfg.groups.includes(group) ||
    (cfg.senders.length && !cfg.senders.includes(sender)) ||
    (d.configKey ? d.configKey !== settingsKey(cfg) : d.configVersion !== config.version) ||
    combined(indexDirectory(book)(d)) === 'BLOCK'
  )
    throw conflict('Recheck source and rules');
  const terms = termsInput({
    unit: c.pay.unit,
    priceVnd: c.pay.amount,
    schedule: c.schedule,
    feePercent: c.fee,
  });
  const from = tomorrow(now);
  const slots = datedSchedule(terms.schedule, from, addDays(from, 28));
  if (!slots.length || slots.some((s) => !startsAfterNow(s, now))) throw conflict('Session is in the past');
  assertComplete(cal.missingDates, slots, cal.gap);
  if (conflictsFor(slots, blockers(cal.events), cal.gap).length) throw conflict('Calendar changed');
  if (cfg.advanced?.enabled) {
    const t = terms.schedule;
    const duration = t[0]!.end - t[0]!.start;
    if (t.some((s) => s.end - s.start !== duration)) throw conflict('Different durations');
    const source: Listing = {
      subjects: [subject],
      code,
      grade: a.grade ?? null,
      mode: a.mode,
      area: a.area ?? null,
      count: t.length,
      duration,
      days: t.map((s) => s.weekday),
      options: t.map((s) => ({ days: [s.weekday], start: s.start, last: s.start })),
      flexible: false,
      roles: [],
      denied: [],
      excludedGender: [],
      gender: null,
      experience: false,
      years: 0,
      pay: [],
      fee: terms.feePercent,
      issues: [],
      fingerprint: '',
    };
    const plan = commuteIndex(cal, cfg.advanced)(source, from, now);
    if (
      !plan.schedule ||
      plan.conflict ||
      plan.uncertain ||
      plan.zone === undefined ||
      (plan.zone && (plan.zone.km !== d.advanced?.km || plan.zone.minutes !== d.advanced?.minutes))
    )
      throw conflict('Verify travel');
  }
  const hours = terms.schedule
    .map((t) => (t.weekday === 7 ? 'CN' : 'T' + (t.weekday + 1)) + ' ' + fmt(t.start) + '–' + fmt(t.end))
    .join(', ');
  const offer = code + ' · ' + subjects[subject] + (a.grade ? ' ' + a.grade : '');
  const money = terms.priceVnd.toLocaleString('vi-VN') + ' đ/' + (terms.unit === 'SESSION' ? 'buổi' : 'giờ');
  const title = 'Em chào anh/chị, em xin đăng ký lớp ' + offer + '.';
  const draft =
    req.style === 'SHORT'
      ? title + ' Em dạy được ' + hours + '. Anh/chị xác nhận giúp em nhé.'
      : req.style === 'ASK'
        ? 'Em chào anh/chị, lớp ' +
          offer +
          ' còn tuyển không ạ? Anh/chị xác nhận giúp em lịch ' +
          hours +
          ', học phí ' +
          money +
          ' và phí nhận lớp ' +
          terms.feePercent +
          '% nhé.'
        : title +
          ' Em sắp xếp được lịch ' +
          hours +
          '. Em đã xem mức ' +
          money +
          ' và phí nhận lớp ' +
          terms.feePercent +
          '%. Anh/chị cho em biết bước tiếp theo với ạ.';
  const stamp = requestHash({
    id: req.id,
    style: req.style,
    ttl: req.ttl,
    from,
    terms,
    config: config.version,
    book: book.version,
  });
  return {
    stamp,
    offer,
    hours,
    money,
    draft,
    terms,
    slots,
    identity: requestHash({ group, code, subject }),
    code,
    subject,
    group,
    sender,
  };
}
