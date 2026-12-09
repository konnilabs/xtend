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
    'indexedDB', 'fetch', 'XMLHttpRequest', 'process', 'global', 'module', 'require',
    'Function', 'eval', 'console', 'Buffer', 'setImmediate', 'clearImmediate']);
  const handledLoaders = new Set();
  const unwrap = (node) => {
    while (node && ts.isParenthesizedExpression(node)) node = node.expression;
    return node;
  };
  const loaderMember = (node) => {
    node = unwrap(node);
    if (!node || (!ts.isPropertyAccessExpression(node) && !ts.isElementAccessExpression(node))) return false;
    const receiver = unwrap(node.expression);
    const name = ts.isPropertyAccessExpression(node) ? node.name.text
      : node.argumentExpression && ts.isStringLiteralLike(node.argumentExpression) ? node.argumentExpression.text : null;
    return name === 'require' && ts.isIdentifier(receiver)
      && ['module', 'global', 'globalThis', 'window', 'self'].includes(receiver.text);
  };
  const propertyName = (node) => {
    const parent = node.parent;
    return (ts.isPropertyAccessExpression(parent) && parent.name === node)
      || ((ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent)
        || ts.isPropertySignature(parent) || ts.isMethodSignature(parent)) && parent.name === node);
  };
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
    if (ts.isCallExpression(node)) {
      const loader = unwrap(node.expression);
      const receiver = ts.isPropertyAccessExpression(loader) || ts.isElementAccessExpression(loader) ? unwrap(loader.expression) : null;
      const member = ts.isPropertyAccessExpression(loader) ? loader.name.text
        : ts.isElementAccessExpression(loader) && loader.argumentExpression && ts.isStringLiteralLike(loader.argumentExpression) ? loader.argumentExpression.text : null;
      if (member === 'resolve' && receiver && ts.isIdentifier(receiver) && receiver.text === 'require') {
        handledLoaders.add(receiver);
        addImport(node, node.arguments[0], 'require-resolve');
      }
      if (loader.kind === ts.SyntaxKind.ImportKeyword
        || (ts.isIdentifier(loader) && loader.text === 'require') || loaderMember(loader)) {
        handledLoaders.add(loader);
        addImport(node, node.arguments[0], loader.kind === ts.SyntaxKind.ImportKeyword ? 'dynamic-import' : 'require');
      }
    }
    // An escaped loader (alias, bind, destructuring, etc.) cannot be resolved safely.
    // Keep an explicit computed edge rather than treating it as an import-free source.
    if (!handledLoaders.has(node) && (loaderMember(node)
      || (ts.isIdentifier(node) && node.text === 'require' && !propertyName(node)
        && !(ts.isVariableDeclaration(node.parent) && node.parent.name === node)
        && !(ts.isBindingElement(node.parent) && node.parent.name === node)))) {
      addImport(node, null, 'unresolved-loader');
    }
    if (ts.isIdentifier(node) && hostNames.has(node.text)) {
      // Members of an injected host port and object keys are not ambient host reads.
      if (!propertyName(node)) directHostReferences.push({ name: node.text,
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

function relativeImportCandidates(sourcePath, specifier) {
  if (!specifier || !specifier.startsWith('.')) return [];
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(sourcePath), specifier));
  if (path.posix.extname(base)) return [base];
  return [base, ...['.js', '.mjs', '.cjs', '.ts', '.d.ts'].map((extension) => base + extension),
    ...['index.js', 'index.mjs', 'index.cjs', 'index.ts', 'index.d.ts'].map((name) => `${base}/${name}`)];
}

function capturedRelativeImport(sources, sourcePath, specifier) {
  return relativeImportCandidates(sourcePath, specifier)
    .find((candidate) => Object.hasOwn(sources, candidate) && typeof sources[candidate] === 'string') || null;
}

function executableSourcePath(sourcePath) {
  return /\.(?:[cm]?js|[cm]?ts)$/u.test(sourcePath) && !/\.d\.[cm]?ts$/u.test(sourcePath);
}

/** Capture imports once. Validation and assembly subsequently use these bytes only. */
function captureRelativeSourceClosure(rootDir, sources, entryPaths = Object.keys(sources)) {
  const root = path.resolve(rootDir);
  const realRoot = fs.realpathSync(root);
  const visited = new Set();
  const visit = (sourcePath) => {
    if (visited.has(sourcePath)) return;
    visited.add(sourcePath);
    if (!executableSourcePath(sourcePath)) return;
    for (const edge of parseSource(sources[sourcePath], sourcePath).imports) {
      if (!edge.specifier || !edge.specifier.startsWith('.')) continue;
      let target = capturedRelativeImport(sources, sourcePath, edge.specifier);
      if (!target) {
        for (const candidate of relativeImportCandidates(sourcePath, edge.specifier)) {
          const absolute = path.resolve(root, candidate);
          if (!absolute.startsWith(root + path.sep)) {
            const error = new Error(`KernelLab relative import escapes its root: ${candidate}`);
            error.code = 'xtend.rmt.kernel_lab.source_escape';
            throw error;
          }
          if (!fs.existsSync(absolute)) continue;
          const real = fs.realpathSync(absolute);
          if (!real.startsWith(realRoot + path.sep)) {
            const error = new Error(`KernelLab relative import symlink escapes its root: ${candidate}`);
            error.code = 'xtend.rmt.kernel_lab.source_escape';
            throw error;
          }
          if (!fs.statSync(absolute).isFile()) continue;
          sources[candidate] = fs.readFileSync(absolute, 'utf8');
          target = candidate;
          break;
        }
      }
      if (!target) {
        const error = new Error(`KernelLab relative import is missing: ${edge.specifier} from ${sourcePath}`);
        error.code = 'xtend.rmt.kernel_lab.source_missing';
        throw error;
      }
      visit(target);
    }
  };
  entryPaths.forEach(visit);
  return sources;
}

function assertCapturedRelativeSourceClosure(sources, entryPaths = Object.getOwnPropertyNames(sources)) {
  for (const sourcePath of Object.getOwnPropertyNames(sources)) {
    const descriptor = Object.getOwnPropertyDescriptor(sources, sourcePath);
    if (!descriptor || !Object.hasOwn(descriptor, 'value') || typeof descriptor.value !== 'string') {
      const error = new Error(`KernelLab source snapshot has no captured bytes for: ${sourcePath}`);
      error.code = 'xtend.rmt.kernel_lab.source_snapshot_incomplete';
      throw error;
    }
  }
  const visited = new Set();
  const visit = (sourcePath) => {
    if (visited.has(sourcePath) || !executableSourcePath(sourcePath)) return;
    visited.add(sourcePath);
    for (const edge of parseSource(sources[sourcePath], sourcePath).imports) {
      if (!edge.specifier || !edge.specifier.startsWith('.')) continue;
      const target = capturedRelativeImport(sources, sourcePath, edge.specifier);
      if (!target) {
        const error = new Error(`KernelLab source snapshot has no captured import ${edge.specifier} from ${sourcePath}`);
        error.code = 'xtend.rmt.kernel_lab.source_snapshot_incomplete';
        throw error;
      }
      visit(target);
    }
  };
  entryPaths.forEach(visit);
}

function analyzeSourceLayers(manifest, sources) {
  const entries = manifest.modules || [];
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const byPath = new Map(entries.map((entry) => [entry.sourcePath, entry]));
  const edges = [];
  const violations = [];
  const add = (code, message, details) => violations.push({ severity: 'error', code, message, ...details });
  const seenEdges = new Set();
  entries.forEach((entry) => {
    if (!LAYER_EDGES[entry.layer]) {
      add('xtend.rmt.kernel_lab.layer_missing', `Module ${entry.id} needs an explicit architectural layer.`, { moduleId: entry.id });
      return;
    }
    const dependencies = new Set(entry.dependsOn || []);
    const visited = new Set();
    const walk = (sourcePath, layer) => {
      if (visited.has(sourcePath)) return;
      visited.add(sourcePath);
      if (!Object.hasOwn(sources, sourcePath) || typeof sources[sourcePath] !== 'string') {
        add('xtend.rmt.kernel_lab.layer_source_missing', `No captured source bytes for ${sourcePath}.`, { moduleId: entry.id, sourcePath }); return;
      }
      let graph;
      try { graph = parseSource(sources[sourcePath], sourcePath); }
      catch (error) { add('xtend.rmt.kernel_lab.graph_unavailable', error.message, { sourcePath }); return; }
      graph.syntaxErrors.forEach((error) => add('xtend.rmt.kernel_lab.source_syntax', error.message, { sourcePath, line: error.line }));
      graph.imports.forEach((edge) => {
        const relative = edge.specifier && edge.specifier.startsWith('.');
        const resolved = relative ? capturedRelativeImport(sources, sourcePath, edge.specifier) : null;
        const dependency = byPath.get(resolved);
        const dependencyLayer = dependency ? dependency.layer : resolved && /^(?:tools|scripts|tests)\//u.test(resolved) ? 'tooling' : layer;
        const edgeKey = `${sourcePath}:${edge.start}:${edge.kind}`;
        if (!seenEdges.has(edgeKey)) {
          seenEdges.add(edgeKey);
          edges.push({ from: (byPath.get(sourcePath) || {}).id || sourcePath,
            to: dependency ? dependency.id : resolved || edge.specifier,
            sourcePath, ...edge });
        }
        if (!edge.specifier || (relative && !resolved)) {
          add('xtend.rmt.kernel_lab.layer_unresolved_import', `Cannot resolve captured import ${edge.specifier || '<computed>'} from ${sourcePath}.`, { moduleId: entry.id, sourcePath, ...edge });
        }
        if (layer === 'kernel' && (!dependency || dependency.layer !== 'kernel')) {
          add('xtend.rmt.kernel_lab.kernel_dependency', `Kernel module ${entry.id} cannot depend on ${edge.specifier || 'a computed module'}.`, { moduleId: entry.id, sourcePath, ...edge });
        }
        if (resolved && !LAYER_EDGES[layer].includes(dependencyLayer)) {
          add('xtend.rmt.kernel_lab.layer_edge', `Architectural edge ${layer} -> ${dependencyLayer} is forbidden.`, { moduleId: entry.id, dependencyId: dependency ? dependency.id : resolved, sourcePath });
        }
        // Registered sources are checked under their explicit layer in their own turn.
        if (resolved && !dependency && executableSourcePath(resolved)) walk(resolved, dependencyLayer);
      });
    };
    walk(entry.sourcePath, entry.layer);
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
  const resolveRelative = (sourcePath, specifier) => {
    const candidates = relativeImportCandidates(sourcePath, specifier).map((candidate) => path.resolve(rootDir, candidate));
    return candidates.find((candidate) => !allowedRoots.some((allowedRoot) => candidate.startsWith(allowedRoot + path.sep))
      || (fs.existsSync(candidate) && fs.statSync(candidate).isFile())) || candidates[0];
  };
  const visit = (sourcePath) => {
    const absolute = path.resolve(rootDir, sourcePath);
    const relative = path.relative(rootDir, absolute).split(path.sep).join('/');
    if (Object.hasOwn(sources, relative)) return;
    if (!allowedRoots.some((allowedRoot) => absolute.startsWith(allowedRoot + path.sep))) {
      diagnostics.push({ severity: 'error', code: 'xtend.rmt.kernel_lab.closure_escape', message: `Source escapes workspace: ${sourcePath}` }); return;
    }
    if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) {
      diagnostics.push({ severity: 'error', code: 'xtend.rmt.kernel_lab.closure_missing', message: `Source is missing: ${relative}`, path: relative }); return;
    }
    const realPath = fs.realpathSync(absolute);
    if (!realAllowedRoots.some((allowedRoot) => realPath.startsWith(allowedRoot + path.sep))) {
      diagnostics.push({ severity: 'error', code: 'xtend.rmt.kernel_lab.closure_escape', message: `Source symlink escapes allowed roots: ${relative}`, path: relative }); return;
    }
    sources[relative] = fs.readFileSync(absolute, 'utf8');
    if (!executableSourcePath(relative)) return;
    let graph;
    try { graph = parseSource(sources[relative], relative); }
    catch (error) { diagnostics.push({ severity: 'error', code: 'xtend.rmt.kernel_lab.graph_unavailable', message: error.message }); return; }
    graph.syntaxErrors.forEach((error) => diagnostics.push({ severity: 'error', code: 'xtend.rmt.kernel_lab.source_syntax', path: relative, ...error }));
    graph.imports.forEach((edge) => {
      let target = null;
      if (edge.specifier && edge.specifier.startsWith('.')) target = resolveRelative(relative, edge.specifier);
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

module.exports = { parseSource, stripEsmSurface, assembleRegistryModule, shareCanonicalHelpers, analyzeSourceLayers,
  captureRelativeSourceClosure, assertCapturedRelativeSourceClosure, createRmtKernelSourceClosure };
