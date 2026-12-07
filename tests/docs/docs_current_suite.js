'use strict';
const path = require('node:path');
const { spawnSync } = require('node:child_process');
function runDocsCurrentSuite({ rootDir = path.resolve(__dirname, '../..') } = {}) {
  const checks = [
    ['current documentation contracts', ['--test', 'tests/docs/docs_current.test.cjs', 'tests/maraca/maraca_size_baseline.test.cjs']],
    ['native runtime generation', ['scripts/build_docs_rmtx_runtime.mjs', '--check']],
    ['search index generation', ['scripts/build_docs_search_indexes.js', '--check']]
  ];
  const passes = [], failures = [];
  for (const [label, args] of checks) {
    const result = spawnSync(process.execPath, args, { cwd: rootDir, encoding: 'utf8', timeout: 90000, maxBuffer: 8 * 1024 * 1024 });
    if (result.status === 0) passes.push(label);
    else failures.push(`${label}: ${result.error?.message || (result.stdout + result.stderr).slice(-6000)}`);
  }
  return { ok: failures.length === 0, passes, failures, skips: [], warnings: [] };
}
module.exports = { runDocsCurrentSuite };
