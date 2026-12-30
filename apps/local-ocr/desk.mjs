import { recognize, decodeUpload, fault } from './engine.mjs';
import { randomUUID } from 'node:crypto';
const check = (ok, status = 400) => {
  if (!ok) throw fault(status);
};
export function desk({ snapshot, switchMode, allowed, admit, run = recognize, now = Date.now, observe=()=>{} }) {
  let session = null,
    queue = [],
    notice = null,
    busy = false,
    manual = false,
    dropped = 0;
  const seen = new Map();
  let timer;
  const active = (s) =>
    s !== null && s === session && snapshot().phase === 'WATCHING' && snapshot().epoch === s.epoch;
  async function timed(...args) {
    const t=performance.now();
    try {return await run(...args)} finally {observe('ocr',performance.now()-t)}
  }
  function sweep() {
    queue = queue.filter((x) => x.expires > now());
    for (const [id, t] of seen) if (t <= now()) seen.delete(id);
  }
  function reset() {
    clearInterval(timer);
    session?.ctl.abort();
    session = null;
    queue = [];
    notice = null;
    seen.clear();
    dropped = 0;
  }
  function status() {
    sweep();
    if (session && !active(session)) reset();
    return {
      enabled: !!session,
      busy: !!session && busy,
      dropped,
      notice,
      items: queue.map(({ id, expires, confidence, input }) => ({
        id,
        expires,
        confidence,
        group: input.group,
        code: input.eventId.slice(-6),
      })),
    };
  }
  function problem(epoch, ticket) {
    if (active(session) && session.epoch === epoch && session.ticket === ticket) {
      notice = 'IMAGE_UNREADABLE';
      dropped++;
    }
  }
  async function capture({ epoch, ticket, input, image }) {
    const s = session;
    sweep();
    if (
      !active(s) ||
      s.epoch !== epoch ||
      s.ticket !== ticket ||
      !snapshot().selected.includes(input?.group) ||
      !/^pu:[a-f0-9]{64}$/.test(input?.sender) ||
      !/^([a-f0-9]{64})$/.test(input?.eventId) ||
      seen.has(input.eventId)
    )
      return;
    if (busy || manual || queue.length >= 8) {
      dropped++;
      notice = 'QUEUE_FULL';
      return;
    }
    busy = true;
    const payload = { group: input.group, sender: input.sender, eventId: input.eventId };
    try {
      if (!(await allowed(payload)) || !active(s)) return;
      const { text, confidence } = await timed(decodeUpload(image), { signal: s.ctl.signal });
      if (!active(s) || !(await allowed(payload)) || !active(s)) return;
      const expires = now() + 600000;
      if (seen.size >= 200) seen.delete(seen.keys().next().value);
      seen.set(payload.eventId, expires);
      queue.unshift({ id: randomUUID(), input: payload, expires, text, confidence });
      notice = null;
    } catch {
      problem(epoch, ticket);
    } finally {
      busy = false;
    }
  }
  async function handle(b, ready) {
    const exact = (...keys) =>
      check(b && Object.keys(b).length === keys.length + 1 && keys.every((k) => Object.hasOwn(b, k)));
    if (!b) return status();
    if (b.action === 'file') {
      exact('image');
      check(!manual && !busy, 429);
      manual = true;
      try {
        return await timed(decodeUpload(b.image));
      } finally {
        manual = false;
      }
    }
    if (b.action === 'off') {
      exact();
      reset();
      switchMode(null);
      return status();
    }
    if (b.action === 'on') {
      exact('confirm', 'epoch');
      const x = snapshot();
      check(ready && b.confirm === true && x.phase === 'WATCHING' && b.epoch === x.epoch && !session, 409);
      session = { epoch: x.epoch, ticket: randomUUID(), ctl: new AbortController() };
      timer = setInterval(sweep, 10000);
      timer.unref();
      switchMode(session.ticket);
      return status();
    }
    check(['open', 'discard', 'approve'].includes(b.action));
    if (b.action === 'approve') exact('id', 'message', 'confirm');
    else exact('id');
    sweep();
    const row = queue.find((v) => v.id === b.id),
      s = session;
    check(row && active(s) && !row.committing, 409);
    if (b.action === 'discard') {
      queue = queue.filter((x) => x !== row);
      return status();
    }
    check(
      ready && (await allowed(row.input)) && active(s) && queue.includes(row) && row.expires > now(),
      409
    );
    if (b.action === 'open')
      return { text: row.text, confidence: row.confidence, group: row.input.group, sender: row.input.sender };
    check(
      b.confirm === true &&
        typeof b.message === 'string' &&
        b.message.trim().length >= 5 &&
        b.message.length <= 12000 &&
        !b.message.includes('\0')
    );
    check(!row.committing, 409);
    row.committing = true;
    try {
      const result = await admit(
        { ...row.input, message: b.message, ocr: true },
        s.epoch,
        () => active(s) && queue.includes(row) && row.expires > now()
      );
      check(result && ['DONE', 'DUPLICATE'].includes(result.state), 409);
      queue = queue.filter((x) => x !== row);
      return { state: result.state, matched: result.matches.length };
    } finally {
      row.committing = false;
    }
  }
  return { reset, status, handle, capture, problem, load:()=>({busy:busy||manual,pending:queue.length,dropped}) };
}
