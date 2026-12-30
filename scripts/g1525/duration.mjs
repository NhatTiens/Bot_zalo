// Keep the entire run in the aggregate. The dashboard's rolling 256-sample P95
// would hide slow dispatches early in a 24–72 hour run.
import { check } from '../g158/storage.mjs';
export const MINUTES = 1440;
export const MAX_MINUTES = 4320;
export const LIMIT = { rssMiB: 300, idlePercent: 3, parseMs: 100, pushMs: 2000 };
export function withinBudget(r) {
  return (
    Number.isFinite(r?.peakMiB) &&
    r.peakMiB > 0 &&
    r.peakMiB < LIMIT.rssMiB &&
    Number.isFinite(r.idlePercent) &&
    r.idlePercent >= 0 &&
    r.idlePercent < LIMIT.idlePercent &&
    Number.isFinite(r.parseP95) &&
    r.parseP95 >= 0 &&
    r.parseP95 < LIMIT.parseMs &&
    Number.isFinite(r.pushP95) &&
    r.pushP95 >= 0 &&
    r.pushP95 < LIMIT.pushMs &&
    r.memoryWarning === false
  );
}
export function validateRun(r) {
  if (!r || !Number.isInteger(r.minutes) || r.minutes < 1 || r.minutes > MAX_MINUTES) return false;
  return (
    r.cycles === 2 * r.minutes &&
    r.fresh === r.minutes &&
    r.repeats === r.minutes &&
    r.pushes === r.minutes &&
    r.parsed === r.cycles &&
    Number.isInteger(r.seconds) &&
    r.seconds >= 60 * r.minutes &&
    r.seconds <= 60 * r.minutes + 60 &&
    Number.isInteger(r.maxGapMs) &&
    r.maxGapMs >= 0 &&
    r.maxGapMs <= 60000 &&
    Number.isInteger(r.backups) &&
    r.backups >= Math.max(1, Math.floor(r.minutes / 360)) &&
    r.errors === 0 &&
    r.dropped === 0 &&
    r.idleSeconds >= 30 &&
    r.idleSeconds <= 45 &&
    Number.isInteger(r.idleSeconds) &&
    typeof r.memoryWarning === 'boolean' &&
    [r.peakMiB, r.idlePercent, r.parseP95, r.pushP95].every((x) => Number.isFinite(x) && x >= 0) &&
    r.peakMiB > 0
  );
}
export function recorder(minutes) {
  check(Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_MINUTES, 'INVALID_SOAK_WINDOW');
  const series = { parse: [], push: [] };
  let last,
    wall,
    lastWall,
    start,
    maxGapMs = 0;
  const observe = (kind, ms) => {
    if (!Object.hasOwn(series, kind)) return;
    check(Number.isFinite(ms) && ms >= 0 && series[kind].length < minutes * 2, 'SOAK_INVALID_SAMPLE');
    series[kind].push(ms);
  };
  function pulse(mono, utc) {
    if (start === undefined) {
      start = mono;
      wall = utc;
      last = mono;
      lastWall = utc;
    }
    maxGapMs = Math.max(maxGapMs, Math.ceil(mono - last), Math.ceil(utc - lastWall));
    check(
      mono >= last && utc >= lastWall && maxGapMs <= 60000 && Math.abs(mono - start - (utc - wall)) <= 15000,
      'SOAK_INTERRUPTED'
    );
    last = mono;
    lastWall = utc;
  }
  function finish(extra) {
    function percentile(data) {
      return Math.ceil(data.slice().sort((a, b) => a - b)[Math.ceil(0.95 * data.length) - 1] * 100) / 100;
    }
    const r = {
      ...extra,
      minutes,
      maxGapMs,
      seconds: Math.floor((last - start) / 1000),
      parsed: series.parse.length,
      pushes: series.push.length,
      parseP95: percentile(series.parse),
      pushP95: percentile(series.push),
    };
    check(validateRun(r), 'SOAK_INCOMPLETE');
    return r;
  }
  return { pulse, observe, finish };
}
export function validateCycle(state, cycles, now = Date.now()) {
  const m = state.metrics,
    age = now - Date.parse(state.heartbeat);
  check(
    state.enabled &&
      Number.isFinite(age) &&
      age >= -5000 &&
      age < 60000 &&
      m.phase === 'WATCHING' &&
      !m.failures.WORKER &&
      !m.failures.API &&
      m.faultCount === 0 &&
      !m.journalFailed,
    'SOAK_HEALTH'
  );
  check(
    !m.load.pending &&
      m.received === Math.ceil(cycles / 2) &&
      m.duplicates === Math.floor(cycles / 2) &&
      m.matched === Math.ceil(cycles / 2) &&
      !m.skipped &&
      !m.errors &&
      !m.overflows &&
      !m.load.dropped &&
      !m.load.discarded &&
      !m.backup.failed &&
      !m.phone.failedStore,
    'SOAK_INTAKE'
  );
}
