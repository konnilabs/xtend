'use strict';
// A06.6 private release qualification. Existing execution-report v1 is retained.
const API_VERSION = '1.0.0';
const PLAN_SCHEMA = 'xtend.release.feature-scope.v3';
const READINESS_SCHEMA = 'xtend.release.feature-readiness.v3';
const BINDINGS_SCHEMA = 'xtend.release.execution-bindings.v1';
const SUITE_EVIDENCE_SCHEMA = 'xtend.rmtx.suite-evidence.v1';
const LANES = Object.freeze([
  Object.freeze({ id: 'node-24-lts', node: '24.18.0', directory: 'node-24', binaryEnvironment: 'XTEND_RELEASE_NODE_24' }),
  Object.freeze({ id: 'node-26-current', node: '26.5.0', directory: 'node-26', binaryEnvironment: 'XTEND_RELEASE_NODE_26' })
]);
const PROFILES = Object.freeze({ tooling: 'rmtx-tooling-release', catalog: 'rmtx-native-catalog-release', targets: 'rmtx-target-release', joint: 'rmtx-joint-release' });
const REQUIRED_SUITES = Object.freeze({
  [PROFILES.tooling]: Object.freeze(['rmtx-project-tooling', 'rmtx-editor-host', 'type-exports', 'epic13-package-export-lock', 'typescript-components', 'type-exports-rmt', 'rmt-artifact-parity', 'xtensions-consumer-package']),
  [PROFILES.catalog]: Object.freeze(['rmtx-native-roles']),
  [PROFILES.targets]: Object.freeze(['rmtx-target-matrix', 'rmtx-release-contracts', 'xtensions-runtime', 'xtensions-runtime-browser', 'xtensions-consumer-package'])
});
function executionBindings() {
  return { schema: BINDINGS_SCHEMA, lanes: LANES.map(lane => ({ lane: lane.id, node: lane.node,
    execution: `.xtend-test-results/rmtx-release/${lane.directory}/xtend-test-execution.json`,
    importedCI: `.xtend-test-results/rmtx-release/${lane.directory}/imported-ci-binding.json` })) };
}
function exactKeys(value, names) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name));
}
function validateBindings(value) {
  if (!exactKeys(value, ['schema', 'lanes']) || value.schema !== BINDINGS_SCHEMA || !Array.isArray(value.lanes) || value.lanes.length !== LANES.length) throw Error('Exact two-lane execution bindings v1 required.');
  const expected = executionBindings();
  for (let index = 0; index < LANES.length; index++) {
    if (!exactKeys(value.lanes[index], ['lane', 'node', 'execution', 'importedCI']) ||
      Object.keys(expected.lanes[index]).some(key => value.lanes[index][key] !== expected.lanes[index][key])) throw Error('Execution lane, runtime or evidence path differs from the release policy.');
  }
  return value;
}
function validateProfiles(reader = require('../test-runner/catalog')) {
  for (const [profile, required] of Object.entries(REQUIRED_SUITES)) {
    const entry = reader.catalog.profiles[profile];
    if (!entry || entry.requireNoSkips !== true || (entry.advisory || []).length) throw Error(`Required no-skip release profile missing: ${profile}.`);
    const actual = reader.profileIds(profile);
    if (required.length !== actual.length || required.some(id => !actual.includes(id))) throw Error(`Release profile coverage differs: ${profile}.`);
  }
  const entry = reader.catalog.profiles[PROFILES.joint];
  if (!entry || entry.requireNoSkips !== true || (entry.advisory || []).length) throw Error('Required joint no-skip release profile missing.');
  const expected = [...new Set(Object.values(REQUIRED_SUITES).flat())].sort();
  const actual = reader.profileIds(PROFILES.joint).sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw Error('Joint release profile must cover exact tooling, catalog and target profiles.');
  return true;
}
module.exports = { API_VERSION, PLAN_SCHEMA, READINESS_SCHEMA, BINDINGS_SCHEMA, SUITE_EVIDENCE_SCHEMA, LANES, PROFILES, REQUIRED_SUITES, executionBindings, validateBindings, validateProfiles, exactKeys };
