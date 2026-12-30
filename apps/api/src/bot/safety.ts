// G15.21: content flags + robust peer-price model. Outputs have no excerpts or source identifiers.
import { requestHash } from '../foundation/contracts.ts';
import { fold } from './vietnamese.ts';
import type { Listing } from './rules.ts';
import type { Stored } from './quick.ts';
import type { Entry } from './directory.ts';

const scoring = {
  SECRET: [85, 'Đề nghị cung cấp OTP, mật khẩu hoặc ảnh giấy tờ.'],
  INSTALL: [70, 'Có lời mời cài ứng dụng hoặc tệp APK.'],
  ADVANCE: [60, 'Yêu cầu chuyển tiền, nộp phí trước hoặc chuyển để giữ chỗ.'],
  DEPOSIT: [35, 'Có yêu cầu đặt cọc hoặc đóng tiền giữ chỗ.'],
  SHORT_LINK: [20, 'Có liên kết rút gọn cần kiểm tra đích đến.'],
  PRESSURE: [12, 'Có lời thúc ép quyết định ngay.'],
  PROMISE: [15, 'Có lời hứa bảo đảm nhận lớp hoặc thu nhập.'],
  CHANGED: [35, 'Cùng mã và nguồn liên quan nhưng đã xuất hiện điều kiện khác.'],
  OUTLIER: [28, 'Thù lao mỗi giờ cao bất thường so với các lớp tương tự.'],
  HIGH_PRICE: [18, 'Mức dạy cao theo ngưỡng tham khảo khi chưa đủ mẫu.'],
  LARGE_FEE: [25, 'Phí nhận lớp từ 50% trở lên.'],
  UNCLEAR: [12, 'Giá hoặc phí chưa được xác nhận rõ.'],
  RATED: [15, 'Nguồn đã được bạn đánh giá 1–2 sao.'],
  BLOCKED: [50, 'Bạn đã chặn nguồn này.'],
} as const;
type Key = keyof typeof scoring;
const direct = ['ADVANCE', 'DEPOSIT', 'SECRET', 'INSTALL', 'SHORT_LINK', 'PRESSURE', 'PROMISE'] as const;
type Signal = (typeof direct)[number];
export type Evidence = { version: 1; flags: Signal[]; terms: string };
export type Detail = Stored & {
  safety?: Evidence;
  decision?: { perHour?: number | null; perSession?: number | null };
  analysis?: { duration?: number | null };
};
export function scan(lines: string[]): Signal[] {
  const found = new Set<Signal>();
  for (const line of lines) {
    const text = fold(line)
      .replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '')
      .replace(/\s+/g, ' ')
      .replace(/(\d)[.,](?=\d{3}(?!\d))/g, '$1')
      .replace(/(\d) k\b/g, '$1k');
    if (/\b(?:bit\.ly|tinyurl\.com|t\.co|is\.gd|cutt\.ly|shorturl\.at|bom\.so|s\.id)\//.test(text))
      found.add('SHORT_LINK');
    for (const clause of text.split(/[,;.!?\n]|\b(?:nhung|tuy nhien|doi lai|con phai)\b/)) {
      const has = (r: RegExp) =>
        Array.from(clause.matchAll(new RegExp(r.source, 'g'))).some((m) => {
          const pre = clause.slice(Math.max(0, m.index! - 64), m.index).trim();
          return !/\b(?:khong|ko|k|dung|tranh|cam|mien|khong bao gio|canh bao|tuyet doi khong)(?: (?:can|yeu cau|phai|duoc|nen|thu|lam|co|de nghi|bat buoc|gia su|cho|gui|cung cap|tiet lo|bat ky|dong|nop|chuyen|tra|phi|tien|dat|truoc|ma|cai|hoac|va|chuyen khoan|coc|chuyen tien|ck|chuyen coc|stk)){0,8}$/.test(
            pre
          );
        });
      if (
        has(
          /\b(?:gui|doc|nhap|cung cap|cho xin|xin|chup|yeu cau|xac minh|xac thuc|chia se|lay)\b.{0,36}?\b(?:otp|ma xac thuc|mat khau|cccd|cmnd|can cuoc)\b/
        )
      )
        found.add('SECRET');
      if (
        has(/\b(?:cai|tai|tai va cai|cai dat)\s+(?:dat |file |ung dung |app )?(?:apk|ung dung|app|phan mem)\b/)
      )
        found.add('INSTALL');
      if (
        has(
          /\b(?:chuyen khoan|chuyen tien|ck|chuyen phi|nop phi|dong phi|tra phi|chuyen coc|dong tien|nap tien|coc|ung tien|thanh toan)\b.{0,40}?\b(?:truoc|giu (?:cho|lop|suat)|ngay|de nhan lop|vao stk|xac minh|de giu lich)\b|\b(?:phi|tien) (?:\d+%? )?(?:phai )?(?:dong|nop|tra|chuyen) truoc\b|\b(?:dong|nop|chuyen) truoc (?:\d|tien|phi)\w*|\bgiu (?:cho|lop|suat) (?:can |phai |bang cach )?(?:chuyen khoan|ck|chuyen tien)\b|\b(?:ck|chuyen khoan|chuyen tien|chuyen|nap tien|nop tien)\s+(?:\d+[\d., ]*(?:k|d|tr|vnd)|vao|qua|stk)\b/
        )
      )
        found.add('ADVANCE');
      if (
        has(
          /\b(?:(?:dat|chuyen|dong|nop|yeu cau|tien|can|phai) coc|coc (?:tien|giu|\d+\s*(?:k|tr|d)?)|(?:phi|tien) giu (?:cho|lop|suat))\b/
        )
      )
        found.add('DEPOSIT');
      if (
        has(
          /\b(?:chot ngay|chi con \d+ phut|trong (?:vong )?\d+ phut|nhanh tay|nhan ngay keo|khong kip|chot gap)\b/
        )
      )
        found.add('PRESSURE');
      if (
        has(
          /\b(?:cam ket|dam bao|bao dam|chac chan|bao nhan)\b.{0,32}\b(?:nhan lop|100 ?%|co lop|thu nhap|trung tuyen|giao lop)\b|\b(?:cam ket|dam bao|bao nhan lop) 100\s*%/
        )
      )
        found.add('PROMISE');
    }
  }
  if (found.has('ADVANCE')) found.delete('DEPOSIT');
  return direct.filter((x) => found.has(x));
}
export function evidence(c: Listing, flags: Signal[]): Evidence {
  const sorted = (x: unknown[]) => [...x].sort();
  return {
    version: 1,
    flags,
    terms: requestHash({
      grade: c.grade,
      mode: c.mode,
      area: c.area ?? null,
      fee: c.fee,
      pay: sorted(c.pay.map((p) => JSON.stringify(p))),
      count: c.count,
      duration: c.duration,
      times: sorted(c.options.flatMap((o) => o.days.map((d) => [d, o.start, o.last].join('/')))),
      roles: sorted(c.roles),
      denied: sorted(c.denied),
      gender: c.gender,
      experience: c.experience,
      years: c.years,
    }),
  };
}
function valid(s?: Evidence): s is Evidence {
  return (
    !!s &&
    s.version === 1 &&
    /^[a-f0-9]{64}$/.test(s.terms) &&
    Array.isArray(s.flags) &&
    s.flags.every((v) => direct.includes(v))
  );
}
export function extraSignals(old: Detail, incoming: Evidence) {
  const prior = old.safety;
  const signals: string[] = incoming.flags.filter((f) => !valid(prior) || !prior.flags.includes(f));
  if (valid(prior) && prior.terms !== incoming.terms) signals.push('CHANGED');
  return signals;
}
export type Peer = { id: string; details: Detail };
function median(x: number[]) {
  const n = x.length >> 1;
  return x.length % 2 ? x[n]! : (x[n - 1]! + x[n]!) / 2;
}
function hourly(d: Detail) {
  const h = d.decision?.perHour;
  return typeof h === 'number' &&
    h > 0 &&
    Number.isSafeInteger(h) &&
    ['SESSION', 'HOUR'].includes(d.decision?.pay?.unit ?? '')
    ? h
    : null;
}
const bucket = (d: Detail) => [d.subject, d.analysis?.grade, d.analysis?.mode].join('/');
function sameSource(x: Detail, y: Detail) {
  return (
    (x.centerKey && x.centerKey === y.centerKey) ||
    (x.sourceGroup && x.sourceGroup === y.sourceGroup) ||
    (x.sourceSender &&
      x.sourceSender === y.sourceSender &&
      !['planner-demo', 'manual', 'ocr-file', '-'].includes(x.sourceSender))
  );
}
export function riskModel(peers: Peer[]) {
  const byCode = new Map<string, Peer[]>(),
    buckets = new Map<string, Map<string,number>>(),
    baselines = new Map<string, { median: number; limit: number; count: number }>();
  const add = (m: Map<string, Peer[]>, k: string, r: Peer) => {
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(r);
  };
  for (const row of peers) {
    const d = row.details;
    if (d.code && d.subject) add(byCode, d.code + '/' + d.subject, row);
    if (
      hourly(d) &&
      d.subject &&
      d.analysis?.grade &&
      d.analysis.mode &&
      !d.analysis.blocked &&
      d.decision?.status === 'MATCHED' &&
      d.code
    )
    {
      const key=bucket(d);
      let rates=buckets.get(key);
      if(!rates)buckets.set(key,rates=new Map());
      if(!rates.has(d.code))rates.set(d.code,hourly(d)!);
    }
  }
  return (id: string, d: Detail, ratings: Pick<Entry, 'stars' | 'policy'>[] = [], notes: string[] = []) => {
    const reasons = new Set<Key>(),
      ev = d.safety,
      scanned = valid(ev);
    if (scanned) for (const k of ev.flags) reasons.add(k);
    for (const k of notes) if (k === 'CHANGED' || direct.includes(k as Signal)) reasons.add(k as Key);
    if (reasons.has('ADVANCE')) reasons.delete('DEPOSIT');
    if (
      scanned &&
      d.code &&
      d.subject &&
      byCode
        .get(d.code + '/' + d.subject)
        ?.some(
          (p) =>
            p.id !== id &&
            valid(p.details.safety) &&
            sameSource(p.details, d) &&
            p.details.safety.terms !== ev.terms
        )
    )
      reasons.add('CHANGED');
    const hourlyPay = hourly(d),
      rates = buckets.get(bucket(d));
    const skip = d.code ? rates?.get(d.code) : undefined;
    const key = bucket(d) + '/' + (skip??'all');
    if (rates && !baselines.has(key)) {
      const values = [...rates.values()];
      if(skip!==undefined)values.splice(values.indexOf(skip),1);
      values.sort((a,b)=>a-b);
      if (values.length >= 5) {
        const mid = median(values),
          mad = median(values.map((n) => Math.abs(n - mid)).sort((a, b) => a - b));
        baselines.set(key, {
          median: mid,
          limit: Math.ceil(Math.max(2 * mid, mid + 4.5 * mad)),
          count: values.length,
        });
      }
    }
    const baseline = baselines.get(key) ?? null;
    if (hourlyPay && baseline && hourlyPay >= baseline.limit) reasons.add('OUTLIER');
    else if (
      !baseline &&
      ((hourlyPay && hourlyPay >= 500000) ||
        (d.decision?.pay?.unit === 'SESSION' && (d.decision.perSession ?? 0) >= 750000))
    )
      reasons.add('HIGH_PRICE');
    if ((d.analysis?.fee ?? 0) >= 50) reasons.add('LARGE_FEE');
    if (
      d.decision?.feeAssumed ||
      d.decision?.review?.some((r) =>
        ['AMBIGUOUS_FEE', 'PAY_AMBIGUOUS', 'AMBIGUOUS_PAY_RANGE', 'PAY_ESTIMATE'].includes(r)
      )
    )
      reasons.add('UNCLEAR');
    if (ratings.some((e) => e.stars > 0 && e.stars <= 2)) reasons.add('RATED');
    if (ratings.some((e) => e.policy === 'BLOCK')) reasons.add('BLOCKED');
    const reasonsList = (Object.keys(scoring) as Key[])
      .filter((k) => reasons.has(k))
      .map((k) => ({ code: k, points: scoring[k][0], text: scoring[k][1] }));
    const score = Math.min(
      100,
      reasonsList.reduce((v, r) => v + r.points, 0)
    );
    const level = score >= 60 ? 'HIGH' : score >= 25 ? 'CHECK' : !scanned ? 'UNKNOWN' : 'LOW';
    const requiresReview = level === 'HIGH' || level === 'CHECK';
    return {
      score: level === 'UNKNOWN' ? null : score,
      level,
      scanned,
      requiresReview,
      baseline,
      reasons: reasonsList,
    };
  };
}
