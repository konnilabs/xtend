'use strict';
const path = require('node:path'), fs = require('node:fs'), { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const { createManifest } = require('./reference.cjs');
const root = path.resolve(__dirname, '../..');
function createBuildInput(framework, outputDir, extra = {}) {
  let source = 'development/rmtx-a02/repeated-filters.rmt', bindings = require('../rmtx-a02/repeated-filters').repeatedBindings(), manifest = framework === 'mixed' ? null : createManifest(framework);
  if (framework === 'mixed') {
    source = 'development/rmtx-a02/controlled-filters.rmt'; bindings = JSON.parse(fs.readFileSync(path.join(root, 'development/rmtx-a02/bindings.v1.json')));
    const manifests = ['react', 'vue'].map(kind => createManifest(kind));
    manifest = { schema: manifests[0].schema, providers: [], hosts: [] };
    bindings.bindings.forEach((row, index) => {
      row.binding.address.declarationId = 'mixed-filter-' + index;
      const provider = manifests[index].providers[0], host = manifests[index].hosts[0];
      provider.entry.module = `./development/rmtx-a04/providers/controlled-${provider.framework}-panel.mjs`;
      provider.integrity.sha256 = createHash('sha256').update(fs.readFileSync(path.join(root, provider.entry.module))).digest('hex');
      host.declarationId = row.binding.address.declarationId; host.ownerSurface = row.surface;
      host.capabilityRequirements.required.events = Object.keys(row.binding.intents);
      manifest.providers.push(provider); manifest.hosts.push(host);
    });
  }
  return { source, xtensionBindings: bindings, xtensionComposition: manifest, orchestration: 'strict', kernel: 'strict', hydration: 'off', validation: 'off', transitions: 'off', profile: 'debug', lazy: 'none', out: outputDir, ...extra };
}
async function buildIntegratedReference(framework, outputDir, extra = {}) {
  return require('../../xtend-maraca').buildMaracaBundleAsync(createBuildInput(framework, outputDir, extra), { rootDir: root });
}
function withProviderGraph(input) {
  const value = JSON.parse(JSON.stringify(input)), manifest = value.xtensionComposition, modules = new Map();
  manifest.schema = 'xtend.maraca.xtension-composition-manifest.v2';
  function pin(module) { modules.set(module, { module, sha256: createHash('sha256').update(fs.readFileSync(path.join(root, module))).digest('hex') }); }
  for (const provider of manifest.providers) {
    const name = path.basename(provider.entry.module, '-panel.mjs');
    provider.entry.module = `./development/rmtx-a04/providers/graph/${name}-panel.mjs`;
    pin(provider.entry.module); pin(`./development/rmtx-a04/providers/graph/${name}-component.mjs`);
    provider.integrity.sha256 = modules.get(provider.entry.module).sha256;
  }
  pin('./development/rmtx-a04/providers/graph/format.mjs');
  manifest.modules = [...modules.values()]; return value;
}
function withDeferredProviders(input) {
  const value = withProviderGraph(input);
  value.xtensionComposition.schema = 'xtend.maraca.xtension-composition-manifest.v3';
  value.xtensionComposition.loading = { provider: 'on-mount', peers: 'per-host' }; return value;
}
function withSharedPeers(input) {
  const value = withDeferredProviders(input);
  value.xtensionComposition.schema = 'xtend.maraca.xtension-composition-manifest.v4';
  value.xtensionComposition.loading.peers = 'shared'; return value;
}
function createSharedPairInput(framework, outputDir, extra = {}) {
  const value = createBuildInput('mixed', outputDir, extra), template = JSON.parse(JSON.stringify(value.xtensionComposition.providers.find(row => row.framework === framework)));
  value.xtensionComposition.providers = value.xtensionComposition.hosts.map((host, index) => {
    const provider = { ...template, id: framework + '-pair-' + index };
    host.providerId = provider.id; host.capabilityRequirements.framework = framework; return provider;
  });
  return value;
}
function withDeliveryProfile(input) {
  const value = withSharedPeers(input);
  value.xtensionComposition.schema = 'xtend.maraca.xtension-composition-manifest.v5';
  value.xtensionComposition.delivery = { schema: 'xtend.maraca.xtension-delivery-policy.v1', mode: 'same-origin-external-esm' }; return value;
}

function assertDeploymentEnvelope(build, deployment, applicationBytes) {
  const { accounting, manifest, manifestFile, outputDir } = deployment;
  const { accounting: captured, framework } = build.sizeBudgetReport;
  const capturedBytes = captured.files.reduce((sum, row) => sum + row.bytes, 0);
  const manifestBytes = fs.statSync(path.join(outputDir, manifestFile)).size;
  const publicBytes = manifest.files.reduce((sum, row) => sum + row.bytes, manifestBytes);
  assert.equal(accounting.publicBytes, publicBytes);
  assert.equal(accounting.applicationBytes, applicationBytes);
  assert.equal(accounting.envelopeBytes, publicBytes - capturedBytes - applicationBytes);
  assert.equal(accounting.frameworkBytes, framework.bytes + accounting.envelopeBytes);
}

// Keep the real measurements in written evidence. The fresh build and its
// budget checks still run for --check. Only counters that depend on the
// checkout/output locations may retain the prior sample during comparison.
function assertBuildEvidence(file, evidence, message, {
  budgetKey = 'sizes',
  sampleFields = ['frameworkBytes']
} = {}) {
  const expected = fs.readFileSync(file, 'utf8');
  const stored = JSON.parse(expected);
  const comparable = structuredClone(evidence);
  const measured = comparable[budgetKey];
  const recorded = stored[budgetKey];
  const singleBudget = budgetKey === 'productionBudget';
  const rows = singleBudget ? [[measured, recorded]] :
    Object.entries(measured).map(([name, row]) => [row, recorded[name]]);
  for (const [live, sample] of rows) {
    assert(sample, `${message}: missing budget sample`);
    for (const row of [live, sample]) {
      for (const field of sampleFields) {
        // The envelope can remove more captured bytes than it adds.
        const signedDelta = field === 'envelopeBytes';
        assert(Number.isSafeInteger(row[field]) && (signedDelta || row[field] >= 0), `${message}: invalid ${field}`);
      }
      if (!singleBudget) assert(row.frameworkBytes <= 2200000, `${message}: framework ceiling exceeded`);
      const baseline = row.frameworkBaselineBytes ?? row.baselineBytes;
      if (baseline !== undefined) assert(row.frameworkBytes < baseline, `${message}: framework exceeds its source baseline`);
      if ('publicBytes' in row) assert.equal(row.totalBytes, row.publicBytes + row.serverBytes, message);
      if ('retainedBytes' in row) {
        assert(row.retainedBytes > 0 && row.retainedBytes <= 5000000, `${message}: retained budget exceeded`);
        assert.equal(row.hostedBytes, row.totalBytes + row.retainedBytes, message);
      }
    }
    for (const field of sampleFields) live[field] = sample[field];
  }
  assert.equal(JSON.stringify(comparable, null, 2) + '\n', expected, message);
}

module.exports = { createBuildInput, buildIntegratedReference, withProviderGraph, withDeferredProviders, withSharedPeers, createSharedPairInput, withDeliveryProfile, assertBuildEvidence, assertDeploymentEnvelope };
