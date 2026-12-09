'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const lab = require('../../xtend-builder/generators/rmt-kernel-lab');
const { parseSource, shareCanonicalHelpers } = require('../../xtend-builder/generators/rmt-kernel-lab-graph');
const { createPositiveResultCache } = require('../../xtend-builder/generators/rmt-kernel-lab-cache');
const rootDir = path.resolve(__dirname, '../..');

function fixture(t, paths) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-kernel-mainline-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  paths.forEach((file) => {
    const target = path.join(directory, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(rootDir, file), target);
  });
  return directory;
}

test('scheduler builds and checks only its three canonical inputs, without Runtime or DOM sources', (t) => {
  const directory = fixture(t, [lab.MICROKERNEL_PATH, lab.MICROKERNEL_TYPES_PATH, lab.MICROKERNEL_PACKAGE_PATH]);
  const plan = lab.createRmtKernelLabBuild({ rootDir: directory, profile: 'microkernel' });
  assert.equal(plan.ok, true);
  assert.equal(plan.status, 'planned');
  assert.equal(plan.outputs.length, 3);
  assert.equal(fs.existsSync(path.join(directory, 'rmt-kernel/dist')), false);
  const write = lab.createRmtKernelLabBuild({ rootDir: directory, profile: 'microkernel', write: true });
  assert.equal(write.ok, true);
  assert.equal(write.status, 'written');
  const manifestBytes = fs.readFileSync(path.join(directory, lab.MICROKERNEL_OUTPUT_MANIFEST_PATH), 'utf8');
  assert.equal(lab.createRmtKernelLabBuild({ rootDir: directory, profile: 'microkernel', check: true }).status, 'current');
  assert.equal(lab.createRmtKernelLabAnalysis({ rootDir: directory, profile: 'microkernel' }).ok, true);
  fs.appendFileSync(path.join(directory, lab.MICROKERNEL_DIST_PATH), '\n// stale output\n');
  const stale = lab.createRmtKernelLabBuild({ rootDir: directory, profile: 'microkernel', check: true });
  assert.equal(stale.ok, false);
  assert.equal(stale.status, 'out_of_date');
  assert.equal(lab.createRmtKernelLabBuild({ rootDir: directory, profile: 'microkernel', write: true }).ok, true);
  assert.equal(fs.readFileSync(path.join(directory, lab.MICROKERNEL_OUTPUT_MANIFEST_PATH), 'utf8'), manifestBytes);
  assert.equal(fs.readFileSync(path.join(directory, lab.MICROKERNEL_DIST_PATH), 'utf8'), fs.readFileSync(path.join(directory, lab.MICROKERNEL_PATH), 'utf8'));
});

test('version assertions and forbidden package dependencies block without writing', (t) => {
  const directory = fixture(t, [lab.MICROKERNEL_PATH, lab.MICROKERNEL_TYPES_PATH, lab.MICROKERNEL_PACKAGE_PATH]);
  const mismatch = lab.createRmtKernelLabBuild({ rootDir: directory, profile: 'microkernel', version: '99.0.0', write: true });
  assert.equal(mismatch.ok, false);
  assert(mismatch.diagnostics.some((entry) => entry.code === 'xtend.rmt.kernel_lab.kernel_version_mismatch'));
  assert.equal(fs.existsSync(path.join(directory, 'rmt-kernel/dist')), false);
  const packagePath = path.join(directory, lab.MICROKERNEL_PACKAGE_PATH);
  const manifest = JSON.parse(fs.readFileSync(packagePath));
  manifest.dependencies = { 'some-service': '1.0.0' };
  fs.writeFileSync(packagePath, JSON.stringify(manifest));
  const dependency = lab.createRmtKernelLabBuild({ rootDir: directory, profile: 'microkernel', write: true });
  assert.equal(dependency.ok, false);
  assert(dependency.diagnostics.some((entry) => entry.code === 'xtend.rmt.kernel_lab.kernel_package_dependency'));
});

test('the AST kernel boundary rejects imports independently of service names and syntax', () => {
  const source = fs.readFileSync(path.join(rootDir, lab.MICROKERNEL_PATH), 'utf8');
  for (const prefix of [
    "import {} from './rmt-motion-policy-model.js';",
    "export * from './plain-math.js';",
    "const load = () => import('./plain-math.js');",
    "const load = () => require('./plain-math.js');",
    'const load = (specifier) => import(specifier);',
    'const load = (specifier) => require(specifier);'
  ]) {
    const report = lab.createMicrokernelReport(rootDir, { sources: { [lab.MICROKERNEL_PATH]: `${prefix}\n${source}` } });
    assert.equal(report.ok, false, prefix);
    assert(report.violations.some((entry) => entry.code === 'xtend.rmt.kernel_lab.microkernel_service_import'), prefix);
  }
  const declarations = fs.readFileSync(path.join(rootDir, lab.MICROKERNEL_TYPES_PATH), 'utf8');
  const typeDependency = lab.createMicrokernelReport(rootDir, { sources: { [lab.MICROKERNEL_TYPES_PATH]: `${declarations}\nexport type HiddenDependency = import('./external-types').Value;` } });
  assert.equal(typeDependency.ok, false);
  assert(typeDependency.violations.some((entry) => entry.code === 'xtend.rmt.kernel_lab.microkernel_service_import'));
});

test('ambient clocks and scheduling APIs are forbidden but port members and quoted examples are allowed', () => {
  const source = fs.readFileSync(path.join(rootDir, lab.MICROKERNEL_PATH), 'utf8');
  for (const statement of ['Date.now();', 'setTimeout(() => {}, 1);', 'globalThis.queueMicrotask(() => {});']) {
    const report = lab.createMicrokernelReport(rootDir, { sources: { [lab.MICROKERNEL_PATH]: `${source}\n${statement}` } });
    assert(report.violations.some((entry) => entry.code === 'xtend.rmt.kernel_lab.microkernel_direct_host'), statement);
  }
  const report = lab.createMicrokernelReport(rootDir, { sources: { [lab.MICROKERNEL_PATH]: `${source}\n// Date.now(); import './service.js';\nconst example = 'setTimeout and globalThis';\nfunction usePort(host) { return host.setTimeout(() => {}, 1); }` } });
  assert.equal(report.ok, true);
});

test('source closures retain precise literal ranges for imports, reexports, dynamic imports and require', (t) => {
  const directory = fixture(t, []);
  const source = "import './b.js';\nexport { b } from './b.js';\nconst load = () => import('./b.js');\nconst common = () => require('./b.js');\n";
  fs.writeFileSync(path.join(directory, 'a.js'), source);
  fs.writeFileSync(path.join(directory, 'b.js'), 'export const b = 1;\n');
  const closure = lab.createRmtKernelSourceClosure({ rootDir: directory, entryPaths: ['a.js'] });
  assert.equal(closure.ok, true);
  assert.deepEqual(closure.paths.sort(), ['a.js', 'b.js']);
  assert.deepEqual(closure.edges.map((edge) => edge.kind), ['import', 'reexport', 'dynamic-import', 'require']);
  closure.edges.forEach((edge) => assert.equal(source.slice(edge.start, edge.end), "'./b.js'"));
  assert.equal(parseSource("const load = () => import(name);", 'computed.js').imports[0].specifier, null);
});

test('package closure mappings require explicitly allowed external roots', (t) => {
  const directory = fixture(t, []);
  const packageRoot = fixture(t, []);
  fs.writeFileSync(path.join(directory, 'a.js'), "import { value } from 'external-package';\n");
  fs.writeFileSync(path.join(packageRoot, 'entry.js'), 'export const value = 1;\n');
  const packageMappings = { 'external-package': path.join(packageRoot, 'entry.js') };
  assert.equal(lab.createRmtKernelSourceClosure({ rootDir: directory, entryPaths: ['a.js'], packageMappings }).ok, false);
  assert.equal(lab.createRmtKernelSourceClosure({ rootDir: directory, entryPaths: ['a.js'], packageMappings, allowedRoots: [packageRoot] }).ok, true);
  assert.equal(lab.createRmtKernelSourceClosure({ rootDir: directory, entryPaths: ['a.js'] }).ok, false);
  fs.symlinkSync(path.join(packageRoot, 'entry.js'), path.join(directory, 'escape.js'));
  assert.equal(lab.createRmtKernelSourceClosure({ rootDir: directory, entryPaths: ['escape.js'] }).ok, false);
  assert.equal(lab.createRmtKernelSourceClosure({ rootDir: directory, entryPaths: ['escape.js'], allowedRoots: [packageRoot] }).ok, true);
});

test('single-artifact API and clean build enforce the same captured kernel boundary', (t) => {
  const directory = fixture(t, lab.KERNEL_SOURCE_INPUTS.map((entry) => entry.path));
  fs.appendFileSync(path.join(directory, lab.MICROKERNEL_PATH), "\nexport * from './unlisted-helper.js';\n");
  const artifact = lab.createRmtKernelSourceArtifact({ rootDir: directory, artifactPath: 'xtendrmt/rmt-runtime.browser.js' });
  const build = lab.createRmtKernelLabBuild({ rootDir: directory, profile: 'clean' });
  assert.equal(artifact.ok, false);
  assert.equal(build.ok, false);
  for (const result of [artifact, build]) assert(result.diagnostics.some((entry) => entry.code === 'xtend.rmt.kernel_lab.microkernel_service_import'));
});

test('architectural layers reject a service to tooling dependency even when MVC roles are legal', () => {
  const snapshot = lab.createRmtKernelSourceSnapshot({ rootDir });
  const service = snapshot.manifest.modules.find((entry) => entry.layer === 'service' && entry.mvcRole === 'adapter');
  const tooling = snapshot.manifest.modules.find((entry) => entry.layer === 'tooling');
  service.dependsOn = [...(service.dependsOn || []), tooling.id];
  const validation = lab.validateKernelSourceSnapshot(snapshot);
  assert.equal(validation.ok, false);
  assert(validation.layerReport.violations.some((entry) => entry.code === 'xtend.rmt.kernel_lab.layer_edge' && entry.moduleId === service.id));
});

test('shared helper assembly preserves AST-distinct bodies and uses one owner for identical functions', () => {
  const identical = shareCanonicalHelpers(['function selected(value) { return value + 1; }', 'function selected(value) {\nreturn value + 1;\n}'], ['selected']);
  assert.equal(identical.definitions.length, 1);
  assert(identical.moduleSources.every((source) => source.includes('const selected = __XTENDRMT_SHARED__.selected;')));
  const different = shareCanonicalHelpers(['function selected(value) { return value + 1; }', 'function selected(value) { return value + 2; }'], ['selected']);
  assert.equal(different.definitions.length, 0);
  const captured = shareCanonicalHelpers(['const bias = 1; function selected(value) { return value + bias; }', 'const bias = 2; function selected(value) { return value + bias; }'], ['selected']);
  assert.equal(captured.definitions.length, 0);
});

test('explicit registry binding exports private factories and removes only the declared top-level CJS shim', () => {
  const source = `/* modules/private-example.js */
const __PRIVATE_EXAMPLE__ = {};
(function registerExampleModule(global) {
  const appModules = global.AppModules || (global.AppModules = {});
  appModules.exampleFactory = function exampleFactory() {
    const module = { exports: {} };
    if (typeof module !== 'undefined' && module.exports) { module.exports.nested = true; }
    return module.exports.nested;
  };
})(__PRIVATE_EXAMPLE__);
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { exampleFactory: __PRIVATE_EXAMPLE__.AppModules.exampleFactory };
}`;
  const entry = { id: 'example', sourcePath: 'example.js', registryScope: '__PRIVATE_EXAMPLE__', cjsExportShim: true, provides: ['exampleFactory'] };
  const assembled = lab.assembleRmtKernelModuleSource(source, entry);
  const registry = { AppModules: {} };
  const sentinel = Object.freeze({ existing: true });
  vm.runInNewContext(assembled, { __XTENDRMT_GLOBAL__: registry, module: { exports: sentinel } });
  assert.equal(registry.AppModules.exampleFactory(), true, 'nested vendor-style module.exports remains functional');
  assert.deepEqual(Object.keys(sentinel), ['existing']);
  assert.throws(() => lab.assembleRmtKernelModuleSource(source.replace('const __PRIVATE_EXAMPLE__ = {};', 'const __PRIVATE_EXAMPLE__ = globalThis;'), entry), /private object/);
  assert.throws(() => lab.assembleRmtKernelModuleSource(source, { ...entry, registryScope: '__MISSING__' }), /private object/);
});

test('private bounded result storage preserves value shapes and isolates every returned copy', () => {
  const cache = createPositiveResultCache(2, 1024);
  const original = { ownUndefined: undefined, map: new Map([['key', 1]]), set: new Set(['value']) };
  cache.set('a', original);
  original.map.set('poison', true);
  const first = cache.get('a');
  assert(Object.hasOwn(first, 'ownUndefined'));
  assert(first.map instanceof Map);
  assert(first.set instanceof Set);
  assert.equal(first.map.has('poison'), false);
  first.set.add('poison');
  assert.equal(cache.get('a').set.has('poison'), false);
  cache.set('b', { value: 2 });
  cache.get('a');
  cache.set('c', { value: 3 });
  assert.equal(cache.get('b'), null, 'least recently used entry is bounded');
  cache.set('oversized', { value: 'x'.repeat(2048) });
  assert.equal(cache.get('oversized'), null, 'oversized entries are not retained');
});

test('content validation and assembly invalidate bytes, effective manifests and version assertions', (t) => {
  const directory = fixture(t, lab.KERNEL_SOURCE_INPUTS.map((entry) => entry.path));
  const sourcePath = path.join(directory, lab.MICROKERNEL_PATH);
  const original = fs.readFileSync(sourcePath, 'utf8');
  const valid = `${original}\n/* probe___ */\n`;
  const invalid = `${original}\nDate.now();   \n`;
  assert.equal(valid.length, invalid.length);
  fs.writeFileSync(sourcePath, valid);
  const fixedTime = new Date('2026-01-01T00:00:00.000Z');
  fs.utimesSync(sourcePath, fixedTime, fixedTime);
  const stat = fs.statSync(sourcePath);
  const snapshot = lab.createRmtKernelSourceSnapshot({ rootDir: directory });
  const validation = lab.validateKernelSourceSnapshot(snapshot);
  assert.equal(validation.ok, true);
  const snapshotManifestBeforeReportMutation = JSON.stringify(snapshot.manifest);
  validation.mvcReport.entries.find((entry) => Array.isArray(entry.ports)).ports.push('external-poison');
  validation.ok = false;
  validation.mvcReport.violations.push({ code: 'external-poison' });
  validation.layerReport.edges.length = 0;
  assert.equal(JSON.stringify(snapshot.manifest), snapshotManifestBeforeReportMutation,
    'even the first returned report shares no mutable arrays with the captured manifest');
  const unchanged = lab.validateKernelSourceSnapshot(lab.createRmtKernelSourceSnapshot({ rootDir: directory }));
  assert.equal(unchanged.ok, true);
  assert(unchanged.layerReport.edges.length > 0);
  assert.equal(unchanged.mvcReport.violations.some((entry) => entry.code === 'external-poison'), false);
  const first = lab.createRmtKernelSourceArtifacts({ rootDir: directory, snapshot,
    artifactPaths: ['xtendrmt/rmt-manifest.json'] });
  assert.equal(first.ok, true);
  const expectedHash = first.artifacts['xtendrmt/rmt-manifest.json'].sha256;
  first.artifacts['xtendrmt/rmt-manifest.json'].sha256 = 'external-poison';
  first.artifacts['xtendrmt/rmt-manifest.json'].architectureReport.violations.push({ code: 'external-poison' });
  const replay = lab.createRmtKernelSourceArtifacts({ rootDir: directory, snapshot: lab.createRmtKernelSourceSnapshot({ rootDir: directory }),
    artifactPaths: ['xtendrmt/rmt-manifest.json'] });
  assert.equal(replay.artifacts['xtendrmt/rmt-manifest.json'].sha256, expectedHash);
  assert.equal(replay.artifacts['xtendrmt/rmt-manifest.json'].architectureReport.violations.length, 0);
  for (const create of [lab.createRmtKernelSourceArtifact, lab.createRmtKernelSourceArtifacts]) {
    const mismatch = create({ rootDir: directory, snapshot, version: '99.0.0',
      artifactPath: 'xtendrmt/rmt-manifest.json', artifactPaths: ['xtendrmt/rmt-manifest.json'] });
    const artifact = mismatch.artifacts ? mismatch.artifacts['xtendrmt/rmt-manifest.json'] : mismatch;
    assert.equal(artifact.ok, false);
    assert(artifact.diagnostics.some((entry) => entry.code === 'xtend.rmt.kernel_lab.kernel_version_mismatch'));
  }
  snapshot.manifest.schema = 'external-mutated-schema';
  assert.equal(lab.validateKernelSourceSnapshot(snapshot).ok, false, 'parsed manifest is part of the effective content key');
  fs.writeFileSync(sourcePath, invalid);
  fs.utimesSync(sourcePath, stat.atime, stat.mtime);
  assert.equal(fs.statSync(sourcePath).mtimeMs, stat.mtimeMs);
  const changed = lab.validateKernelSourceSnapshot(lab.createRmtKernelSourceSnapshot({ rootDir: directory }));
  assert.equal(changed.ok, false);
  assert(changed.diagnostics.some((entry) => entry.code === 'xtend.rmt.kernel_lab.microkernel_direct_host'));
  fs.writeFileSync(sourcePath, valid);
  assert.equal(lab.validateKernelSourceSnapshot(lab.createRmtKernelSourceSnapshot({ rootDir: directory })).ok, true,
    'a repaired source is freshly accepted after a failed validation');
  const packagePath = path.join(directory, lab.MICROKERNEL_PACKAGE_PATH);
  const pkg = JSON.parse(fs.readFileSync(packagePath));
  const oldVersion = pkg.version;
  pkg.version = '99.0.1';
  fs.utimesSync(packagePath, fixedTime, fixedTime);
  const packageStat = fs.statSync(packagePath);
  fs.writeFileSync(packagePath, JSON.stringify(pkg));
  fs.utimesSync(packagePath, packageStat.atime, packageStat.mtime);
  assert.equal(fs.statSync(packagePath).mtimeMs, packageStat.mtimeMs);
  const versionChanged = lab.createRmtKernelSourceArtifact({ rootDir: directory, version: oldVersion,
    artifactPath: 'xtendrmt/rmt-manifest.json' });
  assert.equal(versionChanged.ok, false);
  assert(versionChanged.diagnostics.some((entry) => entry.code === 'xtend.rmt.kernel_lab.kernel_version_mismatch'));
});

test('retargeted identical-byte symlinks cannot reuse positive graph or snapshot gates', (t) => {
  const directory = fixture(t, lab.KERNEL_SOURCE_INPUTS.map((entry) => entry.path));
  const outside = fixture(t, []);
  const sourcePath = path.join(directory, lab.MICROKERNEL_PATH);
  const bytes = fs.readFileSync(sourcePath);
  const internalTarget = path.join(directory, 'scheduler-internal.js');
  const externalTarget = path.join(outside, 'scheduler-outside.js');
  fs.writeFileSync(internalTarget, bytes);
  fs.writeFileSync(externalTarget, bytes);
  fs.rmSync(sourcePath);
  fs.symlinkSync(internalTarget, sourcePath);
  const snapshot = lab.createRmtKernelSourceSnapshot({ rootDir: directory });
  assert.equal(lab.validateKernelSourceSnapshot(snapshot).ok, true);
  assert.equal(lab.createRmtKernelSourceClosure({ rootDir: directory, entryPaths: [lab.MICROKERNEL_PATH] }).ok, true);
  fs.rmSync(sourcePath);
  fs.symlinkSync(externalTarget, sourcePath);
  assert.throws(() => lab.createRmtKernelSourceSnapshot({ rootDir: directory }), { code: 'xtend.rmt.kernel_lab.source_escape' });
  assert.throws(() => lab.validateKernelSourceSnapshot(snapshot), { code: 'xtend.rmt.kernel_lab.source_escape' });
  const closure = lab.createRmtKernelSourceClosure({ rootDir: directory, entryPaths: [lab.MICROKERNEL_PATH] });
  assert.equal(closure.ok, false);
  assert(closure.diagnostics.some((entry) => entry.code === 'xtend.rmt.kernel_lab.closure_escape'));
});

test('mutable snapshots cannot introduce unkeyed live source reads or escaped manifest paths', (t) => {
  const directory = fixture(t, lab.KERNEL_SOURCE_INPUTS.map((entry) => entry.path));
  const snapshot = lab.createRmtKernelSourceSnapshot({ rootDir: directory });
  assert.equal(lab.validateKernelSourceSnapshot(snapshot).ok, true);
  const entry = snapshot.manifest.modules.find((module) => module.sourcePath.includes('/runtime/modules/'));
  const captured = snapshot.sources[entry.sourcePath];
  delete snapshot.sources[entry.sourcePath];
  assert.throws(() => lab.validateKernelSourceSnapshot(snapshot), { code: 'xtend.rmt.kernel_lab.source_snapshot_incomplete' });
  assert.throws(() => lab.createRmtKernelSourceArtifacts({ rootDir: directory, snapshot,
    artifactPaths: ['xtendrmt/rmt-manifest.json'] }), { code: 'xtend.rmt.kernel_lab.source_snapshot_incomplete' });
  fs.appendFileSync(path.join(directory, entry.sourcePath), '\n// changed live source must remain irrelevant\n');
  assert.throws(() => lab.validateKernelSourceSnapshot(snapshot), { code: 'xtend.rmt.kernel_lab.source_snapshot_incomplete' });
  snapshot.sources[entry.sourcePath] = captured;
  assert.equal(lab.validateKernelSourceSnapshot(snapshot).ok, true, 'an explicit snapshot still validates its own complete captured bytes');
  entry.sourcePath = '../outside-module.js';
  assert.throws(() => lab.validateKernelSourceSnapshot(snapshot), { code: 'xtend.rmt.kernel_lab.source_escape' });
});

test('warm source caches never hide current generated output drift', (t) => {
  const directory = fixture(t, lab.KERNEL_SOURCE_INPUTS.map((entry) => entry.path));
  assert.equal(lab.createRmtKernelLabBuild({ rootDir: directory, profile: 'clean', write: true }).ok, true);
  assert.equal(lab.createRmtKernelLabBuild({ rootDir: directory, profile: 'clean', check: true }).status, 'current');
  const outputPath = 'xtendrmt/rmt-runtime.browser.js';
  fs.appendFileSync(path.join(directory, outputPath), '\n// current-output-drift\n');
  const check = lab.createRmtKernelLabBuild({ rootDir: directory, profile: 'clean', check: true });
  assert.equal(check.ok, false);
  assert.equal(check.status, 'out_of_date');
  assert.equal(check.outputs.find((entry) => entry.path === outputPath).changed, true);
  assert.equal(lab.createRmtKernelLabBuild({ rootDir: directory, profile: 'clean', write: true }).ok, true);
  assert.equal(lab.createRmtKernelLabBuild({ rootDir: directory, profile: 'clean', check: true }).status, 'current');
});
