'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { isBuiltin } = require('node:module');
const { createHash } = require('node:crypto');
const { gzipSync } = require('node:zlib');
const lab = require('../xtend-builder/generators/rmt-kernel-lab');

const TOPOGRAPHY_PATH = 'docs/generated/rmt-topography.json';
const LOCALE_PATHS = Object.freeze(['docs/de/rmt-kernel-topography-map.md', 'docs/en/rmt-kernel-topography-map.md']);
const BLOCK_START = '<!-- BEGIN GENERATED RMT TOPOGRAPHY -->';
const BLOCK_END = '<!-- END GENERATED RMT TOPOGRAPHY -->';
const sha256 = value => createHash('sha256').update(value).digest('hex');
const compare = (left, right) => left < right ? -1 : left > right ? 1 : 0;
const sorted = values => [...new Set(values || [])].sort();
const stable = value => Array.isArray(value) ? value.map(stable)
  : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;

function blocked(code, message, diagnostics = []) {
  const error = new Error(message);
  error.code = code;
  error.diagnostics = diagnostics;
  throw error;
}

function relativePath(file) {
  if (typeof file !== 'string' || path.posix.isAbsolute(file) || file.includes('\\') || /^[A-Za-z]:/.test(file)) {
    blocked('rmt.topography.path_invalid', `Topography input must be a repository-relative POSIX path: ${file}`);
  }
  const normalized = path.posix.normalize(file);
  if (normalized === '..' || normalized.startsWith('../')) blocked('rmt.topography.path_invalid', `Topography input escapes the repository: ${file}`);
  return normalized;
}

/** Use KernelLab's captured bytes, validated MVC/layer graph and canonical package version. */
function createRmtTopography(options = {}) {
  const snapshot = options.snapshot || lab.createRmtKernelSourceSnapshot({ rootDir: options.rootDir });
  const validation = lab.validateKernelSourceSnapshot(snapshot);
  if (!validation.ok) blocked('rmt.topography.snapshot_invalid', 'KernelLab rejected the source snapshot.', validation.diagnostics);
  const sourceRoot = path.resolve(snapshot.rootDir);
  const realSourceRoot = fs.realpathSync(sourceRoot);
  const inputSources = new Map(Object.entries(snapshot.sources).map(([file, source]) => [relativePath(file), source]));
  const sourceOwners = new Map(snapshot.manifest.modules.map(entry => [relativePath(entry.sourcePath), entry.id]));
  const policy = snapshot.manifest.microkernel;
  const kernelSource = relativePath(policy.sourcePath);
  const kernelTypes = relativePath(policy.typesPath);
  const kernelPackagePath = relativePath(policy.packagePath);
  const kernelPackage = JSON.parse(inputSources.get(kernelPackagePath));
  const version = validation.microkernelReport.kernelVersion;
  if (kernelSource !== validation.microkernelReport.sourcePath || kernelTypes !== validation.microkernelReport.typesPath) {
    blocked('rmt.topography.kernel_source_mismatch', 'The source manifest and validated kernel report disagree on canonical inputs.');
  }
  sourceOwners.set(kernelSource, kernelPackage.name);
  sourceOwners.set(kernelTypes, kernelPackage.name);

  function readInput(file) {
    file = relativePath(file);
    if (inputSources.has(file)) return inputSources.get(file);
    const absolute = path.resolve(sourceRoot, file);
    if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) return null;
    const real = fs.realpathSync(absolute);
    if (!real.startsWith(realSourceRoot + path.sep)) blocked('rmt.topography.import_escape', `Import escapes the repository: ${file}`);
    const source = fs.readFileSync(absolute, 'utf8');
    inputSources.set(file, source);
    return source;
  }

  function localImport(from, specifier, kind) {
    const base = relativePath(path.posix.join(path.posix.dirname(from), specifier));
    const candidates = [base];
    if (!path.posix.extname(base)) candidates.push(...['.js', '.mjs', '.cjs', '.ts', '.d.ts'].map(ext => base + ext), path.posix.join(base, 'index.js'));
    if (kind === 'type-import' && base.endsWith('.js')) candidates.push(base.slice(0, -3) + '.d.ts');
    for (const candidate of candidates) if (readInput(candidate) !== null) return candidate;
    blocked('rmt.topography.import_missing', `Missing ${kind} ${specifier} from ${from}.`);
  }

  function declaredExternal(from, specifier) {
    const packageName = specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0];
    let directory = path.posix.dirname(from);
    while (true) {
      const file = directory === '.' ? 'package.json' : `${directory}/package.json`;
      const source = readInput(file);
      if (source !== null) {
        const manifest = JSON.parse(source);
        const declared = ['dependencies', 'peerDependencies', 'optionalDependencies', 'devDependencies']
          .some(field => Object.hasOwn(manifest[field] || {}, packageName));
        if (declared || manifest.name === packageName) return;
        // A source package's declared boundary owns its imports; do not borrow root devDependencies.
        blocked('rmt.topography.import_undeclared', `Undeclared package import ${specifier} from ${from}.`);
      }
      if (directory === '.') break;
      directory = path.posix.dirname(directory);
    }
    blocked('rmt.topography.import_undeclared', `Unresolved package import ${specifier} from ${from}.`);
  }

  function actualImports(from, edges) {
    return edges.map(edge => {
      const specifier = edge.specifier;
      if (!specifier) blocked('rmt.topography.import_computed', `Computed ${edge.kind} cannot be inventoried in ${from}.`);
      let resolvedPath = null;
      if (specifier.startsWith('.')) resolvedPath = localImport(from, specifier, edge.kind);
      else if (specifier === kernelPackage.name) resolvedPath = edge.kind === 'type-import' ? kernelTypes : kernelSource;
      else if (!isBuiltin(specifier)) declaredExternal(from, specifier);
      return { specifier, kind: edge.kind, resolvedPath,
        moduleId: resolvedPath ? sourceOwners.get(resolvedPath) || null : null };
    }).sort((left, right) => compare(JSON.stringify(left), JSON.stringify(right)));
  }

  function describeSource(file, edges) {
    const source = readInput(file);
    if (source === null) blocked('rmt.topography.source_missing', `Missing canonical source ${file}.`);
    return { path: file, sha256: sha256(source), rawBytes: Buffer.byteLength(source),
      gzipBytes: gzipSync(Buffer.from(source), { level: 9 }).byteLength,
      actualImports: actualImports(file, edges) };
  }

  const modules = snapshot.manifest.modules.map(entry => {
    const file = relativePath(entry.sourcePath);
    const details = describeSource(file, validation.layerReport.edges.filter(edge => edge.sourcePath === file));
    return { id: entry.id, path: file, layer: entry.layer, mvcRole: entry.mvcRole,
      targets: sorted(entry.targets), declaredDeps: sorted(entry.dependsOn),
      actualImports: details.actualImports, rawBytes: details.rawBytes, gzipBytes: details.gzipBytes, sha256: details.sha256 };
  }).sort((left, right) => compare(left.id, right.id));
  const kernel = { package: { path: kernelPackagePath, name: kernelPackage.name,
    version: kernelPackage.version, sha256: sha256(inputSources.get(kernelPackagePath)) },
    source: describeSource(kernelSource, lab.parseRmtKernelSource(readInput(kernelSource), kernelSource).imports),
    types: describeSource(kernelTypes, lab.parseRmtKernelSource(readInput(kernelTypes), kernelTypes).imports) };
  const inputs = [...inputSources].sort(([left], [right]) => compare(left, right))
    .map(([file, source]) => ({ path: file, sha256: sha256(source) }));
  const inputGraphSha256 = sha256(JSON.stringify(stable({ manifest: snapshot.manifest, inputs,
    version, modules, kernel })));
  return { schema: 'xtend.rmt.topography.v1', version,
    sourceManifest: lab.SOURCE_MANIFEST_PATH, inputGraphSha256, kernel, modules, inputs };
}

const cell = value => String(value).replace(/\|/g, '&#124;').replace(/[\r\n]/g, ' ');
const code = value => '`' + cell(value).replace(/`/g, '&#96;') + '`';
const plain = value => cell(value).replace(/([\\`*_{}\[\]<>])/g, '\\$1');
function renderInventoryBlock(topography) {
  const lines = [BLOCK_START, '<!-- Generated by scripts/generate_rmt_topography.cjs --write; do not edit this block. -->',
    '', '## Source inventory (generated)', '', `Version: ${code(topography.version)} · Input graph SHA-256: ${code(topography.inputGraphSha256)}`, '',
    '[Full hashes and graph data](../generated/rmt-topography.json)', '',
    '| Kernel input | Path | Raw bytes | Gzip bytes |', '| --- | --- | ---: | ---: |'];
  for (const kind of ['source', 'types']) {
    const input = topography.kernel[kind];
    lines.push(`| ${kind} | ${code(input.path)} | ${input.rawBytes} | ${input.gzipBytes} |`);
  }
  lines.push('', '| Module | Layer | MVC role | Source | Targets | Declared dependencies | AST imports | Raw bytes | Gzip bytes |',
    '| --- | --- | --- | --- | --- | --- | --- | ---: | ---: |');
  for (const entry of topography.modules) {
    lines.push(`| ${code(entry.id)} | ${plain(entry.layer)} | ${plain(entry.mvcRole)} | ${code(entry.path)} | ${entry.targets.map(plain).join(', ') || '—'} | ${entry.declaredDeps.map(code).join(', ') || '—'} | ${entry.actualImports.map(edge => code(edge.specifier)).join(', ') || '—'} | ${entry.rawBytes} | ${entry.gzipBytes} |`);
  }
  lines.push('', BLOCK_END);
  return lines.join('\n');
}

function updateInventory(source, block, file) {
  const starts = source.split(BLOCK_START).length - 1;
  const ends = source.split(BLOCK_END).length - 1;
  if (!starts && !ends) return source.replace(/\s*$/, '') + '\n\n' + block + '\n';
  if (starts !== 1 || ends !== 1 || source.indexOf(BLOCK_START) > source.indexOf(BLOCK_END)) {
    blocked('rmt.topography.marker_invalid', `Topography inventory markers are malformed in ${file}.`);
  }
  return source.slice(0, source.indexOf(BLOCK_START)) + block
    + source.slice(source.indexOf(BLOCK_END) + BLOCK_END.length);
}

function generateRmtTopography(options = {}) {
  if (options.write && options.check) blocked('rmt.topography.mode_invalid', 'Choose either --write or --check.');
  const rootDir = path.resolve(options.rootDir || options.snapshot?.rootDir || path.join(__dirname, '..'));
  const topography = createRmtTopography(options.snapshot ? { snapshot: options.snapshot } : { rootDir });
  const block = renderInventoryBlock(topography);
  const desired = [{ path: TOPOGRAPHY_PATH, content: JSON.stringify(topography, null, 2) + '\n' },
    ...LOCALE_PATHS.map(file => ({ path: file,
      content: updateInventory(fs.readFileSync(path.join(rootDir, file), 'utf8'), block, file) }))];
  const outputs = desired.map(output => ({ path: output.path,
    changed: !fs.existsSync(path.join(rootDir, output.path))
      || fs.readFileSync(path.join(rootDir, output.path), 'utf8') !== output.content }));
  const changedCount = outputs.filter(output => output.changed).length;
  if (options.write) desired.forEach((output, index) => {
    if (!outputs[index].changed) return;
    const absolute = path.join(rootDir, output.path);
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    fs.writeFileSync(absolute, output.content);
  });
  return { ok: options.write === true || changedCount === 0,
    status: options.write && changedCount ? 'written' : changedCount ? 'out_of_date' : 'current',
    changedCount, outputs, topography };
}

if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    if (args.some(arg => !['--write', '--check'].includes(arg))) blocked('rmt.topography.argument_invalid', 'Usage: node scripts/generate_rmt_topography.cjs [--check | --write]');
    const result = generateRmtTopography({ write: args.includes('--write'), check: args.includes('--check') });
    process.stdout.write(JSON.stringify({ ok: result.ok, status: result.status, changedCount: result.changedCount,
      outputs: result.outputs, version: result.topography.version, inputGraphSha256: result.topography.inputGraphSha256 }) + '\n');
    if (!result.ok) process.exitCode = 1;
  } catch (error) {
    process.stderr.write(JSON.stringify({ ok: false, code: error.code || 'rmt.topography.failed', message: error.message,
      diagnostics: error.diagnostics || [] }) + '\n');
    process.exitCode = 1;
  }
}
module.exports = { createRmtTopography, generateRmtTopography, renderInventoryBlock,
  TOPOGRAPHY_PATH, LOCALE_PATHS, BLOCK_START, BLOCK_END };
