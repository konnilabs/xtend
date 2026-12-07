'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const { compileRmtxSource } = require('../../tools/rmt-language/rmtx-compiler');
const { executeRmtxPlayground, inspectPlaygroundSource } = require('../../scripts/rmt_playground_rmtx_bridge');
const menu = JSON.parse(read('docs/menu.json'));
const catalog = JSON.parse(read('tools/rmt-language/rmtx-native-components-v2.json')).components;

test('release entry points and compiler versions agree with executable sources', () => {
  const version = require('../../package.json').version;
  const classic = require('../../tools/rmt-language/classic-compiler').RMT_CLASSIC_COMPILER_API_VERSION;
  const compatible = require('../../tools/rmt-language/vnext-compiler').RMT_VNEXT_COMPILER_API_VERSION;
  for (const locale of ['de', 'en']) {
    for (const slug of ['README', 'changelog', 'release-0-9']) assert.ok(read(`docs/${locale}/${slug}.md`).includes(version));
    const contract = read(`docs/${locale}/rmt-classic-contract.md`);
    assert.ok(contract.includes(classic)); assert.ok(contract.includes(compatible));
    for (const profile of [1, 2, 3, 4, 5, 6, 7, 8]) assert.ok(read(`docs/${locale}/rmtx-reference.md`).includes(`${profile}.0.0`));
    for (const entry of menu) {
      const file = entry.slug === 'readme' ? 'README.md' : entry.slug.startsWith('components-') ? `components/${entry.slug.slice(11)}.md` : `${entry.slug}.md`;
      assert.doesNotMatch(read(`docs/${locale}/${file}`), /RMT[- ]RMT Classic/u);
    }
  }
});

test('every production native role documents its captured members', () => {
  assert.equal(catalog.filter(row => row.role !== 'demo').length, 46);
  for (const locale of ['de', 'en']) for (const row of catalog.filter(row => row.role !== 'demo')) {
    const text = read(`docs/${locale}/components/${path.basename(row.module, '.js')}.md`).split('## Native RMTX')[1];
    assert.ok(text, row.tag); assert.ok(text.includes(`**${row.role}**`));
    for (const field of ['attributes', 'properties', 'events', 'commands']) for (const member of Object.keys(row[field])) assert.ok(text.includes('`' + member + '`'), row.tag + '.' + member);
    for (const slot of row.slots) assert.ok(text.includes('`' + slot + '`'));
    for (const fragment of text.matchAll(/```rmtx-fragment\n([\s\S]*?)```/gu)) {
      const source = `import {RMT} from '@ccslabs/xtend/rmt-language/rmtx';export default <RMT.Program id="reference"><RMT.Surface id="main" component="section"><RMT.Lane name="visible"><RMT.Mount target="main"/></RMT.Lane><RMT.View>${fragment[1]}</RMT.View></RMT.Surface></RMT.Program>`;
      const result = compileRmtxSource(source, { syntaxVersion: '8.0.0' });
      assert.ok(result.ok, row.tag + ': ' + JSON.stringify(result.diagnostics));
    }
  }
});

test('all complete public RMTX examples compile explicitly as profile 8', () => {
  let count = 0;
  for (const locale of ['de', 'en']) for (const entry of menu) {
    const file = entry.slug === 'readme' ? 'README.md' : entry.slug.startsWith('components-') ? `components/${entry.slug.slice(11)}.md` : `${entry.slug}.md`;
    for (const match of read(`docs/${locale}/${file}`).matchAll(/```rmtx\s*\n([\s\S]*?)```/gu)) {
      const result = compileRmtxSource({ text: match[1], filePath: `docs/${locale}/${file}.rmtx` }, { syntaxVersion: '8.0.0' });
      assert.ok(result.ok, file + ': ' + JSON.stringify(result.diagnostics)); count++;
    }
  }
  assert.ok(count >= 6);
});

test('the public React/Vue project has valid pinned interfaces and compiles', () => {
  const { createHash } = require('node:crypto');
  const { spawnSync } = require('node:child_process');
  const directory = 'docs/examples/xtensions';
  const providers = JSON.parse(read(`${directory}/rmtx.providers.json`));
  for (const capture of providers.interfaces) {
    const bytes = fs.readFileSync(path.join(root, directory, capture.file));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), capture.sha256);
    const definition = JSON.parse(bytes);
    assert.equal(createHash('sha256').update(fs.readFileSync(path.join(root, directory, definition.entry.module))).digest('hex'), definition.entry.sha256);
  }
  const result = spawnSync(process.execPath, ['../../../xtend-builder/bin/xt', 'rmt', 'check', 'app.rmtx', '--project', '--source-syntax', 'rmtx', '--rmtx-syntax-version', '8.0.0', '--json'], {
    cwd: path.join(root, directory), encoding: 'utf8', timeout: 30000
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(JSON.parse(result.stdout).ok, true);
});

test('the real Prism grammar handles adjacent, nested and incomplete RMTX', () => {
  const context = vm.createContext({});
  for (const file of ['components/prism.js', 'components/prism-rmt.js']) vm.runInContext(read(file), context);
  const highlighter = context.XTendRmtPrism.createHighlighter(context.Prism);
  assert.equal(context.XTendRmtPrism.schema, 'xtend.rmt.prism-middleware.v2');
  assert.equal(highlighter.schema, 'xtend.rmt.prism-middleware.v1');
  const source = `<RMT.Program><RMT.State initial={{ value: true }}/><div>text</div>{/* <RMT.Comment/> */}</RMT.Program>`;
  const result = highlighter.highlight({ code: source, language: 'rmtx' });
  assert.equal(result.highlighted, true);
  assert.equal((result.html.match(/rmtx-operator class-name/g) || []).length, 3);
  assert.match(result.html, /token comment/);
  for (const code of [`const text = '<RMT.String/>';`, `// <RMT.Comment/>`, `/* <RMT.Comment/> */`]) assert.doesNotMatch(highlighter.highlight({ code, language: 'rmtx' }).html, /rmtx-operator/);
  assert.equal(highlighter.highlight({ code: '<RMT.Surface id={model.', language: 'rmtx' }).highlighted, true);
  assert.equal(highlighter.highlight({ code: 'state count type number initial 0', language: 'rmt' }).highlighted, true);
});

test('native presets return runtime-valid plans on both compiler backends', async () => {
  const validate = require('../../tools/xtensions/native-managed-orchestration-lifecycle').validateNativeOrchestrationLifecyclePlan;
  for (const file of fs.readdirSync(path.join(root, 'docs/examples/rmtx'))) {
    const source = read(`docs/examples/rmtx/${file}`);
    let first;
    for (const backend of ['legacy', 'hydrangea']) {
      const result = await executeRmtxPlayground({ operation: 'compile', payload: { source, backend } }, { rootDir: root });
      assert.ok(result.ok, JSON.stringify(result.diagnostics));
      assert.ok(result.result.nativePreview.ok);
      const plan = result.result.nativePreview.plan;
      validate(plan.orchestration.artifact);
      assert.equal(plan.schema, 'xtend.maraca.build-plan.v12');
      assert.ok(plan.orchestration.artifact.lifecycle.operations.every(operation => typeof operation.astPointer === 'string'));
      assert.ok(!JSON.stringify(plan).includes(root));
      if (first) assert.deepEqual(JSON.parse(result.result.coreJson), first); else first = JSON.parse(result.result.coreJson);
    }
  }
});

test('native playground rejects filesystem imports, providers, effects and expansion bombs', async () => {
  const base = read('docs/examples/rmtx/text.rmtx');
  for (const source of [
    base.replace('@ccslabs/xtend/rmt-language/rmtx', '../outside.rmtx'),
    base.replace('<RMT.View>', '<RMT.Import path="../outside.rmt"/><RMT.View>'),
    base.replace('<RMT.View>', '<RMT.Portal id="escape" root="body"/><RMT.View>'),
    base.replace('<RMT.View>', '<RMT.XTension provider="untrusted"/><RMT.View>'),
    base.replace('tag="p"', 'tag="script"'),
    base.replace('tag="p"', 'tag="img"'),
    base.replace('<RMT.View>', '<RMT.Effect kind="navigation" path="/"/><RMT.View>')
  ]) {
    const result = await executeRmtxPlayground({ operation: 'compile', payload: { source } });
    assert.equal(result.ok, false); assert.equal(result.status, 'blocked'); assert.equal(result.result.coreJson, null);
  }
  const huge = base.replace('<RMT.View>', '<RMT.Repeat from={model.items} keyBy={item.id}><RMT.Repeat from={model.items} keyBy={item.id}><RMT.View>')
    .replace('type="string" initial="Hello RMTX"', 'type="array" initial={[' + Array.from({ length: 100 }, (_, i) => i).join(',') + ']}');
  assert.ok(inspectPlaygroundSource(huge).some(d => d.message.includes('1000-node')));
  const broken = await executeRmtxPlayground({ operation: 'language-diagnostics', payload: { source: base.replace('<RMT.Text value={model.message}', '<RMT.Text value={model.unknown}') } });
  assert.ok(broken.diagnostics.some(d => d.range && d.filePath?.endsWith('.rmtx')));
});

test('full-text manifests load only on fallback demand and reject mixed generations', async () => {
  const { resolveDocsSearchResource } = await import(pathToFileURL(path.join(root, 'docs/utils/search-resources.mjs')));
  for (const locale of ['de', 'en']) {
    const loads = [];
    const fetch = async url => { loads.push(url); return { ok: true, json: async () => JSON.parse(read(url.slice(1))) }; };
    const compact = await resolveDocsSearchResource(`docs.search.compact.${locale}`, { fetch });
    assert.equal(loads.length, 1); assert.equal(compact.length, menu.length);
    const fulltext = await resolveDocsSearchResource(`docs.search.fulltext.${locale}`, { fetch });
    assert.equal(fulltext.length, menu.length); assert.equal(new Set(fulltext.map(entry => entry.slug)).size, menu.length);
    assert.ok(fulltext.some(entry => entry.slug === 'rmtx-authoring' && entry.body.includes('rmtx')));
    await assert.rejects(resolveDocsSearchResource(`docs.search.fulltext.${locale}`, { fetch: async url => ({ ok: true, json: async () => {
      const data = JSON.parse(read(url.slice(1))); if (data.trunk) data.sourceFingerprint = 'stale'; return data;
    } }) }), /contract mismatch/);
  }
});

test('RMTX diagnostics preserve original UTF-16 ranges with Unicode and CRLF', async () => {
  const source = read('docs/examples/rmtx/text.rmtx')
    .replace('<RMT.Text value={model.message} />', '<RMT.Text value="Grüße 😀" /><RMT.Text value={model.unknown} />')
    .replace(/\n/gu, '\r\n');
  const result = await executeRmtxPlayground({ operation: 'language-diagnostics', payload: { source } });
  const diagnostic = result.diagnostics.find(d => d.message.includes('unknown'));
  assert.ok(diagnostic);
  const offset = source.indexOf('model.unknown');
  const lines = source.slice(0, offset).split('\r\n');
  assert.deepEqual(diagnostic.range.start, { line: lines.length - 1, character: lines.at(-1).length });
  assert.equal(diagnostic.range.startOffset, offset);
  assert.equal(source.slice(diagnostic.range.startOffset, diagnostic.range.endOffset), 'model.unknown');
  assert.equal(diagnostic.uri, 'xtend-playground:///docs/rmt-playground-source.rmtx');
});

test('identical text in a different language invalidates an active request', async () => {
  const { createPlaygroundRequestCoordinator } = await import(pathToFileURL(path.join(root, 'docs/utils/page/playground-requests.mjs')));
  let identity = 'classic', release, current;
  const jobs = [];
  const coordinator = createPlaygroundRequestCoordinator({
    scheduler: { scheduleEndpoint(_id, _route, callback) { jobs.push(callback); return { cancel() {} }; } },
    route: '/docs/en/learn-rmt-playground', getSource: () => 'same text', getIdentity: () => identity,
    execute: async (_kind, request) => { current = request.isCurrent; await new Promise(resolve => { release = resolve; }); },
    onError: error => { throw error; }
  });
  coordinator.schedule('compile', true); jobs.shift()(); await Promise.resolve();
  assert.equal(current(), true); identity = 'rmtx'; coordinator.invalidate(); assert.equal(current(), false);
  release(); coordinator.dispose();
});
