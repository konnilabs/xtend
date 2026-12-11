'use strict';
const releasePackageCount = require('../../scripts/release/inventory.json').packages.length;
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { packedFixture, registryFixture } = require('./fixtures.cjs');
const production = require('../../scripts/release/publish.cjs');
const { loadPublisher } = require('./authority-fixture.cjs');
const root = path.resolve(__dirname, '../..');
for (const resume of [false, true]) test(`actual publisher rejects active initial authority before registry/upload, resume=${resume}`, async t => {
  const f = await packedFixture(t);
  if (resume) {
    fs.mkdirSync(path.dirname(f.ledgerFile), { recursive: true });
    fs.writeFileSync(f.ledgerFile, JSON.stringify({ schema: ['xtend','release','ledger','v1'].join('.'),
      sourceSha: f.sourceSha, manifestIntegrity: f.artifact.manifestIntegrity,
      packages: f.artifact.order.map(name => {
        const entry = f.artifact.packages.find(item => item.name === name);
        return { name, version: entry.version, integrity: entry.integrity, tag: 'latest', state: 'pending' };
      }) }));
  }
  let calls = 0;
  const forbidden = () => { calls++; throw Error('Registry/publisher backend must not be reached'); };
  await assert.rejects(production.publishRelease({ artifact: f.artifact, ledgerFile: f.ledgerFile, publish: true,
    registry: { version: forbidden, package: forbidden }, publisher: { publish: forbidden, dryRun: forbidden, tag: forbidden } }), /source-level initial-authority retirement/);
  assert.equal(calls, 0);
  const ledger = JSON.parse(fs.readFileSync(f.ledgerFile));
  assert.equal(ledger.status, 'failed'); assert.match(ledger.error, /source-level/);
  assert(ledger.packages.every(entry => entry.state === 'pending' && !entry.uploadAttempted));
  assert.equal(fs.existsSync(path.join(path.dirname(f.ledgerFile), 'npm-release.lock')), false);
});
test('production preflight rejects a primitive fixture before every registry read', async t => {
  const f=await packedFixture(t),r=registryFixture(f.artifact);
  await assert.rejects(production.publishRelease({artifact:f.artifact,...r,ledgerFile:f.ledgerFile}),/Preflight requires verified/);
  assert.equal(r.calls.length,0);
});
for (const scope of [['--groups','mcp'], ['--groups','material'], ['--packages','@ccslabs/xtend']]) {
  test(`actual clean-shell explicit first-release CLI rejects before artifact/toolchain: ${scope.join(' ')}`, () => {
    const env = { ...process.env }; delete env.NODE_TEST_CONTEXT; delete env.npm_execpath; delete env.XTEND_NPM_CLI;
    const result = spawnSync(process.execPath, ['scripts/release/cli.cjs', 'publish', '--execute', ...scope],
      { cwd: root, env, encoding: 'utf8', timeout: 30000 });
    assert.equal(result.status, 1, result.stderr); assert.match(result.stderr, /source-level initial-authority retirement/);
    assert.doesNotMatch(result.stderr, /Artifact|npm CLI|Publish requires/);
  });
}
test('temporary source-retired fixture reaches direct sequential mock publisher, production source remains enabled', async t => {
  const f = await packedFixture(t), r = registryFixture(f.artifact);
  const result = await loadPublisher().publishRelease({ artifact: f.artifact, ...r, ledgerFile: f.ledgerFile, publish: true });
  assert.equal(result.status, 'complete'); assert.equal(r.calls.filter(call => call[0] === 'publish').length, releasePackageCount);
  assert.throws(() => require('../../scripts/scan_schema_inventory').assertCandidateInitialAuthorityRetiredForRelease(), /source-level/);
});
test('public scanner API and portable ci-publish execute/verify guard remain canonical', () => {
  const api = require('../../tools/schema-inventory/index.cjs').createScanner({ typescript: require('typescript'), defaultRootDir: root });
  assert.equal(typeof api.scanSchemaInventory, 'function'); assert.equal(typeof api.validateInventoryDocument, 'function');
  const cli = fs.readFileSync(path.join(root, 'scripts/test-runner/cli.js'), 'utf8');
  assert.match(cli, /options\.profile === 'ci-publish' \|\| options\.verify === 'ci-publish'/);
  assert.match(cli, /assertCandidateInitialAuthorityRetiredForRelease\(\)/);
});

test('first-release review covers every name without inferring authorization from npm', async () => {
  const { reviewFirstRelease, main } = require('../../scripts/release/cli.cjs');
  const report = await reviewFirstRelease(root, {
    async package({ name }) {
      return name === '@ccslabs/xtend' ? { name, versions: ['0.5.0'], 'dist-tags': { latest: '0.5.0' } } : null;
    }
  });
  assert.equal(report.reviewOnly, true);
  assert.equal(report.trustedPublisherVerified, false);
  assert.equal(report.recordedReleaseHash, null);
  assert.match(report.proposedAuthoritySetHash, /^sha256:[0-9a-f]{64}$/);
  assert.ok(report.blockers.some(message => message.includes('source-level')));
  assert.equal(report.packages.length, releasePackageCount);
  assert.equal(report.packages.filter(row => row.status === 'absent').length, releasePackageCount - 1);
  assert.ok(report.packages.every(row => !row.bootstrapApproved));
  assert.equal(report.blockers.filter(message => message.startsWith('Ownership')).length, releasePackageCount - 1);
  for (const option of ['--execute', '--groups=core', '--packages=@ccslabs/xtend']) {
    await assert.rejects(main(['review-first-release', option]), /takes no options/);
  }
  await assert.rejects(reviewFirstRelease(root, { async package() { throw Error('registry unavailable'); } }),
    /registry unavailable/);
});

test('bootstrap decisions require a known package, explicit rights and nonblank evidence', t => {
  const { loadInventory, reviewedBootstrap } = require('../../scripts/release/inventory.cjs');
  const { fixture, write } = require('./fixtures.cjs');
  const { rootDir } = fixture(t);
  const inventory = loadInventory(rootDir);
  const plan = structuredClone(require('../../scripts/release/bootstrap-plan.json'));
  const name = inventory.order[0];
  const row = { name, ownershipVerified: true, directPublishAllowed: true, approvedPlan: 'controlled fixture' };
  function read(packages, order = inventory.order) {
    write(path.join(rootDir, 'scripts/release/bootstrap-plan.json'), { ...plan, packages });
    return reviewedBootstrap(rootDir, inventory, order);
  }
  assert.deepEqual(read([row]), [name]);
  assert.deepEqual(read([row], inventory.order.slice(1)), []);
  for (const change of [{ name: 'foreign' }, { ownershipVerified: false }, { directPublishAllowed: false },
    { approvedPlan: '   ' }]) assert.throws(() => read([{ ...row, ...change }]), /bootstrap plan/);
  assert.throws(() => read([row, row]), /bootstrap plan/);
});

test('a caller cannot expand the bootstrap list even with a retired scanner fixture', async t => {
  const f = await packedFixture(t), r = registryFixture(f.artifact);
  await assert.rejects(loadPublisher().publishRelease({ artifact: f.artifact, ...r, ledgerFile: f.ledgerFile,
    publish: true, bootstrapPackages: [f.artifact.order[0]] }), /Bootstrap options differ/);
  assert.deepEqual(r.calls, []);
});

test('rehashing a candidate with extra bootstrap names cannot authorize it', async t => {
  const { preparedFixture } = require('./core-fixture.cjs');
  const f = await preparedFixture(t);
  f.manifest.bootstrapPackages = [f.manifest.selection.packages[0]];
  f.sync();
  const artifact = await f.verify();
  await assert.rejects(require('../../scripts/release/release-evidence.cjs').verifyPreflightAuthority(artifact),
    /Bootstrap approval differs from source/);
});
