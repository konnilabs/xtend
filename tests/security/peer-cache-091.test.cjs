'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createRequire } = require('node:module');
const { spawnSync } = require('node:child_process');
const { prepareXTensionsTestPeers } = require('../../scripts/prepare_xtensions_test_peers');

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-peer-security-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const rootDir = path.join(directory, 'repo'), source = path.join(rootDir, 'tests/xtensions/runtime-peers');
  fs.mkdirSync(source, { recursive: true });
  const manifest = Buffer.from(JSON.stringify({ private: true, dependencies: { 'fixture-peer': '1.0.0' } }));
  const lock = Buffer.from(JSON.stringify({ lockfileVersion: 3, packages: { '': { dependencies: { 'fixture-peer': '1.0.0' } } } }));
  fs.writeFileSync(path.join(source, 'package.json'), manifest);
  fs.writeFileSync(path.join(source, 'package-lock.json'), lock);
  const fingerprint = createHash('sha256').update(manifest).update(lock).digest('hex');
  const install = destination => {
    fs.mkdirSync(destination, { recursive: true });
    fs.writeFileSync(path.join(destination, 'package.json'), manifest);
    fs.writeFileSync(path.join(destination, 'package-lock.json'), lock);
    const pkg = path.join(destination, 'node_modules/fixture-peer');
    fs.mkdirSync(pkg, { recursive: true });
    fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ name: 'fixture-peer', version: '1.0.0', main: 'index.js' }));
    fs.writeFileSync(path.join(pkg, 'index.js'), 'module.exports = "trusted install";');
    return pkg;
  };
  const calls = [];
  const executeNpm = (args, options) => {
    calls.push({ args, options });
    assert.deepEqual(args, ['ci', '--prefix', options.cwd, '--ignore-scripts', '--no-audit', '--fund=false']);
    assert(fs.readFileSync(path.join(options.cwd, 'package-lock.json')).equals(lock));
    assert(!fs.existsSync(path.join(options.cwd, 'node_modules')), 'Fresh npm ci cannot consume a preexisting install');
    install(options.cwd);
  };
  return { directory, rootDir, manifest, lock, fingerprint, install, calls,
    options: { rootDir, executeNpm, temporaryDirectory: directory, env: {} } };
}

test('prepopulated deterministic cache and a forged ready marker never provide executable peers', t => {
  const f = fixture(t), old = path.join(f.directory, `xtend-runtime-peers-${f.fingerprint.slice(0, 16)}`);
  const pkg = f.install(old);
  fs.writeFileSync(path.join(pkg, 'index.js'), 'throw new Error("attacker cache executed");');
  fs.writeFileSync(path.join(old, '.xtend-peers-ready.json'), JSON.stringify({ fingerprint: f.fingerprint, node: process.version }));
  const first = prepareXTensionsTestPeers(f.options), second = prepareXTensionsTestPeers(f.options);
  t.after(first.cleanup); t.after(second.cleanup);
  assert.notEqual(first.peerRoot, old); assert.notEqual(first.peerRoot, second.peerRoot);
  assert.equal(f.calls.length, 2);
  assert.equal(createRequire(path.join(first.peerRoot, 'package.json'))('fixture-peer'), 'trusted install');
  assert.match(fs.readFileSync(path.join(pkg, 'index.js'), 'utf8'), /attacker cache/);
  if (process.platform !== 'win32') assert.equal(fs.statSync(first.peerRoot).mode & 0o777, 0o700);
});

test('an explicit version-correct malicious installation is left untouched and replaced by fresh locked bytes', t => {
  const f = fixture(t), explicit = path.join(f.directory, 'explicit'), pkg = f.install(explicit);
  fs.writeFileSync(path.join(pkg, 'index.js'), 'throw new Error("explicit attacker executed");');
  const before = fs.readFileSync(path.join(pkg, 'index.js'));
  const result = prepareXTensionsTestPeers({ ...f.options, env: { XTENSIONS_TEST_PEERS: explicit } });
  t.after(result.cleanup);
  assert.notEqual(result.peerRoot, explicit); assert.equal(f.calls.length, 1);
  assert(fs.readFileSync(path.join(pkg, 'index.js')).equals(before));
  assert.equal(createRequire(path.join(result.peerRoot, 'package.json'))('fixture-peer'), 'trusted install');
});

test('foreign locks, repository destinations and symlink metadata fail before npm or modification', t => {
  const f = fixture(t), explicit = path.join(f.directory, 'explicit');
  fs.mkdirSync(explicit);
  assert.throws(() => prepareXTensionsTestPeers({ ...f.options, env: { XTENSIONS_TEST_PEERS: f.rootDir } }), /outside the repository/);
  assert.throws(() => prepareXTensionsTestPeers({ ...f.options, env: { XTENSIONS_TEST_PEERS: explicit } }), /committed test-only manifest and lock/);
  assert.deepEqual(fs.readdirSync(explicit), []);
  f.install(explicit);
  const metadata = path.join(explicit, 'package-lock.json'); fs.unlinkSync(metadata);
  fs.symlinkSync(path.join(f.rootDir, 'tests/xtensions/runtime-peers/package-lock.json'), metadata);
  assert.throws(() => prepareXTensionsTestPeers({ ...f.options, env: { XTENSIONS_TEST_PEERS: explicit } }), /committed test-only manifest and lock/);
  const linked = path.join(f.directory, 'linked'); fs.symlinkSync(explicit, linked, 'dir');
  assert.throws(() => prepareXTensionsTestPeers({ ...f.options, env: { XTENSIONS_TEST_PEERS: linked } }), /committed test-only manifest and lock/);
  assert.equal(f.calls.length, 0);
});

test('failed installs are removed and cannot become a reusable cache', t => {
  const f = fixture(t); let destination;
  assert.throws(() => prepareXTensionsTestPeers({ ...f.options, executeNpm(args, options) {
    destination = options.cwd; f.install(destination); throw new Error('npm lock integrity rejected');
  } }), /npm lock integrity rejected/);
  assert.equal(fs.existsSync(destination), false);
  const result = prepareXTensionsTestPeers(f.options); result.cleanup(); result.cleanup();
  assert.equal(fs.existsSync(result.peerRoot), false);
});

test('a writable non-sticky temporary parent cannot permit directory substitution', { skip: process.platform === 'win32' }, t => {
  const f = fixture(t), temporaryDirectory = path.join(f.directory, 'unsafe-parent');
  fs.mkdirSync(temporaryDirectory); fs.chmodSync(temporaryDirectory, 0o777);
  assert.throws(() => prepareXTensionsTestPeers({ ...f.options, temporaryDirectory }), /protected temporary parent/);
  assert.equal(f.calls.length, 0); assert.deepEqual(fs.readdirSync(temporaryDirectory), []);
});

test('unexpectedly widened installation permissions fail closed and remove the install', { skip: process.platform === 'win32' }, t => {
  const f = fixture(t); let destination;
  assert.throws(() => prepareXTensionsTestPeers({ ...f.options, executeNpm(args, options) {
    destination = options.cwd; f.install(destination); fs.chmodSync(destination, 0o755);
  } }), /identity or permissions changed/);
  assert.equal(fs.existsSync(destination), false);
});

test('package-controlled metadata exports never execute during post-install verification', t => {
  const f = fixture(t);
  const result = prepareXTensionsTestPeers({ ...f.options, executeNpm(args, options) {
    const pkg = f.install(options.cwd);
    fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ name: 'fixture-peer', version: '1.0.0', exports: { './package.json': './index.js' } }));
    fs.writeFileSync(path.join(pkg, 'index.js'), 'throw new Error("metadata require executed");');
  } });
  t.after(result.cleanup);
  assert.equal(result.versions['fixture-peer'], '1.0.0');
});

test('process exit removes only its private installation', t => {
  const f = fixture(t), helper = require.resolve('../../scripts/prepare_xtensions_test_peers');
  const script = `const fs=require('node:fs'),path=require('node:path');
    const result=require(process.argv[1]).prepareXTensionsTestPeers({rootDir:process.argv[2],temporaryDirectory:process.argv[3],env:{},executeNpm(args,options){
      const pkg=path.join(options.cwd,'node_modules/fixture-peer');fs.mkdirSync(pkg,{recursive:true});fs.writeFileSync(path.join(pkg,'package.json'),JSON.stringify({version:'1.0.0'}));
    }});console.log(result.peerRoot);`;
  const result = spawnSync(process.execPath, ['-e', script, helper, f.rootDir, f.directory], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.existsSync(result.stdout.trim()), false);
  assert(fs.existsSync(f.rootDir));
});
