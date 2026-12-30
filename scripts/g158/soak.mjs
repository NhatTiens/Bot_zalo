// Isolated Demo only. Each cycle exercises a real Worker transaction and checks the previous event finished.
import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { serve } from './server.mjs';
import { check } from './storage.mjs';
import { ownerEmail } from './database.mjs';
import { demoPush } from '../../apps/phone-pwa/rehearsal.mjs';
export async function soak(run, root, minutes, signal) {
  check(Number.isInteger(minutes) && minutes >= 1 && minutes <= 4320, 'INVALID_SOAK_WINDOW');
  const password = randomBytes(22).toString('hex');
  await run.setup(password);
  check(run.current().mode === 'DEMO', 'TEST_REQUIRES_DEMO');
  const push = demoPush(root);
  await run.use((ctx) =>
    serve(ctx, {
      port: 0,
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
        const start = performance.now(),
          end = start + minutes * 60000;
        let cycles = 0,
          peak = 0,
          last;
        do {
          check(!signal?.aborted, 'SOAK_STOPPED');
          const due = Math.min(end, performance.now() + 30000);
          await request('POST', path, { action: cycles % 2 ? 'repeat1511' : 'fresh1511' });
          cycles++;
          for (let i = 0; i < 30; i++) {
            await sleep(300);
            last = await request('GET', 'tutor-worker/operations');
            if (!last.metrics.load.pending) break;
          }
          const m = last.metrics;
          check(
            last.enabled &&
              Date.now() - Date.parse(last.heartbeat) < 60000 &&
              m.phase === 'WATCHING' &&
              !m.failures.WORKER &&
              !m.failures.API,
            'SOAK_HEALTH'
          );
          check(
            !m.load.pending &&
              m.received + m.duplicates === cycles &&
              !m.errors &&
              !m.overflows &&
              !m.backup.failed,
            'SOAK_INTAKE'
          );
          await phone.hub.pump();
          check(push.sent.length === Math.ceil(cycles / 2), 'SOAK_PUSH');
          peak = Math.max(peak, m.peak);
          if (cycles % 20 === 0)
            console.log(
              'G15.24 DEMO cycles=' + cycles + ' peakMiB=' + peak + ' intakeP95ms=' + m.timings.intake.p95
            );
          while (!signal?.aborted && performance.now() < due)
            await sleep(Math.min(1000, due - performance.now()));
        } while (performance.now() < end);
        check(!signal?.aborted, 'SOAK_STOPPED');
        const m = (await request('GET', 'tutor-worker/operations')).metrics;
        check(
          !m.backup.failed &&
            !m.phone.failedStore &&
            m.timings.tick.count > 0 &&
            !m.failures.API &&
            !m.failures.WORKER,
          'SOAK_HEALTH'
        );
        console.log(
          'G15.24 SOAK PASS ' +
            JSON.stringify({
              minutes,
              cycles,
              peakMiB: m.peak,
              memoryWarning: m.risk,
              heapGrowthMiB: m.growth,
              meanCpuLastWindow: m.samples.length
                ? Math.round((m.samples.reduce((sum, v) => sum + v.cpu, 0) / m.samples.length) * 10) / 10
                : null,
              compute: m.timings.compute,
              push: m.timings.push,
            })
        );
      },
    })
  );
  check(!signal?.aborted, 'SOAK_STOPPED');
}
