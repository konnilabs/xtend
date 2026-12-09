'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('node:crypto');
const { createRequire } = require('node:module');
const { createPositiveResultCache } = require('./rmt-kernel-lab-cache');
const parsedSourceCache = createPositiveResultCache(256, 4 * 1024 * 1024);

function parseSource(source, sourcePath) {
  source = String(source);
  const cacheKey = crypto.createHash('sha256').update(sourcePath).update('\0').update(source).digest('hex');
  const cached = parsedSourceCache.get(cacheKey);
  if (cached) return cached;
  const ts = createRequire(path.resolve(__dirname, '../../package.json'))('typescript');
  const tree = ts.createSourceFile(sourcePath, String(source), ts.ScriptTarget.Latest, true,
    sourcePath.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS);
  const imports = [];
  const directHostReferences = [];
  const hostNames = new Set(['globalThis', 'window', 'document', 'self', 'Date', 'performance',
    'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask',
    'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback',
    'AbortController', 'Worker', 'SharedWorker', 'navigator', 'localStorage', 'sessionStorage',
    'indexedDB', 'fetch', 'XMLHttpRequest']);
  const addImport = (node, argument, kind) => imports.push({
    specifier: argument && (ts.isStringLiteralLike(argument)) ? argument.text : null,
    start: argument ? argument.getStart(tree) : node.getStart(tree),
    end: argument ? argument.getEnd() : node.getEnd(),
    kind, line: tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1
  });
  const visit = (node) => {
    if (ts.isImportDeclaration(node)) addImport(node, node.moduleSpecifier, 'import');
    if (ts.isExportDeclaration(node) && node.moduleSpecifier) addImport(node, node.moduleSpecifier, 'reexport');
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) addImport(node, node.argument.literal, 'type-import');
    if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      addImport(node, node.moduleReference.expression, 'require');
    }
    if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword
      || (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      addImport(node, node.arguments[0], node.expression.kind === ts.SyntaxKind.ImportKeyword ? 'dynamic-import' : 'require');
    }
    if (ts.isIdentifier(node) && hostNames.has(node.text)) {
      const parent = node.parent;
      // Members of an injected host port and object keys are not ambient host reads.
      const propertyName = (ts.isPropertyAccessExpression(parent) && parent.name === node)
        || ((ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent)
          || ts.isPropertySignature(parent) || ts.isMethodSignature(parent)) && parent.name === node);
      if (!propertyName) directHostReferences.push({ name: node.text,
        line: tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1 });
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  const result = { imports, directHostReferences, syntaxErrors: tree.parseDiagnostics.map((diagnostic) => ({
    line: tree.getLineAndCharacterOfPosition(diagnostic.start || 0).line + 1,
    message: ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')
  })) };
  if (!result.syntaxErrors.length) parsedSourceCache.set(cacheKey, result);
  return result;
}

function stripEsmSurface(source, sourcePath) {
  const ts = createRequire(path.resolve(__dirname, '../../package.json'))('typescript');
  const tree = ts.createSourceFile(sourcePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const removed = tree.statements.filter((node) => ts.isImportDeclaration(node)
    || ts.isExportDeclaration(node) || ts.isExportAssignment(node)
    || (node.modifiers || []).some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword));
  let result = source;
  removed.reverse().forEach((node) => { result = result.slice(0, node.getFullStart()) + result.slice(node.getEnd()); });
  return result.trim();
}

/** Bind a standalone module's private registry into the assembler's own registry. */
function assembleRegistryModule(source, entry) {
  if (!entry.registryScope) return stripEsmSurface(source, entry.sourcePath);
  const ts = createRequire(path.resolve(__dirname, '../../package.json'))('typescript');
  const scope = entry.registryScope;
  if (!/^[$A-Z_a-z][$\w]*$/u.test(scope)) throw new Error(`Invalid private registry scope for ${entry.id}.`);
  const tree = ts.createSourceFile(entry.sourcePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const privateScope = tree.statements.some((statement) => ts.isVariableStatement(statement)
    && statement.declarationList.declarations.some((declaration) => ts.isIdentifier(declaration.name)
      && declaration.name.text === scope && declaration.initializer && ts.isObjectLiteralExpression(declaration.initializer)));
  if (!privateScope) throw new Error(`Module ${entry.id} must declare its own private object ${scope}.`);
  let runtime = stripEsmSurface(source, entry.sourcePath);
  if (entry.cjsExportShim) {
    const runtimeTree = ts.createSourceFile(entry.sourcePath, runtime, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    const isModuleExports = (node) => ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)
      && node.expression.text === 'module' && node.name.text === 'exports';
    const shims = runtimeTree.statements.filter((statement) => {
      if (!ts.isIfStatement(statement) || statement.elseStatement) return false;
      const condition = statement.expression;
      if (!ts.isBinaryExpression(condition) || condition.operatorToken.kind !== ts.SyntaxKind.AmpersandAmpersandToken
        || !isModuleExports(condition.right)) return false;
      const guard = condition.left;
      if (!ts.isBinaryExpression(guard) || guard.operatorToken.kind !== ts.SyntaxKind.ExclamationEqualsEqualsToken
        || !ts.isTypeOfExpression(guard.left) || !ts.isIdentifier(guard.left.expression)
        || guard.left.expression.text !== 'module' || !ts.isStringLiteral(guard.right) || guard.right.text !== 'undefined') return false;
      const body = ts.isBlock(statement.thenStatement) ? statement.thenStatement.statements : [statement.thenStatement];
      return body.length === 1 && ts.isExpressionStatement(body[0]) && ts.isBinaryExpression(body[0].expression)
        && body[0].expression.operatorToken.kind === ts.SyntaxKind.EqualsToken && isModuleExports(body[0].expression.left);
    });
    if (shims.length !== 1) throw new Error(`Module ${entry.id} needs exactly one explicit top-level CommonJS export shim.`);
    const shim = shims[0];
    runtime = runtime.slice(0, shim.getFullStart()) + runtime.slice(shim.getEnd());
  }
  const bindings = (entry.provides || []).map((provider) => {
    const key = JSON.stringify(provider);
    return `if (typeof ${scope}.AppModules[${key}] !== 'function') throw new Error(${JSON.stringify(`Module ${entry.id} did not provide ${provider}.`)});\n__XTENDRMT_GLOBAL__.AppModules[${key}] = ${scope}.AppModules[${key}];`;
  });
  return `${runtime.trim()}\n\n/* Explicit KernelLab registry binding for ${entry.id}. */\n${bindings.join('\n')}`;
}

/** Consolidate only explicitly selected, AST-identical, closed helper functions. */
function shareCanonicalHelpers(moduleSources, names) {
  const ts = createRequire(path.resolve(__dirname, '../../package.json'))('typescript');
  const printer = ts.createPrinter({ removeComments: true });
  const isClosed = (declaration) => {
    const declared = new Set(['undefined', 'NaN', 'Infinity', 'Number', 'String', 'Boolean',
      'Object', 'Array', 'Set', 'Map', 'Math', 'JSON', 'BigInt', 'Symbol', 'RegExp', 'Error', 'TypeError']);
    const identifiers = [];
    const bind = (name) => {
      if (!name) return;
      if (ts.isIdentifier(name)) declared.add(name.text);
      else if (ts.isObjectBindingPattern(name) || ts.isArrayBindingPattern(name)) name.elements.forEach((element) => { if (element.name) bind(element.name); });
    };
    const visit = (node) => {
      if (ts.isVariableDeclaration(node) || ts.isParameter(node) || ts.isFunctionDeclaration(node)
        || ts.isFunctionExpression(node) || ts.isClassDeclaration(node) || ts.isBindingElement(node)) bind(node.name);
      if (ts.isIdentifier(node)) {
        const parent = node.parent;
        const key = (ts.isPropertyAccessExpression(parent) && parent.name === node)
          || ((ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent)) && parent.name === node)
          || (ts.isBindingElement(parent) && parent.propertyName === node);
        if (!key) identifiers.push(node.text);
      }
      ts.forEachChild(node, visit);
    };
    visit(declaration);
    return identifiers.every((name) => declared.has(name));
  };
  const fingerprint = (node) => {
    const children = [];
    ts.forEachChild(node, (child) => { children.push(fingerprint(child)); });
    return [node.kind, ts.isIdentifier(node) || ts.isLiteralExpression(node) ? node.text : null, children];
  };
  const candidates = new Map(names.map((name) => [name, []]));
  moduleSources.forEach((source, index) => {
    const tree = ts.createSourceFile(`module-${index}.js`, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    const visit = (node) => {
      if (ts.isFunctionDeclaration(node) && node.name && candidates.has(node.name.text) && isClosed(node)) {
        candidates.get(node.name.text).push({ index, start: node.getStart(tree), end: node.getEnd(),
          fingerprint: JSON.stringify(fingerprint(node)),
          canonical: printer.printNode(ts.EmitHint.Unspecified, node, tree) });
      }
      ts.forEachChild(node, visit);
    };
    visit(tree);
  });
  const definitions = [];
  const replacements = new Map();
  candidates.forEach((candidatesForName, name) => {
    const groups = new Map();
    candidatesForName.forEach((entry) => {
      if (!groups.has(entry.fingerprint)) groups.set(entry.fingerprint, []);
      groups.get(entry.fingerprint).push(entry);
    });
    // Same-name helpers may intentionally have different semantics elsewhere.
    // Share only the largest proven identical group; leave all variants untouched.
    const entries = Array.from(groups.values()).sort((left, right) => right.length - left.length)[0] || [];
    if (entries.length < 2) return;
    definitions.push(`${name}: ${entries[0].canonical}`);
    entries.forEach((entry) => {
      if (!replacements.has(entry.index)) replacements.set(entry.index, []);
      replacements.get(entry.index).push({ ...entry, text: `const ${name} = __XTENDRMT_SHARED__.${name};` });
    });
  });
  return { definitions, moduleSources: moduleSources.map((source, index) => {
    let result = source;
    (replacements.get(index) || []).sort((left, right) => right.start - left.start).forEach((entry) => {
      result = result.slice(0, entry.start) + entry.text + result.slice(entry.end);
    });
    return result;
  }) };
}

const LAYER_EDGES = Object.freeze({
  kernel: ['kernel'],
  host: ['kernel', 'host', 'service'],
  service: ['kernel', 'host', 'service'],
  tooling: ['kernel', 'host', 'service', 'tooling'],
  compatibility: ['kernel', 'host', 'service', 'tooling', 'compatibility']
});

function analyzeSourceLayers(manifest, sources) {
  const entries = manifest.modules || [];
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const byPath = new Map(entries.map((entry) => [entry.sourcePath, entry]));
  const edges = [];
  const violations = [];
  const add = (code, message, details) => violations.push({ severity: 'error', code, message, ...details });
  entries.forEach((entry) => {
    if (!LAYER_EDGES[entry.layer]) {
      add('xtend.rmt.kernel_lab.layer_missing', `Module ${entry.id} needs an explicit architectural layer.`, { moduleId: entry.id });
      return;
    }
    const dependencies = new Set(entry.dependsOn || []);
    let graph;
    try { graph = parseSource(sources[entry.sourcePath] || '', entry.sourcePath); }
    catch (error) { add('xtend.rmt.kernel_lab.graph_unavailable', error.message, { sourcePath: entry.sourcePath }); return; }
    graph.syntaxErrors.forEach((error) => add('xtend.rmt.kernel_lab.source_syntax', error.message, { sourcePath: entry.sourcePath, line: error.line }));
    graph.imports.forEach((edge) => {
      const resolved = edge.specifier && edge.specifier.startsWith('.')
        ? path.posix.normalize(path.posix.join(path.posix.dirname(entry.sourcePath), edge.specifier)) : null;
      const dependency = byPath.get(resolved);
      if (dependency) dependencies.add(dependency.id);
      edges.push({ from: entry.id, to: dependency ? dependency.id : edge.specifier,
        sourcePath: entry.sourcePath, ...edge });
      if (entry.layer === 'kernel' && (!dependency || dependency.layer !== 'kernel')) {
        add('xtend.rmt.kernel_lab.kernel_dependency', `Kernel module ${entry.id} cannot depend on ${edge.specifier || 'a computed module'}.`, { moduleId: entry.id, ...edge });
      }
    });
    dependencies.forEach((id) => {
      const dependency = byId.get(id);
      if (dependency && !LAYER_EDGES[entry.layer].includes(dependency.layer)) {
        add('xtend.rmt.kernel_lab.layer_edge', `Architectural edge ${entry.layer} -> ${dependency.layer} is forbidden.`, { moduleId: entry.id, dependencyId: id });
      }
    });
  });
  return { schema: 'xtend.rmt.source-layer-report.v1', ok: violations.length === 0, edges, violations };
}

/** Read the real ESM/CommonJS dependency closure without assembling a Runtime bundle. */
function createRmtKernelSourceClosure(input = {}) {
  const rootDir = path.resolve(input.rootDir || process.cwd());
  const allowedRoots = [rootDir, ...(input.allowedRoots || []).map((value) => path.resolve(value))];
  const realAllowedRoots = allowedRoots.map((value) => fs.realpathSync(value));
  const entryPaths = input.entryPaths || (input.path ? [input.path] : []);
  const sources = Object.create(null);
  const edges = [];
  const diagnostics = [];
  const visit = (sourcePath) => {
    const absolute = path.resolve(rootDir, sourcePath);
    const relative = path.relative(rootDir, absolute).split(path.sep).join('/');
    if (Object.hasOwn(sources, relative)) return;
    if (!allowedRoots.some((allowedRoot) => absolute.startsWith(allowedRoot + path.sep))) {
      diagnostics.push({ severity: 'error', code: 'xtend.rmt.kernel_lab.closure_escape', message: `Source escapes workspace: ${sourcePath}` }); return;
    }
    if (!fs.existsSync(absolute)) {
      diagnostics.push({ severity: 'error', code: 'xtend.rmt.kernel_lab.closure_missing', message: `Source is missing: ${relative}`, path: relative }); return;
    }
    const realPath = fs.realpathSync(absolute);
    if (!realAllowedRoots.some((allowedRoot) => realPath.startsWith(allowedRoot + path.sep))) {
      diagnostics.push({ severity: 'error', code: 'xtend.rmt.kernel_lab.closure_escape', message: `Source symlink escapes allowed roots: ${relative}`, path: relative }); return;
    }
    sources[relative] = fs.readFileSync(absolute, 'utf8');
    let graph;
    try { graph = parseSource(sources[relative], relative); }
    catch (error) { diagnostics.push({ severity: 'error', code: 'xtend.rmt.kernel_lab.graph_unavailable', message: error.message }); return; }
    graph.syntaxErrors.forEach((error) => diagnostics.push({ severity: 'error', code: 'xtend.rmt.kernel_lab.source_syntax', path: relative, ...error }));
    graph.imports.forEach((edge) => {
      let target = null;
      if (edge.specifier && edge.specifier.startsWith('.')) target = path.resolve(path.dirname(absolute), edge.specifier);
      else if (edge.specifier && input.packageMappings && input.packageMappings[edge.specifier]) target = path.resolve(rootDir, input.packageMappings[edge.specifier]);
      else if (edge.specifier === '@ccslabs/xtend-rmt-kernel') target = path.resolve(rootDir, 'rmt-kernel/dist/scheduler.js');
      const to = target ? path.relative(rootDir, target).split(path.sep).join('/') : null;
      edges.push({ from: relative, to, external: !target, ...edge });
      if (target) visit(to);
      else if (!edge.specifier) diagnostics.push({ severity: 'error', code: 'xtend.rmt.kernel_lab.closure_computed_import', message: `Computed import cannot be packaged from ${relative}.`, path: relative, line: edge.line });
      else if (!(input.externals || []).includes(edge.specifier)) diagnostics.push({ severity: 'error', code: 'xtend.rmt.kernel_lab.closure_external_import', message: `Unmapped package import ${edge.specifier} in ${relative}.`, path: relative, line: edge.line });
    });
  };
  entryPaths.forEach(visit);
  return { schema: 'xtend.rmt.source-closure.v1', ok: diagnostics.length === 0, entryPaths,
    paths: Object.keys(sources), sources, edges, diagnostics };
}

module.exports = { parseSource, stripEsmSurface, assembleRegistryModule, shareCanonicalHelpers, analyzeSourceLayers, createRmtKernelSourceClosure };
