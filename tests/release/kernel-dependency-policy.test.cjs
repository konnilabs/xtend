'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyPackageSupplyChain } = require('../../security/supply-chain-gate-policy');

function manifest(name = '@ccslabs/xtend', version = '0.9.1', dependency = version, section = 'dependencies') {
  return { name, version, private: false, license: 'Apache-2.0',
    publishConfig: { provenance: true }, [section]: { '@ccslabs/xtend-rmt-kernel': dependency } };
}

test('only Root and RMT approve the exact internal kernel release with a lockfile', () => {
  for (const name of ['@ccslabs/xtend', '@ccslabs/xtend-rmt']) {
    const report = classifyPackageSupplyChain(manifest(name), ['package-lock.json']);
    assert.equal(report.ok, true);
    assert.deepEqual(report.allowedInternalRuntimeDependencies,
      [{ name: '@ccslabs/xtend-rmt-kernel', section: 'dependencies', version: '0.9.1' }]);
    assert.equal(classifyPackageSupplyChain(manifest(name)).ok, false);
  }
});

test('kernel exception does not approve ranges, other consumers, peers or external dependencies', () => {
  for (const candidate of [manifest('@ccslabs/foreign'), manifest('@ccslabs/xtend', '*', '*'), manifest('@ccslabs/xtend', '0.9.1', '^0.9.1'),
    manifest('@ccslabs/xtend-rmt', '0.9.1', '0.9.2'), manifest('@ccslabs/xtend', '0.9.1', '0.9.1', 'peerDependencies'),
    { ...manifest(), dependencies: { '@ccslabs/xtend-rmt-kernel': '0.9.1', 'foreign-runtime': '1.0.0' } }]) {
    const report = classifyPackageSupplyChain(candidate, ['package-lock.json']);
    assert.equal(report.ok, false);
    assert.ok(report.unapprovedRuntimeDependencies.length > 0);
  }
});
