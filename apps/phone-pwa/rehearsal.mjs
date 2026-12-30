// No network transport is available in this rehearsal. Even the VAPID
// assertion and encrypted request body are generated against a synthetic key.
import { randomBytes } from 'node:crypto';
import { generateVAPIDKeys, generateRequestDetails } from 'web-push';
import { options } from './provider.mjs';
import assert from 'node:assert/strict';
export function demoPush(root) {
  const origin = 'https://qa.synthetic.ts.net:8443',
    sent = [];
  const transport = {
    generate: generateVAPIDKeys,
    async send({ sub, keys, payload, seconds }) {
      assert.equal(sub.endpoint, 'https://fcm.googleapis.com/fcm/send/TEST_ONLY_1511');
      const req = generateRequestDetails(
        sub,
        JSON.stringify(payload),
        options(keys, origin, payload.id, payload.high, seconds)
      );
      assert.equal(req.headers['Content-Encoding'], 'aes128gcm');
      assert.match(req.headers.Authorization, /^vapid /i);
      assert.equal(req.body.includes(Buffer.from(payload.id)), false);
      sent.push(payload);
      return { status: 201 };
    },
  };
  return {
    phoneOptions: { root, origin, transport, testPort: 0 },
    sent,
    async enroll({ request, phone }) {
      const { code } = await request('POST', 'phone-admin', { action: 'code' });
      return phone.hub.pairDevice({
        code,
        platform: 'iPhone',
        subscription: {
          endpoint: 'https://fcm.googleapis.com/fcm/send/TEST_ONLY_1511',
          keys: { p256dh: generateVAPIDKeys().publicKey, auth: randomBytes(16).toString('base64url') },
        },
      }).token;
    },
  };
}
