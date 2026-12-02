// SPDX-License-Identifier: Apache-2.0
/** Private, same-thread receipts for actual owned native events and completed Model Actions. */
export const NATIVE_OWNED_IO_API_VERSION = '1.0.0';
export const NATIVE_OWNED_IO_RESOURCE_KIND = 'native-owned-io-v1';
export const NATIVE_OWNED_IO_REQUEST_SCHEMA = 'xtend.maraca.native-owned-io-request.v1';
export const NATIVE_OWNED_IO_HOST_RESULT_SCHEMA = 'xtend.maraca.native-owned-io-host-result.v1';
const ORIGIN_SCHEMA = 'xtend.rmt.native-intent-origin.v1';
const PORT_SCHEMA = 'xtend.rmt.native-intent-origin-port.v1';
const unsafe = new Set(['__proto__', 'prototype', 'constructor']);
function own(object, key) {
  const descriptor = object && typeof object === 'object' && Object.getOwnPropertyDescriptor(object, key);
  return descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
}
function json(value, state = { seen: new Set(), nodes: 0 }, depth = 0) {
  if (++state.nodes > 20000 || depth > 40) throw new TypeError('Owned I/O data exceeds its boundary.');
  if (value === null || typeof value === 'boolean' || typeof value === 'string' || typeof value === 'number' && Number.isFinite(value)) return value;
  if (!value || typeof value !== 'object' || state.seen.has(value) || Object.getOwnPropertySymbols(value).length) throw new TypeError('Owned I/O requires finite acyclic JSON data.');
  const array = Array.isArray(value), prototype = Object.getPrototypeOf(value), descriptors = Object.getOwnPropertyDescriptors(value);
  if (!array && prototype !== Object.prototype && prototype !== null || Object.values(descriptors).some(d => !Object.hasOwn(d, 'value'))) throw new TypeError('Owned I/O data cannot contain prototypes or accessors.');
  state.seen.add(value);
  try {
    if (array) {
      if (Object.keys(descriptors).length !== value.length + 1) throw new TypeError('Owned I/O arrays must be dense data.');
      return Object.freeze(Array.from({length: value.length}, (_, index) => json(descriptors[index].value, state, depth + 1)));
    }
    const result = {};
    for (const [key, descriptor] of Object.entries(descriptors)) {
      if (unsafe.has(key) || !descriptor.enumerable) throw new TypeError('Unsafe owned I/O data field.');
      result[key] = json(descriptor.value, state, depth + 1);
    }
    return Object.freeze(result);
  } finally { state.seen.delete(value); }
}
function same(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const ak = Object.keys(a), bk = Object.keys(b);
  return ak.length === bk.length && ak.every(key => Object.hasOwn(b, key) && same(a[key], b[key]));
}
function exact(value, fields) { const keys = Object.keys(value); return keys.length === fields.length && fields.every(key => Object.hasOwn(value, key)); }
function nonempty(value) { return typeof value === 'string' && !!value && value === value.trim(); }
function typedKeys(keys) { return Array.isArray(keys) && keys.every(key => typeof key === 'string' ? nonempty(key) && !unsafe.has(key) : Number.isSafeInteger(key) && key >= 0); }
function ownerData(owner) { return owner && typeof owner === 'object' && !Array.isArray(owner) && Object.keys(owner).every(key => ['documentId','surfaceId','controllerId','generation'].includes(key)) && nonempty(owner.documentId) && nonempty(owner.surfaceId) && (owner.controllerId === undefined || nonempty(owner.controllerId)) && Number.isSafeInteger(owner.generation) && owner.generation >= 0; }
function operationFor(origin, effect, eventPayload, capability) {
  const detail = eventPayload?.detail;
  const download = origin.tag === 'x-link' && origin.event === 'before-navigate' && detail?.navigationKind === 'download'
    || origin.tag === 'x-player' && origin.event === 'player-state-changed' && detail?.source === 'download';
  if (download && capability === 'file.download') return {operation:'file.download',event:null};
  if (origin.tag === 'x-link' && origin.event === 'before-navigate' && detail?.navigationKind !== 'download' && effect.kind === 'navigation') return {operation:'navigation',event:'after-navigate'};
  if (origin.tag === 'x-menu' && origin.event === 'navigation-requested' && nonempty(detail?.href) && effect.kind === 'navigation') return {operation:'navigation',event:null};
  const target = capability;
  const mediaOperations = {'xplayer-pip':'media.picture-in-picture','xplayer-fullscreen':'media.fullscreen','xplayer-caption':'media.caption'};
  if (origin.tag === 'x-player' && mediaOperations[origin.event] === target && effect.kind === 'custom' && detail && typeof detail === 'object' && !Array.isArray(detail) && (origin.event !== 'xplayer-fullscreen' || typeof detail.fullscreen === 'boolean')) return {operation:target,event:null};
  if (origin.tag === 'x-writer' && origin.event === 'writer:change' && detail?.source === 'save' && effect.kind === 'custom' && target === 'writer.save') return {operation:'writer.save',event:'writer:save'};
  if (origin.tag === 'x-writer' && origin.event === 'writer:change' && ['export-html','export-markdown'].includes(detail?.source) && effect.kind === 'custom' && target === 'writer.export') return {operation:'writer.export',event:'writer:export'};
  return null;
}
function mapped(origin) { return origin.tag === 'x-link' && origin.event === 'before-navigate' || origin.tag === 'x-writer' && origin.event === 'writer:change' || origin.tag === 'x-player' && ['player-state-changed','xplayer-pip','xplayer-fullscreen','xplayer-caption'].includes(origin.event) || origin.tag === 'x-menu' && origin.event === 'navigation-requested'; }
function normalizedEffect(effect) {
  return json({...effect, id: effect.id, kind: effect.kind || effect.type || 'side-effect', target: effect.target || '', message: Object.hasOwn(effect,'message') ? effect.message : '', path: Object.hasOwn(effect,'path') ? effect.path : '', severity: effect.severity || 'info', resource: effect.resource || '', service: effect.service || effect.serviceId || '', mode: effect.mode || '', componentCommand: effect.componentCommand || null, payload: Object.hasOwn(effect,'payload') ? effect.payload : '$result', resources: (effect.resources || []).map(entry => typeof entry === 'string' ? entry : entry.id)});
}
function completionDetail(operation, detail) {
  const data = json(detail);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new TypeError('A host completion requires its event detail DTO.');
  if (operation === 'file.download' || operation.startsWith('media.')) return data;
  const fields = operation === 'navigation' ? ['href','path','mode','state','navigationKind','fallbackReason','source'] : operation === 'writer.save' ? ['status','response'] : ['filename','success','error'];
  if (Object.keys(data).some(key => !fields.includes(key))) throw new TypeError('Host completion contains undeclared native event fields.');
  for (const [key, value] of Object.entries(data)) {
    if (operation === 'writer.save' || key === 'state') continue;
    if (key === 'success' ? typeof value !== 'boolean' : key === 'fallbackReason' ? value !== null && typeof value !== 'string' : typeof value !== 'string') throw new TypeError('Host completion has an invalid native event field.');
  }
  if (operation === 'writer.export' && (data.success === false || typeof data.error === 'string' && data.error)) throw new TypeError('An unsuccessful export cannot confirm a successful native operation.');
  return data;
}
/** No effect is started by capture/complete. Only observe invokes its trusted callback. */
export function createNativeOwnedIOCoordinator({ artifact, originPort, resolveManagedContext, verifyBinding, verifyResourceOwner, onError } = {}) {
  if (!originPort || originPort.schema !== PORT_SCHEMA || originPort.apiVersion !== NATIVE_OWNED_IO_API_VERSION || ['claim','read','isCurrent','complete'].some(name => typeof originPort[name] !== 'function') || typeof resolveManagedContext !== 'function' || verifyBinding !== undefined && typeof verifyBinding !== 'function' || verifyResourceOwner !== undefined && typeof verifyResourceOwner !== 'function' || onError !== undefined && typeof onError !== 'function') throw new TypeError('Owned native I/O requires its trusted API1 origin port and managed context resolver.');
  const actionGroup = own(artifact, 'actions'), native = own(own(artifact, 'render'), 'nativeView');
  const actions = json(own(actionGroup, 'actions') || []), effects = json(own(actionGroup, 'effects') || []), bindings = json(own(native, 'bindings') || []), events = json(own(native, 'events') || []), documentId = own(native,'documentId');
  if (![actions,effects,bindings,events].every(Array.isArray)) throw new TypeError('Owned native I/O requires compiled declaration arrays.');
  const actionIndex = new Map(), effectIndex = new Map();
  for (const action of actions) { if (!nonempty(action.id) || actionIndex.has(action.id) || !Array.isArray(action.effects)) throw new TypeError('Owned I/O Action declarations must be unique and explicit.'); actionIndex.set(action.id,action); }
  for (const effect of effects) { if (!nonempty(effect.id) || effectIndex.has(effect.id)) throw new TypeError('Owned I/O Effect declarations must be unique.'); effectIndex.set(effect.id,{original:effect,normalized:normalizedEffect(effect)}); }
  const resourceRows = json(own(artifact,'resources') || []), actionResourceRows = json(own(actionGroup,'resources') || []);
  if (![resourceRows,actionResourceRows].every(Array.isArray)) throw new TypeError('Owned I/O requires captured resource inventories.');
  function ownedCapability(effect, record) {
    const source = effect.source;
    if (effect.kind !== 'custom' || source?.kind !== 'resource' || !['file.download','writer.save','writer.export','media.picture-in-picture','media.fullscreen','media.caption'].includes(source.target) || source.ref !== `resource:${source.target}`) return null;
    const rows = resourceRows.filter(row=>row.id === source.target), actionRows = actionResourceRows.filter(row=>row.id === source.target);
    if (rows.length !== 1 || actionRows.length !== 1 || !same(rows[0],actionRows[0])) return null;
    const resource = rows[0];
    if (!exact(resource,['id','kind','owner','source','importId','dispose','adapter']) || resource.kind !== NATIVE_OWNED_IO_RESOURCE_KIND || !nonempty(resource.owner) || resource.source !== null || resource.importId !== '' || resource.dispose !== null || resource.adapter !== null) return null;
    const owned = verifyResourceOwner ? verifyResourceOwner(resource,record.origin,record.lease) === true : resource.owner === record.origin.owner.surfaceId;
    return owned ? source.target : null;
  }
  const tickets = new WeakMap(), completions = new WeakMap(), pending = new Set();
  let disposed = false, sequence = 0;
  const nonce = new Uint32Array(4);
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') globalThis.crypto.getRandomValues(nonce);
  else throw new TypeError('Owned native I/O requires a secure request correlation source.');
  const prefix = Array.from(nonce, value => value.toString(16).padStart(8,'0')).join('');
  function diagnostic(error) { try { onError?.(error); } catch {} }
  function revoke(record) { if (!record.revoked) { record.revoked = true; record.lease.signal.removeEventListener('abort', record.abort); pending.delete(record); } }
  function live(record, context) {
    if (disposed || !record || record.revoked || record.lease.signal.aborted) return false;
    try {
      const current = resolveManagedContext(record.lease.element);
      const valid = current === record.context && current?.isCurrent() === true && current?.isActive() === true && record.lease.isCurrent() === true && record.lease.isActive() === true && originPort.isCurrent(record.claim) === true
        && same(current.owner,record.origin.owner) && current.ref === record.origin.ref && same(current.keys,record.origin.keys)
        && (!context || !context.signal?.aborted && (typeof context.isCurrent !== 'function' || context.isCurrent() === true));
      if (!valid) revoke(record);
      return valid;
    } catch (error) { revoke(record); diagnostic(error); return false; }
  }
  function recordFor(ticket) { const record = ticket && typeof ticket === 'object' && tickets.get(ticket); if (!record) throw new TypeError('A private owned native I/O ticket is required.'); return record; }
  function summary(status, confirmed = []) { return Object.freeze({schema:'xtend.maraca.native-owned-io-completion.v1',apiVersion:NATIVE_OWNED_IO_API_VERSION,status,confirmed:Object.freeze(confirmed)}); }
  return Object.freeze({
    apiVersion:NATIVE_OWNED_IO_API_VERSION,
    capture({ action, payload, lease, origin } = {}) {
      if (disposed) return null;
      const claim = originPort.claim(origin,lease,action);
      if (!claim) return null;
      const data = json(originPort.read(claim));
      if (!data || data.schema !== ORIGIN_SCHEMA || data.apiVersion !== NATIVE_OWNED_IO_API_VERSION || !exact(data,['schema','apiVersion','tag','event','eventId','action','owner','ref','keys']) || !ownerData(data.owner) || !typedKeys(data.keys) || !nonempty(data.ref) || data.action !== action || !mapped(data)) return null;
      const declared = actionIndex.get(action), matching = events.filter(event => event.eventId === data.eventId && event.action === action && event.ref === data.ref && event.event === data.event);
      if (!declared || matching.length !== 1 || data.owner.documentId !== documentId) return null;
      const binding = bindings.filter(binding => binding.declarationId === matching[0].component && binding.ref === data.ref && binding.tag === data.tag);
      if (binding.length !== 1 || (verifyBinding ? verifyBinding(data,lease) !== true : binding[0].surface !== data.owner.surfaceId)) return null;
      if (!lease || !lease.element || !lease.signal || typeof lease.signal.addEventListener !== 'function' || typeof lease.signal.removeEventListener !== 'function' || typeof lease.isCurrent !== 'function' || typeof lease.isActive !== 'function' || !same(lease.owner,data.owner) || lease.ref !== data.ref || !same(lease.keys,data.keys)) return null;
      const context = resolveManagedContext(lease.element), ticket = Object.freeze({});
      const originalEvent = typeof originPort.readEventPayload === 'function' ? originPort.readEventPayload(claim) : null;
      const eventPayload = originalEvent === null ? null : json(originalEvent);
      const record = {claim,origin:data,action,payload:json(payload),eventPayload,lease,context,declared,observations:[],usedEffects:new Set(),actionStarted:false,actionFinished:false,finished:false,revoked:false,abort:null};
      record.abort = () => revoke(record);
      tickets.set(ticket,record); pending.add(record); lease.signal.addEventListener('abort',record.abort,{once:true});
      if (!live(record)) { revoke(record); return null; }
      return ticket;
    },
    async observe(ticket, compiledEffect, operation, liveContext) {
      const record = recordFor(ticket);
      if (typeof operation !== 'function' || record.finished || record.actionFinished || !record.actionStarted || !live(record,liveContext)) throw new TypeError('Owned native I/O requires a live, running Action observation.');
      const effect = json(compiledEffect), definition = effectIndex.get(effect?.id), refs = record.declared.effects.map(ref => typeof ref === 'string' ? ref : ref.id);
      if (!definition || !refs.includes(effect.id) || !same(effect,definition.original) && !same(effect,definition.normalized)) throw new TypeError('An observed Effect must equal its captured compiled Action declaration.');
      const mapping = operationFor(record.origin,definition.original,record.eventPayload,ownedCapability(definition.original,record));
      if (!mapping) return await operation(undefined);
      if (record.usedEffects.has(effect.id)) throw new TypeError('An owned Effect can only be observed once for one native event.');
      record.usedEffects.add(effect.id);
      const id = `${prefix}:${++sequence}`, request = Object.freeze({schema:NATIVE_OWNED_IO_REQUEST_SCHEMA,apiVersion:NATIVE_OWNED_IO_API_VERSION,id,operation:mapping.operation,action:record.action,effectId:effect.id,origin:record.origin,signal:record.lease.signal,isCurrent:()=>live(record,liveContext)});
      const result = await operation(request);
      if (!record.actionFinished && !record.finished && live(record,liveContext)) {
        try {
          const receipt = json(result);
          if (receipt && exact(receipt,['schema','apiVersion','status','requestId','operation','detail']) && receipt.schema === NATIVE_OWNED_IO_HOST_RESULT_SCHEMA && receipt.apiVersion === NATIVE_OWNED_IO_API_VERSION && receipt.status === 'success' && receipt.requestId === id && receipt.operation === mapping.operation) record.observations.push(Object.freeze({effectId:effect.id,event:mapping.event,detail:completionDetail(mapping.operation,receipt.detail),liveContext}));
        } catch (error) { diagnostic(error); }
      }
      return result;
    },
    async observeAction(ticket, operation) {
      const record = recordFor(ticket);
      if (typeof operation !== 'function' || record.actionStarted || record.finished || !live(record)) throw new TypeError('An owned native Action can only be observed once in its originating activity.');
      record.actionStarted = true;
      try {
        const result = await operation();
        record.actionFinished = true;
        const completion = Object.freeze({}); completions.set(completion,{record,result}); return completion;
      } catch (error) { record.actionFinished = true; record.finished = true; revoke(record); throw error; }
    },
    complete(ticket, completion) {
      const record = recordFor(ticket), observed = completion && typeof completion === 'object' && completions.get(completion);
      if (!observed || observed.record !== record) throw new TypeError("Completion requires a private, actually observed Action result.");
      if (record.finished) return summary('duplicate');
      record.finished = true;
      if (!record.actionFinished || own(observed.result,'status') !== 'success' || !live(record)) { revoke(record); return summary('unconfirmed'); }
      // One native event has one completion; ambiguous multi-I/O actions cannot claim one arbitrary receipt.
      const observations = record.observations.filter(observation => live(record,observation.liveContext));
      const candidates = observations.filter(observation => observation.event !== null);
      if (!candidates.length && observations.length) { revoke(record); return summary('delegated'); }
      if (candidates.length !== 1) { revoke(record); return summary(candidates.length ? 'ambiguous' : 'no-effect'); }
      const receipt = candidates[0];
      let confirmed = false;
      try { if (live(record,receipt.liveContext)) confirmed = originPort.complete(record.claim,receipt.event,receipt.detail) === true; }
      catch (error) { diagnostic(error); }
      revoke(record);
      return summary(confirmed ? 'confirmed' : 'unconfirmed',confirmed ? [receipt.event] : []);
    },
    unwrapActionCompletion(completion) {
      const observed = completion && typeof completion === 'object' && completions.get(completion);
      if (!observed) throw new TypeError('Only a privately observed Action completion can be unwrapped.');
      return observed.result;
    },
    dispose() { if (disposed) return; disposed = true; for (const record of pending) revoke(record); }
  });
}
