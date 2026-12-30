import { join, relative, isAbsolute } from 'node:path';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { repo } from '../g158/docker.mjs';
import { check, LocalError } from '../g158/storage.mjs';
import { sourceDigest, evidenceStore, localFolder } from './store.mjs';
import { change, view, validQuick } from './acceptance.mjs';
import { validateRun, MAX_MINUTES } from './duration.mjs';

export function capture(minutes = 0) {
  const parsed = new Map();
  const tags = ['SUITE', 'LOAD', 'SOAK'];
  const db = 'G15.25 DATABASE, RESTORE, PRIVACY AND RECOVERY PASS';
  const end = 'G15.25 TEST PASS (isolated Demo)';
  let done = false,
    isolated = false,
    invalid = false;
  function line(raw) {
    const s = raw.trim();
    if (s === db) {
      isolated = true;
      return;
    }
    if (s === end) {
      done = isolated;
      return;
    }
    for (const tag of tags) {
      const name = 'G15.25 ' + tag + ' PASS ';
      if (!s.startsWith(name)) continue;
      if (parsed.has(tag) || s.length > 4096) {
        invalid = true;
        return;
      }
      try {
        parsed.set(tag, JSON.parse(s.slice(name.length)));
      } catch {
        invalid = true;
      }
    }
  }
  function finish(code) {
    check(code === 0 && done && !invalid && parsed.has('SUITE') && parsed.has('LOAD'), 'TEST_NOT_COMPLETE');
    const quick = { ...parsed.get('SUITE'), load: parsed.get('LOAD') },
      run = parsed.get('SOAK');
    check(validQuick(quick), 'TEST_NOT_COMPLETE');
    check(minutes ? validateRun(run) && run.minutes === minutes : !parsed.has('SOAK'), 'WRONG_DURATION');
    return { quick, run, minutes };
  }
  return { line, finish };
}

async function runTests(minutes) {
  const system = process.env.SystemRoot || '';
  check(isAbsolute(system), 'WINDOWS_REQUIRED');
  const exe = join(system, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const args = [
    '-NoProfile',
    '-NonInteractive',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    join(repo, 'scripts', 'start-g158-local.ps1'),
    '-TestOnly',
    '-SkipInstall',
  ];
  if (minutes) args.push('-SoakMinutes', String(minutes));
  const recorder = capture(minutes);
  const child = spawn(exe, args, {
    cwd: repo,
    windowsHide: false,
    stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, CHECKPOINT_DISABLE: '1', PRISMA_HIDE_UPDATE_MESSAGE: '1' },
  });
  const rows = createInterface({ input: child.stdout, crlfDelay: Infinity });
  rows.on('line', (s) => {
    recorder.line(s);
    if (!s.trimStart().startsWith('{"event":"http_request"')) console.log(s);
  });
  const status = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  return recorder.finish(status);
}
function print(s) {
  const r = view(s);
  console.log('G15.25 ' + r.status + ' | automated ' + r.phase + ' | build ' + r.build.slice(0, 12));
  console.log('Pending: ' + (r.pending.join(', ') || 'none'));
  if (r.quick)
    console.log('Passed: ' + r.quick.data.passed + ' tests | synthetic load: ' + r.quick.data.load.events);
  if (r.long) console.log('Long run: ' + JSON.stringify(r.long.data));
  if (r.short) console.log('Diagnostic: ' + JSON.stringify(r.short.data));
  for (const [key, v] of Object.entries(r.checks)) console.log(key + ' ' + (v.passed ? 'PASS' : 'FAIL'));
}
async function main() {
  const [action, arg, verdict] = process.argv.slice(2);
  const folder = localFolder();
  const build = sourceDigest();
  const store = evidenceStore(folder, build);
  let s = store.read();
  if (action === 'Status') {
    print(s);
    return;
  }
  if (action === 'Quick' || action === 'Soak') {
    const minutes = action === 'Soak' ? Number(arg) : 0;
    check(
      action !== 'Soak' || (Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_MINUTES),
      'INVALID_DURATION'
    );
    s = change(s, 'begin', { minutes });
    store.save(s);
    try {
      const results = await runTests(minutes);
      check(sourceDigest() === build, 'SOURCE_CHANGED');
      s = change(s, 'tested', results);
    } catch (e) {
      store.save(change(s, 'failed'));
      throw e;
    }
  } else if (action === 'Confirm') {
    check(['Pass', 'Fail'].includes(verdict), 'EXPLICIT_VERDICT_REQUIRED');
    s = change(s, 'confirm', { key: arg, passed: verdict === 'Pass' });
  } else if (action === 'Revoke') {
    s = change(s, 'revoke');
  } else if (action === 'Finalize') {
    if (view(s).pending.length) print(s);
    s = change(s, 'finalize');
  } else throw new LocalError('INVALID_ACTION');
  store.save(s);
  print(s);
  console.log('Report: ' + store.report);
  if (action === 'Soak' && view(s).pending.includes('PERFORMANCE'))
    throw new LocalError('PERFORMANCE_REVIEW_REQUIRED');
  if (action === 'Quick' || action === 'Soak') console.log('G15.25 AUTOMATED CHECKS PASS');
  if (action === 'Finalize') console.log('G15.25 STABLE LOCAL PASS');
}
if (process.argv[1] && relative(process.argv[1], fileURLToPath(import.meta.url)) === '')
  main().catch((e) => {
    console.error(
      'G15.25 BLOCKED ' + (e instanceof LocalError ? e.message : 'CHECK_SOURCE_WINDOWS_OR_EVIDENCE')
    );
    process.exitCode = 1;
  });
