const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { isDeepStrictEqual } = require('node:util');
const { syncCiDependencyLockMetadata } = require('../../scripts/sync_ci_dependency_lock_metadata');
const {
  createSuiteContext,
  printSuiteReport
} = require('../utils/assertions');
const {
  readJson,
  readText,
  resolveRootDir
} = require('../utils/files');
const {
  DEPENDENCY_AUDIT_GATE_CONTRACT,
  LICENSE_POLICY_CONTRACT,
  RELEASE_SUPPLY_CHAIN_GATE_CONTRACT,
  SCOPED_RELEASE_PACKAGES,
  PUBLIC_RELEASE_PACKAGES,
  ALLOWED_DEV_TOOLING_DEPENDENCIES,
  SUPPLY_CHAIN_GATE_PLAN_CONTRACT,
  VULNERABILITY_POLICY_CONTRACT,
  createSupplyChainGatePlan,
  classifyPackageSupplyChain
} = require('../../security/supply-chain-gate-policy');
const {
  REPORT_SCHEMA,
  runSupplyChainVerification
} = require('../../scripts/verify_supply_chain_policy');
const {
  REPORT_SCHEMA: CI_DEPENDENCY_LOCK_REPORT_SCHEMA,
  verifyCiDependencyLocks
} = require('../../scripts/verify_ci_dependency_locks');

function runSupplyChainPolicySuite(options = {}) {
  const rootDir = resolveRootDir(options.rootDir);
  const context = createSuiteContext({
    id: 'supply-chain',
    label: 'XTend Supply-Chain policy gates'
  });
  const packageManifest = require("../utils/test-catalog").resolveManifestProfiles(readJson('package.json', rootDir));
  const packageLock = readJson('package-lock.json', rootDir);
  const policySource = readText('security/supply-chain-gate-policy.js', rootDir);
  const verifySource = readText('scripts/verify_supply_chain_policy.js', rootDir);
  const versionSyncSource = readText('scripts/sync_xtend_package_versions.js', rootDir);
  const dependencyLockSource = readText('scripts/verify_ci_dependency_locks.js', rootDir);
  const plan = createSupplyChainGatePlan();
  const classification = classifyPackageSupplyChain(packageManifest, ['package-lock.json']);
  const report = runSupplyChainVerification({ rootDir });
  const dependencyLockReport = verifyCiDependencyLocks({ rootDir });
  const { verifyLockSbom } = require('../../scripts/verify_lock_sbom');
  const sbomLock = { packages: { '': {}, 'node_modules/lightningcss': { version: '1.32.0' }, 'node_modules/vite/node_modules/lightningcss': { version: '1.33.0' }, 'node_modules/vite/node_modules/lightningcss-linux-x64-musl': { version: '1.33.0', optional: true } } };
  const completeSbom = { bomFormat: 'CycloneDX', components: [{ name: 'lightningcss', version: '1.32.0' }, { name: 'lightningcss', version: '1.33.0' }, { name: 'lightningcss-linux-x64-musl', version: '1.33.0' }] };
  context.assert(verifyLockSbom({ lock: sbomLock, sbom: completeSbom }).ok, 'SBOM covers both locked parent versions and unsupported optional platform binaries');
  context.assert(verifyLockSbom({ lock: {packages:{'node_modules/@fixture/scoped':{version:'1.0.0'}}}, sbom: {bomFormat:'CycloneDX',components:[{name:'different-display-name',scope:'required',version:'1.0.0',purl:'pkg:npm/%40fixture/scoped@1.0.0'}]} }).ok, 'SBOM identifies scoped packages by package URL, not display names or CycloneDX required/optional scope');
  context.assert(!verifyLockSbom({ lock: sbomLock, sbom: { ...completeSbom, components: completeSbom.components.slice(0,2) } }).ok, 'Omitting optional platform packages from SBOM is forbidden');
  context.assert(!verifyLockSbom({ lock: sbomLock, sbom: { ...completeSbom, components: completeSbom.components.map(c => ({ ...c, version: '1.32.0' })) } }).ok, 'SBOM cannot conflate incompatible parent/platform versions');
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-lock-metadata-regression-'));
  try {
    const paths = ['package.json', 'package-lock.json', ...packageManifest.workspaces.map(directory => `${directory}/package.json`)];
    for (const relative of paths) {
      const target=path.join(fixture,relative);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(path.join(rootDir,relative),target);
    }
    const rootFile=path.join(fixture,'package-lock.json');
    const originalRoot=JSON.parse(fs.readFileSync(rootFile));
    const changedRoot=structuredClone(originalRoot);
    changedRoot.packages['products/xtend-mcp'].dependencies['@modelcontextprotocol/client']='^2.2.0';
    fs.writeFileSync(rootFile,JSON.stringify(changedRoot,null,2)+'\n');
    const drift=verifyCiDependencyLocks({rootDir:fixture});
    context.assert(!drift.ok && drift.errors.some(error=>error.includes('products/xtend-mcp')), 'Core workspace metadata drift is rejected');
    const repaired=syncCiDependencyLockMetadata({rootDir:fixture});
    context.assert(repaired.ok && repaired.changes.length===1, 'Metadata synchronization repairs exactly the reviewed Core record');
    context.assert(isDeepStrictEqual(originalRoot,JSON.parse(fs.readFileSync(rootFile))), 'Synchronization leaves every locked resolution, integrity and unrelated record unchanged');
    const bytes=fs.readFileSync(rootFile);
    context.assert(syncCiDependencyLockMetadata({rootDir:fixture}).changes.length===0 && bytes.equals(fs.readFileSync(rootFile)), 'Metadata synchronization is idempotent');
    changedRoot.packages['products/xtend-mcp'].version='0.0.0';fs.writeFileSync(rootFile,JSON.stringify(changedRoot));
    let refused=false;try { syncCiDependencyLockMetadata({rootDir:fixture}); } catch { refused=true; }
    context.assert(refused, 'Metadata-only synchronization refuses to change locked local package versions');
  } finally { fs.rmSync(fixture,{recursive:true,force:true}); }


  context.assertIncludes(policySource, 'xtend.security.supply-chain-gate-plan.v1', 'Policy module declares supply-chain gate plan contract');
  context.assertIncludes(policySource, 'xtend.security.dependency-audit-gate.v1', 'Policy module declares dependency audit gate contract');
  context.assertIncludes(policySource, 'xtend.security.license-policy.v1', 'Policy module declares license policy contract');
  context.assertIncludes(policySource, 'xtend.security.vulnerability-policy.v1', 'Policy module declares vulnerability policy contract');
  context.assertIncludes(policySource, 'npm audit --audit-level=moderate', 'Policy plans npm audit CI gate');
  context.assertIncludes(policySource, 'npm sbom --sbom-format=cyclonedx --json --package-lock-only', 'Policy plans npm SBOM CI gate');
  context.assertIncludes(verifySource, REPORT_SCHEMA, 'Verify script declares supply-chain report schema');
  context.assertIncludes(versionSyncSource, 'xtend.release.package-version-sync-report.v1', 'Version sync helper declares stable report schema');
  context.assertIncludes(versionSyncSource, 'syncWorkspaceDependencyVersions', 'Version sync helper covers internal dependencies of every root workspace');
  context.assertIncludes(dependencyLockSource, 'peerDependenciesMeta', 'CI dependency lock verifier compares linked package peer metadata');
  context.assert(SUPPLY_CHAIN_GATE_PLAN_CONTRACT === 'xtend.security.supply-chain-gate-plan.v1', 'Exports supply-chain plan contract');
  context.assert(DEPENDENCY_AUDIT_GATE_CONTRACT === 'xtend.security.dependency-audit-gate.v1', 'Exports dependency audit contract');
  context.assert(LICENSE_POLICY_CONTRACT === 'xtend.security.license-policy.v1', 'Exports license policy contract');
  context.assert(VULNERABILITY_POLICY_CONTRACT === 'xtend.security.vulnerability-policy.v1', 'Exports vulnerability policy contract');
  context.assert(RELEASE_SUPPLY_CHAIN_GATE_CONTRACT === 'xtend.security.release-supply-chain-gate.v1', 'Exports release supply-chain gate contract');
  context.assert(Array.isArray(SCOPED_RELEASE_PACKAGES) && SCOPED_RELEASE_PACKAGES.length === 8, 'Exports scoped release package matrix');
  context.assert(PUBLIC_RELEASE_PACKAGES.length === packageManifest.scopedPackages.length && !Object.hasOwn(plan, 'publicReleasePackages'),
    'Public release inventory includes Core, independent MCP and Material with the scheduler included in the eight-package Core sync train');
  context.assert(ALLOWED_DEV_TOOLING_DEPENDENCIES.some((entry) => entry.name === 'typescript' && entry.section === 'devDependencies'), 'Exports allowed TypeScript dev tooling dependency');
  context.assert(ALLOWED_DEV_TOOLING_DEPENDENCIES.some((entry) => entry.name === '@types/node' && entry.versionRange.startsWith('^24.')), 'Exports Node 24 type declarations as build-only tooling');
  context.assert(ALLOWED_DEV_TOOLING_DEPENDENCIES.some((entry) => entry.name === 'vite' && entry.runtime === false), 'Exports Vite as demo/dev-only tooling');
  context.assert(SCOPED_RELEASE_PACKAGES.some((entry) => entry.name === '@ccslabs/xtend-maraca' && entry.path === 'xtend-maraca'), 'Scoped release package matrix includes Maraca');
  context.assert(SCOPED_RELEASE_PACKAGES.some((entry) => entry.name === '@ccslabs/xtend-xsurface-shard' && entry.path === 'xsurface-shard'), 'Scoped release package matrix includes XSurface Shard');
  context.assert(plan.localGate === 'node scripts/verify_supply_chain_policy.js --json', 'Plan exposes offline local verify command');
  context.assert(plan.packageScript === 'npm run test:supply-chain', 'Plan exposes package test script');
  context.assert(plan.scopedReleasePackages.length === SCOPED_RELEASE_PACKAGES.length, 'Plan exposes scoped release packages');
  context.assert(plan.allowedDevToolingDependencies.some((entry) => entry.name === 'typescript' && entry.runtime === false), 'Plan exposes TypeScript as build-only tooling');
  context.assert(plan.runtimeDependencyPolicy === 'no-new-runtime-dependencies', 'Plan keeps runtime dependency policy explicit');
  context.assert(plan.releaseScripts.includes('npm run test:supply-chain'), 'Plan includes supply-chain suite in release scripts');
  context.assert(plan.ciNetworkGates.includes('npm audit --audit-level=moderate'), 'Plan includes CI vulnerability audit');
  context.assert(plan.ciNetworkGates.includes('npm sbom --sbom-format=cyclonedx --json --package-lock-only'), 'Plan includes CI SBOM export');
  context.assert(plan.license.currentPackageLicense === 'Apache-2.0', 'License policy records Apache-2.0 package license');
  context.assert(plan.license.projectLicenseDecision === 'accepted-apache-2.0', 'License policy records accepted Apache-2.0 decision');
  context.assert(plan.license.publicReleaseRequiresLicenseDecision === false, 'License policy no longer blocks on missing project license decision');
  context.assert(plan.vulnerabilities.zeroCriticalForAnyRelease === true, 'Vulnerability policy blocks critical findings for any release');
  context.assert(packageManifest.private === false, 'Package private boundary is opened for RC1 owner publish prep');
  context.assert(packageManifest.name === '@ccslabs/xtend', 'Root package is scoped under @ccslabs');
  context.assert(Array.isArray(packageManifest.workspaces) && packageManifest.workspaces.includes('xtendrmt'), 'Root package includes RMT workspace');
  context.assert(Array.isArray(packageManifest.workspaces) && packageManifest.workspaces.includes('fabric'), 'Root package includes Fabric workspace');
  context.assert(Array.isArray(packageManifest.workspaces) && packageManifest.workspaces.includes('xtend-builder'), 'Root package includes CLI workspace');
  context.assert(Array.isArray(packageManifest.workspaces) && packageManifest.workspaces.includes('tools'), 'Root package includes compiler workspace');
  context.assert(Array.isArray(packageManifest.workspaces) && packageManifest.workspaces.includes('xtend-maraca'), 'Root package includes Maraca workspace');
  SCOPED_RELEASE_PACKAGES.forEach((entry) => {
    const manifest = readJson(entry.manifest, rootDir);
    context.assert(manifest.name === entry.name, `${entry.name} scoped manifest declares package name`);
    context.assert(manifest.version === packageManifest.version, `${entry.name} scoped manifest matches root version`);
    context.assert(manifest.private === false, `${entry.name} scoped manifest is public-ready`);
    context.assert(manifest.license === 'Apache-2.0', `${entry.name} scoped manifest uses Apache-2.0`);
    context.assert(manifest.publishConfig && manifest.publishConfig.access === 'public', `${entry.name} scoped manifest publishes publicly`);
  });
  const internalReleaseNames = new Set(SCOPED_RELEASE_PACKAGES.map((entry) => entry.name));
  packageManifest.workspaces.forEach((workspacePath) => {
    const manifest = readJson(`${workspacePath}/package.json`, rootDir);
    const lockRecord = packageLock.packages[workspacePath];
    ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'].forEach((section) => {
      Object.entries(manifest[section] || {}).forEach(([name, version]) => {
        if (!internalReleaseNames.has(name)) return;
        context.assert(version === packageManifest.version, `${workspacePath} ${section} keeps ${name} on the root release version`);
        context.assert(lockRecord && lockRecord[section] && lockRecord[section][name] === packageManifest.version, `Lockfile keeps ${workspacePath} ${name} on the root release version`);
      });
    });
  });
  context.assert(packageManifest.license === 'Apache-2.0', 'Package license is Apache-2.0');
  context.assert(packageManifest.publishConfig && packageManifest.publishConfig.provenance === true, 'Package prepares npm provenance');
  const supplyChainPolicyExport = packageManifest.exports['./security/supply-chain-gate-policy'];
  context.assert((typeof supplyChainPolicyExport === 'string' ? supplyChainPolicyExport : supplyChainPolicyExport.default) === './security/supply-chain-gate-policy.js', 'Package exports supply-chain policy module');
  context.assert(packageManifest.scripts['test:supply-chain'] === 'node scripts/run_xtend_tests.js supply-chain', 'Package exposes supply-chain suite script');
  context.assert(packageManifest.scripts['supply-chain:verify'] === 'node scripts/verify_supply_chain_policy.js', 'Package exposes offline supply-chain verify script');
  context.assert(packageManifest.scripts['release:sync-versions'] === 'node scripts/sync_xtend_package_versions.js', 'Package exposes release version sync script');
  context.assert(packageManifest.scripts['ci:dependency-locks:check'] === 'node scripts/verify_ci_dependency_locks.js', 'Package exposes the install-free CI dependency lock check');
  context.assert(packageManifest.xtend.releaseGates.includes('npm run test:supply-chain'), 'Release gates include supply-chain gate');
  context.assert(classification.ok === true, 'Current dependency inventory passes offline classification');
  context.assert(classification.dependencyCount === 9, 'Current package has six build tools, two pinned external runtimes and one exact internal scheduler');
  context.assert(classification.runtimeDependencyCount === 3
    && classification.allowedSecurityRuntimeDependencies.map(({ name }) => name).sort().join(',') === 'jsdom,typescript',
  'Current runtime inventory covers the pinned sanitizer and RMTX compiler');
  context.assert(classification.allowedInternalRuntimeDependencies.length === 1 && classification.allowedInternalRuntimeDependencies[0].name === '@ccslabs/xtend-rmt-kernel', 'The internal scheduler is classified separately from external runtime exceptions');
  context.assert(classification.unapprovedRuntimeDependencies.length === 0, 'Current package has no unapproved runtime dependencies');
  context.assert(!classifyPackageSupplyChain(packageManifest, []).ok, 'Security runtime exceptions require a lockfile');
  context.assert(!classifyPackageSupplyChain({...packageManifest, dependencies:{jsdom:'^30.1.2'}}, ['package-lock.json']).ok, 'Unpinned security runtime versions are rejected');
  context.assert(!classifyPackageSupplyChain({ ...packageManifest, dependencies: { typescript: '^5.9.3' } }, ['package-lock.json']).ok, 'Unpinned runtime compiler versions are rejected');
  context.assert(!classifyPackageSupplyChain({ ...packageManifest, name: '@ccslabs/other', dependencies: { typescript: '5.9.3' } }, ['package-lock.json']).ok, 'The runtime compiler exception is scoped to the packages that ship it');
  context.assert(!classifyPackageSupplyChain({...packageManifest, dependencies:{jsdom:'30.1.2', unexpected:'1.0.0'}}, ['package-lock.json']).ok, 'Unreviewed runtime dependencies remain rejected');
  context.assert(classification.devToolingDependencyCount === 6, 'Build-only tooling includes pinned SemVer and read-only tarball inspection');
  context.assert(classification.allowedDevToolingDependencies.some((dependency) => dependency.name === 'tar' && dependency.version === '8.0.2'), 'Tarball inspection uses the pinned patched reader');
  context.assert(classification.allowedDevToolingDependencies.some((dependency) => dependency.name === '@types/node'), 'Current dependency inventory allows minimum-runtime Node declarations');
  context.assert(classification.allowedDevToolingDependencies.some((dependency) => dependency.name === 'vite'), 'Current dependency inventory allows Vite only as development tooling');
  context.assert(classification.allowedDevToolingDependencies.some((dependency) => dependency.name === 'esbuild' && dependency.section === 'devDependencies'), 'Current dependency inventory allows the explicit esbuild test tool');
  context.assert(report.schema === REPORT_SCHEMA, 'Verify script returns supply-chain report schema');
  context.assert(report.ok === true, 'Verify script passes for current package');
  context.assert(report.checks.length >= 10, 'Verify script performs multiple supply-chain checks');
  context.assert(dependencyLockReport.schema === CI_DEPENDENCY_LOCK_REPORT_SCHEMA, 'CI dependency lock verifier returns its stable report schema');
  context.assert(dependencyLockReport.ok === true, 'CI dependency locks align with all local file dependencies');
  context.assert(dependencyLockReport.products.length === 1 && dependencyLockReport.products[0].productPath === '.', 'CI dependency lock verifier covers the retained Core workspace install');
  context.assert(dependencyLockReport.products.reduce((sum, product) => sum + product.fileDependencies, 0) === packageManifest.workspaces.length, 'CI dependency lock verifier checks every declared workspace link');

  return context.result({
    plan,
    report,
    dependencyLockReport
  });
}

function printSupplyChainPolicyReport(result) {
  printSuiteReport(result, {
    successTitle: 'XTend Supply-Chain Policy Gates erfolgreich.',
    failureTitle: 'XTend Supply-Chain Policy Gates fehlgeschlagen:'
  });
}

module.exports = {
  printSupplyChainPolicyReport,
  runSupplyChainPolicySuite
};
