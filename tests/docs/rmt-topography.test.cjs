'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const zlib = require('node:zlib');
const test = require('node:test');
const lab = require('../../xtend-builder/generators/rmt-kernel-lab');
const topography = require('../../scripts/generate_rmt_topography.cjs');

const rootDir = path.resolve(__dirname, '../..');
const locales = ['docs/de/rmt-kernel-topography-map.md', 'docs/en/rmt-kernel-topography-map.md'];
const sha256 = value => createHash('sha256').update(value).digest('hex');
const clone = value => JSON.parse(JSON.stringify(value));
const freshSnapshot = () => lab.createRmtKernelSourceSnapshot({ rootDir });
function manifestBytes(snapshot) {
  snapshot.sources[lab.SOURCE_MANIFEST_PATH] = `${JSON.stringify(snapshot.manifest, null, 2)}\n`;
  return snapshot;
}
function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-topography-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  for (const file of locales) {
    fs.mkdirSync(path.dirname(path.join(directory, file)), { recursive: true });
    fs.copyFileSync(path.join(rootDir, file), path.join(directory, file));
  }
  return directory;
}
function inventory(markdown) {
  const { BLOCK_START, BLOCK_END } = topography;
  assert.equal(markdown.split(BLOCK_START).length, 2, 'Exactly one generated inventory begins.');
  assert.equal(markdown.split(BLOCK_END).length, 2, 'Exactly one generated inventory ends.');
  return markdown.split(BLOCK_START)[1].split(BLOCK_END)[0];
}
function withoutInventory(markdown) {
  const start = markdown.indexOf(topography.BLOCK_START);
  if (start < 0) return markdown.trim();
  const end = markdown.indexOf(topography.BLOCK_END, start) + topography.BLOCK_END.length;
  return `${markdown.slice(0, start)}${markdown.slice(end)}`.trim();
}
function outputBytes(directory) {
  return Object.fromEntries([topography.TOPOGRAPHY_PATH, ...locales]
    .map(file => [file, fs.readFileSync(path.join(directory, file), 'utf8')]));
}

test('checked-in JSON and both localized inventories match the current validated sources', () => {
  const result = topography.generateRmtTopography({ rootDir, check: true });
  assert.equal(result.ok, true, JSON.stringify(result.outputs.filter(output => output.changed)));
  assert.equal(result.changedCount, 0);
});

test('topography reports canonical kernel bytes and the real sorted module graph without environmental data', () => {
  const snapshot = freshSnapshot();
  const result = topography.createRmtTopography({ snapshot });
  assert.equal(result.schema, 'xtend.rmt.topography.v1');
  assert.equal(result.version, snapshot.versionInfo.version);
  assert.match(result.inputGraphSha256, /^[a-f0-9]{64}$/);
  assert.equal(result.kernel.source.path, snapshot.manifest.microkernel.sourcePath);
  assert.equal(result.kernel.types.path, snapshot.manifest.microkernel.typesPath);
  for (const artifact of [result.kernel.source, result.kernel.types]) {
    const bytes = Buffer.from(snapshot.sources[artifact.path], 'utf8');
    assert.equal(artifact.sha256, sha256(bytes));
    assert.equal(artifact.rawBytes, bytes.length);
    assert.equal(artifact.gzipBytes, zlib.gzipSync(bytes, { level: 9 }).length);
    assert.deepEqual(artifact.actualImports, [], 'The dependency-free kernel owns no service or tooling import.');
  }
  const expectedIds = snapshot.manifest.modules.map(entry => entry.id).sort();
  assert.deepEqual(result.modules.map(entry => entry.id), expectedIds);
  for (const entry of result.modules) {
    const manifestEntry = snapshot.manifest.modules.find(candidate => candidate.id === entry.id);
    assert.equal(entry.path, manifestEntry.sourcePath);
    assert.equal(entry.layer, manifestEntry.layer);
    assert.equal(entry.mvcRole, manifestEntry.mvcRole);
    assert.deepEqual(entry.targets, [...manifestEntry.targets].sort());
    assert.deepEqual(entry.declaredDeps, [...(manifestEntry.dependsOn || [])].sort());
    assert.equal(entry.sha256, sha256(snapshot.sources[entry.path]));
    assert.equal(entry.rawBytes, Buffer.byteLength(snapshot.sources[entry.path]));
  }
  assert.equal(JSON.stringify(result).includes(rootDir), false, 'Artifacts cannot contain an absolute workspace path.');
  assert.doesNotMatch(JSON.stringify(result), /"(?:generatedAt|timestamp|updatedAt)"/);
});

test('default generation is read-only and both localized inventories are identical and idempotent', (t) => {
  const directory = fixture(t);
  const snapshot = freshSnapshot();
  const originals = Object.fromEntries(locales.map(file => [file, fs.readFileSync(path.join(directory, file), 'utf8')]));
  const plan = topography.generateRmtTopography({ rootDir: directory, snapshot });
  assert.ok(plan.changedCount > 0);
  assert.equal(fs.existsSync(path.join(directory, topography.TOPOGRAPHY_PATH)), false, 'Writing requires explicit write:true.');
  for (const file of locales) assert.equal(fs.readFileSync(path.join(directory, file), 'utf8'), originals[file]);

  assert.equal(topography.generateRmtTopography({ rootDir: directory, snapshot, write: true }).ok, true);
  const first = outputBytes(directory);
  assert.equal(inventory(first[locales[0]]), inventory(first[locales[1]]));
  for (const file of locales) assert.equal(withoutInventory(first[file]), withoutInventory(originals[file]), 'Localized explanatory prose remains intact.');
  const written = JSON.parse(first[topography.TOPOGRAPHY_PATH]);
  assert.deepEqual(written, topography.createRmtTopography({ snapshot }));
  const block = inventory(first[locales[0]]);
  assert.ok(block.includes('[Full hashes and graph data](../generated/rmt-topography.json)'), 'The compact table links its complete machine-readable graph.');
  assert.match(written.inputGraphSha256, /^[a-f0-9]{64}$/);
  assert.ok(block.includes(written.inputGraphSha256), 'The displayed graph identity is complete.');
  for (const entry of written.modules) {
    assert.match(entry.sha256, /^[a-f0-9]{64}$/, `${entry.id} retains its complete hash in JSON.`);
    const row = block.split('\n').find(line => line.startsWith(`| \`${entry.id}\` |`));
    assert.ok(row, `The localized inventory includes ${entry.id}.`);
    const cells = row.split(/(?<!\\)\|/).slice(1, -1).map(value => value.trim());
    assert.equal(cells.length, 9, 'Module hashes stay in the linked JSON rather than an extra table column.');
    assert.equal(cells[1], entry.layer, 'Layer names remain readable plain literals.');
    assert.equal(cells[2], entry.mvcRole, 'MVC roles remain readable plain literals.');
    assert.equal(cells[3], `\`${entry.path}\``, 'Canonical source paths remain recognizable code references.');
    assert.deepEqual(cells[4] === '—' ? [] : cells[4].split(', '), entry.targets, 'Every target remains a plain literal.');
    for (const dependency of entry.declaredDeps) assert.ok(cells[5].includes(`\`${dependency}\``), `${entry.id} retains declared dependency ${dependency}.`);
    for (const edge of entry.actualImports) assert.ok(cells[6].includes(`\`${edge.specifier}\``), `${entry.id} retains actual import ${edge.specifier}.`);
  }
  const second = topography.generateRmtTopography({ rootDir: directory, snapshot, write: true });
  assert.equal(second.ok, true);
  assert.equal(second.changedCount, 0);
  assert.deepEqual(outputBytes(directory), first, 'A second write is byte-for-byte identical.');
  assert.equal(topography.generateRmtTopography({ rootDir: directory, snapshot, check: true }).ok, true);
});

test('source, architectural layer and target changes invalidate the generated inventory', (t) => {
  const directory = fixture(t);
  const baseline = freshSnapshot();
  topography.generateRmtTopography({ rootDir: directory, snapshot: baseline, write: true });
  const original = outputBytes(directory);
  const originalGraph = JSON.parse(original[topography.TOPOGRAPHY_PATH]).inputGraphSha256;
  for (const mutation of ['source', 'layer', 'targets']) {
    const snapshot = clone(baseline);
    const entry = snapshot.manifest.modules.find(candidate => candidate.id === 'rmt-motion-policy-runtime');
    assert.ok(entry, 'A real standalone composition provides a valid mutation fixture.');
    if (mutation === 'source') snapshot.sources[entry.sourcePath] += '\n// Topography must bind these changed canonical bytes.\n';
    if (mutation === 'layer') entry.layer = 'compatibility';
    if (mutation === 'targets') entry.targets = ['standalone', 'maraca'];
    manifestBytes(snapshot);
    const result = topography.generateRmtTopography({ rootDir: directory, snapshot, check: true });
    assert.equal(result.ok, false, `${mutation} drift must fail a check.`);
    assert.ok(result.changedCount > 0, mutation);
    assert.notEqual(result.topography.inputGraphSha256, originalGraph, mutation);
    assert.deepEqual(outputBytes(directory), original, 'A drift check never repairs outputs silently.');
  }
});

test('a stale generated inventory in either locale fails check and is repaired only by write', (t) => {
  const directory = fixture(t);
  const snapshot = freshSnapshot();
  topography.generateRmtTopography({ rootDir: directory, snapshot, write: true });
  const original = outputBytes(directory);
  const target = locales[1];
  const corrupt = original[target].replace(topography.BLOCK_START, `${topography.BLOCK_START}\nStale inventory row.`);
  fs.writeFileSync(path.join(directory, target), corrupt);
  const result = topography.generateRmtTopography({ rootDir: directory, snapshot, check: true });
  assert.equal(result.ok, false);
  assert.deepEqual(result.outputs.filter(output => output.changed).map(output => output.path), [target]);
  assert.equal(fs.readFileSync(path.join(directory, target), 'utf8'), corrupt);
  assert.equal(topography.generateRmtTopography({ rootDir: directory, snapshot, write: true }).ok, true);
  assert.deepEqual(outputBytes(directory), original);
});

test('invalid architecture and missing actual imports block generation before any output is written', (t) => {
  const directory = fixture(t);
  const baseline = freshSnapshot();
  topography.generateRmtTopography({ rootDir: directory, snapshot: baseline, write: true });
  const original = outputBytes(directory);
  for (const mutation of ['invalid-layer', 'missing-import', 'kernel-service-import']) {
    const snapshot = clone(baseline);
    const entry = snapshot.manifest.modules.find(candidate => candidate.id === 'rmt-motion-policy-runtime');
    if (mutation === 'invalid-layer') entry.layer = 'invalid-layer';
    if (mutation === 'missing-import') snapshot.sources[entry.sourcePath] += "\nimport './__missing_topography_input__.js';\n";
    if (mutation === 'kernel-service-import') snapshot.sources[snapshot.manifest.microkernel.sourcePath] += "\nimport '../../xtendrmt/rmt-motion-policy-runtime.js';\n";
    manifestBytes(snapshot);
    assert.throws(() => topography.createRmtTopography({ snapshot }), error => typeof error.code === 'string', mutation);
    assert.throws(() => topography.generateRmtTopography({ rootDir: directory, snapshot, write: true }), error => typeof error.code === 'string', mutation);
    assert.deepEqual(outputBytes(directory), original, 'Invalid source state cannot replace any accepted artifact.');
  }
});
