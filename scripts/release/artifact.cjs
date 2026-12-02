'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const tar = require('tar');
const { isDeepStrictEqual } = require('node:util');
const { check, readJson, relativePath, loadInventory } = require('./inventory.cjs');
const { selectRelease } = require('./selection.cjs');
const { verifyBuildCommands, verifyEnvelopePhase, buildCanaryIntegrity } = require('./contracts.cjs');
const { PROFILE, ARTIFACT, coreContract } = require('./profile.cjs');
const sealedArtifacts = new WeakMap();
const preflightArtifacts = new WeakMap();
const digest = bytes => `sha512-${crypto.createHash('sha512').update(bytes).digest('base64')}`;
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const objectDigest = value => digest(JSON.stringify(canonical(value)));
const metadata = manifest => structuredClone(manifest);
function artifactFile(directory, file) {
  relativePath(file);
  const root = fs.realpathSync(directory), target = path.join(root, file);
  check(fs.lstatSync(target).isFile() && fs.realpathSync(target) === target, `Artifact must be a regular contained file: ${file}`);
  return target;
}
async function inspectTarball(file) {
  const files = [], names = new Set();
  let manifestBytes;
  let total = 0;
  await tar.list({ file, strict: true, async onEntry(entry) {
    check(entry.path.startsWith('package/'), `Archive path outside package/: ${entry.path}`);
    const name = entry.path.slice(8).replace(/\/$/, '');
    if (!name && entry.type === 'Directory') return;
    relativePath(name);
    check(!name.split('/').some(part => ['.git', '.npmrc', 'node_modules'].includes(part)), `Forbidden archive file: ${name}`);
    check(['File', 'Directory'].includes(entry.type), `Archive links/special files forbidden: ${name}`);
    if (entry.type === 'Directory') return;
    check(!names.has(name), `Duplicate archive file: ${name}`);
    names.add(name);
    check(Number.isSafeInteger(entry.size) && entry.size >= 0, `Invalid archive file size: ${name}`);
    total += entry.size;
    check(files.length < 50000 && total <= 512 * 1024 * 1024, 'Archive exceeds inspection budget');
    const manifestChunks = name === 'package.json' ? [] : null;
    if (manifestChunks) check(entry.size <= 4 * 1024 * 1024, 'Oversized package.json');
    const hash = crypto.createHash('sha512');
    let bytesRead = 0;
    for await (const chunk of entry.body) {
      bytesRead += chunk.length;
      check(bytesRead <= entry.size, `Archive file size mismatch: ${name}`);
      hash.update(chunk);
      if (manifestChunks) manifestChunks.push(Buffer.from(chunk));
    }
    check(bytesRead === entry.size, `Archive file size mismatch: ${name}`);
    files.push({ path: name, size: entry.size, integrity: `sha512-${hash.digest('base64')}` });
    if (manifestChunks) manifestBytes = Buffer.concat(manifestChunks);
  } });
  check(manifestBytes, 'Archive package.json missing');
  return { manifest: JSON.parse(manifestBytes.toString('utf8')), files: files.sort((a, b) => a.path.localeCompare(b.path)) };
}
function checkEntrypoints(manifest, files) {
  const names = new Set(files.map(entry => entry.path));
  function target(value) {
    if (value === null) return;
    if (Array.isArray(value)) { value.forEach(target); return; }
    if (value && typeof value === 'object') { Object.values(value).forEach(target); return; }
    check(typeof value === 'string', 'Invalid entrypoint');
    const file = value.replace(/^\.\//, '');
    if (file.includes('*')) {
      const pattern = new RegExp(`^${file.split('*').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.+')}\u0024`);
      check([...names].some(name => pattern.test(name)), `Missing wildcard entrypoint: ${file}`);
    } else { relativePath(file); check(names.has(file), `Missing export/bin/type/file: ${file}`); }
  }
  for (const key of ['exports', 'bin', 'main', 'module', 'types', 'typings']) if (manifest[key]) target(manifest[key]);
  check(names.has('package.json') && names.has('README.md'), `Required package metadata/files missing: ${manifest.name}`);
}
function releaseSetIntegrity(manifest) {
  return objectDigest({ profile: manifest.profile, sourceSha: manifest.sourceSha, toolchain: manifest.toolchain, edges: manifest.edges,
    selection: manifest.selection, registryDependencies: manifest.registryDependencies,
    ...(manifest.candidateBinding ? { candidateBinding: manifest.candidateBinding } : {}),
    packages: manifest.packages.map(({ name, version, group, file, size, integrity }) => ({ name, version, group, file, size, integrity })) });
}
async function verifyArtifact({ directory, manifestIntegrity, sourceSha, rootDir, requireCanary = true, selection: requestedSelection, phase, now }) {
  check(typeof directory === 'string' && directory.length > 0, 'Artifact directory required');
  check(/^sha512-[A-Za-z0-9+/]{86}==$/.test(manifestIntegrity || ''), 'Reviewed external manifest SHA-512 required');
  check(/^[a-f0-9]{40}$/.test(sourceSha || ''), 'Expected full source SHA required');
  const manifestBytes = fs.readFileSync(artifactFile(directory, 'release-manifest.json'));
  check(digest(manifestBytes) === manifestIntegrity, 'Manifest integrity mismatch');
  const manifest = JSON.parse(manifestBytes);
  if (phase === undefined) phase = Object.hasOwn(manifest, 'sealedAt') || Object.hasOwn(manifest, 'coreEvidence') ? 'sealed' : 'prepared';
  coreContract(manifest, ARTIFACT);
  check(manifest.sourceSha === sourceSha, 'Artifact source mismatch');
  const inventory = loadInventory(rootDir);
  const scope = selectRelease(inventory, manifest.selection);
  const production = verifyEnvelopePhase(manifest, { phase, requireCanary, packageCount: inventory.packages.length, now });
  if (production) check(isDeepStrictEqual(manifest.selection, scope.selection), 'Production release selection must be normalized');
  if (requestedSelection !== undefined) check(isDeepStrictEqual(scope.selection, selectRelease(inventory, requestedSelection).selection),
    'Requested release selection differs from immutable artifact');
  const mcpSelected = scope.order.includes('@ccslabs/xtend-mcp');
  const root = readJson(path.join(rootDir, 'package.json'));
  const toolchain = { node: fs.readFileSync(path.join(rootDir, '.nvmrc'), 'utf8').trim(), npm: root.packageManager.replace(/^npm@/, '') };
  check(isDeepStrictEqual(manifest.toolchain, toolchain), 'Artifact toolchain differs from committed pins');
  check(manifest.buildEvidence?.file && manifest.buildEvidence?.integrity, 'Explicit build evidence required');
  const buildBytes = fs.readFileSync(artifactFile(directory, manifest.buildEvidence.file));
  check(digest(buildBytes) === manifest.buildEvidence.integrity, 'Build evidence integrity mismatch');
  const buildEvidence = JSON.parse(buildBytes);
  check(buildEvidence.schema === 'xtend.release.build.v1' && buildEvidence.sourceSha === sourceSha &&
    isDeepStrictEqual(buildEvidence.toolchain, toolchain) && (!mcpSelected || buildEvidence.mcpKnowledgeGenerated === true &&
    buildEvidence.mcpKnowledgeChecked === true), 'Explicit MCP knowledge generation/check must precede packing');
  if (production) verifyBuildCommands(buildEvidence, { mcpSelected });
  check(Array.isArray(manifest.packages) && manifest.packages.length === scope.order.length, 'Artifact package set incomplete');
  const registryDependencies = Object.hasOwn(manifest, 'registryDependencies') ? manifest.registryDependencies : [];
  check(Array.isArray(registryDependencies) && registryDependencies.length === scope.registryDependencyNames.length &&
    new Set(registryDependencies.map(entry => entry.name)).size === registryDependencies.length,
    'Registry dependency closure incomplete/duplicate');
  for (const entry of registryDependencies) {
    const expected = inventory.packages.find(item => item.name === entry.name);
    check(expected && scope.registryDependencyNames.includes(entry.name) && entry.version === expected.version && entry.group === expected.group &&
      /^sha512-[A-Za-z0-9+/]{86}==$/.test(entry.integrity || '') && /^[a-f0-9]{40}$/.test(entry.sourceSha || '') &&
      Object.keys(entry).every(key => ['name', 'version', 'group', 'integrity', 'sourceSha'].includes(key)),
      `Invalid pinned registry dependency: ${entry.name}`);
  }
  check(isDeepStrictEqual(canonical(manifest.edges), canonical(inventory.edges)), 'Artifact dependency edges mismatch');
  const names = new Set(), tarballs = new Set(), inspected = [];
  for (const entry of manifest.packages) {
    const expected = inventory.packages.find(item => item.name === entry.name);
    check(expected && scope.order.includes(entry.name) && !names.has(entry.name), `Unexpected/duplicate artifact package: ${entry.name}`); names.add(entry.name);
    check(entry.version === expected.version && entry.group === expected.group, `Artifact version/group mismatch: ${entry.name}`);
    check(typeof entry.file === 'string' && entry.file.endsWith('.tgz') && !tarballs.has(entry.file), 'Duplicate/invalid tarball path'); tarballs.add(entry.file);
    const file = artifactFile(directory, entry.file), bytes = fs.readFileSync(file);
    check(bytes.length === entry.size && digest(bytes) === entry.integrity, `Tarball size/integrity mismatch: ${entry.name}`);
    if (production) check(/^[a-f0-9]{64}$/.test(entry.sha256 || '') && crypto.createHash('sha256').update(bytes).digest('hex') === entry.sha256,
      `Production tarball SHA256 mismatch: ${entry.name}`);
    const content = await inspectTarball(file);
    check(isDeepStrictEqual(canonical(metadata(content.manifest)), canonical(metadata(expected.manifest))), `Packed metadata differs from source: ${entry.name}`);
    check(isDeepStrictEqual(content.files, entry.files), `Packed file inventory mismatch: ${entry.name}`);
    checkEntrypoints(content.manifest, content.files);
    inspected.push({ ...entry, absoluteFile: file });
  }
  const tarballSetIntegrity = releaseSetIntegrity(manifest);
  if (requireCanary) {
    check(manifest.canary?.file && manifest.canary?.integrity, 'Bound canary evidence required');
    const bytes = fs.readFileSync(artifactFile(directory, manifest.canary.file));
    check(digest(bytes) === manifest.canary.integrity, 'Canary evidence integrity mismatch');
    const evidence = JSON.parse(bytes);
    coreContract(evidence, 'xtend.release.canary.v2');
    check(evidence.schema === 'xtend.release.canary.v2' && evidence.profile === PROFILE && !Object.hasOwn(evidence,'demoSha') && evidence.sourceSha === sourceSha && evidence.ok === true &&
      evidence.tarballSetIntegrity === tarballSetIntegrity && isDeepStrictEqual(evidence.toolchain, toolchain), 'Canary source/toolchain/tarball binding mismatch');
    check(evidence.buildEvidenceIntegrity === buildCanaryIntegrity(buildEvidence), 'Canary compact-build digest differs from the raw-SRI-verified build object');
    check(evidence.packages?.length === inspected.length && new Set(evidence.packages.map(item => item.name)).size === inspected.length,
      'Canary package set incomplete/duplicate');
    for (const entry of inspected) {
      const result = evidence.packages.find(item => item.name === entry.name);
      check(result && result.integrity === entry.integrity && result.consumerInstall === true && result.entrypoints === true &&
        result.types === true && result.bin === true && result.files === true, `Incomplete canary: ${entry.name}`);
    }
    check(isDeepStrictEqual(canonical(evidence.registryDependencies ?? []), canonical(registryDependencies.map(entry => ({ ...entry, consumerInstall: true })))),
      'Canary registry dependency identity/integrity binding mismatch');
    check((!mcpSelected || evidence.mcpKnowledgeGenerated === true && evidence.mcpKnowledgeChecked === true) && evidence.runtimeImports === true,
      'MCP knowledge build/check and actual consumer runtime evidence required');
  }
  const artifact = { manifest, manifestIntegrity, sourceSha, toolchain, tarballSetIntegrity, packages: inspected,
    ...scope, registryDependencies, inventory, buildEvidence };
  if (production) await require('./candidates.cjs').verifyCandidateBinding(artifact, { directory, rootDir, requireCoreEvidence: phase === 'sealed', now });
  if (production && requireCanary && ['prepared', 'sealed'].includes(phase))
    preflightArtifacts.set(artifact, { directory, rootDir, manifestIntegrity, sourceSha, phase, requireCanary });
  if (phase === 'sealed') sealedArtifacts.set(artifact, { directory, rootDir, manifestIntegrity, sourceSha });
  return artifact;
}
async function assertPreflightArtifact(artifact) {
  const binding = preflightArtifacts.get(artifact);
  check(binding, 'Preflight requires verified prepared-plus-canary or sealed production bytes');
  const checked = await verifyArtifact(binding);
  check(isDeepStrictEqual(artifact, checked), 'Preflight artifact changed since byte verification');
  return { ...binding };
}
async function assertSealedArtifact(artifact) {
  require('../scan_schema_inventory').assertCandidateInitialAuthorityRetiredForRelease();
  const binding = sealedArtifacts.get(artifact);
  check(binding, 'Actual publishing requires a fully verified sealed production artifact');
  for (const version of new Set(artifact.packages.map(entry => entry.version)))
    require('./feature-scope.cjs').assertReleaseFeatureReadiness(binding.rootDir, { version, sourceSha: binding.sourceSha });
  const checked = await verifyArtifact({ ...binding, phase: 'sealed' });
  for (const key of ['manifest', 'manifestIntegrity', 'sourceSha', 'toolchain', 'tarballSetIntegrity', 'packages', 'order', 'registryDependencies', 'inventory'])
    check(isDeepStrictEqual(artifact[key], checked[key]), `Verified sealed artifact changed: ${key}`);
  return binding;
}
module.exports = { digest, objectDigest, releaseSetIntegrity, artifactFile, metadata, inspectTarball, checkEntrypoints, verifyArtifact, assertSealedArtifact, assertPreflightArtifact };
