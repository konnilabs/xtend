'use strict';
const releasePackageCount = require('../../scripts/release/inventory.json').packages.length;
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const tar = require('tar');
const { packedFixture, write } = require('./fixtures.cjs');
const { digest, inspectTarball, checkEntrypoints } = require('../../scripts/release/artifact.cjs');
const { runConsumers } = require('../../scripts/release/consumer.cjs');
const { resolveNpmCli } = require('../../scripts/release/toolchain.cjs');

test('historical and current verifiers share the streamed reader for an actual npm pack', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-actual-packed-stream-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const project = path.join(directory, 'project');
  fs.mkdirSync(project);
  const manifest = { name: 'xtend-packed-stream-fixture', version: '1.0.0', files: ['empty.txt', 'payload.bin'] };
  write(path.join(project, 'package.json'), manifest);
  fs.writeFileSync(path.join(project, 'README.md'), 'Streaming fixture\n');
  fs.writeFileSync(path.join(project, 'empty.txt'), '');
  fs.writeFileSync(path.join(project, 'payload.bin'), Buffer.alloc(128 * 1024 + 17, 0x7f));
  const npm = resolveNpmCli({ explicit: process.env.XTEND_RELEASE_TEST_NPM_CLI });
  const [packed] = JSON.parse(execFileSync(process.execPath,
    [npm, 'pack', '--ignore-scripts', '--offline', '--json', '--pack-destination', directory],
    { cwd: project, encoding: 'utf8', timeout: 30000 }));

  const historical = require('./legacy-runtime.cjs').load('scripts/release/artifact.cjs');
  assert.equal(historical.inspectTarball, inspectTarball);
  const inspected = await historical.inspectTarball(path.join(directory, packed.filename));
  assert.deepEqual(inspected.manifest, manifest);
  assert.deepEqual(inspected.files, ['empty.txt', 'package.json', 'payload.bin', 'README.md']
    .sort((a, b) => a.localeCompare(b)).map(name => {
      const bytes = fs.readFileSync(path.join(project, name));
      return { path: name, size: bytes.length, integrity: digest(bytes) };
    }));
});

test('streamed inspection rejects empty, missing, truncated, duplicate and forbidden archive entries', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-archive-admission-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const manifestPath = 'package/package.json', payloadPath = 'package/payload.bin';
  fs.mkdirSync(path.join(directory, 'package'));
  write(path.join(directory, manifestPath), { name: 'xtend-admission-fixture', version: '1.0.0' });
  const payload = Buffer.alloc(16 * 1024, 0xab);
  fs.writeFileSync(path.join(directory, payloadPath), payload);
  fs.writeFileSync(path.join(directory, 'package/.npmrc'), 'fixture\n');
  fs.writeFileSync(path.join(directory, 'outside.txt'), 'fixture\n');
  const file = path.join(directory, 'fixture.tar');

  fs.writeFileSync(file, Buffer.alloc(1024));
  await assert.rejects(inspectTarball(file), /TAR_BAD_ARCHIVE: Unrecognized archive format/);
  await tar.c({ cwd: directory, file }, [payloadPath]);
  await assert.rejects(inspectTarball(file), /Archive package\.json missing/);
  await tar.c({ cwd: directory, file }, [manifestPath, payloadPath]);
  const payloadOffset = fs.readFileSync(file).indexOf(payload);
  assert.ok(payloadOffset > 0);
  fs.truncateSync(file, payloadOffset + 1024);
  await assert.rejects(inspectTarball(file), /truncat|size mismatch/iu);
  await tar.c({ cwd: directory, file }, [manifestPath, payloadPath, payloadPath]);
  await assert.rejects(inspectTarball(file), /Duplicate archive file: payload\.bin/);
  await tar.c({ cwd: directory, file }, [manifestPath, 'package/.npmrc']);
  await assert.rejects(inspectTarball(file), /Forbidden archive file: \.npmrc/);
  await tar.c({ cwd: directory, file }, [manifestPath, 'outside.txt']);
  await assert.rejects(inspectTarball(file), /Archive path outside package\//);
});

test('complete-inventory real fixture .tgz files verify size/SHA-512, source, toolchain, edges, files and bound canary', async t => {
  const f = await packedFixture(t); assert.equal(f.artifact.packages.length, releasePackageCount);
  assert.ok(f.artifact.packages.every(p => p.files.every(file => file.integrity.startsWith('sha512-'))));
  const result = await runConsumers({ artifact: f.artifact, rootDir: f.rootDir });
  assert.equal(result.mode, 'dry-run'); assert.equal(result.packages.length, releasePackageCount);
});
for (const mutation of ['tarball-bytes', 'manifest-bytes', 'size', 'version', 'source', 'toolchain', 'edges', 'omitted', 'duplicate', 'files', 'metadata', 'build-evidence', 'canary-bytes', 'canary-binding', 'canary-incomplete', 'canary-runtime', 'canary-mcp', 'symlink']) {
  test(`artifact rejects ${mutation}`, async t => {
    const f = await packedFixture(t), m = f.manifest, originalHash = f.integrity();
    if (mutation === 'tarball-bytes') fs.appendFileSync(path.join(f.artifactDir, m.packages[0].file), 'tamper');
    if (mutation === 'manifest-bytes') fs.appendFileSync(path.join(f.artifactDir, 'release-manifest.json'), ' ');
    if (mutation === 'size') m.packages[0].size++;
    if (mutation === 'version') m.packages[0].version = '1.0.0';
    if (mutation === 'source') m.sourceSha = 'b'.repeat(40);
    if (mutation === 'toolchain') m.toolchain.npm = '11.21.0';
    if (mutation === 'edges') m.edges[0].hard = !m.edges[0].hard;
    if (mutation === 'omitted') m.packages.pop();
    if (mutation === 'duplicate') m.packages[1] = m.packages[0];
    if (mutation === 'files') m.packages[0].files.pop();
    if (mutation === 'metadata') f.mutate('xtendrmt', p => { p.main = './missing.cjs'; });
    if (mutation === 'build-evidence') fs.appendFileSync(path.join(f.artifactDir, 'build.json'), 'tamper');
    if (mutation === 'canary-bytes') fs.appendFileSync(path.join(f.artifactDir, 'canary.json'), ' ');
    if (mutation.startsWith('canary-') && mutation !== 'canary-bytes') {
      if (mutation === 'canary-binding') f.canary.tarballSetIntegrity = digest('other');
      if (mutation === 'canary-incomplete') f.canary.packages[0].types = false;
      if (mutation === 'canary-runtime') f.canary.runtimeImports = false;
      if (mutation === 'canary-mcp') f.canary.mcpKnowledgeGenerated = false;
      write(path.join(f.artifactDir, 'canary.json'), f.canary);
      m.canary.integrity = digest(fs.readFileSync(path.join(f.artifactDir, 'canary.json')));
    }
    if (mutation === 'symlink') {
      const old = path.join(f.artifactDir, m.packages[0].file), outside = path.join(f.directory, 'outside.tgz');
      fs.renameSync(old, outside); fs.symlinkSync(outside, old);
    }
    if (mutation !== 'manifest-bytes') f.reseal();
    await assert.rejects(f.verify(mutation === 'manifest-bytes' ? { manifestIntegrity: originalHash } : {}));
  });
}
test('archive links are rejected without extraction', async t => {
  const f = await packedFixture(t), dir = path.join(f.directory, 'malicious'); fs.mkdirSync(path.join(dir, 'package'), { recursive: true });
  fs.symlinkSync('/etc/passwd', path.join(dir, 'package/link'));
  const file = path.join(f.directory, 'link.tgz'); await tar.c({ cwd: dir, file, gzip: true }, ['package']);
  await assert.rejects(inspectTarball(file), /links\/special/);
});
test('missing export, wildcard, bin and declaration targets fail', () => {
  const files = [{ path: 'package.json' }, { path: 'README.md' }];
  for (const manifest of [{ exports: './missing.js' }, { exports: { './x/*': './x/*.js' } }, { bin: { cli: './missing' } }, { types: './missing.d.ts' }])
    assert.throws(() => checkEntrypoints(manifest, files), /Missing/);
});
test('real clean consumer installs every registered miniature tarball offline, imports them and compiles declarations', async t => {
  const prepared = await require('./core-fixture.cjs').preparedFixture(t);
  const f = {...prepared.f, artifact:await prepared.verify()};
  fs.symlinkSync(path.join(__dirname, '../../node_modules'), path.join(f.rootDir, 'node_modules'), 'dir');
  const script = path.join(f.rootDir, 'products/xtend-mcp/scripts/build-knowledge.mjs');
  fs.mkdirSync(path.dirname(script), { recursive: true }); fs.writeFileSync(script, '// Fixture knowledge check exits successfully.\n');
  const npmCli = process.env.XTEND_RELEASE_TEST_NPM_CLI || process.env.npm_execpath;
  assert.ok(npmCli, 'Run via npm run test:release-safety:unit or set XTEND_RELEASE_TEST_NPM_CLI to the pinned npm CLI');
  const report = await runConsumers({ artifact: f.artifact, rootDir: f.rootDir, npmCli,
    outputFile: path.join(f.directory, 'consumer-report.json'), executeCanary: true, offline: true });
  assert.equal(report.ok, true); assert.equal(report.runtimeImports, true); assert.equal(report.packages.length, releasePackageCount);
  assert.ok(report.packages.every(entry => entry.types && entry.files));
});
for (const group of ['mcp', 'material']) {
  test(`partial ${group} artifact binds selection and older-source registry closure without Core tarballs`, async t => {
    const f = await packedFixture(t, { selection: { groups: [group] } });
    assert.equal(f.artifact.packages.length, group === 'mcp' ? 1 : 2);
    assert.ok(f.artifact.registryDependencies.every(entry => entry.sourceSha !== f.sourceSha));
    assert.equal((await f.verify({ selection: { groups: [group] } })).inventory.packages.length, releasePackageCount);
    await assert.rejects(f.verify({ selection: { groups: ['core'] } }), /selection differs/);
    assert.equal((await runConsumers({ artifact: f.artifact, rootDir: f.rootDir })).registryDependencies.length, group === 'mcp' ? 4 : 1);
  });
}
for (const problem of ['missing', 'extra', 'duplicate', 'version', 'integrity', 'source', 'canary', 'selection']) {
  test(`partial artifact rejects registry closure ${problem}`, async t => {
    const f = await packedFixture(t, { selection: { groups: ['mcp'] } });
    const deps = f.manifest.registryDependencies;
    if (problem === 'missing') deps.pop();
    if (problem === 'extra') deps.push({ name: '@ccslabs/xtend-cli' });
    if (problem === 'duplicate') deps[1] = deps[0];
    if (problem === 'version') deps[0].version = '2.0.0';
    if (problem === 'integrity') deps[0].integrity = 'bad';
    if (problem === 'source') deps[0].sourceSha = 'short';
    if (problem === 'selection') f.manifest.selection.packages.push('@ccslabs/xtend-cli');
    if (problem === 'canary') {
      f.canary.registryDependencies.pop(); write(path.join(f.artifactDir, 'canary.json'), f.canary);
      f.manifest.canary.integrity = digest(fs.readFileSync(path.join(f.artifactDir, 'canary.json')));
    }
    f.reseal(); await assert.rejects(f.verify());
  });
}
test('Material-only build/canary need no unrelated MCP evidence; MCP-only still requires it', async t => {
  for (const group of ['material', 'mcp']) {
    const f = await packedFixture(t, { selection: { groups: [group] } });
    const build = JSON.parse(fs.readFileSync(path.join(f.artifactDir, 'build.json')));
    build.mcpKnowledgeGenerated = false; build.mcpKnowledgeChecked = false;
    write(path.join(f.artifactDir, 'build.json'), build);
    f.manifest.buildEvidence.integrity = digest(fs.readFileSync(path.join(f.artifactDir, 'build.json')));
    f.canary.mcpKnowledgeGenerated = false; f.canary.mcpKnowledgeChecked = false;
    f.canary.buildEvidenceIntegrity = digest(JSON.stringify(build));
    write(path.join(f.artifactDir, 'canary.json'), f.canary);
    f.manifest.canary.integrity = digest(fs.readFileSync(path.join(f.artifactDir, 'canary.json'))); f.reseal();
    if (group === 'material') assert.equal((await f.verify()).packages.length, 2);
    else await assert.rejects(f.verify(), /MCP knowledge/);
  }
});
