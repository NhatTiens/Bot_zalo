// Validated local evidence only. No messages, profile paths, token strings or identifiers.
import { MINUTES, withinBudget, validateRun } from './duration.mjs';
import { check } from '../g158/storage.mjs';
export const version = 'G15.25';
export const steps = ['S04', 'S05', 'S06', 'S07', 'S08', 'S09', 'S10', 'S11'];
const exact = (o, allowed) =>
  !!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every((k) => allowed.includes(k));
const fields = (o, list) => exact(o, list) && Object.keys(o).length === list.length;
const stamp = (t) => Number.isSafeInteger(t) && t > 0 && t <= Date.now() + 60000;
const runKeys =
  'minutes cycles fresh repeats pushes parsed seconds maxGapMs backups errors dropped idleSeconds memoryWarning peakMiB idlePercent parseP95 pushP95'.split(
    ' '
  );
export function validQuick(q) {
  return (
    fields(q, ['tests', 'passed', 'skipped', 'files', 'load']) &&
    Number.isSafeInteger(q.tests) &&
    q.tests >= 318 &&
    q.tests === q.passed &&
    q.skipped === 0 &&
    Number.isSafeInteger(q.files) &&
    q.files === 25 &&
    fields(
      q.load,
      'cases positives falsePositives missed terms events groups matched unsafe dropped rate p95'.split(' ')
    ) &&
    q.load.cases === 40 &&
    q.load.positives === 20 &&
    q.load.falsePositives === 0 &&
    q.load.missed === 0 &&
    q.load.terms === 0 &&
    q.load.events === 100000 &&
    q.load.groups === 500 &&
    q.load.matched === 20000 &&
    q.load.unsafe === 5000 &&
    q.load.dropped === 0 &&
    Number.isSafeInteger(q.load.rate) &&
    q.load.rate > 0 &&
    Number.isFinite(q.load.p95) &&
    q.load.p95 >= 0
  );
}
export function blank(build) {
  check(typeof build === 'string' && /^[0-9a-f]{64}$/.test(build), 'BUILD_UNKNOWN');
  return {
    version,
    build,
    checks: {},
    quick: null,
    long: null,
    short: null,
    phase: 'NEW',
    updated: Date.now(),
    finalized: null,
  };
}
function goodRun(x, long) {
  return (
    fields(x, ['at', 'data']) &&
    stamp(x.at) &&
    fields(x.data, runKeys) &&
    validateRun(x.data) &&
    x.data.minutes >= MINUTES === long
  );
}
export function validate(s) {
  check(
    fields(s, ['version', 'build', 'checks', 'quick', 'long', 'short', 'phase', 'updated', 'finalized']) &&
      s.version === version &&
      typeof s.build === 'string' &&
      /^[0-9a-f]{64}$/.test(s.build) &&
      stamp(s.updated) &&
      ['NEW', 'RUNNING', 'FAILED', 'DONE'].includes(s.phase) &&
      exact(s.checks, steps) &&
      Object.values(s.checks).every(
        (x) => fields(x, ['at', 'passed']) && stamp(x.at) && typeof x.passed === 'boolean'
      ) &&
      (s.quick === null ||
        (fields(s.quick, ['at', 'data']) && stamp(s.quick.at) && validQuick(s.quick.data))) &&
      (s.short === null || goodRun(s.short, false)) &&
      (s.long === null || goodRun(s.long, true)) &&
      (s.finalized === null || stamp(s.finalized)),
    'INVALID_EVIDENCE'
  );
  check(s.finalized === null || (s.finalized === s.updated && remaining(s).length === 0), 'INVALID_APPROVAL');
  return s;
}
function remaining(s) {
  const out = [];
  if (s.phase !== 'DONE' || !s.quick) out.push('S03');
  for (const key of steps) if (s.checks[key]?.passed !== true) out.push(key);
  if (!s.long) out.push('S12');
  else if (!withinBudget(s.long.data)) out.push('PERFORMANCE');
  return out;
}
export function view(s) {
  validate(s);
  const pending = remaining(s);
  return {
    version,
    build: s.build,
    phase: s.phase,
    status: s.finalized ? 'STABLE' : pending.length ? 'RC' : 'READY',
    pending,
    quick: s.quick,
    short: s.short,
    long: s.long,
    checks: s.checks,
    updated: s.updated,
    finalized: s.finalized,
  };
}
export function change(s, action, input = {}) {
  validate(s);
  const at = Date.now(),
    next = { ...s, updated: at, finalized: null };
  switch (action) {
    case 'begin':
      next.phase = 'RUNNING';
      next.quick = null;
      if (input.minutes >= MINUTES) next.long = null;
      else if (input.minutes) next.short = null;
      break;
    case 'failed':
      next.phase = 'FAILED';
      next.quick = null;
      break;
    case 'tested':
      check(s.phase === 'RUNNING' && validQuick(input.quick), 'MISSING_AUTOMATED_TEST');
      if (input.minutes) {
        check(validateRun(input.run) && input.run.minutes === input.minutes, 'WRONG_DURATION');
        next[input.minutes >= MINUTES ? 'long' : 'short'] = { at, data: input.run };
      } else check(!input.run, 'UNEXPECTED_RUN');
      next.phase = 'DONE';
      next.quick = { at, data: input.quick };
      break;
    case 'confirm':
      check(
        s.phase === 'DONE' && s.quick && steps.includes(input.key) && typeof input.passed === 'boolean',
        'INVALID_REVIEW'
      );
      next.checks = { ...s.checks, [input.key]: { at, passed: input.passed } };
      break;
    case 'finalize':
      check(!remaining(s).length, 'ACCEPTANCE_PENDING');
      next.finalized = at;
      break;
    case 'revoke':
      next.checks = {};
      break;
    default:
      check(false, 'INVALID_ACTION');
  }
  return validate(next);
}
