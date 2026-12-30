import { generateVAPIDKeys, sendNotification } from 'web-push';
import { subscription, fingerprint } from './rules.mjs';
export function options(keys, origin, id, high, seconds) {
  return {
    vapidDetails: { subject: origin + '/', publicKey: keys.publicKey, privateKey: keys.privateKey },
    contentEncoding: 'aes128gcm',
    TTL: seconds,
    urgency: high ? 'high' : 'normal',
    timeout: 8000,
    topic: fingerprint(id).slice(0, 28),
  };
}
export function provider(origin) {
  return {
    generate: generateVAPIDKeys,
    async send({ sub, keys, payload, seconds }) {
      // web-push encrypts the body and signs the request. Never log the request,
      // subscription, provider response body, headers, or the original exception.
      try {
        const result = await sendNotification(
          subscription(sub),
          JSON.stringify(payload),
          options(keys, origin, payload.id, payload.high, seconds)
        );
        return { status: result.statusCode };
      } catch (e) {
        const retry = e?.headers?.['retry-after'];
        const after = retry
          ? /^\d+$/.test(retry)
            ? Number(retry) * 1000
            : Date.parse(retry) - Date.now()
          : 0;
        return { status: Number(e?.statusCode) || 0, after: Number.isFinite(after) ? Math.max(0, after) : 0 };
      }
    },
  };
}
