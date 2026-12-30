import { readFileSync, lstatSync, existsSync, realpathSync, mkdirSync } from 'node:fs';
import { join, relative, isAbsolute, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { repo } from '../g158/docker.mjs';
import { atomic, check } from '../g158/storage.mjs';
import { transform } from '../../apps/zalo-personal/vault.mjs';
import { blank, validate, view } from './acceptance.mjs';

const prefix = Buffer.from('AutoTutor/G15.25/acceptance\0');
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
export function sourceDigest(base = repo) {
  const root = realpathSync(base);
  const list = JSON.parse(readFileSync(join(root, 'scripts', 'g1525', 'sources.json'), 'utf8'));
  check(Array.isArray(list) && list.length >= 100 && new Set(list).size === list.length, 'INVALID_MANIFEST');
  const hash = createHash('sha256');
  for (const file of list) {
    check(
      typeof file === 'string' &&
        /^(apps|infrastructure|tests|scripts)\/[a-z0-9_./-]+$/i.test(file) &&
        !file
          .split('/')
          .some((x) => !x || (x.startsWith('.') && x !== '.env.example') || x === 'node_modules') &&
        !file.endsWith('.env'),
      'INVALID_MANIFEST'
    );
    const path = join(root, file),
      stat = lstatSync(path),
      rel = relative(root, realpathSync(path));
    check(
      !isAbsolute(rel) && !rel.startsWith('..' + sep) && stat.isFile() && stat.size < 12 * 1024 * 1024,
      'INVALID_SOURCE'
    );
    const data = readFileSync(path);
    hash.update(
      file +
        '\0' +
        sha(
          /\.(png|jpg|jpeg|webp|ico|woff2)$/i.test(file) ? data : data.toString('utf8').replace(/\r\n/g, '\n')
        ) +
        '\n'
    );
  }
  return hash.digest('hex');
}
export function localFolder() {
  const home = process.env.LOCALAPPDATA ?? '';
  check(process.platform === 'win32' && isAbsolute(home), 'WINDOWS_REQUIRED');
  return join(home, 'AutoTutor', 'G1525');
}
// The encrypted record is private to the Windows user. The JSON projection is
// for export only and is never accepted as input, even on the same machine.
export function evidenceStore(folder, build, codec = transform) {
  const file = join(folder, 'acceptance.bin'),
    report = join(folder, 'G15.25-report.json');
  const read = () => {
    if (!existsSync(file)) return blank(build);
    const stat = lstatSync(file);
    check(stat.isFile() && stat.size < 32768, 'INVALID_EVIDENCE');
    const buf = codec(readFileSync(file), false);
    check(buf.subarray(0, prefix.length).equals(prefix), 'INVALID_EVIDENCE');
    const s = validate(JSON.parse(buf.subarray(prefix.length).toString('utf8')));
    return s.build === build ? s : blank(build);
  };
  const save = (s) => {
    check(validate(s).build === build, 'SOURCE_CHANGED');
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const sealed = codec(Buffer.concat([prefix, Buffer.from(JSON.stringify(s))]), true);
    atomic(file, sealed);
    const actual = read();
    check(JSON.stringify(actual) === JSON.stringify(s), 'SAVE_FAILED');
    atomic(report, Buffer.from(JSON.stringify(view(actual), null, 2) + '\n'));
  };
  return { read, save, report, file };
}
// Same computer, current build. No API for editing release decisions.
export function currentRelease() {
  try {
    const build = sourceDigest(),
      store = evidenceStore(localFolder(), build);
    let result, epoch;
    return () => {
      try {
        const stamp = existsSync(store.file) ? lstatSync(store.file, { bigint: true }).mtimeNs : 0n;
        if (epoch !== stamp) {
          result = view(store.read());
          epoch = stamp;
        }
        return result;
      } catch {
        return null;
      }
    };
  } catch {
    return () => null;
  }
}
