// Only invoked inside the disposable Demo lifecycle. Never restart Docker,
// enumerate system processes or alter user-owned workspaces during a drill.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { serve } from '../g158/server.mjs';
import { ownerEmail, withDb } from '../g158/database.mjs';
import { check } from '../g158/storage.mjs';
import { demoPush } from '../../apps/phone-pwa/rehearsal.mjs';
import { blank, view } from './acceptance.mjs';

export async function drill(run, root) {
  const password = randomBytes(22).toString('hex');
  await run.setup(password);
  const saved = run.current();
  check(saved.mode === 'DEMO', 'DEMO_ONLY');
  const stop = new AbortController(),
    push = demoPush(root);
  let reason,
    owner,
    count = 0;
  await run.use(async (ctx) => {
    check(ctx.s.mode === 'DEMO' && saved.active === ctx.s.active, 'DEMO_ONLY');
    owner = ctx.actor.wid;
    // Closing a connection inside BEGIN must discard the uncommitted change.
    await withDb(ctx.db, async (c) => {
      await c.query('BEGIN');
      const r = await c.query(
        'UPDATE worker_controls SET enabled=false WHERE workspace_id=$1 RETURNING enabled',
        [owner]
      );
      assert.equal(r.rows[0].enabled, false);
    });
    await withDb(ctx.db, async (c) => {
      const r = await c.query('SELECT enabled FROM worker_controls WHERE workspace_id=$1', [owner]);
      assert.equal(r.rows[0].enabled, true);
    });
    await serve(ctx, {
      port: 0,
      signal: stop.signal,
      managed: true,
      opsRoot: root,
      phoneOptions: push.phoneOptions,
      recover: (r) => {
        reason = r;
        stop.abort();
      },
      onReady: async ({ worker }) => {
        worker.tick = async () => {
          count++;
          throw Error('EXPECTED_DEMO_TICK_FAILURE');
        };
        await once(stop.signal, 'abort', { signal: AbortSignal.timeout(45000) });
      },
    });
    assert.equal(ctx.copies.status().failed, false);
  });
  assert.equal(reason, 'WORKER_DOWN');
  assert.equal(count, 4);
  assert.equal(run.current().active, saved.active);
  await run.use(async (ctx) => {
    assert.equal(ctx.actor.wid, owner);
    const release = () => view(blank('e'.repeat(64)));
    await serve(ctx, {
      port: 0,
      attempt: 1,
      managed: true,
      opsRoot: root,
      phoneOptions: push.phoneOptions,
      release,
      onReady: async ({ base }) => {
        async function req(path, body, token, method = body ? 'POST' : 'GET') {
          return fetch(base + '/api/v1/' + path, {
            method,
            redirect: 'error',
            signal: AbortSignal.timeout(15000),
            headers: {
              origin: base,
              'x-workspace-id': owner,
              ...(token ? { authorization: 'Bearer ' + token } : {}),
              ...(body ? { 'content-type': 'application/json' } : {}),
            },
            body: body ? JSON.stringify(body) : undefined,
          });
        }
        const op = 'tutor-worker/operations';
        const auth = await req('auth/login', {
          email: ownerEmail,
          password,
          deviceLabel: 'Synthetic recovery',
        });
        assert.equal(auth.ok, true);
        const login = await auth.json();
        const refresh = await req('auth/refresh', { refreshToken: login.refreshToken });
        assert.ok(refresh.ok);
        const now = await refresh.json();
        assert.ok(now.accessToken && now.refreshToken !== login.refreshToken);
        const blocked = await req(op);
        assert.equal(blocked.status, 401);
        await blocked.arrayBuffer();
        for (const method of ['POST', 'PUT', 'DELETE']) {
          const r = await req(op, { action: 'finalize' }, now.accessToken, method);
          assert.ok([400, 403, 404, 405].includes(r.status));
          await r.arrayBuffer();
        }
        const res = await req(op, null, now.accessToken);
        assert.equal(res.status, 200);
        const status = await res.json(),
          m = status.metrics;
        assert.equal(status.enabled, true);
        assert.equal(m.phase, 'IDLE');
        assert.equal(m.release.status, 'RC');
        assert.equal(m.release.checks.S07, undefined);
        assert.equal(m.attempt, 1);
        assert.equal(m.failures.WORKER, 0);
        assert.ok(m.history.some((h) => h.kind === 'WORKER_DOWN'));
        assert.ok(m.history.some((h) => h.kind === 'RECOVERED'));
        assert.doesNotMatch(
          JSON.stringify(status),
          /owner@|tutor_dev|\.zatbak|accessToken|refreshToken|\.bin|pq:|pu:|[A-Z]:\\/
        );
        assert.equal(push.sent.length, 0);
      },
    });
  });
}
