'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync, spawnSync } = require('node:child_process');
const maraca = require('../../xtend-maraca');
const { compileRmtxSource } = require('../../tools/rmt-language/rmtx-compiler');
const { compileRmtClassicSource } = require('../../tools/rmt-language/classic-compiler');
const { materializePackedDependencies } = require('../utils/packed-dependencies.cjs');
const root = path.resolve(__dirname, '../..');
const source = `import { RMT, input } from '@ccslabs/xtend/rmt-language/rmtx';
export default (
  <RMT.Program id="integration">
    <RMT.State id="product" type="object" preserve initial={{ title: 'old' }} />
    <RMT.Action id="product.rename">
      <RMT.Input name="title" type="string" />
      <RMT.Reduce state="product" path="title" value={input.title} />
    </RMT.Action>
    <RMT.Portal id="root" root="#app" layer="surface" />
    <RMT.Surface id="panel" kind="region" component="section" portal="root">
      <RMT.Lane name="visible"><RMT.Mount target="panel" /></RMT.Lane>
    </RMT.Surface>
  </RMT.Program>
);`;
const bindings = {
  schema: 'xtend.xtensions.state-binding-artifact.v1', documentId: 'integration',
  bindings: [{ surface: 'panel', binding: {
    schema: 'xtend.xtensions.state-binding.v1',
    address: { documentId: 'integration', declarationId: 'panel', keys: [] },
    props: { title: { state: 'product', path: ['title'], type: 'string' } },
    intents: { rename: { command: 'product.rename', payloadSchema: 'xtend.schemas.xtension.intent.v1', fields: { title: { type: 'string' } } } }
  } }]
};
const input = (sourceText = source, xtensionBindings = bindings) => ({
  sourceText, virtualSourcePath: 'integration.rmtx', xtensionBindings,
  orchestration: 'strict', kernel: 'off', hydration: 'off', validation: 'off', transitions: 'off'
});
const options = { rootDir: root, inspectToolchain: false, compileSource: compileRmtxSource };

test('RMTX builds a real Maraca plan through the explicit compiler port and existing XTension sidecar', () => {
  const result = compileRmtxSource({ text: source, filePath: 'integration.rmtx' }, { xtensionBindings: bindings });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  const plan = maraca.createMaracaBuildPlan(input(), options);
  assert.equal(plan.ok, true, JSON.stringify(plan.diagnostics));
  assert.equal(plan.source, 'integration.rmtx');
  assert.deepEqual(plan.xtensionBindings, result.xtensionBindings);
  assert(plan.orchestration.artifact.surfaces.some(surface => surface.id === 'panel'));
  assert.equal(plan.orchestration.artifact.state.states.find(state => state.id === 'product').initial.title, 'old');
});

test('Maraca preserves the injected frontend result schema when it revalidates a binding sidecar', () => {
  const compiled = compileRmtxSource({ text: source, filePath: 'integration.rmtx' }, { xtensionBindings: bindings });
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  const plan = maraca.createMaracaBuildPlan(input(), options);
  assert.equal(plan.ok, true, JSON.stringify(plan.diagnostics));
  assert.equal(plan.rmt.compilerSchema, compiled.schema);
  assert.notEqual(plan.rmt.compilerSchema, require('../../tools/rmt-language/classic-compiler').RMT_CLASSIC_COMPILE_RESULT_SCHEMA);
});

test('bad RMTX syntax and invalid XTension bindings block the plan before runtime work', () => {
  const syntax = maraca.createMaracaBuildPlan(input(source.replace('RMT.State', 'RMT.Unknown')), options);
  assert.equal(syntax.ok, false);
  assert.equal(syntax.status, 'compile_failed');
  assert(syntax.diagnostics.some(diagnostic => diagnostic.severity === 'error'));
  const invalid = structuredClone(bindings);
  invalid.bindings[0].binding.intents.rename.command = 'missing';
  const binding = maraca.createMaracaBuildPlan(input(source, invalid), options);
  assert.equal(binding.ok, false);
  assert.equal(binding.status, 'compile_failed');
  assert(binding.diagnostics.some(diagnostic => diagnostic.code === 'rmt.xtensions.binding.invalid'));
});

test('Classic defaults remain Classic and an extension does not silently select a different compiler', () => {
  const classic = compileRmtClassicSource({ text: 'state count type number initial 0', filePath: 'ordinary.rmt' });
  assert.equal(classic.ok, true);
  assert.equal(classic.schema, require('../../tools/rmt-language/classic-compiler').RMT_CLASSIC_COMPILE_RESULT_SCHEMA);
  const unselected = maraca.createMaracaBuildPlan(input(), { rootDir: root, inspectToolchain: false });
  assert.equal(unselected.ok, false);
  assert.equal(unselected.status, 'compile_failed');
});

let packaging;
function extractPackedPackage({ consumer, archive, report, source }) {
  const directory = path.join(consumer, 'node_modules', report.name);
  fs.mkdirSync(directory, { recursive: true });
  execFileSync('tar', ['-xzf', archive, '--strip-components=1', '-C', directory]);
  return { directory, report, source, manifest: JSON.parse(fs.readFileSync(path.join(directory, 'package.json'), 'utf8')) };
}
function installPackedDependencies(consumerRoot, packages) {
  const typeScriptRoot = path.dirname(fs.realpathSync(require.resolve('typescript/package.json')));
  materializePackedDependencies({
    consumerRoot,
    packages: packages.map(({ directory, manifest, source }) => ({ name: manifest.name, target: directory, source })),
    sourceRoots: [root, typeScriptRoot]
  });
}
function packedPackages() {
  if (packaging) return packaging;
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-rmtx-pack-'));
  const packages = [];
  try {
    for (const source of [root, path.join(root, 'tools'), path.join(root, 'xtend-maraca'), path.join(root, 'rmt-kernel')]) {
      const output = execFileSync('npm', ['pack', source, '--ignore-scripts', '--json', '--pack-destination', temporary], {
        cwd: temporary, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
        env: { ...process.env, PATH: path.dirname(process.execPath) + path.delimiter + process.env.PATH, npm_config_cache: path.join(temporary, 'npm-cache'), npm_config_offline: 'true' }, timeout: 180000, stdio: ['ignore', 'pipe', 'pipe']
      });
      const [report] = JSON.parse(output);
      packages.push(extractPackedPackage({ consumer: temporary, archive: path.join(temporary, report.filename), report, source }));
    }
    installPackedDependencies(temporary, packages);
    packaging = { temporary, packages };
    return packaging;
  } catch (error) {
    fs.rmSync(temporary, { recursive: true, force: true });
    throw error;
  }
}
test.after(() => { if (packaging) fs.rmSync(packaging.temporary, { recursive: true, force: true }); });

test('actual kernel tarball stays dependency-free and dist-only in the Root consumer closure', () => {
  const { temporary, packages } = packedPackages();
  const kernel = packages.find(entry => entry.manifest.name === '@ccslabs/xtend-rmt-kernel');
  assert(kernel, 'The independent kernel is an actual fourth tarball seed');
  assert.deepEqual(kernel.report.files.map(file => file.path).sort(), [
    'LICENSE', 'README.md', 'dist/output-manifest.json', 'dist/scheduler.d.ts', 'dist/scheduler.js', 'package.json'
  ].sort());
  for (const section of ['dependencies', 'optionalDependencies', 'peerDependencies']) assert.deepEqual(kernel.manifest[section] || {}, {});
  assert.equal(fs.realpathSync(kernel.directory), kernel.directory, 'The installed kernel is an extracted tarball, not a workspace link');
  assert.equal(fs.existsSync(path.join(kernel.directory, 'src')), false, 'Dependency materialization must preserve the dist-only tarball');
  for (const name of ['@ccslabs/xtend']) {
    const directory = path.join(temporary, 'node_modules', name);
    const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'package.json'), 'utf8'));
    assert.equal(manifest.dependencies[kernel.manifest.name], kernel.manifest.version, name + ' declares the exact current kernel version');
    assert.equal(require.resolve(kernel.manifest.name, { paths: [directory] }), path.join(kernel.directory, 'dist/scheduler.js'));
  }
});

test('actual root and compiler tarballs expose typed RMTX entrypoints and declare their parser dependency', () => {
  for (const { directory, report, manifest } of packedPackages().packages.filter(entry => entry.manifest.exports['./rmt-language/rmtx-compiler'])) {
    assert.equal(manifest.dependencies.typescript, '5.9.3');
    assert.equal(manifest.devDependencies?.typescript, undefined);
    for (const name of ['rmtx-parser', 'rmtx-compiler', 'rmtx']) {
      const entry = manifest.exports['./rmt-language/' + name];
      assert(entry && typeof entry.types === 'string' && typeof entry.default === 'string');
      for (const target of [entry.types, entry.default]) {
        assert(report.files.some(file => file.path === target.replace(/^\.\//, '')));
        assert(fs.existsSync(path.join(directory, target)));
      }
    }
    const compiler = require(path.join(directory, manifest.exports['./rmt-language/rmtx-compiler'].default));
    const compiled = compiler.compileRmtxSource({ text: source, filePath: 'packed.rmtx' });
    assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
    for (const framework of ['react', 'react-dom', 'vue']) assert.equal(manifest.dependencies[framework], undefined);
  }
});

test('packed frontend declarations accept the existing Maraca compiler port in both public packages', () => {
  const { temporary } = packedPackages();
  const fixture = path.join(temporary, 'consumer.cts');
  fs.writeFileSync(fixture, `import { compileRmtxSource as rootCompile } from '@ccslabs/xtend/rmt-language/rmtx-compiler';
import { parseRmtxSource } from '@ccslabs/xtend-compiler/rmt-language/rmtx-parser';
import { compileRmtxSource } from '@ccslabs/xtend-compiler/rmt-language/rmtx-compiler';
import { RMT } from '@ccslabs/xtend-compiler/rmt-language/rmtx';
import { createMaracaBuildPlan, type MaracaRunOptions, type MaracaProjectRunOptions } from '@ccslabs/xtend/maraca';
import {type MaracaProjectRunOptions as ScopedProjectOptions} from '@ccslabs/xtend-maraca';
import {createRmtCompilationSession as rootSession} from '@ccslabs/xtend/rmt-language/compilation-session';
import {createRmtCompilationSession as scopedSession} from '@ccslabs/xtend-compiler/rmt-language/compilation-session';
const left: MaracaRunOptions = { compileSource: rootCompile };
const right: MaracaRunOptions = { compileSource: compileRmtxSource };
const projectLeft:MaracaProjectRunOptions={compileSource:rootSession().compileProjectSource};
const projectRight:ScopedProjectOptions={compileSource:scopedSession().compileProjectSource};
// @ts-expect-error the legacy raw frontend does not provide a project result contract
const forgedProject:MaracaProjectRunOptions={compileSource:rootCompile};
const parsed = parseRmtxSource({ text: '', filePath: 'app.rmtx' });
const compiled = compileRmtxSource({ text: '', filePath: 'app.rmtx' });
const ok: boolean = parsed.ok && compiled.ok;
createMaracaBuildPlan({ sourceText: '', virtualSourcePath: 'app.rmtx' }, left);
void [right, RMT, ok, projectLeft, projectRight, forgedProject];
`);
  const ts = require('typescript');
  const program = ts.createProgram([fixture], { noEmit: true, strict: true, skipLibCheck: true, types: [],
    module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ES2022 });
  const diagnostics = ts.getPreEmitDiagnostics(program);
  assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, {
    getCurrentDirectory: () => temporary, getCanonicalFileName: file => file, getNewLine: () => '\n'
  }));
});

test('separate actual Root/compiler/Maraca tarballs share genuine project sessions in both directions', () => {
  const { temporary, packages } = packedPackages();
  const rootPackage = packages.find(entry => entry.manifest.name === '@ccslabs/xtend');
  const compilerPackage = packages.find(entry => entry.manifest.name === '@ccslabs/xtend-compiler');
  const maracaPackage = packages.find(entry => entry.manifest.name === '@ccslabs/xtend-maraca');
  assert(maracaPackage.report.files.some(file => file.path === 'project-build.js'));
  const rootFile = path.join(rootPackage.directory, 'tools/rmt-language/compilation-session.js');
  const compilerFile = path.join(compilerPackage.directory, 'rmt-language/compilation-session.js');
  assert.notEqual(fs.realpathSync(rootFile), fs.realpathSync(compilerFile), 'The regression requires separate physical package copies.');
  const rootSessions = require(rootFile), compilerSessions = require(compilerFile);
  assert.notStrictEqual(rootSessions.createRmtCompilationSession, compilerSessions.createRmtCompilationSession, 'Separate shipped copies must retain their genuine independent session owners.');
  assert.notStrictEqual(rootSessions.getRmtProjectSessionCompilerRoot, compilerSessions.getRmtProjectSessionCompilerRoot);
  const facades = [require(path.join(rootPackage.directory, 'xtend-maraca/index.js')), require(path.join(maracaPackage.directory, 'index.js'))];
  const sourceDir = path.join(temporary, 'project-session-fixture'); fs.mkdirSync(sourceDir);
  fs.writeFileSync(path.join(sourceDir, 'state.rmt'), 'template shared { state title type string initial "linked" }');
  fs.writeFileSync(path.join(sourceDir, 'app.rmtx'), `import {RMT,model} from '@ccslabs/xtend/rmt-language/rmtx';export default <RMT.Program id="packed.project"><RMT.Import path="./state.rmt"/><RMT.Surface id="root"><RMT.View><RMT.Element tag="p"><RMT.Text value={model.title}/></RMT.Element></RMT.View></RMT.Surface></RMT.Program>;`);
  for (const owner of [rootSessions, compilerSessions]) {
    const session = owner.createRmtCompilationSession({ root: temporary, applyDefaultDocumentId: false, readonlyResults: true });
    try {
      for (const facade of facades) {
        const input = { source: 'project-session-fixture/app.rmtx', services: false, css: 'inline', sizeBudget: 'off' };
        const options = { rootDir: temporary, inspectToolchain: false, compileSource: session.compileProjectSource };
        const result = facade.createMaracaProjectBuildPlan(input, options);
        assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
        assert.equal(result.project.dependencies.length, 2); assert.equal(result.project.effectiveSourceProfile.version, '8.0.0');
        assert.equal(result.plan.schema, 'xtend.maraca.build-plan.v12');
        assert.equal(result.plan.orchestration.artifact.state.states.find(row => row.id === 'title').initial, 'linked');
        assert.ok(session.snapshot().documents > 0, 'The facade may not dispose its caller-owned session.');
        const wrapped = (...args) => session.compileProjectSource(...args);
        const forged = facade.createMaracaProjectBuildPlan(input, { ...options, compileSource: wrapped });
        assert.equal(forged.ok, false); assert.equal(forged.status, 'project_invalid');
        const foreign = owner.createRmtCompilationSession({ root: sourceDir, applyDefaultDocumentId: false });
        try { assert.equal(facade.createMaracaProjectBuildPlan(input, { ...options, compileSource: foreign.compileProjectSource }).ok, false); }
        finally { foreign.dispose(); }
      }
      assert.ok(session.snapshot().hits > 0, 'The two physical Maraca owners must reuse the same actual session facts.');
    } finally { session.dispose(); }
  }
});

test('generated RMTX dependency closure runs the actual packed standalone CLI without checkout fallbacks', () => {
  const { temporary, packages } = packedPackages();
  const generated = require('../../xtend-builder/generators/rmt-app').createRmtAppScaffold({ rootDir: temporary,
    out: 'fresh-rmtx-app', sourceSyntax: 'rmtx', server: 'none', write: true });
  assert.equal(generated.ok, true, JSON.stringify(generated.errors));
  const app = path.join(temporary, 'fresh-rmtx-app');
  const manifest = JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8'));
  assert.equal(manifest.devDependencies['@ccslabs/xtend-compiler'], '^0.9.0');
  const declared = { ...manifest.dependencies, ...manifest.devDependencies }, modules = path.join(app, 'node_modules');
  for (const entry of packages) {
    if (entry.manifest.name === '@ccslabs/xtend-rmt-kernel') {
      assert(Object.hasOwn(declared, '@ccslabs/xtend'), 'The scaffold must directly declare Root before its kernel dependency enters the closure.');
      const rootManifest = JSON.parse(fs.readFileSync(path.join(modules, '@ccslabs/xtend/package.json'), 'utf8'));
      assert.equal(rootManifest.dependencies[entry.manifest.name], entry.manifest.version, 'The actual Root tarball declares this exact kernel version.');
    } else assert(Object.hasOwn(declared, entry.manifest.name), 'Only generated declared XTend packages may enter this closure.');
    const target = path.join(modules, entry.manifest.name); fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.cpSync(entry.directory, target, { recursive: true });
    if (entry.manifest.name === '@ccslabs/xtend-rmt-kernel') {
      assert.equal(require.resolve(entry.manifest.name, { paths: [path.join(modules, '@ccslabs/xtend')] }), path.join(target, 'dist/scheduler.js'));
      assert.equal(fs.existsSync(path.join(target, 'src')), false, 'The scaffold resolves the same actual dist-only kernel archive.');
    }
  }
  const [cli] = JSON.parse(execFileSync('npm', ['pack', path.join(root, 'xtend-builder'), '--ignore-scripts', '--json', '--pack-destination', temporary], {
    cwd: temporary, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 180000,
    env: { ...process.env, PATH: path.dirname(process.execPath) + path.delimiter + process.env.PATH, npm_config_cache: path.join(temporary, 'npm-cache'), npm_config_offline: 'true' }, stdio: ['ignore', 'pipe', 'pipe']
  }));
  assert(Object.hasOwn(declared, cli.name));
  const cliDirectory = path.join(modules, cli.name); fs.mkdirSync(cliDirectory, { recursive: true });
  execFileSync('tar', ['-xzf', path.join(temporary, cli.filename), '--strip-components=1', '-C', cliDirectory]);
  assert(Object.hasOwn(declared, 'typescript'));
  fs.cpSync(path.dirname(require.resolve('typescript/package.json')), path.join(modules, 'typescript'), { recursive: true });
  const guard = path.join(app, 'assert-no-checkout.cjs');
  fs.writeFileSync(guard, `process.once('exit',()=>{const app=${JSON.stringify(app)};const leak=Object.keys(require.cache).find(file=>!file.startsWith(app+require('node:path').sep));if(leak){console.error('Unexpected module outside the scaffold closure: '+leak);process.exitCode=1;}});`);
  // The parent keeps CI's warning policy. The packed consumer must start without checkout preloads.
  const checked = spawnSync(process.execPath, ['--no-global-search-paths', '--require', guard, path.join(cliDirectory, 'scaffold.js'), 'rmt', 'check', 'src/app.rmtx', '--project', '--source-syntax', 'rmtx', '--rmtx-syntax-version', '8.0.0', '--json'],
    { cwd: app, encoding: 'utf8', timeout: 30000, env: { ...process.env, NODE_PATH: '', NODE_OPTIONS: '' } });
  assert.equal(checked.status, 0, checked.stderr + checked.stdout);
  const result = JSON.parse(checked.stdout);
  assert.equal(result.schema, 'xtend.rmt.project-check.v1'); assert.equal(result.ok, true);
  assert.equal(result.project.entryFile, path.join(app, 'src/app.rmtx'));
  assert.equal(result.project.effectiveSourceProfile.version, '8.0.0'); assert.equal(result.project.dependencies.length, 2);
});

const source4 = `import {RMT,input,model,result} from '@ccslabs/xtend/rmt-language/rmtx';
export default <RMT.Program id="packed4">
  <RMT.State id="app" type="object" initial={{title:'initial',count:0,ready:true}}/>
  <RMT.Action id="save"><RMT.Input name="title" type="string" default={'fallback'}/>
    <RMT.Input name="count" type="number" optional={true} nullable={true}/>
    <RMT.Reduce state="app" path="title" value={{title:input.title,nested:[input.title,1]}}/>
    <RMT.ResultHandler phase="success" kind="reduce" state="app" path="count" value={{value:result.value}}/>
  </RMT.Action>
  <RMT.Action id="visit"><RMT.Reduce state="app" path="count" value={1}/></RMT.Action>
  <RMT.Portal id="root" root="#app" layer="surface"/>
  <RMT.Surface id="panel" kind="region" component="button" portal="root">
    <RMT.Lane name="visible"><RMT.Mount target="panel"/></RMT.Lane>
    <RMT.On event="click" action="save" payload={{title:'detail.title'}} when={model.app.ready===true}/>
    <RMT.On event="visit" action="visit" payload={{}}/>
  </RMT.Surface>
</RMT.Program>`;

test('the compiler tarball alone carries the complete opt-in Source4 frontend and input contracts', t => {
  assert.equal(require('../../scripts/sync_rmt_compiler_contracts.cjs').syncRmtCompilerContracts({ rootDir: root }).ok, true);
  const { temporary, packages } = packedPackages();
  const entry = packages.find(value => value.manifest.name === '@ccslabs/xtend-compiler');
  const standaloneRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-compiler-only-'));
  t.after(() => fs.rmSync(standaloneRoot, { recursive: true, force: true }));
  const extracted = extractPackedPackage({ consumer: standaloneRoot, archive: path.join(temporary, entry.report.filename),
    report: entry.report, source: entry.source });
  installPackedDependencies(standaloneRoot, [extracted]);
  const isolated = extracted.directory;
  assert.equal(fs.existsSync(path.join(isolated, '..', 'xtend')), false);
  for (const file of ['rmt-language/action-input-contract.js', 'rmt-language/action-input-contract.d.ts',
    'rmt-language/contracts/action-input-contract.v1.schema.json', 'rmt-language/rmtx-host-scopes.js',
    'rmt-language/rmtx-component-bindings.js', 'rmt-language/rmtx-extended-operators.js', 'rmt-language/rmtx-operator-coverage.json',
    'rmt-language/vendor/manifest.json', 'rmt-language/vendor/fastpass-contract.js', 'xtensions/state-binding-projection-disabled.js'])
    assert(entry.report.files.some(item => item.path === file), file);
  const parser = require(path.join(isolated, 'rmt-language/rmtx-parser.js'));
  const compiler = require(path.join(isolated, 'rmt-language/rmtx-compiler.js'));
  assert.equal(parser.RMTX_PARSER_API_VERSION, '8.0.0');
  assert.equal(Object.keys(parser.getRmtxOperatorProfile('4.0.0').operators).length, 110);
  const selected = compiler.createRmtxCompiler({ syntaxVersion: '4.0.0' });
  const parsed = parser.parseRmtxSource({ text: source4, filePath: 'packed.rmtx' }, { syntaxVersion: '4.0.0' });
  assert.equal(parsed.ok, true, JSON.stringify(parsed.diagnostics)); assert.equal(parsed.schema, 'xtend.rmtx.parser-result.v4');
  const result = selected.compileSource({ text: source4, filePath: 'packed.rmtx' });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics)); assert.equal(result.schema, 'xtend.rmtx.compile-result.v4');
  assert.equal(result.orchestrationArtifacts.schema, 'xtend.rmt.app-orchestration.v2');
  assert.equal(result.orchestrationArtifacts.actions.schema, 'xtend.rmt.action-plan.v2');
  assert.equal(result.orchestrationArtifacts.actions.actions[0].reducers[0].valueKind, 'template');
  const rules = result.orchestrationArtifacts.actions.inputContract.actions.find(action => action.id === 'save').fields;
  assert.deepEqual(rules.title, { type: 'string', nullable: false, required: false, default: 'fallback' });
  assert.equal(rules.count.nullable, true); assert.equal(rules.count.required, false);
  assert.equal(compiler.createRmtxCompiler().apiVersion, '1.0.0');
  assert.equal(compiler.compileRmtxSource({ text: source, filePath: 'legacy.rmtx' }).schema, 'xtend.rmtx.compile-result.v1');
});

test('the actual Maraca tarball builds Source4 Plan8 through the explicit packed compiler port', () => {
  const { temporary, packages } = packedPackages();
  const maracaEntry = packages.find(value => value.manifest.name === '@ccslabs/xtend-maraca');
  assert(maracaEntry.report.files.some(file => file.path === 'xtension-component-binding-disabled.mjs'));
  const compilerEntry = packages.find(value => value.manifest.name === '@ccslabs/xtend-compiler');
  const packedMaraca = require(path.join(maracaEntry.directory, 'index.js'));
  const compiler = require(path.join(compilerEntry.directory, 'rmt-language/rmtx-compiler.js')).createRmtxCompiler({ syntaxVersion: '4.0.0' });
  const plan = packedMaraca.createMaracaBuildPlan({ sourceText: source4, virtualSourcePath: 'packed.rmtx',
    orchestration: 'strict', kernel: 'off', hydration: 'off', validation: 'off', transitions: 'off', pwa: false, services: false },
    { rootDir: temporary, inspectToolchain: false, compileSource: compiler.compileSource });
  assert.equal(plan.ok, true, JSON.stringify(plan.diagnostics)); assert.equal(plan.schema, 'xtend.maraca.build-plan.v8');
  assert.equal(plan.rmt.compilerSchema, 'xtend.rmtx.compile-result.v4');
  assert.equal(plan.orchestration.artifact.schema, 'xtend.rmt.app-orchestration.v2');
  assert(plan.orchestration.artifact.events.every(event => event.schema === 'xtend.rmt.native-event-binding.v2'));
  const invalid = packedMaraca.createMaracaBuildPlan({ sourceText: source4.replace('type="string"', 'type="Customer"'), virtualSourcePath: 'packed.rmtx',
    orchestration: 'strict', kernel: 'off', hydration: 'off', validation: 'off', transitions: 'off' },
    { rootDir: temporary, inspectToolchain: false, compileSource: compiler.compileSource });
  assert.equal(invalid.ok, false);
});

test('packed Source4 and standalone Maraca declarations preserve legacy results and discriminate opt-in types', () => {
  const { temporary } = packedPackages(), fixture = path.join(temporary, 'source4-consumer.cts');
  fs.writeFileSync(fixture, `import {compileRmtxSource as rootCompile,createRmtxCompiler as rootFactory,type RmtxCompileResult,type RmtxCompileResultV4} from '@ccslabs/xtend/rmt-language/rmtx-compiler';
import {compileRmtxSource,createRmtxCompiler,type RmtxCompilerOptionsV4,type RmtxCompilerV4} from '@ccslabs/xtend-compiler/rmt-language/rmtx-compiler';
import {parseRmtxSource,type RmtxParseResultV4} from '@ccslabs/xtend-compiler/rmt-language/rmtx-parser';
import {createMaracaBuildPlan,type MaracaRunOptions} from '@ccslabs/xtend-maraca';
import {type MaracaRunOptions as RootOptions} from '@ccslabs/xtend/maraca';
import * as legacyURL from '@ccslabs/xtend/xtensions/url-state';
import {PROJECTION_URL_STATE_RUNTIME,type PolicyV2,type ProjectionURLStateRuntime} from '@ccslabs/xtend-compiler/xtensions/url-state';
import {createMaracaBrowserCompositionRoot,type ProjectionComponentBootOptions,type ProjectionComponentBrowserFacade} from '@ccslabs/xtend-maraca/browser-composition-runtime';
import type {RmtxPlanRuntime,RmtxPlanRuntimeOptions,MaracaPlanRuntime,MaracaPlanRuntimeOptions,MaracaURLStateLifetime} from '@ccslabs/xtend-maraca/plan-runtime';
import type {ProjectionComponentArtifact} from '@ccslabs/xtend-maraca/xtension-composition-runtime';
import {normalizeComponentInterface,createComponentInterfaceCatalog,type ComponentInterfaceV2,type ComponentInterfaceCaptureV2} from '@ccslabs/xtend-compiler/xtensions/component-interface';
import {createXRouterProjectionURLStateHost,type XRouterURLStateHost} from '@ccslabs/xtend/components/xrouter-url-state.js';
import type {XRouterElement} from '@ccslabs/xtend/components/xrouter.js';
const selected:RmtxCompilerOptionsV4={syntaxVersion:'4.0.0'};
declare const interface2:ComponentInterfaceV2;
const normalizedInterface2:ComponentInterfaceV2=normalizeComponentInterface(interface2);
const interface2Schema:'xtend.xtensions.component-interface.v2'=normalizedInterface2.schema;
declare const capture2:ComponentInterfaceCaptureV2;
const catalog2=createComponentInterfaceCatalog([capture2]);
for(const capture of catalog2.entries())if(capture.definition.schema==='xtend.xtensions.component-interface.v2'){const definition:ComponentInterfaceV2=capture.definition;void definition;}
const compiler:Readonly<RmtxCompilerV4>=createRmtxCompiler(selected);
const options:MaracaRunOptions={compileSource:compiler.compileSource};
const rootOptions:RootOptions={compileSource:rootFactory(selected).compileSource};
const legacy:RmtxCompileResult=rootCompile('');
const compiled:RmtxCompileResultV4=compileRmtxSource('',selected);
const parsed:RmtxParseResultV4=parseRmtxSource('',selected);
const newSchema:'xtend.rmtx.compile-result.v4'=compiled.schema;
const oldSchema:'xtend.rmtx.compile-result.v1'=legacy.schema;
const rulesSchema:'xtend.rmtx.action-input-rules.v1'|undefined=parsed.actionInputRules?.schema;
const plan=createMaracaBuildPlan({sourceText:'',virtualSourcePath:'app.rmtx'},options);
const legacyURLVersion:'1.0.0'=legacyURL.API_VERSION;
const projectionURLVersion:'2.0.0'=PROJECTION_URL_STATE_RUNTIME.API_VERSION;
const projectionURL:ProjectionURLStateRuntime=legacyURL.PROJECTION_URL_STATE_RUNTIME;
declare const runtime13:RmtxPlanRuntime;
declare const oldRuntime:MaracaPlanRuntime;
declare const windowTarget:Window;
const routerHost2=createXRouterProjectionURLStateHost({runtime:runtime13,codec:PROJECTION_URL_STATE_RUNTIME,windowTarget});
const routerHost2Schema:'xtend.router.url-state-host.v2'=routerHost2.schema;
const routerHost2Version:'2.0.0'=routerHost2.apiVersion;
routerHost2.navigate().then(result=>{if(result.plan){const schema:'xtend.xtensions.url-state-restore-plan.v2'=result.plan.schema;void schema;}});
// @ts-expect-error the explicit URL2 router host rejects a legacy URL1 codec
createXRouterProjectionURLStateHost({runtime:runtime13,codec:legacyURL,windowTarget});
// @ts-expect-error a projection router host is not legacy host1 data
const wrongHost1:XRouterURLStateHost=routerHost2;
declare const routerElement:XRouterElement;
const connected2:'xtend.router.url-state-host.v2'=routerElement.connectURLState(runtime13,PROJECTION_URL_STATE_RUNTIME).schema;
const connected1:'xtend.router.url-state-host.v1'=routerElement.connectURLState(oldRuntime,legacyURL).schema;
declare const policy2:PolicyV2;
declare const policy1:legacyURL.Policy;
declare const projectionInputs:Parameters<ProjectionURLStateRuntime['createURLStateContract']>[1];
const projectionCodec=PROJECTION_URL_STATE_RUNTIME.createURLStateContract(policy2,projectionInputs);
const projectionContractVersion:'2.0.0'=projectionCodec.apiVersion;
declare const snapshotInput:Parameters<typeof projectionCodec.capture>[0];
const snapshot2:'xtend.xtensions.url-state.v2'=projectionCodec.capture(snapshotInput).schema;
// @ts-expect-error projection snapshots cannot masquerade as legacy URL1 data
const legacySnapshot:legacyURL.Snapshot=projectionCodec.capture(snapshotInput);
declare const components:ProjectionComponentArtifact;
const browser10=createMaracaBrowserCompositionRoot({schema:'xtend.maraca.browser-composition-root.v10',buildPlanSchema:'xtend.maraca.build-plan.v8',xtensionComposition:components});
const root10Schema:'xtend.maraca.browser-composition-root.v10'=browser10.schema;
const facade10:ProjectionComponentBrowserFacade=browser10.facade;
const facade10Version:'10.0.0'=facade10.apiVersion;
const snapshot13:'xtend.maraca.plan-runtime.v13'=browser10.facade.snapshot().schema;
browser10.facade.subscribe(snapshot=>{const schema:'xtend.maraca.plan-runtime.v13'=snapshot.schema;void schema;});
declare const bootOptions:ProjectionComponentBootOptions;
browser10.boot({...bootOptions,urlStatePolicy:policy2,urlStateRuntime:PROJECTION_URL_STATE_RUNTIME});
// @ts-expect-error Source4 boot requires its projection URL2 policy
browser10.boot({...bootOptions,urlStatePolicy:policy1});
// @ts-expect-error the legacy URL1 module is not the explicit projection URL2 port
browser10.boot({...bootOptions,urlStateRuntime:legacyURL});
// @ts-expect-error Source4 provider composition currently exposes no SSR capture
browser10.facade.captureXTensionSSR();
// @ts-expect-error Source4 provider composition currently disallows SSR boot
browser10.boot({...bootOptions,xtensions:{...bootOptions.xtensions,ssr:{}}});
declare const planOptions:RmtxPlanRuntimeOptions;
const selectedRuntimeOptions:RmtxPlanRuntimeOptions={...planOptions,urlStatePolicy:policy2,urlStateRuntime:PROJECTION_URL_STATE_RUNTIME};
// @ts-expect-error the projection plan runtime cannot receive legacy URL1
const legacyCodecOptions:RmtxPlanRuntimeOptions={...planOptions,urlStateRuntime:legacyURL};
declare const legacyPlanOptions:MaracaPlanRuntimeOptions;
// @ts-expect-error legacy runtime options cannot silently opt into URL2 policy data
const legacyPolicyOptions:MaracaPlanRuntimeOptions={...legacyPlanOptions,urlStatePolicy:policy2};
declare const lifetime:MaracaURLStateLifetime;
browser10.facade.restoreURLState(null,lifetime).then(result=>{if(result.plan){const schema:'xtend.xtensions.url-state-restore-plan.v2'=result.plan.schema;void schema;}});
browser10.facade.publishURLState({cause:'checkpoint',currentToken:null,lifetime,write(proposal){const schema:'xtend.xtensions.url-history-proposal.v2'=proposal.schema;void schema;}});
// @ts-expect-error selected v4 data is not a legacy compile result
const badLegacy:RmtxCompileResult=compiled;
void[rootOptions,newSchema,oldSchema,rulesSchema,plan,badLegacy,legacyURLVersion,projectionURLVersion,projectionURL,projectionContractVersion,snapshot2,legacySnapshot,root10Schema,facade10Version,snapshot13,selectedRuntimeOptions,legacyCodecOptions,legacyPolicyOptions,interface2Schema,catalog2,routerHost2Schema,routerHost2Version,wrongHost1,connected1,connected2];`);
  const ts = require('typescript');
  const program = ts.createProgram([fixture], { noEmit: true, strict: true, skipLibCheck: false, types: [],
    module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ES2022 });
  const diagnostics = ts.getPreEmitDiagnostics(program);
  assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, {
    getCurrentDirectory: () => temporary, getCanonicalFileName: file => file, getNewLine: () => '\n'
  }));
});

const source5 = `import {RMT,model,item} from '@ccslabs/xtend/rmt-language/rmtx';
export default <RMT.Program id="packed5">
  <RMT.State id="app" type="object" initial={{title:'Header',ready:true,rows:[{id:1,title:'Number'},{id:'1',title:'String'}]}}/>
  <RMT.Surface id="panel"><RMT.View>
    <RMT.Element tag="h1"><RMT.Text value={model.app.title}/></RMT.Element>
    <RMT.Repeat from={model.app.rows} keyBy={item.id}><RMT.Element tag="p"><RMT.Text value={item.title}/></RMT.Element></RMT.Repeat>
    <RMT.When test={model.app.ready}><RMT.Element tag="span"><RMT.Text value="Ready"/></RMT.Element></RMT.When>
  </RMT.View></RMT.Surface>
</RMT.Program>`;

test('the compiler tarball alone includes Source5 native lowering, the projector and shared typed-key engine', async t => {
  const { temporary, packages } = packedPackages(), entry = packages.find(value => value.manifest.name === '@ccslabs/xtend-compiler');
  const standalone = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-native-compiler-only-'));
  t.after(() => fs.rmSync(standalone, { recursive: true, force: true }));
  const extracted = extractPackedPackage({ consumer: standalone, archive: path.join(temporary, entry.report.filename),
    report: entry.report, source: entry.source });
  installPackedDependencies(standalone, [extracted]);
  const isolated = extracted.directory;
  assert.equal(fs.existsSync(path.join(isolated, '..', 'xtend')), false); assert.equal(fs.existsSync(path.join(isolated, '..', 'xtend-maraca')), false);
  for (const file of ['rmt-language/rmtx-native-view.js', 'rmt-language/rmtx-native-view.d.ts', 'xtensions/native-view-projection.js', 'xtensions/native-view-projection.d.ts', 'xtensions/native-data.js', 'xtensions/repeat-scopes.js']) assert(entry.report.files.some(value => value.path === file), file);
  const compiler = require(path.join(isolated, 'rmt-language/rmtx-compiler.js')).createRmtxCompiler({ syntaxVersion: '5.0.0' });
  const compiled = compiler.compileSource({ text: source5, filePath: 'packed5.rmtx' });
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics)); assert.equal(compiled.schema, 'xtend.rmtx.compile-result.v5'); assert.equal(compiled.parserResult.schema, 'xtend.rmtx.parser-result.v5');
  assert.equal(compiled.orchestrationArtifacts.schema, 'xtend.rmt.app-orchestration.v3'); assert.equal(compiled.orchestrationArtifacts.surfaces.find(surface => surface.id === 'panel').kind, 'region');
  assert.equal(compiled.orchestrationArtifacts.render.nativeView.schema, 'xtend.rmt.native-view.v1');
  const projector = require(path.join(isolated, 'xtensions/native-view-projection.js'));
  const state = { states: Object.fromEntries(compiled.orchestrationArtifacts.state.states.map(value => [value.id, structuredClone(value.initial)])), selectors: {} };
  const first = projector.materializeNativeView(compiled.orchestrationArtifacts, state);
  const rowKeys = descriptor => {
    const keys = []; function visit(value) { if (!value || typeof value !== 'object') return; if (value.tag === 'p') keys.push(value.key); Object.values(value).forEach(child => { if (Array.isArray(child)) child.forEach(visit); else visit(child); }); } visit(descriptor); return keys;
  };
  const keys = rowKeys(first); assert.equal(keys.length, 2); assert.notEqual(keys[0], keys[1]);
  assert(JSON.stringify(first).includes('Number')); assert(JSON.stringify(first).includes('String')); assert(!JSON.stringify(first).includes('native-repeat'));
  state.states.app.rows.reverse(); assert.deepEqual(rowKeys(projector.materializeNativeView(compiled.orchestrationArtifacts, state)), keys.slice().reverse());
  const registryAPI = require(path.join(isolated, 'xtensions/state-binding.js'));
  assert.equal(registryAPI.XTENSION_NATIVE_STATE_BINDING_API_VERSION, '4.0.0');
  const createRegistry = snapshot => registryAPI.createXTensionNativeStateRegistry({
    modelReader: { snapshot: () => snapshot, subscribe() { return () => {}; } }, modelCommandPort: { apply() {} }
  });
  const crossRealm = require('node:vm').runInNewContext('({states:{app:{rows:[{id:1},{id:"1"}]}},selectors:{}})');
  const registry = createRegistry(crossRealm); assert.equal(registry.apiVersion, '4.0.0'); await registry.dispose();
  assert.throws(() => createRegistry({ states: { app: { id: -0 } }, selectors: {} }), /negative zero/);
  let accessorCalls = 0; const unsafe = { states: {} };
  Object.defineProperty(unsafe, 'selectors', { enumerable: true, get() { accessorCalls++; return {}; } });
  assert.throws(() => createRegistry(unsafe), /accessor/); assert.equal(accessorCalls, 0);
});

test('actual standalone Maraca and compiler tarballs compile Source5 native-only plan9 without sidecars', () => {
  const { temporary, packages } = packedPackages(), maracaEntry = packages.find(value => value.manifest.name === '@ccslabs/xtend-maraca'), compilerEntry = packages.find(value => value.manifest.name === '@ccslabs/xtend-compiler');
  const api = require(path.join(maracaEntry.directory, 'index.js')), compiler = require(path.join(compilerEntry.directory, 'rmt-language/rmtx-compiler.js')).createRmtxCompiler({ syntaxVersion: '5.0.0' });
  const input = { sourceText: source5, virtualSourcePath: 'packed5.rmtx', rmtxSyntaxVersion: '5.0.0', orchestration: 'strict', kernel: 'strict', hydration: 'off', validation: 'off', transitions: 'off', pwa: false, services: false };
  const options = { rootDir: temporary, inspectToolchain: false, compileSource: compiler.compileSource };
  const plan = api.createMaracaBuildPlan(input, options);
  assert.equal(plan.ok, true, JSON.stringify(plan.diagnostics)); assert.equal(plan.schema, 'xtend.maraca.build-plan.v9'); assert.equal(plan.orchestration.artifact.schema, 'xtend.rmt.app-orchestration.v3');
  assert.equal(plan.rmt.compilerSchema, 'xtend.rmtx.compile-result.v5'); assert.equal(plan.orchestration.artifact.render.nativeView.schema, 'xtend.rmt.native-view.v1');
  assert.equal(Object.hasOwn(plan, 'xtensionComposition'), false);
  assert.equal(api.createMaracaTuneConfig({ options: input }).schema, 'xtend.maraca.build-config.v9');
  const invalid = api.createMaracaBuildPlan({ ...input, sourceText: source5.replace('tag="h1"', 'tag="script"') }, options);
  assert.equal(invalid.ok, false); assert(invalid.diagnostics.some(value => value.severity === 'error'));
});

test('packed Source5 native URL/browser/composition types are strict and preserve the Source4 namespace', () => {
  const { temporary } = packedPackages(), fixture = path.join(temporary, 'native-source5-consumer.mts');
  fs.writeFileSync(fixture, `import {createRmtxCompiler,type RmtxCompileResultV5} from '@ccslabs/xtend-compiler/rmt-language/rmtx-compiler';
import {RMT,type RmtxAuthoringNamespaceV4} from '@ccslabs/xtend/rmt-language/rmtx';
import {createMaracaBuildPlan,type NativeRmtxBuildPlan9} from '@ccslabs/xtend-maraca';
import {createMaracaPlanRuntime,type NativeRmtxPlanRuntime,type NativeRmtxPlanRuntimeOptions} from '@ccslabs/xtend-maraca/plan-runtime';
import {NATIVE_URL_STATE_RUNTIME,PROJECTION_URL_STATE_RUNTIME,type PolicyV2} from '@ccslabs/xtend-compiler/xtensions/url-state';
import type {XTensionNativeStateBindingArtifact,XTensionProjectionStateBindingArtifact} from '@ccslabs/xtend-compiler/xtensions/state-binding';
import * as nativeViewRuntimePort from '@ccslabs/xtend-compiler/xtensions/native-view-projection';
import {createMaracaBrowserCompositionRoot,type NativeComponentBootOptions} from '@ccslabs/xtend-maraca/browser-composition-runtime';
import {createXRouterNativeURLStateHost,createXRouterProjectionURLStateHost} from '@ccslabs/xtend/components/xrouter-url-state.js';
import type {XRouterElement} from '@ccslabs/xtend/components/xrouter.js';
import type {NativeComponentArtifact} from '@ccslabs/xtend-maraca/xtension-composition-runtime';
const compiler=createRmtxCompiler({syntaxVersion:'5.0.0'});
const compiled:RmtxCompileResultV5=compiler.compileSource('source',{syntaxVersion:undefined});
const schema5:'xtend.rmtx.compile-result.v5'=compiled.schema;
const legacy=compiler.compileSource('source',{syntaxVersion:'4.0.0'});const schema4:'xtend.rmtx.compile-result.v4'=legacy.schema;
// @ts-expect-error Source5 results do not become Source4 results
const wrong4:'xtend.rmtx.compile-result.v4'=compiled.schema;
declare const namespace4:RmtxAuthoringNamespaceV4;namespace4.Surface({id:'legacy',component:'x-old-component',kind:'named_surface'});
// @ts-expect-error Source5 native wrappers have a closed tag contract
RMT.Surface({id:'native',component:'x-unregistered'});
RMT.Element({tag:'input',properties:{value:1,disabled:false}});
// @ts-expect-error executable HTML is not a native tag
RMT.Element({tag:'script'});
// @ts-expect-error native properties are not an HTML execution escape
RMT.Element({tag:'input',properties:{innerHTML:'unsafe'}});
const plan:NativeRmtxBuildPlan9=createMaracaBuildPlan({source:'native.rmtx',rmtxSyntaxVersion:'5.0.0'});const plan9:'xtend.maraca.build-plan.v9'=plan.schema;
declare const runtime:NativeRmtxPlanRuntime,options:NativeRmtxPlanRuntimeOptions,policy:PolicyV2,bindings:XTensionNativeStateBindingArtifact,oldBindings:XTensionProjectionStateBindingArtifact;
createMaracaPlanRuntime({...options,nativeViewRuntimePort});
const {assertNativeCanonicalData:canonicalDataGuard,...incompleteNativePort}=nativeViewRuntimePort;
// @ts-expect-error Native ingress requires its raw canonical-data guard before cloning
createMaracaPlanRuntime({...options,nativeViewRuntimePort:incompleteNativePort});
void canonicalDataGuard;
const contract=NATIVE_URL_STATE_RUNTIME.createURLStateContract(policy,{program:{},bindings});const api3:'3.0.0'=contract.apiVersion;
// @ts-expect-error Native URL capability requires artifact5
NATIVE_URL_STATE_RUNTIME.createURLStateContract(policy,{program:{},bindings:oldBindings});
// @ts-expect-error projection URL capability cannot consume artifact5
PROJECTION_URL_STATE_RUNTIME.createURLStateContract(policy,{program:{},bindings});
const host=createXRouterNativeURLStateHost({runtime,codec:NATIVE_URL_STATE_RUNTIME,windowTarget:window});const host3:'xtend.router.url-state-host.v3'=host.schema;
// @ts-expect-error native router requires API3
createXRouterNativeURLStateHost({runtime,codec:PROJECTION_URL_STATE_RUNTIME,windowTarget:window});
// @ts-expect-error old router does not silently consume native codec3
createXRouterProjectionURLStateHost({runtime,codec:NATIVE_URL_STATE_RUNTIME,windowTarget:window});
declare const router:XRouterElement;const connected3:'3.0.0'=router.connectURLState(runtime,NATIVE_URL_STATE_RUNTIME).apiVersion;
const browser=createMaracaBrowserCompositionRoot({schema:'xtend.maraca.browser-composition-root.v11',buildPlanSchema:'xtend.maraca.build-plan.v9'},{nativeViewRuntimePort});
const browser11:'11.0.0'=browser.apiVersion;const snapshot14:'xtend.maraca.plan-runtime.v14'=browser.facade.snapshot().schema;
declare const bootOptions:NativeComponentBootOptions;browser.boot(bootOptions);
// @ts-expect-error native boot requires explicit Fabric authority
browser.boot({});
// @ts-expect-error Source5 is not an SSR/adoption acceptance profile
browser.boot({...bootOptions,adoptExisting:true});
// @ts-expect-error Source5 cannot receive old URL capability2
browser.boot({...bootOptions,urlStateRuntime:PROJECTION_URL_STATE_RUNTIME});
// @ts-expect-error native runtime does not expose SSR capture
runtime.captureXTensionSSR();
declare const artifact:NativeComponentArtifact;const artifact10:'xtend.maraca.xtension-composition-artifact.v10'=artifact.schema;
void[schema5,schema4,wrong4,plan9,options,api3,host3,connected3,browser11,snapshot14,artifact10];`);
  const ts = require('typescript'), program = ts.createProgram([fixture], { noEmit: true, strict: true, skipLibCheck: false, types: [],
    module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ES2022 });
  const diagnostics = ts.getPreEmitDiagnostics(program);
  assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, { getCurrentDirectory: () => temporary, getCanonicalFileName: file => file, getNewLine: () => '\n' }));
});

test('actual packed Source6 compiler and Maraca retain explicit lifecycle plan and public entrypoints', async () => {
  const { packages } = packedPackages();
  const compilerPackage = packages.find(value => value.manifest.name === '@ccslabs/xtend-compiler');
  const maracaPackage = packages.find(value => value.manifest.name === '@ccslabs/xtend-maraca');
  for (const file of ['rmt-language/rmtx-native-lifecycle.js', 'rmt-language/rmtx-native-lifecycle.d.ts', 'xtensions/native-lifecycle.js', 'xtensions/native-lifecycle.d.ts'])
    assert(compilerPackage.report.files.some(value => value.path === file), file);
  const source = `import {RMT,model} from '@ccslabs/xtend/rmt-language/rmtx';export default <RMT.Program id="packed6"><RMT.State id="ui" type="object" initial={{enabled:false}}/><RMT.Surface id="owner"><RMT.Lane name="visible"><RMT.Mount target="owner" when={model.ui.enabled}/></RMT.Lane><RMT.View><RMT.Text value="content"/></RMT.View></RMT.Surface></RMT.Program>`;
  const compiler = require(path.join(compilerPackage.directory, 'rmt-language/rmtx-compiler')).createRmtxCompiler({ syntaxVersion: '6.0.0' });
  const compiled = compiler.compileSource({ text: source, filePath: 'packed6.rmtx' });
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  assert.equal(compiled.orchestrationArtifacts.schema, 'xtend.rmt.app-orchestration.v4');
  const projection = require(path.join(compilerPackage.directory, 'xtensions/native-view-projection'));
  assert.throws(() => projection.validateNativeViewProgram(compiled.orchestrationArtifacts));
  assert.equal(projection.NATIVE_LIFECYCLE_VIEW_RUNTIME.validateNativeViewProgram(compiled.orchestrationArtifacts).lifecycle.operations.length, 1);
  const api = require(path.join(maracaPackage.directory, 'index'));
  const input = { sourceText: source, virtualSourcePath: 'packed6.rmtx', rmtxSyntaxVersion: '6.0.0', orchestration: 'strict', kernel: 'strict', hydration: 'off', validation: 'off', transitions: 'off', pwa: false, services: false };
  const plan = api.createMaracaBuildPlan(input, { rootDir: maracaPackage.directory, inspectToolchain: false });
  assert.equal(plan.ok, true, JSON.stringify(plan.diagnostics)); assert.equal(plan.schema, 'xtend.maraca.build-plan.v10');
  assert.equal(api.createMaracaTuneConfig({ options: input }).schema, 'xtend.maraca.build-config.v10');
  const configFile = path.join(packedPackages().temporary, 'lifecycle-config.json');
  for (const [schema, syntaxVersion] of [['xtend.maraca.build-config.v9', '6.0.0'], ['xtend.maraca.build-config.v10', '5.0.0']]) {
    fs.writeFileSync(configFile, JSON.stringify({ schema, options: { ...input, rmtxSyntaxVersion: syntaxVersion } }));
    const mixed = api.createMaracaBuildPlan({ config: configFile }, { rootDir: maracaPackage.directory, inspectToolchain: false });
    assert.equal(mixed.ok, false); assert(mixed.diagnostics.some(value => value.code === 'xtend.maraca.rmtx_native_config_version'));
  }
  const entry = await import(require('node:url').pathToFileURL(path.join(maracaPackage.directory, 'native-lifecycle-runtime.mjs')));
  assert.equal(typeof entry.createMaracaNativeLifecycleRuntime, 'function');
});

test('packed Source6 declarations reject older projection and runtime capabilities', () => {
  const { temporary } = packedPackages(), fixture = path.join(temporary, 'lifecycle-consumer.mts');
  fs.writeFileSync(fixture, `import {createMaracaBuildPlan,buildMaracaBundle,type LifecycleRmtxOnlyBuildPlan10} from '@ccslabs/xtend-maraca';
import {createMaracaNativeLifecycleRuntime} from '@ccslabs/xtend-maraca/native-lifecycle-runtime';
import {NATIVE_LIFECYCLE_VIEW_RUNTIME} from '@ccslabs/xtend-compiler/xtensions/native-view-projection';
import {LIFECYCLE_URL_STATE_RUNTIME} from '@ccslabs/xtend-compiler/xtensions/url-state';
import {createMaracaPlanRuntime} from '@ccslabs/xtend-maraca/plan-runtime';
const plan:LifecycleRmtxOnlyBuildPlan10=createMaracaBuildPlan({source:'app.rmtx',rmtxSyntaxVersion:'6.0.0'});
const schema:'xtend.maraca.build-plan.v10'=plan.schema;
const syncSchema:'xtend.maraca.build-plan.v10'=buildMaracaBundle({source:'app.rmtx',rmtxSyntaxVersion:'6.0.0'}).plan.schema;
const configured=createMaracaBuildPlan({config:'app.json'});
const configuredLife:Extract<typeof configured,{schema:'xtend.maraca.build-plan.v10'}>=plan;
const viewAPI:'2.0.0'=NATIVE_LIFECYCLE_VIEW_RUNTIME.API_VERSION;
const urlAPI:'4.0.0'=LIFECYCLE_URL_STATE_RUNTIME.API_VERSION;
// @ts-expect-error generic factory does not infer Source6 integration
createMaracaPlanRuntime({plan});
// @ts-expect-error new factory requires the explicit Native Projection2 capability
createMaracaNativeLifecycleRuntime({plan,root:{}});
void [schema,viewAPI,urlAPI];
`);
  const ts = require('typescript'), program = ts.createProgram([fixture], { noEmit: true, strict: true, skipLibCheck: false, types: [], module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ES2022 });
  const diagnostics = ts.getPreEmitDiagnostics(program);
  assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, { getCurrentDirectory: () => temporary, getCanonicalFileName: file => file, getNewLine: () => '\n' }));
});
