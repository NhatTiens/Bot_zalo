import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { PhoneError, requireOk, phoneConfig } from './rules.mjs';
import { phoneStore } from './store.mjs';
import { createHub } from './hub.mjs';

const types = {
  '/': 'text/html; charset=utf-8',
  '/dashboard.js': 'text/javascript; charset=utf-8',
  '/ui.js': 'text/javascript; charset=utf-8',
  '/sw.js': 'text/javascript; charset=utf-8',
  '/ui.css': 'text/css; charset=utf-8',
  '/manifest.webmanifest': 'application/manifest+json',
  '/192.png': 'image/png',
  '/512.png': 'image/png',
  '/180.png': 'image/png',
};
function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}
async function body(req) {
  requireOk(req.headers['content-type']?.split(';')[0] === 'application/json', 415);
  requireOk(Number(req.headers['content-length'] ?? 0) <= 4096, 413);
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    requireOk(size <= 4096, 413);
    chunks.push(c);
  }
  try {
    return JSON.parse(Buffer.concat(chunks));
  } catch {
    throw new PhoneError(400);
  }
}
export function phoneServer(origin, hub) {
  const host = new URL(origin).host;
  const files = new Map(
    Object.entries(types).map(([path, mime]) => [
      path,
      {
        mime,
        bytes: readFileSync(new URL('./public' + (path === '/' ? '/index.html' : path), import.meta.url)),
      },
    ])
  );
  if (hub.info().mode === 'DEMO') {
    const manifest = files.get('/manifest.webmanifest');
    const m = JSON.parse(manifest.bytes);
    manifest.bytes = Buffer.from(
      JSON.stringify({ ...m, name: 'Lớp mới · Mô phỏng', short_name: 'Lớp Demo' })
    );
    const html = files.get('/');
    html.bytes = Buffer.from(html.bytes.toString('utf8').replace('content="Lớp mới"', 'content="Lớp Demo"'));
  }
  const server = createServer({ maxHeaderSize: 8192 }, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; connect-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; manifest-src 'self'; worker-src 'self'"
    );
    try {
      const h = req.headers;
      requireOk(
        !('tailscale-funnel-request' in h) &&
          (!h.origin || h.origin === origin) &&
          (h['x-forwarded-host'] ?? h.host) === host &&
          (!h['x-forwarded-proto'] || h['x-forwarded-proto'] === 'https'),
        403
      );
      const path = req.url,
        method = req.method;
      if (method === 'GET' && files.has(path)) {
        const file = files.get(path);
        res.writeHead(200, { 'Content-Type': file.mime });
        return res.end(file.bytes);
      }
      requireOk(!h['sec-fetch-site'] || h['sec-fetch-site'] === 'same-origin', 403);
      if (method === 'GET' && path === '/m/info') return json(res, 200, hub.info());
      const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(h.authorization ?? '')?.[1];
      if (method === 'GET' && path === '/m/inbox') return json(res, 200, hub.inbox(token));
      if (method === 'POST' && ['/m/pair', '/m/unlink', '/m/panel'].includes(path)) {
        requireOk(h.origin === origin, 403);
        const input = await body(req);
        if (path === '/m/panel') return json(res, 200, await hub.panel(token, input));
        return json(res, 200, path === '/m/pair' ? hub.pairDevice(input) : hub.unlink(token));
      }
      throw new PhoneError(404);
    } catch (e) {
      req.resume();
      if (!res.headersSent) json(res, e instanceof PhoneError ? e.status : 503, { ok: false });
    }
  });
  server.requestTimeout = 12000;
  server.headersTimeout = 8000;
  server.maxConnections = 32;
  server.keepAliveTimeout = 4000;
  return server;
}
export async function startPhone({ root, s, actor, origin, worker, transport, storage, testPort, features,observe }) {
  const { mode, port } = phoneConfig(s.mode, origin);
  const provider = transport ?? (await import('./provider.mjs')).provider(origin);
  const store = storage ?? phoneStore(root, s, actor.wid, origin);
  const hub = createHub({
    origin,
    mode,
    store,
    provider,
    features,observe,
    allowed: (source) => worker.phoneAllowed(actor, source),
  });
  const server = phoneServer(origin, hub);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(testPort ?? port, '127.0.0.1', resolve);
  });
  const tick = () => hub.pump().catch(() => console.error('G15.11 PHONE_STORAGE_ERROR'));
  const timer = setInterval(tick, 500),
    clean = setInterval(() => {
      try {
        hub.prune();
      } catch {}
    }, 60000);
  return {
    server,
    hub,
    enqueue(matches, source) {
      hub.enqueue(matches, source);
      void tick();
    },
    async close() {
      clearInterval(timer);
      clearInterval(clean);
      const end = new Promise((r) => server.close(r));
      server.closeAllConnections();
      await Promise.allSettled([end, hub.close()]);
    },
  };
}
