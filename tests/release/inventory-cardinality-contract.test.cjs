'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { compile } = require('./declarative-contract-checker.cjs');
const { candidateFixture } = require('./core-fixture.cjs');
const { adaptCandidates, consumerScopes } = require('../../scripts/release/candidates.cjs');
const { installedProof } = require('./contract-proof-fixture.cjs');

test('unreleased artifact declaration accepts the registered eleven-package inventory without a fixed count', async t => {
  const f = await candidateFixture(t);
  f.options.buildEvidence.toolchain.node = '24.18.0';
  fs.writeFileSync(path.join(f.f.rootDir, '.nvmrc'), '24.18.0\n');
  const artifact = await adaptCandidates(f.options);
  const schema = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../contracts/release/artifact-v2.schema.json')));
  const validator = compile(schema);
  assert.equal(artifact.candidateBinding.allPackages.length, 11);
  assert.deepEqual(validator.errors(artifact), []);
  for (const key of ['packages', 'allPackages']) {
    const changed = structuredClone(artifact);
    const owner = key === 'allPackages' ? changed.candidateBinding : changed;
    owner[key] = [];
    assert.ok(validator.errors(changed).length > 0);
    owner[key] = [artifact.packages[0], artifact.packages[0]];
    assert.ok(validator.errors(changed).length > 0);
  }
});

test('SDK declaration accepts current inventory sizes while rejecting empty and duplicate records', async t => {
  const f = await candidateFixture(t);
  const schema = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../contracts/release/canary-v2.schema.json')));
  const validator = compile({ definitions: schema.definitions, $ref: '#/definitions/sdkSuccess' });
  const sdk = installedProof(f.f.artifact, f.manifest, '24.18.0').report.candidateSDK;
  assert.deepEqual(validator.errors(sdk), []);
  assert.ok(validator.errors({ ...sdk, packages: [] }).length > 0);
  assert.ok(validator.errors({ ...sdk, packages: [...sdk.packages, sdk.packages[0]] }).length > 0);
});

for (const mutation of ['missing', 'extra', 'duplicate', 'same-count-substitution']) {
  test(`SDK admission rejects ${mutation} against the exact authenticated inventory`, async t => {
    const f = await candidateFixture(t);
    const original = structuredClone(f.manifest);
    if (mutation === 'missing') original.packages.pop();
    if (mutation === 'extra') original.packages.push({ ...original.packages[0], name: '@ccslabs/not-registered' });
    if (mutation === 'duplicate') original.packages[1] = original.packages[0];
    if (mutation === 'same-count-substitution') original.packages[0].name = '@ccslabs/not-registered';
    assert.throws(() => consumerScopes(f.f.artifact, original), /inventory|archives|metadata/);
  });
}
