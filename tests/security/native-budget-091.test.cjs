'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../../tools/xtensions/native-view-projection');
const scopes = require('../../tools/xtensions/repeat-scopes');
const literal = value => ({ op: 'literal', value });
const text = id => ({ type: 'text', nativeDeclarationId: id, value: literal('safe') });
const outer = { state: 'model', path: ['rows'], key: ['id'] };
const inner = { path: ['rows'], key: ['id'] };
const repeat = (id, chain, children) => ({ type: 'native-repeat', nativeDeclarationId: id, repeat: chain, children });
function fixture(children, rows) {
  return { program: { schema: 'xtend.rmt.app-orchestration.v3', state: { states: [{ id: 'model' }], selectors: [] },
    surfaces: [{ id: 'owner', component: 'section', kind: 'region' }], render: {
      nativeView: { schema: api.NATIVE_VIEW_SCHEMA, documentId: 'budget-test', surfaces: ['owner'] },
      root: { type: 'element', tag: 'section', id: 'surface:owner', key: 'owner', surface: 'owner',
        attributes: { 'data-rmt-surface': literal('owner'), 'data-maraca-surface': literal('owner'),
          'data-rmt-primitive-id': literal('owner'), 'data-rmt-component': literal('section'), 'data-maraca-kind': literal('region') }, children }
    } }, snapshot: { states: { model: { rows } } } };
}
const rows = count => Array.from({ length: count }, (_, id) => ({ id }));

test('one repeat collection is rejected before visiting any row above the closed row budget', () => {
  let visits = 0;
  assert.throws(() => scopes.expandRepeatScopes([outer], { states: { model: { rows: rows(scopes.MAX_REPEAT_SCOPE_ROWS + 1) } } }, () => visits++), /materialization budget/);
  assert.equal(visits, 0);
});

test('nested scope products share one row budget rather than resetting it for each parent', () => {
  const nested = rows(300), snapshot = { states: { model: { rows: rows(300).map(row => ({ ...row, rows: nested })) } } };
  let visits = 0;
  assert.throws(() => scopes.expandRepeatScopes([outer, inner], snapshot, () => visits++), /materialization budget/);
  assert(visits < scopes.MAX_REPEAT_SCOPE_ROWS);
  assert.throws(() => scopes.expandRepeatScopes([outer], snapshot, () => {}, { budget: { reserve() {} } }), /owned traversal budget/);
});

test('native materialization preflights row-times-template output before producing sink descriptors', () => {
  const children = Array.from({ length: 300 }, (_, id) => text(`cell-${id}`));
  // This invalid sink would fail first if descriptors were produced as the
  // budget was counted, rather than doing the complete size preflight first.
  children[0].value = { op: 'native-projection', projection: { kind: 'path', root: 'state', symbol: 'model', path: ['missing'] } };
  const f = fixture([repeat('rows', [outer], children)], rows(300));
  assert.throws(() => api.materializeNativeView(f.program, f.snapshot), error => error.code === 'rmt.native-view.invalid' && /50000-node materialization budget/.test(error.message));
});

test('native sibling repeats share the total descriptor budget across the whole output tree', () => {
  const template = prefix => Array.from({ length: 100 }, (_, id) => text(`${prefix}-${id}`));
  const f = fixture([repeat('first', [outer], template('a')), repeat('second', [outer], template('b'))], rows(300));
  assert.throws(() => api.materializeNativeView(f.program, f.snapshot), /50000-node materialization budget/);
});

test('nested native repeats cannot multiply a compact source into unbounded output', () => {
  const f = fixture([repeat('outer', [outer], [repeat('inner', [outer, inner], [text('cell')])])],
    rows(250).map(row => ({ ...row, rows: rows(250) })));
  assert.throws(() => api.materializeNativeView(f.program, f.snapshot), /materialization budget/);
});

test('within-budget nested output retains typed keys, order, immutability and literal values', () => {
  const f = fixture([repeat('outer', [outer], [repeat('inner', [outer, inner], [text('cell')])])],
    [{ id: 1, rows: [{ id: 1 }, { id: '1' }] }, { id: '1', rows: [{ id: 1 }] }]);
  const before = JSON.stringify(f), result = api.materializeNativeView(f.program, f.snapshot);
  assert.equal(JSON.stringify(f), before); assert(Object.isFrozen(result)); assert(Object.isFrozen(result.children));
  assert.deepEqual(result.children.map(node => JSON.parse(node.key.value)[2]), [[1, 1], [1, '1'], ['1', 1]]);
  assert.deepEqual(result.children.map(node => node.text.value), ['safe', 'safe', 'safe']);
});

test('guards that emit nothing still cannot perform unbounded repeat traversal', () => {
  const f = fixture([repeat('rows', [outer], [{ type: 'native-when', nativeDeclarationId: 'off', test: { kind: 'literal', value: false }, children: [text('cell')] }])], rows(scopes.MAX_REPEAT_SCOPE_ROWS + 1));
  assert.throws(() => api.materializeNativeView(f.program, f.snapshot), /50000-row materialization budget/);
});

function surfaceFixture(syntaxVersion, body) {
  const { compileRmtxSource } = require('../../tools/rmt-language/rmtx-compiler');
  const source = `import {RMT,model,item} from '@ccslabs/xtend/rmt-language/rmtx';
    export default <RMT.Program id="surface.budget"><RMT.State id="rows" type="collection" initial={[]}/>
    <RMT.Surface id="owner"><RMT.View>${body}</RMT.View></RMT.Surface></RMT.Program>`;
  const compiled = compileRmtxSource(source, { syntaxVersion });
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  const runtime = require(syntaxVersion === '7.0.0' ? '../../tools/xtensions/native-surface-projection' : '../../tools/xtensions/native-managed-view-projection');
  return { program: compiled.orchestrationArtifacts, runtime };
}
const repeatedSource = body => `<RMT.Repeat from={model.rows} keyBy={item.id}>${body}</RMT.Repeat>`;
const textSource = count => '<RMT.Text value="safe"/>'.repeat(count);

for (const version of ['7.0.0', '8.0.0']) {
  test(`Source${version[0]} sibling repeats share the complete emitted-node budget`, () => {
    const f = surfaceFixture(version, repeatedSource(textSource(100)) + repeatedSource(textSource(100)));
    const snapshot = { states: { rows: rows(300) }, selectors: {} };
    assert.throws(() => f.runtime.materializeNativeSurfaceView(f.program, snapshot), /50000-node materialization budget/);
  });

  test(`Source${version[0]} nested repeat products share one traversal budget`, () => {
    const f = surfaceFixture(version, repeatedSource(`<RMT.Repeat from={item.rows} keyBy={item.id}>${textSource(1)}</RMT.Repeat>`));
    const snapshot = { states: { rows: rows(250).map(row => ({ ...row, rows: rows(250) })) }, selectors: {} };
    assert.throws(() => f.runtime.materializeNativeSurfaceView(f.program, snapshot), /materialization budget/);
  });

  test(`Source${version[0]} within-budget materialization retains ordered typed identities`, () => {
    const f = surfaceFixture(version, repeatedSource(textSource(1)));
    const snapshot = { states: { rows: [{ id: 1 }, { id: '1' }] }, selectors: {} }, before = JSON.stringify(snapshot);
    const output = f.runtime.materializeNativeSurfaceView(f.program, snapshot), children = output.children[0].children;
    assert.deepEqual(children.map(node => JSON.parse(node.key.value)[2]), [[1], ['1']]);
    assert.deepEqual(children.map(node => node.text.value), ['safe', 'safe']);
    assert(Object.isFrozen(output)); assert.equal(JSON.stringify(snapshot), before);
  });
}

test('named slot text wrappers consume the emitted-node budget as well as their text children', () => {
  const f = surfaceFixture('7.0.0', `<RMT.Component tag="x-header"><RMT.Slot name="title">${repeatedSource(textSource(100))}</RMT.Slot></RMT.Component>`);
  assert.throws(() => f.runtime.materializeNativeSurfaceView(f.program, { states: { rows: rows(300) }, selectors: {} }), /50000-node materialization budget/);
});

test('oversized canonical arrays reject before own-key enumeration or reading any child descriptor', () => {
  let inventories = 0, childDescriptors = 0, getters = 0;
  const array = new Array(100001);
  Object.defineProperty(array, '0', { enumerable: true, get() { getters++; return { unsafe: true }; } });
  const observed = new Proxy(array, {
    ownKeys(target) { inventories++; return Reflect.ownKeys(target); },
    getOwnPropertyDescriptor(target, key) { if (key !== 'length') childDescriptors++; return Reflect.getOwnPropertyDescriptor(target, key); }
  });
  assert.throws(() => api.assertNativeCanonicalData({ rows: observed }), error => error.code === 'rmt.native-view.invalid' && /array budget/.test(error.message));
  assert.equal(inventories, 0); assert.equal(childDescriptors, 0); assert.equal(getters, 0);
});

test('deep canonical data fails at admission rather than overflowing the stack', () => {
  let value = { safe: true };
  for (let i = 0; i < 1000; i++) value = { child: value };
  assert.throws(() => api.assertNativeCanonicalData(value), error => error instanceof TypeError && error.code === 'rmt.native-view.invalid' && /depth budget/.test(error.message));
});

test('a compact shared graph cannot expand into an unbounded canonical clone', () => {
  let value = { safe: true };
  for (let i = 0; i < 20; i++) value = [value, value];
  let copies = 0;
  const define = Object.defineProperty;
  try {
    Object.defineProperty = (...args) => { copies++; return define(...args); };
    assert.throws(() => api.assertNativeCanonicalData(value), /node budget/);
  } finally { Object.defineProperty = define; }
  assert.equal(copies, 0, 'Complete admission preflight rejects before defining any clone properties');
});

test('aggregate canonical strings have a finite admission budget even when values share storage', () => {
  assert.throws(() => api.assertNativeCanonicalData(Array(20000).fill('x'.repeat(1024))), /string budget/);
});

test('moderate cross-realm models remain valid without changing descriptors, types or optional fields', () => {
  const vm = require('node:vm');
  const value = vm.runInNewContext('({rows: Array.from({length: 10000}, (_, id) => ({id, title: "safe", enabled: true})), optional: undefined})');
  const row = value.rows[0], prototype = Object.getPrototypeOf(row), descriptor = Object.getOwnPropertyDescriptor(value.rows, '0');
  assert.doesNotThrow(() => api.assertNativeCanonicalData(value, true));
  assert.equal(value.rows[0], row); assert.equal(Object.getPrototypeOf(row), prototype);
  assert.deepEqual(Object.getOwnPropertyDescriptor(value.rows, '0'), descriptor);
  assert.equal(Object.hasOwn(value, 'optional'), true); assert.equal(Object.isFrozen(value), false);
});
