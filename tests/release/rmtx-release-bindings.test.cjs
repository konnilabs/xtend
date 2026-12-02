'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { createHash } = require('node:crypto');
const contract = require('../../scripts/release/rmtx-release-contract.cjs');
const qualification = require('../../scripts/release/rmtx-qualification.cjs');
const root = path.resolve(__dirname, '../..');
const clone = value => JSON.parse(JSON.stringify(value));
const plan = () => JSON.parse(fs.readFileSync(path.join(root, 'scripts/release/feature-scope.json')));

test('release v3 declares implementation with complete no-skip profiles and both exact runtime lanes', () => {
  const value = plan(); assert.equal(contract.API_VERSION, '1.0.0'); assert.equal(value.schema, contract.PLAN_SCHEMA);
  assert.equal(qualification.validatePlan(value), value); assert.equal(contract.validateProfiles(), true);
  assert.deepEqual(contract.LANES.map(lane => lane.node), require('../../scripts/release/profile.cjs').lanes);
  assert(value.features.every(feature => feature.status === 'implemented'));
  for (const row of [...value.features, ...value.milestones, value.nativeCatalog]) assert.deepEqual(row.executionEvidence, contract.executionBindings());
});
test('declarative implementation cannot assert readiness or omit a feature, milestone, catalog role or lane', () => {
  for (const mutate of [p => { p.state = 'ready'; }, p => { p.features[0].status = 'ready'; }, p => p.features.pop(), p => p.milestones.pop(), p => { p.nativeCatalog.productiveEntries = 45; }, p => p.features[0].executionEvidence.lanes.pop(), p => { p.features[0].executionEvidence.lanes[0].node = '24.22.2'; }]) {
    const value = plan(); mutate(value); assert.throws(() => qualification.validatePlan(value));
  }
});
test('evidence paths, schema versions and unknown fields cannot redirect the qualification', () => {
  for (const mutate of [p => { p.schema = p.schema.replace(/\.v1$/u, '.v2'); }, p => { p.extra = true; }, p => { p.lanes[0].execution = '../old.json'; }, p => { p.lanes[0].execution = '/tmp/old.json'; }, p => { p.lanes[0].importedCI = 'alternate.json'; }, p => { p.lanes.reverse(); }]) {
    const value = contract.executionBindings(); mutate(value); assert.throws(() => contract.validateBindings(value));
  }
});
test('raw member and target evidence is embedded in the exact passed non-skipped suite result', () => {
  const lane = contract.LANES[0], raw = { schema: 'actual-test-fixture.v1', node: 'v' + lane.node, names: ['a'] };
  const packet = { schema: contract.SUITE_EVIDENCE_SCHEMA, canonicalSha256: createHash('sha256').update(JSON.stringify(raw)).digest('hex'), raw };
  const execution = { results: [{ id: 'rmtx-native-roles', result: { status: 'passed', skipCount: 0, report: packet } }] };
  assert.deepEqual(qualification.embeddedReport(execution, 'rmtx-native-roles', lane), raw);
  for (const mutate of [x => x.results.push(clone(x.results[0])), x => { x.results[0].result.skipCount = 1; }, x => { x.results[0].result.status = 'failed'; }, x => { x.results[0].result.report.raw.names.push('forged'); }, x => { x.results[0].result.report.raw.node = 'v26.5.0'; }]) {
    const value = clone(execution); mutate(value); assert.throws(() => qualification.embeddedReport(value, 'rmtx-native-roles', lane));
  }
});
test('contained evidence rejects traversal and repository-escaping symlinks before reading', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-qualification-paths-')); t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const inside = path.join(directory, 'repo'); fs.mkdirSync(inside); fs.writeFileSync(path.join(directory, 'outside.json'), '{}'); fs.writeFileSync(path.join(inside, 'safe.json'), '{}');
  assert.equal(qualification.readContained(inside, 'safe.json').toString(), '{}');
  for (const value of ['../outside.json', '/tmp/other.json', './safe.json', 'a/../safe.json']) assert.throws(() => qualification.readContained(inside, value));
  fs.symlinkSync(path.join(directory, 'outside.json'), path.join(inside, 'escape.json'));
  assert.throws(() => qualification.readContained(inside, 'escape.json'), /inside this checkout/);
});
test('a report for another source commit or runtime cannot enter a pinned lane', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-qualification-lanes-')); t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const bindings = contract.executionBindings(); const destination = path.join(directory, bindings.lanes[0].execution); fs.mkdirSync(path.dirname(destination), { recursive: true });
  for (const execution of [{ runtime: { node: 'v24.22.2' }, commit: 'a'.repeat(40), status: 'passed' }, { runtime: { node: 'v24.18.0' }, commit: 'b'.repeat(40), status: 'passed' }]) {
    fs.writeFileSync(destination, JSON.stringify(execution));
    assert.throws(() => qualification.validateExecutionIdentity(execution, contract.LANES[0], 'a'.repeat(40)), /commit, status or pinned runtime/);
    assert.throws(() => qualification.verifyBoundProfile(contract.PROFILES.joint, bindings, { rootDir: directory, sourceSha: 'a'.repeat(40) }), /actual current checkout/);
  }
});
test('tracked implementation does not become ready when current complete execution evidence is missing', () => {
  const report = require('../../scripts/release/feature-scope.cjs').evaluateFeatureScope(root);
  assert.equal(report.schema, contract.READINESS_SCHEMA); assert.equal(report.planValid, true);
  if (!report.ready) assert(report.blockers.length > 0);
  assert.equal(report.features.length, 2); assert.equal(report.milestones.length, 2);
});

test('dirty tests cannot qualify different clean candidate bytes that retain the same HEAD', () => {
  const lane = contract.LANES[0], commit = 'a'.repeat(40);
  const execution = { runtime: { node: 'v' + lane.node }, status: 'passed', commit, sourceFingerprint: createHash('sha256').update(Buffer.alloc(0)).digest('hex') };
  assert.equal(qualification.validateExecutionIdentity(execution, lane, commit), true);
  assert.throws(() => qualification.validateExecutionIdentity({ ...execution, sourceFingerprint: 'f'.repeat(64) }, lane, commit), /clean committed source/);
});

test('RMTX imported CI has its own independently pinned producer policy', () => {
  const { expectedProducer } = require('../../scripts/release/rmtx-imported-ci.cjs');
  const env = { XTEND_CI_LANE: 'node-24-lts', GITHUB_RUN_ID: '77', GITHUB_REPOSITORY: 'konnilabs/xtend', GITHUB_WORKFLOW_REF: 'konnilabs/xtend/.github/workflows/xtend-default-gates.yml@refs/heads/main', XTEND_TESTED_SHA: 'a'.repeat(40) };
  const expected = expectedProducer(env);
  assert.equal(expected.profile, 'rmtx-joint-release'); assert.equal(expected.job, 'rmtx-release-acceptance'); assert.equal(expected.producerNode, 'v24.18.0');
  for (const change of [{ GITHUB_REPOSITORY: 'foreign/xtend' }, { XTEND_CI_LANE: 'node-24-publish' }, { GITHUB_RUN_ID: '0' }, { XTEND_TESTED_SHA: 'HEAD' }, { GITHUB_WORKFLOW_REF: 'konnilabs/xtend/.github/workflows/untrusted.yml@refs/heads/main' }]) assert.throws(() => expectedProducer({ ...env, ...change }));
});
test('old, failed or wrong-job CI artifacts cannot stand in for the full RMTX producer', () => {
  const { expectedProducer } = require('../../scripts/release/rmtx-imported-ci.cjs');
  const { selectArtifact } = require('../../scripts/test-runner/imported-ci');
  const expected = expectedProducer({ XTEND_CI_LANE: 'node-26-current', GITHUB_RUN_ID: '77', GITHUB_REPOSITORY: 'konnilabs/xtend', GITHUB_WORKFLOW_REF: 'konnilabs/xtend/.github/workflows/xtend-default-gates.yml@refs/heads/main', XTEND_TESTED_SHA: 'a'.repeat(40) });
  const job = { name: expected.jobName, status: 'completed', conclusion: 'success', started_at: '2026-11-26T10:00:00Z', completed_at: '2026-11-26T11:00:00Z' };
  const artifact = { id: 8, name: 'xtend-shared-execution-node-26-current-rmtx-release-acceptance-attempt-1', created_at: '2026-11-26T10:59:00Z', expired: false, digest: 'sha256:' + 'c'.repeat(64), workflow_run: { id: 77 } };
  assert.equal(selectArtifact({ jobs: [job], artifacts: [artifact], expected }).profile, contract.PROFILES.joint);
  for (const changed of [{ ...artifact, created_at: '2026-11-25T10:59:00Z' }, { ...artifact, name: 'xtend-shared-execution-node-26-current-full-release-gates-attempt-1' }, { ...artifact, expired: true }]) assert.throws(() => selectArtifact({ jobs: [job], artifacts: [changed], expected }));
  assert.throws(() => selectArtifact({ jobs: [{ ...job, conclusion: 'failure' }], artifacts: [artifact], expected }));
});
function jobBlocks(source) {
  const body = source.slice(source.indexOf('\njobs:\n') + 7), matches = [...body.matchAll(/^  ([a-z][a-z0-9-]+):\s*$/gmu)];
  return new Map(matches.map((match, index) => [match[1], body.slice(match.index, matches[index + 1]?.index || body.length)]));
}
function dependencies(block) {
  const inline = block.match(/^    needs:\s*(\[[^\n]+\]|[^\s\n]+)\s*$/mu);
  if (inline) return inline[1].replace(/[\[\]'" ]/gu, '').split(',');
  const multiline = block.match(/^    needs:\s*\n((?:      - [^\n]+\n)+)/mu);
  return multiline ? [...multiline[1].matchAll(/      - ([^\n]+)/gu)].map(match => match[1]) : [];
}
test('dedicated complete acceptance is mandatory on PR/main/nightly without widening legacy job budgets', () => {
  const main = jobBlocks(fs.readFileSync(path.join(root, '.github/workflows/xtend-default-gates.yml'), 'utf8'));
  const nightly = jobBlocks(fs.readFileSync(path.join(root, '.github/workflows/xtend-nightly-build.yml'), 'utf8'));
  assert.match(main.get('pr-fast-gates'), /timeout-minutes: 20/u); assert.match(main.get('full-release-gates'), /timeout-minutes: 35/u); assert.match(nightly.get('nightly-build'), /timeout-minutes: 40/u);
  for (const jobs of [main, nightly]) {
    const producer = jobs.get('rmtx-release-acceptance'); assert(producer);
    assert.match(producer, /timeout-minutes: 120/u); assert.match(producer, /--profile rmtx-joint-release --jobs 1/u); assert.match(producer, /--verify rmtx-joint-release/u);
    assert.match(producer, /'24\.18\.0'/u); assert.match(producer, /'26\.5\.0'/u); assert.match(producer, /prepare_rmtx_editor_toolchain/u);
    assert(!/^    if:/mu.test(producer), 'PR/main/nightly producer cannot be silently conditional');
    assert.match(producer, /xtend-shared-execution-\$\{\{ matrix.runtime_lane \}\}-rmtx-release-acceptance-attempt-/u);
  }
  for (const name of ['core-installed-consumers','core-security-browser']) for (const gate of require('../../scripts/release/profile.cjs').gates) assert(dependencies(main.get(name)).includes(gate), `${name} must wait for expensive ${gate} before its fresh report`);
  assert(dependencies(main.get('release-seal')).includes('rmtx-release-acceptance'));
  assert(main.get('release-seal').indexOf('--import-ci') < main.get('release-seal').indexOf('pipeline.cjs seal'));
});
test('complete CI dependencies contain no missing job or dependency cycle', () => {
  for (const file of ['.github/workflows/xtend-default-gates.yml','.github/workflows/xtend-nightly-build.yml']) {
    const jobs = jobBlocks(fs.readFileSync(path.join(root, file), 'utf8')), complete = new Set();
    function visit(id, stack = new Set()) { assert(jobs.has(id), `missing ${id}`); assert(!stack.has(id), `cycle ${[...stack,id]}`); if (complete.has(id)) return; for (const dependency of dependencies(jobs.get(id))) visit(dependency, new Set([...stack,id])); complete.add(id); }
    for (const id of jobs.keys()) visit(id);
  }
});

test('all53 required source, ownership and policy cases need exact same-execution witnesses', () => {
  const ids = JSON.parse(fs.readFileSync(path.join(root, 'development/rmtx-a06/release-acceptance/targets.v1.json'))).cases.map(row => row.id);
  const result = { valid: true, errors: [], requiredCases: 53, verifiedCases: ids };
  assert.equal(qualification.validateCaseWitnessResult(result, root), true);
  for (const value of [{ ...result, verifiedCases: ids.slice(0,52) }, { ...result, verifiedCases: [...ids.slice(0,52), ids[0]] }, { ...result, requiredCases: 52 }, { ...result, valid: false }, { ...result, errors: ['No fresh browser witness'] }]) assert.throws(() => qualification.validateCaseWitnessResult(value, root), /53 required cases/);
});

test('temporary editor namespace admission is fixed to one pinned dedicated CI executable', t => {
  const sandbox = require('../../scripts/release/rmtx-editor-sandbox.cjs');
  const directory = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-editor-policy-'))); t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const env = { GITHUB_ACTIONS: 'true', GITHUB_JOB: 'rmtx-release-acceptance', GITHUB_REPOSITORY: 'konnilabs/xtend', GITHUB_RUN_ID: '77', GITHUB_RUN_ATTEMPT: '2', XTEND_CI_LANE: 'node-24-lts', RUNNER_TEMP: directory };
  const actual = sandbox.context(env); assert.equal(actual.binary, path.join(directory, 'rmtx-editor/VSCode-linux-x64/code'));
  assert.match(actual.profile, /^xtend-userns-[a-f0-9]{32}$/u);
  for (const change of [{ GITHUB_ACTIONS: 'false' }, { GITHUB_JOB: 'untrusted' }, { GITHUB_REPOSITORY: 'other/repository' }, { GITHUB_RUN_ATTEMPT: '0' }, { XTEND_CI_LANE: 'legacy' }]) assert.throws(() => sandbox.context({ ...env, ...change }));
  const suite = fs.readFileSync(path.join(root, 'tests/release/rmtx_release_suite.cjs'), 'utf8'); assert(!suite.includes("'--no-sandbox'")); assert(!suite.includes("'--disable-setuid-sandbox'"));
});

test('portable Core qualification uses new wire versions and exact two-lane raw paths', () => {
  const portable = require('../../scripts/release/rmtx-core-evidence.cjs');
  const profile = require('../../scripts/release/profile.cjs');
  assert.equal(profile.EVIDENCE, 'xtend.release.core-evidence.v1'); assert.equal(profile.RMTX_EVIDENCE, 'xtend.release.core-evidence.v2');
  assert(!profile.legacyGates.includes('rmtx-release-acceptance')); assert(profile.gates.includes('rmtx-release-acceptance'));
  const ctx = { sourceSha: 'a'.repeat(40), runId: '77', runAttempt: '2' };
  const index = { schema: portable.SCHEMA, apiVersion: portable.API_VERSION, profile: contract.PROFILES.joint, sourceSha: ctx.sourceSha, context: {runId:ctx.runId,runAttempt:ctx.runAttempt}, lanes: contract.LANES.map(lane => ({node:lane.node,archive:`core-evidence/rmtx/${lane.node}.zip`,metadata:{},execution:{file:`core-evidence/rmtx/${lane.node}/xtend-test-execution.json`,integrity:'controlled-shape-fixture'},binding:{file:`core-evidence/rmtx/${lane.node}/imported-ci-binding.json`,integrity:'controlled-shape-fixture'}})) };
  assert.equal(portable.validateIndex(index,ctx),index,'shape validation alone grants no release acceptance');
  for (const change of [p=>{p.schema=p.schema.replace(/\.v1$/u,'.v2')},p=>{p.profile='rmtx-tooling-release'},p=>{p.sourceSha='b'.repeat(40)},p=>{p.context.runAttempt='1'},p=>p.lanes.pop(),p=>p.lanes.reverse(),p=>{p.lanes[0].execution.file='../old.json'},p=>{p.lanes[0].archive='core-evidence/old.zip'},p=>{p.ready=true}]) {const value=clone(index);change(value);assert.throws(()=>portable.validateIndex(value,ctx));}
  assert.throws(()=>portable.verifyStored({context:ctx},{directory:root,artifact:{sourceSha:ctx.sourceSha}}),/qualification binding/);
});
test('portable Core qualification independently rejects another attempt and claimed success without actual full execution', () => {
  const portable=require('../../scripts/release/rmtx-core-evidence.cjs'),lane=contract.LANES[0],ctx={sourceSha:'a'.repeat(40),runId:'77',runAttempt:'2'};
  const jobs=[{name:'RMTX release acceptance (Node '+lane.node+')',status:'completed',conclusion:'success',run_id:77,head_sha:ctx.sourceSha,run_attempt:2,started_at:'2026-11-26T10:00:00Z',completed_at:'2026-11-26T11:00:00Z'}];
  const artifact={id:8,name:'xtend-shared-execution-'+lane.id+'-rmtx-release-acceptance-attempt-2',created_at:'2026-11-26T10:59:00Z',expired:false,digest:'sha256:'+'c'.repeat(64),workflow_run:{id:77,head_sha:ctx.sourceSha}};
  assert.equal(portable.bindingFor({jobs,available:[artifact],ctx,lane}).binding.producer.attempt,'2');
  assert.throws(()=>portable.bindingFor({jobs,available:[{...artifact,name:artifact.name.replace('attempt-2','attempt-1')}],ctx,lane}));
  const fake={runtime:{node:'v'+lane.node},status:'passed',commit:ctx.sourceSha,sourceFingerprint:createHash('sha256').update(Buffer.alloc(0)).digest('hex'),profile:contract.PROFILES.joint};
  assert.throws(()=>portable.verifyExecution(Buffer.from(JSON.stringify(fake)),{},{ctx,lane}),/standard execution/);
});
test('legacy Core needs preserve historical validation while current sealing requires RMTX', () => {
  const github=require('../../scripts/release/github.cjs'),profile=require('../../scripts/release/profile.cjs');
  const legacy=Object.fromEntries([...profile.legacyGates,'core-source-artifact','release-prepare','core-installed-consumers','core-security-browser'].map(name=>[name,{result:'success'}]));
  assert.doesNotThrow(()=>github.verifyNeeds(legacy,{legacyCore:true}));
  assert.throws(()=>github.verifyNeeds(legacy),/rmtx-release-acceptance/);
  assert.doesNotThrow(()=>github.verifyNeeds({...legacy,'rmtx-release-acceptance':{result:'success'}}));
});

test('the actual readiness CLI initializes its dispatcher before evaluating a v3 plan', () => {
  const {spawnSync} = require('node:child_process');
  for (const args of [[], ['--check-ready']]) {
    const child = spawnSync(process.execPath, ['--max-old-space-size=384', path.join(root,'scripts/release/rmtx-qualification.cjs'), ...args], {cwd:root,env:process.env,encoding:'utf8',timeout:30000});
    assert.ifError(child.error); const observed = JSON.parse(child.stdout);
    assert.equal(observed.schema,contract.READINESS_SCHEMA); assert.equal(observed.planValid,true);
    assert.equal(child.status,args.length && !observed.ready ? 1 : 0);
    assert(!child.stderr.includes('circular dependency')); assert(!child.stderr.includes('is not a function'));
  }
});
