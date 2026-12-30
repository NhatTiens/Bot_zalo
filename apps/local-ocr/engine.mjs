// Each OCR job runs in a separate, short-lived process with no session or DB credentials.
import { fork } from 'node:child_process';
export const MAX_BYTES = 4 * 1024 * 1024;
export const fault = (status) => Object.assign(new Error('OCR_UNAVAILABLE'), { status });
export function validatePicture(b) {
  if (!Buffer.isBuffer(b) || b.length < 24 || b.length > MAX_BYTES) throw fault(400);
  let w, h;
  if (b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' && b.toString('latin1', 12, 16) === 'IHDR') {
    w = b.readUInt32BE(16);
    h = b.readUInt32BE(20);
  } else if (b[0] === 255 && b[1] === 216) {
    for (let i = 2; i + 9 < b.length; ) {
      if (b[i++] !== 255) break;
      while (b[i] === 255) i++;
      const k = b[i++],
        n = b.readUInt16BE(i);
      if (n < 2 || n + i > b.length || k === 218) break;
      if ([192, 193, 194].includes(k)) {
        h = b.readUInt16BE(i + 3);
        w = b.readUInt16BE(i + 5);
        break;
      }
      i += n;
    }
  }
  if (!(w >= 40 && h >= 20 && w <= 6000 && h <= 6000 && w * h <= 8000000)) throw fault(400);
  return { w, h };
}
export function decodeUpload(raw) {
  if (typeof raw !== 'string' || raw.length > Math.ceil(MAX_BYTES / 3) * 4) throw fault(400);
  const bytes = Buffer.from(raw, 'base64');
  if (bytes.toString('base64') !== raw) throw fault(400);
  validatePicture(bytes);
  return bytes;
}
export function recognize(bytes, { signal, limit = 40000 } = {}) {
  validatePicture(bytes);
  if (signal?.aborted) throw fault(409);
  return new Promise((resolve, reject) => {
    const env = {};
    for (const key of ['SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'SystemDrive'])
      if (process.env[key]) env[key] = process.env[key];
    const proc = fork(new URL('worker.mjs', import.meta.url), [], {
      execArgv: ['--max-old-space-size=384'],
      env,
      windowsHide: true,
      serialization: 'advanced',
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    });
    let done = false;
    const abort = () => end(null, 409);
    const timer = setTimeout(() => end(null, 504), limit);
    function end(result, status = 503) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      proc.kill();
      if (result) resolve(result);
      else reject(fault(status));
    }
    signal?.addEventListener('abort', abort, { once: true });
    proc.once('error', () => end());
    proc.once('exit', () => end());
    proc.once('message', (r) => {
      if (
        !Number.isInteger(r?.confidence) ||
        r.confidence < 0 ||
        r.confidence > 100 ||
        typeof r.text !== 'string' ||
        r.text.length > 12000 ||
        !r.text.trim()
      )
        return end(null, 422);
      end({ text: r.text, confidence: r.confidence });
    });
    proc.send(bytes, (e) => {
      if (e) end();
    });
  });
}
