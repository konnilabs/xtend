'use strict';
// Separate A06.6 producer policy. Imported-CI v1 remains unchanged.
const fs = require('node:fs'), path = require('node:path');
const { promisify, isDeepStrictEqual: same } = require('node:util');
const execFile = promisify(require('node:child_process').execFile);
const { selectArtifact, readArchive } = require('../test-runner/imported-ci');
const { hash } = require('../test-runner/catalog');
const { LANES, PROFILES } = require('./rmtx-release-contract.cjs');
const root = path.resolve(__dirname, '../..');
const positive = value => /^[1-9]\d*$/u.test(String(value));
function expectedProducer(env = process.env) {
  const lane = LANES.find(row => row.id === env.XTEND_CI_LANE);
  if (!lane || !positive(env.GITHUB_RUN_ID) || env.GITHUB_REPOSITORY !== 'konnilabs/xtend' || !env.GITHUB_WORKFLOW_REF || !/^[a-f0-9]{40}$/u.test(env.XTEND_TESTED_SHA || '')) throw Error('Independent pinned RMTX workflow, source and lane expectations are required.');
  const allowedWorkflows = ['.github/workflows/xtend-default-gates.yml', '.github/workflows/xtend-nightly-build.yml'];
  if (!allowedWorkflows.some(file => env.GITHUB_WORKFLOW_REF.startsWith(env.GITHUB_REPOSITORY + '/' + file + '@'))) throw Error('Unregistered RMTX producer workflow.');
  return { repository: env.GITHUB_REPOSITORY, workflow: env.GITHUB_WORKFLOW_REF, job: 'rmtx-release-acceptance', jobName: `RMTX release acceptance (Node ${lane.node})`, lane: lane.id, runId: env.GITHUB_RUN_ID, testedSHA: env.XTEND_TESTED_SHA, producerNode: 'v' + lane.node, platform: 'linux', arch: 'x64', profile: PROFILES.joint };
}
async function resolveImportedRmtxCi({ env = process.env, api, provenance: identity, directory } = {}) {
  if (!directory) throw Error('A fixed RMTX lane destination is required.');
  const reportPath = path.join(directory, 'xtend-test-execution.json'), bindingPath = path.join(directory, 'imported-ci-binding.json');
  fs.rmSync(reportPath, { force: true }); fs.rmSync(bindingPath, { force: true });
  const expected = expectedProducer(env);
  if (!positive(env.GITHUB_RUN_ATTEMPT)) throw Error('An independent exact RMTX workflow attempt is required.');
  const call = api || (async (endpoint, paginated = false) => (await execFile('gh', ['api', endpoint, ...(paginated ? ['--paginate', '--slurp'] : [])], { timeout: 60000, maxBuffer: 64 * 1024 * 1024, encoding: 'buffer' })).stdout);
  const base = `/repos/${expected.repository}/actions`, pages = async (endpoint, key) => JSON.parse(await call(endpoint, true)).flatMap(page => page[key]);
  const jobs = () => pages(`${base}/runs/${expected.runId}/jobs?filter=latest&per_page=100`, 'jobs');
  const artifacts = await pages(`${base}/runs/${expected.runId}/artifacts?per_page=100`, 'artifacts');
  const binding = selectArtifact({ jobs: await jobs(), artifacts, expected });
  if (binding.producer.attempt !== env.GITHUB_RUN_ATTEMPT) throw Error('RMTX producer belongs to another workflow attempt.');
  const bytes = await readArchive(await call(`${base}/artifacts/${binding.artifact.id}/zip`), binding);
  const confirmed = selectArtifact({ jobs: await jobs(), artifacts: await pages(`${base}/runs/${expected.runId}/artifacts?per_page=100`, 'artifacts'), expected });
  if (!same(binding, confirmed)) throw Error('RMTX producer or artifact changed during resolution.');
  binding.executionDigest = hash(bytes);
  const { provenance, verifyExecution } = require('../test-runner/executor');
  const current = identity || provenance({ requireComplete: false });
  const result = verifyExecution({ verify: PROFILES.joint, executionReport: JSON.parse(bytes), importedCi: binding, executionBytes: bytes, provenance: current, project: false });
  if (result.status !== 'passed') throw Error(result.errors.join('\n') || 'Authenticated RMTX joint execution failed.');
  fs.mkdirSync(directory, { recursive: true }); fs.writeFileSync(reportPath, bytes); fs.writeFileSync(bindingPath, JSON.stringify(binding, null, 2) + '\n');
  return binding;
}
module.exports = { expectedProducer, resolveImportedRmtxCi };
