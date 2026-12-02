'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { createSuiteContext } = require('../utils/assertions');
const { SUITE_EVIDENCE_SCHEMA } = require('../../scripts/release/rmtx-release-contract.cjs');
const hash = value => createHash('sha256').update(value).digest('hex');
function invoke(rootDir, args, { env = process.env, timeout = 600000 } = {}) {
  const result = spawnSync(process.execPath, ['--max-old-space-size=1024', ...args], { cwd: rootDir, env, encoding: 'utf8', timeout, maxBuffer: 32 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw result.error || Error(`Actual command failed: ${args.join(' ')}\n${result.stderr}\n${result.stdout}`);
  return result.stdout;
}
function unitGroup(rootDir, files, { env = process.env } = {}) {
  const output = invoke(rootDir, ['--test', '--test-concurrency=1', ...files], { env });
  const counts = {};
  for (const key of ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo']) {
    const found = [...output.matchAll(new RegExp('(?:ℹ|#) '+key+' (\\d+)', 'gu'))];
    if (found.length !== 1) throw Error(`Actual unit output has no unique ${key} total.`);
    counts[key] = Number(found[0][1]);
  }
  if (!counts.tests || counts.pass !== counts.tests || ['fail','cancelled','skipped','todo'].some(key => counts[key] !== 0)) throw Error('Complete, non-skipped unit execution required.');
  return { counts, stdoutSha256: hash(output), files };
}
function artifact(rootDir, runner, file, timeout = 3600000, env = process.env) {
  const destination = path.join(rootDir, file); fs.mkdirSync(path.dirname(destination), { recursive: true }); fs.rmSync(destination, { force: true });
  invoke(rootDir, [runner, '--output', destination], { timeout, env });
  const bytes = fs.readFileSync(destination);
  if (bytes.length > 32 * 1024 * 1024) throw Error('Actual raw evidence exceeds its bound.');
  return JSON.parse(bytes);
}
function runtimePeerEnvironment(rootDir) {
  const { peerRoot } = require('../../scripts/prepare_xtensions_test_peers').prepareXTensionsTestPeers({ rootDir });
  const modules = path.join(peerRoot, 'node_modules');
  return { ...process.env, XTENSIONS_TEST_PEERS: peerRoot, XTEND_A065_TEST_PEERS: peerRoot, NODE_PATH: [modules, process.env.NODE_PATH].filter(Boolean).join(path.delimiter) };
}
function evidence(raw) { return { schema: SUITE_EVIDENCE_SCHEMA, canonicalSha256: hash(JSON.stringify(raw)), raw }; }
function runRmtxProjectToolingSuite({ rootDir }) {
  const context = createSuiteContext({ id: 'rmtx-project-tooling', label: 'Actual mixed projects and semantic tooling' });
  let raw;
  try {
    const env = runtimePeerEnvironment(rootDir);
    const units = unitGroup(rootDir, ['tests/rmt-language/rmt-project.test.cjs', 'tests/rmt-language/rmtx-language-service.test.cjs', 'tests/rmt-language/rmtx-language-server.test.cjs', 'tests/rmt-language/rmtx-editor.test.cjs', 'tests/rmt-language/rmt-project-integrations.test.cjs', 'tests/rmt-language/rmt-project-retained-imports.test.cjs', 'tests/maraca/native-owned-io-assets.test.cjs'], { env });
    context.pass(`${units.counts.pass} actual parser/project, diagnostics, navigation, rename, CLI, watch and editor assertions`);
    const csr = artifact(rootDir, 'development/rmtx-a06/project-tooling/runtime/runtime-test.cjs', '.xtend-test-results/rmtx-release/project-tooling-csr.json', 300000, env);
    context.assert(csr.schema === 'xtend.rmt.project-runtime-acceptance.v1' && csr.passed === true && csr.cases >= 5 && csr.node === process.version && csr.realKernelFabricVerified === true && csr.realClassicActionExecutionVerified === true, 'Genuine mixed Classic/RMTX production ESM executes native Model actions and Kernel/Fabric effects');
    raw = { schema: 'xtend.rmtx.tooling-release-acceptance.v1', node: process.version, passed: context.failures.length === 0, units, csr };
  } catch (error) { context.fail(error.stack || String(error)); }
  return context.result(raw ? { report: evidence(raw) } : {});
}
function executable(command) {
  if (command && path.isAbsolute(command)) return fs.existsSync(command) ? command : null;
  const name = command || 'code';
  for (const directory of (process.env.PATH || '').split(path.delimiter)) {
    const file = path.join(directory, process.platform === 'win32' ? name + '.cmd' : name);
    if (fs.existsSync(file)) return file;
  }
  return null;
}
function runRmtxEditorHostSuite({ rootDir }) {
  const context = createSuiteContext({ id: 'rmtx-editor-host', label: 'Actual isolated packaged VS Code semantic host' });
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-rmtx-editor-release-'));
  let raw;
  try {
    const binary = executable(process.env.XTEND_VSCODE_BINARY);
    if (!binary) throw Error('An actual VS Code executable is mandatory (XTEND_VSCODE_BINARY).');
    const toolchain = require('../../scripts/prepare_rmtx_editor_toolchain.cjs').inspect(binary);
    const vsix = path.join(directory, 'extension.vsix');
    const output = invoke(rootDir, ['tools/rmt-editor/vscode/build-vsix.js', '--out', vsix], { timeout: 300000 });
    const built = JSON.parse(output);
    if (built.ok !== true || built.schema !== 'xtend.rmt.editor.vscode-local-vsix-build.v1') throw Error('Actual closed VSIX build failed.');
    const unpack = path.join(directory, 'unpacked'); fs.mkdirSync(unpack);
    const unzip = spawnSync('unzip', ['-q', vsix, '-d', unpack], { encoding: 'utf8', timeout: 30000 });
    if (unzip.error || unzip.status !== 0) throw unzip.error || Error('VSIX extraction failed.');
    const workspace = path.join(directory, 'workspace'); fs.mkdirSync(workspace); fs.mkdirSync(path.join(workspace,'.vscode'));
    fs.writeFileSync(path.join(workspace, '.vscode/settings.json'), JSON.stringify({ 'xtendRmt.rmtx.syntaxVersion': '8.0.0' }));
    fs.writeFileSync(path.join(workspace, 'state.rmt'), 'template states { state product type object { initial { title "one" } } }');
    fs.writeFileSync(path.join(workspace, 'view.rmtx'), "import {RMT,model} from '@ccslabs/xtend/rmt-language/rmtx';\nexport default <RMT.Program id=\"app\"><RMT.Import path=\"./state.rmt\"/><RMT.Surface id=\"view\"><RMT.View><RMT.Component tag=\"x-input\" properties={{value:model.product.title}}/></RMT.View></RMT.Surface></RMT.Program>;");
    const destination = path.join(directory, 'semantic-host.json');
    const env = { ...process.env, NODE_PATH: '', NODE_OPTIONS: '', XTEND_RMTX_SMOKE_REPORT: destination }; delete env.ELECTRON_RUN_AS_NODE;
    const args = ['--disable-gpu', '--disable-extensions', '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--user-data-dir', path.join(directory, 'user'), '--extensions-dir', path.join(directory, 'extensions'), '--extensionDevelopmentPath=' + path.join(unpack, 'extension'), '--extensionTestsPath=' + path.join(rootDir, 'tools/rmt-editor/vscode/test-semantic-host.js'), workspace];
    let command = binary, commandArgs = args;
    if (process.platform === 'linux' && !env.DISPLAY) {
      const xvfb = executable('xvfb-run'); if (!xvfb) throw Error('An actual display or xvfb-run is mandatory for the semantic host.');
      command = xvfb; commandArgs = ['-a', binary, ...args];
    }
    const sandbox = require('../../scripts/release/rmtx-editor-sandbox.cjs').withEditorSandbox(binary, () => {
      const execution = spawnSync(command, commandArgs, { cwd: rootDir, env, encoding: 'utf8', timeout: 180000, maxBuffer: 8 * 1024 * 1024 });
      if (execution.error || execution.status !== 0) throw execution.error || Error(`Actual VS Code host failed: ${execution.stderr}\n${execution.stdout}`);
      return { exitCode: execution.status, stdoutSha256: hash(execution.stdout), stderrSha256: hash(execution.stderr) };
    });
    const host = JSON.parse(fs.readFileSync(destination));
    context.assert(host.schema === 'xtend.rmt.editor.semantic-host-smoke.v1' && host.ok === true && Array.isArray(host.checks) && host.checks.length >= 9 && new Set(host.checks).size === host.checks.length, 'Actual packaged host proves source language, definition/rename, UTF16 diagnostics, recovery completion and real disk-watcher invalidation');
    raw = { schema: 'xtend.rmtx.editor-release-acceptance.v1', node: process.version, passed: context.failures.length === 0, toolchain, sandbox, vsix: { package: built.package, version: built.version, bytes: fs.statSync(vsix).size, sha256: hash(fs.readFileSync(vsix)) }, host };
  } catch (error) { context.fail(error.stack || String(error)); }
  finally { fs.rmSync(directory, { recursive: true, force: true }); }
  return context.result(raw ? { report: evidence(raw) } : {});
}
function runRmtxNativeRolesSuite({ rootDir }) {
  const context = createSuiteContext({ id: 'rmtx-native-roles', label: 'Actual complete native catalog member acceptance' });
  let raw;
  try {
    raw = artifact(rootDir, 'development/rmtx-a06/native-component-catalog/roles-test.cjs', '.xtend-test-results/rmtx-release/native-role-acceptance.json', 3600000, runtimePeerEnvironment(rootDir));
    const validation = require('../../development/rmtx-a06/native-component-catalog/acceptance/role-report-contract.cjs').validateRoleReport(raw, { rootDir, node: process.version });
    context.assert(validation.valid === true, `All 47 roles, offered members, owner ports and actual named case assertions: ${(validation.errors || []).join('; ')}`);
  } catch (error) { context.fail(error.stack || String(error)); }
  return context.result(raw ? { report: evidence(raw) } : {});
}
function runRmtxTargetMatrixSuite({ rootDir }) {
  const context = createSuiteContext({ id: 'rmtx-target-matrix', label: 'Actual complete RMTX production target matrix' });
  let raw;
  try {
    raw = artifact(rootDir, 'development/rmtx-a06/release-acceptance/targets-runtime/runtime-test.cjs', '.xtend-test-results/rmtx-release/target-runtime-acceptance.json', 7000000, runtimePeerEnvironment(rootDir));
    const validation = require('../../development/rmtx-a06/release-acceptance/targets-runtime/contract.cjs').validateTargetReport(raw, { rootDir, node: process.version });
    context.assert(validation.valid === true, `All selected framework/source/project production effects: ${(validation.errors || []).join('; ')}`);
  } catch (error) { context.fail(error.stack || String(error)); }
  return context.result(raw ? { report: evidence(raw) } : {});
}
function runRmtxReleaseContractsSuite({ rootDir }) {
  const context = createSuiteContext({ id: 'rmtx-release-contracts', label: 'Actual SSR and release qualification contracts' });
  let raw;
  try {
    const units = unitGroup(rootDir, ['tests/maraca/native-owned-io-runtime.test.mjs', 'tests/xtensions/native-intent-origin.test.cjs', 'tests/components/native-player-media.test.mjs', 'tests/components/native-player-reconcile.test.mjs', 'tests/components/native-event-dto-boundary.test.mjs', 'tests/components/native-keymap-model.test.mjs', 'tests/components/native-presentation-attributes.test.mjs', 'tests/components/native-tab-receipt.test.mjs', 'tests/components/native-calendar-radio-form.test.mjs', 'tests/components/native-popover-anchor.test.mjs', 'tests/components/native-tooltip-attributes.test.mjs', 'tests/components/native-hero-presentation.test.mjs', 'tests/xtensions/native-intent-dispatch-receipt.test.cjs', 'tests/components/native-masonry-persist.test.mjs', 'tests/rmt-language/native-component-catalog-v2.test.cjs', 'tests/components/native-code-clipboard.test.mjs', 'tests/xtensions/component-interface-order.test.cjs', 'tests/components/native-writer-projection.test.mjs', 'tests/components/native-managed-ui.test.mjs', 'tests/rmt-language/native-managed-renderer.test.mjs', 'tests/rmt/renderer-structural-ownership.test.cjs', 'tests/schemas/rmtx-release-registration.test.cjs', 'tests/release/rmtx-release-bindings.test.cjs', 'tests/release/rmtx-target-contract.test.cjs', 'tests/release/rmtx-target-contracts.test.cjs', 'tests/rmt-language/rmtx-native-event-contracts.test.cjs', 'tests/rmt-language/native-role-report-contract.test.cjs', 'tests/maraca/rmtx-project-host-scope.test.cjs', 'tests/xtensions/rmtx-ssr-handoff.test.cjs', 'tests/rmt/renderer-native-ssr.test.cjs', 'tests/maraca/rmtx-ssr-entry.test.cjs', 'tests/maraca/rmtx-ssr-captured-esm.test.cjs', 'tests/maraca/rmtx-ssr-native-initial.test.mjs', 'tests/xtensions/rmtx-ssr-types.test.cjs', 'tests/xtensions/rmtx-ssr-gate.test.cjs'], { env: runtimePeerEnvironment(rootDir) });
    context.pass(`${units.counts.pass} actual closed source/SSR/owner/loader/typing/qualification assertions`);
    raw = { schema: 'xtend.rmtx.release-contract-acceptance.v1', node: process.version, passed: true, units };
  } catch (error) { context.fail(error.stack || String(error)); }
  return context.result(raw ? { report: evidence(raw) } : {});
}
function runRmtxQualifiedEvidenceSuite({ rootDir }) {
  const context = createSuiteContext({ id: 'rmtx-qualified-evidence', label: 'Actual source-bound joint qualification' });
  let report;
  try {
    report = require('../../scripts/release/feature-scope.cjs').evaluateFeatureScope(rootDir);
    context.assert(report.planValid === true && report.ready === true, 'Complete same-source/run/catalog two-lane native, tooling and target qualification: ' + report.blockers.join('; '));
  } catch (error) { context.fail(error.stack || String(error)); }
  return context.result(report ? { report } : {});
}
module.exports = { runtimePeerEnvironment, runRmtxQualifiedEvidenceSuite, invoke, unitGroup, evidence, runRmtxProjectToolingSuite, runRmtxEditorHostSuite, runRmtxNativeRolesSuite, runRmtxTargetMatrixSuite, runRmtxReleaseContractsSuite };
