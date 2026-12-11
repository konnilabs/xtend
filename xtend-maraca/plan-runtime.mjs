import { createMaracaAbortBoundary } from './abort-boundary.mjs';
import { createMaracaFastPass } from './fastpass.mjs';
import { createNativeOwnedIOCoordinator } from './native-owned-io-runtime.mjs';
export { createMaracaAbortBoundary } from './abort-boundary.mjs';

const LEGACY_PLAN_RUNTIME_SCHEMA = 'xtend.maraca.plan-runtime.v3';
const PLAN_RUNTIME_SCHEMA = 'xtend.maraca.plan-runtime.v7';
const SSR_XTENSION_PLAN_RUNTIME_SCHEMA = 'xtend.maraca.plan-runtime.v9';
const SCOPED_COMPONENT_PLAN_RUNTIME_SCHEMA = 'xtend.maraca.plan-runtime.v11';
const COMPONENT_SSR_PLAN_RUNTIME_SCHEMA = 'xtend.maraca.plan-runtime.v12';
const RMTX_PLAN_RUNTIME_SCHEMA = 'xtend.maraca.plan-runtime.v13';
const NATIVE_RMTX_PLAN_RUNTIME_SCHEMA = 'xtend.maraca.plan-runtime.v14';
const LIFECYCLE_RMTX_PLAN_RUNTIME_SCHEMA = 'xtend.maraca.plan-runtime.v15';
const MANAGED_RMTX_PLAN_RUNTIME_SCHEMA = 'xtend.maraca.plan-runtime.v17';
const ORCHESTRATED_RMTX_PLAN_RUNTIME_SCHEMA = 'xtend.maraca.plan-runtime.v16';
const COMPONENT_XTENSION_PLAN_RUNTIME_SCHEMA = 'xtend.maraca.plan-runtime.v10';
const XTENSION_PLAN_RUNTIME_SCHEMA = 'xtend.maraca.plan-runtime.v8';
let xtensionRootSequence = 0;
const DOM_COMMIT_SCHEMA = 'xtend.rmt.dom-commit-result.v1';
const DOM_COMMIT_EVENT = 'xtend-maraca:dom-commit';
const SYSTEM_REFRESH_COMMAND = 'xtend.system.refresh';
const LIVE_FORM_DRAFT_EVENTS = new Set([
  'input',
  'input-changed',
  'textarea-changed',
  'textarea-invalid',
  'writer:change',
  'writer-change'
]);

function clone(value, fallback = null) {
  if (value == null || typeof value !== 'object') return value == null ? fallback : value;
  try { return JSON.parse(JSON.stringify(value)); } catch (_) { return fallback; }
}

function immutableClone(value, fallback = null) {
  const cloned = clone(value, fallback);
  const seen = new WeakSet();
  const freeze = (entry) => {
    if (!entry || typeof entry !== 'object' || seen.has(entry)) return entry;
    seen.add(entry);
    Object.values(entry).forEach(freeze);
    return Object.freeze(entry);
  };
  return freeze(cloned);
}

function asRecord(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function preservesActiveInputDraft(metadata = {}) {
  const record = asRecord(metadata);
  const commandEnvelope = asRecord(record.commandEnvelope);
  const source = asRecord(commandEnvelope.source);
  const eventName = String(record.eventName || source.event || '').trim().toLowerCase();
  return LIVE_FORM_DRAFT_EVENTS.has(eventName);
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function hasOwn(record, key) {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function runtimeFactory(api, name) {
  return api && typeof api[name] === 'function' ? api[name] : null;
}

function readPath(source, path) {
  const parts = String(path || '').split('.').filter(Boolean);
  if (parts.some((part) => ['__proto__', 'prototype', 'constructor'].includes(part))) return undefined;
  return parts.reduce((value, part) => value == null ? undefined : value[part], source);
}

function writePath(source, path, value) {
  const parts = String(path || '').split('.').filter(Boolean);
  if (parts.some((part) => ['__proto__', 'prototype', 'constructor'].includes(part))) return source;
  let cursor = source;
  parts.forEach((part, index) => {
    if (index === parts.length - 1) cursor[part] = value;
    else {
      if (!cursor[part] || typeof cursor[part] !== 'object' || Array.isArray(cursor[part])) cursor[part] = {};
      cursor = cursor[part];
    }
  });
  return source;
}

function stableValue(value) {
  try { return JSON.stringify(value); } catch (_) { return String(value); }
}

function diffKeys(previous, next) {
  const before = asRecord(previous);
  const after = asRecord(next);
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => stableValue(before[key]) !== stableValue(after[key]));
}

function safeActionData(value, seen = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value)) return value;
  if (!value || typeof value !== 'object' || seen.has(value) || Object.getOwnPropertySymbols(value).length) throw new TypeError('Compiled values must be finite, acyclic JSON data.');
  const descriptors = Object.getOwnPropertyDescriptors(value), array = Array.isArray(value), prototype = Object.getPrototypeOf(value);
  if (!array && prototype !== Object.prototype && prototype !== null || Object.values(descriptors).some(entry => !hasOwn(entry, 'value'))) throw new TypeError('Compiled values cannot contain prototypes or accessors.');
  seen.add(value);
  try {
    if (array) {
      if (Object.keys(descriptors).length !== value.length + 1) throw new TypeError('Compiled arrays must be dense data.');
      return Array.from({ length: value.length }, (_, index) => safeActionData(descriptors[index].value, seen));
    }
    const result = {};
    for (const [key, descriptor] of Object.entries(descriptors)) {
      if (!descriptor.enumerable || ['__proto__', 'prototype', 'constructor'].includes(key)) throw new TypeError('Unsafe compiled data field.');
      result[key] = safeActionData(descriptor.value, seen);
    }
    return result;
  } finally { seen.delete(value); }
}

function actionTemplateValue(node, resolve, seen = new Set()) {
  if (!node || typeof node !== 'object' || Array.isArray(node) || seen.has(node)) throw new TypeError('Invalid compiled value template.');
  const prototype = Object.getPrototypeOf(node);
  if (prototype !== Object.prototype && prototype !== null) throw new TypeError('Compiled value templates must be plain data.');
  const descriptors = Object.getOwnPropertyDescriptors(node);
  if (Object.values(descriptors).some(entry => !hasOwn(entry, 'value'))) throw new TypeError('Compiled value templates cannot contain accessors.');
  const fields = Object.keys(node);
  const exact = names => fields.length === names.length && names.every(name => hasOwn(node, name));
  seen.add(node);
  try {
    if (node.kind === 'literal' && exact(['kind', 'value'])) return clone(node.value, node.value);
    if (node.kind === 'path' && exact(['kind', 'value']) && typeof node.value === 'string') return resolve(node.value);
    if (node.kind === 'array' && exact(['kind', 'items']) && Array.isArray(node.items)) return node.items.map(value => actionTemplateValue(value, resolve, seen));
    if (node.kind === 'object' && exact(['kind', 'fields']) && Array.isArray(node.fields)) {
      const result = {};
      for (const field of node.fields) {
        if (!field || typeof field !== 'object' || Array.isArray(field) || Object.keys(field).length !== 2 || !hasOwn(field, 'key') || !hasOwn(field, 'value')
          || Object.values(Object.getOwnPropertyDescriptors(field)).some(entry => !hasOwn(entry, 'value'))
          || typeof field.key !== 'string' || ['__proto__', 'prototype', 'constructor'].includes(field.key) || hasOwn(result, field.key)) throw new TypeError('Invalid compiled object template field.');
        result[field.key] = actionTemplateValue(field.value, resolve, seen);
      }
      return result;
    }
    throw new TypeError('Unknown compiled value template.');
  } finally { seen.delete(node); }
}

function reducerValue(value, payload, result, modelRuntime, error, valueKind, extended = false) {
  if (valueKind != null && !['literal', 'reference', 'template'].includes(valueKind)) throw new TypeError('Unknown compiled reducer value kind.');
  if (valueKind === 'template') return actionTemplateValue(safeActionData(value), reference => reducerValue(reference, payload, result, modelRuntime, error, 'reference', extended));
  if (valueKind === 'literal') return safeActionData(value);
  const referencePattern = extended ? /^(?:state|selector|input|payload|result|error)(?:\.[A-Za-z_$][A-Za-z0-9_$-]*)*$/u
    : /^(?:state|selector|input|payload|result|error)(?:\.[A-Za-z_][A-Za-z0-9_-]*)*$/u;
  if (valueKind === 'reference' && (typeof value !== 'string' || !referencePattern.test(value) || value.split('.').some(part => ['__proto__', 'prototype', 'constructor'].includes(part)))) throw new TypeError('Unsafe or unsupported managed reducer reference.');
  if (typeof value !== 'string') return clone(value, value);
  if (value === 'input' || value === 'payload') return clone(payload, {});
  if (value.startsWith('input.')) return readPath(payload, value.slice(6));
  if (value.startsWith('payload.')) return readPath(payload, value.slice(8));
  if (value === 'result') return clone(result, {});
  if (value.startsWith('result.')) return readPath(result, value.slice(7));
  if (valueKind === 'reference' && value === 'error') return clone(error, null);
  if (valueKind === 'reference' && value.startsWith('error.')) return readPath(error, value.slice(6));
  if (valueKind === 'reference' && /^(?:state|selector)\./u.test(value)) {
    if (modelRuntime && typeof modelRuntime.resolve === 'function') return modelRuntime.resolve(value);
    const reader = modelRuntime && (modelRuntime.modelReader || modelRuntime.model || modelRuntime);
    if (!reader || typeof reader.snapshot !== 'function') throw new TypeError('Managed references require the isolated Model snapshot reader.');
    const snapshot = asRecord(reader.snapshot()), stateReference = value.startsWith('state.');
    const records = asRecord(stateReference ? snapshot.states : snapshot.selectors);
    const path = value.slice(stateReference ? 6 : 9);
    const owner = Object.keys(records).filter(id => path === id || path.startsWith(id + '.')).sort((a, b) => b.length - a.length)[0];
    if (!owner) throw new TypeError('Managed reference does not resolve to a declared Model symbol.');
    const resolved = stateReference && typeof reader.getState === 'function' ? reader.getState(owner)
      : !stateReference && typeof reader.select === 'function' ? reader.select(owner) : records[owner];
    return path === owner ? clone(resolved, resolved) : readPath(resolved, path.slice(owner.length + 1));
  }
  if (valueKind === 'reference') throw new TypeError('Unsupported managed reducer reference.');
  return value;
}

const VISIBILITY_ATTRIBUTES = new Set(['hidden', 'data-rmt-hidden-display', 'data-xt-surface-transitioning']);
const VALIDATION_ATTRIBUTES = new Set(['invalid', 'aria-invalid', 'aria-errormessage', 'aria-describedby', 'data-rmt-invalid', 'data-validation-message']);
const VISIBILITY_STYLES = new Set([
  'display',
  'visibility',
  'pointer-events',
  'opacity',
  'transform',
  'transform-origin',
  'transition',
  'filter',
  'will-change'
]);

function descriptorForOwners(descriptor, reservations = {}) {
  if (Array.isArray(descriptor)) return descriptor.map((entry) => descriptorForOwners(entry, reservations));
  if (!descriptor || typeof descriptor !== 'object') return descriptor;
  const next = { ...descriptor };
  if (descriptor.attributes && typeof descriptor.attributes === 'object' && !Array.isArray(descriptor.attributes)) {
    next.attributes = {};
    Object.entries(descriptor.attributes).forEach(([name, value]) => {
      const normalized = String(name).toLowerCase();
      if (reservations.visibility && VISIBILITY_ATTRIBUTES.has(normalized)) {
        // Surface roots already have a Transition-owned Model projection.
        // Nested hidden intent must reach the same owner without a DOM write.
        if (normalized === 'hidden' && !descriptor.surface && !descriptor.attributes['data-maraca-surface']) {
          if (next.visibility && Object.prototype.hasOwnProperty.call(next.visibility, 'hidden')) throw new Error('Ambiguous hidden visibility declaration.');
          next.visibility = { hidden: value === '' ? true : value };
        }
        return;
      }
      if (reservations.validation && VALIDATION_ATTRIBUTES.has(normalized)) return;
      if (normalized === 'style' && value && typeof value === 'object' && !Array.isArray(value)) {
        next.attributes['style'] = Object.fromEntries(Object.entries(value).filter(([styleName]) => (
          !reservations.visibility || !VISIBILITY_STYLES.has(String(styleName).toLowerCase())
        )));
        return;
      }
      next.attributes[name] = value;
    });
  }
  if (reservations.events) delete next.events;
  ['children', 'descriptors', 'nodes'].forEach((key) => {
    if (Array.isArray(descriptor[key])) next[key] = descriptor[key].map((entry) => descriptorForOwners(entry, reservations));
  });
  ['child', 'content', 'fallback', 'then', 'else', 'empty', 'template', 'itemTemplate', 'node', 'descriptor'].forEach((key) => {
    if (descriptor[key] && typeof descriptor[key] === 'object') next[key] = descriptorForOwners(descriptor[key], reservations);
  });
  if (descriptor.slots && typeof descriptor.slots === 'object' && !Array.isArray(descriptor.slots)) {
    next.slots = Object.fromEntries(Object.entries(descriptor.slots).map(([name, value]) => [
      name,
      descriptorForOwners(value, reservations)
    ]));
  }
  return next;
}

export const RMTX_SSR_PLAN_RUNTIME_API_VERSION = '1.0.0';
/** Read-only preview by the same Model implementation used by the runtime.
 * Signature verification belongs to the caller and must precede this call. */
export function createMaracaRmtxSSRModelSnapshot(program, states, stateApi) {
  const factory = stateApi?.createRmtStateSelectorRuntime;
  if (typeof factory !== 'function') throw new TypeError('SSR requires the official Model snapshot factory.');
  const model = factory({states:program.state.states,selectors:program.state.selectors,derive:program.state.derive || program.state.derived || [],
    reducers:program.state.reducers,initialState:states,stateProjectionPort:null,strict:false});
  try { return model.modelReader.snapshot(); } finally { model.dispose?.(); }
}

export function createMaracaPlanRuntime(inputOptions = {}) { return createPlanRuntime(inputOptions, false); }
export function createMaracaRmtxSSRPlanRuntime(inputOptions = {}) { return createPlanRuntime(inputOptions, true); }
function createPlanRuntime(inputOptions, rmtxSSR) {
  const options = Object.freeze({ ...asRecord(inputOptions) });
  // The native data profile preserves typed keys. Check the raw boundary before
  // a JSON clone could normalize negative zero or execute a data accessor.
  const nativePort = options.nativeViewRuntimePort;
  const checkNativeData = (value, allowUndefined) => nativePort.assertNativeCanonicalData(value, allowUndefined);
  const rawPlan = asRecord(options.plan);
  const schemaDescriptor = Object.getOwnPropertyDescriptor(rawPlan, 'schema');
  if (schemaDescriptor && !hasOwn(schemaDescriptor, 'value')) throw new TypeError('A Maraca plan schema must be an own data field.');
  const managedInput = schemaDescriptor?.value === 'xtend.maraca.build-plan.v12';
  const orchestrationInput = managedInput || schemaDescriptor?.value === 'xtend.maraca.build-plan.v11';
  const lifecycleInput = orchestrationInput || schemaDescriptor?.value === 'xtend.maraca.build-plan.v10';
  const lifecyclePort = options.nativeLifecycleRuntimePort;
  if (lifecycleInput && (lifecyclePort?.NATIVE_LIFECYCLE_RUNTIME_API_VERSION !== (managedInput ? '3.0.0' : orchestrationInput ? '2.0.0' : '1.0.0') || typeof lifecyclePort.createNativeLifecycleIntegration !== 'function'))
    throw new TypeError('Source6 requires the explicit Native lifecycle runtime entry.');
  const nativeInput = lifecycleInput || schemaDescriptor?.value === 'xtend.maraca.build-plan.v9';
  if (nativeInput) {
    if (nativePort?.NATIVE_VIEW_PROJECTION_API_VERSION !== (managedInput ? '4.0.0' : orchestrationInput ? '3.0.0' : lifecycleInput ? '2.0.0' : '1.0.0')
        || ['assertNativeCanonicalData', 'validateNativeViewProgram', 'materializeNativeView'].some(method => typeof nativePort[method] !== 'function'))
      throw new TypeError('Native RMTX requires its complete Native View projection port v1.');
    checkNativeData(options.plan, true);
    if (options.initialState !== undefined) checkNativeData(options.initialState);
  }
  const plan = immutableClone(rawPlan, {});
  if (['xtend.maraca.build-plan.v9', 'xtend.maraca.build-plan.v10', 'xtend.maraca.build-plan.v11', 'xtend.maraca.build-plan.v12'].includes(plan.schema) && !nativeInput) throw new TypeError('Native plans require an explicit own schema field before normalization.');
  const normalizedInitialState = immutableClone(asRecord(options.initialState || plan.state), {});
  const normalizedStreamLifecycleActions = immutableClone(asRecord(options.streamLifecycleActions), {});
  const root = options.root;
  const hostServices = Object.freeze({ ...asRecord(options.hostServices) });
  let hostServiceRegistry = options.hostServiceRegistry || (typeof options.hostServices?.invoke === 'function' ? options.hostServices : null);
  const dataSourceAdapters = Object.freeze({ ...asRecord(options.dataSourceAdapters) });
  const orchestration = asRecord(plan.orchestration);
  const artifact = asRecord(orchestration.artifact || plan.artifact);
  const composed = hasOwn(plan, 'xtensionComposition');
  const compositionPort = options.xtensionCompositionPort;
  const ssrSession = rmtxSSR ? options.rmtxSSRSession : ['xtend.maraca.xtension-composition-port.v2','xtend.maraca.xtension-composition-port.v5'].includes(compositionPort?.schema) ? compositionPort.ssrSession : null;
  if (rmtxSSR && (ssrSession?.schema !== 'xtend.maraca.xtension-ssr-session.v3' || typeof ssrSession.confirmRestored !== 'function' || typeof options.rmtxSSRBindingAdmission !== 'function'
    || compositionPort && (compositionPort.schema !== 'xtend.maraca.xtension-composition-port.v11' || compositionPort.ssrSession !== ssrSession || compositionPort.resumeBindingsRuntime?.XTENSION_RMTX_RESUME_STATE_BINDING_API_VERSION !== '4.0.0'))) throw new TypeError('The RMTX SSR runtime requires its prepared v3 session and new composition/resume ports.');
  if (!rmtxSSR && options.rmtxSSRSession !== undefined) throw new TypeError('A legacy runtime cannot receive the RMTX SSR handoff.');
  if (compositionPort?.schema === 'xtend.maraca.xtension-composition-port.v5' && !ssrSession) throw new TypeError('The component SSR port requires its v2 session.');
  if (!rmtxSSR && ssrSession && (ssrSession.schema !== (compositionPort.schema === 'xtend.maraca.xtension-composition-port.v5' ? 'xtend.maraca.xtension-ssr-session.v2' : 'xtend.maraca.xtension-ssr-session.v1') || compositionPort.resumeBindingsRuntime?.XTENSION_RESUME_STATE_BINDING_API_VERSION !== '3.0.0')) throw new TypeError('SSR requires the prepared v1 session and resume binding API 3.');
  const isManaged = plan.schema === 'xtend.maraca.build-plan.v12';
  const isOrchestrated = isManaged || plan.schema === 'xtend.maraca.build-plan.v11';
  const lifecycleProfile = isOrchestrated ? lifecyclePort.profile : null;
  const isLifecycle = isOrchestrated || plan.schema === 'xtend.maraca.build-plan.v10';
  const isNative = isLifecycle || plan.schema === 'xtend.maraca.build-plan.v9';
  const typedProfile = isNative || plan.schema === 'xtend.maraca.build-plan.v8';
  const inlineProfile = plan.xtensionComposition?.schema === (lifecycleProfile?.compositionArtifactSchema || (isLifecycle ? 'xtend.maraca.xtension-composition-artifact.v11' : isNative ? 'xtend.maraca.xtension-composition-artifact.v10' : 'xtend.maraca.xtension-composition-artifact.v9'));
  if (typedProfile && (artifact.schema !== (lifecycleProfile?.programSchema || (isLifecycle ? 'xtend.rmt.app-orchestration.v4' : isNative ? 'xtend.rmt.app-orchestration.v3' : 'xtend.rmt.app-orchestration.v2')) || artifact.actions?.schema !== (isManaged ? 'xtend.rmt.action-plan.v3' : 'xtend.rmt.action-plan.v2')
      || artifact.actions?.inputContract?.schema !== 'xtend.rmt.action-input-contract.v1') || !typedProfile && ['xtend.rmt.app-orchestration.v2','xtend.rmt.app-orchestration.v3','xtend.rmt.app-orchestration.v4','xtend.rmt.app-orchestration.v5','xtend.rmt.app-orchestration.v6'].includes(artifact.schema))
    throw new TypeError('Typed RMTX orchestration requires its matching v8 plan and input contract.');
  if (!rmtxSSR && typedProfile && (ssrSession || options.adoptExisting === true)) throw new TypeError('RMTX orchestration profile4 currently requires the CSR runtime; SSR adoption is an A06.6 target.');
  const scoped = plan.xtensionComposition?.schema === 'xtend.maraca.xtension-composition-artifact.v8', componentProfile = scoped || plan.xtensionComposition?.schema === 'xtend.maraca.xtension-composition-artifact.v7';
  const runtimeSchema = rmtxSSR ? 'xtend.maraca.plan-runtime.v18' : lifecycleProfile?.runtimeSchema || (isLifecycle ? LIFECYCLE_RMTX_PLAN_RUNTIME_SCHEMA : isNative ? NATIVE_RMTX_PLAN_RUNTIME_SCHEMA : typedProfile ? RMTX_PLAN_RUNTIME_SCHEMA : scoped ? ssrSession ? COMPONENT_SSR_PLAN_RUNTIME_SCHEMA : SCOPED_COMPONENT_PLAN_RUNTIME_SCHEMA : componentProfile ? COMPONENT_XTENSION_PLAN_RUNTIME_SCHEMA : ssrSession ? SSR_XTENSION_PLAN_RUNTIME_SCHEMA : composed ? XTENSION_PLAN_RUNTIME_SCHEMA : PLAN_RUNTIME_SCHEMA);
  if (composed && typedProfile && (!inlineProfile || !rmtxSSR && compositionPort?.schema !== (lifecycleProfile?.compositionPortSchema || (isLifecycle ? 'xtend.maraca.xtension-composition-port.v8' : isNative ? 'xtend.maraca.xtension-composition-port.v7' : 'xtend.maraca.xtension-composition-port.v6')) || typeof compositionPort.bind !== 'function')) throw new TypeError('Inline RMTX providers require the matching composition and port.');
  if (composed && !typedProfile && !rmtxSSR && (plan.schema !== (scoped ? 'xtend.maraca.build-plan.v7' : componentProfile ? 'xtend.maraca.build-plan.v6' : 'xtend.maraca.build-plan.v5') || !['xtend.maraca.xtension-composition-artifact.v2', 'xtend.maraca.xtension-composition-artifact.v3', 'xtend.maraca.xtension-composition-artifact.v4', 'xtend.maraca.xtension-composition-artifact.v5', 'xtend.maraca.xtension-composition-artifact.v6', 'xtend.maraca.xtension-composition-artifact.v7','xtend.maraca.xtension-composition-artifact.v8'].includes(plan.xtensionComposition?.schema) || !['xtend.maraca.xtension-composition-port.v1', 'xtend.maraca.xtension-composition-port.v2', 'xtend.maraca.xtension-composition-port.v3','xtend.maraca.xtension-composition-port.v4','xtend.maraca.xtension-composition-port.v5'].includes(compositionPort?.schema) || typeof compositionPort.bind !== 'function')) throw new TypeError('Integrated XTensions require a version-matched v5/v6/v7 plan, artifact and prepared composition port.');
  if (composed && !typedProfile && !rmtxSSR && !(scoped ? ['xtend.maraca.xtension-composition-port.v4','xtend.maraca.xtension-composition-port.v5'] : componentProfile ? ['xtend.maraca.xtension-composition-port.v3'] : ['xtend.maraca.xtension-composition-port.v1','xtend.maraca.xtension-composition-port.v2']).includes(compositionPort?.schema)) throw new TypeError('The composition port must match its profile.');
  if (composed && (options.createXTensionHost !== undefined || options.xtensionBindingsRuntime !== undefined || options.adoptExisting === true && !ssrSession) || !composed && compositionPort !== undefined) throw new TypeError('Automatic and manual XTension composition cannot be mixed.');
  let createXTensionHost = options.createXTensionHost;
  let xtensionRoot = null;
  const bindingRuntime = composed ? compositionPort.bindingsRuntime : options.xtensionBindingsRuntime;
  let bindingArtifact = null;
  if (hasOwn(asRecord(options.plan), 'xtensionBindings')) {
    if (!bindingRuntime || typeof bindingRuntime[lifecycleProfile?.bindingValidator || (isLifecycle ? 'validateLifecycleStateBindingArtifact' : 'validateStateBindingArtifact')] !== 'function' || typeof bindingRuntime.materializeStateBindingArtifact !== 'function'
        || typeof bindingRuntime[lifecycleProfile?.registryFactory || (isLifecycle ? 'createXTensionLifecycleStateRegistry' : isNative ? 'createXTensionNativeStateRegistry' : typedProfile ? 'createXTensionProjectionStateRegistry' : 'createXTensionStateRegistry')] !== 'function'
        || (isLifecycle ? bindingRuntime[lifecycleProfile?.registryMarker || 'XTENSION_LIFECYCLE_STATE_BINDING_API_VERSION'] !== (lifecycleProfile?.registryVersion || '5.0.0') : isNative ? bindingRuntime.XTENSION_NATIVE_STATE_BINDING_API_VERSION !== '4.0.0' : typedProfile && bindingRuntime.XTENSION_PROJECTION_STATE_BINDING_API_VERSION !== '3.0.0')) {
      throw new TypeError('XTension binding artifacts require the explicit state-binding runtime port.');
    }
    bindingArtifact = bindingRuntime[lifecycleProfile?.bindingValidator || (isLifecycle ? 'validateLifecycleStateBindingArtifact' : 'validateStateBindingArtifact')](options.plan.xtensionBindings, artifact);
    if (bindingArtifact.bindings.length && !composed && typeof createXTensionHost !== 'function') throw new TypeError('Bound Maraca plans require a trusted createXTensionHost factory.');
    if (options.adoptExisting === true && !ssrSession && bindingArtifact.bindings.some((entry) => entry.presence || entry.repeat)) {
      throw new TypeError('Conditional XTension hosts require client rendering; adoption requires the separate restore contract.');
    }
  }
  if (isNative && typeof options.fabric?.runFiber !== 'function') throw new TypeError('Native RMTX requires the actual Fabric runFiber port.');
  const nativeProgram = isNative ? nativePort.validateNativeViewProgram(artifact) : null;
  const urlCodec = options.urlStateRuntime;
  if (options.urlStatePolicy && (!bindingArtifact || urlCodec?.API_VERSION !== (lifecycleProfile?.urlVersion || (isLifecycle ? '4.0.0' : isNative ? '3.0.0' : typedProfile ? '2.0.0' : '1.0.0')) || typeof urlCodec.createURLStateContract !== 'function')) {
    throw new TypeError('URL state requires bindings and the profile-matched v1/v2 URL-state runtime port.');
  }
  const urlState = options.urlStatePolicy ? urlCodec.createURLStateContract(options.urlStatePolicy, { program: artifact, bindings: options.plan.xtensionBindings }) : null;
  let urlViewSnapshot = null, urlViewEpoch = -1;
  const markURLView = current => {
    urlViewSnapshot = current && urlState ? urlCodec.canonical(modelSnapshot()?.states) : null;
    urlViewEpoch = shellEpoch;
  };
  let xtensionRegistry = null, xtensionDisposal = null, xtensionsClosed = false;
  let nativeDisposal = null, nativeControlsClosed = false;
  const boundXTensions = [];
  const boundXTensionSurfaces = new Set(bindingArtifact?.bindings.map((entry) => entry.surface) || []);
  const xtensionRetirements = new Set();
  // Populated only from the trusted host factory's runtime facade. Neither
  // serialized bindings nor DOM attributes can nominate a resource owner.
  const xtensionOwnerSurfaces = new Map();

  function presentXTensionEntries(snapshot) {
    const admission = rmtxSSR && (ssrSession.mode === 'server' || phase !== 'ready') ? options.rmtxSSRBindingAdmission(snapshot) : nativeLifecycle?.bindingAdmission?.(snapshot) || nativeLifecycle?.admission(snapshot);
    return bindingArtifact ? bindingRuntime.materializeStateBindingArtifact(bindingArtifact, snapshot, admission)
      .filter(entry => !surfaceDestroyed(isOrchestrated ? entry.hostSurface : entry.surface)
        && !surfaceDestroyed(xtensionOwnerSurfaces.get(entry.hostSurface))
        && (!admission || admission[entry.surface] !== false
          && (!xtensionOwnerSurfaces.has(entry.hostSurface) || admission[xtensionOwnerSurfaces.get(entry.hostSurface)] !== false))) : [];
  }

  function retireXTension(entry, reason) {
    const index = boundXTensions.indexOf(entry);
    if (index < 0) return;
    boundXTensions.splice(index, 1);
    ssrSession?.retire(entry.instance.identity.address);
    // Registry disposal revokes Model deliveries and intent authority before
    // the asynchronous foreign-root cleanup begins.
    const retirement = Promise.resolve(entry.instance.dispose(reason));
    xtensionRetirements.add(retirement);
    retirement.finally(() => xtensionRetirements.delete(retirement)).catch(() => {});
  }

  function retireDestroyedXTensions() {
    for (const entry of [...boundXTensions]) {
      if (surfaceDestroyed(isOrchestrated ? entry.hostSurface : entry.surface) || surfaceDestroyed(xtensionOwnerSurfaces.get(entry.hostSurface))) {
        retireXTension(entry, 'surface-lifetime-ended');
      }
    }
  }

  async function retireAbsentXTensions(snapshot) {
    if (!bindingArtifact) return;
    try {
      // Validate the complete next set before changing any existing lifetime.
      const present = new Set(presentXTensionEntries(snapshot).map((entry) => entry.hostSurface));
      const removed = boundXTensions.filter((entry) => !present.has(entry.hostSurface));
      for (const entry of removed) {
        retireXTension(entry, 'model-presence-removed');
      }
      await raceDisposed(Promise.all([...xtensionRetirements]));
    } catch (error) {
      if (phase !== 'disposed') {
        phase = 'failed';
        recordDiagnostic('xtend.maraca.xtension.presence', 'error', error.message);
        teardownAdapters(false);
      }
      throw error;
    }
  }

  function initializeXTensions() {
    if (!bindingArtifact?.bindings.length || xtensionRegistry) return;
    const {kernel, surfaceGraph, surfaceController} = runtimes;
    if (composed) createXTensionHost = compositionPort.bind({plan, fabric: options.fabric,
      kernelWork: {scheduler: kernel.scheduler, rootId: xtensionRoot.rootId},
      resourceGraph: {kernel: xtensionRoot.kernel, ...(isOrchestrated && surfaceGraph.resourceGraph || {surfaceGraph, surfaceController})},
      ...(scoped || inlineProfile ? {resolveHostBinding(address) {
        const key = JSON.stringify([address.documentId,address.declarationId,address.keys]);
        return presentXTensionEntries(modelReader.snapshot()).find(entry => JSON.stringify([entry.binding.address.documentId,entry.binding.address.declarationId,entry.binding.address.keys]) === key);
      }} : {})});
    xtensionRegistry = (rmtxSSR && typedProfile ? compositionPort.resumeBindingsRuntime.createXTensionRMTXResumeStateRegistry : ssrSession ? compositionPort.resumeBindingsRuntime.createXTensionResumeStateRegistry
      : lifecycleProfile ? bindingRuntime[lifecycleProfile.registryFactory] : isLifecycle ? bindingRuntime.createXTensionLifecycleStateRegistry : isNative ? bindingRuntime.createXTensionNativeStateRegistry : typedProfile ? bindingRuntime.createXTensionProjectionStateRegistry : bindingRuntime.createXTensionStateRegistry)({modelReader,
      commandDispatcher: {dispatch: (command,payload,metadata,lifetime) => dispatchCommand(command,payload,metadata,lifetime)},
      onDiagnostic: diagnostic => recordDiagnostic('xtend.maraca.xtension.binding','error',diagnostic.message,diagnostic)});
  }

  async function mountPresentXTensions() {
    if (!xtensionRegistry || phase === 'disposed' || phase === 'failed') return;
    try {
      for (const entry of presentXTensionEntries(modelReader.snapshot())) {
        if (phase === 'disposed') throw runtimeDisposedError();
        if (!(rmtxSSR && ssrSession.mode === 'server') && nativeLifecycle?.canMount?.(entry) === false) continue;
        if (boundXTensions.some((bound) => bound.hostSurface === entry.hostSurface)) continue;
        const container = surfaceElement(entry.hostSurface);
        if (!container) throw new Error(`XTension host ${entry.surface} was not rendered.`);
        const instance = xtensionRegistry.bind(entry.binding, (context) => {
          const host = createXTensionHost(Object.freeze({ ...context, container, surface: entry.surface, hostSurface: entry.hostSurface, binding: entry.binding }));
          const owningSurface = host && typeof host.snapshot === 'function'
            ? host.snapshot()?.resourceGraph?.surfaceId : null;
          if (typeof owningSurface === 'string' && owningSurface) xtensionOwnerSurfaces.set(entry.hostSurface, owningSurface);
          return host;
        });
        boundXTensions.push(Object.freeze({ surface: entry.surface, hostSurface: entry.hostSurface, instance }));
        ssrSession?.bind(entry, instance);
        await raceDisposed(ssrSession?.shouldAdopt(entry) ? instance.adopt(container) : instance.mount(container));
      }
    } catch (error) {
      if (phase !== 'disposed') {
        phase = 'failed';
        recordDiagnostic('xtend.maraca.xtension.mount', 'error', error.message);
        teardownAdapters(false);
      }
      throw error;
    }
  }
  const strict = orchestration.strict === true || orchestration.mode === 'strict';
  const surfaces = (asArray(artifact.surfaces).length ? asArray(artifact.surfaces) : asArray(plan.surfaces)).slice();
  const declaredActions = asArray(asRecord(artifact.actions).actions);
  let actionInputValidationPort = null;
  const validateActionInput = (actionId, payload) => {
    if (isNative) checkNativeData(payload);
    if (!typedProfile || !declaredActions.some(action => action.id === actionId)) return payload;
    if (actionInputValidationPort?.schema !== 'xtend.rmt.action-input-port.v1') throw new TypeError('The typed Action input port is not ready.');
    return actionInputValidationPort.validate(actionId, payload);
  };
  const declaredEvents = asArray(artifact.events);
  const declaredPortals = asArray(artifact.portals).length ? asArray(artifact.portals) : asArray(plan.portals);
  const declaredOverlays = asArray(artifact.overlays).length ? asArray(artifact.overlays) : asArray(plan.overlays);
  const transitionsEnabled = asRecord(plan.transitions).enabled === true;
  const requiresActionController = declaredActions.length > 0;
  const requiresEventRouter = declaredEvents.length > 0;
  const requiresSurfaceLifecycle = surfaces.length + declaredPortals.length + declaredOverlays.length > 0;
  const surfaceById = new Map(surfaces.filter(Boolean).map((surface) => [String(surface.id || ''), surface]));
  const surfaceIdsBySource = new Map();
  surfaces.forEach((surface) => {
    const source = String(surface && (surface.source && (surface.source.target || surface.source.ref) || surface.source) || '');
    const surfaceId = String(surface && surface.id || '');
    if (!source || !surfaceId) return;
    sourceCandidates(source).forEach((candidate) => {
      const ids = surfaceIdsBySource.get(candidate) || [];
      ids.push(surfaceId);
      surfaceIdsBySource.set(candidate, ids);
    });
  });
  asArray(asRecord(artifact.patchPlan).bindings).forEach(binding => {
    if (!surfaceById.has(binding.surface)) return;
    asArray(binding.sources).forEach(source => sourceCandidates(source).forEach(candidate => {
      const ids = surfaceIdsBySource.get(candidate) || [];
      if (!ids.includes(binding.surface)) ids.push(binding.surface);
      surfaceIdsBySource.set(candidate, ids);
    }));
  });

  const diagnostics = [];
  const diagnosticLimit = options.diagnosticLimit === Infinity ? Infinity
    : Number.isSafeInteger(options.diagnosticLimit) && options.diagnosticLimit >= 0 ? options.diagnosticLimit : 200;
  const diagnosticCodes = new Set();
  const subscriptions = new Set();
  const eventSubscriptions = new Set();
  const publications = [];
  let publishing = false;
  const modelSubscriptions = new Set();
  const disposers = new Set();
  const capturedDisposableObjects = new WeakSet();
  const projectedSurfaceVisibility = new Map();
  const revealedValidationFields = new Set();
  let generation = 0;
  let phase = 'created';
  let modules = null;
  let runtimes = null;
  let bootPromise = null;
  let renderCount = 0;
  let commitCount = 0;
  let stateCommitCount = 0;
  let lastCommit = null;
  let lastCommitReport = null;
  let lastPublishedEvent = null;
  let activeStateBuffer = null;
  let adaptersDisposed = false;
  let ownsKernel = false;
  let ownsHostServiceRegistry = false;
  let ownsResourceManager = false;
  let ownsSurfaceController = false;
  let ownsPresentationEffectPort = false;
  let ownsViewProjectionPort = false;
  let viewProjectionPort = options.viewProjectionPort || options.viewAdapter || null;
  let commandQueue = Promise.resolve();
  const presentationParents = new Map();
  const indexPresentationParents = (value, parent = null) => {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) { value.forEach(child => indexPresentationParents(child, parent)); return; }
    const id = value.surface && String(value.surface);
    if (id && parent && id !== parent) presentationParents.set(id, parent);
    Object.values(value).forEach(child => indexPresentationParents(child, id || parent));
  };
  indexPresentationParents(asRecord(artifact.render).root);
  const presentationBoundary = createMaracaAbortBoundary({ id: 'maraca.root' });
  const surfaceBoundaries = new Map();
  const commandPresentationVersions = new WeakMap();
  const surfaceLifetimes = new Map();
  const surfaceTargets = new Map();
  const shellClosedSurfaces = new Set();
  let currentSurfaceLifecycleSnapshot = null;
  let shellEpoch = 0;
  const nativeOwnerBoundaries = new Map();
  let nativePlatformHost = null;
  let rmtxNativeActivated = !rmtxSSR;
  let nativeEventConditionEvaluator = null;
  // Private, nonserialized correlation from the producer bridge to the actual Action.
  const nativeIntentTickets = new WeakMap(), nativePreparedTickets = new WeakMap(), nativePostCommitTickets = new WeakMap();
  const nativeProjectionTickets=new WeakMap(),nativePreparedProjectionTickets=new WeakMap();
  const nativeIntentProjection=isManaged?nativePort.intentDispatchReceiptPortV1||null:null;
  if(nativeIntentProjection&&(nativeIntentProjection.schema!=='xtend.rmt.native-intent-dispatch-receipt-provider.v1'||nativeIntentProjection.apiVersion!=='1.0.0'||['capture','withProjection'].some(name=>typeof nativeIntentProjection[name]!=='function')))throw new TypeError('Native intent projection requires its complete separate receipt provider API1.');
  const nativeOwnedIO = isManaged && nativePort.intentOriginPort ? createNativeOwnedIOCoordinator({
    artifact, originPort: nativePort.intentOriginPort,
    resolveManagedContext: element => nativePort.resolveManagedComponent(element),
    verifyBinding(origin) {
      const rows = artifact.render.nativeView.events.filter(row => row.eventId === origin.eventId && row.action === origin.action && row.ref === origin.ref && row.event === origin.event);
      if (rows.length !== 1 || typeof nativePort.materializeNativeComponentBindings !== 'function' || !runtimes.state) return false;
      const snapshot = runtimes.state.modelReader ? runtimes.state.modelReader.snapshot() : runtimes.state.snapshot();
      const bindings = nativePort.materializeNativeComponentBindings(nativeProgram, snapshot);
      return bindings.some(binding => binding.declarationId === rows[0].component && binding.tag === origin.tag && binding.ref === origin.ref && binding.surfaceId === origin.owner.surfaceId && JSON.stringify(binding.keys) === JSON.stringify(origin.keys));
    },
    verifyResourceOwner(resource,origin) {
      const events=artifact.render.nativeView.events.filter(row=>row.eventId===origin.eventId&&row.action===origin.action&&row.ref===origin.ref&&row.event===origin.event);
      if(events.length!==1||!runtimes.state||typeof nativePort.materializeNativeComponentBindings!=='function')return false;
      const snapshot=runtimes.state.modelReader?runtimes.state.modelReader.snapshot():runtimes.state.snapshot();
      return nativePort.materializeNativeComponentBindings(nativeProgram,snapshot).some(binding=>binding.declarationId===events[0].component&&binding.tag===origin.tag&&binding.ref===origin.ref&&binding.surfaceId===origin.owner.surfaceId&&JSON.stringify(binding.keys)===JSON.stringify(origin.keys)
        &&asArray(plan.surfaces).some(surface=>surface.id===binding.surface&&surface.coreId===resource.owner));
    },
    onError: error => recordDiagnostic('maraca.native-owned-io', 'error', error.message)
  }) : null;
  const nativeRuntimeHost = isManaged ? Object.freeze({
    inspectControllerIdentity() {
      return Object.freeze({documentId: artifact.render.nativeView.documentId, controllerId: String(runtimes?.surfaceController?.managerId || options.surfaceController?.managerId || options.surfaceControllerId || 'xtend.maraca.surface-controller')});
    },
    resolve(binding) {
      const id = String(binding.surfaceId || '');
      const read = () => runtimes?.surfaceController?.readSnapshot({ includeDestroyed: true }).surfaces.find(row => row.id === id);
      const authority = read();
      if (!authority || !Number.isSafeInteger(authority.generation) || ['destroyed','destroying'].includes(authority.status)) throw new TypeError('Native component requires its actual live Surface Controller generation');
      let owned = nativeOwnerBoundaries.get(id);
      if (!owned || owned.generation !== authority.generation || owned.boundary.disposed) {
        owned?.boundary.dispose();
        owned = { generation: authority.generation, boundary: createMaracaAbortBoundary({ id: `native-owner:${id}`, parent: presentationBoundary }) };
        nativeOwnerBoundaries.set(id, owned);
      }
      const boundary = owned.boundary, token = boundary.capture(), epoch = shellEpoch;
      const current = () => phase !== 'disposed' && epoch === shellEpoch && boundary.isCurrent(token) && read()?.generation === authority.generation && !['destroyed','destroying'].includes(read()?.status);
      return Object.freeze({ owner: Object.freeze({ documentId: artifact.render.nativeView.documentId, surfaceId: id, controllerId: String(runtimes.surfaceController.managerId || options.surfaceControllerId || 'xtend.maraca.surface-controller'), generation: authority.generation }), signal: boundary.signal, isCurrent: current, isActive: () => rmtxNativeActivated && current() && getSurfaceBoundary(id).active && read()?.status === 'open' && !read()?.minimized && !read()?.collapsed,
        ports: Object.freeze({
          verifyNativeTerminalReceipt: (command,result,lease) => nativePlatformHost?.verifyNativeTerminalReceipt(command,result,lease) === true,
          isNativeEventEnabled(eventId,lease) {
            if (!current() || !lease.isCurrent()) return false;
            const sources = artifact.render.nativeView.events.filter(row => row.eventId === eventId && row.component === binding.declarationId && row.ref === binding.ref);
            const events = asArray(artifact.events).filter(row => row.id === eventId && row.component === binding.declarationId);
            if (sources.length !== 1 || events.length !== 1 || typeof nativeEventConditionEvaluator !== 'function') throw new TypeError('Native event requires its exact compiled component condition and live Model reader');
            const enabled = nativeEventConditionEvaluator(events[0].condition,{modelReader:runtimes.state.modelReader || runtimes.state.model});
            if (typeof enabled !== 'boolean') throw new TypeError('Native event condition must return a strict Boolean');
            return enabled;
          },
          dispatchValidatedIntent: (action,payload,lease) => dispatchCommand(action,payload,{ source:'native-component', nativeRef:lease.ref, surfaceId:id },lease),
          ...(nativeOwnedIO||nativeIntentProjection ? { dispatchValidatedIntentWithOriginV1(action,payload,lease,origin) {
            const projection=nativeIntentProjection?.capture(origin,lease,action);
            const ticket = nativeOwnedIO?.capture({ action, payload, lease, origin });
            const operation = () => {
              if(!projection)return dispatchCommand(action,payload,{ source:'native-component', nativeRef:lease.ref, surfaceId:id },lease);
              nativeProjectionTickets.set(lease,projection);
              try{return Promise.resolve(dispatchCommand(action,payload,{ source:'native-component', nativeRef:lease.ref, surfaceId:id },lease)).finally(()=>nativeProjectionTickets.delete(lease));}
              catch(error){nativeProjectionTickets.delete(lease);throw error;}
            };
            if (!ticket) return operation();
            nativeIntentTickets.set(lease,ticket);
            return nativeOwnedIO.observeAction(ticket,operation).then(completion => {
              nativeIntentTickets.delete(lease);
              nativeOwnedIO.complete(ticket,completion);
              return nativeOwnedIO.unwrapActionCompletion(completion);
            }, error => { nativeIntentTickets.delete(lease); throw error; });
          } } : {}),
          dispatchComponentCommand: (capability,request,lease) => {
            if (typeof options.nativeComponentPorts?.dispatchComponentCommand !== 'function') throw new TypeError('Native commands require their compiled Kernel operation authority');
            return options.nativeComponentPorts.dispatchComponentCommand(capability,request,lease);
          },
          dispatch: (capability,args,lease) => {
            if (['router.bind','surface.bind','surface.manager.bind','surface.portal.bind'].includes(capability)) {
              if (!nativePlatformHost) throw new TypeError('Native platform requires its actual Controller/Graph adapter');
              return nativePlatformHost.dispatch(capability,args,lease);
            }
            if (capability === 'focus.request') {
              if (typeof runtimes.renderer?.focusNativeComponent !== 'function') throw new TypeError('Native focus requires the actual shared renderer focus port');
              return runtimes.renderer.focusNativeComponent(lease.element,args,{ isCurrent: lease.isCurrent, signal: lease.signal });
            }
            if (capability === 'layout.bind') {
              if (typeof runtimes.renderer?.createNativeSlotPresentationLease !== 'function') throw new TypeError('Native layout requires the actual shared renderer presentation lease');
              return runtimes.renderer.createNativeSlotPresentationLease(lease.element,args,{ isCurrent: lease.isCurrent, signal: lease.signal });
            }
            if (capability === 'overlay.acquire') {
              if (typeof runtimes.renderer?.createNativeOverlayLease !== 'function') throw new TypeError('Native overlays require the actual shared renderer overlay lease');
              return runtimes.renderer.createNativeOverlayLease(lease.element,args,{ root,owner:lease.owner,isCurrent:()=>lease.isCurrent()&&lease.isActive(),isActive:lease.isActive,signal:lease.signal });
            }
            const port = options.nativeComponentPorts || options.nativeServices;
            if (typeof port?.dispatch !== 'function') throw new TypeError('Native component capability requires an injected owner-scoped service port: '+capability);
            return port.dispatch(capability,args,lease);
          },
          onError: error => recordDiagnostic('maraca.native-component','error',error.message)
        })
      });
    }
  }) : null;
  if (isManaged && options.installNativeRuntimeHost) options.installNativeRuntimeHost(nativeRuntimeHost);
  const nativeLifecycle = isLifecycle ? lifecyclePort.createNativeLifecycleIntegration(artifact, {
    nativeRuntimeHost,
    installNativePlatformHost(host) { nativePlatformHost = host; },
    readAuthority: () => runtimes?.surfaceController?.readSnapshot({ includeDestroyed: true }), boundary: getSurfaceBoundary,
    contentExists: id => { const node = viewProjectionPort?.resolveSurface(id); return !!node && root.contains(node); },
    shellEpoch: () => shellEpoch, snapshot: () => runtimes.state.snapshot(),
    platform: () => ({runtimes, options, root, surfaces, surfaceById, presentationParents, boundXTensions, xtensionOwnerSurfaces, xtensionRetirements, viewProjectionPort, bindingArtifact, createXTensionHost, scheduleWork, retireXTension, mountPresentXTensions, reindexSurfaces, reconcileEvents, renderView, phase: () => phase, onError: error => recordDiagnostic('maraca.native-lifecycle', 'error', error.message)})
  }) : null;
  const rendererComponentRegistry = () => !options.domRenderer && nativeLifecycle?.rendererRegistry
    ? nativeLifecycle.rendererRegistry(options.componentRegistry) : options.componentRegistry;
  const creatingBoundaries = new Set();
  function surfaceDestroyed(id, visited = new Set()) {
    if (!id) return false;
    id = String(id);
    if (visited.has(id)) return false;
    visited.add(id);
    const record = surfaceLifetimes.get(id);
    if (record && ['destroyed', 'destroying'].includes(record.status)) return true;
    const definition = surfaceById.get(id);
    const parent = definition && (definition.parentId || definition.parent) || presentationParents.get(id);
    return parent ? surfaceDestroyed(parent, visited) : false;
  }

  function readSurfaceLifecycleSnapshot(fallback = currentSurfaceLifecycleSnapshot) {
    const controller = runtimes && runtimes.surfaceController;
    if (!controller || typeof controller.readSnapshot !== 'function') return fallback;
    const complete = controller.readSnapshot({ includeDestroyed: true });
    if (!complete || !Array.isArray(complete.surfaces)) return fallback;
    const records = complete.surfaces.slice();
    const present = new Set(records.map(record => String(record.id)));
    // The complete current registry may already have evicted older tombstones.
    // Absence cannot retain a previously granted lifetime. This is an internal
    // projection of ended authority, not a fabricated Controller record or a
    // change to the public bounded snapshot/history contract.
    for (const [id, previous] of surfaceLifetimes) {
      if (!present.has(id)) records.push({ id, status: 'destroyed',
        ...(Number.isSafeInteger(previous.generation) ? { generation: previous.generation } : {}) });
    }
    return { surfaces: records };
  }

  function projectSurfaceLifecycle(phase = 'project') {
    if (adaptersDisposed || !runtimes?.renderer || typeof viewProjectionPort?.projectSurfaceLifecycle !== 'function') return null;
    const snapshot = readSurfaceLifecycleSnapshot();
    if (!snapshot) return null;
    return viewProjectionPort.projectSurfaceLifecycle(snapshot, {
      phase, renderer: runtimes.renderer, ownership,
      context: createRenderContext({ operation: 'maraca.surface-lifecycle.' + phase })
    });
  }
  function getSurfaceBoundary(id) {
    if (id == null || id === '') return presentationBoundary;
    id = String(id);
    if (!surfaceBoundaries.has(id)) {
      if (creatingBoundaries.has(id)) throw new Error(`Cyclic Surface presentation parent: ${id}`);
      creatingBoundaries.add(id);
      try {
      const surface = surfaceById.get(id);
      const parentId = surface && (surface.parentId || surface.parent) || presentationParents.get(id);
      surfaceBoundaries.set(id, createMaracaAbortBoundary({ id, parent: parentId && parentId !== id ? getSurfaceBoundary(parentId) : presentationBoundary }));
      const boundary = surfaceBoundaries.get(id);
      commandPresentationVersions.set(boundary, 0);
      boundary.onInvalidate(reason => {
        // A command may open its own previously hidden target during hydration.
        // Exit/replacement still fences every older command, even after reopening.
        if (!['surface-opened', 'model-shown'].includes(reason)) commandPresentationVersions.set(boundary, commandPresentationVersions.get(boundary) + 1);
      });
      } finally { creatingBoundaries.delete(id); }
    }
    return surfaceBoundaries.get(id);
  }
  function syncSurfaceBoundaries(snapshot) {
    currentSurfaceLifecycleSnapshot = snapshot;
    const modelSnapshot = runtimes?.state && typeof runtimes.state.snapshot === 'function' ? runtimes.state.snapshot() : null;
    const records = asArray(snapshot && snapshot.surfaces);
    const ordered = [], visited = new Set(), visiting = new Set();
    const index = new Map(records.map(record => [String(record.id), record]));
    const visit = record => {
      const id = String(record.id);
      if (visited.has(id)) return;
      if (visiting.has(id)) throw new Error(`Cyclic Surface presentation parent: ${id}`);
      visiting.add(id);
      const definition = surfaceById.get(id);
      const parent = definition && (definition.parentId || definition.parent) || presentationParents.get(id);
      if (index.has(parent)) visit(index.get(parent));
      visiting.delete(id); visited.add(id); ordered.push(record);
    };
    records.forEach(visit);
    for (const record of ordered) {
      const id = String(record.id);
      const previous = surfaceLifetimes.get(id);
      const visible = record.status === 'open' && !record.minimized && !record.collapsed;
      const definition = surfaceById.get(id);
      const modelHidden = definition && modelSnapshot ? surfaceHidden(modelSnapshot, definition) === true : false;
      const admitted = visible && !modelHidden && (!shellClosedSurfaces.has(id) || previous && !previous.visible);
      let boundary = getSurfaceBoundary(id);
      const destroyed = ['destroyed', 'destroying'].includes(record.status);
      const nativeOwner = nativeOwnerBoundaries.get(id);
      if (nativeOwner && (destroyed || nativeOwner.generation !== record.generation)) { nativeOwner.boundary.dispose(); nativeOwnerBoundaries.delete(id); }
      const wasDestroyed = previous && ['destroyed', 'destroying'].includes(previous.status);
      const authorizedRecreation = !wasDestroyed || Number.isSafeInteger(record.generation)
        && Number.isSafeInteger(previous.generation) && record.generation > previous.generation;
      if (wasDestroyed && !destroyed && !authorizedRecreation) continue;
      // A new facade may be created only for an authoritative new generation.
      // Reopening a child after its parent was explicitly recreated also gets
      // a new boundary; every token referring to the old facade stays dead.
      if (boundary.disposed && !destroyed && authorizedRecreation) {
        surfaceBoundaries.delete(id); boundary = getSurfaceBoundary(id);
      }
      if (previous && previous.generation !== record.generation) boundary.invalidate('surface-recreated');
      if (destroyed) boundary.dispose();
      else boundary.setActive(admitted, admitted ? 'surface-opened' : modelHidden ? 'model-hidden' : 'surface-left');
      if (visible && previous && !previous.visible) shellClosedSurfaces.delete(id);
      surfaceLifetimes.set(id, { generation: record.generation, visible, status: record.status });
    }
    if (nativeLifecycle && modelSnapshot) {
      nativeLifecycle.synchronize(modelSnapshot);
      for (const entry of [...boundXTensions]) {
        const retain = nativeLifecycle.retains || nativeLifecycle.allows;
        if (!retain(isOrchestrated ? entry.hostSurface : entry.surface, modelSnapshot)
          || !retain(xtensionOwnerSurfaces.get(entry.hostSurface), modelSnapshot)) retireXTension(entry, 'lifecycle-content-left');
      }
    }
    retireDestroyedXTensions();
  }
  const effectDefinitions = new Map(asArray(asRecord(artifact.actions).effects).map(effect => [effect.id, effect]));
  asArray(options.fastPassActions).forEach(action => {
    if (action && declaredActions.some(declared => declared.id === action.id)) throw new TypeError(`FastPass cannot replace a declared action: ${action.id}`);
  });
  const fastPass = createMaracaFastPass({
    actions: [
      ...declaredActions.filter(action => action.execution === 'fastpass').map(action => ({
        ...action, effects: asArray(action.effects).map(effect => typeof effect === 'string' ? effectDefinitions.get(effect) : effect)
      })),
      ...immutableClone(asArray(options.fastPassActions), [])
    ],
    scheduler: () => runtimes && runtimes.kernel && runtimes.kernel.scheduler || options.kernelScheduler || options.scheduler?.kernelScheduler || options.scheduler,
    diagnostic: recordDiagnostic,
    applyIntent(intent, context) {
      if (intent.kind === 'close') {
        const controller = runtimes && runtimes.surfaceController;
        if (!controller || typeof controller.apply !== 'function') throw new Error('FastPass close requires the Surface Controller port.');
        const presentation = runtimes.presentationEffectPort;
        if (!presentation || typeof presentation.setSurfaceHidden !== 'function') throw new Error('FastPass close requires the Surface presentation port.');
        const report = controller.apply([{ operation: 'close', id: intent.value, reason: 'fastpass' }]);
        if (!report.ok) throw Object.assign(new Error(`FastPass could not close surface ${intent.value}.`), { code: 'xtend.maraca.fastpass.close-rejected', report });
        shellClosedSurfaces.add(intent.value);
        if (runtimes.transitions && typeof runtimes.transitions.cancelSurface === 'function') runtimes.transitions.cancelSurface(intent.value, 'fastpass-close');
        getSurfaceBoundary(intent.value).setActive(false, 'fastpass-close');
        presentation.setSurfaceHidden(intent.value, true);
      } else {
        const port = intent.kind === 'navigation' ? options.navigationAdapter : options.focusAdapter;
        const method = intent.kind === 'navigation' ? 'navigate' : 'focus';
        if (!port || typeof port[method] !== 'function') throw new Error(`FastPass requires the ${method} port.`);
        // A port acknowledges the immediate intent; its async content work is observed separately.
        const result = port[method](intent.value, context);
        if (result && typeof result.then === 'function') result.catch(error => recordDiagnostic('xtend.maraca.fastpass.port-error', 'error', String(error.message || error), { action: context.action }));
        if (intent.kind === 'navigation') presentationBoundary.invalidate('route-left');
      }
      shellEpoch += 1;
      publish('fastpass', { action: context.action, intent });
    }
  });
  function dispatchFastPass(actionId, payload = {}, options = {}) {
    if (phase !== 'ready') throw new Error('Maraca plan runtime is not booted.');
    return fastPass.dispatch(actionId, validateActionInput(actionId, payload), options);
  }
  const pendingScheduledWork = new Set();
  let resolveDisposed;
  const disposedSignal = new Promise((resolve) => { resolveDisposed = resolve; });

  function raceDisposed(promise) {
    return Promise.race([
      promise,
      disposedSignal.then((error) => Promise.reject(error))
    ]);
  }

  const reservedOwners = Object.freeze({
    visibility: asRecord(plan.transitions).enabled === true,
    validation: asRecord(plan.validation).enabled === true,
    events: asArray(artifact.events).length > 0
  });
  const ownership = Object.freeze({
    mode: strict ? 'strict' : 'compatibility',
    domains: Object.freeze({
      visibility: reservedOwners.visibility ? 'transition-runtime' : 'descriptor-renderer',
      validation: reservedOwners.validation ? 'validation-runtime' : 'descriptor-renderer',
      events: reservedOwners.events ? 'event-router' : 'descriptor-renderer'
    })
  });

  function materializeNativeDescriptor(stateSnapshot, descriptor = artifact.render.root) {
    const projected = nativePort.materializeNativeView(nativeProgram, stateSnapshot, descriptor,
      nativeLifecycle?.admission(stateSnapshot));
    // Includes the renderer's actual URL, property, depth and node guards.
    // No parallel sink validator and no live DOM mutation precede Model commit.
    if (typeof runtimes?.renderer?.preflight !== 'function') throw new TypeError('Native RMTX requires the renderer preflight capability.');
    runtimes.renderer.preflight({ operation: 'reconcile-children', target: root,
      descriptors: Array.isArray(projected) ? projected : [projected],
      context: createRenderContext({}, stateSnapshot), ownership });
    return projected;
  }

  function projectDescriptor(descriptor, stateSnapshot = null) {
    const selectedSnapshot = isNative && stateSnapshot || runtimes?.state?.snapshot() || { states: {} };
    if (isNative) descriptor = materializeNativeDescriptor(selectedSnapshot, descriptor);
    const present = presentXTensionEntries(selectedSnapshot);
    const projected = typeof options.projectDescriptor === 'function'
      ? options.projectDescriptor(descriptor, {
          ownership,
          reservations: reservedOwners,
          strict
        })
      : descriptorForOwners(descriptor, reservedOwners);
    const retainShellVisibility = value => {
      if (Array.isArray(value)) return value.map(retainShellVisibility);
      if (!value || typeof value !== 'object') return value;
      if (value.surface && surfaceDestroyed(value.surface)) return { type: 'fragment', children: [] };
      const next = Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, retainShellVisibility(entry)]));
      const lifecycle = value.surface && surfaceLifetimes.get(String(value.surface));
      if (typeof viewProjectionPort?.projectSurfaceLifecycle === 'function'
        && ['component', 'element'].includes(value.type)
        && Number.isSafeInteger(lifecycle?.generation) && lifecycle.generation > 1) {
        // Keep the author's key expression for the renderer to evaluate. An
        // explicitly recreated Surface is a different native node lifetime;
        // a retained wrapper containing a foreign root cannot become it.
        next.key = { op: 'concat', values: [hasOwn(value, 'key') ? value.key : { op: 'literal', value: String(value.surface) },
          { op: 'literal', value: `::surface-generation:${lifecycle.generation}` }] };
      }
      if (value.surface && shellClosedSurfaces.has(String(value.surface))) {
        next.attributes = { ...asRecord(next.attributes), hidden: '', 'aria-hidden': 'true' };
        if (next.bindings) { next.bindings = { ...next.bindings }; delete next.bindings.hidden; }
      }
      if (!isOrchestrated && value.surface && boundXTensionSurfaces.has(String(value.surface))) {
        return { type: 'fragment', children: present.filter(entry => entry.surface === value.surface).map(entry => ({
          ...next, surface: entry.hostSurface, key: { op: 'literal', value: entry.hostSurface },
          attributes: { ...asRecord(next.attributes),
            'data-maraca-surface': { op: 'literal', value: entry.hostSurface },
            'data-rmt-surface': { op: 'literal', value: entry.hostSurface } }
        })) };
      }
      return next;
    };
    return projected == null ? { type: 'fragment', children: [] }
      : shellClosedSurfaces.size || boundXTensionSurfaces.size || [...surfaceLifetimes.values()].some(record => record.generation > 1 || ['destroyed', 'destroying'].includes(record.status))
        ? retainShellVisibility(projected) : projected;
  }

  function publish(type, detail = {}) {
    const event = immutableClone({ schema: runtimeSchema, type, generation, ...detail }, {});
    lastPublishedEvent = event;
    if (!subscriptions.size && !eventSubscriptions.size) return event;
    const fullListeners = [...subscriptions];
    // Capture before listeners can publish again; nested publications are delivered in order.
    publications.push({ event, fullListeners, eventListeners: [...eventSubscriptions], runtimeSnapshot: fullListeners.length ? snapshot() : null });
    if (publishing) return event;
    publishing = true;
    try {
      while (publications.length) {
        const next = publications.shift();
        next.eventListeners.forEach(listener => {
          if (eventSubscriptions.has(listener)) { try { listener(next.event); } catch (_) {} }
        });
        next.fullListeners.forEach(listener => {
          if (subscriptions.has(listener)) { try { listener(next.runtimeSnapshot); } catch (_) {} }
        });
      }
    } finally { publishing = false; }
    return event;
  }

  function recordDiagnostic(code, severity, message, details = {}, once = false) {
    if (once && diagnosticCodes.has(code)) return diagnostics.find((entry) => entry.code === code) || null;
    diagnosticCodes.add(code);
    const diagnostic = Object.freeze({
      schema: 'xtend.maraca.plan-runtime-diagnostic.v1',
      code,
      severity,
      message,
      ...clone(details, {})
    });
    if (diagnosticLimit > 0) {
      diagnostics.push(diagnostic);
      if (diagnostics.length > diagnosticLimit) diagnostics.splice(0, diagnostics.length - diagnosticLimit);
    }
    publish('diagnostic', { diagnostic });
    return diagnostic;
  }

  function recordLegacyAdapter(alias) {
    return recordDiagnostic(
      'xtend.maraca.mvc.legacy-adapter',
      'info',
      'A deprecated Maraca runtime adapter was accessed. Use the application-controller facade and its read-only model port.',
      { alias, removal: '0.7.0' },
      true
    );
  }

  const transitionStatePort = options.transitionStatePort || Object.freeze({
    schema: 'xtend.maraca.transition-state-port.v1',
    apply(projection) {
      publish('transition-state', { projection: immutableClone(projection, {}) });
      return immutableClone(projection, {});
    },
    publish(projection) {
      publish('transition-state', { projection: immutableClone(projection, {}) });
      return immutableClone(projection, {});
    }
  });

  function captureDisposer(value) {
    if (!value) return;
    if (Array.isArray(value)) {
      value.forEach(captureDisposer);
      return;
    }
    if (typeof value === 'function') {
      if (phase === 'disposed') {
        try { value(); } catch (_) {}
      } else {
        disposers.add(value);
      }
      return;
    }
    if (typeof value.dispose === 'function') {
      if (capturedDisposableObjects.has(value)) return;
      capturedDisposableObjects.add(value);
      const dispose = () => value.dispose();
      if (phase === 'disposed') {
        try { dispose(); } catch (_) {}
      } else {
        disposers.add(dispose);
      }
    }
  }

  function dispatchDomEvent(name, detail) {
    return Boolean(viewProjectionPort
      && typeof viewProjectionPort.dispatchHostEvent === 'function'
      && viewProjectionPort.dispatchHostEvent(name, detail));
  }

  function viewDocumentTarget() {
    return viewProjectionPort && typeof viewProjectionPort.getDocumentTarget === 'function'
      ? viewProjectionPort.getDocumentTarget()
      : options.documentTarget || null;
  }

  function viewChildNodes(target = root) {
    return viewProjectionPort && typeof viewProjectionPort.readChildNodes === 'function'
      ? viewProjectionPort.readChildNodes(target)
      : [];
  }

  function validateViewProjectionPort(port) {
    const requiredMethods = [
      'validateRoot',
      'getDocumentTarget',
      'readChildNodes',
      'reindexSurfaces',
      'resolveSurface',
      'resolveTarget',
      'resolveBindingTarget',
      'dispatchHostEvent',
      'clearOwnedDom'
    ];
    if (!port || requiredMethods.some((method) => typeof port[method] !== 'function')
      || port.schema === 'xtend.rmt.maraca-view-projection-adapter.v2' && typeof port.projectSurfaceLifecycle !== 'function') {
      const error = new Error('The Maraca View Projection Port does not implement the complete host projection contract.');
      error.code = 'xtend.maraca.mvc.view-projection-port-invalid';
      throw error;
    }
    port.validateRoot();
    return port;
  }

  async function resolveModules() {
    if (modules) return modules;
    if (options.moduleApis && typeof options.moduleApis === 'object') {
      modules = options.moduleApis;
    } else if (options.moduleLoaderPort && typeof options.moduleLoaderPort.load === 'function') {
      modules = await options.moduleLoaderPort.load(plan, asArray(options.moduleUrls));
    } else if (typeof options.loadModules === 'function') {
      modules = await options.loadModules(plan);
    } else {
      const error = new Error('Maraca requires an injected Runtime Module Loader port or explicit ESM module APIs.');
      error.code = 'xtend.maraca.mvc.module-loader-port-missing';
      throw error;
    }
    return Object.freeze({ ...asRecord(modules) });
  }

  function createSchedulerKernel() {
    const scheduler = options.kernelScheduler
      || (options.scheduler && options.scheduler.kernelScheduler)
      || options.scheduler;
    if (!scheduler || typeof scheduler.schedule !== 'function') {
      const error = new Error('Maraca requires an injected kernel scheduler authority.');
      error.code = 'xtend.maraca.mvc.kernel-scheduler-port-missing';
      throw error;
    }
    recordDiagnostic(
      'maraca.plan-runtime.scheduler-delegation',
      'info',
      'Maraca delegates work to the injected kernel scheduler authority.',
      {},
      true
    );
    ownsKernel = false;
    return Object.freeze({
      schema: 'xtend.maraca.plan-runtime.scheduler-kernel.v1',
      scheduler,
      scheduleWork(kind, work, metadata = {}) {
        const lane = metadata.lane
          || (kind === 'command' || kind === 'state-change' ? 'user-blocking' : kind === 'render' || kind === 'hydrate' ? 'visible' : 'background');
        return scheduler.schedule({
          scope: metadata.scope || 'xtend.maraca.plan-runtime',
          endpointName: metadata.endpointName || `xtend.maraca.${String(kind || 'work')}`,
          lane,
          priority: metadata.priority,
          deadlineMs: metadata.deadlineMs,
          timeoutMs: metadata.timeoutMs,
          budgetClass: metadata.budgetClass,
          coalesceKey: metadata.coalesceKey,
          rootId: metadata.rootId,
          metadata: { operation: metadata.operation || '', action: metadata.action || '' }
        }, work);
      },
      snapshot() { return { schema: this.schema, status: 'ready', schedulerSchema: scheduler.schema }; },
      dispose() {}
    });
  }

  function createKernel(api, kernelApi = null) {
    const kernelPlan = asRecord(plan.kernel);
    const requiresKernelScheduler = strict && kernelPlan.enabled === true;
    const failMissingKernel = () => {
      const error = new Error('Strict Maraca kernel plans require the injected Host Scheduler controller.');
      error.code = 'xtend.maraca.mvc.kernel-scheduler-port-missing';
      throw error;
    };
    if (options.kernelController) {
      if (requiresKernelScheduler && typeof options.kernelController.scheduleWork !== 'function') {
        return failMissingKernel();
      }
      ownsKernel = false;
      return options.kernelController;
    }
    const factory = runtimeFactory(api, 'createRmtKernelOrchestrationController');
    if (factory) {
      ownsKernel = true;
      const controller = factory({
        kernelApi: options.kernelApi || options.kernelRuntimeApi || kernelApi,
        fabric: options.fabric,
        hostServices,
        diagnostics,
        plan: kernelPlan,
        artifact: kernelPlan.artifact,
        strict,
        scheduler: options.scheduler,
        kernelScheduler: options.kernelScheduler
          || (options.scheduler && options.scheduler.kernelScheduler)
          || undefined,
        hostScheduler: options.hostScheduler,
        schedulerTarget: options.schedulerTarget,
        schedulerHostPort: options.schedulerHostPort,
        hostAdapter: options.kernelHostAdapter || options.hostAdapter,
        windowTarget: options.windowTarget || null,
        documentTarget: viewDocumentTarget()
      });
      if (controller && typeof controller.boot === 'function') controller.boot();
      if (controller && (
        typeof controller.scheduleWork !== 'function'
        || (controller.schema === 'xtend.rmt.kernel-orchestration-controller.v2' && controller.status !== 'booted')
      )) {
        if (typeof controller.dispose === 'function') controller.dispose();
        if (requiresKernelScheduler) return failMissingKernel();
        return createSchedulerKernel();
      }
      if (requiresKernelScheduler && (!controller || typeof controller.scheduleWork !== 'function')) {
        if (controller && typeof controller.dispose === 'function') controller.dispose();
        return failMissingKernel();
      }
      return controller;
    }
    if (requiresKernelScheduler) return failMissingKernel();
    return createSchedulerKernel();
  }

  function componentTags(surfaceIds = null) {
    const selected = asRecord(plan.components).selected;
    const scopedSurfaces = surfaceIds instanceof Set
      ? surfaces.filter((surface) => surface && surfaceIds.has(String(surface.id || '')))
      : surfaces;
    const tags = [
      ...(surfaceIds instanceof Set
        ? []
        : (Array.isArray(selected) ? selected.map((entry) => entry && entry.tag) : [])),
      ...scopedSurfaces.map((entry) => entry && entry.component)
    ];
    return [...new Set(tags.map((tag) => String(tag || '').toLowerCase()).filter(Boolean))];
  }

  async function ensureComponents() {
    if (nativeLifecycle) return [];
    if (options.ensureComponentsOnBoot === false) return componentTags();
    const registry = options.componentRegistry;
    const tags = componentTags();
    let result = null;
    if (registry && typeof registry.ensureTags === 'function') result = await registry.ensureTags(tags);
    else if (registry && typeof registry.ensure === 'function') result = await Promise.all(tags.map((tag) => registry.ensure(tag)));
    captureDisposer(result);
    return tags;
  }

  function reindexSurfaces() {
    const result = viewProjectionPort && typeof viewProjectionPort.reindexSurfaces === 'function'
      ? viewProjectionPort.reindexSurfaces() : null;
    surfaces.forEach(surface => {
      const id = String(surface.id || '');
      const target = surfaceElement(id);
      if (surfaceTargets.has(id) && surfaceTargets.get(id) !== target) getSurfaceBoundary(id).invalidate('target-replaced');
      surfaceTargets.set(id, target);
    });
    return result;
  }

  function surfaceElement(surfaceId) {
    if (nativeLifecycle && runtimes?.state && !nativeLifecycle.allows(surfaceId, runtimes.state.snapshot())) return null;
    return viewProjectionPort && typeof viewProjectionPort.resolveSurface === 'function'
      ? viewProjectionPort.resolveSurface(String(surfaceId || ''))
      : null;
  }

  function materializeSurfaces(stateSnapshot = null, metadata = {}) {
    if (nativeLifecycle?.materializeSurfaces) return nativeLifecycle.materializeSurfaces(stateSnapshot || runtimes.state.snapshot(), metadata);
    const surfaceGraph = runtimes && runtimes.surfaceGraph;
    if (!surfaceGraph || typeof surfaceGraph.materialize !== 'function') return null;
    const snapshot = stateSnapshot || (runtimes.state && typeof runtimes.state.snapshot === 'function'
      ? runtimes.state.snapshot()
      : {});
    const records = {};
    const addRecords = (values, prefixes) => {
      Object.entries(asRecord(values)).forEach(([id, value]) => {
        if (!hasOwn(records, id)) records[id] = value;
        prefixes.forEach((prefix) => { records[`${prefix}${id}`] = value; });
      });
    };
    addRecords(snapshot.states, ['state.']);
    addRecords(snapshot.derived, ['derive.', 'derived.']);
    addRecords(snapshot.selectors, ['selector.']);
    for (const id of shellClosedSurfaces) {
      const surface = surfaceById.get(id);
      for (const key of sourceCandidates(surface && surface.source)) {
        if (records[key] && typeof records[key] === 'object') records[key] = { ...records[key], hidden: true, open: false };
      }
    }
    const report = surfaceGraph.materialize(records, {
      operation: metadata.operation || 'maraca.surface.materialize',
      correlationId: metadata.correlationId || '',
      preserveDestroyed: true
    });
    surfaces.forEach(surface => {
      const hidden = surfaceHidden(snapshot, surface);
      if (hidden !== null) getSurfaceBoundary(surface.id).setActive(!hidden && !shellClosedSurfaces.has(String(surface.id))
        && surfaceLifetimes.get(String(surface.id))?.visible !== false, hidden ? 'model-hidden' : 'model-shown');
    });
    if (nativeLifecycle) nativeLifecycle.synchronize(snapshot);
    publish('surface', { report, metadata });
    return report;
  }

  function sourceCandidates(source) {
    const value = String(source && (source.target || source.ref) || source || '');
    const candidates = [value];
    if (value.startsWith('selector.')) candidates.push(value.slice(9));
    if (value.startsWith('derive.')) candidates.push(value.slice(7));
    if (value.startsWith('derived.')) candidates.push(value.slice(8));
    if (value.startsWith('state.')) candidates.push(value.slice(6));
    return [...new Set(candidates.filter(Boolean))];
  }

  function surfaceRecord(snapshot, surface) {
    const current = asRecord(snapshot);
    const selectors = asRecord(current.selectors);
    const derived = asRecord(current.derived);
    const states = asRecord(current.states);
    const candidates = sourceCandidates(surface && surface.source);
    for (const candidate of candidates) if (hasOwn(selectors, candidate)) return asRecord(selectors[candidate]);
    for (const candidate of candidates) if (hasOwn(derived, candidate)) return asRecord(derived[candidate]);
    for (const candidate of candidates) if (hasOwn(states, candidate)) return asRecord(states[candidate]);
    for (const candidate of candidates) {
      const value = readPath(current.model, candidate);
      if (value && typeof value === 'object') return asRecord(value);
    }
    return {};
  }

  function surfaceHidden(snapshot, surface) {
    const record = surfaceRecord(snapshot, surface);
    return hasOwn(record, 'hidden') ? record.hidden === true : null;
  }

  async function applyProjectedVisibility(input) {
    const id = String(input.surface || '');
    const boundary = getSurfaceBoundary(id);
    boundary.setActive(input.nextHidden !== true && surfaceLifetimes.get(id)?.visible !== false,
      input.nextHidden ? 'surface-hidden' : 'surface-shown');
    const epoch = boundary.capture().epoch;
    const rootToken = presentationBoundary.capture();
    const current = () => !boundary.disposed && boundary.capture().epoch === epoch && presentationBoundary.isCurrent(rootToken);
    const lifetime = createMaracaAbortBoundary({ id: `${id}:transition`, parent: presentationBoundary });
    const detach = boundary.onInvalidate(reason => lifetime.invalidate(reason));
    try {
      const result = await lifetime.run(({ signal }) => runtimes.transitions.applyVisibilityPatch({ ...input, isCurrent: current, signal }));
      if (!current()) return { ok: false, status: 'superseded' };
      projectedSurfaceVisibility.set(id, input.nextHidden === true);
      return result;
    } finally { detach(); lifetime.dispose(); projectSurfaceLifecycle(); }
  }

  async function runTransitionSurfaces(transition, surfaceIds, nextHidden, previousSnapshot, nextSnapshot, metadata) {
    if (!transition || !runtimes.transitions || typeof runtimes.transitions.applyVisibilityPatch !== 'function') return [];
    const work = asArray(surfaceIds).map((surfaceId) => {
      const surface = surfaceById.get(String(surfaceId));
      const element = surfaceElement(surfaceId);
      if (!surface || !element) return null;
      const previousHidden = surfaceHidden(previousSnapshot, surface);
      const modelNextHidden = surfaceHidden(nextSnapshot, surface);
      if (modelNextHidden !== null && modelNextHidden !== nextHidden) return null;
      if (previousHidden === nextHidden) {
        projectedSurfaceVisibility.set(String(surfaceId), nextHidden);
        return null;
      }
      return applyProjectedVisibility({
        transition,
        surface: String(surfaceId),
        element,
        previousHidden: previousHidden === null
          ? (projectedSurfaceVisibility.has(String(surfaceId))
              ? projectedSurfaceVisibility.get(String(surfaceId))
              : !nextHidden)
          : previousHidden,
        nextHidden,
        action: metadata.action,
        metadata
      });
    }).filter(Boolean);
    return Promise.all(work);
  }

  async function syncDescriptorVisibility(report, metadata = {}) {
    if (!report || !hasOwn(report, 'visibilityBindings')) return [];
    const bindings = report.visibilityBindings;
    const roots = report.bindingScope && report.bindingScope.roots;
    if (!Array.isArray(bindings) || !Array.isArray(roots)) throw new Error('Invalid owned visibility evidence.');
    if (!bindings.length) return [];
    if (!reservedOwners.visibility || typeof runtimes.transitions?.applyVisibilityPatch !== 'function') throw new Error('Owned visibility requires the Transition port.');
    const ids = new Set(), targets = new Set();
    for (const binding of bindings) {
      if (!binding || typeof binding.id !== 'string' || !binding.id || ids.has(binding.id) || targets.has(binding.target)
        || typeof binding.previousHidden !== 'boolean' || typeof binding.nextHidden !== 'boolean'
        || !roots.every(target => target && (target === root || root.contains(target)))
        || !roots.some(target => target === binding.target || target.contains(binding.target))
        || !root.contains(binding.target)) throw new Error('Foreign, duplicate or incomplete owned visibility evidence.');
      ids.add(binding.id); targets.add(binding.target);
    }
    const token = presentationBoundary.capture();
    return Promise.all(bindings.map(binding => runtimes.transitions.applyVisibilityPatch({
      surface: 'descriptor-visibility:' + binding.id,
      element: binding.target,
      previousHidden: binding.previousHidden,
      nextHidden: binding.nextHidden,
      isCurrent: () => phase !== 'disposed' && presentationBoundary.isCurrent(token) && root.contains(binding.target),
      metadata: { operation: 'maraca.descriptor.visibility', correlationId: metadata.correlationId || '' }
    })));
  }

  async function syncOwnedVisibility(stateSnapshot, surfaceIds = null, metadata = {}, previousSnapshot = null, commitReport = null) {
    try {
      await syncDescriptorVisibility(commitReport, metadata);
      if (!reservedOwners.visibility || !runtimes.transitions || typeof runtimes.transitions.applyVisibilityPatch !== 'function') return [];
      const scoped = surfaceIds instanceof Set
        ? surfaces.filter((surface) => surface && surfaceIds.has(String(surface.id || '')))
        : surfaces;
      return await Promise.all(scoped.map((surface) => {
        const element = surfaceElement(surface && surface.id);
        const record = surfaceRecord(stateSnapshot, surface);
        if (!element || !hasOwn(record, 'hidden')) return null;
        const surfaceId = String(surface.id || '');
        const nextHidden = shellClosedSurfaces.has(surfaceId) || record.hidden === true;
        const modelPreviousHidden = previousSnapshot ? surfaceHidden(previousSnapshot, surface) : null;
        const previousHidden = modelPreviousHidden === null
          ? (projectedSurfaceVisibility.has(surfaceId) ? projectedSurfaceVisibility.get(surfaceId) : false)
          : modelPreviousHidden;
        return applyProjectedVisibility({
          surface: surfaceId,
          element,
          previousHidden,
          nextHidden,
          action: metadata.action || '',
          metadata: { ...metadata, phase: metadata.phase || 'visibility-sync' }
        });
      }).filter(Boolean));
    } finally { projectSurfaceLifecycle(); }
  }

  function createRenderContext(metadata = {}, stateSnapshot = null) {
    stateSnapshot = stateSnapshot || runtimes.state?.modelReader?.snapshot?.() || null;
    const trustedDomRenderer = options.trustedDomRenderer || options.trustedDom;
    const preserveActiveInputDraft = preservesActiveInputDraft(metadata);
    const extra = {
      components: componentTags().map((tag) => ({ id: tag, tag })),
      componentRegistry: rendererComponentRegistry(),
      trustedDomRenderer,
      preserveActiveInputDraft,
      metadata: { ...clone(metadata, {}), preserveActiveInputDraft }
    };
    if (stateSnapshot) {
      return {
        ...extra,
        model: clone(stateSnapshot.model, {}),
        selectorValues: clone(stateSnapshot.selectors, {}),
        derivedValues: clone(stateSnapshot.derived, {}),
        previousContext: { model: clone(stateSnapshot.model, {}), selectorValues: clone(stateSnapshot.selectors, {}), derivedValues: clone(stateSnapshot.derived, {}) }
      };
    }
    return runtimes.state && typeof runtimes.state.createRenderContext === 'function'
      ? runtimes.state.createRenderContext(extra)
      : { ...extra, model: clone(plan.state, {}) };
  }

  function normalizeRendererReport(report, request, defaults = {}) {
    const value = asRecord(report);
    const nodes = Array.isArray(value.nodes)
      ? value.nodes
      : (request.operation === 'replace-children' ? viewChildNodes(request.target) : []);
    return {
      schema: value.schema || DOM_COMMIT_SCHEMA,
      operation: value.operation || request.operation,
      target: hasOwn(value, 'target') ? value.target : request.target || null,
      nodes,
      nodeCount: Number.isInteger(value.nodeCount) ? value.nodeCount : nodes.length,
      changed: typeof value.changed === 'boolean' ? value.changed : defaults.changed !== false,
      structural: typeof value.structural === 'boolean' ? value.structural : defaults.structural === true,
      diagnostics: asArray(value.diagnostics),
      // Preserve renderer evidence, including live EventTargets, for the sole
      // handler owner. Do not fabricate or sanitize malformed binding data:
      // the event-router validates scope, identity and completeness itself.
      ...(hasOwn(value, 'bindings') ? { bindings: value.bindings } : {}),
      ...(hasOwn(value, 'bindingScope') ? { bindingScope: value.bindingScope } : {}),
      ...(hasOwn(value, 'visibilityBindings') ? { visibilityBindings: value.visibilityBindings } : {}),
      metadata: clone(value.metadata, clone(request.context && request.context.metadata, null))
    };
  }

  function legacyFullRender(request, metadata = {}) {
    if (strict) {
      throw new Error('Strict Maraca requires renderer.commit().');
    }
    if (!runtimes.renderer || typeof runtimes.renderer.render !== 'function') {
      throw new Error('The DOM descriptor renderer exposes neither commit() nor the compatibility render() API.');
    }
    recordDiagnostic(
      'rmt.dom.legacy-commit-fallback',
      'warning',
      'The shared DOM renderer has no commit() API; compatibility mode uses a full render.',
      {},
      true
    );
    const report = runtimes.renderer.render(request.target, request.descriptor, request.context);
    return normalizeRendererReport(report, request, { changed: true, structural: true, metadata });
  }

  function rendererCommit(request, metadata = {}) {
    projectSurfaceLifecycle('prepare');
    try {
      if (runtimes.renderer && typeof runtimes.renderer.commit === 'function') {
        const commit = isNative && rmtxSSR && ssrSession.mode === 'server' && root.childNodes.length === 0 && request.target === root && request.descriptors
          ? runtimes.renderer.renderSsrShell?.({schema:'xtend.rmt.dom-ssr-shell.v1',target:request.target,descriptors:request.descriptors,context:request.context,ownership:request.ownership}) : runtimes.renderer.commit(request);
        if (!commit) throw new TypeError('Native SSR requires the explicit renderer shell capability.');
        return normalizeRendererReport(commit, request, {
          changed: true,
          structural: request.operation === 'replace-children'
        });
      }
      return legacyFullRender({
        operation: 'replace-children',
        target: root,
        descriptor: projectDescriptor(
          asRecord(artifact.render).root || { type: 'fragment', children: [] }
        ),
        context: createRenderContext(metadata),
        ownership
      }, metadata);
    } finally {
      // Reapply native lifecycle state even when a model/renderer operation
      // failed after the temporary preparation restored its owned overlay.
      projectSurfaceLifecycle();
    }
  }

  function fullRender(metadata = {}, stateSnapshot = null, validationStage = null) {
    const descriptor = descriptorForCommit(
      asRecord(artifact.render).root || { type: 'fragment', children: [] },
      validationStage,
      stateSnapshot
    );
    const report = rendererCommit({
      operation: isNative || bindingArtifact?.bindings.length ? 'reconcile-children' : 'replace-children',
      target: root,
      descriptor,
      ...(isNative || bindingArtifact?.bindings.length ? { descriptors: [descriptor] } : {}),
      context: createRenderContext(metadata, stateSnapshot),
      ownership: ownershipForCommit(validationStage)
    }, metadata);
    renderCount += 1;
    reindexSurfaces();
    return report;
  }

  function safeCommitSummary(report) {
    return immutableClone({
      schema: report.schema || DOM_COMMIT_SCHEMA,
      operation: report.operation || 'reconcile-element',
      nodeCount: Number(report.nodeCount) || 0,
      changed: report.changed === true,
      structural: report.structural === true,
      diagnostics: clone(asArray(report.diagnostics), []),
      metadata: clone(report.metadata, {})
    }, {});
  }

  function recordDomCommit(report, metadata = {}) {
    commitCount += 1;
    if (metadata.stateCommit === true) stateCommitCount += 1;
    lastCommit = safeCommitSummary({
      ...report,
      metadata: {
        ...clone(report.metadata, {}),
        ...clone(metadata, {}),
        commit: commitCount,
        stateCommit: metadata.stateCommit === true,
        stateCommitCount
      }
    });
    lastCommitReport = report;
    publish(DOM_COMMIT_EVENT, { commit: lastCommit });
    dispatchDomEvent(DOM_COMMIT_EVENT, lastCommit);
    return report;
  }

  function reconcileEvents(commitReport) {
    const events = runtimes && runtimes.events;
    if (!events) return null;
    if (typeof events.reconcile === 'function') return events.reconcile(root, commitReport);
    recordDiagnostic(
      'rmt.events.legacy-reconcile-fallback',
      'info',
      'The event runtime has no reconcile() API; compatibility attachment is used.',
      {},
      true
    );
    if (typeof events.detachAll === 'function') events.detachAll();
    return typeof events.attach === 'function' ? events.attach(root) : null;
  }

  function attachEvents(commitReport = lastCommitReport) {
    const report = commitReport || {
      schema: DOM_COMMIT_SCHEMA,
      operation: 'reconcile-children',
      target: root,
      nodes: viewChildNodes(root),
      nodeCount: viewChildNodes(root).length,
      changed: false,
      structural: false,
      diagnostics: [],
      metadata: { operation: 'maraca.events.attach' }
    };
    return reconcileEvents(report);
  }

  async function hydrate(surfaceIds = null, metadata = {}) {
    if (nativeLifecycle?.hydrate) return nativeLifecycle.hydrate(surfaceIds, metadata);
    const registry = options.componentRegistry;
    if (!registry || typeof registry.hydrate !== 'function') return null;
    const token = presentationBoundary.capture();
    const ids = (surfaceIds instanceof Set ? [...surfaceIds] : surfaces.map(surface => String(surface.id)))
      .filter(id => !nativeLifecycle || nativeLifecycle.allows(id, runtimes.state.snapshot()));
    if (nativeLifecycle && !ids.length) return Object.freeze({ ok: false, status: 'superseded' });
    if (nativeLifecycle) surfaceIds = new Set(ids);
    const scopes = Object.freeze(ids.map(id => {
      const boundary = getSurfaceBoundary(id);
      const token = boundary.capture();
      return Object.freeze({ id, boundary, token, signal: boundary.signal, isCurrent: () => boundary.isCurrent(token) });
    }).filter(scope => scope.isCurrent()));
    if (ids.length && !scopes.length) {
      // Loading component definitions is shared prewarming, not a surface commit.
      if (typeof registry.ensureTags === 'function') await registry.ensureTags(componentTags(surfaceIds));
      return Object.freeze({ ok: false, status: 'superseded' });
    }
    const hydrationBoundary = createMaracaAbortBoundary({ id: 'maraca.hydration', parent: presentationBoundary });
    const detach = scopes.map(scope => scope.boundary.onInvalidate(() => {
      if (!scopes.some(entry => entry.isCurrent())) hydrationBoundary.invalidate('hydration-superseded');
    }));
    try { return await hydrationBoundary.run(async () => {
      const isCurrent = () => presentationBoundary.isCurrent(token) && (!scopes.length || scopes.some(scope => scope.isCurrent()));
      const value = await registry.hydrate(root, componentTags(surfaceIds), {
        ...metadata, signal: scopes.length === 1 ? scopes[0].signal : presentationBoundary.signal, isCurrent, surfaces: scopes,
        getSurfaceBoundary
      });
      if (!isCurrent() || (scopes.length && !scopes.some(scope => scope.isCurrent()))) {
        if (typeof value === 'function') value();
        else if (value && typeof value.dispose === 'function') value.dispose();
        return { ok: false, status: 'superseded' };
      }
      captureDisposer(value);
      return value;
    });
    } finally {
      detach.forEach(unsubscribe => unsubscribe());
      hydrationBoundary.dispose();
    }
  }

  async function runDeferredPlanEffects(actionResult, context = {}) {
    const effects = asArray(actionResult && actionResult.postCommitEffects).length
      ? asArray(actionResult.postCommitEffects)
      : asArray(actionResult && actionResult.effects);
    const deferred = effects.filter((entry) => entry && entry.value && entry.value.deferred === true);
    const results = [];
    for (const entry of deferred) {
      if (typeof context.isCurrent === 'function' && !context.isCurrent()) break;
      const effect = immutableClone(entry.value.effect || { id: entry.id, kind: entry.kind }, {});
      const declaredContext = asRecord(entry.value.context);
      if (effect.kind === 'component-command') {
        if (!isManaged) throw new TypeError('Native component commands require the explicit Source8 runtime');
        const rows = artifact.render?.nativeView?.commands;
        const matches = Array.isArray(rows) ? rows.filter(row => row.id === effect.id && row.action === context.action) : [];
        if (matches.length !== 1) throw new TypeError('Native component command requires its exact compiled Header3 sidecar');
        const command = matches[0];
        if (typeof nativePort.resolveNativeCommand !== 'function' || typeof nativePort.dispatchNativeComponentCommand !== 'function') throw new TypeError('Native component command evaluation/dispatch capability is missing');
        const evaluation = { snapshot: context.modelSnapshot || runtimes.state.snapshot(), input: context.payload || declaredContext.payload || {} };
        const resolved = nativePort.resolveNativeCommand(nativeProgram, effect.id, evaluation.snapshot, evaluation.input);
        const { surfaceId } = resolved;
        const lifetime = nativeRuntimeHost.resolve({ surfaceId, ref: resolved.ref, keys: resolved.keys });
        const fibers = asArray(plan.kernel?.artifact?.scheduler?.fibers).filter(row => row.operation === command.id);
        if (fibers.length !== 1) throw new TypeError('Native component command requires its exact compiled Kernel operation');
        const fiber = fibers[0];
        const result = await nativePort.dispatchNativeComponentCommand({ owner: lifetime.owner, target: resolved.target, command: resolved.command, args: resolved.args, keys: resolved.keys }, {
          dispatchComponentCommand(capability, request, lease) {
            if (!lifetime.isCurrent() || !lifetime.isActive() || !lease.isCurrent() || context.signal?.aborted || typeof context.isCurrent === 'function' && !context.isCurrent()) throw new TypeError('Native component command lifetime is stale');
            return scheduleWork('component-command', () => {
              if (!lifetime.isCurrent() || !lifetime.isActive() || !lease.isCurrent() || context.signal?.aborted || typeof context.isCurrent === 'function' && !context.isCurrent()) throw new TypeError('Native component command lifetime was revoked before Kernel admission');
              return request.invoke();
            }, { operation: command.id, sourceRef: command.sourceRef, fiberId: fiber.id, lane: fiber.lane, scope: surfaceId, surfaceId, capability, source: 'rmtx-component-command' });
          }
        });
        try { entry.value.result = result; entry.value.deferred = false; } catch (_) {}
        results.push({ id: entry.id, kind: entry.kind, result });
        continue;
      }
      if (effect.kind === 'emit') {
        const eventName = String(effect.event || '').trim();
        if (!eventName) throw new TypeError('A compiled event publication requires a static event name.');
        const emittedPayload = {};
        for (const field of asArray(effect.payload)) {
          if (!field || typeof field.name !== 'string' || !field.name || ['__proto__', 'prototype', 'constructor'].includes(field.name) || hasOwn(emittedPayload, field.name)) throw new TypeError('A compiled event publication requires unique safe payload names.');
          emittedPayload[field.name] = clone(reducerValue(field.value, context.payload || declaredContext.payload || {},
            actionResult && hasOwn(actionResult, 'data') ? actionResult.data : actionResult,
            runtimes.state, actionResult && actionResult.error, field.valueKind, typedProfile), null);
        }
        if (typeof context.isCurrent === 'function' && !context.isCurrent()) break;
        const published = publish('emit', { event: eventName, payload: emittedPayload, action: context.action || '', correlationId: asRecord(context.metadata).correlationId || '' });
        try { entry.value.result = published; entry.value.deferred = false; } catch (_) {}
        results.push({ id: entry.id, kind: entry.kind, result: published });
        continue;
      }
      if (effect.kind === 'overlay') {
        const graph = runtimes && runtimes.surfaceGraph;
        if (!graph || typeof graph.openOverlay !== 'function') throw new TypeError('A result overlay requires the native Surface resource graph.');
        const effectOptions = {};
        for (const [name, spec] of Object.entries(asRecord(effect.options))) {
          if (!['message', 'tone'].includes(name)) throw new TypeError('Unknown result overlay option.');
          effectOptions[name] = reducerValue(asRecord(spec).value, context.payload || declaredContext.payload || {},
            actionResult && hasOwn(actionResult, 'data') ? actionResult.data : actionResult, runtimes.state,
            actionResult && actionResult.error, asRecord(spec).valueKind, typedProfile);
        }
        if (typeof effectOptions.tone !== 'undefined' && !['info', 'success', 'warning', 'error', 'neutral', 'primary', 'secondary', 'danger'].includes(effectOptions.tone)) throw new TypeError('Unknown RMT overlay tone.');
        const overlayDefinition = declaredOverlays.find(overlay => overlay && overlay.id === effect.target);
        if (!overlayDefinition) throw new TypeError('A result overlay must reference its declared native overlay.');
        const previous = new Set(typeof graph.listOverlays === 'function' ? graph.listOverlays().map(overlay => overlay.id) : []);
        const opened = await graph.openOverlay(effect.target, {
          ...asRecord(context.metadata), ownedRoot: root, ownerId: declaredContext.ownerId || context.action || '',
          payload: { ...asRecord(context.payload), ...effectOptions }, text: effectOptions.message, tone: effectOptions.tone,
          renderContext: { model: asRecord(context.modelSnapshot).model || {}, payload: { ...asRecord(context.payload), ...effectOptions } }
        });
        if (typeof context.isCurrent === 'function' && !context.isCurrent()) {
          if (opened && !previous.has(opened.id) && typeof graph.closeOverlay === 'function') await graph.closeOverlay(opened.id, { reason: 'result-overlay-superseded' });
          break;
        }
        try { entry.value.result = opened; entry.value.deferred = false; } catch (_) {}
        results.push({ id: entry.id, kind: entry.kind, result: opened });
        continue;
      }
      const serializedEffectContext = immutableClone({
        schema: 'xtend.maraca.presentation-effect-context.v1',
        action: context.action || '',
        payload: context.payload || declaredContext.payload || {},
        result: actionResult && hasOwn(actionResult, 'data') ? actionResult.data : actionResult,
        actionResult,
        metadata: context.metadata || declaredContext.metadata || {},
        commitResult: context.commitResult || null,
        modelSnapshot: context.modelSnapshot || null,
        surfaceSnapshot: context.surfaceSnapshot || null,
        ownerId: declaredContext.ownerId || null,
        phase: 'after-render'
      }, {});
      const presentationEffectPort = runtimes && runtimes.presentationEffectPort;
      if (!presentationEffectPort || typeof presentationEffectPort.invoke !== 'function') {
        const diagnostic = recordDiagnostic(
          'xtend.maraca.mvc.presentation-port-missing',
          'error',
          'A deferred presentation effect cannot run without the PresentationEffectPort.',
          { effect: String(effect && (effect.id || effect.kind) || '') },
          true
        );
        if (strict) {
          const error = new Error(diagnostic.message);
          error.code = diagnostic.code;
          error.diagnostic = diagnostic;
          throw error;
        }
        results.push({ id: entry.id, kind: entry.kind, result: undefined });
        continue;
      }
      const effectContext = { ...serializedEffectContext, isCurrent: context.isCurrent, signal: context.signal, getSurfaceBoundary };
      const ownedTicket = nativePostCommitTickets.get(context);
      const result = ownedTicket
        ? await nativeOwnedIO.observe(ownedTicket,effect,request => presentationEffectPort.invoke(effect,{ ...effectContext, nativeOwnedIO: request }),effectContext)
        : await presentationEffectPort.invoke(effect,effectContext);
      const completedEntries = [
        entry,
        ...asArray(actionResult && actionResult.effects).filter((candidate) => (
          candidate
          && candidate !== entry
          && candidate.id === entry.id
          && candidate.kind === entry.kind
        ))
      ];
      completedEntries.forEach((completedEntry) => {
        try {
          completedEntry.value.result = clone(result, result);
          completedEntry.value.deferred = false;
        } catch (_) {}
      });
      results.push({ id: entry.id, kind: entry.kind, result });
    }
    return results;
  }

  function planStatePatch(previousSnapshot, nextSnapshot, fallback = null) {
    if (runtimes.state && typeof runtimes.state.planPatch === 'function') {
      return runtimes.state.planPatch(previousSnapshot, nextSnapshot);
    }
    const previous = asRecord(previousSnapshot);
    const next = asRecord(nextSnapshot);
    const changedStates = diffKeys(previous.states, next.states);
    const changedSelectors = diffKeys(previous.selectors, next.selectors);
    const changedDerived = diffKeys(previous.derived, next.derived);
    const provided = asRecord(fallback);
    return {
      schema: 'xtend.epic18.rmt-state-patch-plan.v1',
      strategy: provided.strategy || (changedStates.length || changedSelectors.length || changedDerived.length ? 'rerender' : 'attribute-sync'),
      preserveDom: provided.preserveDom === true,
      structural: typeof provided.structural === 'boolean'
        ? provided.structural
        : changedStates.length + changedSelectors.length + changedDerived.length > 0,
      changedStates,
      changedSelectors,
      changedDerived,
      structuralStates: asArray(provided.structuralStates),
      structuralSelectors: asArray(provided.structuralSelectors),
      structuralDerived: asArray(provided.structuralDerived)
    };
  }

  function createActionModelReaderPort(stateRuntime) {
    const modelReader = stateRuntime.modelReader || stateRuntime.model || stateRuntime;
    return Object.freeze({
      schema: 'xtend.maraca.action-model-reader.v1',
      getState: (id) => modelReader.getState(id),
      select: (id, params) => modelReader.select(id, params),
      getSelectorValues: () => modelReader.getSelectorValues(),
      getDerivedValues: () => modelReader.getDerivedValues(),
      getRenderModel: () => typeof stateRuntime.getRenderModel === 'function'
        ? stateRuntime.getRenderModel()
        : asRecord(modelReader.snapshot()).model,
      createRenderContext: (extra) => typeof stateRuntime.createRenderContext === 'function'
        ? stateRuntime.createRenderContext(extra)
        : { ...asRecord(extra), model: asRecord(modelReader.snapshot()).model || {} },
      resolve: (expression, item, payload, params) => typeof stateRuntime.resolve === 'function'
        ? stateRuntime.resolve(expression, item, payload, params)
        : expression,
      snapshot: () => modelReader.snapshot(),
      subscribe() { return () => {}; }
    });
  }

  function transactionState(reducers, commandId, payload, actionResult, metadata, validationStage = null) {
    if (isNative && reducers.length) checkNativeData(actionResult, true);
    const modelCommandPort = runtimes.state && runtimes.state.modelCommandPort;
    if (!modelCommandPort || typeof modelCommandPort.apply !== 'function') {
      const error = new Error('Managed commands require the RMT Model command port.');
      error.code = 'xtend.maraca.mvc.model-command-port-missing';
      throw error;
    }
    const transactionMetadata = {
      operation: metadata.transactionOperation || 'maraca.command.transaction',
      action: commandId,
      reducerCount: reducers.length,
      ...(commandId === 'xtend.system.url-restore' ? { source: 'xtension-url-restore', navigationId: metadata.navigationId } : {}),
      correlationId: metadata.correlationId || ''
    };
    const previousSnapshot = runtimes.state.modelReader && typeof runtimes.state.modelReader.snapshot === 'function'
      ? runtimes.state.modelReader.snapshot()
      : runtimes.state.snapshot();
    if (isNative && actionResult?.modelOperations !== undefined)
      checkNativeData(actionResult.modelOperations);
    const plannedModelOperations = asArray(actionResult && actionResult.modelOperations).map((operation) => clone(operation, operation));
    const modelOperations = plannedModelOperations.slice();
    let workingStates = clone(asRecord(previousSnapshot.states), {});
    let planningRuntime = null;
    const isolatedModel = () => {
      if (planningRuntime) return planningRuntime;
      const planningFactory = runtimes.modelPlanningFactory;
      if (typeof planningFactory !== 'function') {
        const error = new Error('Managed commands require an isolated RMT Model planning factory.');
        error.code = 'xtend.maraca.mvc.model-planning-port-missing';
        throw error;
      }
      planningRuntime = planningFactory({
        states: runtimes.state.stateDefinitions || [],
        selectors: runtimes.state.selectorDefinitions || [],
        derive: runtimes.state.derivedDefinitions || [],
        reducers: runtimes.state.reducers || [],
        initialState: workingStates,
        stateProjectionPort: null,
        strict: false
      });
      if (!planningRuntime.modelCommandPort || typeof planningRuntime.modelCommandPort.apply !== 'function') {
        const error = new Error('The isolated RMT Model planning runtime does not provide a command port.');
        error.code = 'xtend.maraca.mvc.model-planning-port-missing';
        throw error;
      }
      return planningRuntime;
    };
    if (plannedModelOperations.length > 0) {
      const model = isolatedModel();
      model.modelCommandPort.apply(plannedModelOperations, {
        operation: 'maraca.command.preflight',
        action: commandId,
        correlationId: metadata.correlationId || ''
      });
      const projectedSnapshot = model.modelReader && typeof model.modelReader.snapshot === 'function'
        ? model.modelReader.snapshot()
        : model.snapshot();
      workingStates = clone(asRecord(projectedSnapshot.states), workingStates);
    }

    reducers.forEach((reducer) => {
      const referenceModel = reducer.valueKind === 'template' || reducer.valueKind === 'reference' && typeof reducer.value === 'string' && /^(?:state|selector)\./u.test(reducer.value)
        ? isolatedModel() : planningRuntime;
      const value = reducerValue(reducer.value, payload,
        actionResult && hasOwn(actionResult, 'data') ? actionResult.data : actionResult,
        referenceModel, actionResult && actionResult.error, reducer.valueKind, typedProfile);
      if (isNative) checkNativeData(value);
      let next;
      if (reducer.recipe || reducer.mode === 'recipe') {
        if (typeof runtimes.applyReducerRecipe !== 'function') {
          throw new Error('Managed recipe reducers require the pure RMT reducer recipe port.');
        }
        next = runtimes.applyReducerRecipe(workingStates[reducer.state], {
          recipe: reducer.recipe,
          path: reducer.path || '',
          value
        }, {
          ...metadata,
          publishDiagnostic: diagnostic => recordDiagnostic(diagnostic.code, diagnostic.severity, diagnostic.message, diagnostic.details || {})
        });
      } else {
        next = reducer.path
          ? writePath(clone(workingStates[reducer.state], {}), reducer.path, value)
          : clone(value, value);
      }
      if (isNative) checkNativeData(next);
      modelOperations.push({
        operation: 'set',
        state: reducer.state,
        value: clone(next, next)
      });
      if (planningRuntime) planningRuntime.modelCommandPort.apply([modelOperations[modelOperations.length - 1]], {
        operation: 'maraca.command.reference-preflight', action: commandId, correlationId: metadata.correlationId || ''
      });
      workingStates[reducer.state] = clone(next, next);
    });

    const changedValidationStates = modelOperations
      .map((operation) => operation && operation.state)
      .filter(Boolean);
    const gatedValidationStates = validationStage && validationStage.intent === 'gate'
      ? validationGroupStateIds(validationStage.groupIds)
      : new Set();
    const shouldRefreshValidation = !validationStage
      || validationStage.intent === 'passive'
      || changedValidationStates.some((stateId) => gatedValidationStates.has(String(stateId)));
    if (modelOperations.length > 0
      && shouldRefreshValidation
      && (runtimes.validationEvaluator || runtimes.validation)) {
      const gateReport = validationStage && validationStage.report;
      const prospectiveSnapshot = {
        ...clone(previousSnapshot, {}),
        states: clone(workingStates, {})
      };
      const refreshedValidationStage = evaluateCommandValidation(
        commandId,
        metadata,
        prospectiveSnapshot,
        {
          changedStates: changedValidationStates,
          passive: validationStage && validationStage.intent === 'passive'
        }
      );
      if (refreshedValidationStage && refreshedValidationStage.evaluation) {
        validationStage = {
          ...refreshedValidationStage,
          report: gateReport || refreshedValidationStage.report
        };
      }
    }

    let validationOperationCount = 0;
    if (validationStage && validationStage.evaluation) {
      if (validationStage.split === true) {
        const validationOperations = asArray(validationStage.evaluation.modelOperations)
          .map((operation) => clone(operation, operation));
        modelOperations.push(...validationOperations);
        validationOperationCount = validationOperations.length;
      } else {
        const projectionPlan = planValidationStateProjection(validationStage, workingStates, metadata);
        modelOperations.push(...projectionPlan.operations);
        validationOperationCount = projectionPlan.operations.length;
        validationStage.application = projectionPlan.application;
      }
    }

    // Native View constraints are checked against a prospective immutable Model
    // using the existing isolated Model factory, before the real Model writer.
    if (isNative) {
      const preview = runtimes.modelPlanningFactory({
        states: runtimes.state.stateDefinitions || [], selectors: runtimes.state.selectorDefinitions || [],
        derive: runtimes.state.derivedDefinitions || [], reducers: runtimes.state.reducers || [],
        initialState: previousSnapshot.states, stateProjectionPort: null, strict: false
      });
      try {
        preview.modelCommandPort.apply(modelOperations, { operation: 'maraca.native-view.preflight' });
        const previewSnapshot = preview.modelReader.snapshot();
        if (nativeLifecycle) presentXTensionEntries(previewSnapshot);
        materializeNativeDescriptor(previewSnapshot);
      } finally { preview.dispose?.(); }
    }
    const event = modelCommandPort.apply(modelOperations, {
      ...transactionMetadata,
      actionOperationCount: plannedModelOperations.length,
      validationOperationCount
    });
    if (validationStage && validationStage.evaluation && validationStage.split === true) {
      validationStage.application = {
        schema: 'xtend.maraca.validation-model-application.v1',
        operationCount: validationOperationCount,
        transaction: event
      };
    }
    const nextSnapshot = event && event.next
      ? event.next
      : runtimes.state.snapshot();
    const committedPreviousSnapshot = event && event.previous
      ? event.previous
      : previousSnapshot;
    const patchPlan = planStatePatch(committedPreviousSnapshot, nextSnapshot, event && event.patchPlan);
    return {
      schema: 'xtend.maraca.state-transaction.v1',
      event,
      previous: committedPreviousSnapshot,
      next: nextSnapshot,
      patchPlan,
      metadata: transactionMetadata,
      validationStage
    };
  }

  function collectValidationResults(results, target = new Map()) {
    asArray(results).forEach((result) => {
      if (!result || !result.group || target.has(result.group)) return;
      target.set(result.group, result);
      collectValidationResults(result.included, target);
    });
    return target;
  }

  function validationFieldResults(validationStage) {
    const fields = [];
    const visit = (results) => asArray(results).forEach((result) => {
      asArray(result && result.fields).forEach((field) => fields.push(field));
      visit(result && result.included);
    });
    visit(validationStage && validationStage.evaluation && validationStage.evaluation.results);
    return fields;
  }

  function rememberRevealedValidationFields(validationStage) {
    if (!validationStage || validationStage.intent !== 'gate') return;
    validationFieldResults(validationStage).forEach((field) => {
      if (field && field.revealed && field.field) revealedValidationFields.add(String(field.field));
    });
  }

  function validationFieldSurface(field) {
    return field && (field.surface || asRecord(field.target).surface) || '';
  }

  function validationProjectionRecords(validationStage) {
    const prepared = asArray(validationStage && validationStage.projectionPlan && validationStage.projectionPlan.projections);
    if (prepared.length) return prepared;
    const evaluated = asArray(validationStage && validationStage.evaluation && validationStage.evaluation.viewProjection);
    if (evaluated.length) return evaluated;
    return validationFieldResults(validationStage).map((field) => ({
      target: asRecord(field.target).surface || asRecord(field.target).field
        ? asRecord(field.target)
        : {
            surface: field.surface || null,
            component: field.component || null,
            field: field.field || null
          },
      invalid: field.valid === false,
      revealed: field.revealed !== false,
      report: false,
      message: field.message || ''
    }));
  }

  function descriptorMatchesValidationTarget(descriptor, projection) {
    const target = asRecord(projection && projection.target);
    const surfaceId = String(descriptor && descriptor.surface || '');
    if (target.surface) return surfaceId === String(target.surface);
    const attributes = asRecord(descriptor && descriptor.attributes);
    if (target.field && hasOwn(attributes, 'data-field')) {
      return String(attributes['data-field']) === String(target.field);
    }
    return false;
  }

  function decorateValidationDescriptor(descriptor, validationStage) {
    const projections = validationProjectionRecords(validationStage);
    if (!projections.length) return descriptor;
    const decorate = (value) => {
      if (Array.isArray(value)) return value.map(decorate);
      if (!value || typeof value !== 'object') return value;
      const next = { ...value };
      const matches = projections.filter((projection) => descriptorMatchesValidationTarget(value, projection));
      const revealedMatches = matches.filter((projection) => projection.revealed !== false);
      if (revealedMatches.length) {
        const invalidFields = revealedMatches.filter((projection) => projection.invalid === true);
        const message = invalidFields.find((projection) => projection.message);
        next.attributes = {
          ...asRecord(value.attributes),
          invalid: invalidFields.length ? '' : null,
          'aria-invalid': invalidFields.length ? 'true' : null,
          'data-validation-message': message ? message.message : null
        };
      }
      ['children', 'descriptors', 'nodes'].forEach((key) => {
        if (Array.isArray(value[key])) next[key] = value[key].map(decorate);
      });
      ['child', 'content', 'fallback', 'then', 'else', 'empty', 'template', 'itemTemplate', 'node', 'descriptor'].forEach((key) => {
        if (value[key] && typeof value[key] === 'object') next[key] = decorate(value[key]);
      });
      if (value.slots && typeof value.slots === 'object' && !Array.isArray(value.slots)) {
        next.slots = Object.fromEntries(Object.entries(value.slots).map(([name, slot]) => [name, decorate(slot)]));
      }
      return next;
    };
    return decorate(descriptor);
  }

  function descriptorForCommit(descriptor, validationStage = null, stateSnapshot = null) {
    return decorateValidationDescriptor(projectDescriptor(descriptor, stateSnapshot), validationStage);
  }

  function ownershipForCommit(validationStage = null) {
    if (!validationStage || !validationProjectionRecords(validationStage).length) return ownership;
    return {
      ...ownership,
      claims: {
        ...asRecord(ownership.claims),
        validation: 'validation-runtime'
      }
    };
  }

  function planValidationStateProjection(validationStage, stateValues, metadata = {}) {
    if (!validationStage || !validationStage.evaluation) {
      return {
        operations: [],
        application: null
      };
    }
    const resultsByGroup = collectValidationResults(validationStage.evaluation.results);
    const patches = asArray(asRecord(asRecord(plan.validation).artifact).statePatches);
    const changedPatches = [];
    const operations = [];
    patches.forEach((patch) => {
      if (!patch || !patch.group || !patch.targetState) return;
      const result = resultsByGroup.get(patch.group);
      if (!result) return;
      const current = asRecord(stateValues[patch.targetState]);
      const nextValue = result.valid === false ? patch.invalidValue : patch.validValue;
      if (stableValue(readPath(current, patch.path || 'disabled')) === stableValue(nextValue)) return;
      const next = clone(current, {});
      writePath(next, patch.path || 'disabled', clone(nextValue, nextValue));
      operations.push({ operation: 'set', state: patch.targetState, value: next });
      stateValues[patch.targetState] = clone(next, next);
      changedPatches.push(patch.id || `${patch.group}:${patch.targetState}:${patch.path || 'disabled'}`);
    });
    return {
      operations,
      application: {
        schema: 'xtend.maraca.validation-projection.v1',
        valid: validationStage.evaluation.valid !== false,
        fieldCount: validationFieldResults(validationStage).length,
        operationCount: operations.length,
        changedPatches,
        metadata: clone(metadata, {})
      }
    };
  }

  function validationSelection(commandId, changedStates = [], options = {}) {
    const validationPlan = asRecord(asRecord(plan.validation).artifact);
    const gates = asArray(validationPlan.actionGates)
      .filter((gate) => gate && gate.action === commandId && gate.group);
    if (gates.length && options.passive !== true) {
      return {
        intent: 'gate',
        gates,
        groupIds: [...new Set(gates.map((gate) => gate.group))]
      };
    }
    if (options.preflight === true) return { intent: 'passive', gates: [], groupIds: [] };

    const affectedStates = new Set(asArray(changedStates).map(String).filter(Boolean));
    const groups = asArray(validationPlan.groups).filter((group) => group && group.id);
    const selected = new Set();
    groups.forEach((group) => {
      if (asArray(group.fields).some((field) => field && affectedStates.has(String(field.state || '')))) {
        selected.add(group.id);
      }
    });
    let expanded = true;
    while (expanded) {
      expanded = false;
      groups.forEach((group) => {
        if (selected.has(group.id)) return;
        if (asArray(group.includes).some((groupId) => selected.has(groupId))) {
          selected.add(group.id);
          expanded = true;
        }
      });
    }
    return { intent: 'passive', gates: [], groupIds: [...selected] };
  }

  function validationGroupStateIds(groupIds) {
    const groups = asArray(asRecord(asRecord(plan.validation).artifact).groups);
    const groupById = new Map(groups.filter((group) => group && group.id).map((group) => [group.id, group]));
    const states = new Set();
    const visited = new Set();
    const visit = (groupId) => {
      if (!groupId || visited.has(groupId)) return;
      visited.add(groupId);
      const group = groupById.get(groupId);
      if (!group) return;
      asArray(group.fields).forEach((field) => {
        if (field && field.state) states.add(String(field.state));
      });
      asArray(group.includes).forEach(visit);
    };
    asArray(groupIds).forEach(visit);
    return states;
  }

  function evaluateCommandValidation(commandId, metadata = {}, suppliedModelSnapshot = null, options = {}) {
    if (!runtimes.validationEvaluator && !runtimes.validation) return null;
    const selection = validationSelection(commandId, options.changedStates, options);
    if (!selection.groupIds.length && !selection.gates.length) return null;
    const gateIntent = selection.intent === 'gate';
    const reveal = gateIntent && metadata.reveal !== false;
    const report = reveal && metadata.report !== false;
    const validationMetadata = {
      ...metadata,
      action: commandId,
      report,
      reveal,
      revealedFields: [...revealedValidationFields]
    };
    if (options.serverErrors) validationMetadata.serverErrors = options.serverErrors;
    if (runtimes.validationEvaluator && typeof runtimes.validationEvaluator.evaluate === 'function') {
      const modelSnapshot = suppliedModelSnapshot || (
        runtimes.state.modelReader && typeof runtimes.state.modelReader.snapshot === 'function'
          ? runtimes.state.modelReader.snapshot()
          : runtimes.state.snapshot()
      );
      const evaluation = runtimes.validationEvaluator.evaluate(immutableClone({
        ...validationMetadata,
        snapshot: modelSnapshot,
        states: asRecord(modelSnapshot).states
      }, {}), selection.groupIds);
      const projectionMetadata = {
        operation: 'maraca.validation.view-projection.prepare',
        action: commandId,
        correlationId: metadata.correlationId || ''
      };
      const projectionPlan = runtimes.validationViewProjector
        && typeof runtimes.validationViewProjector.prepare === 'function'
        ? runtimes.validationViewProjector.prepare(evaluation, projectionMetadata)
        : immutableClone({
            schema: 'xtend.rmt.form-validation-view-projection-plan.v1',
            valid: evaluation && evaluation.valid !== false,
            projectionCount: asArray(evaluation && evaluation.viewProjection).length,
            projections: asArray(evaluation && evaluation.viewProjection),
            metadata: projectionMetadata
          }, {});
      const resultsByGroup = collectValidationResults(evaluation && evaluation.results);
      const gateResults = selection.gates.map((gate) => resultsByGroup.get(gate.group)).filter(Boolean);
      const valid = gateResults.every((result) => result.valid !== false);
      const validationStage = {
        modern: true,
        split: true,
        intent: selection.intent,
        groupIds: selection.groupIds,
        evaluation,
        application: null,
        projection: null,
        projectionPlan,
        metadata: validationMetadata,
        report: {
          schema: 'xtend.rmt.form-validation-action-gate.v1',
          action: commandId,
          valid,
          gated: selection.gates.length > 0,
          gateCount: selection.gates.length,
          results: gateResults
        }
      };
      rememberRevealedValidationFields(validationStage);
      return validationStage;
    }
    if (typeof runtimes.validation.evaluate === 'function') {
      const modelSnapshot = suppliedModelSnapshot || (
        runtimes.state.modelReader && typeof runtimes.state.modelReader.snapshot === 'function'
          ? runtimes.state.modelReader.snapshot()
          : runtimes.state.snapshot()
      );
      const evaluation = runtimes.validation.evaluate({
        ...validationMetadata,
        snapshot: modelSnapshot,
        states: asRecord(modelSnapshot).states
      }, selection.groupIds);
      const resultsByGroup = collectValidationResults(evaluation && evaluation.results);
      const gateResults = selection.gates.map((gate) => resultsByGroup.get(gate.group)).filter(Boolean);
      const valid = gateResults.every((result) => result.valid !== false);
      const validationStage = {
        modern: true,
        split: false,
        intent: selection.intent,
        groupIds: selection.groupIds,
        evaluation,
        application: null,
        metadata: validationMetadata,
        report: {
          schema: 'xtend.rmt.form-validation-action-gate.v1',
          action: commandId,
          valid,
          gated: selection.gates.length > 0,
          gateCount: selection.gates.length,
          results: gateResults
        }
      };
      rememberRevealedValidationFields(validationStage);
      return validationStage;
    }
    if (selection.intent === 'gate' && typeof runtimes.validation.validateAction === 'function') {
      return {
        modern: false,
        split: false,
        intent: selection.intent,
        groupIds: selection.groupIds,
        evaluation: null,
        application: null,
        metadata: validationMetadata,
        report: runtimes.validation.validateAction(commandId, validationMetadata)
      };
    }
    return null;
  }

  function commandPatchRecords(commandId, reducers) {
    const reducerIds = new Set(reducers.map((reducer) => reducer && reducer.id).filter(Boolean));
    return asArray(asRecord(artifact.patchPlan).reducers).filter((patch) => (
      patch
      && patch.action === commandId
      && (!patch.reducer || reducerIds.has(patch.reducer))
    ));
  }

  function affectedSurfaceIds(commandId, reducers, patchPlan, validationStage = null) {
    const ids = new Set();
    const changedSources = [
      ...asArray(patchPlan.changedSelectors),
      ...asArray(patchPlan.changedDerived),
      ...asArray(patchPlan.changedStates)
    ];
    changedSources.forEach((source) => {
      sourceCandidates(source).forEach((candidate) => {
        asArray(surfaceIdsBySource.get(candidate)).forEach((surfaceId) => ids.add(surfaceId));
      });
    });
    commandPatchRecords(commandId, reducers).forEach((patch) => {
      if (patch.surface) ids.add(String(patch.surface));
    });
    const sourceToSurface = new Map(surfaces.map((surface) => [
      String(surface && (surface.source && (surface.source.target || surface.source.ref) || surface.source) || ''),
      String(surface && surface.id || '')
    ]));
    asArray(asRecord(artifact.patchPlan).validation).forEach((patch) => {
      const surfaceId = patch && (patch.surface || sourceToSurface.get(String(patch.targetState || '')));
      if (surfaceId) ids.add(String(surfaceId));
    });
    validationFieldResults(validationStage).forEach((field) => {
      const surfaceId = validationFieldSurface(field);
      if (surfaceId) ids.add(String(surfaceId));
    });
    validationProjectionRecords(validationStage).forEach((projection) => {
      const surfaceId = asRecord(projection && projection.target).surface;
      if (surfaceId) ids.add(String(surfaceId));
    });
    return ids;
  }

  function stateDomCommit(commandId, reducers, transaction, metadata) {
    const validationStage = transaction.validationStage;
    const surfaceIds = affectedSurfaceIds(commandId, reducers, transaction.patchPlan, validationStage);
    surfaceIds.forEach(id => getSurfaceBoundary(id).invalidate('presentation-data-changed'));
    if (!runtimes.renderer || typeof runtimes.renderer.commit !== 'function') {
      return {
        report: fullRender(
          { operation: 'maraca.state-commit', action: commandId, ...metadata },
          transaction.next,
          validationStage
        ),
        surfaceIds,
        fullRender: true
      };
    }
    const context = createRenderContext(
      { operation: 'maraca.state-commit', action: commandId, ...metadata },
      transaction.next
    );
    context.previousContext = { model: clone(transaction.previous.model, {}), selectorValues: clone(transaction.previous.selectors, {}), derivedValues: clone(transaction.previous.derived, {}) };
    const projectedRoot = descriptorForCommit(
      asRecord(artifact.render).root || { type: 'fragment', children: [] },
      validationStage,
      transaction.next
    );
    const report = rendererCommit({
      operation: 'reconcile-children',
      target: root,
      descriptors: Array.isArray(projectedRoot) ? projectedRoot : [projectedRoot],
      context,
      ownership: ownershipForCommit(validationStage)
    }, metadata);
    if (report.structural) reindexSurfaces();
    return { report, surfaceIds, fullRender: false };
  }

  function finalizeValidationProjection(validationStage, metadata = {}) {
    if (!validationStage
      || validationStage.split !== true
      || !validationStage.projectionPlan
      || !runtimes.validationViewProjector
      || typeof runtimes.validationViewProjector.finalize !== 'function') return null;
    try {
      validationStage.projection = runtimes.validationViewProjector.finalize(
        validationStage.projectionPlan,
        metadata
      );
      return validationStage.projection;
    } catch (error) {
      validationStage.projection = {
        schema: 'xtend.rmt.form-validation-view-finalize-report.v1',
        status: 'failed',
        retryable: true
      };
      recordDiagnostic(
        'xtend.maraca.mvc.validation-projection-failed',
        'error',
        error && error.message ? error.message : 'Validation View finalization failed after the DOM commit.',
        {
          action: metadata.action || '',
          correlationId: metadata.correlationId || '',
          retryable: true
        }
      );
      return validationStage.projection;
    }
  }

  async function scheduleWork(kind, work, metadata = {}) {
    if (!runtimes || !runtimes.kernel || typeof runtimes.kernel.scheduleWork !== 'function') {
      const error = new Error('Maraca cannot schedule work without the kernel scheduler authority.');
      error.code = 'xtend.maraca.mvc.kernel-scheduler-port-missing';
      throw error;
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const settle = (callback, value) => {
        if (settled) return;
        settled = true;
        pendingScheduledWork.delete(cancel);
        callback(value);
      };
      const complete = (value) => settle(resolve, value);
      const fail = (error) => settle(reject, error);
      const cancel = () => fail(runtimeDisposedError());
      const scheduledWork = async (jobContext) => {
        if (settled || phase === 'disposed') {
          cancel();
          return undefined;
        }
        try {
          const result = await work(jobContext);
          complete(result);
          return result;
        } catch (error) {
          fail(error);
          return undefined;
        }
      };
      pendingScheduledWork.add(cancel);
      try {
        const scheduled = runtimes.kernel.scheduleWork(kind, scheduledWork, {
          ...metadata
        });
        if (scheduled && typeof scheduled.then === 'function') scheduled.catch(fail);
      } catch (error) {
        fail(error);
      }
    });
  }

  function runtimeDisposedError() {
    const error = new Error('Maraca plan runtime was disposed before the command completed.');
    error.code = 'maraca.plan-runtime.disposed';
    return error;
  }

  function captureCommandPresentationGuard() {
    const entries = [...surfaceBoundaries.values()].filter(boundary => !boundary.disposed).map(boundary => [boundary, commandPresentationVersions.get(boundary)]);
    return () => entries.every(([boundary, version]) => !boundary.disposed && commandPresentationVersions.get(boundary) === version);
  }

  async function prepareCommand(commandId, payload, metadata, commandGeneration, commandShellEpoch, lifetime) {
    const reducers = asArray(asRecord(artifact.state).reducers)
      .filter((entry) => entry && entry.action === commandId && entry.state);
    let presentationGuard = captureCommandPresentationGuard();
    let presentationValid = true;
    let modelCommitted = false;
    const callerCurrent = () => !lifetime || !lifetime.signal.aborted && lifetime.isCurrent();
    const currentPresentation = () => presentationValid && shellEpoch === commandShellEpoch
      && (modelCommitted || callerCurrent()) && presentationGuard();
    const stateBuffer = { events: [] };
    activeStateBuffer = stateBuffer;
    let result;
    let blocked = false;
    let validation = null;
    let validationStage = null;
    try {
      validationStage = evaluateCommandValidation(commandId, metadata, null, { preflight: true });
      validation = validationStage && validationStage.report;
      blocked = validation && validation.valid === false;
      if (blocked) {
        recordDiagnostic(
          'rmt.form_validation.action_blocked',
          'warning',
          `RMT action ${commandId} was blocked by form validation.`,
          {
            action: commandId,
            groups: asArray(validation.results).map((resultEntry) => resultEntry && resultEntry.group).filter(Boolean)
          }
        );
        publish('validation-blocked', { report: validation, action: commandId });
        dispatchDomEvent('xtend-maraca:validation-blocked', validation);
        result = { status: 'blocked', command: commandId, validation };
      } else {
        if (strict && (!runtimes.action || typeof runtimes.action.runAction !== 'function')) {
          const error = new Error('Strict Maraca commands require the injected Action command port.');
          error.code = 'xtend.maraca.mvc.action-command-port-missing';
          throw error;
        }
        result = runtimes.action && typeof runtimes.action.runAction === 'function'
          ? await runtimes.action.runAction(commandId, clone(payload, {}), { ...metadata, ...(lifetime ? { signal: lifetime.signal } : {}), isPresentationCurrent: () => phase !== 'disposed' && (!lifetime || lifetime.isCurrent()) && currentPresentation() })
          : await Promise.resolve(hostServices.dispatchCommand
              ? hostServices.dispatchCommand(commandId, payload, metadata)
              : { status: 'success', data: payload });
      }
      if (phase === 'disposed' || generation !== commandGeneration) throw runtimeDisposedError();
      if (lifetime && (lifetime.signal.aborted || !lifetime.isCurrent())) return { status: 'superseded' };
      const resultRecord = asRecord(result);
      if (resultRecord.status === 'error' && resultRecord.error?.code === 'xtend.maraca.app-service.validation' && resultRecord.error.details?.errors) {
        validationStage = evaluateCommandValidation(commandId, metadata, null, {serverErrors:resultRecord.error.details.errors});
      }
      const actionSucceeded = !blocked
        && (!hasOwn(resultRecord, 'status') || resultRecord.status === 'success');
      const resultPhase = !blocked && ['success', 'error'].includes(resultRecord.status) ? resultRecord.status : null;
      const actionDefinition = declaredActions.find(action => action.id === commandId);
      const handlerReducers = resultPhase ? asArray(actionDefinition && actionDefinition.handlers)
        .filter(handler => handler && handler.phase === resultPhase && handler.kind === 'reduce')
        .map(handler => ({ ...asRecord(handler.reducer), action: commandId })) : [];
      const successfulReducers = [...(actionSucceeded ? reducers : []), ...handlerReducers];
      const transaction = transactionState(
        successfulReducers,
        commandId,
        payload,
        result,
        metadata,
        validationStage
      );
      // Once the native controller accepts a Model transaction it owns the
      // corresponding View/Props commit. Retiring the emitting foreign host
      // must not suppress replacement hosts or leave committed state invisible.
      // Deferred caller effects keep the original lease fence below.
      modelCommitted = true;
      if (nativeLifecycle && currentPresentation()) {
        if (nativeLifecycle.synchronize(transaction.next)) presentationGuard = captureCommandPresentationGuard();
        else presentationValid = false;
      }
      if (bindingArtifact?.bindings.some((entry) => entry.presence || entry.repeat)) {
        // Revoke at the Model commit, before an awaited exit transition can
        // leave a disappearing component with an apparently current callback.
        await retireAbsentXTensions(transaction.next);
        if (phase === 'disposed' || generation !== commandGeneration) throw runtimeDisposedError();
      }
      validationStage = transaction.validationStage;
      validation = validationStage && validationStage.report;
      const transition = actionSucceeded && runtimes.transitions && typeof runtimes.transitions.findTransition === 'function'
        ? runtimes.transitions.findTransition({ action: commandId })
        : null;
      const transitionMetadata = { ...metadata, action: commandId };
      presentationValid = currentPresentation();
      if (transition && presentationValid) {
        const transitioning = runTransitionSurfaces(
          transition,
          transition.from || [],
          true,
          transaction.previous,
          transaction.next,
          transitionMetadata
        );
        presentationGuard = captureCommandPresentationGuard();
        const results = await transitioning;
        if (results.some(result => result && result.status === 'superseded')) presentationValid = false;
      }
      return {
        presentationGuard: currentPresentation,
        callerEffectsGuard: callerCurrent,
        commandId,
        commandShellEpoch,
        payload: clone(payload, {}),
        reducers: successfulReducers,
        result,
        blocked,
        actionSucceeded,
        validation,
        validationStage,
        transition,
        transitionMetadata,
        transaction,
        stateEvents: stateBuffer.events
      };
    } finally {
      if (activeStateBuffer === stateBuffer) activeStateBuffer = null;
    }
  }

  async function commitCommand(prepared, metadata, commandGeneration) {
    if (phase === 'disposed' || generation !== commandGeneration) throw runtimeDisposedError();
    let presentationGuard = prepared.presentationGuard;
    let lifecycleValid = true;
    const currentPresentation = () => lifecycleValid && phase !== 'disposed' && generation === commandGeneration && shellEpoch === prepared.commandShellEpoch && presentationGuard();
    if (nativeLifecycle?.beforeCommit && currentPresentation()) {
      lifecycleValid = await nativeLifecycle.beforeCommit(runtimes.state.snapshot(), metadata);
      if (lifecycleValid) presentationGuard = captureCommandPresentationGuard();
    }
    if (nativeLifecycle && currentPresentation()) {
      lifecycleValid = nativeLifecycle.synchronize(runtimes.state.snapshot());
      if (lifecycleValid) presentationGuard = captureCommandPresentationGuard();
    }
    const lifecycleLease = nativeLifecycle?.capture();
    await retireAbsentXTensions(prepared.transaction.next);
    if (phase === 'disposed' || generation !== commandGeneration) throw runtimeDisposedError();
    if (currentPresentation() && (!nativeLifecycle || nativeLifecycle.current(lifecycleLease))) {
      const viewSnapshot = isLifecycle ? runtimes.state.snapshot() : prepared.transaction.next;
      materializeSurfaces(viewSnapshot, {
        operation: 'maraca.command.surface-materialize',
        action: prepared.commandId,
        correlationId: metadata.correlationId || ''
      });
      if (nativeLifecycle && !nativeLifecycle.authorityCurrent(lifecycleLease)) return { status: 'superseded' };
      const project=()=>stateDomCommit(prepared.commandId, prepared.reducers, { ...prepared.transaction, next: viewSnapshot }, metadata);
      const projectionTicket=nativePreparedProjectionTickets.get(prepared);
      const committed = projectionTicket?nativeIntentProjection.withProjection(projectionTicket,project):project();
      if (isOrchestrated && !nativeLifecycle.authorityCurrent(lifecycleLease)) lifecycleValid = false;
      const transitionSurfaceIds = new Set(prepared.transition
        ? [...asArray(prepared.transition.from), ...asArray(prepared.transition.to)].map(String)
        : []);
      const visibilitySurfaceIds = new Set(
        [...committed.surfaceIds].filter((surfaceId) => !transitionSurfaceIds.has(String(surfaceId)))
      );
      const syncingVisibility = syncOwnedVisibility(prepared.transaction.next, visibilitySurfaceIds, {
        operation: 'maraca.command.visibility',
        action: prepared.commandId,
        correlationId: metadata.correlationId || ''
      }, prepared.transaction.previous, committed.report);
      presentationGuard = captureCommandPresentationGuard();
      await syncingVisibility;
      recordDomCommit(committed.report, {
        stateCommit: true,
        action: prepared.commandId,
        status: prepared.result && prepared.result.status || (prepared.blocked ? 'blocked' : 'success')
      });
      if (currentPresentation()) finalizeValidationProjection(prepared.validationStage, {
        operation: 'maraca.validation.view-projection.finalize',
        action: prepared.commandId,
        correlationId: metadata.correlationId || ''
      });
      reconcileEvents(committed.report);
      if (prepared.transition && currentPresentation()) {
        const transitioning = runTransitionSurfaces(
          prepared.transition,
          prepared.transition.to || [],
          false,
          prepared.transaction.previous,
          prepared.transaction.next,
          prepared.transitionMetadata
        );
        presentationGuard = captureCommandPresentationGuard();
        await transitioning;
      }
      if (currentPresentation()) await hydrate(committed.surfaceIds, {
        operation: 'maraca.command.post-commit',
        action: prepared.commandId,
        correlationId: metadata.correlationId || ''
      });
      const resultEffects = asArray(prepared.result && prepared.result.postCommitEffects);
      const hasErrorResultEffects = prepared.result && prepared.result.status === 'error' && resultEffects.some(entry => entry && entry.value && entry.value.effect && entry.value.effect.handlerPhase === 'error');
      if ((prepared.actionSucceeded || hasErrorResultEffects) && currentPresentation() && prepared.callerEffectsGuard?.() !== false) {
        const postCommitContext = {
          schema: 'xtend.maraca.post-commit-context.v1',
          isCurrent: currentPresentation,
          signal: presentationBoundary.signal,
          action: prepared.commandId,
          payload: clone(prepared.payload, {}),
          metadata: clone(metadata, {}),
          commitResult: safeCommitSummary(committed.report),
          modelSnapshot: runtimes.state && runtimes.state.modelReader
            ? runtimes.state.modelReader.snapshot()
            : runtimes.state && typeof runtimes.state.snapshot === 'function'
              ? runtimes.state.snapshot()
              : null,
          surfaceSnapshot: runtimes.surfaceController && typeof runtimes.surfaceController.readSnapshot === 'function'
            ? runtimes.surfaceController.readSnapshot()
            : runtimes.surfaceGraph && typeof runtimes.surfaceGraph.getSnapshot === 'function'
              ? runtimes.surfaceGraph.getSnapshot()
              : null
        };
        const ownedTicket = nativePreparedTickets.get(prepared);
        if (ownedTicket) nativePostCommitTickets.set(postCommitContext,ownedTicket);
        const defaultEffects = await runDeferredPlanEffects(prepared.result, postCommitContext);
        if (currentPresentation() && typeof options.postCommitEffects === 'function') {
          await options.postCommitEffects(immutableClone(prepared.result, {}), Object.freeze({
            ...immutableClone({ ...postCommitContext, defaultEffects }, {}),
            isCurrent: currentPresentation, signal: postCommitContext.signal, getSurfaceBoundary
          }));
        }
      }
    } else publish('presentation-superseded', { action: prepared.commandId });
    const stateEvent = prepared.transaction.event || {
      schema: 'xtend.epic18.rmt-state-change.v1',
      previous: prepared.transaction.previous,
      next: prepared.transaction.next,
      patchPlan: prepared.transaction.patchPlan,
      metadata: prepared.transaction.metadata
    };
    publish('state', {
      event: stateEvent,
      action: prepared.commandId,
      bufferedEventCount: prepared.stateEvents.length
    });
    notifyModelSubscribers(stateEvent);
    if (currentPresentation()) await mountPresentXTensions();
    if (xtensionRegistry) await xtensionRegistry.flush();
    markURLView(currentPresentation());
    publish('command', {
      command: prepared.commandId,
      status: prepared.result && prepared.result.status || (prepared.blocked ? 'blocked' : 'success')
    });
    return immutableClone(prepared.result, null);
  }

  async function dispatchCommandNow(command, payload = {}, metadata = {}, commandShellEpoch = shellEpoch, lifetime) {
    if (phase !== 'ready') throw new Error('Maraca plan runtime is not booted.');
    if (lifetime && (lifetime.signal.aborted || !lifetime.isCurrent())) return { status: 'superseded' };
    urlViewSnapshot = null;
    const commandRecord = typeof command === 'string' ? null : asRecord(command);
    const commandId = typeof command === 'string'
      ? command
      : String(commandRecord.command || commandRecord.id || commandRecord.action || '');
    if (!commandId) throw new TypeError('dispatchCommand() requires a command id.');
    const envelopeCall = Boolean(commandRecord && (commandRecord.schema === 'xtend.rmt.command.v1' || hasOwn(commandRecord, 'command')));
    const commandPayload = validateActionInput(commandId, envelopeCall && hasOwn(commandRecord, 'payload') ? commandRecord.payload : payload);
    const commandMetadata = envelopeCall && !Object.keys(asRecord(metadata)).length
      ? { ...asRecord(commandRecord.metadata), ...asRecord(payload) }
      : { ...asRecord(commandRecord && commandRecord.metadata), ...asRecord(metadata) };
    const commandGeneration = generation;
    const actionMetadata = {
      operation: 'operation:xtend.rmt/action/' + commandId,
      command: commandId,
      correlationId: commandRecord && commandRecord.correlationId || commandMetadata.correlationId || '',
      ...commandMetadata
    };
    if (commandId === SYSTEM_REFRESH_COMMAND) {
      if (commandShellEpoch !== shellEpoch) return { status: 'superseded' };
      const commit = await renderView({
        ...actionMetadata,
        operation: commandMetadata.operation || 'maraca.system.refresh',
        systemCommand: SYSTEM_REFRESH_COMMAND
      });
      publish('command', {
        command: SYSTEM_REFRESH_COMMAND,
        status: 'success',
        system: true
      });
      return commit;
    }
    const lifecycleLease = nativeLifecycle?.capture();
    const prepared = await scheduleWork(
      'action',
      () => nativeLifecycle && (!nativeLifecycle.current(lifecycleLease) || lifetime && (lifetime.signal.aborted || !lifetime.isCurrent()))
        ? { status: 'superseded' } : prepareCommand(commandId, commandPayload, actionMetadata, commandGeneration, commandShellEpoch, lifetime),
      actionMetadata
    );
    if (prepared?.status === 'superseded') return prepared;
    const ownedTicket = lifetime && nativeIntentTickets.get(lifetime);
    if (ownedTicket) nativePreparedTickets.set(prepared,ownedTicket);
    const projectionTicket=lifetime&&nativeProjectionTickets.get(lifetime);
    if(projectionTicket)nativePreparedProjectionTickets.set(prepared,projectionTicket);
    return scheduleWork(
      'state-change',
      () => commitCommand(prepared, actionMetadata, commandGeneration),
      {
        operation: 'operation:xtend.rmt/state-change/' + commandId,
        command: commandId,
        correlationId: actionMetadata.correlationId || ''
      }
    );
  }

  function dispatchCommand(command, payload = {}, metadata = {}, lifetime) {
    const id = typeof command === 'string' ? command : command && (command.command || command.id || command.action);
    if (fastPass.has(id)) {
      const run = () => dispatchFastPass(id, typeof command === 'object' && hasOwn(command, 'payload') ? command.payload : payload, metadata).result;
      try { return phase === 'booting' && bootPromise ? bootPromise.then(run) : run(); }
      catch (error) { return Promise.reject(error); }
    }
    const commandShellEpoch = shellEpoch;
    const queued = commandQueue.then(async () => {
      if (phase === 'booting' && bootPromise) await bootPromise;
      if (phase === 'disposed') throw runtimeDisposedError();
      return dispatchCommandNow(command, payload, metadata, commandShellEpoch, lifetime);
    });
    commandQueue = queued.then(() => undefined, () => undefined);
    return queued;
  }

  // This ingress joins the same queue, Model transaction and View/Props barrier as Actions.
  // The URL grants generate only data operations; no URL field can choose a Command.
  function restoreURLState(token, lifetime) {
    const epoch = shellEpoch;
    const current = () => phase === 'ready' && shellEpoch === epoch && lifetime?.signal && !lifetime.signal.aborted && lifetime.isCurrent?.() === true;
    const queued = commandQueue.then(async () => {
      if (!urlState) throw new TypeError('No URL-state policy is installed.');
      if (!current()) return { status: 'superseded' };
      const commandGeneration = generation;
      urlViewSnapshot = null;
      const metadata = { source: 'xtension-url-restore', navigationId: lifetime.navigationId, operation: 'maraca.url-state.restore' };
      let transaction, plan;
      const guard = captureCommandPresentationGuard();
      const prepared = await scheduleWork('action', () => {
        if (!current()) return null;
        plan = urlState.planRestore(token, modelSnapshot(), { navigationId: lifetime.navigationId });
        if (plan.status === 'deferred') return null;
        const stateBuffer = { events: [] }; activeStateBuffer = stateBuffer;
        try {
          urlState.applyRestore(plan, { modelReader, modelCommandPort: {
            schema: 'xtend.rmt.model-command-port.v1',
            apply(operations) { transaction = transactionState([], 'xtend.system.url-restore', {}, { modelOperations: operations }, metadata, null); }
          } }, { ...lifetime, navigationId: () => lifetime.navigationId, isCurrent: current });
          if (!transaction) {
            const snapshot = modelSnapshot();
            transaction = { previous: snapshot, next: snapshot, patchPlan: planStatePatch(snapshot, snapshot), metadata, event: null };
          }
          return { presentationGuard: () => current() && guard(), commandShellEpoch: epoch, commandId: 'xtend.system.url-restore',
            payload: {}, reducers: [], result: { status: 'success', source: 'xtension-url-restore' }, actionSucceeded: false,
            transaction, stateEvents: stateBuffer.events, transition: null, validationStage: null };
        } finally { if (activeStateBuffer === stateBuffer) activeStateBuffer = null; }
      }, metadata);
      if (!prepared) return { status: current() && plan?.status === 'deferred' ? 'deferred' : 'superseded', ...(plan ? { plan } : {}) };
      await scheduleWork('state-change', () => commitCommand(prepared, metadata, commandGeneration), metadata);
      return { status: !current() ? 'superseded' : hasCurrentURLView() ? 'restored' : 'pending-view', plan };
    });
    commandQueue = queued.then(() => undefined, () => undefined);
    return raceDisposed(queued);
  }

  function hasCurrentURLView(snapshot = modelSnapshot()) {
    return urlViewSnapshot !== null && urlViewEpoch === shellEpoch && urlViewSnapshot === urlCodec.canonical(snapshot.states)
      && boundXTensions.every(({ instance }) => {
        const state = instance.snapshot();
        return state.phase === 'active' && state.desiredRevision === state.deliveredRevision;
      });
  }

  function publishURLState({ cause = 'commit', currentToken, lifetime, write }) {
    const queued = commandQueue.then(async () => {
      if (!urlState) throw new TypeError('No URL-state policy is installed.');
      if (xtensionRegistry) await xtensionRegistry.flush();
      const isCurrent = () => phase === 'ready' && !!lifetime?.signal && lifetime.isCurrent?.() === true && !lifetime.signal.aborted;
      if (!isCurrent()) return { status: 'superseded' };
      if (typeof write !== 'function') throw new TypeError('The trusted route owner must supply a synchronous History writer.');
      const snapshot = modelSnapshot();
      const proposal = urlState.proposeHistory(snapshot, { cause, currentToken, navigationId: lifetime.navigationId });
      const allowed = urlState.checkHistory(proposal, snapshot, { ...lifetime, navigationId: () => lifetime.navigationId, isCurrent,
        isViewCommitted: () => hasCurrentURLView(snapshot) });
      // No await between the lifetime/View check and the owner-controlled write.
      if (allowed) {
        const result = write(proposal);
        if (result && typeof result.then === 'function') throw new TypeError('History writer must be synchronous.');
      }
      return { status: 'published', mode: proposal.mode };
    });
    commandQueue = queued.then(() => undefined, () => undefined);
    return raceDisposed(queued);
  }

  async function dispatchStreamPatchNow(patchInput, metadata = {}, streamShellEpoch = shellEpoch) {
    if (phase !== 'ready') throw new Error('Maraca plan runtime is not booted.');
    if (!runtimes.app
      || typeof runtimes.app.planStreamPatch !== 'function'
      || typeof runtimes.app.commitStreamPatchPlan !== 'function') {
      const error = new Error('The Maraca plan does not provide a stream-patch controller.');
      error.code = 'xtend.maraca.stream-patch.unavailable';
      throw error;
    }
    if (isNative) checkNativeData(patchInput);
    const patch = immutableClone(asRecord(patchInput), {});
    const streamMetadata = {
      operation: 'operation:xtend.maraca/stream-patch',
      correlationId: patch.correlationId || metadata.correlationId || '',
      ...asRecord(metadata)
    };
    const modelSnapshot = runtimes.state.modelReader && typeof runtimes.state.modelReader.snapshot === 'function'
      ? runtimes.state.modelReader.snapshot()
      : runtimes.state.snapshot();
    const planResult = runtimes.app.planStreamPatch(patch, modelSnapshot, streamMetadata);
    asArray(planResult && planResult.diagnostics).forEach((diagnostic) => recordDiagnostic(
      diagnostic && diagnostic.code || 'xtend.maraca.stream-patch.plan',
      diagnostic && diagnostic.severity || 'error',
      diagnostic && diagnostic.message || 'The stream patch plan emitted a diagnostic.',
      diagnostic && (diagnostic.details || diagnostic.metadata) || {}
    ));
    if (!planResult || planResult.accepted !== true) {
      const rejected = runtimes.app.commitStreamPatchPlan(planResult, streamMetadata);
      publish('stream-patch', { result: rejected, metadata: streamMetadata });
      return immutableClone(rejected, null);
    }
    urlViewSnapshot = null;
    const streamGeneration = generation;
    const lifecycleLease = nativeLifecycle?.capture();
    const currentPresentation = () => phase !== 'disposed' && generation === streamGeneration && shellEpoch === streamShellEpoch;
    const result = await scheduleWork('state-change', async () => {
      if (phase === 'disposed' || generation !== streamGeneration) throw runtimeDisposedError();
      if (nativeLifecycle && !nativeLifecycle.current(lifecycleLease)) return { status: 'superseded' };
      const stateBuffer = { events: [] };
      activeStateBuffer = stateBuffer;
      let transaction;
      let validationStage;
      try {
        transaction = transactionState(
          [],
          'xtend.stream.patch',
          {},
          { modelOperations: asArray(planResult.modelOperations) },
          {
            ...streamMetadata,
            transactionOperation: 'maraca.stream-patch.transaction',
            reveal: false,
            report: false
          },
          null
        );
      } finally {
        if (activeStateBuffer === stateBuffer) activeStateBuffer = null;
      }
      if (nativeLifecycle && !nativeLifecycle.synchronize(transaction.next)) return { status: 'superseded' };
      const commitLease = nativeLifecycle?.capture();
      let committed = { report: null, surfaceIds: new Set() };
      await retireAbsentXTensions(transaction.next);
      if (phase === 'disposed') throw runtimeDisposedError();
      if (currentPresentation() && (!nativeLifecycle || nativeLifecycle.current(commitLease))) {
        if (nativeLifecycle?.beforeCommit) {
          if (!await nativeLifecycle.beforeCommit(runtimes.state.snapshot(), streamMetadata)) return {status:'superseded'};
        }
        materializeSurfaces(isLifecycle ? runtimes.state.snapshot() : transaction.next, {
          ...streamMetadata,
          operation: 'maraca.stream-patch.surface-materialize'
        });
        committed = stateDomCommit('xtend.stream.patch', [], transaction, {
          ...streamMetadata,
          operation: 'maraca.stream-patch'
        });
        await syncOwnedVisibility(transaction.next, committed.surfaceIds, {
          ...streamMetadata,
          operation: 'maraca.stream-patch.visibility'
        }, transaction.previous, committed.report);
        recordDomCommit(committed.report, {
          ...streamMetadata,
          stateCommit: true,
          operation: 'maraca.stream-patch',
          status: 'applied'
        });
      }
      const applied = runtimes.app.commitStreamPatchPlan(planResult, streamMetadata);
      if (currentPresentation()) finalizeValidationProjection(transaction.validationStage, {
        ...streamMetadata,
        operation: 'maraca.stream-patch.validation-view-projection.finalize',
        action: 'xtend.stream.patch'
      });
      if (currentPresentation()) reconcileEvents(committed.report);
      if (currentPresentation()) await hydrate(committed.surfaceIds, {
        ...streamMetadata,
        operation: 'maraca.stream-patch.post-commit'
      });
      const stateEvent = transaction.event || {
        schema: 'xtend.epic18.rmt-state-change.v1',
        previous: transaction.previous,
        next: transaction.next,
        patchPlan: transaction.patchPlan,
        metadata: transaction.metadata
      };
      publish('state', {
        event: stateEvent,
        streamPatch: planResult.patch,
        bufferedEventCount: stateBuffer.events.length
      });
      notifyModelSubscribers(stateEvent);
      if (currentPresentation()) await mountPresentXTensions();
      if (xtensionRegistry) await xtensionRegistry.flush();
      markURLView(currentPresentation());
      return immutableClone({
        ...asRecord(applied),
        transaction: {
          schema: transaction.schema,
          patchPlan: transaction.patchPlan,
          metadata: transaction.metadata
        },
        commit: safeCommitSummary(committed.report)
      }, {});
    }, streamMetadata);
    for (const effect of asArray(planResult.postCommitEffects)) {
      if (!effect || effect.type !== 'dispatch-command' || !effect.command) continue;
      await dispatchCommandNow(effect.command, asRecord(effect.payload), {
        ...asRecord(effect.metadata),
        parentOperation: 'maraca.stream-patch'
      }, streamShellEpoch);
    }
    publish('stream-patch', { result, metadata: streamMetadata });
    return immutableClone(result, null);
  }

  function dispatchStreamPatch(patchInput, metadata = {}) {
    const streamShellEpoch = shellEpoch;
    const queued = commandQueue.then(async () => {
      if (phase === 'booting' && bootPromise) await bootPromise;
      if (phase === 'disposed') throw runtimeDisposedError();
      return dispatchStreamPatchNow(patchInput, metadata, streamShellEpoch);
    });
    commandQueue = queued.then(() => undefined, () => undefined);
    return queued;
  }

  function createScheduledAppFacade(appRuntime) {
    if (!appRuntime) return null;
    const scheduleAppWork = (kind, work, metadata = {}) => scheduleWork(kind, work, metadata);
    const facade = {
      schema: appRuntime.schema,
      rawSchema: appRuntime.schema,
      facade: 'xtend.maraca.scheduled-app-runtime.v1',
      hostServices: appRuntime.hostServices || hostServiceRegistry,
      createCommandEnvelope: appRuntime.createCommandEnvelope,
      command(commandName, payload = {}, commandOptions = {}) {
        const command = commandName && commandName.schema === 'xtend.rmt.command.v1'
          ? commandName
          : appRuntime.createCommandEnvelope({
              command: commandName,
              payload,
              target: hasOwn(asRecord(commandOptions), 'target') ? commandOptions.target : null
            }, {
              source: {
                kind: commandOptions.sourceKind || 'app-runtime',
                id: commandOptions.sourceId || 'maracaPlanRuntime.appRuntime.command',
                event: commandOptions.event || 'command',
                surfaceId: commandOptions.surfaceId || ''
              },
              lane: commandOptions.lane || 'user-blocking',
              correlationId: commandOptions.correlationId || '',
              runId: commandOptions.runId || ''
            });
        return facade.dispatchCommand(command, commandOptions.metadata || commandOptions);
      },
      refreshSnapshot(commandName = 'xtend.app.applySnapshot', payload = {}, commandOptions = {}) {
        return facade.command(commandName, {
          reason: commandOptions.reason || 'app-runtime-refresh',
          ...(payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : { value: payload })
        }, {
          ...commandOptions,
          lane: commandOptions.lane || 'visible',
          sourceId: commandOptions.sourceId || 'maracaPlanRuntime.appRuntime.refreshSnapshot',
          event: commandOptions.event || 'snapshot-refresh'
        });
      },
      dispatchCommand(commandEnvelope, metadata = {}) {
        const command = commandEnvelope && commandEnvelope.schema === 'xtend.rmt.command.v1'
          ? commandEnvelope
          : appRuntime.createCommandEnvelope(commandEnvelope, metadata);
        return appRuntime.dispatchCommand(command, {
          ...metadata,
          operation: metadata.eventId
            ? `operation:xtend.rmt/event/${metadata.eventId}`
            : metadata.operation || 'operation:xtend.maraca/orchestration/event',
          correlationId: command && command.correlationId || metadata.correlationId || ''
        });
      },
      invokeService(serviceId, payload = {}, context = {}) {
        return scheduleAppWork('action', () => appRuntime.invokeService(serviceId, payload, context), {
          operation: 'operation:xtend.maraca/orchestration/action',
          serviceId,
          correlationId: context.correlationId || context.command && context.command.correlationId || ''
        });
      },
      streamService(serviceId, payload = {}, streamOptions = {}) {
        return scheduleAppWork('action', () => appRuntime.streamService(serviceId, payload, streamOptions), {
          operation: 'operation:xtend.maraca/orchestration/action',
          serviceId,
          correlationId: streamOptions.correlationId || streamOptions.command && streamOptions.command.correlationId || ''
        });
      },
      applyStreamPatch(patchInput, reducerOptions = {}) {
        return dispatchStreamPatch(patchInput, reducerOptions);
      },
      handleStreamPatch(patchInput, reducerOptions = {}) {
        return dispatchStreamPatch(patchInput, reducerOptions);
      },
      getState: () => runtimes && runtimes.state && runtimes.state.modelReader
        ? runtimes.state.modelReader.snapshot().states
        : {},
      listCommands: () => appRuntime.listCommands(),
      listStreamPatches: () => typeof appRuntime.listStreamPatches === 'function' ? appRuntime.listStreamPatches() : [],
      listStreams: () => typeof appRuntime.listStreams === 'function' ? appRuntime.listStreams() : [],
      listStreamPressureRecords: () => typeof appRuntime.listStreamPressureRecords === 'function' ? appRuntime.listStreamPressureRecords() : [],
      listYieldActions: () => typeof appRuntime.listYieldActions === 'function' ? appRuntime.listYieldActions() : [],
      listSchedulerPressureSamples: () => typeof appRuntime.listSchedulerPressureSamples === 'function' ? appRuntime.listSchedulerPressureSamples() : [],
      listDiagnostics: () => typeof appRuntime.listDiagnostics === 'function' ? appRuntime.listDiagnostics() : []
    };
    return Object.freeze(facade);
  }

  async function renderView(metadata = {}) {
    if (phase === 'disposed') throw new Error('Disposed Maraca plan runtimes cannot render.');
    const renderEpoch = shellEpoch;
    let lifecycleLease = nativeLifecycle?.capture();
    urlViewSnapshot = null;
    const performRender = async () => {
      if (nativeLifecycle && !nativeLifecycle.current(lifecycleLease)) return { status: 'superseded' };
      if (nativeLifecycle?.beforeCommit) {
        if (!await nativeLifecycle.beforeCommit(runtimes.state.snapshot(), metadata)) return {status:'superseded'};
        lifecycleLease = nativeLifecycle.capture();
      }
      let stateSnapshot = runtimes.state.snapshot();
      await retireAbsentXTensions(stateSnapshot);
      if (phase === 'disposed') throw runtimeDisposedError();
      if (nativeLifecycle) {
        if (!nativeLifecycle.current(lifecycleLease)) return { status: 'superseded' };
        stateSnapshot = runtimes.state.snapshot();
        if (!nativeLifecycle.synchronize(stateSnapshot)) return { status: 'superseded' };
      }
      materializeSurfaces(stateSnapshot, metadata);
      const report = fullRender(
        { operation: metadata.operation || 'maraca.render', ...metadata },
        stateSnapshot
      );
      recordDomCommit(report, {
        ...metadata,
        stateCommit: metadata.stateCommit === true,
        operation: metadata.operation || 'maraca.render'
      });
      reconcileEvents(report);
      await mountPresentXTensions();
      await hydrate(null, {
        operation: metadata.operation || 'maraca.render',
        correlationId: metadata.correlationId || ''
      });
      if (xtensionRegistry) await xtensionRegistry.flush();
      markURLView(phase !== 'disposed' && renderEpoch === shellEpoch);
      return immutableClone(lastCommit, {});
    };
    return phase === 'ready'
      ? scheduleWork('render', performRender, {
          operation: metadata.operation || 'maraca.render',
          action: metadata.action || '',
          correlationId: metadata.correlationId || ''
        })
      : performRender();
  }

  function render(metadata = {}) {
    recordLegacyAdapter('render');
    return dispatchCommand({
      schema: 'xtend.rmt.command.v1',
      command: SYSTEM_REFRESH_COMMAND,
      metadata: {
        ...asRecord(metadata),
        operation: asRecord(metadata).operation || 'maraca.render'
      }
    });
  }

  function refresh(metadata = {}) {
    recordLegacyAdapter('refresh');
    return dispatchCommand({
      schema: 'xtend.rmt.command.v1',
      command: SYSTEM_REFRESH_COMMAND,
      metadata: {
        ...asRecord(metadata),
        operation: asRecord(metadata).operation || 'maraca.refresh'
      }
    });
  }

  function requireModelRuntime(operation) {
    const state = runtimes && runtimes.state;
    if (!state) throw new Error(`${operation} requires a booted Maraca plan runtime.`);
    return state;
  }

  function modelSnapshot() {
    const state = runtimes && runtimes.state;
    const reader = state && (state.modelReader || state.model);
    return immutableClone(
      reader && typeof reader.snapshot === 'function'
        ? reader.snapshot()
        : state && typeof state.snapshot === 'function'
          ? state.snapshot()
          : null,
      null
    );
  }

  function notifyModelSubscribers(event = null) {
    if (!modelSubscriptions.size) return;
    const safeEvent = immutableClone(event || {
      schema: 'xtend.epic18.rmt-state-change.v1',
      pending: false,
      previous: null,
      next: modelSnapshot(),
      patchPlan: null,
      metadata: {}
    }, {});
    modelSubscriptions.forEach((listener) => {
      try { listener(safeEvent); } catch (_) {}
    });
  }

  const modelReader = Object.freeze({
    schema: 'xtend.rmt.model-reader.v1',
    getState(id) {
      const state = requireModelRuntime('model.getState()');
      const reader = state.modelReader || state.model || state;
      const value = reader.getState(id);
      return immutableClone(value, null);
    },
    select(id, params = {}) {
      const state = requireModelRuntime('model.select()');
      const reader = state.modelReader || state.model || state;
      return immutableClone(reader.select(id, immutableClone(params, {})), null);
    },
    getSelectorValues() {
      const state = requireModelRuntime('model.getSelectorValues()');
      const reader = state.modelReader || state.model || state;
      return immutableClone(reader.getSelectorValues(), {});
    },
    getDerivedValues() {
      const state = requireModelRuntime('model.getDerivedValues()');
      const reader = state.modelReader || state.model || state;
      return immutableClone(reader.getDerivedValues(), {});
    },
    snapshot: modelSnapshot,
    subscribe(listener) {
      if (typeof listener !== 'function') return () => {};
      modelSubscriptions.add(listener);
      return () => { modelSubscriptions.delete(listener); };
    }
  });

  const legacyActionRuntime = Object.freeze({
    schema: 'xtend.maraca.action-runtime-compat.v1',
    runAction(id, input = {}, metadata = {}) {
      return dispatchCommand(id, input, metadata);
    }
  });

  async function boot() {
    if (phase === 'ready') return snapshot();
    if (phase === 'booting') return bootPromise;
    if (phase === 'disposed') throw new Error('Disposed Maraca plan runtimes cannot be booted again.');
    phase = 'booting';
    generation += 1;
    const bootGeneration = generation;
    const assertCurrentBoot = () => {
      if (phase === 'disposed' || generation !== bootGeneration) throw runtimeDisposedError();
    };
    const pendingBoot = (async () => {
      let viewProjectionValidated = false;
      if (strict && !viewProjectionPort) {
        const error = new Error('Strict Maraca requires an injected Maraca View Projection Port.');
        error.code = 'xtend.maraca.mvc.view-projection-port-missing';
        throw error;
      }
      if (viewProjectionPort) {
        validateViewProjectionPort(viewProjectionPort);
        viewProjectionValidated = true;
      }
      const api = await resolveModules();
      if (isManaged) nativeEventConditionEvaluator = api.events?.evaluateRmtEventCondition;
      assertCurrentBoot();
      const viewProjectionFactory = runtimeFactory(
        api.viewProjection || api.view || api.hostView,
        'createRmtMaracaViewProjectionAdapter'
      );
      if (!viewProjectionPort) {
        if (!viewProjectionFactory) {
          const error = new Error('Maraca compatibility mode could not construct the canonical View Projection Port.');
          error.code = 'xtend.maraca.mvc.view-projection-port-missing';
          throw error;
        }
        viewProjectionPort = viewProjectionFactory({
          root,
          documentTarget: options.documentTarget || null,
          windowTarget: options.windowTarget || null,
          publishDiagnostic(diagnostic) {
            recordDiagnostic(
              diagnostic && diagnostic.code || 'xtend.maraca.mvc.view-projection-adapter',
              diagnostic && diagnostic.severity || 'info',
              diagnostic && diagnostic.message || 'Maraca View Projection Adapter diagnostic.',
              asRecord(diagnostic && diagnostic.details)
            );
          }
        });
        ownsViewProjectionPort = true;
        recordDiagnostic(
          'xtend.maraca.mvc.view-projection-port-compatibility',
          'info',
          'Compatibility mode composed the canonical Maraca View Projection Port. Inject it from the composition root for strict operation.',
          { removal: '0.7.0' },
          true
        );
      } else {
        ownsViewProjectionPort = options.ownsViewProjectionPort === true;
      }
      if (!viewProjectionValidated) validateViewProjectionPort(viewProjectionPort);
      runtimes = { viewProjectionPort };
      await ensureComponents();
      assertCurrentBoot();
      const rendererFactory = runtimeFactory(api.renderer, 'createRmtDomDescriptorRenderer');
      const stateFactory = runtimeFactory(api.state, 'createRmtStateSelectorRuntime');
      const stateProjectionFactory = options.createStateProjectionPort
        || runtimeFactory(api.stateProjection, 'createRmtStateHostAdapter');
      if (strict && options.stateProjectionTarget && typeof options.stateProjectionTarget.batchUpdate !== 'function') {
        const error = new Error('Strict Maraca requires batchUpdate() for atomic Model projection.');
        error.code = 'rmt.state.projection-batch-required';
        throw error;
      }
      if (strict && options.surfaceStateProjection) {
        const error = new Error('Strict Maraca forbids a Surface-owned State projection; RMT Model is the sole application-state authority.');
        error.code = 'xtend.maraca.mvc.surface-state-writer-forbidden';
        throw error;
      }
      if (!stateFactory || (!options.domRenderer && !rendererFactory)) {
        throw new Error('The plan requires the official RMT state and DOM descriptor runtimes.');
      }
      const trustedDomRenderer = options.trustedDomRenderer || options.trustedDom;
      if (!options.trustedDomRenderer && options.trustedDom) {
        recordDiagnostic(
          'rmt.dom.trusted-dom.legacy-option',
          'info',
          'trustedDom is deprecated; use trustedDomRenderer.',
          {},
          true
        );
      }
      const renderer = options.domRenderer || rendererFactory({
          documentTarget: viewDocumentTarget(),
          componentRegistry: rendererComponentRegistry(),
          trustedDomRenderer,
          trustedDom: options.trustedDom,
          diagnostics
        });
      runtimes = { viewProjectionPort, renderer };
      adaptersDisposed = false;
      if (strict && (!renderer || typeof renderer.commit !== 'function' || typeof renderer.dispose !== 'function')) {
        const error = new Error('Strict Maraca requires createRmtDomDescriptorRenderer().commit() and dispose().');
        error.code = 'rmt.dom.renderer-contract-incomplete';
        throw error;
      }
      if (!strict && renderer && typeof renderer.dispose !== 'function') {
        recordDiagnostic(
          'rmt.dom.renderer-dispose-missing',
          'warning',
          'The shared DOM renderer has no dispose() API; owned-root cleanup may require the compatibility facade.',
          {},
          true
        );
      }
      if (isNative) {
        const initialPreview = stateFactory({ states: artifact.state.states, selectors: artifact.state.selectors,
          derive: artifact.state.derive || artifact.state.derived || [], reducers: artifact.state.reducers,
          initialState: normalizedInitialState, stateProjectionPort: null, strict: false });
        try {
          const previewSnapshot = initialPreview.modelReader.snapshot();
          if (nativeLifecycle) presentXTensionEntries(previewSnapshot);
          materializeNativeDescriptor(previewSnapshot);
        }
        finally { initialPreview.dispose?.(); }
      }
      const state = stateFactory({
        stateProjectionWriteHistoryLimit: options.stateProjectionWriteHistoryLimit,
        stateProjectionReadHistoryLimit: options.stateProjectionReadHistoryLimit,
        states: asRecord(artifact.state).states || [],
        selectors: asRecord(artifact.state).selectors || [],
        derive: asRecord(artifact.state).derive || asRecord(artifact.state).derived || [],
        reducers: asRecord(artifact.state).reducers || [],
        initialState: normalizedInitialState,
        domRenderer: renderer,
        documentTarget: viewDocumentTarget(),
        strict,
        stateProjectionPort: options.stateProjectionPort || null,
        createStateProjectionPort: stateProjectionFactory,
        stateProjectionTarget: options.stateProjectionTarget || null
      });
      if (strict && (
        !state
        || !state.modelReader
        || typeof state.modelReader.getState !== 'function'
        || typeof state.modelReader.select !== 'function'
        || typeof state.modelReader.snapshot !== 'function'
        || typeof state.modelReader.subscribe !== 'function'
        || !state.modelCommandPort
        || typeof state.modelCommandPort.apply !== 'function'
      )) {
        const error = new Error('Strict Maraca requires the complete read-only Model and Model command ports.');
        error.code = 'xtend.maraca.mvc.model-ports-incomplete';
        throw error;
      }
      const kernel = createKernel(api.kernel, api.kernelRuntime || api.kernelApi);
      runtimes = { ...runtimes, state, kernel };
      if (composed || isNative) {
        const native = kernel?.core?.rmt, scheduler = kernel?.scheduler;
        if (!native || native.getScheduler?.() !== scheduler || scheduler?.schema !== 'xtend.rmt.kernel-scheduler.v1' || typeof native.mountRoot !== 'function' || typeof native.disposeRoot !== 'function' || typeof native.listRoots !== 'function') throw new TypeError('Automatic XTensions require the actual orchestration controller Core and native scheduler.');
        let rootId; do { rootId = 'maraca.xtensions.' + (++xtensionRootSequence); } while (native.listRoots().some(entry => entry.id === rootId));
        native.mountRoot(rootId, root); xtensionRoot = { kernel: native, rootId };
      }
      const actionFactory = runtimeFactory(api.action, 'createRmtActionEffectRuntime');
      const resourceFactory = runtimeFactory(api.action, 'createRmtResourceManager');
      const appFactory = runtimeFactory(api.app, 'createRmtAppRuntime');
      const hostServiceFactory = runtimeFactory(api.app, 'createRmtHostServiceRegistry');
      const animationFactory = runtimeFactory(api.animation, 'createRmtAnimationEngineRuntime');
      const transitionFactory = runtimeFactory(api.transitions, 'createRmtSurfaceTransitionRuntime');
      const validationEvaluatorFactory = runtimeFactory(api.validation, 'createRmtFormValidationEvaluator');
      const validationViewProjectorFactory = runtimeFactory(api.validation, 'createRmtFormValidationViewProjector');
      const validationFactory = runtimeFactory(api.validation, 'createRmtFormValidationRuntime');
      const eventFactory = runtimeFactory(api.events, 'createRmtEventRoutingRuntime');
      const surfaceFactory = runtimeFactory(api.surfaces || api.surface, 'createRmtSurfaceResourceGraphRuntime');
      const surfaceControllerFactory = runtimeFactory(api.surfaceController, 'createSurfaceController');
      const presentationEffectFactory = runtimeFactory(api.presentation, 'createRmtPresentationEffectAdapter');
      const resourceManager = options.resourceManager || (resourceFactory ? resourceFactory({
        resources: artifact.resources || [],
        resourceAdapters: options.resourceAdapters || {}
      }) : null);
      ownsResourceManager = Boolean(!options.resourceManager && resourceManager);
      if (!hostServiceRegistry && hostServiceFactory) {
        hostServiceRegistry = hostServiceFactory({
          services: artifact.hostServices || artifact.services || [],
          adapters: options.hostServiceAdapters || options.serviceAdapters || {},
          diagnosticsHub: options.diagnosticsHub
        });
        ownsHostServiceRegistry = true;
      }
      const actionModelReaderPort = createActionModelReaderPort(state);
      const action = actionFactory ? actionFactory({
        ...(typedProfile ? { inputContract: artifact.actions.inputContract } : {}),
        historyLimit: options.actionHistoryLimit,
        diagnosticLimit: options.diagnosticLimit,
        resultDiagnostics: options.actionResultDiagnostics,
        actions: asRecord(artifact.actions).actions || [],
        dataSources: asRecord(artifact.actions).dataSources || [],
        effects: asRecord(artifact.actions).effects || [],
        resources: artifact.resources || [],
        stateRuntime: actionModelReaderPort,
        resourceManager,
        hostServiceRegistry,
        dataSourceAdapters,
        feedbackAdapter: options.feedbackAdapter,
        navigationAdapter: { navigate(value, context) {
          if (!context.isPresentationCurrent || context.isPresentationCurrent()) return options.navigationAdapter?.navigate(value, context);
          return { status: 'superseded' };
        } },
        focusAdapter: { focus(value, context) {
          if (!context.isPresentationCurrent || context.isPresentationCurrent()) return options.focusAdapter?.focus(value, context);
          return { status: 'superseded' };
        } },
        componentCommandAdapter: options.componentCommandAdapter,
        effectAdapter: options.effectAdapter,
        deferCustomEffects: true,
        planningOnly: true,
        domRenderer: renderer
      }) : null;
      if (typedProfile) {
        actionInputValidationPort = action?.inputValidationPort;
        if (action?.schema !== 'xtend.epic18.rmt-action-effect-runtime.v2' || actionInputValidationPort?.schema !== 'xtend.rmt.action-input-port.v1'
            || typeof actionInputValidationPort.validate !== 'function') throw new TypeError('RMTX 4 requires the validating Action runtime capability.');
        if (isNative) {
          const actionPort = actionInputValidationPort;
          actionInputValidationPort = Object.freeze({ ...actionPort,
            validate(actionId, payload) {
              checkNativeData(payload);
              return actionPort.validate(actionId, payload);
            }
          });
        }
      }
      const animation = animationFactory && asRecord(plan.transitions).enabled ? animationFactory({
        animationPlan: asRecord(plan.transitions).artifact && (
          asRecord(plan.transitions).artifact.animationEngine || asRecord(plan.transitions).artifact
        ),
        xUtils: options.xUtils,
        motionPolicy: options.motionPolicy,
        windowTarget: options.windowTarget || null,
        diagnostics: asRecord(plan.transitions).diagnostics || [],
        strict: asRecord(plan.transitions).strict === true,
        domRenderer: renderer,
        publishDiagnostic: (diagnostic) => recordDiagnostic(
          diagnostic && diagnostic.code || 'maraca.plan-runtime.animation',
          diagnostic && diagnostic.severity || 'info',
          diagnostic && diagnostic.message || 'Animation runtime diagnostic.',
          diagnostic
        )
      }) : null;
      const transitions = transitionFactory && asRecord(plan.transitions).enabled ? transitionFactory({
        transitionPlan: asRecord(plan.transitions).artifact,
        animationEngine: animation,
        root,
        kernelController: kernel,
        xUtils: options.xUtils,
        motionPolicy: options.motionPolicy,
        transitionStatePort,
        windowTarget: options.windowTarget || null,
        diagnostics: asRecord(plan.transitions).diagnostics || [],
        strict: asRecord(plan.transitions).strict === true,
        domRenderer: renderer
      }) : null;
      const validationEnabled = asRecord(plan.validation).enabled === true;
      const splitValidationAvailable = Boolean(validationEvaluatorFactory && validationViewProjectorFactory);
      if (validationEnabled && strict && !splitValidationAvailable) {
        const error = new Error('Strict Maraca validation requires separate evaluator and View projector ports.');
        error.code = 'xtend.maraca.mvc.validation-ports-missing';
        throw error;
      }
      const validationEvaluator = validationEnabled && splitValidationAvailable
        ? validationEvaluatorFactory({
            validationPlan: asRecord(plan.validation).artifact,
            modelReader: state.modelReader || state.model
          })
        : null;
      const validationViewProjector = validationEnabled && splitValidationAvailable
        ? validationViewProjectorFactory({
            root,
            domRenderer: renderer,
            strict: asRecord(plan.validation).strict === true || strict,
            resolveTarget(target) { return viewProjectionPort.resolveTarget(target); }
          })
        : null;
      const validation = validationEnabled && !strict && !splitValidationAvailable && validationFactory ? validationFactory({
          validationPlan: asRecord(plan.validation).artifact,
          stateRuntime: state,
          root,
          windowTarget: options.windowTarget || null,
          diagnostics: asRecord(plan.validation).diagnostics || [],
          strict: asRecord(plan.validation).strict === true || strict,
          domRenderer: renderer
        }) : null;
      if (validationEnabled && strict && (
        !validationEvaluator
        || !validationViewProjector
        || typeof validationViewProjector.prepare !== 'function'
        || typeof validationViewProjector.finalize !== 'function'
      )) {
        const error = new Error('Strict Maraca validation requires the evaluator and View projector ports.');
        error.code = 'xtend.maraca.mvc.validation-ports-missing';
        throw error;
      }
      const actionFacade = Object.freeze({
        ...(action || {}),
        runAction: (id, input, actionMetadata) => dispatchCommand(id, input, actionMetadata),
        cancelAction: (id) => action && action.cancelAction ? action.cancelAction(id) : { status: 'cancelled', action: id }
      });
      const app = appFactory ? appFactory({
        historyLimit: options.commandHistoryLimit,
        diagnosticLimit: options.diagnosticLimit,
        actionRuntime: actionFacade,
        hostServices: hostServiceRegistry,
        managedModel: true,
        managedController: true,
        modelReader: state.modelReader || state.model,
        dispatchStreamPatch,
        fabric: options.fabric || null,
        kernelRuntime: options.kernelRuntime,
        kernelOrchestrationController: kernel,
        streamLifecycleActions: normalizedStreamLifecycleActions
      }) : null;
      const appFacade = createScheduledAppFacade(app);
      const dispatchEventCommand = (commandEnvelope, eventMetadata = {}) => {
        if (appFacade && typeof appFacade.dispatchCommand === 'function') {
          return appFacade.dispatchCommand(commandEnvelope, eventMetadata);
        }
        const envelope = asRecord(commandEnvelope);
        return dispatchCommand(
          envelope.command || envelope.id || envelope.action,
          clone(envelope.payload, {}),
          {
            ...eventMetadata,
            commandEnvelope: clone(envelope, {}),
            correlationId: envelope.correlationId || eventMetadata.correlationId || ''
          }
        );
      };
      const eventActionFacade = Object.freeze({
        ...actionFacade,
        dispatchCommand: dispatchEventCommand,
        runAction: (id, input, eventMetadata = {}) => dispatchCommand(id, input, eventMetadata)
      });
      const events = eventFactory ? (nativeLifecycle ? nativeLifecycle.wrapEvents.bind(null, eventFactory) : eventFactory)({
        ...(typedProfile ? { inputContract: artifact.actions.inputContract, inputValidationPort: actionInputValidationPort } : {}),
        events: artifact.events || [],
        modelReader: state.modelReader || state.model,
        commandBus: eventActionFacade,
        actionRuntime: eventActionFacade,
        root,
        domRenderer: renderer,
        targetResolver: typeof options.targetResolver === 'function'
          ? options.targetResolver
          : (binding, rootTarget) => viewProjectionPort.resolveBindingTarget(binding, rootTarget)
      }) : null;
      if (typedProfile && requiresEventRouter && events?.schema !== 'xtend.epic18.rmt-event-routing-runtime.v3') throw new TypeError('RMTX 4 requires the validating native Event runtime capability.');
      const surfaceController = options.surfaceController || (surfaceControllerFactory ? surfaceControllerFactory({
        managerId: options.surfaceControllerId || 'xtend.maraca.surface-controller',
        stateProjection: strict ? null : options.surfaceStateProjection,
        strict,
        fabric: options.fabric || null
      }) : null);
      ownsSurfaceController = Boolean(!options.surfaceController && surfaceController);
      if (strict && requiresSurfaceLifecycle && !surfaceController) {
        const error = new Error('Strict Maraca requires the Surface Controller lifecycle port.');
        error.code = 'xtend.maraca.mvc.surface-controller-missing';
        throw error;
      }
      const graphFactory = nativeLifecycle?.wrapSurfaceFactory?.(surfaceFactory) || surfaceFactory;
      const surfaceGraph = graphFactory ? graphFactory({
        diagnosticLimit: options.diagnosticLimit,
        surfaces: surfaces.map(surface => ({ ...surface, initialState: surface.initialState || (surfaceHidden(state.snapshot(), surface) === true ? 'closed' : 'open') })),
        getSurfaceBoundary,
        portals: asArray(artifact.portals).length ? artifact.portals : asArray(plan.portals),
        overlays: asArray(artifact.overlays).length ? artifact.overlays : asArray(plan.overlays),
        resourceManager: resourceManager || action && action.resourceManager || null,
        eventRuntime: events,
        domRenderer: renderer,
        documentTarget: viewDocumentTarget(),
        diagnosticsHub: options.diagnosticsHub,
        diagnosticChannel: options.diagnosticChannel,
        surfaceController,
        managerId: surfaceController && surfaceController.managerId
          || options.surfaceControllerId
          || 'xtend.maraca.surface-controller',
        strict
      }) : null;
      const injectedPresentationEffectPort = options.presentationEffectPort || options.presentationAdapter || null;
      let presentationEffectPort = injectedPresentationEffectPort;
      if (!presentationEffectPort && presentationEffectFactory) {
        presentationEffectPort = presentationEffectFactory({
          root,
          modelReader: state.modelReader || state.model || state,
          domRenderer: renderer,
          componentRegistry: options.componentRegistry,
          transitionRuntime: transitions,
          surfaceRuntime: surfaceGraph,
          surfaceLifecyclePort: surfaceController,
          componentCommandPort: options.invokeComponentCommand,
          customEffectAdapter: options.effectAdapter,
          resolveSurface: surfaceElement,
          refreshSurfaceIndex: reindexSurfaces,
          readProjectedVisibility(surfaceId, nextHidden) {
            const normalizedSurfaceId = String(surfaceId || '');
            if (projectedSurfaceVisibility.has(normalizedSurfaceId)) {
              return projectedSurfaceVisibility.get(normalizedSurfaceId);
            }
            const surface = surfaceById.get(normalizedSurfaceId);
            const stateSnapshot = typeof state.snapshot === 'function' ? state.snapshot() : null;
            const modelHidden = surface && stateSnapshot ? surfaceHidden(stateSnapshot, surface) : null;
            return modelHidden === null ? !nextHidden : modelHidden;
          },
          writeProjectedVisibility(surfaceId, nextHidden) {
            projectedSurfaceVisibility.set(String(surfaceId || ''), nextHidden === true);
          },
          captureDisposer,
          publishDiagnostic(diagnostic) {
            const details = asRecord(diagnostic && diagnostic.details);
            recordDiagnostic(
              diagnostic && diagnostic.code || 'xtend.maraca.mvc.presentation-adapter',
              diagnostic && diagnostic.severity || 'info',
              diagnostic && diagnostic.message || 'Presentation adapter diagnostic.',
              details
            );
          },
          windowTarget: options.windowTarget || null,
          strict
        });
        ownsPresentationEffectPort = Boolean(presentationEffectPort);
      }
      if (!presentationEffectPort && !strict && (options.effectAdapter || options.invokeComponentCommand)) {
        recordDiagnostic(
          'xtend.maraca.mvc.presentation-port-compatibility',
          'warning',
          'Compatibility mode wrapped legacy effect hooks in a PresentationEffectPort. Load the canonical presentation adapter instead.',
          { removal: '0.7.0' },
          true
        );
        presentationEffectPort = Object.freeze({
          schema: 'xtend.maraca.presentation-effect-port-compat.v1',
          async invoke(effect, effectContext) {
            let result;
            if (options.effectAdapter && typeof options.effectAdapter.invoke === 'function') {
              result = await options.effectAdapter.invoke(effect, effectContext);
            } else if (typeof options.effectAdapter === 'function') {
              result = await options.effectAdapter(effect, effectContext);
            }
            if (typeof result !== 'undefined') return result;
            if (effect && effect.componentCommand && typeof options.invokeComponentCommand === 'function') {
              return options.invokeComponentCommand(effect.componentCommand, immutableClone({
                schema: 'xtend.maraca.component-command-context.v1',
                phase: effectContext && effectContext.phase || 'after-render',
                action: effectContext && effectContext.action || '',
                metadata: effectContext && effectContext.metadata || {}
              }, {}));
            }
            return undefined;
          }
        });
      }
      if (presentationEffectPort && typeof presentationEffectPort.invoke !== 'function') {
        const error = new TypeError('The injected PresentationEffectPort must expose invoke(effect, context).');
        error.code = 'xtend.maraca.mvc.presentation-port-invalid';
        throw error;
      }
      if (!presentationEffectPort) {
        const diagnostic = recordDiagnostic(
          'xtend.maraca.mvc.presentation-port-missing',
          strict ? 'error' : 'warning',
          'The Maraca composition root could not construct a PresentationEffectPort.',
          {},
          true
        );
        if (strict) {
          const error = new Error(diagnostic.message);
          error.code = diagnostic.code;
          error.diagnostic = diagnostic;
          throw error;
        }
      }
      if (strict && requiresActionController && (!action || typeof action.runAction !== 'function')) {
        const error = new Error('Strict Maraca plans with actions require the Action command port.');
        error.code = 'xtend.maraca.mvc.action-command-port-missing';
        throw error;
      }
      if (strict && requiresActionController && (!app || typeof app.dispatchCommand !== 'function')) {
        const error = new Error('Strict Maraca plans with actions require the Application Controller port.');
        error.code = 'xtend.maraca.mvc.application-controller-port-missing';
        throw error;
      }
      if (strict && requiresEventRouter && (
        !events
        || typeof events.reconcile !== 'function'
        || typeof events.dispose !== 'function'
      )) {
        const error = new Error('Strict Maraca plans with application events require the Event Router port.');
        error.code = 'xtend.maraca.mvc.event-router-port-missing';
        throw error;
      }
      if (strict && requiresSurfaceLifecycle && (
        !surfaceController
        || typeof surfaceController.apply !== 'function'
        || typeof surfaceController.readSnapshot !== 'function'
        || typeof surfaceController.subscribe !== 'function'
        || typeof surfaceController.dispose !== 'function'
      )) {
        const error = new Error('Strict Maraca plans with surfaces require the complete Surface Controller lifecycle port.');
        error.code = 'xtend.maraca.mvc.surface-controller-port-incomplete';
        throw error;
      }
      if (strict && requiresSurfaceLifecycle && (
        !surfaceGraph
        || typeof surfaceGraph.materialize !== 'function'
        || typeof surfaceGraph.dispose !== 'function'
      )) {
        const error = new Error('Strict Maraca plans with surfaces require the Surface projection port.');
        error.code = 'xtend.maraca.mvc.surface-projection-port-missing';
        throw error;
      }
      if (strict && transitionsEnabled && !animation) {
        const error = new Error('Strict Maraca transition plans require the Animation adapter port.');
        error.code = 'xtend.maraca.mvc.animation-port-missing';
        throw error;
      }
      if (strict && transitionsEnabled && (
        !transitions
        || typeof transitions.findTransition !== 'function'
        || typeof transitions.applyVisibilityPatch !== 'function'
      )) {
        const error = new Error('Strict Maraca transition plans require the Transition Controller port.');
        error.code = 'xtend.maraca.mvc.transition-port-missing';
        throw error;
      }
      runtimes = {
        state,
        modelPlanningFactory: stateFactory,
        applyReducerRecipe: runtimeFactory(api.app, 'applyRmtReducerRecipe'),
        kernel,
        action,
        actionFacade,
        actionModelReaderPort,
        app,
        appFacade,
        hostServiceRegistry,
        resourceManager,
        animation,
        transitions,
        validationEvaluator,
        validationViewProjector,
        validation,
        events,
        surfaceController,
        surfaceGraph,
        presentationEffectPort,
        renderer
      };
      if (state && typeof state.subscribe === 'function') {
        const unsubscribe = state.subscribe((event) => {
          if (activeStateBuffer) {
            activeStateBuffer.events.push(event);
            return;
          }
          publish('state', { event });
          notifyModelSubscribers(event);
        });
        if (typeof unsubscribe === 'function') disposers.add(unsubscribe);
      }
      if (surfaceController && typeof surfaceController.subscribe === 'function') {
        const unsubscribe = surfaceController.subscribe((surfaceSnapshot) => {
          // Subscriber snapshots may omit tombstones for ordinary consumers.
          // Presentation lifetimes must read the complete authority instead.
          syncSurfaceBoundaries(readSurfaceLifecycleSnapshot(surfaceSnapshot));
          projectSurfaceLifecycle();
          if (nativeLifecycle && phase === 'ready') reconcileEvents(null);
          nativeLifecycle?.authorityChanged?.();
          publish('surface-controller', { snapshot: surfaceSnapshot });
        });
        if (typeof unsubscribe === 'function') disposers.add(unsubscribe);
      }
      if (isOrchestrated) initializeXTensions();
      const initialStateSnapshot = state.snapshot();
      ssrSession?.confirmRestored(initialStateSnapshot);
      const materializeInitialSurfaces = () => materializeSurfaces(initialStateSnapshot, {
        operation: options.adoptExisting === true
          ? 'maraca.boot.adopt-existing.surface-materialize'
          : 'maraca.boot.surface-materialize'
      });
      if (isNative && options.adoptExisting === true && nativeLifecycle?.beforeCommit) {
        await scheduleWork('render', async () => {
          assertCurrentBoot();
          if (!await nativeLifecycle.beforeCommit(initialStateSnapshot, {operation:'maraca.ssr.adoption.prepare'})) throw new Error('SSR native authority was superseded.');
        }, {operation:'maraca.ssr.adoption.prepare',lane:'visible'});
      }
      if (!isNative || options.adoptExisting === true) materializeInitialSurfaces();
      let initialCommit;
      if (options.adoptExisting === true) {
        if (isNative && rmtxSSR) {
          if (typeof renderer.adoptChildren !== 'function') throw new TypeError('Native adoption requires the official renderer adoption capability.');
          const descriptor = descriptorForCommit(artifact.render.root, null, initialStateSnapshot);
          await scheduleWork('render', () => renderer.adoptChildren({schema:'xtend.rmt.dom-adoption.v1',target:root,descriptors:[descriptor],context:createRenderContext({operation:'maraca.ssr.native-adopt'},initialStateSnapshot),ownership}), {operation:'maraca.ssr.native-adopt',lane:'visible'});
        }
        reindexSurfaces();
        const adoptedNodes = viewChildNodes(root);
        initialCommit = {
          schema: DOM_COMMIT_SCHEMA,
          operation: 'reconcile-children',
          target: root,
          nodes: adoptedNodes,
          nodeCount: adoptedNodes.length,
          changed: false,
          structural: false,
          diagnostics: [],
          metadata: { operation: 'maraca.boot.adopt-existing' }
        };
      } else {
        initialCommit = isNative ? await scheduleWork('render', async () => {
          assertCurrentBoot();
          if (nativeLifecycle?.beforeCommit && !await nativeLifecycle.beforeCommit(state.snapshot(), {operation:'maraca.boot'})) throw new Error('Source7 boot authority was superseded.');
          assertCurrentBoot(); materializeInitialSurfaces();
          return fullRender({ operation: 'maraca.boot' }, isLifecycle ? state.snapshot() : initialStateSnapshot);
        }, { operation: 'maraca.native-view.boot', lane: 'visible' })
          : fullRender({ operation: 'maraca.boot' }, initialStateSnapshot);
        recordDomCommit(initialCommit, { stateCommit: false, operation: 'maraca.boot' });
      }
      lastCommitReport = initialCommit;
      if (options.adoptExisting === true
        && runtimes.transitions
        && typeof runtimes.transitions.adoptVisibility === 'function') {
        surfaces.forEach((surface) => {
          const surfaceId = String(surface && surface.id || '');
          const element = surfaceElement(surfaceId);
          if (!surfaceId || !element) return;
          const adoption = runtimes.transitions.adoptVisibility({ surface: surfaceId, element });
          if (adoption && typeof adoption.hidden === 'boolean') {
            projectedSurfaceVisibility.set(surfaceId, adoption.hidden);
          }
        });
      }
      await syncOwnedVisibility(initialStateSnapshot, null, {
        operation: options.adoptExisting === true ? 'maraca.boot.adopt-existing.visibility' : 'maraca.boot.visibility',
        phase: 'boot'
      }, initialStateSnapshot, initialCommit);
      assertCurrentBoot();
      reconcileEvents(initialCommit);
      if (bindingArtifact?.bindings.length) {
        initializeXTensions();
        await mountPresentXTensions();
        assertCurrentBoot();
      }
      if (options.hydrateOnBoot !== false) {
        await hydrate(null, { operation: options.adoptExisting === true ? 'maraca.boot.adopt-existing' : 'maraca.boot' });
        assertCurrentBoot();
      }
      phase = 'ready';
      if (ssrSession) await raceDisposed(ssrSession.finish());
      assertCurrentBoot();
      if (rmtxSSR && ssrSession.mode === 'client') { rmtxNativeActivated = true; options.synchronizeNativeComponents?.(); }
      publish('ready');
      return snapshot();
    })().catch((error) => {
      if (phase !== 'disposed' && generation === bootGeneration) {
        phase = 'failed';
        recordDiagnostic('maraca.plan-runtime.boot-failed', 'error', error.message);
        teardownAdapters(false);
      }
      throw error;
    });
    bootPromise = raceDisposed(pendingBoot);
    return bootPromise;
  }

  function snapshot() {
    return immutableClone({
      schema: runtimeSchema,
      ...(nativeLifecycle?.snapshot ? {nativeLifecycle: nativeLifecycle.snapshot()} : {}),
      ...(ssrSession ? { xtensionSSR: ssrSession.getReport() } : {}),
      phase,
      generation,
      renderCount,
      commitCount,
      stateCommitCount,
      lastCommit,
      lastEvent: lastPublishedEvent,
      domWriterSchema: runtimes && runtimes.renderer && runtimes.renderer.schema || null,
      diagnostics,
      state: runtimes && runtimes.state && runtimes.state.snapshot ? runtimes.state.snapshot() : null,
      actions: runtimes && runtimes.action && runtimes.action.listHistory ? runtimes.action.listHistory() : [],
      events: runtimes && runtimes.events && runtimes.events.listRoutes ? runtimes.events.listRoutes() : [],
      appRuntime: runtimes && runtimes.app && runtimes.app.listCommands ? {
        schema: runtimes.appFacade && runtimes.appFacade.schema || runtimes.app.schema,
        rawSchema: runtimes.app.schema,
        facade: runtimes.appFacade && runtimes.appFacade.facade || null,
        capabilities: {
          commandFacade: Boolean(runtimes.appFacade && typeof runtimes.appFacade.command === 'function'),
          streamLifecycle: Boolean(runtimes.appFacade && typeof runtimes.appFacade.handleStreamPatch === 'function'),
          reducerRecipes: Boolean(runtimes.appFacade && typeof runtimes.appFacade.applyRecipe === 'function')
        },
        commands: runtimes.app.listCommands(),
        streamPatches: typeof runtimes.app.listStreamPatches === 'function' ? runtimes.app.listStreamPatches() : [],
        streams: typeof runtimes.app.listStreams === 'function' ? runtimes.app.listStreams() : [],
        streamPressureRecords: typeof runtimes.app.listStreamPressureRecords === 'function' ? runtimes.app.listStreamPressureRecords() : [],
        yieldActions: typeof runtimes.app.listYieldActions === 'function' ? runtimes.app.listYieldActions() : [],
        performanceTelemetry: typeof runtimes.app.getPerformanceTelemetrySnapshot === 'function' ? runtimes.app.getPerformanceTelemetrySnapshot() : null,
        panicRecovery: typeof runtimes.app.getPanicRecoverySnapshot === 'function' ? runtimes.app.getPanicRecoverySnapshot() : null,
        diagnostics: typeof runtimes.app.listDiagnostics === 'function' ? runtimes.app.listDiagnostics() : []
      } : null,
      surfaces: runtimes && runtimes.surfaceGraph && runtimes.surfaceGraph.getSnapshot
        ? runtimes.surfaceGraph.getSnapshot()
        : null,
      surfaceController: runtimes && runtimes.surfaceController && runtimes.surfaceController.readSnapshot
        ? runtimes.surfaceController.readSnapshot()
        : null,
      kernel: runtimes && runtimes.kernel && runtimes.kernel.snapshot ? runtimes.kernel.snapshot() : null,
      validation: Boolean(runtimes && (runtimes.validationEvaluator || runtimes.validation)),
      validationMode: runtimes && runtimes.validationEvaluator ? 'ports' : (runtimes && runtimes.validation ? 'compatibility' : 'disabled'),
      validationSnapshot: runtimes && runtimes.validationEvaluator && runtimes.validationEvaluator.snapshot
        ? runtimes.validationEvaluator.snapshot()
        : (runtimes && runtimes.validation && runtimes.validation.snapshot
            ? runtimes.validation.snapshot()
            : null),
      animationEngine: runtimes && runtimes.animation && runtimes.animation.snapshot
        ? runtimes.animation.snapshot()
        : null,
      transitions: Boolean(runtimes && runtimes.transitions),
      transitionSnapshot: runtimes && runtimes.transitions && runtimes.transitions.snapshot
        ? runtimes.transitions.snapshot()
        : null,
      surfaceGraph: Boolean(runtimes && runtimes.surfaceGraph)
    }, {});
  }

  function teardownAdapters(clearOwnedDom) {
    if (adaptersDisposed) return;
    if (xtensionRegistry && !xtensionsClosed) {
      if (!xtensionDisposal) xtensionDisposal = Promise.all([xtensionRegistry.dispose(), ...xtensionRetirements]).catch((error) => {
        recordDiagnostic('xtend.maraca.xtension.cleanup', 'error', error.message);
      }).then(() => { xtensionsClosed = true; teardownAdapters(clearOwnedDom); });
      return;
    }
    if (nativeLifecycle?.dispose && !nativeControlsClosed) {
      if (!nativeDisposal) nativeDisposal = Promise.resolve(nativeLifecycle.dispose()).catch(error => {
        recordDiagnostic('xtend.maraca.native-control.cleanup', 'error', error.message);
      }).then(() => { nativeControlsClosed = true; teardownAdapters(clearOwnedDom); });
      return;
    }
    adaptersDisposed = true;
    [...pendingScheduledWork].forEach((cancel) => cancel());
    pendingScheduledWork.clear();
    [...disposers].forEach((disposeHandle) => { try { disposeHandle(); } catch (_) {} });
    disposers.clear();
    const adapters = runtimes || {};
    const disposeOrder = ['presentationEffectPort', 'surfaceGraph', 'surfaceController', 'events', 'validationViewProjector', 'validationEvaluator', 'validation', 'transitions', 'animation', 'app', 'action', 'state'];
    disposeOrder.forEach((name) => {
      const adapter = adapters[name];
      if (!adapter) return;
      if (name === 'surfaceController' && !ownsSurfaceController) return;
      if (name === 'presentationEffectPort' && !ownsPresentationEffectPort) return;
      try {
        if (typeof adapter.dispose === 'function') adapter.dispose();
        else if (name === 'events' && typeof adapter.detachAll === 'function') adapter.detachAll();
      } catch (_) {}
    });
    if (ownsResourceManager && adapters.resourceManager
      && typeof adapters.resourceManager.listAcquisitions === 'function'
      && typeof adapters.resourceManager.releaseOwner === 'function') {
      const owners = new Set(adapters.resourceManager.listAcquisitions()
        .map((entry) => entry && entry.owner)
        .filter(Boolean));
      owners.forEach((owner) => {
        try { adapters.resourceManager.releaseOwner(owner); } catch (_) {}
      });
    }
    if (ownsHostServiceRegistry && adapters.hostServiceRegistry
      && typeof adapters.hostServiceRegistry.listSubscriptions === 'function'
      && typeof adapters.hostServiceRegistry.cancel === 'function') {
      adapters.hostServiceRegistry.listSubscriptions().forEach((subscription) => {
        try { adapters.hostServiceRegistry.cancel(subscription.id, 'maraca-plan-runtime-disposed'); } catch (_) {}
      });
    }
    let rendererDisposed = false;
    if (adapters.renderer && typeof adapters.renderer.dispose === 'function') {
      try {
        adapters.renderer.dispose(root, { clearOwnedDom });
        rendererDisposed = true;
      } catch (error) {
        recordDiagnostic(
          'rmt.dom.renderer-dispose-failed',
          'error',
          'The shared DOM renderer failed while disposing the Maraca root.',
          {
            clearOwnedDom,
            error: {
              name: String(error && error.name || 'Error'),
              message: String(error && error.message || error || 'Unknown renderer dispose failure')
            }
          }
        );
      }
    }
    if (!rendererDisposed && clearOwnedDom) {
      recordDiagnostic(
        'rmt.dom.dispose-root-clear-fallback',
        'warning',
        'The compatibility facade cleared owned root DOM because the shared renderer has no usable dispose() API.',
        {},
        true
      );
      try {
        if (!viewProjectionPort || typeof viewProjectionPort.clearOwnedDom !== 'function') {
          const error = new Error('The Maraca View Projection Port cannot clear owned DOM.');
          error.code = 'xtend.maraca.mvc.view-projection-port-invalid';
          throw error;
        }
        viewProjectionPort.clearOwnedDom();
      } catch (error) {
        recordDiagnostic(
          'rmt.dom.root-clear-failed',
          'error',
          'The Maraca compatibility facade failed to clear owned root DOM.',
          {
            clearOwnedDom: true,
            error: {
              name: String(error && error.name || 'Error'),
              message: String(error && error.message || error || 'Unknown root clear failure')
            }
          }
        );
      }
    }
    if (xtensionRoot) { const owned = xtensionRoot; xtensionRoot = null; try { owned.kernel.disposeRoot(owned.rootId, { removeState: true }); } catch (_) {} }
    if (ownsKernel && adapters.kernel && typeof adapters.kernel.dispose === 'function') {
      try { adapters.kernel.dispose(); } catch (_) {}
    }
    if (viewProjectionPort && typeof viewProjectionPort.resetSurfaceIndex === 'function') {
      try { viewProjectionPort.resetSurfaceIndex(); } catch (_) {}
    }
    if (ownsViewProjectionPort && viewProjectionPort && typeof viewProjectionPort.dispose === 'function') {
      try { viewProjectionPort.dispose(); } catch (_) {}
    }
    projectedSurfaceVisibility.clear();
    revealedValidationFields.clear();
    ownsSurfaceController = false;
    ownsPresentationEffectPort = false;
    ownsViewProjectionPort = false;
  }

  function dispose() {
    if (phase === 'disposed') return false;
    phase = 'disposed';
    nativeOwnedIO?.dispose();
    ssrSession?.dispose();
    urlState?.dispose();
    urlViewSnapshot = null;
    generation += 1;
    presentationBoundary.dispose();
    for (const owned of nativeOwnerBoundaries.values()) owned.boundary.dispose();
    nativeOwnerBoundaries.clear();
    fastPass.dispose();
    surfaceBoundaries.clear();
    surfaceTargets.clear();
    surfaceLifetimes.clear();
    currentSurfaceLifecycleSnapshot = null;
    xtensionOwnerSurfaces.clear();
    shellClosedSurfaces.clear();
    if (resolveDisposed) {
      resolveDisposed(runtimeDisposedError());
      resolveDisposed = null;
    }
    teardownAdapters(options.clearOwnedDom !== false);
    subscriptions.clear();
    eventSubscriptions.clear();
    publications.length = 0;
    modelSubscriptions.clear();
    return true;
  }

  const runtime = Object.freeze({
    schema: runtimeSchema,
    boot,
    dispatchCommand,
    restoreURLState,
    publishURLState,
    ...(ssrSession ? { captureXTensionSSR: () => ssrSession.capture(modelReader.snapshot()) } : {}),
    getXTensionBindings: () => Object.freeze([...boundXTensions]),
    async whenXTensionsIdle() {
      let pending;
      do {
        pending = commandQueue;
        // A self-removing intent loses its registry lifetime before its View commit
        // completes. The runtime still owns that command's completion boundary.
        await pending;
        if (xtensionDisposal) await xtensionDisposal;
        else await Promise.all([...xtensionRetirements, ...boundXTensions.map(({ instance }) => instance.whenIdle())]);
        if (nativeDisposal) await nativeDisposal;
      } while (pending !== commandQueue || xtensionRetirements.size);
    },
    dispatchFastPass,
    getSurfaceBoundary,
    dispatchStreamPatch,
    render,
    refresh,
    snapshot,
    dispose,
    model: modelReader,
    get stateRuntime() {
      recordLegacyAdapter('stateRuntime');
      return modelReader;
    },
    get actionRuntime() {
      recordLegacyAdapter('actionRuntime');
      return legacyActionRuntime;
    },
    subscribeEvents(listener) {
      if (phase === 'disposed' || typeof listener !== 'function') return () => {};
      eventSubscriptions.add(listener);
      return () => { eventSubscriptions.delete(listener); };
    },
    subscribe(listener) {
      if (phase === 'disposed' || typeof listener !== 'function') return () => {};
      subscriptions.add(listener);
      return () => { subscriptions.delete(listener); };
    }
  });
  return runtime;
}

export async function bootMaracaPlan(options = {}) {
  const runtime = createMaracaPlanRuntime(options);
  await runtime.boot();
  return runtime;
}

export { MANAGED_RMTX_PLAN_RUNTIME_SCHEMA, ORCHESTRATED_RMTX_PLAN_RUNTIME_SCHEMA, LIFECYCLE_RMTX_PLAN_RUNTIME_SCHEMA, NATIVE_RMTX_PLAN_RUNTIME_SCHEMA, RMTX_PLAN_RUNTIME_SCHEMA, SCOPED_COMPONENT_PLAN_RUNTIME_SCHEMA, COMPONENT_SSR_PLAN_RUNTIME_SCHEMA, COMPONENT_XTENSION_PLAN_RUNTIME_SCHEMA, SSR_XTENSION_PLAN_RUNTIME_SCHEMA, PLAN_RUNTIME_SCHEMA, XTENSION_PLAN_RUNTIME_SCHEMA, LEGACY_PLAN_RUNTIME_SCHEMA };
export default Object.freeze({ MANAGED_RMTX_PLAN_RUNTIME_SCHEMA, ORCHESTRATED_RMTX_PLAN_RUNTIME_SCHEMA, LIFECYCLE_RMTX_PLAN_RUNTIME_SCHEMA, NATIVE_RMTX_PLAN_RUNTIME_SCHEMA, RMTX_PLAN_RUNTIME_SCHEMA, SCOPED_COMPONENT_PLAN_RUNTIME_SCHEMA, COMPONENT_SSR_PLAN_RUNTIME_SCHEMA, COMPONENT_XTENSION_PLAN_RUNTIME_SCHEMA, SSR_XTENSION_PLAN_RUNTIME_SCHEMA, PLAN_RUNTIME_SCHEMA, XTENSION_PLAN_RUNTIME_SCHEMA, LEGACY_PLAN_RUNTIME_SCHEMA, createMaracaPlanRuntime, bootMaracaPlan });
