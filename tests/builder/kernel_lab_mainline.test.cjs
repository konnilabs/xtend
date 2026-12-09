'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const lab = require('../../xtend-builder/generators/rmt-kernel-lab');
const { parseSource, shareCanonicalHelpers, analyzeSourceLayers,
  captureRelativeSourceClosure } = require('../../xtend-builder/generators/rmt-kernel-lab-graph');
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

test('escaped CommonJS loaders cannot claim an import-free kernel or source closure', (t) => {
  const source = fs.readFileSync(path.join(rootDir, lab.MICROKERNEL_PATH), 'utf8');
  const directory = fixture(t, []);
  for (const statement of [
    "const load = require; load('./motion');",
    "(require)('./motion');",
    "module.require('./motion');",
    "module['require']('./motion');",
    "const load = module.require; load('./motion');",
    "require.call(null, './motion');",
    "const { require: load } = module; load('./motion');"
  ]) {
    const report = lab.createMicrokernelReport(rootDir, { sources: { [lab.MICROKERNEL_PATH]: `${source}\n${statement}` } });
    assert.equal(report.ok, false, statement);
    assert(report.violations.some((entry) => entry.code === 'xtend.rmt.kernel_lab.microkernel_service_import'), statement);
    fs.writeFileSync(path.join(directory, 'entry.cjs'), statement);
    const closure = lab.createRmtKernelSourceClosure({ rootDir: directory, entryPaths: ['entry.cjs'] });
    assert.equal(closure.ok, false, statement);
    assert(closure.diagnostics.some((entry) => /closure_(?:computed_import|missing)$/u.test(entry.code)), statement);
  }
  const resolved = parseSource("require.resolve('node:fs');", 'entry.cjs');
  assert.deepEqual(resolved.imports.map((edge) => [edge.kind, edge.specifier]), [['require-resolve', 'node:fs']]);
});

test('Node ambient hosts and dynamic evaluation are blocked while injected members remain legal', () => {
  const source = fs.readFileSync(path.join(rootDir, lab.MICROKERNEL_PATH), 'utf8');
  for (const statement of [
    'process.hrtime.bigint();', 'global.process.hrtime();', 'module.exports;',
    "Function('return Date')();", "eval('Date.now()');", 'setImmediate(() => {});',
    "Buffer.from('host');", 'console.log(1);'
  ]) {
    const report = lab.createMicrokernelReport(rootDir, { sources: { [lab.MICROKERNEL_PATH]: `${source}\n${statement}` } });
    assert(report.violations.some((entry) => entry.code === 'xtend.rmt.kernel_lab.microkernel_direct_host'), statement);
  }
  const safe = `${source}\nfunction readPort(port) { return [port.Date.now(), port.process.hrtime(), port.Function(), port.eval(), port.global, port.module, port.require()]; }\nconst example = 'process Function eval global module require'; // process.hrtime()\n`;
  assert.equal(lab.createMicrokernelReport(rootDir, { sources: { [lab.MICROKERNEL_PATH]: safe } }).ok, true);
});

test('relative layer edges resolve extensionless and index modules through captured helpers', () => {
  const manifest = { modules: [
    { id: 'motion', sourcePath: 'service/motion.js', layer: 'service' },
    { id: 'reporting', sourcePath: 'tools/reporting.js', layer: 'tooling' }
  ] };
  for (const statement of [
    "import { report as scheduleMotion } from '../tools/reporting';",
    "export * from '../tools/reporting';", "import('../tools/reporting');",
    "require('../tools/reporting');"
  ]) {
    const report = analyzeSourceLayers(manifest, { 'service/motion.js': statement, 'tools/reporting.js': 'export const report = 1;' });
    assert.equal(report.ok, false, statement);
    assert(report.violations.some((entry) => entry.code === 'xtend.rmt.kernel_lab.layer_edge'), statement);
  }
  for (const suffix of ['.js', '.mjs', '.cjs', '.ts', '.d.ts', '/index.js', '/index.mjs', '/index.cjs', '/index.ts', '/index.d.ts']) {
    const sources = { 'service/motion.js': "import './helper';", [`service/helper${suffix}`]: `export * from '${suffix.startsWith('/') ? '../../' : '../'}tools/reporting';`, 'tools/reporting.js': '' };
    const report = analyzeSourceLayers(manifest, sources);
    // Declaration helpers still resolve as explicit architectural dependencies.
    if (suffix.endsWith('.d.ts')) {
      const registered = { modules: [...manifest.modules, { id: 'declarations', sourcePath: `service/helper${suffix}`, layer: 'tooling' }] };
      assert(analyzeSourceLayers(registered, sources).violations.some((entry) => entry.code === 'xtend.rmt.kernel_lab.layer_edge'), suffix);
    } else {
      assert(report.violations.some((entry) => entry.code === 'xtend.rmt.kernel_lab.layer_edge'), suffix);
    }
  }
  for (const statement of ["import './absent';", 'const load = require; load(anything);']) {
    assert(analyzeSourceLayers(manifest, { 'service/motion.js': statement, 'tools/reporting.js': '' }).violations
      .some((entry) => entry.code === 'xtend.rmt.kernel_lab.layer_unresolved_import'), statement);
  }
});

test('relative capture validates cycles and rejects missing files and escaping symlinks before reads', (t) => {
  const directory = fixture(t, []);
  fs.writeFileSync(path.join(directory, 'entry.js'), "import './helper';");
  fs.writeFileSync(path.join(directory, 'helper.js'), "export * from './entry.js';");
  const sources = captureRelativeSourceClosure(directory, { 'entry.js': fs.readFileSync(path.join(directory, 'entry.js'), 'utf8') });
  assert.deepEqual(Object.keys(sources), ['entry.js', 'helper.js']);
  assert.throws(() => captureRelativeSourceClosure(directory, { 'entry.js': "import './missing';" }), { code: 'xtend.rmt.kernel_lab.source_missing' });
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-kernel-escape-'));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  fs.writeFileSync(path.join(outside, 'outside.js'), 'throw new Error("must not read");');
  fs.symlinkSync(path.join(outside, 'outside.js'), path.join(directory, 'escape.js'));
  assert.throws(() => captureRelativeSourceClosure(directory, { 'entry.js': "import './escape';" }), { code: 'xtend.rmt.kernel_lab.source_escape' });
});

test('captured transitive bytes and static fixture catalog stay complete without live fallbacks or cache bypasses', () => {
  const snapshot = lab.createRmtKernelSourceSnapshot({ rootDir });
  const imported = lab.KERNEL_SOURCE_INPUTS.filter((entry) => entry.kind === 'imported-source').map((entry) => entry.path).sort();
  const canonical = new Set(lab.KERNEL_SOURCE_INPUTS.filter((entry) => entry.kind !== 'imported-source').map((entry) => entry.path));
  assert.deepEqual(Object.keys(snapshot.sources).filter((file) => !canonical.has(file)).sort(), imported);
  assert(imported.includes('components/surface-bounds-limits.js'));
  assert(imported.includes('tools/rmt-language/vnext-compiler.js'));
  assert.equal(lab.validateKernelSourceSnapshot(snapshot).ok, true);
  const file = 'components/surface-bounds-limits.js';
  const original = snapshot.sources[file];
  delete snapshot.sources[file];
  assert.equal(fs.existsSync(path.join(rootDir, file)), true);
  assert.throws(() => lab.validateKernelSourceSnapshot(snapshot), { code: 'xtend.rmt.kernel_lab.source_snapshot_incomplete' });
  assert.throws(() => lab.createRmtKernelSourceArtifacts({ rootDir, snapshot,
    artifactPaths: ['xtendrmt/rmt-manifest.json'] }), { code: 'xtend.rmt.kernel_lab.source_snapshot_incomplete' });
  Object.defineProperty(snapshot.sources, file, { configurable: true, writable: true, enumerable: false, value: original });
  assert.equal(lab.validateKernelSourceSnapshot(snapshot).ok, true);
  snapshot.sources[file] += "\nimport '../tools/performance-reporting/rmt-performance-reporting';";
  const changed = lab.validateKernelSourceSnapshot(snapshot);
  assert.equal(changed.ok, false);
  assert(changed.layerReport.violations.some((entry) => entry.code === 'xtend.rmt.kernel_lab.layer_edge'));
  Object.defineProperty(snapshot.sources, file, { configurable: true, get: () => original });
  assert.throws(() => lab.validateKernelSourceSnapshot(snapshot), { code: 'xtend.rmt.kernel_lab.source_snapshot_incomplete' });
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

test('actual CommonJS closures resolve extensionless and index files, retain JSON and expose transitive tooling', (t) => {
  const directory = fixture(t, []);
  fs.mkdirSync(path.join(directory, 'service/helper'), { recursive: true });
  fs.mkdirSync(path.join(directory, 'tools'), { recursive: true });
  fs.writeFileSync(path.join(directory, 'service/entry.cjs'), "const helper = require('./helper'); module.exports = helper;");
  fs.writeFileSync(path.join(directory, 'service/helper/index.cjs'), "module.exports = require('../../tools/reporting');");
  fs.writeFileSync(path.join(directory, 'tools/reporting.js'), "module.exports = require('./metadata.json');");
  fs.writeFileSync(path.join(directory, 'tools/metadata.json'), '{"value":"import(ignored)"}');
  const closure = lab.createRmtKernelSourceClosure({ rootDir: directory, entryPaths: ['service/entry.cjs'] });
  assert.equal(closure.ok, true);
  assert.deepEqual(closure.paths.sort(), ['service/entry.cjs', 'service/helper/index.cjs', 'tools/metadata.json', 'tools/reporting.js']);
  assert(closure.edges.some((edge) => edge.to === 'service/helper/index.cjs'));
  assert(closure.edges.some((edge) => edge.to === 'tools/reporting.js'));
  const layerReport = analyzeSourceLayers({ modules: [{ id: 'entry', sourcePath: 'service/entry.cjs', layer: 'service' }] }, closure.sources);
  assert.equal(layerReport.ok, false);
  assert(layerReport.violations.some((entry) => entry.code === 'xtend.rmt.kernel_lab.layer_edge'));
  fs.unlinkSync(path.join(directory, 'tools/reporting.js'));
  const missing = lab.createRmtKernelSourceClosure({ rootDir: directory, entryPaths: ['service/entry.cjs'] });
  assert.equal(missing.ok, false);
  assert(missing.diagnostics.some((entry) => entry.code === 'xtend.rmt.kernel_lab.closure_missing'));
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
