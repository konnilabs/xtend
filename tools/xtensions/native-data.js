// SPDX-License-Identifier: Apache-2.0
'use strict';
const { data } = require('./state-binding-contract');
const objectSource = Function.prototype.toString.call(Object), arraySource = Function.prototype.toString.call(Array);

// These admission ceilings cover the complete Model/program value, before any
// cross-realm adaptation allocates a copy. Count shared references on every
// visit because adapting a compact DAG would otherwise duplicate its subtrees.
const MAX_NATIVE_DATA_NODES = 1000000;
const MAX_NATIVE_DATA_DEPTH = 128;
const MAX_NATIVE_DATA_ARRAY_LENGTH = 100000;
const MAX_NATIVE_DATA_STRING_UNITS = 16 * 1024 * 1024;
function dataBudget() { return { nodes: MAX_NATIVE_DATA_NODES, strings: MAX_NATIVE_DATA_STRING_UNITS }; }
function stringBudget(value, budget) {
  if (value.length > budget.strings) throw new TypeError('Native data exceeds its 16777216-code-unit string budget.');
  budget.strings -= value.length;
}

function nativePrototype(prototype, source, object = false) {
  if (!prototype || object && Object.getPrototypeOf(prototype) !== null) return false;
  const constructor = Object.getOwnPropertyDescriptor(prototype, 'constructor');
  return !!constructor && Object.hasOwn(constructor, 'value') && typeof constructor.value === 'function'
    && Function.prototype.toString.call(constructor.value) === source
    && Object.getOwnPropertyDescriptor(constructor.value, 'prototype')?.value === prototype;
}

// Official build factories may use a separate VM realm. Preserve descriptors
// while adapting only genuine native Object/Array containers for data().
function localData(value, budget, seen = new Set(), depth = 0, adapt = true) {
  if (depth > MAX_NATIVE_DATA_DEPTH) throw new TypeError('Native data exceeds its 128-level depth budget.');
  if (--budget.nodes < 0) throw new TypeError('Native data exceeds its 1000000-value node budget.');
  if (typeof value === 'string') stringBudget(value, budget);
  if (!value || typeof value !== 'object') return value;
  if (seen.has(value)) throw new TypeError('Binding data must be finite, acyclic JSON.');
  const array = Array.isArray(value);
  if (array) {
    // Read only the non-accessor array length before Reflect.ownKeys can
    // allocate an index inventory or any child descriptor can be inspected.
    const length = Object.getOwnPropertyDescriptor(value, 'length');
    if (!length || !Object.hasOwn(length, 'value') || !Number.isSafeInteger(length.value) || length.value < 0 || length.value > MAX_NATIVE_DATA_ARRAY_LENGTH) throw new TypeError('Native data exceeds its 100000-entry array budget.');
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== null && !(array ? prototype === Array.prototype || nativePrototype(prototype, arraySource)
    : prototype === Object.prototype || nativePrototype(prototype, objectSource, true))) throw new TypeError('Binding data must use plain objects and native arrays.');
  for (let parent = prototype; parent; parent = Object.getPrototypeOf(parent)) {
    if (Object.getOwnPropertyDescriptor(parent, 'toJSON')) throw new TypeError('Native data must not inherit JSON serialization hooks.');
  }
  seen.add(value);
  const keys = Reflect.ownKeys(value);
  if (keys.length - (array ? 1 : 0) > budget.nodes) throw new TypeError('Native data exceeds its 1000000-value node budget.');
  const result = adapt ? (array ? [] : Object.create(null)) : null;
  for (const key of keys) {
    if (typeof key === 'string') stringBudget(key, budget);
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (Object.hasOwn(descriptor, 'value') && !(array && key === 'length')) descriptor.value = localData(descriptor.value, budget, seen, depth + 1, adapt);
    if (adapt) Object.defineProperty(result, key, descriptor);
  }
  seen.delete(value); return result;
}

/** JSON cloning erases -0. Inspect descriptors before reading any values. */
function assertNativeCanonicalData(value, allowUndefined = false) {
  try {
    // First measure the full tree without cloning even its first subtree. The
    // adaptation pass retains the same budgets to fail closed if a Proxy changes
    // descriptors between passes; ordinary accessors are never evaluated.
    localData(value, dataBudget(), new Set(), 0, false);
    const checked = localData(value, dataBudget());
    data(checked, new Set(), allowUndefined);
    const visit = current => {
      if (Object.is(current, -0)) throw new TypeError('Native data requires canonical zero; negative zero is not permitted.');
      if (current && typeof current === 'object') Object.values(current).forEach(visit);
    };
    visit(checked);
  } catch (error) { error.code = 'rmt.native-view.invalid'; throw error; }
}
module.exports = { assertNativeCanonicalData };
