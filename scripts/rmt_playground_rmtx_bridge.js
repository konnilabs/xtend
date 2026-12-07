'use strict';

const ts = require('typescript');
const { executeToolingBridgeOperation } = require('../tools/tooling-bridge');
const FILE = 'docs/rmt-playground-source.rmtx';
const PROFILE = Object.freeze({ syntax: 'rmtx', version: '8.0.0' });
const SDK = new Set(['@ccslabs/xtend/rmt-language/rmtx', '@ccslabs/xtend-compiler/rmt-language/rmtx']);
const ELEMENTS = new Set(['section', 'div', 'p', 'span', 'article', 'ul', 'li', 'output', 'strong', 'button', 'h1', 'h2', 'h3', 'label']);
const COMPONENTS = new Set(['x-button', 'x-header', 'x-status', 'x-alert', 'x-progress', 'x-spinner']);
const OPERATORS = new Set(['Program', 'State', 'Action', 'Input', 'Reduce', 'Surface', 'Lane', 'Mount', 'Hydrate', 'Suspend', 'Resume', 'Invalidate', 'Dispose', 'Prewarm', 'Recycle', 'Detach', 'Reattach', 'View', 'Element', 'Text', 'When', 'Repeat', 'Component', 'Slot', 'On']);

function inspectPlaygroundSource(source) {
  const file = ts.createSourceFile(FILE, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const diagnostics = [];
  let elements = 0, repeats = 0, largestArray = 1;
  function reject(node, message) {
    diagnostics.push({ code: 'docs.rmtx.playground.policy', source: 'rmtx', severity: 'error', message, filePath: FILE,
      range: { start: file.getLineAndCharacterOfPosition(node.getStart(file)), end: file.getLineAndCharacterOfPosition(node.end) } });
  }
  function visit(node) {
    if (ts.isImportDeclaration(node) && (!ts.isStringLiteral(node.moduleSpecifier) || !SDK.has(node.moduleSpecifier.text))) {
      reject(node, 'The browser playground accepts only the RMTX authoring SDK import. Use a local project for other imports.');
    }
    if (ts.isArrayLiteralExpression(node)) largestArray = Math.max(largestArray, node.elements.length);
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      elements++;
      const operator = node.tagName.getText(file).split('.').pop();
      const attributes = new Map(node.attributes.properties.filter(ts.isJsxAttribute).map(attr => [attr.name.getText(file), attr.initializer]));
      const literal = name => ts.isStringLiteral(attributes.get(name)) ? attributes.get(name).text : null;
      if (!OPERATORS.has(operator)) reject(node, 'This operator requires a local project; the browser host admits native views, scalar Actions and lifecycle operations only.');
      if (operator === 'Element' && !ELEMENTS.has(literal('tag'))) reject(node, 'This native element is outside the browser preview allowlist.');
      if (operator === 'Component' && !COMPONENTS.has(literal('tag'))) reject(node, 'This component requires a local host. The playground supports x-button, x-header, x-status, x-alert, x-progress and x-spinner.');
      if (operator === 'Surface' && !ELEMENTS.has(literal('component'))) reject(node, 'The preview requires a native container element.');
      if (operator === 'Effect') reject(node, 'Host effects require a local project. Use Model reducers in the playground.');
      if (operator === 'Input' && !['string', 'number', 'boolean'].includes(literal('type'))) reject(node, 'The playground admits scalar Action inputs only.');
      if (operator === 'Repeat') repeats++;
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  // A conservative preflight bounds even nested repeats before allocating DOM.
  // Scalar event inputs cannot grow the initial collection graph.
  if (elements * Math.pow(largestArray, repeats) > 1000) reject(file, 'The native preview exceeds its 1000-node expansion budget.');
  return diagnostics;
}

async function executeRmtxPlayground(envelope = {}, options = {}) {
  const source = String(envelope.payload?.source || '');
  const operation = envelope.operation === 'language-diagnostics' ? 'language-diagnostics' : 'compile';
  const rootDir = options.rootDir || process.cwd();
  const diagnostics = Buffer.byteLength(source) > 65536
    ? [{ code: 'docs.rmt.playground.source_too_large', severity: 'error', message: 'The playground source is larger than 64 KB.' }]
    : inspectPlaygroundSource(source);
  const result = { ok: false, status: 'blocked', sourceProfile: PROFILE, languageMode: 'rmtx', filePath: FILE, diagnostics, coreJson: null, nativePreview: null };
  const response = () => {
    result.diagnostics = result.diagnostics.map(diagnostic => ({ ...diagnostic,
      message: String(diagnostic.message || '').split(rootDir).join('[project]'),
      ...(diagnostic.filePath || diagnostic.uri ? { filePath: FILE, uri: 'xtend-playground:///' + FILE } : {})
    }));
    return { schema: 'xtend.compiler.tooling-bridge-response.v2', bridgeSchema: 'xtend.compiler.tooling-bridge.v2', ok: result.ok, status: result.status, diagnostics: result.diagnostics, result };
  };
  if (diagnostics.length) return response();
  const payload = { source, filePath: FILE, sourceSyntax: 'rmtx', rmtxSyntaxVersion: PROFILE.version };
  const run = (operation, extra = {}) => executeToolingBridgeOperation({ schema: 'xtend.compiler.tooling-bridge.v2', operation, payload: { ...payload, ...extra } }, { rootDir });
  const useJit = envelope.payload?.backend === 'hydrangea' && operation === 'compile';
  const compiled = await run(useJit ? 'jit-compile' : operation, useJit ? { safePreview: false, maraca: false } : {});
  const data = useJit ? compiled.result?.compile : compiled.result;
  Object.assign(result, { ok: compiled.ok, status: compiled.status, diagnostics: compiled.diagnostics || [], coreJson: data?.coreJson || null });
  if (result.ok && operation === 'compile') {
    // Inspection plans returned by the generic bridge redact AST pointers. A
    // runtime requires those validated identities. Build through the same public
    // Maraca API, then select only runtime data fields, never host paths. This
    // is a single-file host: project/semantic validation already ran above;
    // imports/providers are refused before any project work. The native planner
    // uses the same validated raw frontend without repeating TypeScript work.
    const nativePlan = require('../xtend-maraca').createMaracaBuildPlan({
      sourceText: source, virtualSourcePath: FILE, sourceSyntax: 'rmtx', rmtxSyntaxVersion: PROFILE.version,
      profile: 'debug', orchestration: 'strict', kernel: 'strict', hydration: 'off', validation: 'off', transitions: 'off', services: false, pwa: false
    }, { rootDir, inspectToolchain: false });
    const planned = { ok: nativePlan.ok, status: nativePlan.status, diagnostics: nativePlan.diagnostics, plan: nativePlan };
    const fields = ['schema', 'ok', 'sourceHash', 'orchestration', 'kernel', 'hydration', 'validation', 'transitions', 'events', 'surfaces', 'state', 'xtensionBindings', 'xtensionComposition'];
    const plan = planned.ok ? Object.fromEntries(fields.filter(key => Object.hasOwn(planned.plan, key)).map(key => [key, planned.plan[key]])) : null;
    result.nativePreview = { schema: 'xtend.docs.rmtx.native-preview.v1', ok: planned.ok, status: planned.status, diagnostics: planned.diagnostics || [], plan };
  }
  return response();
}

if (require.main === module) {
  let body = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => { body += chunk; });
  process.stdin.on('end', async () => {
    try {
      const response = await executeRmtxPlayground(JSON.parse(body));
      // PHP's associative decoder collapses {} into []. Carry the typed runtime
      // plan as JSON across that boundary; the host restores object decoding.
      const native = response.result?.nativePreview;
      if (native?.plan) { native.planJson = JSON.stringify(native.plan); delete native.plan; }
      process.stdout.write(JSON.stringify(response) + '\n');
    }
    catch (error) { process.stdout.write(JSON.stringify({ schema: 'xtend.compiler.tooling-bridge-response.v2', ok: false, status: 'bridge-error', diagnostics: [{ code: 'docs.rmtx.playground.bridge', severity: 'error', message: error.message }] }) + '\n'); process.exitCode = 1; }
  });
}
module.exports = { executeRmtxPlayground, inspectPlaygroundSource };
