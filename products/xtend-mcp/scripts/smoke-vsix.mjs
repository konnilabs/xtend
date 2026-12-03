#!/usr/bin/env node

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(packageRoot, '..', '..');
const extensionRoot = path.join(repoRoot, 'tools', 'rmt-editor', 'vscode');
const require = createRequire(import.meta.url);
const { unpackVsix, smokeLanguageServer } = require(path.join(repoRoot, 'scripts/test-runner/vsix-smoke'));
const extensionPackage = JSON.parse(fs.readFileSync(path.join(extensionRoot, 'package.json')));
const vsixPath = process.argv[process.argv.indexOf('--vsix') + 1] && process.argv.includes('--vsix')
  ? path.resolve(process.argv[process.argv.indexOf('--vsix') + 1])
  : path.join(extensionRoot, `${extensionPackage.name}-${extensionPackage.version}.vsix`);
const unpacked = unpackVsix(vsixPath);
process.on('exit', unpacked.cleanup);
const stageRoot = unpacked.extensionRoot;
const workspace = path.join(unpacked.directory, 'workspace');
fs.mkdirSync(workspace);
const packagedExtension = JSON.parse(fs.readFileSync(path.join(stageRoot, 'package.json'), 'utf8'));
assert.equal(packagedExtension.name, extensionPackage.name);
assert.equal(packagedExtension.version, extensionPackage.version);
const languageServer = await smokeLanguageServer(stageRoot, workspace);
const projectIndexPath = path.join(stageRoot, 'tools', 'project-index');
fs.renameSync(projectIndexPath, `${projectIndexPath}.missing`);
try {
  const missingDependency = spawnSync(process.execPath, ['-e', `require(${JSON.stringify(path.join(stageRoot, 'tools/rmt-language-server/server.js'))})`], {
    cwd: workspace, env: { ...process.env, NODE_PATH: '', NODE_OPTIONS: '' }, encoding: 'utf8', timeout: 10000
  });
  assert.notEqual(missingDependency.status, 0, 'Workspace modules rescued an incomplete VSIX.');
  assert.match(missingDependency.stderr, /Cannot find module.*project-index/);
} finally { fs.renameSync(`${projectIndexPath}.missing`, projectIndexPath); }
const stagedMcpRoot = path.join(stageRoot, 'products', 'xtend-mcp');
const evidencePath = path.join(repoRoot, '.xtend-test-results', 'xtend-mcp-vsix-smoke.json');

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

async function checkTool(client, name, args, schema, status) {
  const result = await client.callTool({ name, arguments: args });
  const data = result.structuredContent?.data;
  const errors = Array.isArray(data?.diagnostics) ? data.diagnostics.filter(item => item.severity === 'error')
    .slice(0, 6).map(({ code, message }) => ({ code, message: String(message).slice(0, 350) })) : [];
  const message = result.content?.find(item => item.type === 'text')?.text?.slice(0, 350);
  assert.ok(!result.isError && data?.ok === true, `${name} failed: ${JSON.stringify({ status: data?.status, message, errors })}`);
  assert.equal(data.schema, schema);
  assert.equal(data.status, status);
  assert.ok(data.diagnostics.every(diagnostic => diagnostic.severity !== 'error'), `${name} reported source errors: ${JSON.stringify(errors)}`);
  return data;
}

async function checkPackagedTooling(client) {
  const fixture = path.join(repoRoot, 'development', 'rmtx-a06', 'project-tooling', 'runtime');
  for (const file of ['source.rmtx', 'shared.rmt']) {
    fs.copyFileSync(path.join(fixture, file), path.join(workspace, file));
  }
  const args = { path: 'source.rmtx', sourceSyntax: 'rmtx', rmtxSyntaxVersion: '8.0.0', project: true };
  const sourceHash = sha256(fs.readFileSync(path.join(workspace, args.path)));
  const diagnostics = await checkTool(client, 'xtend_rmt_diagnostics', args, 'xtend.mcp.rmt-diagnostics.v2', 'diagnostics');
  const compile = await checkTool(client, 'xtend_rmt_compile_check', args, 'xtend.mcp.rmt-compile-check.v2', 'compiled');
  const maraca = await checkTool(client, 'xtend_maraca_plan', args, 'xtend.mcp.maraca-plan.v2', 'planned');
  for (const response of [diagnostics, compile, maraca]) assert.equal(response.sourceHash, sourceHash);
  assert.deepEqual(compile.sourceProfile, { syntax: 'rmtx', version: '8.0.0' });
  assert.ok(maraca.plan.project.edges.some(edge => edge.importPath === './shared.rmt'));
  assert.equal(maraca.plan.plan.schema, 'xtend.maraca.build-plan.v12');

  const classic = { source: 'template docs.page {\n  surface root {\n    lane critical {\n      hydrate docs-header\n    }\n  }\n}\n' };
  const classicCompile = await checkTool(client, 'xtend_rmt_compile_check', classic, 'xtend.mcp.rmt-compile-check.v1', 'compiled');
  const classicPlan = await checkTool(client, 'xtend_maraca_plan', classic, 'xtend.mcp.maraca-plan.v1', 'planned');
  assert.equal(classicPlan.plan.schema, 'xtend.maraca.build-plan.v4');
  return { sourceHash, diagnostics: diagnostics.schema, compile: compile.schema, maraca: maraca.schema,
    classicCompile: classicCompile.schema, classicPlan: classicPlan.schema };
}

async function checkPackagedResources(client) {
  const results = [];
  for (const locale of ['de', 'en']) {
    const uri = `xtend://docs/${locale}/release-0-9`;
    const article = await client.readResource({ uri });
    const canonical = fs.readFileSync(path.join(repoRoot, 'docs', locale, 'release-0-9.md'), 'utf8').replace(/\r\n/gu, '\n');
    const [{ text, uri: actualUri }] = article.contents;
    assert.equal(actualUri, uri);
    assert.equal(text, canonical, `Packed MCP returned an old ${locale} release article`);
    results.push({ uri, sha256: sha256(text) });
  }
  return results;
}

assert.ok(fs.existsSync(path.join(stagedMcpRoot, 'bin', 'xtend-mcp.mjs')), 'VSIX stage has no bundled xtend-mcp CLI.');
const pkg = JSON.parse(fs.readFileSync(path.join(stagedMcpRoot, 'package.json'), 'utf8'));
const manifestBytes = fs.readFileSync(path.join(stagedMcpRoot, 'generated', 'knowledge-manifest.json'));
const manifest = JSON.parse(manifestBytes.toString('utf8'));
const docsBytes = fs.readFileSync(path.join(stagedMcpRoot, 'generated', manifest.docs.artifact));
assert.equal(pkg.version, '0.2.1');
assert.equal(manifest.version, pkg.version);
assert.equal(sha256(docsBytes), manifest.docs.artifactSha256);

const stagedClientModule = await import(pathToFileURL(path.join(stagedMcpRoot, 'src', 'client.mjs')).href);
const cliPath = path.join(stagedMcpRoot, 'bin', 'xtend-mcp.mjs');
const isolatedEnv = { NODE_PATH: '', NODE_OPTIONS: '--no-global-search-paths' };
const readOnly = await stagedClientModule.createXtendMcpClient({ cwd: workspace, workspaceRoots: [workspace], env: isolatedEnv });
let readOnlyTools, tooling, resources;
try {
  assert.equal(readOnly.client.getServerVersion()?.version, pkg.version);
  readOnlyTools = (await readOnly.client.listTools()).tools;
  assert.ok(readOnlyTools.some((tool) => tool.name === 'xtend_knowledge_search'));
  assert.ok(!readOnlyTools.some((tool) => tool.name === 'xtend_rmt_apply_safe_repairs'));
  tooling = await checkPackagedTooling(readOnly.client);
  resources = await checkPackagedResources(readOnly.client);
} finally {
  await readOnly.close();
}

const writable = await stagedClientModule.createXtendMcpClient({
  cwd: workspace,
  args: [cliPath, 'stdio', '--workspace', workspace, '--allow-workspace-write'],
  env: isolatedEnv
});
let writableTools;
try {
  writableTools = (await writable.client.listTools()).tools;
  assert.ok(writableTools.some((tool) => tool.name === 'xtend_rmt_apply_safe_repairs'));
} finally {
  await writable.close();
}

const extension = require(path.join(stageRoot, 'extension.js'));
const configuration = extension.createXtendMcpServerDefinitionConfig(null, { extensionPath: stageRoot }, {
  workspaceFolders: [{ uri: { fsPath: workspace } }],
  nodePath: process.execPath,
  pathExists: fs.existsSync
});
assert.equal(configuration.workspaceWrites, false);
assert.ok(!configuration.args.includes('--allow-workspace-write'));
assert.equal(configuration.args[0], cliPath);
const missingNode = extension.probeXtendMcpNode('missing-node', {
  spawnSync: () => ({ status: 127, stdout: '', stderr: '', error: new Error('not found') })
});
assert.equal(missingNode.ok, false);

const packedArtifactSha256 = sha256(fs.readFileSync(vsixPath));
const evidence = {
  schema: 'xtend.mcp.vsix-smoke.v1',
  ok: true,
  platform: process.platform,
  node: process.versions.node,
  packageVersion: pkg.version,
  knowledgeManifestSha256: sha256(manifestBytes),
  docsArtifactSha256: manifest.docs.artifactSha256,
  readOnlyToolCount: readOnlyTools.length,
  writableToolCount: writableTools.length,
  missingNodeDiagnostic: missingNode.error
};
fs.mkdirSync(path.dirname(evidencePath), { recursive: true });
fs.writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`);
fs.writeFileSync(path.join(path.dirname(evidencePath), 'xtend-rmt-editor-vsix-smoke.json'), `${JSON.stringify({
  schema: 'xtend.rmt.editor.vsix-smoke.v1', ok: true, platform: process.platform, node: process.versions.node,
  languageServer, packedArtifactSha256, missingDependencyRejected: true
}, null, 2)}\n`);
process.stdout.write(`${JSON.stringify({
  ...evidence,
  extensionVersion: packagedExtension.version,
  packedArtifactSha256,
  tooling,
  resources,
  evidence: path.relative(repoRoot, evidencePath)
}, null, 2)}\n`);
