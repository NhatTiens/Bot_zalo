import { exact, requireOk } from '../../apps/phone-pwa/rules.mjs';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { atomic } from './storage.mjs';

// A fresh nonce binds opt-in to the encrypted device store. Starting without the
// phone service or changing generation revokes consent without decrypting it.
export function consentFile(root) {
  const path = join(root, 'auto-watch.id');
  return {
    read() {
      try {
        return readFileSync(path, 'ascii');
      } catch {
        return null;
      }
    },
    write(id) {
      if (id) atomic(path, Buffer.from(id));
      else rmSync(path, { force: true });
    },
  };
}
const equal = (a, b) =>
  Array.isArray(a) &&
  a.length > 0 &&
  a.length === b.length &&
  new Set(a).size === a.length &&
  a.every((k) => b.includes(k));
const ready = (s) => s.demo || (s.remember && s.hasSaved && s.warning !== 'VAULT_ERROR');
const retryable = ['DISCONNECTED', 'GROUP_LOAD_FAILED', 'LISTENER_FAILED', 'PROVIDER_ERROR', 'LOGIN_FAILED'];
export function coordinator({
  bridge,
  hub,
  state,
  managed = false,
  route = () => null,
  consent,
  now = Date.now,
  onNotice = () => {},
}) {
  let plan = hub.watch(),
    next = 0,
    tries = 0,
    notice = null,
    closed = false,
    run = managed,
    failedAt = null,
    stable = 0,
    routeDown = null,
    stale = false;
  if (!plan?.nonce || plan.nonce !== consent.read()) plan = null;
  function clear(reason = null) {
    plan = null;
    run = false;
    tries = next = stable = 0;
    notice = reason;
    try {
      consent.write(null);
    } finally {
      if (hub.watch()) hub.saveWatch(null);
    }
  }
  function health(k) {
    try {
      onNotice(k);
      hub.alert(k);
    } catch {}
  }
  function cancel(k) {
    try {
      clear(k);
    } finally {
      bridge.close();
      if (k !== 'WORKER' || failedAt === null) health(k);
    }
  }
  const fresh = (x) => !!x.hb && now() - x.hb < 60000 && now() - x.hb >= -5000;
  async function status() {
    const x = await state(),
      s = bridge.snapshot();
    return {
      phase: s.phase,
      worker: x.worker,
      bot: x.bot,
      enabled: x.enabled && fresh(x),
      heartbeat: x.hb,
      selected: s.selected.length,
      received: s.received,
      matched: s.matched,
      duplicates: s.duplicates,
      errors: s.errors,
      last: s.last,
      managed,
      route: route(),
      armed: !!plan,
      automatic: !!plan && run,
      notice,
      retryAt: next || null,
      canArm: !!(
        s.phase === 'WATCHING' &&
        s.tag &&
        ready(s) &&
        x.enabled &&
        fresh(x) &&
        equal(s.selected, x.groups)
      ),
    };
  }
  async function admin(b) {
    if (b?.action === 'arm') {
      exact(b, ['action', 'confirm']);
      requireOk(b.confirm === true);
      const before = bridge.snapshot(),
        x = await state(),
        s = bridge.snapshot();
      requireOk(
        !closed &&
          before.epoch === s.epoch &&
          s.phase === 'WATCHING' &&
          s.tag &&
          ready(s) &&
          x.enabled &&
          fresh(x) &&
          equal(s.selected, x.groups),
        409
      );
      const choice = { nonce: randomUUID(), tag: s.tag, groups: [...s.selected], version: x.controlVersion };
      consent.write(choice.nonce);
      hub.saveWatch(choice);
      plan = choice;
      run = true;
      tries = next = stable = 0;
      notice = null;
    } else if (b?.action === 'disarm') {
      exact(b, ['action']);
      const active = run;
      clear();
      if (active && bridge.snapshot().phase !== 'WATCHING') bridge.close();
    } else if (b) return hub.admin(b);
    return { ...hub.admin(), monitor: await status() };
  }
  async function step() {
    if (closed) return;
    const p = plan;
    if (p && consent.read() !== p.nonce) return cancel('SESSION');
    let x;
    try {
      x = await state();
    } catch {
      failedAt ??= now();
      if (now() - failedAt >= 30000 && plan) cancel('WORKER');
      return;
    }
    if (closed) return;
    if (failedAt !== null && now() - failedAt >= 15000) health('WORKER');
    failedAt = null;
    if (route() === false) {
      routeDown ??= now();
      if (now() - routeDown >= 30000) health('ROUTE');
    } else routeDown = null;
    if (stale && x.enabled && fresh(x)) health('WORKER');
    stale = x.enabled && !fresh(x);
    const s = bridge.snapshot();
    if (s.phase === 'SESSION_EXPIRED') health('SESSION');
    if (retryable.includes(s.phase)) health('CONNECTION');
    if (!p || p !== plan) return;
    if (!x.enabled || !fresh(x) || x.controlVersion !== p.version) return cancel('WORKER');
    if (!equal(p.groups, x.groups)) return cancel('GROUPS');
    if (!run) return;
    if (!ready(s) || ['SESSION_EXPIRED', 'QR', 'SCANNED', 'SDK_UNAVAILABLE', 'PAUSED'].includes(s.phase))
      return cancel('SESSION');
    if (s.phase === 'READY' || s.phase === 'WATCHING') {
      if (s.tag !== p.tag || !equal(s.selected, p.groups)) return cancel('GROUPS');
      if (s.phase === 'READY') {
        if (!bridge.watch(p.groups, s.epoch, true)) return cancel('GROUPS');
      } else {
        stable ||= now();
        if (now() - stable >= 60000) tries = 0;
      }
      notice = null;
      next = 0;
      return;
    }
    stable = 0;
    if (s.phase !== 'IDLE' && !retryable.includes(s.phase)) return;
    if (tries >= 6) return cancel('CONNECTION');
    if (s.phase !== 'IDLE' && !next) {
      notice = 'CONNECTION';
      next = now() + Math.min(120000, 5000 * 2 ** tries);
    }
    if (next > now()) return;
    tries++;
    next = 0;
    bridge.connect(true, p.groups, true);
  }
  return {
    status,
    inspect:()=>({armed:!!plan,automatic:!!plan&&run,retryAt:next||null,tries,notice,route:route()}),
    admin,
    clear,
    step,
    close() {
      closed = true;
    },
    pause() {
      try {
        clear();
      } finally {
        bridge.close();
      }
    },
  };
}
