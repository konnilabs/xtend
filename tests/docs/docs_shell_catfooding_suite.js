'use strict';
const { readComponentSource } = require('../components/helpers/component-source.cjs');
const { EXPECTED_CANONICAL_SLUG_COUNT } = require('../../scripts/verify_docs_public_quality');

const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');
const {
  createSuiteContext,
  printSuiteReport
} = require('../utils/assertions');
const {
  resolveRepoPath,
  resolveRootDir
} = require('../utils/files');
const {
  compileRmtVNextSource
} = require('../../tools/rmt-language/vnext-compiler');
const {
  MARACA_BUILD_CONFIG_SCHEMA,
  MARACA_TUNE_REPORT_SCHEMA,
  createMaracaBuildPlan,
  tuneMaracaBuild
} = require('../../xtend-maraca');

let appRuntimePromise = null;

function readText(relativePath, rootDir) {
  return fs.readFileSync(resolveRepoPath(relativePath, rootDir), 'utf8');
}

function readJson(relativePath, rootDir) {
  return JSON.parse(readText(relativePath, rootDir));
}

function loadAppRuntime(rootDir) {
  if (!appRuntimePromise) {
    appRuntimePromise = Promise.all([
      import(`file://${resolveRepoPath('xtendrmt/rmt-app-runtime.js', rootDir)}`),
      import(`file://${resolveRepoPath('xtendrmt/rmt-app-host-adapter.js', rootDir)}`)
    ]).then(([runtime, host]) => Object.freeze({ ...runtime, ...host }));
  }
  return appRuntimePromise;
}

function runDocsSearchBodyNormalizationChecks(rootDir, runtime, context) {
  const { buildLocale, compactBody } = require(resolveRepoPath('scripts/build_docs_search_indexes.js', rootDir));
  const menu = readJson('docs/menu.json', rootDir);
  const sameData = (left, right) => JSON.stringify(left) === JSON.stringify(right);
  const withoutBodies = (index) => ({
    ...index,
    entries: index.entries.map(({ body, ...metadata }) => metadata)
  });

  for (const locale of ['de', 'en']) {
    // Identity normalization reproduces the previous producer after its original
    // ordered, unique-token selection. Compare every searchable body, not a sample.
    const previous = buildLocale(locale, menu, value => value);
    const current = buildLocale(locale, menu, runtime.normalizeSearchText);
    context.assert(previous.fulltext.entries.length === EXPECTED_CANONICAL_SLUG_COUNT
      && current.fulltext.entries.length === EXPECTED_CANONICAL_SLUG_COUNT,
    `${locale} normalized fulltext retains the complete article inventory`);
    context.assert(sameData(previous.compact, current.compact), `${locale} body normalization leaves the compact index unchanged`);
    context.assert(sameData(withoutBodies(previous.fulltext), withoutBodies(current.fulltext)),
      `${locale} body normalization preserves all fulltext metadata and source fingerprints`);
    context.assert(previous.fulltext.entries.every((entry, index) => (
      runtime.normalizeSearchText(entry.body) === current.fulltext.entries[index].body
      && runtime.normalizeSearchText(current.fulltext.entries[index].body) === current.fulltext.entries[index].body
    )), `${locale} every normalized fulltext body preserves the exact runtime field and token order`);

    const queries = locale === 'de'
      ? ['Änderung', 'Straße', 'rmt.state', 'stabile Elementschlüssel', 'hydratoin']
      : ['RMTX', 'state/key', 'state management', 'hydratoin', 'strasse'];
    for (const query of queries) {
      context.assert(sameData(
        runtime.searchEntries(previous.fulltext.entries, query, { resultLimit: 100 }),
        runtime.searchEntries(current.fulltext.entries, query, { resultLimit: 100 })
      ), `${locale} normalized corpus preserves result order, scores and field scores for ${query}`);
    }
  }

  const markdown = 'Beta alpha Straße Strasse A/B a-b A.B';
  const normalized = compactBody(markdown, runtime.normalizeSearchText);
  context.assert(normalized === 'beta alpha strasse strasse a b a b a b',
    'body normalization preserves prefix/phrase order and colliding sharp-s/punctuation tokens');
  const limitFixture = `${Array.from({ length: 518 }, (_, index) => `token${index}`).join(' ')} Straße Strasse beyondlimit`;
  const limited = compactBody(limitFixture, runtime.normalizeSearchText);
  context.assert(limited.endsWith('token517 strasse strasse') && !limited.includes('beyondlimit'),
    'the 520-token cutoff is applied before normalization without deduplicating newly equal tokens');

  const samples = [
    { id: 'prefix', slug: 'prefix', body: markdown },
    { id: 'reverse', slug: 'reverse', body: 'alpha Beta Straße' },
    { id: 'suffix', slug: 'suffix', body: 'suffix Beta alpha' }
  ];
  const previousEntries = samples.map(entry => ({ ...entry, body: compactBody(entry.body, value => value) }));
  const currentEntries = samples.map(entry => ({ ...entry, body: compactBody(entry.body, runtime.normalizeSearchText) }));
  const prefixResult = runtime.searchEntries(currentEntries, 'bet', { resultLimit: 8 });
  context.assert(prefixResult[0]?.slug === 'prefix' && prefixResult[0].fieldScores.body === 0.94,
    'body prefix matches retain their 0.94 field score instead of an unordered token-prefix score');

  const messages = [];
  const worker = { postMessage(message) { messages.push(message); } };
  vm.runInNewContext(runtime.createRmtSearchWorkerSource(), { self: worker });
  for (const query of ['bet', 'beta al', 'alpha be', 'Straße', 'strasse', 'a.b', 'a/b', 'strase']) {
    const options = { resultLimit: 8 };
    const expected = runtime.searchEntries(previousEntries, query, options);
    context.assert(sameData(expected, runtime.searchEntries(currentEntries, query, options)),
      `normalized synthetic bodies preserve scores and order for ${query}`);
    worker.onmessage({ data: { id: `previous:${query}`, action: 'search_index', envelope: {
      resourceId: 'previous', entries: previousEntries, query, options
    } } });
    worker.onmessage({ data: { id: `current:${query}`, action: 'search_index', envelope: {
      resourceId: 'current', entries: currentEntries, query, options
    } } });
    const [before, after] = messages.slice(-2);
    context.assert(before.ok && after.ok && sameData(before.result.results, expected)
      && sameData(after.result.results, expected),
    `actual generated worker preserves main-thread results for both body encodings of ${query}`);
  }
}

async function runRmtSearchRuntimeSuite(options = {}) {
  const rootDir = resolveRootDir(options.rootDir || path.resolve(__dirname, '..', '..'));
  const context = createSuiteContext({ id: 'rmt-search-runtime', label: 'RMT search runtime' });
  const runtime = await loadAppRuntime(rootDir);
  runDocsSearchBodyNormalizationChecks(rootDir, runtime, context);
  const compact = [
    { id: 'hydration', slug: 'hydration-policies', title: 'Hydration Policies', keywords: ['Hydrierung', 'resume', 'SSR'] },
    { id: 'devtools', slug: 'xtend-dev-surface', title: 'XTend Dev Surface', keywords: ['telemetry', 'Chromium'] },
    { id: 'animation', slug: 'rmt-animation-engine', title: 'RMT AnimationEngine', keywords: ['transition', 'effects'] }
  ];
  const fulltext = compact.concat([{ id: 'fabric', slug: 'xtend-fabric-runtime', title: 'XTend Fabric Runtime', body: 'Backpressure lanes and fibers' }]);

  context.assert(runtime.normalizeSearchText('Hydrierung & XScaler') === 'hydrierung xscaler', 'search normalization folds punctuation and casing');
  context.assert(runtime.normalizeSearchText('serverPrerender-resume') === 'server prerender resume', 'search normalization splits camel and kebab case');
  const typo = runtime.searchEntries(compact, 'hydratoin', { resultLimit: 8 });
  context.assert(typo[0] && typo[0].slug === 'hydration-policies', 'Damerau-Levenshtein ranks hydratoin as Hydration Policies');
  const localized = runtime.searchEntries(compact, 'Hydrierung', { resultLimit: 8 });
  context.assert(localized[0] && localized[0].slug === 'hydration-policies', 'curated locale keyword ranks related article');

  const loads = [];
  const searchRuntime = runtime.createRmtSearchRuntime({
    searchSources: [{
      id: 'docs.search.de',
      resource: 'compact.de',
      fallbackResource: 'fulltext.de',
      resultLimit: 8,
      fallbackThreshold: 0.6
    }],
    resourceResolver(id) {
      loads.push(id);
      return id === 'compact.de' ? compact : fulltext;
    },
    Worker: null
  });
  const prewarm = await searchRuntime.query('docs.search.de', '');
  context.assert(prewarm.results.length === 0 && loads.join(',') === 'compact.de', 'empty prewarm query never loads fulltext');
  const compactResult = await searchRuntime.query('docs.search.de', 'hydratoin');
  context.assert(compactResult.results.some((entry) => entry.slug === 'hydration-policies'), 'runtime query returns typo match');
  const fallbackResult = await searchRuntime.query('docs.search.de', 'backpressure');
  context.assert(fallbackResult.usedFulltext && fallbackResult.results.some((entry) => entry.slug === 'xtend-fabric-runtime'), 'sparse compact search activates body fallback');
  context.assert(searchRuntime.snapshot().resourceCount === 2, 'runtime caches compact and fulltext resources');

  const cachedWorkerEnvelopes = [];
  const cachedWorkerResources = new Map();
  const cachedWorker = {
    available: true,
    dispatchSearchEnvelope(envelope) {
      cachedWorkerEnvelopes.push(envelope);
      if (envelope.resourceId && Array.isArray(envelope.entries)) cachedWorkerResources.set(envelope.resourceId, envelope.entries);
      const entries = envelope.entries || cachedWorkerResources.get(envelope.resourceId) || [];
      return Promise.resolve({ results: runtime.searchEntries(entries, envelope.query, envelope.options) });
    },
    snapshot: () => ({ schema: runtime.RMT_SEARCH_WORKER_SCHEMA, resourceCache: true }),
    terminate() {}
  };
  const cachedRuntime = runtime.createRmtSearchRuntime({
    searchSources: [{ id: 'docs.search.cached', resource: 'compact.cached' }],
    resources: { 'compact.cached': compact },
    prewarmWorker: cachedWorker
  });
  await cachedRuntime.query('docs.search.cached', 'hydration');
  await cachedRuntime.query('docs.search.cached', 'animation');
  context.assert(Array.isArray(cachedWorkerEnvelopes[0].entries) && cachedWorkerEnvelopes[1].entries === undefined, 'worker receives each search index once and reuses its resource cache');

  const delayedWorker = {
    available: true,
    dispatchSearchEnvelope(envelope) {
      return new Promise((resolve) => setTimeout(() => resolve({
        results: runtime.searchEntries(envelope.entries, envelope.query, envelope.options)
      }), envelope.query === 'hydratoin' ? 20 : 0));
    },
    snapshot: () => ({ schema: 'test.worker' }),
    terminate() {}
  };
  const supersessionRuntime = runtime.createRmtSearchRuntime({
    searchSources: [{ id: 'docs.search', resource: 'compact' }],
    resources: { compact },
    prewarmWorker: delayedWorker
  });
  const first = supersessionRuntime.query('docs.search', 'hydratoin');
  const second = supersessionRuntime.query('docs.search', 'animation');
  const [superseded, latest] = await Promise.all([first, second]);
  context.assert(superseded.superseded && superseded.results.length === 0, 'older worker result is superseded');
  context.assert(!latest.superseded && latest.results[0].slug === 'rmt-animation-engine', 'latest worker generation owns result');
  searchRuntime.dispose();
  cachedRuntime.dispose();
  supersessionRuntime.dispose();
  await require('./docs_scheduler_consumers').runDocsSchedulerConsumerChecks(rootDir, context);
  return context.result({ schema: runtime.RMT_SEARCH_RUNTIME_SCHEMA });
}

async function runRmtPrewarmWorkerSearchSuite(options = {}) {
  const rootDir = resolveRootDir(options.rootDir || path.resolve(__dirname, '..', '..'));
  const context = createSuiteContext({ id: 'rmt-prewarm-worker-search', label: 'RMT prewarm worker search' });
  const runtime = await loadAppRuntime(rootDir);
  const source = runtime.createRmtSearchWorkerSource();
  context.assert(source.includes("message.action!=='search_index'"), 'worker source accepts only search_index');
  context.assert(!/\b(document|localStorage|sessionStorage|chrome\.devtools)\b/u.test(source), 'worker source owns no DOM, storage or DevTools API');
  context.assert(source.includes('Unsupported prewarm search action'), 'worker rejects unknown actions');
  context.assert(source.includes('const searchIndexes=new Map()') && source.includes('Search index cache miss.'), 'worker caches allowlisted indexes and reports cache misses');

  const messages = [];
  class FakeWorker {
    postMessage(message) {
      messages.push(message);
      queueMicrotask(() => this.onmessage({
        data: { id: message.id, ok: true, result: { schema: runtime.RMT_SEARCH_RESPONSE_SCHEMA, results: [] } }
      }));
    }
    terminate() {}
  }
  class FakeBlob {}
  const hostPort = runtime.createRmtAppHostAdapter({
    Worker: FakeWorker,
    Blob: FakeBlob,
    URL: { createObjectURL: () => 'blob:search-worker', revokeObjectURL() {} }
  });
  const worker = runtime.createRmtSearchPrewarmWorker({ hostPort });
  await worker.dispatchSearchEnvelope({ generation: '1', entries: [], query: 'test', options: {} });
  context.assert(messages.length === 1 && messages[0].action === 'search_index', 'dispatch uses allowlisted worker task');
  const snapshot = worker.snapshot();
  context.assert(snapshot.resourceCache === true && snapshot.cachedResourceCount === 0, 'worker snapshot exposes bounded search-index cache ownership');
  context.assert(snapshot.ownership.dom === false && snapshot.ownership.events === false && snapshot.ownership.state === false, 'worker snapshot denies DOM, event and state ownership');
  worker.terminate('test-complete');
  return context.result({ workerSchema: runtime.RMT_SEARCH_WORKER_SCHEMA });
}

function runXtendLoaderSkeletonProfilesSuite(options = {}) {
  const rootDir = resolveRootDir(options.rootDir || path.resolve(__dirname, '..', '..'));
  const context = createSuiteContext({ id: 'xtend-loader-skeleton-profiles', label: 'XTend Loader skeleton profiles' });
  const loader = readText('xtend-loader.js', rootDir);
  const types = readText('xtend-loader.d.ts', rootDir);
  const router = readComponentSource('components/xrouter.js', rootDir);
  const docsRuntime = readText('docs/utils/docs-shell-runtime.mjs', rootDir);
  const pageLoader = readText('docs/utils/page/route-controller.mjs', rootDir);
  const docsHost = readText('docs/index.php', rootDir);
  const docsBundleReport = readJson('docs/generated/shell/xtend.maraca.report.json', rootDir);
  const generatedRouterRecord = (docsBundleReport.bundleFiles || []).find((entry) =>
    /(?:^|\/)x-router-[^/]+\.mjs$/u.test(entry.path || entry.fileName || '')
    || (entry.modules || []).some((module) => /(?:^|\/)components\/xrouter\.js$/u.test(module.id || ''))
  );
  const generatedRouter = generatedRouterRecord ? readText(generatedRouterRecord.path, rootDir) : '';
  context.assert(loader.includes("SKELETON_PROFILE_CONTRACT = 'xtend.loader.skeleton-profile.v1'"), 'loader declares skeleton profile schema');
  context.assert(loader.includes("BOOTSTRAP_MODULE_KEYS = ['xtend-state', 'xtend-i18n', 'x-utils']"), 'loader classifies State, i18n and x-utils as non-element bootstrap modules');
  context.assert(/name="xtend-preload"\s+content="[^"]*\bx-utils\b/u.test(docsHost), 'Docs preload the lifecycle utility before page modules bind listeners');
  context.assert(pageLoader.includes('await requireDocsLifecycleBinding();'), 'Page loader waits for the loader-owned XUtils lifecycle boundary before registration');
  context.assert(loader.includes('registerSkeletonProfile') && loader.includes('getSkeletonProfile') && loader.includes('listSkeletonProfiles'), 'loader exposes profile registry');
  context.assert(loader.includes('data-xtend-skeleton-viewport') && loader.includes('responsiveSource'), 'loader resolves responsive profile geometry');
  context.assert(loader.includes('normalizeSkeletonCount') && loader.includes('Number.isFinite(parsed)'), 'loader converts invalid line and repeat counts to finite fallbacks');
  context.assert(loader.includes("skeletonItem.style.background = 'var(--xtend-skeleton-line-bg") && loader.includes("skeletonItem.style.display = 'block'"), 'profile items retain visible inline geometry without stylesheet timing');
  context.assert(loader.includes('skeletonHasVisualRecords(existing)') && loader.includes('if (existing) existing.remove()'), 'loader replaces stale empty skeleton records');
  context.assert(loader.includes('function skeletonTargetHasContent') && loader.includes('normalizeSkeletonLayoutMode(options.layoutMode)') && loader.includes("target.setAttribute('data-xtend-skeleton-mode', mode)") && loader.includes("target.setAttribute('data-xtend-skeleton-cache', 'overlay')") && loader.includes("target.removeAttribute('data-xtend-skeleton-mode')"), 'loader overlays skeletons over committed content, accepts an owner hint and retains inert geometry');
  context.assert(loader.includes('@media (prefers-reduced-motion: reduce)'), 'loader preserves reduced-motion geometry policy');
  context.assert(types.includes('responsive?:') && types.includes('breakpoint?: string') && types.includes("layoutMode?: 'auto' | 'flow' | 'overlay'"), 'loader types expose responsive descriptors and layout ownership');
  context.assert(router.includes("getAttribute('skeleton-profile')") && !router.includes('_createFallbackRouteSkeleton'), 'x-router consumes profiles without local skeleton DOM');
  context.assert(docsRuntime.includes("registerProfile('docs-article'") && docsRuntime.includes("registerProfile('docs-navigation'") && docsRuntime.includes("registerProfile('docs-search'"), 'docs registers article, navigation and search profiles');
  const skeletonBlock = pageLoader.slice(pageLoader.indexOf('function showDocsSkeleton'), pageLoader.indexOf('function hideDocsSkeleton'));
  context.assert(!skeletonBlock.includes('document.createElement'), 'Docs skeleton path contains no local DOM builder');
  context.assert(skeletonBlock.includes("data-xtend-skeleton-degraded', 'invalid-geometry'") && skeletonBlock.includes("target.removeAttribute('data-xtend-skeleton-active')"), 'Docs rejects empty loader geometry without obscuring content');
  context.assert(pageLoader.includes("data-docs-stale-content-preserved") && !pageLoader.includes('while (shell.mdContent.firstChild)'), 'Docs preserves committed text when skeleton materialization degrades');
  context.assert(docsHost.includes('docsRouteBootSkeletonDescriptor') && docsHost.includes('data-docs-route-boot-skeleton') && docsHost.includes('data-xtend-skeleton-fallback'), 'Docs emits an explicit server-visible route skeleton before XRouter upgrades');
  context.assert(docsHost.includes('x-router:defined > .docs-route-boot-skeleton') && docsHost.includes('[data-docs-content-state="loading"][data-xtend-skeleton-active="true"]'), 'Docs swaps the boot skeleton on definition and hides stale article content during skeleton loading');
  context.assert(router.includes('#outlet[data-xtend-skeleton-active="true"][data-xtend-skeleton-mode="overlay"] > :not([data-xtend-skeleton-loader])'), 'XRouter prevents hydrated route content from painting beneath an active overlay skeleton');
  context.assert(Boolean(generatedRouterRecord) && /visibility:\s*hidden/u.test(generatedRouter) && /pointer-events:\s*none/u.test(generatedRouter), 'Docs Maraca artifact carries the current XRouter skeleton/content isolation contract');
  return context.result({ schema: 'xtend.loader.skeleton-profile.v1' });
}

async function runMaracaTuneSuite(options = {}) {
  const rootDir = resolveRootDir(options.rootDir || path.resolve(__dirname, '..', '..'));
  const context = createSuiteContext({ id: 'maraca-tune', label: 'Maraca deterministic tune' });
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-maraca-tune-suite-'));
  const configPath = path.join(tempDir, 'maraca.config.json');
  const outDir = path.join(tempDir, 'dist');
  try {
    const writeReport = await tuneMaracaBuild({
      source: 'demos/xtendrmt/examples/first-app/source.rmt',
      config: configPath,
      out: outDir,
      write: true
    }, { rootDir });
    context.assert(writeReport.schema === MARACA_TUNE_REPORT_SCHEMA && writeReport.ok, 'tune --write succeeds with report schema');
    context.assert(writeReport.candidateCount === 12, 'tune evaluates all twelve candidates');
    context.assert(writeReport.candidates.every((candidate) => candidate.toolchain === 'rollup-terser'), 'every candidate uses Rollup and Terser');
    context.assert(writeReport.selected && fs.existsSync(configPath), 'tune writes selected config');
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    context.assert(config.schema === MARACA_BUILD_CONFIG_SCHEMA && config.configFingerprint, 'written config is fingerprinted');
    const checkReport = await tuneMaracaBuild({
      source: 'demos/xtendrmt/examples/first-app/source.rmt',
      config: configPath,
      out: outDir,
      check: true
    }, { rootDir });
    context.assert(checkReport.ok && checkReport.status === 'checked' && checkReport.configMatches, 'tune --check reproduces selection');
    const overridePlan = createMaracaBuildPlan({ config: configPath, profile: 'production' }, { rootDir });
    context.assert(overridePlan.profile === 'production', 'explicit CLI-style option overrides config selection');
    const driftConfigPath = path.join(tempDir, 'drift.config.json');
    fs.writeFileSync(driftConfigPath, `${JSON.stringify({ ...config, sourceFingerprint: '0'.repeat(64) }, null, 2)}\n`);
    const driftPlan = createMaracaBuildPlan({ config: driftConfigPath, source: 'demos/xtendrmt/examples/first-app/source.rmt' }, { rootDir });
    context.assert(driftPlan.diagnostics.some((diagnostic) => diagnostic.code === 'xtend.maraca.build_config_source_drift'), 'source fingerprint drift blocks build plan');
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
  return context.result({ schema: MARACA_TUNE_REPORT_SCHEMA });
}

function runDocsShellCatfoodingSuite(options = {}) {
  const rootDir = resolveRootDir(options.rootDir || path.resolve(__dirname, '..', '..'));
  const context = createSuiteContext({ id: 'docs-shell-catfooding', label: 'Docs shell catfooding' });
  const menu = readJson('docs/menu.json', rootDir);
  const navigation = readJson('docs/navigation.json', rootDir);
  const performanceBaseline = readJson('tests/docs/fixtures/docs-shell-catfooding-performance-baseline.json', rootDir);
  const trunkSections = new Set(navigation.trunks.flatMap((trunk) => trunk.sections.map((section) => `${trunk.id}:${section.id}`)));
  context.assert(navigation.schema === 'xtend.docs.navigation.v1' && navigation.trunks.length === 6, 'navigation contract exposes six task trunks');
  context.assert(menu.length === EXPECTED_CANONICAL_SLUG_COUNT, 'menu keeps the canonical bilingual article count');
  context.assert(menu.every((entry) => entry.trunk && entry.section && trunkSections.has(`${entry.trunk}:${entry.section}`)), 'every article has exactly one valid primary trunk and section');
  context.assert(menu.every((entry) => entry.keywords && entry.keywords.de.length && entry.keywords.en.length), 'every article exposes DE and EN keywords');
  context.assert(performanceBaseline.schema === 'xtend.docs.shell-performance-baseline.v1' && performanceBaseline.regressionLimit === 0.05, 'browser baseline locks the five-percent FCP and transfer regression limit');
  context.assert(['de-desktop', 'en-mobile'].every((id) => performanceBaseline.scenarios[id] && performanceBaseline.scenarios[id].sampleCount === 3), 'browser baseline records three pre-refactor samples per target viewport');

  ['de', 'en'].forEach((locale) => {
    const compactPath = `docs/generated/search/${locale}.compact.json`;
    const fulltextPath = `docs/generated/search/${locale}.fulltext.json`;
    const compactText = readText(compactPath, rootDir);
    const fulltextText = readText(fulltextPath, rootDir);
    const compact = JSON.parse(compactText);
    const fulltextManifest = JSON.parse(fulltextText);
    const shardTexts = (fulltextManifest.shards || []).map(shard => readText(`docs/generated/search/${shard.file}`, rootDir));
    const fulltext = { ...fulltextManifest, entries: shardTexts.flatMap(text => JSON.parse(text).entries) };
    context.assert(compact.schema === 'xtend.docs.search-index.v1' && compact.entryCount === EXPECTED_CANONICAL_SLUG_COUNT, `${locale} compact index has contract and full inventory`);
    context.assert(fulltext.schema === 'xtend.docs.search-fulltext-manifest.v2' && fulltext.entryCount === EXPECTED_CANONICAL_SLUG_COUNT, `${locale} fulltext index has contract and full inventory`);
    context.assert(zlib.gzipSync(compactText, { level: 9 }).length <= 25 * 1024, `${locale} compact index stays within 25 KiB gzip`);
    for (const [query, slug] of [['FastPass', 'maraca-fastpass-abort-boundary'], ['Hydrangea', 'rmt-jit-hydrangea']]) {
      const article = compact.entries.find(entry => entry.slug === slug);
      context.assert(Boolean(article) && JSON.stringify(article).includes(query), `${locale} compact index discovers ${query}`);
      context.assert(fulltext.entries.some(entry => entry.slug === slug && entry.body), `${locale} full-text index retains ${query} content`);
    }
    context.assert(shardTexts.length > 0 && shardTexts.every(text => zlib.gzipSync(text, { level: 9 }).length <= 150 * 1024), `${locale} fulltext index stays within 150 KiB gzip`);
  });

  const source = readText('docs/xtendrmt-docs-document-v2.rmt', rootDir);
  const compileResult = compileRmtVNextSource({ text: source, filePath: 'docs/xtendrmt-docs-document-v2.rmt' });
  const searchSources = compileResult.coreDocument && compileResult.coreDocument.searchSources || [];
  context.assert(compileResult.ok && searchSources.length === 2, 'Docs RMT source compiles two locale search sources');
  context.assert(searchSources.every((entry) => entry.debounceMs === 80 && entry.resultLimit === 8 && entry.fallbackThreshold === 0.6), 'AOT search policy locks debounce, limit and fallback');

  const shellRuntime = readText('docs/utils/docs-shell-runtime.mjs', rootDir);
  const pageLoader = readText('docs/utils/page/route-controller.mjs', rootDir);
  const indexPhp = readText('docs/index.php', rootDir);
  const docsHtaccess = readText('docs/.htaccess', rootDir);
  const docsDevRouter = readText('docs/dev-router.php', rootDir);
  const germanComponentsIndex = readText('docs/de/components/index.php', rootDir);
  const englishComponentsIndex = readText('docs/en/components/index.php', rootDir);
  const routerSource = readComponentSource('components/xrouter.js', rootDir);
  const dialogSource = readComponentSource('components/xdialog.js', rootDir);
  const modalSource = readComponentSource('components/xmodal.js', rootDir);
  const workflow = readText('.github/workflows/xtend-default-gates.yml', rootDir);
  const nightlyWorkflow = readText('.github/workflows/xtend-nightly-build.yml', rootDir);
  const browserSmoke = readText('scripts/smoke_docs_shell_catfooding.mjs', rootDir);
  const packageManifest = readJson('package.json', rootDir);
  const forbiddenShellPatterns = [/\.addEventListener\s*\(/u, /document\.createElement\s*\(/u, /\.replaceChildren\s*\(/u, /\.innerHTML\s*=/u, /\beval\s*\(/u, /new\s+Function\s*\(/u, /https?:\/\//u];
  context.assert(forbiddenShellPatterns.every((pattern) => !pattern.test(shellRuntime)), 'AppRuntime shell contains no free listeners, DOM builders, HTML sinks, eval or remote code');
  context.assert(!pageLoader.includes('createFallbackSearchShell') && !pageLoader.includes('wireSearchForm') && !pageLoader.includes('renderMenu()'), 'page host no longer owns legacy search or navigation runtimes');
  context.assert(indexPhp.includes('/docs/utils/dev-api.js') && indexPhp.includes('/docs/utils/docs-shell-runtime.mjs'), 'SSR host installs DEV API and AppRuntime shell');
  context.assert(indexPhp.includes("$normalizedSlug === 'components' ? $path . '/' : $path") && shellRuntime.includes("normalizedSlug === 'components' ? '/' : ''") && pageLoader.includes("normalizedSlug === 'components' ? '/' : ''"), 'PHP and browser route builders agree on the canonical trailing-slash components article');
  context.assert(docsHtaccess.includes('RewriteRule ^(de|en)/components$ $1/components/ [R=308,END,NE]') && docsHtaccess.includes('RewriteRule ^(de|en)/components/$ index.php [END,QSA]'), 'Apache resolves the physical components directory collision before its real-directory bypass');
  context.assert(docsDevRouter.includes("preg_match('#^/docs/(de|en)/components$#") && docsDevRouter.includes("'/components/', true, 308"), 'Local PHP routing mirrors the canonical components redirect');
  context.assert([germanComponentsIndex, englishComponentsIndex].every((source) => source.includes("$_SERVER['SCRIPT_NAME'] = '/docs/index.php'") && source.includes("require $_SERVER['SCRIPT_FILENAME']")), 'Localized components directories delegate their Plesk index request to the canonical PHP SSR host');
  context.assert(indexPhp.includes('/docs/utils/docs-shell-runtime.mjs?v=<?= $xtendAssetVersionAttr ?>'), 'SSR host cache-busts the Docs shell runtime with the shared asset version');
  context.assert(indexPhp.includes("'data-docs-home-logo' => true") && indexPhp.includes("docsBuildHistoryRoutePath('readme', $pageLocale"), 'SSR header logo uses x-link with a localized Docs home route');
  context.assert(indexPhp.includes('minmax(18.75rem, 1fr) minmax(20rem, 48rem) minmax(15rem, 1fr) 44px') && indexPhp.includes('max-width: 48rem;'), 'Docs header reserves a wide centered desktop search track');
  context.assert(indexPhp.includes('.docs-search-popover::part(trigger)') && indexPhp.includes('.docs-search-popover::part(root)'), 'Docs search expands the visible popover trigger and results panel with the centered track');
  context.assert(indexPhp.includes('--docs-navigation-item-surface:') && indexPhp.includes('.docs-menu-shell x-link[role="menuitem"]'), 'Docs task navigation scopes neutral menuitem surfaces instead of inheriting the global button palette');
  context.assert(!indexPhp.includes('docsMenuIconForSlug') && !indexPhp.includes('docs-menu-link-icon') && !shellRuntime.includes('function iconFor(entry)') && !shellRuntime.includes("component('x-icon', {\n      class: 'docs-menu-link-icon'"), 'SSR and AppRuntime main navigation render a uniform label-only article list');
  context.assert(indexPhp.includes('grid-template-columns: minmax(0, 1fr);'), 'Label-only navigation links retain a full-width single-column layout');
  context.assert(indexPhp.includes('$sectionSplitIndex = (int) ceil(count($sectionNodes) / 2);') && indexPhp.includes("'class' => 'docs-active-trunk-column'") && shellRuntime.includes('const splitIndex = Math.ceil(sections.length / 2);') && shellRuntime.includes("class: 'docs-active-trunk-column'"), 'SSR and AppRuntime partition navigation sections into the same deterministic order-preserving columns');
  context.assert(indexPhp.includes('.docs-active-trunk-column {') && indexPhp.includes('align-content: start;'), 'Docs navigation columns own independent vertical flow without runtime positioning');
  context.assert(indexPhp.includes('--xtend-link-current-indicator: transparent;') && indexPhp.includes('--link-active-decoration: none;') && indexPhp.includes('box-shadow: none;'), 'Docs task navigation keeps the active rail outside the x-link label');
  const searchResultStyles = indexPhp.slice(indexPhp.indexOf('.docs-search-result::part(link)'), indexPhp.indexOf('.docs-search-status[hidden]'));
  context.assert(searchResultStyles.includes('--xtend-link-current-indicator: transparent;') && searchResultStyles.includes('--link-active-decoration: none;') && searchResultStyles.includes('box-shadow: none;'), 'Docs search keeps one outer highlight rail without an inner x-link indicator');
  context.assert(indexPhp.includes('@media (max-width: 1100px)') && indexPhp.includes('"brand actions trigger" "search search search"'), 'Docs search moves to a centered full-width row before header actions become constrained');
  context.assert(shellRuntime.includes('window.XTendFabric.createXtendFabric') && shellRuntime.includes('fabric.createTelemetrySnapshot({'), 'AppRuntime shell owns Fabric and telemetry directly');
  context.assert(shellRuntime.includes("XUtils.on(window, 'xtend-api-ready'") && shellRuntime.includes("XUtils.on(document, 'theme-api-ready'"), 'Theme controls defer through XTend readiness events instead of boot-time polling');
  context.assert(shellRuntime.includes('router.registerRoutes(records, {') && shellRuntime.includes("render: false"), 'AppRuntime registers the full route table after SSR without forcing a second render');
  context.assert(shellRuntime.includes("'data-docs-navigation-activation', 'adopted'") && shellRuntime.includes('syncNavigationState(root, entries, activeEntry, activeTrunk, activeSection)'), 'AppRuntime adopts the complete SSR navigation instead of replaying its initial render');
  context.assert(shellRuntime.includes("return element('a', {") && shellRuntime.includes("'is-x-link': 'true'") && shellRuntime.includes("'data-xtend-component': 'x-link'"), 'AppRuntime navigation keeps progressive native anchors when a trunk must be rendered');
  context.assert(indexPhp.includes('x-link,x-input,x-form,x-header,x-hero,x-router,x-footer'), 'Docs preload keeps the router and XLink enhancement available while the resumed document is adopted');
  context.assert(routerSource.includes("node.tagName === 'A'") && routerSource.includes("node.hasAttribute('is-x-link')"), 'XRouter progressively enhances resumed native XLink anchors in content and related links');
  context.assert(shellRuntime.includes("XUtils.on(window, 'xtend-docs-locale-transition'") && pageLoader.includes('shellRuntime.prepareLocaleRoutes(normalized)'), 'locale intent registers target routes before x-router navigation');
  context.assert(pageLoader.includes('function getExactLocalizedDocsMap') && pageLoader.includes("getExactLocalizedDocsMap('xtendDocsLocalizedPages', normalizedLocale)"), 'lazy article cache never treats an unloaded locale as a fallback-locale cache hit');
  context.assert(pageLoader.includes('descriptor: options.descriptor ||') && pageLoader.includes("'data-demo-action': 'open-modal'") && pageLoader.includes("'data-demo-action': 'open-dialog'"), 'Dialog and modal RMT demo descriptors materialize their x-button triggers with the overlay targets');
  context.assert(pageLoader.includes("'data-demo-action': 'toast', variant: 'primary'") && pageLoader.includes("children: ['Toast anzeigen']"), 'Toast demo descriptor materializes an x-button instead of an inline x-toast in the sidebar');
  context.assert(pageLoader.includes("attributes: { id: 'docs-demo-tooltip', placement: 'top', label: 'Tooltip' }") && pageLoader.includes("'data-demo-action': 'toggle-tooltip'") && pageLoader.includes("actions: ['toggle-tooltip']"), 'Tooltip demo descriptor materializes an actionable x-button through the supported trigger slot');
  context.assert(dialogSource.includes('grid-template-areas:') && dialogSource.includes('"title close"') && dialogSource.includes('grid-area: close;') && dialogSource.includes('position: static;'), 'x-dialog uses a stable grid chrome row for title and close control');
  context.assert(modalSource.includes('grid-template-areas:') && modalSource.includes('"title close"') && modalSource.includes('grid-area: close;') && modalSource.includes('position: static;'), 'x-modal uses the same stable grid chrome row for title and close control');
  context.assert(pageLoader.includes('async function hydrateDocsComponentPreview') && pageLoader.includes("source: 'docs.component-demo'") && pageLoader.includes("'xtend-docs-component-demo-hydrated'"), 'Component demo islands hydrate their rendered XTend dependency tree through the public loader contract');
  context.assert(
    pageLoader.includes('function createDocsScheduleDisposer(handle, reason)')
      && pageLoader.includes("handle.cancel(reason)")
      && pageLoader.includes("idleDisposer = null;\n      run('visible-idle');"),
    'Route-scoped idle islands adapt kernel scheduler handles to cancellation disposers before activation'
  );
  const routeFragmentCommitIndex = pageLoader.indexOf('Object.assign(shell, adoptedNextShell)');
  const routedDemoScheduleIndex = pageLoader.indexOf("measuredLane('idle', demoSchedule, 'component-demo.render'", routeFragmentCommitIndex);
  const routedDemoVisibilityOwnerIndex = pageLoader.lastIndexOf(
    'scheduleDocsVisibleOrIntentIsland(shell.mdContent',
    routedDemoScheduleIndex
  );
  context.assert(
    pageLoader.includes("if (hadShell && shell.demoSlot) renderDocsComponentDemo(shell.demoSlot, '')")
      && routeFragmentCommitIndex >= 0
      && routedDemoVisibilityOwnerIndex > routeFragmentCommitIndex
      && routedDemoVisibilityOwnerIndex < routedDemoScheduleIndex
      && routedDemoScheduleIndex > routeFragmentCommitIndex,
    'Route navigation clears a reused component demo and schedules its hidden slot from the visible article owner after resumable shell commit'
  );
  context.assert(
    browserSmoke.includes('de-xtoggle-demo-spa-navigation')
      && browserSmoke.includes("schema: 'xtend.docs.component-demo-spa-navigation.v1'")
      && browserSmoke.includes("routedDemo.navigationEntryCount === 1")
      && browserSmoke.includes("routedDemo.islandState === 'ready'"),
    'ChromeDriver shell smoke covers x-toggle demo hydration after client-side SPA navigation'
  );
  context.assert(pageLoader.includes('Dialog-Surface für bestätigende UI-Flows.') && pageLoader.includes('XTend Modal läuft in der Docs Shell.') && !pageLoader.includes('Dialog-Surface fuer bestaetigende UI-Flows.') && !pageLoader.includes('XTend Modal laeuft in der Docs Shell.'), 'Dialog and modal demo copy preserves localized German umlauts');
  const localizedPayloadBlock = pageLoader.slice(pageLoader.indexOf('function loadDocsParsedownContent'), pageLoader.indexOf('function prefetchDocsLocalePage'));
  context.assert(!localizedPayloadBlock.includes('window.xtendDocsPages'), 'localized payload loading never reads the language-neutral legacy page cache');
  context.assert(routerSource.includes('const documentTitle = explicitDocumentTitle || templatedTitle'), 'x-router preserves explicit document titles instead of applying a second template suffix');
  context.assert(indexPhp.includes('$activeMeta = $localizedAllPagesMeta[$pageLocale][$activeSlug]'), 'SSR shell materializes only the active route before hydration');
  context.assert(indexPhp.includes("'class' => 'docs-related-list'") && pageLoader.includes('ensureDocsRelatedSidebarScaffold(relatedSlot)'), 'SSR adoption preserves the Read Further heading and related-link grid scaffold');
  context.assert(!indexPhp.includes('/docs/utils/fabric-runtime.js'), 'SSR host does not load the retired Docs Fabric parallel runtime');
  context.assert(!indexPhp.includes("document.addEventListener('DOMContentLoaded'"), 'SSR HTML contains no imperative inline shell controller');
  context.assert(indexPhp.includes('window.xtendDocsLocalizedPages = Object.create(null);') && indexPhp.includes('window.xtendDocsPages = Object.create(null);'), 'SSR bootstrap does not embed the bilingual Parsedown corpus');
  context.assert(indexPhp.includes("worker-src 'self' blob:"), 'CSP permits only local/blob prewarm worker source');
  context.assert(fs.existsSync(resolveRepoPath('scripts/smoke_docs_shell_catfooding.mjs', rootDir)), 'ChromeDriver shell smoke exists');
  context.assert(browserSmoke.includes("process.argv.includes('--capture-baseline')"), 'ChromeDriver shell smoke can reproduce the pre-refactor performance baseline');
  context.assert(browserSmoke.includes('visibleBeforeDefinition') && browserSmoke.includes('hiddenAfterDefinition'), 'ChromeDriver shell smoke verifies the server skeleton across the XRouter definition boundary');
  context.assert(!indexPhp.includes("'inert' => ''") && browserSmoke.includes('progressiveWhileAdoptionPending'), 'SSR content stays selectable and natively interactive while XRouter verifies its adoption proof');
  context.assert(browserSmoke.includes('navigateHomeViaLogo') && browserSmoke.includes('exerciseSkeletonHardening') && browserSmoke.includes('skeletonHardening.retainedOverlayHidden') && browserSmoke.includes('skeletonHardening.heightDelta <= 0.5') && browserSmoke.includes('switchDocsLocale') && browserSmoke.includes('searchGeometry.centerDelta'), 'ChromeDriver shell smoke covers logo navigation, locale title ownership, centered search geometry and layout-stable skeleton recovery');
  context.assert(browserSmoke.includes('search.presentation.textContrast >= 4.5') && browserSmoke.includes('fallbackSearch.presentation.maxLongTaskMs <= 120'), 'ChromeDriver shell smoke enforces search contrast and compact/fulltext main-thread budgets');
  context.assert(shellRuntime.includes('function activateHighlightedSearchResult(results)') && shellRuntime.includes("XUtils.on(results, 'menu-item-clicked'") && shellRuntime.includes("event.key === 'Enter'") && !shellRuntime.includes("components/xcommand"), 'Docs search activates highlighted results through the resident AppRuntime/menu route path without loading XCommand separately');
  context.assert(browserSmoke.includes('activateHighlightedSearchResult') && browserSmoke.includes("entry?.command?.command === 'docs.route.navigate'") && browserSmoke.includes("enterNavigation.inputSource === 'keyboard'") && browserSmoke.includes('enterNavigation.selectedActive && hasNoInternalLinkIndicator(enterNavigation)'), 'ChromeDriver shell smoke verifies keyboard Enter telemetry and a single indicator on the active native search result');
  context.assert(browserSmoke.includes('exerciseNavigationSurface') && browserSmoke.includes('navigationAppearances.every((entry) => entry && entry.contrast >= 4.5)') && browserSmoke.includes('inactiveUsesPrimarySurface'), 'ChromeDriver shell smoke enforces navigation contrast, active-state distinction and primary-surface isolation');
  context.assert(browserSmoke.includes('navigationIconCount === 0') && browserSmoke.includes("querySelectorAll('[data-docs-menu-link] x-icon')"), 'ChromeDriver shell smoke rejects article icons after SSR adoption and AppRuntime navigation');
  context.assert(browserSmoke.includes('runHydrateFallbackNavigationRegression') && browserSmoke.includes("XTEND_DOCS_RESUME_PRIVATE_KEY_FILE: ''") && browserSmoke.includes("initial.activation === 'adopted'") && browserSmoke.includes('routed.activation === \'rendered\''), 'ChromeDriver shell smoke covers missing-key hydration with adopted and routed progressive navigation');
  context.assert(browserSmoke.includes("entry.internalBoxShadow === 'none'") && browserSmoke.includes("entry.internalTextDecoration === 'none'"), 'ChromeDriver shell smoke rejects duplicate active indicators inside navigation labels');
  context.assert(browserSmoke.includes('runMaracaRouteRegression') && browserSmoke.includes('result.maxLongTaskMs <= 1000') && browserSmoke.includes('activeSkeletonCount === 0'), 'ChromeDriver shell smoke blocks Maraca menu feedback stalls and stale skeleton layers');
  context.assert(browserSmoke.includes('runInitialRouteLayoutStability') && browserSmoke.includes("slug: 'rmt-animation-engine'") && browserSmoke.includes("slug: 'native-first-authoring-guide'") && browserSmoke.includes("slug: 'xtend-dev-surface'") && browserSmoke.includes("slug: 'xtend-dev-api'") && browserSmoke.includes("slug: 'hydration-policies'"), 'ChromeDriver shell smoke measures representative direct-entry routes including the DEV API and hydration references');
  context.assert(browserSmoke.includes("slug: 'learn-rmt-playground'") && browserSmoke.includes('inspectPlaygroundSkeleton') && browserSmoke.includes('playgroundSkeletonCount === 0'), 'ChromeDriver shell smoke rejects route skeleton artifacts inside the RMT Playground workspace');
  context.assert(browserSmoke.includes("id: 'de-xdialog-demo-desktop'") && browserSmoke.includes("id: 'de-xmodal-demo-desktop'") && browserSmoke.includes('inspectOverlayDemo') && browserSmoke.includes("target.snapshot().open"), 'ChromeDriver shell smoke verifies localized overlay demo triggers, hydration and opening behavior');
  context.assert(browserSmoke.includes("id: 'de-xtoast-demo-desktop'") && browserSmoke.includes('inspectToastDemo') && browserSmoke.includes("containerParent === 'body'") && browserSmoke.includes("surface === 'toast-stack'"), 'ChromeDriver shell smoke verifies toast activation into the document-level toast stack');
  context.assert(["de-xdrawer-demo-desktop", "de-xpopover-demo-desktop", "de-xtooltip-demo-desktop", "de-xlightbox-demo-desktop"].every((id) => browserSmoke.includes(`id: '${id}'`)) && browserSmoke.includes('inspectActivatableDemo'), 'ChromeDriver shell smoke exercises every externally activatable sidebar demo through x-button');
  context.assert(browserSmoke.includes("chrome.display === 'grid'") && browserSmoke.includes("chrome.gridTemplateAreas.includes('title close')") && browserSmoke.includes('chrome.titleCloseTopDelta <= 2'), 'ChromeDriver shell smoke verifies aligned dialog and modal grid chrome');
  context.assert(browserSmoke.includes('finalSnapshot.layoutShift <= 0.01') && browserSmoke.includes('result.layoutShift <= 0.01'), 'ChromeDriver shell smoke enforces measured CLS across initial, interaction and Maraca regression paths');
  context.assert(browserSmoke.includes('regionGeometry.heroMainGap >= minimumRegionGap') && browserSmoke.includes('regionGeometry.articleSidebarTopDelta <= 1'), 'ChromeDriver shell smoke enforces visible region spacing and desktop column alignment');
  context.assert(browserSmoke.includes('relatedLayout.rowGap >= 7.9') && browserSmoke.includes('relatedLayout.minAdjacentGap >= 7.9') && browserSmoke.includes('relatedLayout?.headingVisible'), 'ChromeDriver shell smoke enforces Read Further heading visibility and button spacing');
  context.assert(browserSmoke.includes("id: 'de-maraca-brand-wide'") && browserSmoke.includes("id: 'de-maraca-brand-compact'") && browserSmoke.includes("expectedBrandPresentation: 'logo-only'"), 'ChromeDriver shell smoke covers full and logo-only header branding at the reported compact widths');
  context.assert(browserSmoke.includes('expanded navigation indicators do not point upward') && browserSmoke.includes('collapsed navigation indicators do not point downward') && browserSmoke.includes('new DOMMatrixReadOnly(transform)'), 'ChromeDriver shell smoke verifies semantic disclosure indicator directions');
  context.assert(browserSmoke.includes('assertSingleCurrentArticle') && browserSmoke.includes('expected exactly one current article link') && browserSmoke.includes('current page is not uniquely marked inside its expanded section') && browserSmoke.includes("slug: 'a11y-keyboard-smokes'") && browserSmoke.includes('inspectNavigation: true'), 'ChromeDriver shell smoke enforces one route-matching current article inside its expanded section');
  context.assert(browserSmoke.includes('navigation sections do not flow independently within two stable columns') && browserSmoke.includes('maxInternalColumnGap <= 9') && browserSmoke.includes('navigationSurface.columnsStacked') && browserSmoke.includes('sectionOrderPreserved'), 'ChromeDriver shell smoke verifies independent desktop columns, stable mobile stacking and preserved section order');
  context.assert(browserSmoke.includes('titleAriaHidden === null') && browserSmoke.includes("titlePosition === 'absolute'"), 'ChromeDriver shell smoke keeps collapsed brand text accessible and visually hidden');
  context.assert(require("../utils/test-catalog").workflowHasScript(workflow, "test:docs-shell-catfooding:report") && workflow.includes('xtend-docs-shell-catfooding-report.json'), 'default CI runs and uploads the Catfooding report');
  context.assert(nightlyWorkflow.includes('id: docs_shell_catfooding') && nightlyWorkflow.includes('Docs Shell catfooding gate failed'), 'nightly CI treats Catfooding evidence as required');
  context.assert(packageManifest.xtend.docsPhpSsrPerformanceBudget.htmlBudgetBytes === 256 * 1024, 'package metadata locks the compact 256 KiB SSR HTML budget');
  return context.result({ articleCount: menu.length, trunkCount: navigation.trunks.length });
}

function printDocsShellCatfoodingReport(result) {
  printSuiteReport(result, {
    successTitle: `${result.label} suite passed.`,
    failureTitle: `${result.label} suite failed:`
  });
}

module.exports = {
  printDocsShellCatfoodingReport,
  runDocsShellCatfoodingSuite,
  runMaracaTuneSuite,
  runRmtPrewarmWorkerSearchSuite,
  runRmtSearchRuntimeSuite,
  runXtendLoaderSkeletonProfilesSuite
};
