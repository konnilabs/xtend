'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const apiPromise = import('../../xtendrmt/rmt-dom-descriptor-renderer.js');
async function fixture() {
  const dom = new JSDOM('<main><span>untouched</span></main>');
  const api = await apiPromise, root = dom.window.document.querySelector('main');
  const renderer = api.createRmtDomDescriptorRenderer({ documentTarget: dom.window.document });
  return { dom, root, renderer, close() { renderer.dispose(); dom.window.close(); } };
}
const literal = value => ({ op: 'literal', value });
const request = (root, descriptor) => ({ operation: 'reconcile-children', target: root, descriptors: [descriptor] });
test('rich-text code keeps markup inert while caller-supplied text templates remain blocked', async () => {
  const f = await fixture();
  try {
    const attack = '</template><img src=x onerror="globalThis.executed=true"><script>executed=true</script>';
    const input = request(f.root, { type: 'rich-text', segments: [{ kind: 'code', text: attack }] });
    assert.equal(f.renderer.preflight(input), true);
    f.renderer.commit(input);
    const carrier = f.root.querySelector('x-code template');
    assert.equal(carrier.content.textContent, attack);
    assert.equal(carrier.content.querySelector('img, script'), null);
    assert.equal(f.root.querySelector('img, script'), null);
    const updated = '<svg onload="executed=true">literal code</svg>';
    f.renderer.commit(request(f.root, { type: 'rich-text', segments: [{ kind: 'code', text: updated }] }));
    assert.equal(f.root.querySelector('x-code template').content.textContent, updated);
    assert.equal(f.root.querySelector('svg'), null);
    const before = f.root.innerHTML;
    for (const descriptor of [
      { type: 'element', tag: 'template', attributes: { 'data-x-code-mode': 'text' }, text: attack },
      { type: 'element', tag: 'template', attributes: { 'data-x-code-mode': 'text' }, children: [{ type: 'element', tag: 'img' }] }
    ]) {
      assert.throws(() => f.renderer.preflight(request(f.root, descriptor)), error => error.code === 'rmt.dom.tag.unsafe');
      assert.throws(() => f.renderer.commit(request(f.root, descriptor)), error => error.code === 'rmt.dom.tag.unsafe');
      assert.equal(f.root.innerHTML, before);
    }
  } finally { f.close(); }
});
test('shared renderer preflight validates without creating or mutating DOM nodes', async () => {
  const f = await fixture();
  try {
    const before = f.root.firstChild;
    const observer = new f.dom.window.MutationObserver(() => {}); observer.observe(f.root, { subtree: true, childList: true, attributes: true, characterData: true });
    f.dom.window.document.createElement = () => { throw Error('Preflight cannot create elements.'); };
    f.dom.window.document.createTextNode = () => { throw Error('Preflight cannot create text.'); };
    assert.equal(f.renderer.preflight(request(f.root, { type: 'element', tag: 'a', key: literal('link'), attributes: { href: literal('/safe') }, text: literal('safe') })), true);
    assert.equal(f.root.firstChild, before); assert.equal(f.root.textContent, 'untouched'); assert.deepEqual(observer.takeRecords(), []); observer.disconnect();
  } finally { f.close(); }
});
for (const [name, descriptor] of [
  ['unsafe URL', { type: 'element', tag: 'a', attributes: { href: literal('javascript:alert(1)') } }],
  ['unsafe property', { type: 'element', tag: 'div', properties: { innerHTML: literal('<b>bad</b>') } }],
  ['unsafe event attribute', { type: 'element', tag: 'button', attributes: { onclick: literal('bad()') } }],
  ['unsafe tag', { type: 'element', tag: 'iframe' }],
  ['duplicate key', { type: 'fragment', children: [{ type: 'element', tag: 'p', key: literal('same') }, { type: 'element', tag: 'p', key: literal('same') }] }]
]) test('preflight and commit reject the same ' + name + ' before a mutation', async () => {
  const f = await fixture();
  try {
    const input = request(f.root, descriptor), before = f.root.innerHTML; let code;
    assert.throws(() => f.renderer.preflight(input), error => { code = error.code; return !!code; });
    assert.equal(f.root.innerHTML, before);
    assert.throws(() => f.renderer.commit(input), error => error.code === code); assert.equal(f.root.innerHTML, before);
  } finally { f.close(); }
});

test('generic renderer imports no RichText product adapter and creates no browser mirror', async () => {
  const fs = require('node:fs');
  const { execFileSync } = require('node:child_process');
  const source = fs.readFileSync(require.resolve('../../xtendrmt/rmt-dom-renderer.js'), 'utf8');
  assert.doesNotMatch(source, /x-code|data-xtend-llm|from\s+['"][^'"]*rich-text/u);
  execFileSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    await import(${JSON.stringify(require('node:url').pathToFileURL(require.resolve('../../xtendrmt/rmt-dom-renderer.js')).href)});
    assert.equal(globalThis.XTendRmtDomDescriptorRenderer, undefined);
  `]);
});

test('generic renderer requires opt-in projection while historical entry retains RichText', async () => {
  const generic = await import('../../xtendrmt/rmt-dom-renderer.js');
  const { createRmtRichTextAdapter } = await import('../../xtendrmt/rmt-rich-text-adapter.js');
  const dom = new JSDOM('<main><span>untouched</span></main>');
  const root = dom.window.document.querySelector('main');
  const plain = generic.createRmtDomRenderer({ documentTarget: dom.window.document });
  try {
    const input = request(root, { type: 'rich-text', segments: [{ kind: 'code', text: '<img onerror="bad()">' }] });
    assert.throws(() => plain.commit(input), error => error.code === 'rmt.dom.rich-text.adapter_missing');
    assert.equal(root.innerHTML, '<span>untouched</span>');
    const renderer = generic.createRmtDomRenderer({ documentTarget: dom.window.document, richTextAdapter: createRmtRichTextAdapter() });
    try {
      renderer.commit(input);
      assert.equal(root.querySelector('x-code template').content.textContent, '<img onerror="bad()">');
      assert.equal(root.querySelector('img'), null);
    } finally { renderer.dispose(); }
  } finally { plain.dispose(); dom.window.close(); }
});

test('a commit validates, attributes ownership and renders one shared projection', async () => {
  const generic = await import('../../xtendrmt/rmt-dom-renderer.js');
  const dom = new JSDOM('<main></main>');
  const root = dom.window.document.querySelector('main');
  let calls = 0;
  const renderer = generic.createRmtDomRenderer({ documentTarget: dom.window.document, richTextAdapter: {
    projectSegment(segment) {
      calls += 1;
      return { type: 'element', tag: 'strong', text: segment.text };
    }
  } });
  try {
    renderer.commit(request(root, { type: 'rich-text', segments: [{ kind: 'text', text: 'once' }] }));
    assert.equal(calls, 1);
    assert.equal(root.innerHTML, '<strong>once</strong>');
  } finally { renderer.dispose(); dom.window.close(); }
});

test('optional projectors cannot bypass safe descriptors or forge inert text carriers', async () => {
  const generic = await import('../../xtendrmt/rmt-dom-renderer.js');
  const dom = new JSDOM('<main><span>untouched</span></main>');
  const root = dom.window.document.querySelector('main');
  for (const projectSegment of [
    () => ({ type: 'element', tag: 'template', text: 'forged' }),
    () => ({ type: 'element', tag: 'a', attributes: { href: 'javascript:bad()' } }),
    (_, ports) => ports.createTextCarrier('text', { shadowrootmode: 'open' }),
    (_, ports) => ports.createTextCarrier('text', { 'data-carrier': { unsafe: true } })
  ]) {
    const renderer = generic.createRmtDomRenderer({ documentTarget: dom.window.document, richTextAdapter: { projectSegment } });
    try {
      assert.throws(() => renderer.commit(request(root, { type: 'rich-text', segments: [{}] })));
      assert.equal(root.innerHTML, '<span>untouched</span>');
    } finally { renderer.dispose(); }
  }
  dom.window.close();
});

test('root and scoped renderer TypeScript consumers share the optional projector contract', () => {
  const ts = require('typescript');
  const path = require('node:path');
  const fileName = path.join(__dirname, '__rich_text_consumer__.mts');
  const source = `
    import api, { createRmtDomRenderer } from '@ccslabs/xtend/rmt/dom-renderer';
    import { createRmtDomDescriptorRenderer } from '@ccslabs/xtend-rmt/dom-descriptor-renderer';
    import { createRmtRichTextAdapter, type RmtRichTextAdapter } from '@ccslabs/xtend-rmt/rich-text-adapter';
    import { createRmtRichTextAdapter as rootAdapter } from '@ccslabs/xtend/rmt/rich-text-adapter';
    declare const document: Document;
    const adapter: RmtRichTextAdapter = createRmtRichTextAdapter();
    createRmtDomRenderer({ documentTarget: document, richTextAdapter: adapter }).renderNode({ type: 'text', text: 'safe' });
    createRmtDomDescriptorRenderer({ documentTarget: document, richTextAdapter: rootAdapter() });
    api.createRmtDomRenderer({ documentTarget: document });
    api.createNoManualHtmlGate().scanText('const safe = true;');
    // @ts-expect-error Projectors require the renderer-owned text-carrier capability.
    adapter.projectSegment({ kind: 'code' });
    // @ts-expect-error An arbitrary function is not a projection adapter.
    createRmtDomRenderer({ richTextAdapter: () => ({}) });
  `;
  const options = { strict: true, noEmit: true, skipLibCheck: true, target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext };
  const host = ts.createCompilerHost(options);
  const getSourceFile = host.getSourceFile.bind(host);
  host.getSourceFile = (name, ...args) => name === fileName
    ? ts.createSourceFile(name, source, options.target, true)
    : getSourceFile(name, ...args);
  const program = ts.createProgram([fileName], options, host);
  const diagnostics = ts.getPreEmitDiagnostics(program);
  assert.equal(diagnostics.length, 0, diagnostics.map(d => ts.flattenDiagnosticMessageText(d.messageText, '\n')).join('\n'));
});
