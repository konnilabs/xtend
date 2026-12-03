'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { isDeepStrictEqual: same } = require('node:util');
const contract = require('./rmtx-release-contract.cjs');
const root = path.resolve(__dirname, '../..');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
function readContained(rootDir, relative) {
  if (typeof relative !== 'string' || path.isAbsolute(relative) || relative.split(/[\\/]/u).some(part => !part || part === '.' || part === '..')) throw Error('Evidence path must be a contained relative file.');
  const base = fs.realpathSync(rootDir), file = fs.realpathSync(path.join(base, relative));
  if (!file.startsWith(base + path.sep) || !fs.statSync(file).isFile() || fs.statSync(file).size > 64 * 1024 * 1024) throw Error('Evidence must be a bounded file inside this checkout.');
  return fs.readFileSync(file);
}
function validatePlan(plan) {
  const keys = ['schema', 'targetVersion', 'releaseTrain', 'state', 'features', 'nativeCatalog', 'milestones'];
  if (!contract.exactKeys(plan, keys) || plan.schema !== contract.PLAN_SCHEMA || !/^0\.9\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/u.test(plan.targetVersion) || plan.releaseTrain !== '0.9' || plan.state !== 'implemented') throw Error('Exact implemented 0.9 feature-scope v3 required; readiness is observed, not declared.');
  const expectedFeatures = ['rmtx', 'xtensions-2'];
  if (!Array.isArray(plan.features) || plan.features.length !== 2 || !same(plan.features.map(row => row.id), expectedFeatures)) throw Error('Both ordered mandatory 0.9 features are required.');
  for (const feature of plan.features) {
    if (!contract.exactKeys(feature, ['id', 'name', 'required', 'targetVersion', 'status', 'acceptance', 'testProfile', 'executionEvidence']) || feature.required !== true || feature.targetVersion !== plan.targetVersion || feature.status !== 'implemented' || feature.testProfile !== contract.PROFILES.joint || typeof feature.name !== 'string' || !feature.name.trim() || !Array.isArray(feature.acceptance) || !feature.acceptance.length || feature.acceptance.some(value => typeof value !== 'string' || !value.trim())) throw Error('Feature implementation and complete joint qualification must be declared without ready flags.');
    contract.validateBindings(feature.executionEvidence);
  }
  const native = plan.nativeCatalog;
  if (!contract.exactKeys(native, ['required', 'productiveEntries', 'demoEntries', 'manifest', 'catalog', 'acceptance', 'testProfile', 'executionEvidence']) || native.required !== true || native.productiveEntries !== 46 || native.demoEntries !== 1 || native.manifest !== 'components/manifest.json' || native.catalog !== 'tools/rmt-language/rmtx-native-components-v2.json' || native.acceptance !== 'development/rmtx-a06/native-component-catalog/matrix.v2.json' || native.testProfile !== contract.PROFILES.catalog) throw Error('Exact complete shipped native catalog qualification is required.');
  contract.validateBindings(native.executionEvidence);
  if (!Array.isArray(plan.milestones) || plan.milestones.length !== 2 || !same(plan.milestones.map(row => row.id), ['A06.5', 'A06.6'])) throw Error('Tooling and joint target milestones are mandatory.');
  for (const milestone of plan.milestones) {
    if (!contract.exactKeys(milestone, ['id', 'required', 'status', 'testProfile', 'executionEvidence']) || milestone.required !== true || milestone.status !== 'implemented' || milestone.testProfile !== (milestone.id === 'A06.5' ? contract.PROFILES.tooling : contract.PROFILES.joint)) throw Error('Milestone readiness requires its full registered profile.');
    contract.validateBindings(milestone.executionEvidence);
  }
  contract.validateProfiles();
  return plan;
}
function configuredNode(lane) {
  if (process.version === 'v' + lane.node) return process.execPath;
  const binary = process.env[lane.binaryEnvironment];
  if (!binary || !path.isAbsolute(binary)) throw Error(`Pinned Node ${lane.node} verifier required through ${lane.binaryEnvironment}.`);
  return binary;
}
function verifyLocalLane(lane, profile, relative, rootDir) {
  const binary = configuredNode(lane);
  const result = spawnSync(binary, [__filename, '--verify-lane', '--profile', profile, '--from', relative, '--node', lane.node], { cwd: rootDir, env: process.env, encoding: 'utf8', timeout: 120000, maxBuffer: 4 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw Error(`Node ${lane.node} execution provenance verification failed: ${result.error?.message || result.stderr || result.stdout}`);
  const verified = JSON.parse(result.stdout);
  if (verified.status !== 'passed' || verified.profile !== profile || verified.node !== 'v' + lane.node) throw Error('Pinned lane returned an invalid verification result.');
  return verified;
}
function embeddedReport(execution, suite, lane) {
  const entries = execution.results.filter(row => row.id === suite);
  if (entries.length !== 1 || entries[0].result?.status !== 'passed' || entries[0].result.skipCount !== 0) throw Error(`Complete non-skipped ${suite} result required.`);
  const evidence = entries[0].result.report;
  if (!contract.exactKeys(evidence, ['schema', 'canonicalSha256', 'raw']) || evidence.schema !== contract.SUITE_EVIDENCE_SCHEMA || evidence.canonicalSha256 !== hash(JSON.stringify(evidence.raw)) || evidence.raw?.node !== 'v' + lane.node) throw Error(`Missing or changed embedded ${suite} raw evidence.`);
  return evidence.raw;
}
function validateRoleEvidence(raw, lane, rootDir) {
  const { validateRoleReport } = require('../../development/rmtx-a06/native-component-catalog/acceptance/role-report-contract.cjs');
  const result = validateRoleReport(raw, { rootDir, node: 'v' + lane.node });
  if (result?.valid !== true || !Array.isArray(result.errors) || result.errors.length) throw Error('Complete native role/member validation failed.');
  return raw;
}
function validateTargetEvidence(raw, lane, rootDir, execution) {
  const { validateTargetReport } = require('../../development/rmtx-a06/release-acceptance/targets-runtime/contract.cjs');
  const result = validateTargetReport(raw, { rootDir, node: 'v' + lane.node });
  if (result?.valid !== true || !Array.isArray(result.errors) || result.errors.length) throw Error('Complete target matrix validation failed.');
  const witnesses = require('../../development/rmtx-a06/release-acceptance/targets-runtime/contract.cjs').validateRequiredCaseWitnesses(raw, execution, { rootDir, node: 'v' + lane.node });
  validateCaseWitnessResult(witnesses, rootDir);
  return raw;
}
function validateCaseWitnessResult(result, rootDir = root) {
  const expected = JSON.parse(fs.readFileSync(path.join(rootDir, 'development/rmtx-a06/release-acceptance/targets.v1.json'))).cases.map(row => row.id).sort();
  if (result?.valid !== true || !Array.isArray(result.errors) || result.errors.length || result.requiredCases !== 53 || !Array.isArray(result.verifiedCases) || result.verifiedCases.length !== expected.length || !same([...result.verifiedCases].sort(), expected)) throw Error('All 53 required cases need exact actual row/owner/policy witnesses from this same complete execution.');
  return true;
}
function validateExecutionIdentity(execution, lane, sourceSha) {
  if (execution.runtime?.node !== 'v' + lane.node || sourceSha && execution.commit !== sourceSha || execution.status !== 'passed') throw Error(`Execution commit, status or pinned runtime differs for ${lane.id}.`);
  if (!/^[a-f0-9]{40}$/u.test(execution.commit || '') || execution.sourceFingerprint !== hash(Buffer.alloc(0))) throw Error('Release qualification requires exact clean committed source; dirty test runs cannot qualify candidate bytes.');
  return true;
}
function verifyBoundProfile(profile, bindings, { rootDir = root, sourceSha } = {}) {
  contract.validateBindings(bindings);
  if (fs.realpathSync(rootDir) !== fs.realpathSync(root)) throw Error('Qualification must verify the actual current checkout, not an alternate evidence tree.');
  if (![...Object.values(contract.PROFILES)].includes(profile)) throw Error('Unregistered RMTX qualification profile.');
  const lanes = [];
  const executor = require('../test-runner/executor');
  for (let index = 0; index < contract.LANES.length; index++) {
    const lane = contract.LANES[index], files = bindings.lanes[index];
    const bytes = readContained(rootDir, files.execution), execution = JSON.parse(bytes);
    validateExecutionIdentity(execution, lane, sourceSha);
    const reader = require('../test-runner/catalog');
    if (execution.profile !== 'rmtx-joint-release' || !same([...execution.expected].sort(), reader.profileIds(execution.profile).sort())) throw Error('Only the exact complete joint profile may qualify the release.');
    let verification;
    if (fs.existsSync(path.join(rootDir, files.importedCI))) {
      if (process.env.GITHUB_ACTIONS !== 'true') throw Error('Imported producer binding requires an independently configured GitHub consumer.');
      const binding = JSON.parse(readContained(rootDir, files.importedCI));
      const current = executor.provenance({ requireComplete: false });
      const expected = require('./rmtx-imported-ci.cjs').expectedProducer({ ...process.env, XTEND_CI_LANE: lane.id, XTEND_TESTED_SHA: current.commit });
      for (const key of ['repository', 'workflow', 'job', 'lane', 'runId', 'testedSHA']) if (binding.producer?.[key] !== expected[key]) throw Error(`Independent imported producer mismatch: ${key}.`);
      if (binding.producer?.attempt !== process.env.GITHUB_RUN_ATTEMPT) throw Error('Imported RMTX producer belongs to another workflow attempt.');
      if (binding.producerNode !== 'v' + lane.node || binding.profile !== expected.profile) throw Error('Imported lane/profile differs from workflow policy.');
      verification = executor.verifyExecution({ verify: profile, executionReport: execution, executionBytes: bytes, importedCi: binding, provenance: current, project: false });
      if (verification.status !== 'passed') throw Error(verification.errors.join('\n') || 'Imported profile failed.');
    } else verification = verifyLocalLane(lane, profile, files.execution, rootDir);
    if ([contract.PROFILES.catalog, contract.PROFILES.joint].includes(profile)) validateRoleEvidence(embeddedReport(execution, 'rmtx-native-roles', lane), lane, rootDir);
    if ([contract.PROFILES.targets, contract.PROFILES.joint].includes(profile)) validateTargetEvidence(embeddedReport(execution, 'rmtx-target-matrix', lane), lane, rootDir, execution);
    lanes.push({ lane: lane.id, node: 'v' + lane.node, executionId: execution.executionId, commit: execution.commit, run: execution.run, sourceFingerprint: execution.sourceFingerprint, catalogFingerprint: execution.catalogFingerprint, executionSha256: hash(bytes), profile, verified: true });
  }
  for (const key of ['commit', 'run', 'sourceFingerprint', 'catalogFingerprint']) if (lanes.some(lane => lane[key] !== lanes[0][key])) throw Error(`Both qualification lanes must belong to one exact source/catalog/run: ${key}.`);
  return { schema: 'xtend.rmtx.profile-qualification.v1', profile, passed: true, lanes };
}
function evaluateFeatureScopeV3(rootDir, plan, options = {}) {
  const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json')));
  const errors = [], blockers = [], qualifications = {}, features = [], milestones = [];
  try { validatePlan(plan); if (/^0\.9\./u.test(manifest.version) && manifest.version !== plan.targetVersion) throw Error('Package version and release target differ.'); } catch (error) { errors.push(error.message); }
  function qualify(owner, profile, bindings) {
    if (errors.length) return false;
    if (!Object.hasOwn(qualifications, profile)) {
      try { qualifications[profile] = verifyBoundProfile(profile, bindings, { rootDir, sourceSha: options.sourceSha }); }
      catch (error) { qualifications[profile] = { profile, passed: false, error: error.message }; }
    }
    const result = qualifications[profile];
    if (!result.passed) blockers.push(`${owner}: ${result.error}`);
    return result.passed;
  }
  for (const feature of Array.isArray(plan.features) ? plan.features : []) {
    const ready = qualify(feature.name, feature.testProfile, feature.executionEvidence);
    features.push({ id: feature.id, name: feature.name, implementation: feature.status, status: ready ? 'ready' : 'implemented', required: feature.required, targetVersion: feature.targetVersion });
  }
  const nativeReady = plan.nativeCatalog && qualify('Native catalog', plan.nativeCatalog.testProfile, plan.nativeCatalog.executionEvidence);
  for (const milestone of Array.isArray(plan.milestones) ? plan.milestones : []) {
    const verified = qualify(milestone.id, milestone.testProfile, milestone.executionEvidence);
    milestones.push({ id: milestone.id, implementation: milestone.status, status: verified ? 'verified' : 'implemented' });
  }
  const ready = errors.length === 0 && blockers.length === 0;
  return { schema: contract.READINESS_SCHEMA, targetVersion: plan.targetVersion, applicable: /^0\.9\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u.test(options.version || manifest.version), state: ready ? 'ready' : 'implemented', planValid: errors.length === 0, ready, errors, blockers, features, nativeCatalog: { verified: Boolean(nativeReady), productiveEntries: 46, demoEntries: 1 }, milestones, qualifications };
}
async function importCi() {
  if (process.env.GITHUB_ACTIONS !== 'true') throw Error('Authenticated CI import requires the actual GitHub Actions consumer.');
  const { resolveImportedRmtxCi } = require('./rmtx-imported-ci.cjs');
  const sourceSha = require('node:child_process').execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const bindings = contract.executionBindings();
  for (let index = 0; index < contract.LANES.length; index++) {
    const lane = contract.LANES[index];
    await resolveImportedRmtxCi({ env: { ...process.env, XTEND_CI_LANE: lane.id, XTEND_TESTED_SHA: sourceSha }, directory: path.dirname(path.join(root, bindings.lanes[index].execution)) });
  }
}
async function main(args = process.argv.slice(2)) {
  if (args.length === 1 && args[0] === '--import-ci') { await importCi(); return; }
  if (args[0] === '--verify-lane') {
    const values = {}, allowed = new Set(['--profile', '--from', '--node']);
    for (let i = 1; i < args.length; i += 2) { if (!allowed.has(args[i]) || !args[i + 1] || Object.hasOwn(values, args[i])) throw Error('Invalid pinned lane verification arguments.'); values[args[i]] = args[i + 1]; }
    if (Object.keys(values).length !== 3 || process.version !== 'v' + values['--node'] || !contract.LANES.some(lane => lane.node === values['--node']) || !Object.values(contract.PROFILES).includes(values['--profile'])) throw Error('Exact pinned lane and release profile required.');
    const result = require('../test-runner/executor').verifyExecution({ verify: values['--profile'], from: values['--from'], project: false });
    if (result.status !== 'passed') throw Error(result.errors.join('\n') || 'Execution failed.');
    console.log(JSON.stringify({ status: result.status, profile: result.profile, executionId: result.executionId, node: process.version })); return;
  }
  if (args.length > 1 || args.length === 1 && args[0] !== '--check-ready') throw Error('Usage: node scripts/release/rmtx-qualification.cjs [--check-ready|--import-ci]');
  const result = require('./feature-scope.cjs').evaluateFeatureScope(root);
  console.log(JSON.stringify(result, null, 2));
  if (!result.planValid || args[0] === '--check-ready' && !result.ready) process.exitCode = 1;
}
module.exports = { validateRoleEvidence, validateTargetEvidence, validateCaseWitnessResult, validateExecutionIdentity, readContained, validatePlan, embeddedReport, verifyBoundProfile, evaluateFeatureScopeV3, importCi, main };
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
