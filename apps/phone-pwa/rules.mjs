import { createHash, ECDH } from 'node:crypto';
export class PhoneError extends Error {
  constructor(status) {
    super('PHONE_' + status);
    this.status = status;
  }
}
export function requireOk(x, status = 400) {
  if (!x) throw new PhoneError(status);
}
export const fingerprint = (s) => createHash('sha256').update(s).digest('base64url');
export const uuid = (x) => typeof x === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(x);
export function phoneConfig(mode, origin) {
  const demo = mode === 'DEMO',
    port = demo ? 3188 : 3189;
  requireOk(
    (demo || mode === 'PERSONAL') &&
      typeof origin === 'string' &&
      origin.length < 255 &&
      /^https:\/\/[a-z0-9][a-z0-9-]{0,62}\.[a-z0-9][a-z0-9-]{0,62}\.ts\.net:\d{4}$/.test(origin) &&
      origin.endsWith(demo ? ':8443' : ':9443')
  );
  return { mode, origin, port };
}
export function exact(v, fields) {
  requireOk(
    v &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      Object.keys(v).length === fields.length &&
      fields.every((f) => Object.hasOwn(v, f))
  );
}
function key(s, n) {
  requireOk(typeof s === 'string' && /^[A-Za-z0-9_-]{1,96}$/.test(s));
  const b = Buffer.from(s, 'base64url');
  requireOk(b.length === n && b.toString('base64url') === s);
  return b;
}
export function subscription(raw) {
  exact(raw, ['endpoint', 'keys']);
  exact(raw.keys, ['p256dh', 'auth']);
  const { endpoint, keys } = raw;
  requireOk(
    typeof endpoint === 'string' &&
      endpoint.length <= 2048 &&
      /^https:\/\/(?:web\.push\.apple\.com\/|fcm\.googleapis\.com\/(?:fcm\/send|wp)\/|updates\.push\.services\.mozilla\.com\/wpush\/v2\/)[a-zA-Z0-9_:=.~+-]{8,}$/.test(
        endpoint
      )
  );
  const point = key(keys.p256dh, 65);
  key(keys.auth, 16);
  requireOk(point[0] === 4);
  try {
    ECDH.convertKey(point, 'prime256v1');
  } catch {
    throw new PhoneError(400);
  }
  return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}
export const defaults = {
  enabled: true,
  quiet: false,
  from: '22:00',
  until: '07:00',
  priorityOnly: false,
  priorityPay: 350000,
  minScore: 0,
};
const inRange = (x, a, b) => Number.isSafeInteger(x) && x >= a && x <= b;
export function validatePolicy(p) {
  exact(p, Object.keys(defaults));
  for (const f of ['enabled', 'quiet', 'priorityOnly']) requireOk(typeof p[f] === 'boolean');
  for (const f of ['from', 'until'])
    requireOk(typeof p[f] === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(p[f]));
  requireOk(p.from !== p.until && inRange(p.priorityPay, 1, 100000000) && inRange(p.minScore, 0, 100));
  return { ...p };
}
export function quiet(p, now) {
  const local = new Date(now + 7 * 3600000).toISOString().slice(11, 16);
  return (
    p.quiet && (p.from < p.until ? local >= p.from && local < p.until : local >= p.from || local < p.until)
  );
}
export const priority = (o, p) => o.preferred || (o.pay !== null && o.pay >= p.priorityPay);
export const eligible = (o, p, now) =>
  p.enabled &&
  !quiet(p, now) &&
  (o.test || ((o.score ?? 0) >= p.minScore && (!p.priorityOnly || priority(o, p))));
const subjects = new Map(
  Object.entries({
    Toan: 'Toán',
    Ly: 'Vật lý',
    Hoa: 'Hóa học',
    Anh: 'Tiếng Anh',
    Van: 'Ngữ văn',
    Sinh: 'Sinh học',
    Su: 'Lịch sử',
    Dia: 'Địa lý',
    Tin: 'Tin học',
    Cpp: 'C++',
    Python: 'Python',
    DSA: 'DSA',
    SQL: 'SQL',
    PLC: 'PLC',
  })
);
const value = (x, min = 0, max = 1000000000) => (inRange(x, min, max) ? x : null);
// Never use object spread on a decision, original post or sender details.
export function summary(m) {
  requireOk(uuid(m?.id));
  const schedule = (Array.isArray(m.schedule) ? m.schedule : [])
    .slice(0, 14)
    .filter(
      (t) => inRange(t?.weekday, 1, 7) && inRange(t.start, 0, 1439) && inRange(t.end, t.start + 1, 1440)
    )
    .map(({ weekday, start, end }) => ({ weekday, start, end }));
  return {
    id: m.id,
    subject: subjects.get(m.subject) ?? 'Lớp mới',
    code: typeof m.code === 'string' && /^[A-Z]{1,6}\d{1,6}[A-Z]?$/.test(m.code) ? m.code : null,
    grade: value(m.grade, 1, 12),
    pay: value(m.pay),
    net: value(m.net),
    score: value(m.score, 0, 100),
    fee: value(m.fee, 0, 100),
    mode: ['ONLINE', 'OFFLINE'].includes(m.mode) ? m.mode : null,
    preferred: m.rank?.preferred === true,
    schedule,
  };
}
