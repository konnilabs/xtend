'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { listenXtendDevServer, closeServer } = require('../../xtend-builder/lib/dev-server');
const maraca = require('../../xtend-maraca');
const root = path.resolve(__dirname, '../..');

test('Linux rejects an outside opened descriptor even when pathname identities match', {skip:process.platform !== 'linux'}, t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-091-opened-file-'));
  t.after(() => fs.rmSync(temp, {recursive:true, force:true}));
  const publicRoot = path.join(temp, 'public'), outside = path.join(temp, 'outside');
  fs.mkdirSync(publicRoot); fs.mkdirSync(outside);
  const requested = path.join(publicRoot, 'file'), privateFile = path.join(outside, 'file');
  fs.writeFileSync(requested, 'public'); fs.writeFileSync(privateFile, 'private fixture');
  let descriptor;
  // Model an ancestor replacement during open and restoration before pathname
  // rechecks: the stable descriptor is the only authoritative opened location.
  const filesystem = {...fs,
    openSync(file, flags) { descriptor = fs.openSync(privateFile, flags); return descriptor; },
    statSync() { return fs.fstatSync(descriptor); }
  };
  const sandbox = {module:{exports:{}}, process, require:name => name === 'fs' ? filesystem : require(name)};
  require('node:vm').runInNewContext(fs.readFileSync(path.join(root, 'xtend-builder/lib/dev-server.js'), 'utf8') + '\nmodule.exports.openPublicFile = openPublicFile;', sandbox);
  const opened = sandbox.module.exports.openPublicFile(publicRoot, requested);
  if (opened) fs.closeSync(opened.fd);
  assert.equal(opened, null);
  assert.throws(() => fs.fstatSync(descriptor), {code:'EBADF'});
});

test('dev server denies outside symlinks, directories and malicious asset resolver results', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-091-serve-'));
  t.after(() => fs.rmSync(temp, {recursive:true, force:true}));
  const project = path.join(temp, 'project'), outside = path.join(temp, 'project-private');
  fs.mkdirSync(project); fs.mkdirSync(outside); fs.mkdirSync(path.join(project, 'directory'));
  fs.writeFileSync(path.join(project, 'index.html'), 'safe');
  fs.writeFileSync(path.join(outside, 'secret'), 'must not be served');
  fs.symlinkSync(path.join(outside, 'secret'), path.join(project, 'file-link'));
  fs.symlinkSync(outside, path.join(project, 'directory-link'), 'dir');
  fs.symlinkSync(path.join(project, 'index.html'), path.join(project, 'safe-link'));
  const handle = await listenXtendDevServer({rootDir:project, port:0,
    resolveAsset: name => name === 'asset' ? path.join(outside, 'secret') : path.join(project, 'index.html')});
  t.after(() => closeServer(handle.server));
  for (const name of ['file-link', 'directory-link/secret', 'directory/', 'asset']) {
    const response = await fetch(handle.origin + '/' + name);
    assert.equal(response.status, 404, name); assert.doesNotMatch(await response.text(), /must not be served/);
  }
  assert.equal(await (await fetch(handle.origin + '/')).text(), 'safe');
  assert.equal(await (await fetch(handle.origin + '/safe-link')).text(), 'safe');
  assert.equal(await (await fetch(handle.origin + '/resolved-safe-asset')).text(), 'safe');
});

test('Maraca never loads compiler code supplied by the input project', t => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-091-compiler-'));
  t.after(() => fs.rmSync(project, {recursive:true, force:true}));
  const tools = path.join(project, 'tools/rmt-language'); fs.mkdirSync(tools, {recursive:true});
  for (const file of ['classic-compiler.js', 'rmtx-compiler.js'])
    fs.writeFileSync(path.join(tools, file), 'globalThis.__xtendUntrustedCompilerLoaded = true; throw Error("untrusted compiler loaded");');
  delete globalThis.__xtendUntrustedCompilerLoaded;
  const common = {orchestration:'strict', kernel:'off', hydration:'off', validation:'off', transitions:'off'};
  const classic = maraca.createMaracaBuildPlan({...common, sourceText:'state count type number initial 0', virtualSourcePath:'safe.rmt'}, {rootDir:project, inspectToolchain:false});
  assert.equal(classic.ok, true, JSON.stringify(classic.diagnostics));
  const native = maraca.createMaracaBuildPlan({...common, sourceText:'invalid declarative input', virtualSourcePath:'safe.rmtx', rmtxSyntaxVersion:'5.0.0'}, {rootDir:project, inspectToolchain:false});
  assert.equal(native.ok, false); assert.equal(globalThis.__xtendUntrustedCompilerLoaded, undefined);
});

async function connectionMetadata(configured) {
  const secret = 'existing-secret-token-'.repeat(3);
  const env = {...process.env}; delete env.XTEND_MCP_HTTP_TOKEN;
  if (configured) env.XTEND_MCP_HTTP_TOKEN = secret;
  const child = spawn(process.execPath, ['products/xtend-mcp/bin/xtend-mcp.mjs', 'http', '--port', '0'], {cwd:root, env, stdio:['ignore','pipe','pipe']});
  let stdout = '', stderr = '';
  child.stdout.on('data', data => {stdout += data;});
  const metadata = new Promise((resolve, reject) => {
    child.stderr.on('data', data => {
      stderr += data;
      for (const line of stderr.split('\n')) {
        try { const parsed = JSON.parse(line); if (parsed.schema === 'xtend.mcp.connection.v1') resolve(parsed); } catch {}
      }
    });
    child.once('error', reject);
    child.once('exit', code => reject(new Error(`CLI exited before metadata: ${code}: ${stderr}`)));
  });
  const timer = setTimeout(() => child.kill('SIGKILL'), 15000);
  try { return {value:await metadata, stdout, stderr, secret}; }
  finally {clearTimeout(timer); if (child.exitCode === null) { child.kill('SIGTERM'); await once(child, 'exit'); }}
}
test('MCP CLI never logs a configured credential and still hands off a fresh token', async () => {
  const existing = await connectionMetadata(true);
  assert.equal(Object.hasOwn(existing.value, 'bearerToken'), false);
  assert.equal(existing.value.ephemeralToken, false);
  assert.equal((existing.stdout + existing.stderr).includes(existing.secret), false);
  const fresh = await connectionMetadata(false);
  assert.equal(fresh.value.ephemeralToken, true); assert.match(fresh.value.bearerToken, /^[\w-]{43}$/);
});
