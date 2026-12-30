// Counters have process lifetime. Only allowlisted events, never identifiers or messages, survive restart.
import { readFileSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { atomic } from './storage.mjs';
const events = new Set([
  'START',
  'STOP',
  'WORKER_DOWN',
  'WORKER_OK',
  'API_DOWN',
  'API_OK',
  'BACKUP_FAILED',
  'BACKUP_OK',
  'SESSION',
  'GROUPS',
  'CONNECTION',
  'ROUTE',
  'WATCHING',
  'MEMORY',
  'OVERFLOW',
  'PROCESSING',
  'RESTART',
  'RECOVERED',
  'HUNG',
  'CRASH',
  'LIMIT',
  'WAIT_DOCKER',
  'STALLED',
  'STORAGE',
  'SLOW',
]);
export function journal(root, clock = Date.now) {
  const file = root && join(root, 'operations-v1.json');
  let rows = [],
    failed = false;
  if (file)
    try {
      const f = lstatSync(file);
      if (!f.isFile() || f.size > 12288) throw Error();
      const saved = JSON.parse(readFileSync(file, 'utf8'));
      rows = saved
        .filter((x) => events.has(x?.kind) && Number.isSafeInteger(x.at) && x.at > 0 && x.at <= clock() + 5000)
        .slice(-80)
        .map(({ kind, at }) => ({ kind, at }));
    } catch (e) {
      failed = e.code !== 'ENOENT';
    }
  const recent = new Map();
  return {
    list: () =>
      rows
        .slice(-30)
        .reverse()
        .map((x) => ({ ...x })),
    failed: () => failed,
    add(kind, interval = 0) {
      if (!events.has(kind)) return false;
      const at = clock(),
        last = recent.get(kind) ?? -Infinity;
      if (at >= last && at - last < interval) return false;
      recent.set(kind, at);
      rows.push({ at, kind });
      if (rows.length > 80) rows.shift();
      if (file)
        try {
          atomic(file, Buffer.from(JSON.stringify(rows)));
          failed = false;
        } catch {
          failed = true;
        }
      return true;
    },
  };
}
export function distribution(limit = 256) {
  const data = [];
  let count = 0;
  return {
    add(n) {
      if (Number.isFinite(n) && n >= 0) data[count++ % limit] = n;
    },
    view() {
      const s = data.slice().sort((a, b) => a - b);
      const at = (f) => (s.length ? Math.round(s[Math.ceil(f * s.length) - 1] * 10) / 10 : null);
      return { count, size: s.length, p50: at(0.5), p95: at(0.95), max: at(1) };
    },
  };
}
const mb = (n) => Math.round((n / 1048576) * 10) / 10;
export function operations({
  root,
  managed = false,
  attempt = 0,
  clock = Date.now,
  mono = () => performance.now(),
  cpu = process.cpuUsage,
  memory = process.memoryUsage,
  alert = () => {},
  onTiming,
} = {}) {
  const log = journal(root, clock);
  const started = mono(),
    samples = [],
    timings = Object.create(null);
  for (const name of ['parse', 'wait', 'compute', 'intake', 'push', 'ocr', 'tick'])
    timings[name] = distribution();
  let prev = cpu(),
    last = started,
    peak = 0,
    hot = 0,
    risk = false,
    growth = null,
    lag = 0,
    faultCount = 0,
    memoryWarning = false,
    backups = 0,
    errors = 0,
    overflows = 0,
    lastTick = null,
    delay = 1500;
  const errorsByKind = { WORKER: 0, API: 0 };
  function note(kind) {
    if (kind === 'BACKUP_FAILED') faultCount++;
    const code = kind === 'WORKER' ? 'WORKER_DOWN' : kind;
    if (!log.add(code, 60000)) return;
    try {
      alert(kind);
    } catch {}
  }
  function observe(name, ms) {
    if (name === 'overflow') {
      overflows += ms ?? 1;
      note('OVERFLOW');
    } else if (name === 'processingError') {
      errors++;
      note('PROCESSING');
    } else {
      timings[name]?.add(ms);
      onTiming?.(name, ms);
    }
  }
  function health(kind, ok) {
    if (!Object.hasOwn(errorsByKind, kind)) return;
    const n = errorsByKind[kind];
    if (!ok) {
      faultCount++;
      errorsByKind[kind]++;
      if (!n) log.add(kind + '_DOWN');
      if (n === 1)
        try {
          alert('WORKER');
        } catch {}
    } else {
      if (n) {
        log.add(kind + '_OK');
        if (n >= 2) note('RECOVERED');
      }
      errorsByKind[kind] = 0;
      if (kind === 'WORKER') lastTick = clock();
    }
  }
  function sample() {
    const at = mono(),
      elapsed = at - last;
    if (elapsed < 1) return;
    const used = cpu(),
      m = memory(),
      rss = mb(m.rss),
      heap = mb(m.heapUsed);
    const cpuPct = Math.max(
      0,
      Math.round((used.user - prev.user + (used.system - prev.system)) / elapsed) / 10
    );
    prev = used;
    last = at;
    peak = Math.max(peak, rss);
    lag = Math.max(0, Math.round(elapsed - 5000));
    samples.push({ at: clock(), cpu: cpuPct, rss, heap, lag });
    if (samples.length > 121) samples.shift();
    hot = rss >= 768 ? hot + 1 : 0;
    const low = (rows) => Math.min(...rows.map((x) => x.heap));
    growth = samples.length === 121 ? Math.round(low(samples.slice(-12)) - low(samples.slice(0, 12))) : null;
    risk = hot >= 3 || growth >= 64;
    if (risk) {
      memoryWarning = true;
      note('MEMORY');
    }
    if (lag > 2500) log.add('SLOW', 60000);
  }
  function snapshot() {
    return {
      managed,
      attempt,
      up: Math.floor((mono() - started) / 1000),
      peak,
      hot,
      risk,
      growth,
      lastTick,
      failures: { ...errorsByKind },
      faultCount,
      memoryWarning,
      backups,
      lag,
      delay,
      errors,
      overflows,
      journalFailed: log.failed(),
      samples: samples.slice(),
      history: log.list(),
      timings: Object.fromEntries(Object.entries(timings).map(([k, v]) => [k, v.view()])),
    };
  }
  return {
    observe,
    health,
    sample,
    snapshot,
    note,
    log,
    failures: () => ({ ...errorsByKind }),
    copied: () => backups++,
    pressured: () => hot >= 12,
    idle(result) {
      delay = result === 'IDLE' ? Math.min(delay * 2, 6000) : result === 'ERROR' ? 1500 : 250;
      return delay;
    },
  };
}

// Initial, overdue and scheduled copies use the existing verified, per-profile backup store.
// A failure keeps the previous file. Retry at 1, 2, 4 ... 60 minutes, not every pulse.
export function backupSchedule(copies, ops, clock = Date.now) {
  const period = 6 * 3600000;
  const status = copies.status(),
    last = Date.parse(status.lastAt);
  let next = status.failed || !last || last > clock() ? 0 : last + period,
    failures = 0,
    busy = null;
  function run(force = false) {
    if (busy) return busy;
    if (!force && clock() < next) return Promise.resolve();
    busy = Promise.resolve()
      .then(() => copies.run())
      .then(
        () => {
          next = clock() + period;
          failures = 0;
          ops.log.add('BACKUP_OK');
          ops.copied?.();
        },
        () => {
          next = clock() + Math.min(60, 2 ** Math.min(failures++, 6)) * 60000;
          ops.note('BACKUP_FAILED');
        }
      )
      .finally(() => {
        busy = null;
      });
    return busy;
  }
  return {
    run,
    status: () => {
      const { running, lastAt, failed } = copies.status();
      return { running, lastAt, failed, next, failures };
    },
  };
}
