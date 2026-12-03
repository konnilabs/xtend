'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { evaluateFeatureScope, assertReleaseFeaturePlan, assertReleaseFeatureReadiness } = require('../../scripts/release/feature-scope.cjs');
const root = path.resolve(__dirname, '../..');
function fixture(t) {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-feature-scope-')); t.after(() => fs.rmSync(temporary, { recursive: true, force: true }));
  fs.mkdirSync(path.join(temporary, 'scripts/release'), { recursive: true }); fs.writeFileSync(path.join(temporary, 'package.json'), JSON.stringify({ version: '0.9.0' }));
  return { root: temporary, file: path.join(temporary, 'scripts/release/feature-scope.json'), plan: JSON.parse(fs.readFileSync(path.join(root, 'scripts/release/feature-scope.json'))) };
}
test('0.9 implementation plan requires actual full two-lane qualification before readiness', () => {
  const report = evaluateFeatureScope(root);
  assert(report.planValid); assert.equal(report.schema, 'xtend.release.feature-readiness.v3');
  assert.equal(assertReleaseFeaturePlan(root).planValid, true, 'technical candidates do not invent release qualification');
  assert.deepEqual(report.features.map(feature => feature.id), ['rmtx', 'xtensions-2']);
  if (!report.ready) assert.throws(() => assertReleaseFeatureReadiness(root), error => error.code === 'xtend.release.features_pending');
  assert.equal(assertReleaseFeatureReadiness(root, { version: '0.8.0' }).applicable, false);
});
test('a smaller scope or declared ready flag cannot replace v3 execution observations', t => {
  const f = fixture(t);
  fs.writeFileSync(f.file, JSON.stringify({ ...f.plan, features: f.plan.features.slice(0, 1) }));
  assert.equal(evaluateFeatureScope(f.root).planValid, false);
  assert.throws(() => assertReleaseFeaturePlan(f.root), error => error.code === 'xtend.release.feature_plan_invalid');
  fs.writeFileSync(f.file, JSON.stringify({ ...f.plan, features: f.plan.features.map(feature => ({ ...feature, status: 'ready' })) }));
  assert.equal(evaluateFeatureScope(f.root).ready, false); assert.equal(evaluateFeatureScope(f.root).planValid, false);
});
test('v2 keeps its original separate ready-plus-bound-evidence semantics', t => {
  const f = fixture(t), legacy = f.plan;
  legacy.schema = 'xtend.release.feature-scope.v2'; legacy.state = 'preparing';
  legacy.targetVersion = '0.9.0';
  for (const feature of legacy.features) { feature.targetVersion = '0.9.0'; feature.status = 'preparing'; feature.testProfile = null; feature.executionEvidence = null; }
  delete legacy.nativeCatalog.testProfile; delete legacy.nativeCatalog.executionEvidence;
  for (const milestone of legacy.milestones) { milestone.status = milestone.id === 'A06.5' ? 'implemented' : 'preparing'; milestone.testProfile = null; milestone.executionEvidence = null; }
  fs.writeFileSync(f.file, JSON.stringify(legacy));
  assert.equal(evaluateFeatureScope(f.root).schema, 'xtend.release.feature-readiness.v2');
  assert.equal(evaluateFeatureScope(f.root).ready, false); assert.equal(evaluateFeatureScope(f.root).planValid, true);
  for (const feature of legacy.features) feature.status = 'ready'; fs.writeFileSync(f.file, JSON.stringify(legacy));
  assert(evaluateFeatureScope(f.root).blockers.some(value => value.includes('bound execution evidence')));
});
test('0.9 cannot omit native catalog entries, tooling or joint acceptance profiles', () => {
  const plan = JSON.parse(fs.readFileSync(path.join(root, 'scripts/release/feature-scope.json')));
  assert.equal(plan.schema, 'xtend.release.feature-scope.v3');
  assert.equal(plan.nativeCatalog.productiveEntries, 46); assert.equal(plan.nativeCatalog.demoEntries, 1);
  assert.deepEqual(plan.milestones.map(row => row.id), ['A06.5', 'A06.6']);
  assert.equal(plan.nativeCatalog.testProfile, 'rmtx-native-catalog-release');
  assert.equal(plan.milestones[0].testProfile, 'rmtx-tooling-release'); assert.equal(plan.milestones[1].testProfile, 'rmtx-joint-release');
});
