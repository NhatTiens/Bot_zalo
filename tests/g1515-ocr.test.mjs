import test from 'node:test';
import { createRequire } from 'node:module';
const ocrRequire = createRequire(new URL('../apps/local-ocr/package.json', import.meta.url));
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { desk } from '../apps/local-ocr/desk.mjs';
import { recognize, decodeUpload, validatePicture, MAX_BYTES } from '../apps/local-ocr/engine.mjs';
import { photoSource, readPhoto } from '../apps/zalo-personal/photo.mjs';
import { groupKey, selectText } from '../apps/zalo-personal/source.mjs';
import { createBridge } from '../apps/zalo-personal/bridge.mjs';
import { parseMessage } from '../apps/api/src/bot/rules.ts';
const png = readFileSync(new URL('./fixtures/g1515/lop-mau.png', import.meta.url));
const image = png.toString('base64');
const t = 1788800000000,
  owner = '77',
  group = groupKey(owner, '123');
const selected = new Set([group]);
const event = {
  threadId: '123',
  type: 1,
  isSelf: false,
  data: {
    uidFrom: '88',
    idTo: '123',
    msgType: 'chat.photo',
    msgId: '789',
    ts: String(t),
    content: { href: 'https://photo.zdn.vn/test.jpg?private=1' },
  },
};
const get = (e = event, groups = selected) => photoSource(e, owner, groups, t - 500, t);
const input = get().identity;
const it = (n, f) => test('G15.15 ' + n, f);
it('actual Vietnamese OCR on bundled PNG and recognition of terms without a cloud API', async () => {
  const x = await recognize(png);
  assert.ok(x.confidence > 60);
  assert.match(x.text, /Sao Mai/);
  const [offer] = parseMessage(x.text, group);
  assert.equal(offer.code, 'GS15725');
  assert.equal(offer.grade, 11);
  assert.equal(offer.pay[0].amount, 380000);
  assert.equal(offer.fee, 0);
  assert.equal(offer.duration, 90);
});
it('rejects file names, URLs, corrupt base64, wrong magic and oversized dimensions', () => {
  for (const value of [
    'data:image/png;base64,' + image,
    'https://localhost/',
    'c:/test.jpg',
    '1234',
    '!' + image,
  ])
    assert.throws(() => decodeUpload(value));
  assert.throws(() => validatePicture(Buffer.alloc(MAX_BYTES + 1)));
  const copy = Buffer.from(png);
  copy.writeUInt32BE(6001, 16);
  assert.throws(() => validatePicture(copy));
  copy.writeUInt32BE(4800, 16);
  copy.writeUInt32BE(3999, 20);
  assert.throws(() => validatePicture(copy));
  assert.equal(decodeUpload(image).length, png.length);
});
it('real decoder accepts a bounded JPEG and dark-mode image', async () => {
  const jpeg = ocrRequire('jpeg-js');
  const { PNG } = ocrRequire('pngjs');
  const b = PNG.sync.read(png);
  for (let i = 0; i < b.data.length; i++) if (i % 4 !== 3) b.data[i] = 255 - b.data[i];
  const encoded = jpeg.encode(b, 94).data;
  const result = await recognize(encoded);
  assert.match(result.text, /380k/);
  assert.match(result.text, /GS15725/);
});
it('expired OCR execution is terminated and abort signals are honored', async () => {
  await assert.rejects(recognize(png, { limit: 1 }), { status: 504 });
  assert.throws(() => recognize(png, { signal: AbortSignal.abort() }), { status: 409 });
});
it('only fresh non-self photos in selected groups are eligible and no URL crosses the identity boundary', () => {
  assert.equal(group, input.group);
  assert.equal(selectText(event, owner, selected, t - 100, t), null);
  assert.deepEqual(Object.keys(input).sort(), ['eventId', 'group', 'sender']);
  assert.equal(get(event, new Set()), null);
  for (const patch of [{ isSelf: true }, { type: 0 }, { threadId: '666' }])
    assert.equal(get({ ...event, ...patch }), null);
  for (const patch of [
    { uidFrom: owner },
    { msgType: 'webchat' },
    { msgType: 'chat.file' },
    { ts: t - 700 },
    { idTo: '345' },
    { msgId: '' },
  ])
    assert.equal(get({ ...event, data: { ...event.data, ...patch } }), null);
});
it('rejects unrelated URLs, misleading hostnames, credentials, unapproved ports and non-TLS', () => {
  for (const href of [
    'file:///x',
    'http://photo.zdn.vn/a',
    'https://photo.zdn.vn.bad.example/x',
    'https://photo.zdn.vn:9443/a',
    'https://u@photo.zdn.vn/a',
    'https://127.0.0.1/a',
    'https://evil.test/https://photo.zdn.vn/a',
    'https://photo.zdn.vn/a#frag',
  ]) {
    assert.equal(get({ ...event, data: { ...event.data, content: { href } } }), null, href);
  }
});
it('bounded image fetch uses no credentials, denies redirects, checks type and byte count', async () => {
  const url = get().url,
    signal = new AbortController().signal;
  const bytes = await readPhoto(url, signal, async (u, init) => {
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'omit');
    return new Response(png, { headers: { 'content-type': 'image/png' } });
  });
  assert.equal(bytes.length, png.length);
  for (const headers of [
    { 'content-type': 'image/svg+xml' },
    { 'content-type': 'image/png', 'content-length': String(MAX_BYTES + 1) },
    { 'content-type': 'image/jpeg' },
  ])
    await assert.rejects(readPhoto(url, signal, async () => new Response(png, { headers })));
  await assert.rejects(
    readPhoto(
      url,
      signal,
      async () => new Response(Buffer.alloc(MAX_BYTES + 1), { headers: { 'content-type': 'image/png' } })
    )
  );
});
function fixture() {
  let state = { epoch: 2, phase: 'WATCHING', selected: [group] };
  const f = { ok: true, t, events: [], calls: 0 };
  f.ocr = desk({
    now: () => f.t,
    snapshot: () => state,
    switchMode: (x) => {
      f.ticket = x;
    },
    allowed: async () => f.ok,
    admit: async (item) => {
      f.events.push(item);
      return { matches: [], state: 'DONE' };
    },
    run: async () => {
      f.calls++;
      if (f.wait) await f.wait;
      return { text: 'Toán 11 380k/b', confidence: 62 };
    },
  });
  f.on = () => f.ocr.handle({ action: 'on', epoch: 2, confirm: true }, true);
  f.send = (eventId = input.eventId) =>
    f.ocr.capture({ epoch: 2, ticket: f.ticket, input: { ...input, eventId }, image });
  f.stop = () => {
    state = { ...state, epoch: 3, phase: 'PAUSED' };
    f.ocr.reset();
  };
  return f;
}
it('defaults off and requires the current epoch, worker consent and allowed source', async () => {
  const f = fixture();
  await f.send();
  assert.equal(f.calls, 0);
  for (const x of [
    { epoch: 1, confirm: true },
    { epoch: 2, confirm: false },
    { epoch: 2, confirm: true, image },
  ])
    await assert.rejects(f.ocr.handle({ action: 'on', ...x }, true));
  await f.on();
  f.ok = false;
  await f.send();
  assert.equal(f.calls, 0);
});
it('review is separate from admission and approval cannot override group, sender or identity', async () => {
  const f = fixture();
  await f.on();
  await f.send();
  await f.send();
  const s = f.ocr.status();
  assert.equal(s.items.length, 1);
  assert.equal(f.calls, 1);
  assert.doesNotMatch(JSON.stringify(s), /pu:|380k|Toán/);
  assert.equal(f.events.length, 0);
  const id = s.items[0].id;
  const action = { action: 'approve', id, confirm: true, message: 'MS: ABC111. Toán 11' };
  for (const p of [{ group: 'x' }, { sender: 's' }, { confirm: false }, { eventId: 'x' }])
    await assert.rejects(f.ocr.handle({ ...action, ...p }, true));
  await f.ocr.handle(action, true);
  assert.deepEqual(f.events, [{ ...input, message: action.message, ocr: true }]);
  await assert.rejects(f.ocr.handle(action, true), { status: 409 });
});
it('explicit discard and 10 minute TTL remove access to transcripts', async () => {
  const f = fixture();
  await f.on();
  await f.send();
  const id = f.ocr.status().items[0].id;
  await f.ocr.handle({ action: 'discard', id }, true);
  await assert.rejects(f.ocr.handle({ action: 'open', id }, true));
  await f.send('f'.repeat(64));
  f.t += 600001;
  assert.equal(f.ocr.status().items.length, 0);
});
it('queue is bounded and stopping during OCR discards the stale result', async () => {
  const f = fixture();
  await f.on();
  for (let i = 0; i < 9; i++) await f.send(String(i).repeat(64));
  assert.equal(f.ocr.status().items.length, 8);
  assert.equal(f.ocr.status().dropped, 1);
  await f.ocr.handle({ action: 'off' }, true);
  assert.equal(f.ocr.status().items.length, 0);
  await f.on();
  let done;
  f.wait = new Promise((r) => {
    done = r;
  });
  const pending = f.send();
  await new Promise((r) => setImmediate(r));
  f.stop();
  done();
  await pending;
  assert.equal(f.ocr.status().items.length, 0);
  assert.equal(f.events.length, 0);
});
it('a personal bridge cannot synthesize a Demo photo', async () => {
  const bridge = createBridge({ demo: false });
  await assert.rejects(bridge.ocr({ action: 'demo' }, true), { status: 409 });
});
it('mock SDK sends a photo only with explicit consent, current epoch and membership, never the source URL', async (t) => {
  const { EventEmitter } = await import('node:events');
  const { runProvider } = await import('../apps/zalo-personal/provider.mjs');
  const stream = new EventEmitter();
  stream.start = () => stream.emit('connected');
  let command,
    downloads = 0;
  const output = [];
  const api = {
    listener: stream,
    getOwnId: () => owner,
    getAllGroups: async () => ({ gridVerMap: { 123: 1 } }),
    getGroupInfo: async () => ({ gridInfoMap: { 123: { name: 'Demo' } } }),
  };
  t.mock.method(globalThis, 'fetch', async () => {
    downloads++;
    return new Response(png, { headers: { 'content-type': 'image/png' } });
  });
  await runProvider({
    remember: false,
    client: { loginQR: async () => api },
    listen: (f) => {
      command = f;
    },
    emit: (o) => output.push(o),
    fail: () => assert.fail('provider'),
  });
  command({ kind: 'watch', groups: [group], epoch: 3 });
  const emit = () => stream.emit('message', { ...event, data: { ...event.data, ts: Date.now() } });
  emit();
  command({ kind: 'ocr', epoch: 2, ticket: 'old' });
  emit();
  assert.equal(downloads, 0);
  command({ kind: 'ocr', epoch: 3, ticket: 'qa' });
  emit();
  await new Promise((r) => setImmediate(r));
  const photo = output.find((m) => m.kind === 'photo');
  assert.equal(photo.image, image);
  assert.equal(photo.epoch, 3);
  assert.equal(photo.ticket, 'qa');
  assert.doesNotMatch(JSON.stringify(photo), /https:|zdn\.vn|private=|uidFrom/);
  command({ kind: 'pause' });
  emit();
  assert.equal(downloads, 1);
});
it('a failed downstream check keeps the transcript for controlled retry, never duplicates acceptance', async () => {
  const f = fixture();
  await f.on();
  await f.send();
  const req = {
    id: f.ocr.status().items[0].id,
    action: 'approve',
    message: 'ABC123. Toán 11',
    confirm: true,
  };
  f.ok = false;
  await assert.rejects(f.ocr.handle(req, true), { status: 409 });
  assert.equal(f.events.length, 0);
  assert.equal(f.ocr.status().items.length, 1);
  f.ok = true;
  const attempts = await Promise.allSettled([f.ocr.handle(req, true), f.ocr.handle(req, true)]);
  assert.equal(f.events.length, 1);
  assert.equal(attempts.filter((x) => x.status === 'rejected').length, 1);
  await f.ocr.handle({ action: 'off' }, true);
});
