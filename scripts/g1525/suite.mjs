import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { repo } from '../g158/docker.mjs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { relative } from 'node:path';
import { check } from '../g158/storage.mjs';
export function summary(tap, files) {
  function count(name) {
    const matches = [...tap.matchAll(new RegExp('^# ' + name + ' (\\d+)\\r?$', 'gm'))];
    check(matches.length === 1, 'INCOMPLETE_SUITE');
    return Number(matches[0][1]);
  }
  const tests = count('tests'),
    passed = count('pass'),
    skipped = count('skipped');
  check(
    !count('todo') && !count('fail') && !count('cancelled') && tests === passed + skipped && passed >= 255,
    'REGRESSION_FAILED'
  );
  return { tests, passed, skipped, files };
}
if (process.argv[1] && relative(process.argv[1], fileURLToPath(import.meta.url)) === '') {
  const files = JSON.parse(readFileSync(join(repo, 'scripts', 'g1525', 'sources.json'), 'utf8'))
    .filter((n) => /^tests\/g15[\w-]*\.test\.mjs$/.test(n))
    .sort();
  check(
    files.length === 25 && new Set(files).size === 25 && files.includes('tests/g1525-release.test.mjs'),
    'INCOMPLETE_SUITE'
  );
  const child = spawnSync(
    process.execPath,
    ['--experimental-strip-types', '--test', '--test-concurrency=4', '--test-reporter=tap', ...files],
    { cwd: repo, encoding: 'utf8', timeout: 600000, maxBuffer: 16 * 1024 * 1024, windowsHide: true }
  );
  if (child.status !== 0) {
    for (const line of child.stdout?.split(/\r?\n/) ?? [])
      if (/^not ok /.test(line)) console.error(line.slice(0, 200));
    throw Error('REGRESSION_FAILED');
  }
  const report = summary(child.stdout, files.length);
  check(process.platform !== 'win32' || (!report.skipped && report.passed >= 318), 'WINDOWS_TESTS_SKIPPED');
  console.log('G15.25 SUITE PASS ' + JSON.stringify(report));
}
