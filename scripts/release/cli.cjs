#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { parseArgs } = require('node:util');
const { check, loadInventory, reviewedBootstrap, readJson } = require('./inventory.cjs');
const { selectRelease, parseSelection } = require('./selection.cjs');
const { resolveNpmCli } = require('./toolchain.cjs');
const { verifyArtifact } = require('./artifact.cjs');
const { publishRelease, assertNotStale, channelTag } = require('./publish.cjs');
const { npmAdapters, runNpm } = require('./npm.cjs');
const { verifyCandidateBinding } = require('./candidates.cjs');
const { verifyNeeds } = require('./github.cjs');
function assertPublishInput(env) {
  check(env.XTEND_RELEASE_PUBLISH === 'true', 'Actual publish requires explicit workflow input publish_to_npm=true');
  check(env.GITHUB_ACTIONS === 'true' && env.GITHUB_REPOSITORY === 'konnilabs/xtend' &&
    env.GITHUB_WORKFLOW_REF === 'konnilabs/xtend/.github/workflows/xtend-default-gates.yml@refs/heads/main' &&
    env.GITHUB_REF === 'refs/heads/main' && env.GITHUB_EVENT_NAME === 'workflow_dispatch' &&
    env.XTEND_RELEASE_ENVIRONMENT === 'npm-publish' && env.ACTIONS_ID_TOKEN_REQUEST_URL && env.ACTIONS_ID_TOKEN_REQUEST_TOKEN,
    'Publish requires the existing trusted workflow identity and npm-publish environment');
  const needs=JSON.parse(env.XTEND_RELEASE_NEEDS || '{}');
  verifyNeeds(needs, { sealed: true });
  check(/^[1-9][0-9]*$/.test(env.XTEND_RELEASE_ARTIFACT_ID||'') &&
    needs['release-seal'].outputs?.artifactId===env.XTEND_RELEASE_ARTIFACT_ID,
    'Publish requires the exact original artifact ID selected by current seal/resume');
}
// Review only. A 404 identifies work for the owner, never permission to upload.
// This command cannot write authority decisions, create a ledger or call npm.
async function reviewFirstRelease(rootDir, registry) {
  const inventory = loadInventory(rootDir);
  const approved = reviewedBootstrap(rootDir, inventory, inventory.order);
  const scanner = require('../scan_schema_inventory');
  const policy = readJson(path.join(rootDir, 'scripts/release/core-projection-policy.json'));
  function pinned(file, expected) {
    const bytes = fs.readFileSync(path.join(rootDir, file));
    check(require('node:crypto').createHash('sha256').update(bytes).digest('hex') === expected,
      'First-release review input differs from Core projection: ' + file);
    return JSON.parse(bytes);
  }
  const decision = pinned('development/core-candidate-authority.json', policy.coreCandidateAuthoritySha256);
  const schemas = pinned(policy.inventoryFile, policy.inventorySha256);
  const { CANDIDATES, PROFILE } = require('./profile.cjs');
  const current = schemas.entries.find(row => row.schemaId === CANDIDATES);
  check(decision.profile === PROFILE && decision.coexistence.coreSchemaId === CANDIDATES && current,
    'Missing Core candidate registration');
  const proposed = scanner.authoritativeFingerprintSetHash(current.shapeFingerprints);
  check(proposed, 'Missing candidate authority fingerprint');
  const blockers = [];
  try { scanner.assertCandidateInitialAuthorityRetiredForRelease(); }
  catch (error) { blockers.push(error.message); }
  if (decision.firstRelease.publicationGuardRetired !== true) blockers.push('Candidate retirement decision pending');
  const packages = [];
  for (const name of inventory.order) {
    const entry = inventory.packages.find(pkg => pkg.name === name);
    const observed = await registry.package(entry);
    const bootstrapApproved = approved.includes(name);
    let status;
    if (observed === null) {
      status = 'absent';
      if (!bootstrapApproved) blockers.push('Ownership and first-publish plan required: ' + name);
    } else {
      assertNotStale(entry, observed, channelTag(entry.version));
      status = observed.versions.includes(entry.version) ? 'version-present' : 'existing-package';
      if (status === 'version-present') blockers.push('Check exact bytes and provenance: ' + name);
    }
    packages.push({ name, version: entry.version, status, bootstrapApproved });
  }
  return { reviewOnly: true, trustedPublisherVerified: false, candidate: CANDIDATES,
    proposedAuthoritySetHash: proposed, recordedReleaseHash: current.releasedFingerprintSetHash,
    packages, blockers };
}
async function main(args = process.argv.slice(2)) {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, strict: true, options: {
    artifact: { type: 'string' }, 'manifest-integrity': { type: 'string' }, 'source-sha': { type: 'string' },
    'npm-cli': { type: 'string' }, ledger: { type: 'string' }, 'prerelease-tag': { type: 'string', default: 'next' },
    groups: { type: 'string' }, packages: { type: 'string' },
    execute: { type: 'boolean', default: false }, promote: { type: 'boolean', default: false },
    'dist-tags-authorized': { type: 'boolean', default: false }
  } });
  const rootDir = path.resolve(__dirname, '../..'), command = positionals[0] || 'inventory';
  if (command === 'review-first-release') {
    check(args.length === 1, 'First-release review takes no options');
    const report = await reviewFirstRelease(rootDir, npmAdapters({ cwd: rootDir }).registry);
    console.log(JSON.stringify(report, null, 2));
    if (report.blockers.length) process.exitCode = 2;
    return;
  }
  check(positionals.length <= 1 && ['inventory', 'verify', 'preflight', 'publish'].includes(command), 'Commands: inventory, review-first-release, verify, preflight, publish');
  check(!values.execute || command === 'publish', '--execute only applies to publish');
  check(!values.promote || values.execute, '--promote requires --execute');
  check(!values.promote && !values['dist-tags-authorized'], 'Optional dist-tag promotion is not the integrated default; a separately reviewed capability is required');
  const selection = parseSelection(values);
  // An explicit publish/first-release request must not bypass the migration's
  // source-level initial-authority retirement, even before artifact loading.
  if (values.execute) require('../scan_schema_inventory').assertCandidateInitialAuthorityRetiredForRelease();
  if (command === 'inventory') {
    const inventory = loadInventory(rootDir);
    console.log(JSON.stringify({ ...inventory, releaseScope: selectRelease(inventory, selection),
      packages: inventory.packages.map(({ manifest, ...entry }) => entry) }, null, 2)); return;
  }
  const artifact = await verifyArtifact({ directory: values.artifact, manifestIntegrity: values['manifest-integrity'],
    sourceSha: values['source-sha'], rootDir, selection, phase: values.execute ? 'sealed' : undefined });
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: rootDir, encoding: 'utf8' }).trim();
  check(head === artifact.sourceSha, 'Checkout must match immutable artifact source SHA');
  if (command === 'verify') { console.log(JSON.stringify({ ok: true, sourceSha: head, tarballSetIntegrity: artifact.tarballSetIntegrity })); return; }
  if (values.execute) {
    assertPublishInput(process.env);
    check(execFileSync('git', ['status', '--porcelain'], { cwd: rootDir, encoding: 'utf8' }).trim() === '', 'Publish requires clean source checkout');
    check(process.env.GITHUB_SHA === artifact.sourceSha, 'Publish run source must match immutable artifact');
    await verifyCandidateBinding(artifact, { directory: values.artifact, rootDir, requireCoreEvidence: true });
    const receipt = JSON.parse(fs.readFileSync(path.join(values.artifact, 'gate-receipt.json')));
    check(receipt.manifestIntegrity === artifact.manifestIntegrity && receipt.sourceSha === artifact.sourceSha &&
      receipt.repository === 'konnilabs/xtend' && receipt.workflow === '.github/workflows/xtend-default-gates.yml', 'Immutable gate receipt mismatch');
    verifyNeeds(receipt.needs);
    await require('./release-evidence.cjs').verifyPublicationEvidence(artifact);
  }
  await require('./release-evidence.cjs').verifyPreflightAuthority(artifact);
  const npmCli = resolveNpmCli({ explicit: values['npm-cli'] });
  const actual = await runNpm(npmCli, ['--version'], rootDir);
  check(actual.status === 0 && actual.stdout.trim() === artifact.toolchain.npm &&
    process.versions.node === artifact.toolchain.node, 'Preflight must use the committed Node/npm pins');
  const adapters = npmAdapters({ npmCli, cwd: rootDir });
  const ledgerFile = path.resolve(values.ledger || path.join(rootDir, '.xtend-test-results/npm-release-ledger.json'));
  const loadPriorLedgers = values.execute ? () => require('./npm.cjs').loadUploadHistory({ artifact }) : undefined;
  const ledger = await publishRelease({ artifact, ...adapters,
    ledgerFile, loadPriorLedgers,
    prereleaseTag: values['prerelease-tag'], publish: values.execute,
    bootstrapPackages: artifact.manifest.bootstrapPackages || [] });
  console.log(JSON.stringify(ledger, null, 2));
  check(!values.execute || ledger.status === 'complete', ledger.status === 'pending-verification' ?
    'Release pending registry verification; preserve this ledger and resume the same artifact without another upload' :
    'Release needs explicit tag repair or recovery; inspect the preserved ledger');
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { main, assertPublishInput, reviewFirstRelease };
