'use strict';
// Only the pinned CI editor receives a temporary user-namespace attachment.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { isDeepStrictEqual: same } = require('node:util');
const { profileText, present } = require('../experiment_browser_apparmor.cjs');
const { LANES } = require('./rmtx-release-contract.cjs');
const policyFiles = ['/proc/sys/kernel/apparmor_restrict_unprivileged_userns', '/proc/sys/kernel/unprivileged_userns_clone', '/proc/sys/user/max_user_namespaces', '/sys/module/apparmor/parameters/enabled'];
const root = path.resolve(__dirname, '../..');
function hostPolicy() { return Object.fromEntries(policyFiles.map(file => [file, fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : null])); }
function context(env = process.env) {
  if (env.GITHUB_ACTIONS !== 'true' || env.GITHUB_JOB !== 'rmtx-release-acceptance' || env.GITHUB_REPOSITORY !== 'konnilabs/xtend' || !/^[1-9]\d*$/u.test(env.GITHUB_RUN_ID || '') || !/^[1-9]\d*$/u.test(env.GITHUB_RUN_ATTEMPT || '') || !LANES.some(lane => lane.id === env.XTEND_CI_LANE)) throw Error('Exact dedicated RMTX CI job/run/attempt/lane required for editor namespace admission.');
  if (!env.RUNNER_TEMP || fs.realpathSync(env.RUNNER_TEMP) !== env.RUNNER_TEMP) throw Error('Real dedicated runner temporary directory required.');
  const binary = path.join(env.RUNNER_TEMP, 'rmtx-editor/VSCode-linux-x64/code');
  const profile = 'xtend-userns-' + crypto.createHash('sha256').update([env.GITHUB_REPOSITORY, env.GITHUB_RUN_ID, env.GITHUB_RUN_ATTEMPT, env.XTEND_CI_LANE, 'rmtx-editor'].join(':')).digest('hex').slice(0, 32);
  const value = { binary, profile }; profileText(value); return value;
}
const sudo = (command, args, input) => execFileSync('/usr/bin/sudo', ['-n', command, ...args], { input, encoding: 'utf8', timeout: 15000, maxBuffer: 1024 * 1024 });
const loaded = () => sudo('/usr/bin/cat', ['/sys/kernel/security/apparmor/profiles']);
function remove(value, text) {
  if (present(loaded(), value.profile)) sudo('/usr/sbin/apparmor_parser', ['--remove', '--skip-cache'], text);
  if (present(loaded(), value.profile)) throw Error('Temporary editor namespace profile remains loaded.');
}
function withEditorSandbox(binary, run) {
  if (typeof run !== 'function') throw Error('An actual editor execution is required.');
  const before = hostPolicy();
  if (process.platform !== 'linux' || process.env.GITHUB_ACTIONS !== 'true' || before[policyFiles[0]] !== '1') return { value: run(), lifecycle: { schema: 'xtend.rmtx.editor-sandbox.v1', mode: 'existing-host-policy', hostPolicy: before } };
  const value = context(), text = profileText(value);
  if (binary !== value.binary || typeof process.getuid !== 'function' || process.getuid() <= 0 || process.geteuid() !== process.getuid() || !LANES.some(lane => process.version === 'v' + lane.node)) throw Error('Pinned editor and original unprivileged release-lane process required.');
  require('../prepare_rmtx_editor_toolchain.cjs').inspect(binary);
  if (before[policyFiles[1]] !== '1' || Number(before[policyFiles[2]]) <= 0 || before[policyFiles[3]] !== 'Y' || present(loaded(), value.profile)) throw Error('Unexpected namespace policy or pre-existing editor profile.');
  execFileSync('/usr/sbin/apparmor_parser', ['--skip-kernel-load', '--skip-cache'], { input: text, timeout: 15000 });
  const file = path.join(root, '.xtend-test-results/rmtx-release/editor-sandbox.json'); fs.mkdirSync(path.dirname(file), { recursive: true });
  const record = { schema: 'xtend.rmtx.editor-sandbox.v1', mode: 'dedicated-pinned-ci-editor', profile: value.profile, attachment: value.binary, profileSha256: crypto.createHash('sha256').update(text).digest('hex'), policyBefore: before, startedAt: new Date().toISOString(), status: 'failed', removed: false };
  fs.writeFileSync(file, JSON.stringify(record, null, 2) + '\n');
  try {
    sudo('/usr/sbin/apparmor_parser', ['--add', '--skip-cache'], text);
    if (!present(loaded(), value.profile)) throw Error('Editor namespace admission was not observed.');
    const result = run(); record.status = 'passed'; return { value: result, lifecycle: record };
  } finally {
    remove(value, text); record.removed = true; record.policyAfter = hostPolicy(); record.completedAt = new Date().toISOString();
    fs.writeFileSync(file, JSON.stringify(record, null, 2) + '\n');
    if (!same(before, record.policyAfter)) throw Error('Host namespace/AppArmor policy changed during editor execution.');
  }
}
function cleanup() {
  const value = context(), text = profileText(value);
  const recordFile = path.join(root, '.xtend-test-results/rmtx-release/editor-sandbox.json');
  if (!fs.existsSync(recordFile) && hostPolicy()[policyFiles[0]] !== '1') return { schema: 'xtend.rmtx.editor-sandbox-cleanup.v1', profile: value.profile, attachmentNotRequired: true };
  remove(value, text);
  if (fs.existsSync(recordFile)) {
    const record = JSON.parse(fs.readFileSync(recordFile)); if (!same(record.policyBefore, hostPolicy())) throw Error('Editor cleanup detected changed host namespace policy.');
  }
  return { schema: 'xtend.rmtx.editor-sandbox-cleanup.v1', profile: value.profile, removed: true };
}
if (require.main === module) {
  try { if (process.argv.length !== 3 || process.argv[2] !== '--cleanup') throw Error('Only the dedicated --cleanup command is available.'); console.log(JSON.stringify(cleanup())); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { context, hostPolicy, withEditorSandbox, cleanup };
