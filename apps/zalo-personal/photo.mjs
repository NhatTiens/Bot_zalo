// Only direct photo events in already selected threads. Never follow text links or redirects.
import { identityOf } from './source.mjs';
import { MAX_BYTES, validatePicture } from '../local-ocr/engine.mjs';
export function photoSource(event, owner, groups, from, now = Date.now()) {
  const identity = identityOf(event, owner, groups, from, now);
  if (!identity || event.data.msgType !== 'chat.photo') return null;
  const href = event.data.content?.href;
  if (typeof href !== 'string' || href.length > 4096 || /[\s\\]/.test(href)) return null;
  try {
    const url = new URL(href);
    if (
      url.protocol !== 'https:' ||
      url.port ||
      url.username ||
      url.password ||
      url.hash ||
      !/^(?:[a-z0-9-]+\.)+(?:zdn\.vn|zaloapp\.com)$/.test(url.hostname)
    )
      return null;
    return { identity, url };
  } catch {
    return null;
  }
}
export async function readPhoto(url, signal, download = fetch) {
  const res = await download(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(9000)]),
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    headers: { Accept: 'image/jpeg,image/png' },
  });
  const kind = res.headers.get('content-type')?.split(';')[0]?.toLowerCase();
  if (
    res.status !== 200 ||
    !['image/jpeg', 'image/png'].includes(kind) ||
    Number(res.headers.get('content-length')) > MAX_BYTES
  ) {
    await res.body?.cancel();
    throw Error('PHOTO_FORMAT');
  }
  let length = 0;
  const data = [];
  for await (const chunk of res.body) {
    length += chunk.length;
    if (length > MAX_BYTES) throw Error('PHOTO_SIZE');
    data.push(chunk);
  }
  const bytes = Buffer.concat(data);
  validatePicture(bytes);
  if ((kind === 'image/png') !== (bytes[0] === 137)) throw Error('PHOTO_FORMAT');
  return bytes;
}
