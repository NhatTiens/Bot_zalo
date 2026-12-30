import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { cleanEnv } from './docker.mjs';
import { check } from './storage.mjs';
const dest = 'http://127.0.0.1:3189';
// Only inspect 9443. Do not adopt, stop or rewrite unrelated Serve handlers.
export function inspect(config, host) {
  if (!config || typeof config !== 'object' || Array.isArray(config) || !host.endsWith('.ts.net:9443'))
    return 'conflict';
  let seen = 0,
    bad = false;
  function scan(c) {
    if (!c || typeof c !== 'object') {
      bad = true;
      return;
    }
    const here = (k) => k.endsWith(':9443');
    if (Object.entries(c.AllowFunnel ?? {}).some(([k, on]) => here(k) && on)) bad = true;
    const web = Object.keys(c.Web ?? {}).filter(here);
    const tcp = c.TCP?.['9443'];
    if (web.length || tcp) {
      const h = c.Web?.[host]?.Handlers;
      if (
        !tcp?.HTTPS ||
        tcp.TCPForward ||
        web.length !== 1 ||
        !h ||
        Object.keys(h).length !== 1 ||
        h['/']?.Proxy?.replace(/\/$/, '') !== dest
      )
        bad = true;
      seen++;
    }
    for (const item of Object.values(c.Foreground ?? {})) scan(item);
  }
  scan(config);
  return bad || seen > 1 ? 'conflict' : seen ? 'ready' : 'free';
}
export function routeManager(origin, exe, io = {}) {
  const { host } = new URL(origin),
    opts = { env: cleanEnv(), windowsHide: true };
  const read =
    io.read ??
    (async () =>
      JSON.parse(
        (await promisify(execFile)(exe, ['serve', 'status', '--json'], { ...opts, timeout: 5000 })).stdout
      ));
  const start = io.start ?? (() => spawn(exe, ['serve', '--https=9443', dest], { ...opts, stdio: 'ignore' }));
  let child = null,
    closed = false,
    timer,
    busy,
    ready = null,
    tries = 0,
    waitUntil = 0;
  async function refresh() {
    if (closed) return;
    const result = inspect(await read(), host);
    if (closed) return;
    if (result === 'conflict') {
      ready = false;
      return;
    }
    if (result === 'ready') {
      ready = true;
      tries = 0;
      return;
    }
    ready = false;
    if (child || Date.now() < waitUntil || tries >= 6) return;
    tries++;
    waitUntil = Date.now() + Math.min(120000, 3000 * 2 ** tries);
    const proc = (child = start());
    const done = () => {
      if (child === proc) {
        child = null;
        ready = false;
      }
    };
    proc.once('exit', done);
    proc.once('error', done);
  }
  function poll() {
    return (busy ??= refresh()
      .catch(() => {
        ready = false;
      })
      .finally(() => {
        busy = null;
      }));
  }
  return {
    async open() {
      const result = inspect(await read(), host);
      check(result !== 'conflict', 'TAILSCALE_9443_CONFLICT');
      await poll();
      timer = setInterval(poll, 10000);
      timer.unref();
    },
    ready: () => ready,
    async close() {
      closed = true;
      clearInterval(timer);
      await busy;
      if (child) child.kill();
    },
  };
}
