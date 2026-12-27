const { spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

function runAdaptiveMotionPolicySuite(options = {}) {
  const rootDir = options.rootDir || path.resolve(__dirname, '../..');
  const run = spawnSync(process.execPath, ['--test', '--test-isolation=none', '--test-reporter=tap', 'tests/motion/adaptive_motion_policy.test.mjs',
    'tests/motion/animation_engine.test.mjs', 'tests/motion/motion_scene.test.mjs', 'tests/motion/scroll_source.test.mjs',
    'tests/motion/maraca_host.test.mjs', 'tests/motion/scene_plan.test.mjs', 'tests/motion/scene_presets.test.mjs'], {
    cwd: rootDir, encoding: 'utf8', timeout: 30000
  });
  const output = `${run.stdout || ''}${run.stderr || ''}`;
  const passes = [...output.matchAll(/^ok \d+ - (.+)$/gm)].map(match => match[1]);
  const runtimePassed = run.status === 0 && passes.length > 0;
  // Sibling workspace declarations import the root package. npm does not link
  // the root package into its own node_modules; derive the test resolver from
  // the actual export maps rather than relying on a machine-local symlink.
  const paths = {
    '@ccslabs/xtend-motion/scene-plan': [path.resolve(rootDir, 'xtend-motion/scene-plan.d.ts')],
    '@ccslabs/xtend-animation-engine': [path.resolve(rootDir, 'xtend-animation-engine/index.d.ts')],
    '@ccslabs/xtend-motion': [path.resolve(rootDir, 'xtend-motion/index.d.ts')]
  };
  for (const [file, name, directory] of [['package.json', '@ccslabs/xtend', rootDir],
    ['xtendrmt/package.json', '@ccslabs/xtend-rmt', path.join(rootDir, 'xtendrmt')]]) {
    const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, file), 'utf8'));
    for (const [key, entry] of Object.entries(manifest.exports)) {
      const target = typeof entry === 'string' ? entry : entry.types || entry.node?.types;
      if (target) paths[name + (key === '.' ? '' : key.slice(1))] = [path.resolve(directory, target)];
    }
  }
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-motion-types-'));
  let types;
  try {
    const config = path.join(temp, 'tsconfig.json');
    fs.writeFileSync(config, JSON.stringify({ compilerOptions: { noEmit: true, strict: true,
      target: 'es2023', module: 'nodenext', moduleResolution: 'nodenext', baseUrl: rootDir, paths,
      typeRoots: [path.join(rootDir, 'node_modules/@types')] }, files: [path.join(rootDir, 'tests/motion/motion-policy-consumer.mts')] }));
    types = spawnSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', config], {
      cwd: rootDir, encoding: 'utf8', timeout: 30000
    });
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
  if (types.status === 0) passes.push('Root/scoped exports, injected performance port and read-only consumer types compile');
  const failures = [];
  if (!runtimePassed) failures.push(run.error?.message || output || 'Motion tests did not execute.');
  if (types.status !== 0) failures.push(types.error?.message || `${types.stdout || ''}${types.stderr || ''}`);
  return { ok: failures.length === 0, passes, failures };
}
module.exports = { runAdaptiveMotionPolicySuite };
