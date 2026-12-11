#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { resolveNpmCli } = require('../../../scripts/release/toolchain.cjs');

const EXTENSION_DIR = __dirname;
const REPO_ROOT = path.resolve(EXTENSION_DIR, '../../..');
let BUILD_ROOT;
let STAGE_DIR;
let EXTENSION_STAGE_DIR;
const LEGACY_DEPENDENCY_VSIX = path.join(EXTENSION_DIR, 'xtend-rmt-language-0.0.0-enterprise-readiness.vsix');
const EXPECTED_MCP_VERSION = '0.2.1';
const XTEND_PEER = '@ccslabs/xtend';
const XTEND_PEER_RUNTIME = [
  'api.js',
  'components',
  'fabric',
  'security',
  'rmt-kernel/src',
  'rmt-kernel/package.json',
  'tools/performance-reporting',
  'tools/rmt-language',
  'tools/xtensions',
  'xtend-builder',
  'xtend-maraca',
  'xtendrmt'
];
const ENTRIES_EXCLUDED_FROM_PEER = new Set(['node_modules', '.git', '.xtend-test-results']);
const packlists = new Map();

const FILES_TO_STAGE = [
  'extension.js',
  'extension.d.ts',
  'language-configuration.json',
  'rmtx-language-configuration.json',
  'package.json',
  'README.md',
  'XTend-Logo.png'
];

const DIRECTORIES_TO_STAGE = [
  'syntaxes',
  'snippets',
  'templates',
  'icons'
];

const REPO_DIRECTORIES_TO_STAGE = [
  'tools/rmt-language-server',
  'tools/rmt-language',
  'tools/project-index',
  'tools/rmt-linter',
  'tools/xtensions',
  'fabric'
];

const MCP_LOCAL_PACKAGES = new Map([
  [XTEND_PEER, '.'],
  ['@ccslabs/xtend-compiler', 'tools'],
  ['@ccslabs/xtend-maraca', 'xtend-maraca'],
  ['@ccslabs/xtend-rmt', 'xtendrmt'],
  ['@ccslabs/xtend-rmt-kernel', 'rmt-kernel']
]);

function xmlEscape(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyFile(relativePath) {
  const source = path.join(EXTENSION_DIR, relativePath);
  const target = path.join(EXTENSION_STAGE_DIR, relativePath);
  ensureDir(path.dirname(target));
  fs.copyFileSync(source, target);
}

function copyDir(relativePath) {
  const source = path.join(EXTENSION_DIR, relativePath);
  const target = path.join(EXTENSION_STAGE_DIR, relativePath);
  if (!fs.existsSync(source)) {
    return;
  }
  fs.cpSync(source, target, { recursive: true });
}

function copyRepoDir(relativePath) {
  const source = path.join(REPO_ROOT, relativePath);
  const target = path.join(EXTENSION_STAGE_DIR, relativePath);
  if (!fs.existsSync(source)) {
    return;
  }
  fs.cpSync(source, target, { recursive: true });
}

function packageTarget(root, packageName) {
  return path.join(root, 'node_modules', ...packageName.split('/'));
}

function packageSource(packageName, resolvingFrom = REPO_ROOT) {
  const localSource = MCP_LOCAL_PACKAGES.get(packageName);
  if (localSource) return path.join(REPO_ROOT, localSource);
  // Resolve relative to the actual installed package (including SDK symlinks),
  // so its transitive and nested versions retain Node's own lookup semantics.
  let directory = fs.existsSync(resolvingFrom) ? fs.realpathSync(resolvingFrom) : resolvingFrom;
  for (;;) {
    const candidate = packageTarget(directory, packageName);
    if (fs.existsSync(path.join(candidate, 'package.json'))) return candidate;
    const parent = path.dirname(directory);
    if (parent === directory) break;
    directory = parent;
  }
  try {
    return path.dirname(require.resolve(`${packageName}/package.json`, { paths: [resolvingFrom, REPO_ROOT] }));
  } catch {
    return packageTarget(REPO_ROOT, packageName);
  }
}

function publishedPackageEntries(sourceRoot) {
  const identity = fs.realpathSync(sourceRoot);
  if (packlists.has(identity)) return packlists.get(identity);
  const npmCli = resolveNpmCli({});
  const output = execFileSync(process.execPath, [
    npmCli, 'pack', '--dry-run', '--ignore-scripts', '--offline', '--json', '--workspaces=false', identity
  ], {
    cwd: BUILD_ROOT,
    encoding: 'utf8',
    timeout: 60000,
    maxBuffer: 8 * 1024 * 1024
  });
  const [inventory] = JSON.parse(output);
  const entries = inventory.files.map(({ path: entry }) => entry);
  if (!entries.includes('package.json')) throw new Error(`Invalid npm pack file list for ${sourceRoot}`);
  packlists.set(identity, entries);
  return entries;
}

function copyPublishedPackage(sourceRoot, targetRoot) {
  const entries = publishedPackageEntries(sourceRoot);
  const packageRoot = fs.realpathSync(sourceRoot);
  ensureDir(targetRoot);
  for (const entry of entries) {
    if (entry.includes('\\') || entry.split('/').some(part => !part || part === '.' || part === '..')) {
      throw new Error(`Unexpected npm pack member: ${entry}`);
    }
    const source = fs.realpathSync(path.join(packageRoot, entry));
    if (!source.startsWith(packageRoot + path.sep) || !fs.statSync(source).isFile()) {
      throw new Error(`npm pack member escapes its package or is not a file: ${entry}`);
    }
    const target = path.join(targetRoot, entry);
    ensureDir(path.dirname(target));
    fs.copyFileSync(source, target);
  }
  return JSON.parse(fs.readFileSync(path.join(targetRoot, 'package.json'), 'utf8'));
}

function copyXtendRuntimePeer(sourceRoot, targetRoot) {
  const pkg = JSON.parse(fs.readFileSync(path.join(sourceRoot, 'package.json'), 'utf8'));
  ensureDir(targetRoot);
  fs.copyFileSync(path.join(sourceRoot, 'package.json'), path.join(targetRoot, 'package.json'));
  // Maraca uses the peer manifest and Source8 verifies the native catalog's
  // referenced source bytes. Copy the runtime trees, excluding editor builds
  // and historical VSIX files from the full root package.
  for (const entry of XTEND_PEER_RUNTIME) {
    if (!pkg.files.includes(entry)) throw new Error(`XTend runtime peer entry is not published: ${entry}`);
    const destination = path.join(targetRoot, entry);
    ensureDir(path.dirname(destination));
    fs.cpSync(path.join(sourceRoot, entry), destination, {
      recursive: true,
      filter: (source) => !ENTRIES_EXCLUDED_FROM_PEER.has(path.basename(source)) && !source.endsWith('.vsix')
    });
  }
  return pkg;
}

function stageRuntimePackage(packageName, seen = new Map(), resolvingFrom = REPO_ROOT, parentTarget = EXTENSION_STAGE_DIR) {
  const sourceRoot = packageSource(packageName, resolvingFrom);
  if (!fs.existsSync(path.join(sourceRoot, 'package.json'))) {
    throw new Error(`Missing installed MCP runtime dependency: ${packageName}`);
  }
  const sourceIdentity = fs.realpathSync(sourceRoot);
  const globalSource = seen.get(packageName);
  if (globalSource === sourceIdentity) return;
  const targetRoot = packageTarget(globalSource ? parentTarget : EXTENSION_STAGE_DIR, packageName);
  if (seen.get(targetRoot) === sourceIdentity) return;
  if (!globalSource) seen.set(packageName, sourceIdentity);
  seen.set(targetRoot, sourceIdentity);
  ensureDir(path.dirname(targetRoot));
  fs.rmSync(targetRoot, { recursive: true, force: true });
  let pkg;
  if (packageName === XTEND_PEER) {
    pkg = copyXtendRuntimePeer(sourceRoot, targetRoot);
  } else if (MCP_LOCAL_PACKAGES.has(packageName)) {
    pkg = copyPublishedPackage(sourceRoot, targetRoot);
  } else {
    fs.cpSync(sourceRoot, targetRoot, { recursive: true });
    pkg = JSON.parse(fs.readFileSync(path.join(sourceRoot, 'package.json'), 'utf8'));
  }
  const optional = new Set(Object.keys(pkg.optionalDependencies || {}));
  const dependencies = new Set([...Object.keys(pkg.dependencies || {}), ...optional]);
  // The compiler and Maraca declare their companion XTend packages as peers.
  // Stage these even when they are not direct dependencies of the MCP package.
  for (const [peer, version] of Object.entries(pkg.peerDependencies || {})) {
    if (!MCP_LOCAL_PACKAGES.has(peer)) continue;
    const peerManifest = JSON.parse(fs.readFileSync(path.join(packageSource(peer), 'package.json'), 'utf8'));
    if (peerManifest.version !== version) throw new Error(`XTend MCP peer ${peer} must match ${version}`);
    dependencies.add(peer);
  }
  for (const dependency of dependencies) {
    if (optional.has(dependency) && !fs.existsSync(path.join(packageSource(dependency, sourceIdentity), 'package.json'))) continue;
    stageRuntimePackage(dependency, seen, sourceIdentity, targetRoot);
  }
}

function stageMcpPackage() {
  const sourceRoot = path.join(REPO_ROOT, 'products', 'xtend-mcp');
  const targetRoot = path.join(EXTENSION_STAGE_DIR, 'products', 'xtend-mcp');
  execFileSync(process.execPath, [path.join(sourceRoot, 'scripts', 'build-knowledge.mjs'), '--check', '--quiet'], {
    cwd: REPO_ROOT,
    stdio: ['ignore', 'ignore', 'inherit'],
    timeout: 60000
  });
  const pkg = copyPublishedPackage(sourceRoot, targetRoot);
  if (pkg.version !== EXPECTED_MCP_VERSION) {
    throw new Error(`VSIX expects XTend MCP ${EXPECTED_MCP_VERSION}, found ${pkg.version}.`);
  }
  const seen = new Map();
  Object.keys(pkg.dependencies || {}).forEach((dependency) => stageRuntimePackage(dependency, seen));
  const manifest = fs.readFileSync(path.join(targetRoot, 'generated', 'knowledge-manifest.json'));
  const parsedManifest = JSON.parse(manifest.toString('utf8'));
  if (parsedManifest.version !== pkg.version) {
    throw new Error(`XTend MCP package/knowledge version mismatch: ${pkg.version} versus ${parsedManifest.version}.`);
  }
  const docsArtifact = fs.readFileSync(path.join(targetRoot, 'generated', parsedManifest.docs.artifact));
  const docsArtifactSha256 = crypto.createHash('sha256').update(docsArtifact).digest('hex');
  if (docsArtifactSha256 !== parsedManifest.docs.artifactSha256) {
    throw new Error('XTend MCP packaged docs artifact hash does not match its knowledge manifest.');
  }
  return {
    version: pkg.version,
    knowledgeManifestSha256: crypto.createHash('sha256').update(manifest).digest('hex'),
    docsArtifactSha256
  };
}

function readPackage() {
  return JSON.parse(fs.readFileSync(path.join(EXTENSION_DIR, 'package.json'), 'utf8'));
}

function manifestXml(pkg) {
  const categories = Array.isArray(pkg.categories) ? pkg.categories.join(',') : '';
  const tags = ['snippet', 'rmt', 'RMT', 'rmtx', 'RMTX', 'XTendRMT', '__ext_rmt', '__ext_rmtx'].join(',');
  const vscodeEngine = pkg.engines && pkg.engines.vscode ? pkg.engines.vscode : '*';
  const icon = pkg.icon ? `<Icon>extension/${xmlEscape(pkg.icon)}</Icon>` : '';
  const iconAsset = pkg.icon
    ? `<Asset Type="Microsoft.VisualStudio.Services.Icons.Default" Path="extension/${xmlEscape(pkg.icon)}" Addressable="true" />`
    : '';

  return `<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="${xmlEscape(pkg.name)}" Version="${xmlEscape(pkg.version)}" Publisher="${xmlEscape(pkg.publisher)}" />
    <DisplayName>${xmlEscape(pkg.displayName || pkg.name)}</DisplayName>
    <Description xml:space="preserve">${xmlEscape(pkg.description || '')}</Description>
    <Tags>${xmlEscape(tags)}</Tags>
    <Categories>${xmlEscape(categories)}</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="${xmlEscape(vscodeEngine)}" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="workspace" />
      <Property Id="Microsoft.VisualStudio.Services.GitHubFlavoredMarkdown" Value="true" />
      <Property Id="Microsoft.VisualStudio.Services.Content.Pricing" Value="Free" />
    </Properties>
    ${icon}
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code" />
  </Installation>
  <Dependencies />
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true" />
    ${iconAsset}
  </Assets>
</PackageManifest>
`;
}

function contentTypesXml() {
  return `<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="json" ContentType="application/json" />
  <Default Extension="js" ContentType="application/javascript" />
  <Default Extension="ts" ContentType="application/octet-stream" />
  <Default Extension="md" ContentType="text/markdown" />
  <Default Extension="png" ContentType="image/png" />
  <Default Extension="svg" ContentType="image/svg+xml" />
  <Default Extension="xml" ContentType="application/xml" />
  <Override PartName="/extension.vsixmanifest" ContentType="text/xml" />
</Types>
`;
}

function stageDependencyTree() {
  if (!fs.existsSync(LEGACY_DEPENDENCY_VSIX)) {
    return false;
  }

  if (process.platform === 'win32') {
    const legacyStage = path.join(BUILD_ROOT, 'legacy-vsix');
    ensureDir(legacyStage);
    execFileSync('tar', ['-xf', LEGACY_DEPENDENCY_VSIX, '-C', legacyStage], { cwd: EXTENSION_DIR, stdio: 'pipe' });
    const source = path.join(legacyStage, 'extension', 'node_modules');
    if (fs.existsSync(source)) fs.cpSync(source, path.join(EXTENSION_STAGE_DIR, 'node_modules'), { recursive: true });
    fs.rmSync(legacyStage, { recursive: true, force: true });
  } else {
    execFileSync('unzip', ['-q', LEGACY_DEPENDENCY_VSIX, 'extension/node_modules/*', '-d', STAGE_DIR], {
      cwd: EXTENSION_DIR,
      stdio: 'pipe'
    });
  }
  return fs.existsSync(path.join(EXTENSION_STAGE_DIR, 'node_modules', 'vscode-languageclient'));
}

function stageExtension() {
  ensureDir(EXTENSION_STAGE_DIR);
  const dependencyTreeStaged = stageDependencyTree();

  FILES_TO_STAGE.forEach(copyFile);
  DIRECTORIES_TO_STAGE.forEach(copyDir);
  REPO_DIRECTORIES_TO_STAGE.forEach(copyRepoDir);
  // Semantic RMTX uses the pinned compiler even when MCP's optional local SDK
  // closure is not installed at the workspace root. Missing TS is a build error.
  stageRuntimePackage('typescript');
  // The RMT format adapter loads its canonical core artifact relative to tools/.
  copyPublishedPackage(path.join(REPO_ROOT, 'xtendrmt'), path.join(EXTENSION_STAGE_DIR, 'xtendrmt'));
  // The staged compiler resolves the shared FastPass validator beside tools/.
  const fastPassTarget = path.join(EXTENSION_STAGE_DIR, 'xtend-maraca', 'fastpass-contract.js');
  ensureDir(path.dirname(fastPassTarget));
  fs.copyFileSync(path.join(REPO_ROOT, 'xtend-maraca', 'fastpass-contract.js'), fastPassTarget);
  const mcpPackage = stageMcpPackage();

  const pkg = readPackage();
  fs.writeFileSync(path.join(STAGE_DIR, 'extension.vsixmanifest'), manifestXml(pkg));
  fs.writeFileSync(path.join(STAGE_DIR, '[Content_Types].xml'), contentTypesXml());

  return { pkg, dependencyTreeStaged, mcpPackage };
}

function packageVsix(outputPath) {
  fs.rmSync(outputPath, { force: true });
  if (process.platform === 'win32') {
    const zipPath = `${outputPath}.zip`;
    fs.rmSync(zipPath, { force: true });
    execFileSync('tar', ['-a', '-cf', zipPath, 'extension', 'extension.vsixmanifest', '[Content_Types].xml'], { cwd: STAGE_DIR, stdio: 'pipe' });
    fs.renameSync(zipPath, outputPath);
  } else {
    execFileSync('zip', ['-qr', outputPath, 'extension', 'extension.vsixmanifest', '[Content_Types].xml'], {
      cwd: STAGE_DIR,
      stdio: 'pipe'
    });
  }
}

function main() {
  const pkg = readPackage();
  const outputArgIndex = process.argv.indexOf('--out');
  const outputName = outputArgIndex >= 0 && process.argv[outputArgIndex + 1]
    ? process.argv[outputArgIndex + 1]
    : `${pkg.name}-${pkg.version}.vsix`;
  const outputPath = path.resolve(EXTENSION_DIR, outputName);
  BUILD_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-vsix-build-'));
  STAGE_DIR = path.join(BUILD_ROOT, 'stage');
  EXTENSION_STAGE_DIR = path.join(STAGE_DIR, 'extension');
  let result;
  try {
    result = stageExtension();
    packageVsix(outputPath);
  } finally {
    fs.rmSync(BUILD_ROOT, { recursive: true, force: true });
  }

  const stat = fs.statSync(outputPath);
  process.stdout.write(`${JSON.stringify({
    schema: 'xtend.rmt.editor.vscode-local-vsix-build.v1',
    ok: true,
    package: result.pkg.name,
    version: result.pkg.version,
    output: path.relative(EXTENSION_DIR, outputPath),
    bytes: stat.size,
    dependencyTreeStaged: result.dependencyTreeStaged,
    mcpPackage: result.mcpPackage,
    networkRequired: false
  }, null, 2)}\n`);
}

if (require.main === module) {
  main();
}
