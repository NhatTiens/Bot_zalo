// Isolated Demo only. Each cycle exercises a real Worker transaction and checks the previous event finished.
import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { serve } from './server.mjs';
import { check } from './storage.mjs';
import { ownerEmail } from './database.mjs';
import { recorder, validateCycle } from '../g1525/duration.mjs';
import { demoPush } from '../../apps/phone-pwa/rehearsal.mjs';
export async function soak(run, root, minutes, signal) {
  check(Number.isInteger(minutes) && minutes >= 1 && minutes <= 4320, 'INVALID_SOAK_WINDOW');
  const password = randomBytes(22).toString('hex');
  await run.setup(password);
  check(run.current().mode === 'DEMO', 'TEST_REQUIRES_DEMO');
  const push = demoPush(root);
  const samples = recorder(minutes);
  let result;
  await run.use((ctx) =>
    serve(ctx, {
      port: 0,
      onTiming: samples.observe,
      signal,
      opsRoot: root,
      phoneOptions: push.phoneOptions,
      onReady: async ({ base, actor, phone }) => {
        let token = '',
          refreshToken = '';
        const path = 'integrations/zalo/personal';
        async function request(method, name, body, retry = true) {
          const res = await fetch(base + '/api/v1/' + name, {
            method,
            signal: AbortSignal.timeout(15000),
            headers: {
              origin: base,
              ...(body ? { 'content-type': 'application/json' } : {}),
              ...(token && !name.startsWith('auth/')
                ? { authorization: 'Bearer ' + token, 'x-workspace-id': actor.wid }
                : {}),
            },
            body: body ? JSON.stringify(body) : undefined,
          });
          if (res.status === 401 && retry && !name.startsWith('auth/')) {
            await res.arrayBuffer();
            const update = await request('POST', 'auth/refresh', { refreshToken }, false);
            token = update.accessToken;
            refreshToken = update.refreshToken;
            return request(method, name, body, false);
          }
          check(res.ok, 'SOAK_REQUEST_FAILED');
          return res.json();
        }
        const login = await request('POST', 'auth/login', {
          email: ownerEmail,
          password,
          deviceLabel: 'Isolated soak',
        });
        token = login.accessToken;
        refreshToken = login.refreshToken;
        await push.enroll({ request, phone });
        await request('POST', path, { action: 'connect' });
        const state = await request('GET', path);
        check(state.demo && state.items.length, 'TEST_REQUIRES_DEMO');
        await request('POST', path, { action: 'watch', groups: [state.items[0].key], epoch: state.epoch });
        async function until(due) {
          while (performance.now() < due) {
            check(!signal?.aborted, 'SOAK_STOPPED');
            await sleep(Math.min(1000, Math.max(1, Math.ceil(due - performance.now()))));
          }
          check(!signal?.aborted, 'SOAK_STOPPED');
        }
        // Do not include migrations, login or QR setup in the idle interval.
        await until(performance.now() + 5000);
        const idleStart = performance.now(),
          idleWall = Date.now(),
          cpu = process.cpuUsage();
        await until(idleStart + 30000);
        const used = process.cpuUsage(cpu),
          idleMs = performance.now() - idleStart;
        check(Math.abs(Date.now() - idleWall - idleMs) < 5000 && idleMs < 45000, 'SOAK_INTERRUPTED');
        const idlePercent = Math.ceil(((used.user + used.system) / idleMs / 10) * 100) / 100;
        const start = performance.now();
        samples.pulse(start, Date.now());
        const pulse = () => samples.pulse(performance.now(), Date.now());
        const status = () => request('GET', 'tutor-worker/operations');
        let cycles = 0;
        while (cycles < minutes * 2) {
          await until(start + cycles * 30000);
          pulse();
          await request('POST', path, { action: cycles % 2 ? 'repeat1511' : 'fresh1511' });
          cycles++;
          let last;
          for (let i = 0; i < 40; i++) {
            await sleep(300);
            last = await status();
            if (!last.metrics.load.pending) break;
          }
          validateCycle(last, cycles);
          await phone.hub.pump();
          check(push.sent.length === Math.ceil(cycles / 2), 'SOAK_PUSH');
          if (cycles % 20 === 0)
            console.log(
              'G15.25 DEMO cycles=' +
                cycles +
                ' peakMiB=' +
                last.metrics.peak +
                ' intakeP95ms=' +
                last.metrics.timings.intake.p95
            );
        }
        await until(start + minutes * 60000);
        const endState = await status();
        pulse();
        validateCycle(endState, cycles);
        const m = endState.metrics;
        check(
          m.timings.tick.count > 0 && !m.phone.pending && !m.phone.failed && m.phone.accepted === minutes,
          'SOAK_HEALTH'
        );
        result = samples.finish({
          cycles,
          fresh: m.received,
          repeats: m.duplicates,
          peakMiB: m.peak,
          errors: m.errors,
          memoryWarning: m.memoryWarning,
          dropped: m.load.dropped,
          idlePercent,
          idleSeconds: Math.floor(idleMs / 1000),
          backups: m.backups,
        });
      },
    })
  );
  check(!signal?.aborted && result, 'SOAK_STOPPED');
  return result;
}
