import { randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  fingerprint,
  requireOk,
  defaults,
  validatePolicy,
  summary,
  eligible,
  priority,
  quiet,
  subscription,
  exact,
  uuid,
} from './rules.mjs';
const DAY = 86400000,
  TTL = 120000,
  LIMIT = 100;
const safeDevice = ({ id, platform, at, last, status, grants = [] }) => ({
  id,
  platform,
  at,
  last,
  status,
  grants: [...grants],
});
const rights = ['history', 'planning', 'finance', 'profiles', 'edit', 'pause', 'health', 'feedback', 'quick'];
const required = new Map(
  Object.entries({
    history: 'history',
    feedback: 'feedback',
    quick: 'quick',
    calendar: 'planning',
    income: 'finance',
    profiles: 'profiles',
    save: 'edit',
    drop: 'edit',
    preferences: 'edit',
    pause: 'pause',
    system: null,
  })
);
// Queue is intentionally volatile. Commit the redacted inbox and reservations
// before delivery. Never replay pending/unknown notifications on a restart.
export function createHub({ mode, origin, store, provider, allowed, features, observe=()=>{}, now = Date.now }) {
  let data = store.load();
  if (!data) {
    data = { version: 1, keys: provider.generate(), policy: { ...defaults }, devices: [], history: [] };
    store.save(data);
  }
  let pair = null,
    busy = null,
    stopped = false,
    failed = false,
    revision = 0,
    lastTest = null,
    queue = [];
  const totals = { accepted: 0, skipped: 0, expired: 0, failed: 0, retries: 0 };
  function live() {
    requireOk(!stopped && !failed, 503);
  }
  function commit(next) {
    live();
    try {
      store.save(next);
      data = next;
    } catch (e) {
      failed = true;
      queue = [];
      pair = null;
      throw e;
    }
  }
  const devices = () => data.devices;
  const device = (id) => devices().find((d) => d.id === id);
  const history = () => data.history.filter((h) => h.at > now() - DAY);
  function prune() {
    const h = history();
    if (h.length !== data.history.length) commit({ ...data, history: h });
  }
  function remove(id) {
    requireOk(device(id), 404);
    commit({
      ...data,
      devices: devices().filter((d) => d.id !== id),
      history: history()
        .map((h) => ({ ...h, targets: h.targets.filter((k) => k !== id) }))
        .filter((h) => h.targets.length),
    });
    queue = queue.filter((q) => q.did !== id);
  }
  function auth(token) {
    live();
    requireOk(typeof token === 'string' && /^[a-zA-Z0-9_-]{43}$/.test(token), 401);
    const hash = fingerprint(token),
      d = devices().find((k) => k.hash === hash);
    requireOk(d, 401);
    return d;
  }
  function pairDevice(body) {
    live();
    exact(body, ['code', 'platform', 'subscription']);
    requireOk(pair && pair.until > now() && pair.left > 0, 403);
    pair.left--;
    requireOk(
      typeof body.code === 'string' &&
        /^\d{8}$/.test(body.code) &&
        timingSafeEqual(Buffer.from(body.code), Buffer.from(pair.code)),
      403
    );
    requireOk(['iPhone', 'Android', 'Web'].includes(body.platform));
    const sub = subscription(body.subscription);
    const old = devices().find((d) => d.sub.endpoint === sub.endpoint);
    requireOk(old || devices().length < 5, 409);
    const token = randomBytes(32).toString('base64url');
    const d = {
      id: randomUUID(),
      platform: body.platform,
      at: now(),
      hash: fingerprint(token),
      sub,
      last: null,
      status: 'NEW',
    };
    if (old) remove(old.id);
    pair = null;
    commit({ ...data, devices: [...devices(), d] });
    return { token };
  }
  function inbox(token) {
    const d = auth(token);
    prune();
    return {
      mode,
      device: safeDevice(d),
      stars: (d.stars ?? []).map((x) => x.id),
      enabled: data.policy.enabled,
      quiet: quiet(data.policy, now()),
      items: data.history
        .filter((h) => h.targets.includes(d.id) && (!h.offer.health || d.grants?.includes('health')))
        .map(({ at, offer, high }) => ({ ...offer, at, high })),
    };
  }
  function status() {
    live();
    prune();
    return {
      mode,
      origin,
      policy: data.policy,
      devices: devices().map(safeDevice),
      quiet: quiet(data.policy, now()),
      totals: { ...totals },
      pending: queue.length,
    };
  }
  function record(list, targets, source) {
    const at = now(),
      p = data.policy,
      kept = history(),
      seen = new Set(kept.map((h) => h.offer.id)),
      add = [],
      jobs = [];
    for (const offer of list) {
      if (seen.has(offer.id)) continue;
      seen.add(offer.id);
      if (!targets.length || !eligible(offer, p, at) || jobs.length + queue.length + targets.length > 250) {
        totals.skipped++;
        continue;
      }
      const high = !!offer.test || priority(offer, p);
      add.push({ at, offer, targets, high });
      for (const did of targets) jobs.push({ did, offer, high, at, source, revision, next: at, attempt: 0 });
    }
    if (!add.length) return;
    add.sort((x, y) => Number(y.high) - Number(x.high));
    const next = [...add, ...kept].slice(0, LIMIT);
    commit({ ...data, history: next });
    queue.push(...jobs);
    queue.sort((x, y) => Number(y.high) - Number(x.high));
  }
  function enqueue(matches, source) {
    if (stopped || failed || !devices().length || !matches.length) return;
    // Only called by the post-commit MATCHED branch of the personal worker.
    record(
      matches.map(summary),
      devices().map((d) => d.id),
      source
    );
  }
  function admin(body) {
    live();
    if (!body) return status();
    switch (body.action) {
      case 'access': {
        exact(body, ['action', 'id', 'grants']);
        const g = body.grants,
          d = device(body.id);
        requireOk(d, 404);
        requireOk(
          Array.isArray(g) &&
            g.length <= rights.length &&
            new Set(g).size === g.length &&
            g.every((x) => rights.includes(x)) &&
            (!g.includes('edit') || g.includes('profiles')) &&
            (!g.includes('feedback') || g.includes('history')) &&
            (!g.includes('quick') || g.includes('history'))
        );
        commit({
          ...data,
          devices: devices().map((x) =>
            x === d
              ? {
                  ...x,
                  grants: [...g],
                  grantVersion: (x.grantVersion ?? 0) + 1,
                  stars: g.includes('history') ? x.stars : x.stars?.filter((o) => !o.archived),
                }
              : x
          ),
        });
        break;
      }
      case 'code': {
        exact(body, ['action']);
        pair = { code: String(randomInt(100000000)).padStart(8, '0'), until: now() + 300000, left: 5 };
        return { code: pair.code, until: pair.until };
      }
      case 'cancel':
        exact(body, ['action']);
        pair = null;
        break;
      case 'revoke':
        exact(body, ['action', 'id']);
        remove(body.id);
        pair = null;
        break;
      case 'policy':
        exact(body, ['action', 'policy']);
        commit({ ...data, policy: validatePolicy(body.policy) });
        revision++;
        totals.skipped += queue.length;
        queue = [];
        break;
      case 'test':
        exact(body, ['action', 'id']);
        requireOk(device(body.id), 404);
        requireOk(lastTest === null || now() - lastTest >= 10000, 429);
        requireOk(data.policy.enabled && !quiet(data.policy, now()), 409);
        requireOk(queue.length < 250, 429);
        record([{ id: randomUUID(), test: true }], [body.id], null);
        lastTest = now();
        break;
      default:
        requireOk(false);
    }
    return status();
  }
  function valid(q) {
    return (
      !stopped &&
      !failed &&
      q.revision === revision &&
      !!device(q.did) &&
      (!q.offer.health || device(q.did).grants?.includes('health')) &&
      q.at + TTL > now() &&
      eligible(q.offer, data.policy, now()) &&
      data.history.some((h) => h.offer.id === q.offer.id)
    );
  }
  function update(id, status) {
    if (stopped || failed || !device(id)) return;
    commit({ ...data, devices: devices().map((d) => (d.id === id ? { ...d, last: now(), status } : d)) });
  }
  async function dispatch(q) {
    if (!valid(q)) {
      totals.skipped++;
      return;
    }
    let ok = false;
    try {
      ok = await allowed(q.source);
    } catch {}
    if (!ok || !valid(q)) {
      totals.skipped++;
      update(q.did, 'BLOCKED');
      return;
    }
    let result;
    const payload = {
      v: 1,
      id: q.offer.id,
      high: q.high,
      test: !!q.offer.test,
      ...(q.offer.health ? { health: true } : {}),
      demo: mode === 'DEMO',
    };
    try {
      // First dispatch only. Monotonic start stays inside the local volatile queue.
      if(!q.attempt&&Number.isFinite(q.source?.started)) observe('push',performance.now()-q.source.started);
      result = await provider.send({
        sub: device(q.did).sub,
        keys: data.keys,
        payload,
        seconds: Math.ceil((q.at + TTL - now()) / 1000),
      });
    } catch {
      result = { status: 0 };
    }
    if (stopped || failed || !device(q.did)) return;
    const status = result.status;
    if (status >= 200 && status < 300) {
      totals.accepted++;
      update(q.did, 'ACCEPTED');
      return;
    }
    if (status === 404 || status === 410) {
      remove(q.did);
      totals.expired++;
      return;
    }
    // An ambiguous network failure can already have reached the provider.
    // Only retry an explicit rate limit or server error, at most twice.
    const delay = Math.max(q.attempt ? 20000 : 5000, result.after || 0);
    if (
      (status === 429 || (status >= 500 && status < 600)) &&
      q.attempt < 2 &&
      now() + delay < q.at + TTL &&
      valid(q)
    ) {
      totals.retries++;
      queue.push({ ...q, attempt: q.attempt + 1, next: now() + delay });
      update(q.did, 'RETRY');
      return;
    }
    totals.failed++;
    update(q.did, status === 0 ? 'UNKNOWN' : status === 401 || status === 403 ? 'AUTH' : 'FAILED');
  }
  async function drain() {
    while (!stopped && !failed) {
      const i = queue.findIndex((q) => q.next <= now());
      if (i === -1) break;
      await dispatch(queue.splice(i, 1)[0]);
    }
  }
  function pump() {
    if (!busy && queue.length)
      busy = drain().finally(() => {
        busy = null;
      });
    return busy ?? Promise.resolve();
  }
  // Never accept a device ID or permissions from a phone.
  const inFlight = new Set();
  async function panel(token, b) {
    const d = auth(token),
      grants = d.grants ?? [],
      id = d.id;
    requireOk(b && typeof b.action === 'string');
    const guard = () => {
      const cur = auth(token);
      requireOk(cur.id === id && cur.grantVersion === d.grantVersion, 403);
    };
    requireOk(!inFlight.has(id), 429);
    inFlight.add(id);
    try {
      if (b.action === 'stars') {
        exact(b, ['action']);
        return { items: (d.stars ?? []).map((x) => x.offer) };
      }
      if (b.action === 'star') {
        exact(b, ['action', 'id', 'value']);
        requireOk(uuid(b.id) && typeof b.value === 'boolean');
        const stars = (d.stars ?? []).filter((x) => x.id !== b.id);
        if (b.value) {
          requireOk(stars.length < 50, 409);
          const h = history().find((x) => x.offer.id === b.id && x.targets.includes(id) && !x.offer.test);
          requireOk(h || grants.includes('history'), 403);
          const offer = h
            ? { ...h.offer, at: h.at, high: h.high, status: 'MATCHED' }
            : await features({ action: 'one', id: b.id }, guard);
          requireOk(offer, 404);
          stars.unshift({ id: b.id, offer, archived: !h });
        }
        guard();
        commit({ ...data, devices: devices().map((x) => (x.id === id ? { ...x, stars } : x)) });
        return { ok: true };
      }
      requireOk(required.has(b.action), 400);
      const right = required.get(b.action);
      requireOk(!right || grants.includes(right), 403);
      const result = await features(b, guard);
      guard();
      if (b.action === 'history' && !grants.includes('feedback') && Array.isArray(result?.items))
        return { ...result, items: result.items.map(({ preference, ...offer }) => offer) };
      return result;
    } finally {
      inFlight.delete(id);
    }
  }
  const notified = new Map();
  function alert(kind) {
    live();
    if (
      !['SESSION', 'CONNECTION', 'WORKER', 'ROUTE', 'GROUPS','MEMORY','RECOVERED','BACKUP_FAILED','OVERFLOW','PROCESSING'].includes(kind) ||
      now() - (notified.get(kind) ?? -Infinity) < 900000
    )
      return;
    const ids = devices()
      .filter((d) => d.grants?.includes('health'))
      .map((d) => d.id);
    if (!ids.length || !data.policy.enabled || quiet(data.policy, now())) return;
    record([{ id: randomUUID(), test: true, health: kind }], ids, null);
    notified.set(kind, now());
  }
  return {
    panel,
    alert,
    counters(){return {...totals,pending:queue.length,busy:!!busy,failedStore:failed}},
    watch() {
      live();
      return data.watch ?? null;
    },
    saveWatch(watch) {
      commit({ ...data, watch });
    },
    admin,
    pairDevice,
    inbox,
    unlink(token) {
      remove(auth(token).id);
      return { ok: true };
    },
    info() {
      live();
      return { mode, publicKey: data.keys.publicKey };
    },
    enqueue,
    pump,
    prune,
    async close() {
      stopped = true;
      queue = [];
      pair = null;
      await busy;
    },
  };
}
