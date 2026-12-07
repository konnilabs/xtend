'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createMaracaSizeBudgetReport } = require('../../xtend-maraca');
test('legacy byte baseline includes shared ESM definitions once and ignores commented imports', () => {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-legacy-baseline-'));
  try {
    const files = {
      'bootstrap.js': `import './definition.js'; export { control } from './definition.js'; // import './fake.js'\nconst example = 'import "./fake.js"';`,
      'definition.js': `import './shared.js'; export const control = true; export const load = () => import('./lazy.js');`,
      'shared.js': 'export const shared = true;',
      'lazy.js': `import './shared.js'; export const lazy = true;`
    };
    for (const [file, text] of Object.entries(files)) fs.writeFileSync(path.join(rootDir, file), text);
    const selected = ['bootstrap.js', 'definition.js'].map(file => ({ absolutePath: path.join(rootDir, file) }));
    const report = createMaracaSizeBudgetReport({ entryBytes: 1, bundleFiles: [], plan: {
      rootDir, profile: 'max', sizeBudgetMode: 'strict', components: { selected },
      stackModules: [{ absolutePath: path.join(rootDir, 'shared.js') }]
    } });
    assert.equal(report.baseline.selectedComponentBytes, Object.values(files).reduce((sum, value) => sum + Buffer.byteLength(value), 0));
    assert.equal(report.baseline.stackModuleBytes, 0);
    assert.equal(report.ok, true);
  } finally { fs.rmSync(rootDir, { recursive: true, force: true }); }
});
