// The G15.8 master seed lives in the DPAPI CurrentUser profile. This separate
// file is local to one volume generation and never goes into a database dump.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { atomic, derive, check, isSlot, LocalError } from '../../scripts/g158/storage.mjs';
const path = (root) => join(root, 'phone-v1.bin');
export function forgetPhone(root) {
  rmSync(path(root), { force: true });
}
export function phoneStore(root, s, wid, origin) {
  check(isSlot(s.active), 'NO_SAVED_PROFILE');
  const file = path(root),
    key = Buffer.from(derive(s, 'phone-pwa/v1/' + s.active), 'hex');
  const context = Buffer.from(JSON.stringify([1, s.mode, wid, origin]));
  return {
    load() {
      if (!existsSync(file)) return null;
      try {
        const info = lstatSync(file);
        if (!info.isFile() || info.size < 30 || info.size > 1048576) throw Error();
        const b = readFileSync(file);
        const d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12));
        d.setAAD(context);
        d.setAuthTag(b.subarray(12, 28));
        const v = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
        if (v?.version !== 1 || !v.keys?.privateKey || !Array.isArray(v.devices) || !Array.isArray(v.history))
          throw Error();
        return v;
      } catch {
        throw new LocalError('PHONE_STORE_LOCKED_OR_ORIGIN_CHANGED');
      }
    },
    save(v) {
      const iv = randomBytes(12),
        c = createCipheriv('aes-256-gcm', key, iv);
      c.setAAD(context);
      const enc = Buffer.concat([c.update(JSON.stringify(v), 'utf8'), c.final()]);
      check(enc.length < 1048548, 'PHONE_DATA_TOO_LARGE');
      atomic(file, Buffer.concat([iv, c.getAuthTag(), enc]));
    },
  };
}
