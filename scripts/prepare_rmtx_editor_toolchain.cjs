'use strict';
// Dedicated CI toolchain. No system install and no active VS Code host changes.
const fs = require('node:fs'), path = require('node:path');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const POLICY = Object.freeze({ schema: 'xtend.rmtx.editor-toolchain-policy.v1', version: '1.146.0', commit: '69047191fc427f2f92828279aae1d90d8eeda7ab', linuxX64BinarySha256: '47f63c7657e829cf08ddc44065186dff56bdb254455dcbd310a39a964f7b33dd' });
const MAX_ARCHIVE_BYTES = 416 * 1024 * 1024;
// Microsoft Linux x64 archive for POLICY.commit.
const ARCHIVE_BYTES = 409004073;
const ARCHIVE_SHA256 = 'cbdb7bde3d358c7297cf1d9d6adc16dfb1d0179501fb2c152df48593e39e3600';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function inspect(binary) {
  const real = fs.realpathSync(binary), directory = path.dirname(real);
  const app = [path.join(directory, 'resources/app'), path.join(directory, '../resources/app')].find(candidate => fs.existsSync(path.join(candidate, 'product.json')));
  if (!app) throw Error('Actual VS Code resources/app is required.');
  const pkg = JSON.parse(fs.readFileSync(path.join(app, 'package.json'))), product = JSON.parse(fs.readFileSync(path.join(app, 'product.json')));
  if (pkg.version !== POLICY.version || product.commit !== POLICY.commit || product.quality !== 'stable') throw Error('VS Code version/commit/quality differs from the pinned semantic-host policy.');
  const executable = path.resolve(app, '../..', process.platform === 'win32' ? 'Code.exe' : 'code');
  const binarySha256 = hash(fs.readFileSync(executable));
  if (process.platform === 'linux' && process.arch === 'x64' && binarySha256 !== POLICY.linuxX64BinarySha256) throw Error('Pinned Linux x64 VS Code executable identity differs.');
  return { schema: 'xtend.rmtx.editor-toolchain.v1', version: pkg.version, commit: product.commit, quality: product.quality, binary: executable, binarySha256, appRoot: app };
}
async function prepare(destination) {
  if (process.platform !== 'linux' || process.arch !== 'x64') throw Error('Dedicated CI provisioning supports only Linux x64; other hosts must provide the pinned installation.');
  if (!destination || !path.isAbsolute(destination) || /[\r\n]/u.test(destination) || fs.existsSync(destination)) throw Error('A fresh absolute external toolchain directory is required.');
  const repo = fs.realpathSync(path.resolve(__dirname, '..')), parent = fs.realpathSync(path.dirname(destination));
  if (parent === repo || parent.startsWith(repo + path.sep)) throw Error('Editor toolchain must be outside the checkout.');
  fs.mkdirSync(destination);
  try {
    const archive = path.join(destination, 'vscode.tar.gz');
    const response = await fetch(`https://update.code.visualstudio.com/commit:${POLICY.commit}/linux-x64/stable`, { signal: AbortSignal.timeout(180000) });
    if (!response.ok || !response.body) throw Error(`Pinned VS Code download failed (${response.status}).`);
    const declaredLength = response.headers.get('content-length');
    if (declaredLength !== null && (!/^\d+$/u.test(declaredLength) || Number(declaredLength) !== ARCHIVE_BYTES)) {
      await response.body.cancel();
      throw Error('Pinned VS Code archive Content-Length differs.');
    }

    let total = 0;
    const archiveHash = createHash('sha256');
    const countAndHash = new Transform({
      transform(chunk, _encoding, callback) {
        total += chunk.length;
        if (total > MAX_ARCHIVE_BYTES) return callback(Error('VS Code archive exceeds its bound.'));
        archiveHash.update(chunk);
        callback(null, chunk);
      }
    });
    await pipeline(response.body, countAndHash, fs.createWriteStream(archive, { flags: 'wx' }));
    if (total !== ARCHIVE_BYTES) throw Error('Pinned VS Code archive byte count differs.');
    const archiveSha256 = archiveHash.digest('hex');
    if (archiveSha256 !== ARCHIVE_SHA256) throw Error('Pinned VS Code archive checksum differs.');

    const listing = spawnSync('tar', ['-tzf', archive], { encoding: 'utf8', timeout: 30000, maxBuffer: 8 * 1024 * 1024 });
    if (listing.error || listing.status !== 0) throw listing.error || Error('Pinned editor archive cannot be inspected.');
    const entries = listing.stdout.trim().split('\n');
    if (!entries.length || entries.some(name => !name.startsWith('VSCode-linux-x64/') || name.includes('\\') || name.split('/').some(part => part === '..'))) throw Error('Unexpected or escaping editor archive path.');
    const extraction = spawnSync('tar', ['-xzf', archive, '--no-same-owner', '--no-same-permissions', '-C', destination], { encoding: 'utf8', timeout: 60000 });
    if (extraction.error || extraction.status !== 0) throw extraction.error || Error('Pinned editor extraction failed.');
    const toolchain = inspect(path.join(destination, 'VSCode-linux-x64/code'));
    const result = { ...toolchain, archiveSha256, archiveBytes: total };
    fs.writeFileSync(path.join(destination, 'toolchain.json'), JSON.stringify(result, null, 2) + '\n');
    if (process.env.GITHUB_ENV) fs.appendFileSync(process.env.GITHUB_ENV, `XTEND_VSCODE_BINARY=${result.binary}\nXTEND_VSCODE_APP_ROOT=${result.appRoot}\n`);
    return result;
  } catch (error) {
    fs.rmSync(destination, { recursive: true, force: true });
    throw error;
  }
}
if (require.main === module) prepare(process.argv[2]).then(value => console.log(JSON.stringify(value, null, 2))).catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { POLICY, inspect, prepare };
