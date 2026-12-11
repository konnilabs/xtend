'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const FILES = Object.freeze([
  'tests/rmt/kernel-package.test.mjs',
  'tests/performance/rmt-performance-services.test.cjs',
  'tests/rmt/renderer-preflight.test.cjs',
  'tests/maraca/kernel-package-closure.test.cjs',
  'tests/builder/kernel_lab_mainline.test.cjs',
  'tests/docs/rmt-topography.test.cjs'
]);
const TIMEOUT_MS = 180000;
const sha256 = value => createHash('sha256').update(value).digest('hex');

function runRmtKernelMainlineSuite(options = {}) {
  const rootDir = options.rootDir || path.resolve(__dirname, '../..');
  const args = ['--test', '--test-reporter=tap', '--test-concurrency=1', ...FILES];
  const failures = [];
  for (const file of FILES) {
    if (!fs.existsSync(path.join(rootDir, file))) failures.push(`Required mainline acceptance file is missing: ${file}`);
  }
  if (failures.length) return { ok: false, passes: [], failures,
    report: { schema: 'xtend.rmt.kernel-mainline-acceptance.v1', node: process.version,
      files: [...FILES], executed: false } };

  const startedAt = Date.now();
  const run = spawnSync(process.execPath, args, { cwd: rootDir, encoding: 'utf8',
    timeout: TIMEOUT_MS, maxBuffer: 32 * 1024 * 1024 });
  const stdout = run.stdout || '';
  const stderr = run.stderr || '';
  const counts = {};
  for (const key of ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo']) {
    const matches = [...stdout.matchAll(new RegExp(`^# ${key} (\\d+)\\r?$`, 'gm'))];
    if (matches.length !== 1) failures.push(`Actual TAP output must contain exactly one ${key} total.`);
    else counts[key] = Number(matches[0][1]);
  }
  if (run.error) failures.push(run.error.message);
  if (run.status !== 0 || run.signal) failures.push(`Mainline acceptance exited with ${run.status}, signal ${run.signal || 'none'}.`);
  if (!(counts.tests > 0) || counts.pass !== counts.tests
    || ['fail', 'cancelled', 'skipped', 'todo'].some(key => counts[key] !== 0)) {
    failures.push('Mainline acceptance requires every actual test to pass, with no failures, cancellations, skips or todos.');
  }
  const passes = [...stdout.matchAll(/^ok \d+ - (.+)$/gm)].map(match => match[1]);
  const outputDirectory = path.join(rootDir, '.xtend-test-results/kernel-mainline');
  fs.mkdirSync(outputDirectory, { recursive: true });
  fs.writeFileSync(path.join(outputDirectory, 'stdout.tap'), stdout);
  fs.writeFileSync(path.join(outputDirectory, 'stderr.log'), stderr);
  const report = {
    schema: 'xtend.rmt.kernel-mainline-acceptance.v1', node: process.version, executed: true,
    files: [...FILES], command: [process.execPath, ...args], timeoutMs: TIMEOUT_MS,
    elapsedMs: Date.now() - startedAt, counts, exitCode: run.status, signal: run.signal,
    stdoutSha256: sha256(stdout), stderrSha256: sha256(stderr),
    stdoutPath: '.xtend-test-results/kernel-mainline/stdout.tap',
    stderrPath: '.xtend-test-results/kernel-mainline/stderr.log'
  };
  if (failures.length) failures.push(`${stdout}\n${stderr}`);
  return { ok: failures.length === 0, passes, failures, report };
}

if (require.main === module) {
  const result = runRmtKernelMainlineSuite();
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  if (!result.ok) process.exitCode = 1;
}
module.exports = { runRmtKernelMainlineSuite };
