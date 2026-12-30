import { exact, requireOk, summary, uuid, PhoneError } from '../../apps/phone-pwa/rules.mjs';
import { apiRequire } from './database.mjs';
const messages = {
  CHECK_INTENT: 'Xác nhận đây là tin tuyển',
  SPELLING_REVIEW: 'Xác nhận môn gõ sai',
  SUBJECT: 'Khác môn',
  GRADE: 'Khác khối',
  GRADE_UNKNOWN: 'Chưa rõ khối',
  AREA: 'Ngoài khu vực',
  AREA_UNKNOWN: 'Chưa rõ khu vực',
  MODE: 'Khác hình thức',
  ROLE: 'Khác đối tượng',
  GENDER: 'Yêu cầu giới tính',
  EXPERIENCE: 'Yêu cầu kinh nghiệm',
  FEE_LIMIT: 'Phí cao',
  PAY_LIMIT: 'Mức trả thấp',
  MIN_MONTH: 'Dưới ngưỡng tháng',
  NET_LIMIT: 'Thực nhận thấp',
  NEGATIVE_NET: 'Thực nhận âm',
  NET_UNKNOWN: 'Chưa rõ thực nhận',
  FEE_ASSUMED: 'Phí tạm tính',
  MISSING_PAY: 'Thiếu học phí',
  PAY_ESTIMATE: 'Giá ước lượng',
  AMBIGUOUS_FEE: 'Phí chưa rõ',
  AMBIGUOUS_PAY_RANGE: 'Khoảng giá',
  MONTH_NOT_COMPARABLE: 'Chưa quy đổi theo tháng',
  PAY_NOT_COMPARABLE: 'Chưa quy đổi học phí',
  PAY_AMBIGUOUS: 'Chưa rõ giá',
  COMMUTE_CONFLICT: 'Thiếu giờ di chuyển',
  DISTANCE_LIMIT: 'Quá xa',
  CLASS_LOCATION_UNKNOWN: 'Thiếu địa điểm',
  ZONE_UNKNOWN: 'Chưa rõ khoảng cách',
  NO_FULL_SCHEDULE: 'Không đủ lịch',
  CALENDAR_INCOMPLETE_OR_CONFLICT: 'Lịch thiếu hoặc trùng',
  CHECK_SCHEDULE: 'Kiểm tra lịch',
  CONFLICTING_SCHEDULE: 'Lịch mâu thuẫn',
  PROPOSED_SCHEDULE: 'Lịch đề xuất',
  TRAVEL_REVIEW: 'Kiểm tra di chuyển',
  MISSING_DURATION: 'Thiếu thời lượng',
  MISSING_COUNT: 'Thiếu số buổi',
  AMBIGUOUS_TIME: 'Giờ chưa rõ',
  INVALID_TIME: 'Giờ không hợp lệ',
  MISSING_TIME: 'Thiếu giờ',
  MISSING_SCHEDULE: 'Thiếu lịch',
  GROUP_NOT_ALLOWED: 'Nhóm ngoài phạm vi',
  SENDER_NOT_ALLOWED: 'Nguồn ngoài phạm vi',
  CENTER_BLOCKED: 'Nguồn bị chặn',
  STOPPED: 'Đã dừng',
  MISSING_SUBJECT: 'Thiếu môn',
  MISSING_CODE: 'Thiếu mã',
  MISSING_MODE: 'Thiếu hình thức',
  CLOSED_LISTING: 'Đã đóng lớp',
  REVIEW_REQUIREMENT: 'Kiểm tra yêu cầu',
  REVIEW_MODE: 'Kiểm tra hình thức',
  MULTI_SUBJECT_TERMS: 'Nhiều môn',
  AMBIGUOUS_GRADE: 'Khối chưa rõ',
  PROFILE_SUBJECTS_MISSING: 'Thiếu môn trong hồ sơ',
  PROFILE_ROLE_MISSING: 'Thiếu vai trò',
  PROFILE_GENDER_MISSING: 'Thiếu giới tính trong hồ sơ',
};
export function listing(row) {
  const d = row.details ?? {},
    a = d.analysis ?? {},
    c = d.decision ?? {},
    v = d.advanced;
  const reasons = [
    ...new Set(
      [c.rejected, c.review]
        .flatMap((x) => (Array.isArray(x) ? x : []))
        .map((k) =>
          typeof k === 'string' && Object.hasOwn(messages, k) ? messages[k] : 'Cần xem trên máy tính'
        )
    ),
  ].slice(0, 8);
  return {
    ...summary({
      id: row.id,
      subject: d.subject,
      code: d.code,
      grade: a.grade,
      mode: a.mode,
      fee: c.review?.includes('AMBIGUOUS_FEE') ? null : a.fee,
      score: a.score,
      schedule: c.schedule,
      pay: c.perSession,
      net: v?.income?.net,
      rank: { preferred: v?.policy === 'PREFER' },
    }),
    notes: (Array.isArray(a.insight?.conditions) ? a.insight.conditions : [])
      .filter(
        (k) =>
          typeof k === 'string' &&
          [
            'CERTIFICATE',
            'PEDAGOGY',
            'GROUP',
            'TRIAL',
            'DEPOSIT',
            'EXAM',
            'EQUIPMENT',
            'LANGUAGE',
            'SUPPORT',
            'PREFERENCE',
            'CONDITION',
          ].includes(k)
      )
      .slice(0, 8),
    fixedFee:
      Number.isSafeInteger(a.insight?.fixedFee) && a.insight.fixedFee >= 1000 && a.insight.fixedFee <= 1e9
        ? a.insight.fixedFee
        : null,
    quick: row.status === 'MATCHED' && ['SESSION', 'HOUR'].includes(c?.pay?.unit),
    status: row.status,
    at: row.createdAt.getTime(),
    reasons,
  };
}
const keys = [
  'name',
  'enabled',
  'subjects',
  'grades',
  'modes',
  'maxFee',
  'maxKm',
  'minSession',
  'minHourly',
  'minMonth',
  'minNet',
];
const empty = () => ({
  enabled: false,
  ranking: 'NET',
  profiles: [],
  zones: [],
  routes: [],
  places: [],
  sources: [],
  rest: 0,
  costKm: 0,
});
export function profileView({ version, settings }) {
  const { enabled, ranking, profiles } = settings.advanced ?? empty();
  return {
    version,
    enabled,
    ranking,
    profiles: profiles.map((p) => ({
      ...Object.fromEntries(keys.map((k) => [k, p[k]])),
      areas: p.areas.length,
      rates: p.rates.length,
    })),
  };
}
export function change(cfg, b) {
  const adv = structuredClone(cfg.settings.advanced ?? empty()),
    list = adv.profiles;
  requireOk(Number.isSafeInteger(b.version) && b.version === cfg.version, 409);
  if (b.action === 'preferences') {
    exact(b, ['action', 'version', 'enabled', 'ranking']);
    adv.enabled = b.enabled;
    adv.ranking = b.ranking;
  } else {
    const save = b.action === 'save';
    requireOk(save || b.action === 'drop');
    exact(b, ['action', 'version', 'index', ...(save ? ['profile'] : ['confirm'])]);
    requireOk(
      Number.isInteger(b.index) &&
        b.index >= 0 &&
        (b.index < list.length || (save && b.index === list.length))
    );
    if (save) {
      exact(b.profile, keys);
      list[b.index] = { ...(list[b.index] ?? { areas: [], rates: [] }), ...b.profile };
    } else {
      requireOk(b.confirm === true);
      list.splice(b.index, 1);
    }
  }
  return { ...cfg.settings, advanced: adv };
}
export function mobilePanel({ worker, actor, finance, control }) {
  const { configInput } = apiRequire('./dist/bot/rules.js');
  const { snapshot } = apiRequire('./dist/calendar/calendar.service.js');
  const { addDays } = apiRequire('./dist/calendar/rules.js');
  const { todayVN } = apiRequire('./dist/tutor/rules.js');
  return async function features(b, guard) {
    guard();
    if (b.action === 'system') {
      exact(b, ['action']);
      return control().status();
    }
    if (b.action === 'pause') {
      exact(b, ['action', 'confirm']);
      requireOk(b.confirm === true);
      await worker.mobileTask(actor, guard, async (tx, a) => {
        const row = await tx.workerControl.update({
          where: { workspaceId: a.wid },
          data: { enabled: false, version: { increment: 1 } },
        });
        await tx.auditLog.create({
          data: {
            workspaceId: a.wid,
            actorId: a.uid,
            action: 'PHONE_WORKER_PAUSED',
            resourceType: 'WORKER',
            resourceId: row.id,
            result: 'OK',
          },
        });
      });
      control().pause();
      return { paused: true };
    }
    try {
      return await worker.mobileTask(actor, guard, async (tx, a, bot) => {
        const now = new Date(),
          today = todayVN(now);
        if (b.action === 'quick') {
          exact(b, ['action', 'request']);
          return bot.quickInScope(tx, a, b.request);
        }
        if (b.action === 'feedback') {
          exact(b, ['action', 'version', 'id', 'choice']);
          const saved = await bot.learnInScope(tx, a, b, true);
          return { version: saved.version };
        }
        if (b.action === 'history' || b.action === 'one') {
          const single = b.action === 'one';
          exact(b, single ? ['action', 'id'] : ['action', 'cursor']);
          requireOk(single ? uuid(b.id) : b.cursor === null || uuid(b.cursor));
          const where = {
            workspaceId: a.wid,
            status: { in: ['MATCHED', 'REVIEW', 'REJECTED'] },
            ...(single ? { id: b.id } : {}),
          };
          const rows = await tx.botDecision.findMany({
            where,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            select: { id: true, status: true, details: true, createdAt: true },
            ...(b.cursor ? { cursor: { id: b.cursor }, skip: 1 } : {}),
            take: single ? 1 : 81,
          });
          const risk=await bot.screenInScope(tx,a.wid,rows.map(r=>r.id));
          const visible=row=>{
            const {score,level,scanned,requiresReview,reasons}=risk(row.details,row.id);
            return {...listing(row),risk:{score,level,scanned,requiresReview,reasons}};
          };
          if(single)return rows[0]?visible(rows[0]):null;
          const predict = await bot.aiInScope(tx, a.wid);
          return {
            items: rows.slice(0, 80).map((row) => ({
              ...visible(row),
              ...(predict ? { preference: predict(row.details, row.id) } : {}),
            })),
            next: rows.length > 80 ? rows[79].id : null,
          };
        }
        if (b.action === 'calendar') {
          exact(b, ['action', 'week']);
          requireOk(Number.isInteger(b.week) && b.week >= -4 && b.week <= 8);
          const from = addDays(today, 7 * b.week - ((new Date(today).getUTCDay() + 6) % 7)),
            until = addDays(from, 7);
          const s = await snapshot(tx, a.wid, from, until, now);
          return {
            from,
            to: addDays(from, 6),
            missing: s.missingDates.length,
            more: s.events.length > 250,
            events: s.events
              .slice(0, 250)
              .map(({ date, start, end, kind, attendance }) => ({ date, start, end, kind, attendance })),
          };
        }
        if (b.action === 'income') {
          exact(b, ['action', 'offset']);
          requireOk(Number.isInteger(b.offset) && Math.abs(b.offset) <= 12);
          const d = new Date(today.slice(0, 7) + '-01');
          d.setUTCMonth(d.getUTCMonth() + b.offset);
          const period = d.toISOString().slice(0, 7);
          const { projectedVnd, elapsedVnd, earnedVnd, estimatedDueVnd, complete } =
            await finance.dashboardInScope(tx, a, period);
          return { period, projectedVnd, elapsedVnd, earnedVnd, estimatedDueVnd, complete };
        }
        const cfg = await bot.config(tx, a.wid);
        if (b.action === 'profiles') {
          exact(b, ['action']);
          return profileView(cfg);
        }
        const input = configInput(change(cfg, b));
        return profileView(await bot.saveInScope(tx, a, input, '"' + cfg.version + '"'));
      });
    } catch (e) {
      if (e instanceof PhoneError) throw e;
      if ([400, 403, 409, 412, 422].includes(e.status))
        throw new PhoneError(e.status === 412 ? 409 : e.status);
      throw e;
    }
  };
}
