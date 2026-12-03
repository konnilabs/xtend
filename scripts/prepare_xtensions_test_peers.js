#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');

const ownedInstallations = new Set();
process.once('exit', () => {
  for (const cleanup of ownedInstallations) { try { cleanup(); } catch {} }
});

function regularBytes(file) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('Test peer metadata must be regular files.');
  const descriptor = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const opened = fs.fstatSync(descriptor);
    if (!opened.isFile() || opened.dev !== stat.dev || opened.ino !== stat.ino) throw new Error('Test peer metadata identity changed.');
    return fs.readFileSync(descriptor);
  } finally { fs.closeSync(descriptor); }
}
function outsideRepository(directory, repository) {
  if (directory === repository || directory.startsWith(repository + path.sep)) throw new Error('XTENSIONS_TEST_PEERS must be outside the repository/workspaces.');
}

function npmCommand(args, options) {
  // Match the repository's normal Windows shim invocation; no shell on POSIX.
  const result = process.platform === 'win32'
    ? spawnSync(process.env.ComSpec || process.env.COMSPEC || 'cmd.exe', ['/d', '/s', '/c', 'npm.cmd', ...args], options)
    : spawnSync('npm', args, options);
  if (result.error || result.status !== 0) throw result.error || new Error(`npm ${args.join(' ')} failed (${result.status})\n${result.stderr}\n${result.stdout}`);
  return result.stdout;
}
function prepareXTensionsTestPeers({ rootDir = path.resolve(__dirname, '..'), executeNpm = npmCommand,
  temporaryDirectory = os.tmpdir(), env = process.env } = {}) {
  const source = path.join(rootDir, 'tests/xtensions/runtime-peers');
  const manifest = fs.readFileSync(path.join(source, 'package.json'));
  const lock = fs.readFileSync(path.join(source, 'package-lock.json'));
  const fingerprint = createHash('sha256').update(manifest).update(lock).digest('hex');
  const repo = fs.realpathSync(rootDir);
  if (env.XTENSIONS_TEST_PEERS) {
    // An explicit installation can identify the intended committed fixture, but
    // its marker, package versions and executable bytes are not integrity proof.
    // Never execute or overwrite it; install independently from the trusted lock.
    const explicit = path.resolve(env.XTENSIONS_TEST_PEERS);
    outsideRepository(explicit, repo);
    let unchanged = false;
    try {
      const directory = fs.lstatSync(explicit);
      if (!directory.isDirectory() || directory.isSymbolicLink()) throw new Error('Explicit peer installation must be a regular directory.');
      outsideRepository(fs.realpathSync(explicit), repo);
      unchanged = regularBytes(path.join(explicit, 'package.json')).equals(manifest)
        && regularBytes(path.join(explicit, 'package-lock.json')).equals(lock);
    } catch (error) {
      if (/outside the repository/.test(error.message)) throw error;
    }
    if (!unchanged) throw new Error('Explicit peer installation must contain the committed test-only manifest and lock.');
  }
  const parent = fs.realpathSync(temporaryDirectory);
  outsideRepository(parent, repo);
  const parentIdentity = fs.statSync(parent);
  if (!parentIdentity.isDirectory() || process.platform !== 'win32' && (parentIdentity.mode & 0o022) && !(parentIdentity.mode & 0o1000)) throw new Error('Test peers require a protected temporary parent directory.');
  const peerRoot = fs.mkdtempSync(path.join(parent, 'xtend-runtime-peers-'));
  const identity = fs.lstatSync(peerRoot);
  let removed = false;
  function cleanup() {
    if (removed) return;
    let stat;
    try { stat = fs.lstatSync(peerRoot); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (stat && (!stat.isDirectory() || stat.isSymbolicLink() || stat.dev !== identity.dev || stat.ino !== identity.ino)) throw new Error('Owned test peer directory identity changed; refusing cleanup.');
    if (stat) fs.rmSync(peerRoot, { recursive: true, force: true });
    removed = true; ownedInstallations.delete(cleanup);
  }
  try {
    fs.chmodSync(peerRoot, 0o700);
    if (!identity.isDirectory() || typeof process.getuid === 'function' && identity.uid !== process.getuid()) throw new Error('Test peers require a private process-owned directory.');
    ownedInstallations.add(cleanup);
    fs.writeFileSync(path.join(peerRoot,'package.json'),manifest);
    fs.writeFileSync(path.join(peerRoot,'package-lock.json'),lock);
    executeNpm(['ci','--prefix',peerRoot,'--ignore-scripts','--no-audit','--fund=false'], { cwd: peerRoot, env, encoding:'utf8', timeout:180000, maxBuffer:16*1024*1024 });
    const installed = fs.lstatSync(peerRoot);
    if (!installed.isDirectory() || installed.isSymbolicLink() || installed.dev !== identity.dev || installed.ino !== identity.ino
        || process.platform !== 'win32' && (installed.uid !== identity.uid || installed.mode & 0o077)) throw new Error('Private test peer installation identity or permissions changed.');
    if (!regularBytes(path.join(peerRoot, 'package.json')).equals(manifest)
        || !regularBytes(path.join(peerRoot, 'package-lock.json')).equals(lock)) throw new Error('Committed test peer metadata changed during installation.');
    const pkg = JSON.parse(manifest);
    for (const [name,version] of Object.entries(pkg.dependencies)) {
      // Do not require package-controlled export paths during metadata checks.
      const actual = JSON.parse(regularBytes(path.join(peerRoot, 'node_modules', name, 'package.json'))).version;
      if (actual !== version) throw new Error(`Isolated test peer ${name}: expected ${version}, got ${actual}`);
    }
    return { peerRoot, fingerprint, versions:pkg.dependencies, cleanup };
  } catch (error) {
    cleanup(); throw error;
  }
}
if (require.main === module) {
  try { console.log(JSON.stringify(prepareXTensionsTestPeers(),null,2)); }
  catch (error) { console.error(error); process.exitCode=1; }
}
module.exports = { prepareXTensionsTestPeers, npmCommand };
