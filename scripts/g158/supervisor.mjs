import { fork, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { performance } from 'node:perf_hooks';
import { journal } from './operations.mjs';
import { budget, watchdog } from './watchdog.mjs';
import { localDocker, cleanEnv } from './docker.mjs';

// The outer Windows launcher owns both profile and launcher locks throughout this loop.
// Never find/stop a process by name, PID file, or port. Only a live ChildProcess handle qualifies.
export async function supervise({
  start,
  stopped,
  report,
  preflight = async () => true,
  now = () => performance.now(),
  wait = sleep,
  signal,
  log,
  poll = 1000,
}) {
  const retries = budget(now);
  let attempt = 0;
  const stopping = () => signal?.aborted || stopped();
  async function pause(ms) {
    const end = now() + ms;
    while (!stopping() && now() < end) await wait(Math.min(poll, end - now()));
    return !stopping();
  }
  while (!stopping()) {
    const guard = watchdog({ now });
    const child = start(attempt);
    let sent = false,
      killed = false;
    function send(command) {
      if (child.connected)
        try {
          child.send({ command }, () => {});
        } catch {}
    }
    const exit = await new Promise((done, reject) => {
      const timer = setInterval(() => {
        if (stopping()) {
          guard.stop();
          if (!sent) {
            sent = true;
            send('stop');
          }
          return;
        }
        const action = guard.check();
        if (action === 'request') send('restart');
        if (action === 'terminate' && !killed && child.exitCode === null && child.signalCode == null) {
          killed = true;
          child.kill();
        }
      }, poll);
      child.on('message', (m) => {
        guard.message(m);
        if (m?.kind === 'ready') report('DASHBOARD_READY_3088');
      });
      child.once('error', () => {
        if (!child.pid) {
          clearInterval(timer);
          reject(Error('SUPERVISOR_SPAWN'));
        }
      });
      child.once('exit', (code) => {
        clearInterval(timer);
        done(code);
      });
    });
    if (stopping()) return;
    const reason = guard.exit(exit);
    if (!reason) {
      if (exit !== 0) throw Error('REVIEW_RUNTIME');
      return;
    }
    log.add(reason);
    const ms = retries.request(reason);
    if (ms === null) {
      log.add('LIMIT');
      throw Error('RESTART_LIMIT');
    }
    report('RECOVERY_' + reason);
    if (!(await pause(ms))) return;
    if (!(await preflight(stopping, pause))) {
      if (stopping()) return;
      log.add('LIMIT');
      throw Error('CHECK_DOCKER');
    }
    if (stopping()) return;
    log.add('RESTART');
    attempt++;
  }
}
export async function ensureDocker(
  stopping,
  pause,
  probe = localDocker,
  open = () => {
    const exe = join(process.env.ProgramFiles || '', 'Docker', 'Docker', 'Docker Desktop.exe');
    if (isAbsolute(exe) && existsSync(exe)) {
      const proc = spawn(exe, [], { windowsHide: true, stdio: 'ignore' });
      proc.on('error', () => {});
      proc.unref();
    }
  }
) {
  let launched = false;
  for (let n = 0; n < 25 && !stopping(); n++) {
    try {
      await probe();
      return true;
    } catch (e) {
      if (!['START_DOCKER_DESKTOP', 'DOCKER_CONTEXT_UNAVAILABLE'].includes(e.message)) return false;
      if (!launched && !stopping() && e.message === 'START_DOCKER_DESKTOP') {
        launched = true;
        open();
      }
    }
    if (n !== 24 && !(await pause(5000))) break;
  }
  return false;
}
async function main() {
  const args = process.argv.slice(2),
    [mode, action, , , remember, origin, id, exe] = args;
  if (
    process.platform !== 'win32' ||
    !isAbsolute(process.env.LOCALAPPDATA ?? '') ||
    args.length !== 8 ||
    mode !== 'PERSONAL' ||
    action !== 'start' ||
    remember !== 'yes' ||
    !origin ||
    !/^[a-f0-9]{32}$/.test(id) ||
    !isAbsolute(exe) ||
    !/\\tailscale\.exe$/i.test(exe)
  )
    throw Error('INVALID_LAUNCH');
  const root = join(process.env.LOCALAPPDATA, 'AutoTutor', 'G158', 'PERSONAL');
  const stopped = () => {
    try {
      return readFileSync(join(root, 'launcher.id'), 'ascii') !== id || existsSync(join(root, 'stop-' + id));
    } catch {
      return true;
    }
  };
  if (stopped()) return;
  const ctl = new AbortController();
  for (const name of ['SIGTERM', 'SIGINT', 'SIGBREAK']) process.on(name, () => ctl.abort());
  const report = (code) => {
    try {
      writeFileSync(join(root, 'launcher.state'), new Date().toISOString() + ' ' + code);
    } catch {}
  };
  // Re-open after every exit so journal entries written by the previous process are retained.
  await supervise({
    stopped,
    report,
    signal: ctl.signal,
    log: { add: (k) => journal(root).add(k) },
    preflight: ensureDocker,
    start: (n) =>
      fork(new URL('./cli.mjs', import.meta.url), [...args, String(n)], {
        env: cleanEnv(),
        execArgv: [],
        windowsHide: true,
        stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
      }),
  });
}
if (process.argv[1] && relative(process.argv[1], fileURLToPath(import.meta.url)) === '')
  main().catch((e) => {
    console.error(
      'G15.24 ' +
        (['INVALID_LAUNCH', 'SUPERVISOR_SPAWN', 'REVIEW_RUNTIME', 'RESTART_LIMIT', 'CHECK_DOCKER'].includes(
          e.message
        )
          ? e.message
          : 'SUPERVISOR_STOPPED')
    );
    process.exitCode = 1;
  });
