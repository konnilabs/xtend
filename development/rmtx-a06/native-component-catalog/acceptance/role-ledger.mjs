// SPDX-License-Identifier: Apache-2.0
import serviceMembers from './service-members.cjs';
/** Test-only executed assertions for the explicitly advertised native role surface. */
export const NATIVE_ROLE_ACCEPTANCE_API_VERSION = '1.0.0';
export const NATIVE_ROLE_CATEGORIES = Object.freeze(['metadata','definition','attributes','properties','events','commands','state','slotsAndOwnership','resources','classicCompatibility','browserLifecycle']);
export const NATIVE_ROLE_DIMENSIONS = Object.freeze({
  metadata:Object.freeze(['identity','sourceGraph','typedContract','pureImport']),
  definition:Object.freeze(['implementation']),
  state:Object.freeze(['modelOwned','ephemeralOnly','noClassicWrites','validatedModelReturn']),
  slotsAndOwnership:Object.freeze(['owner','foreignOwner','generation']),
  classicCompatibility:Object.freeze(['sharedImplementation','managedIsolation']),
  browserLifecycle:Object.freeze(['suspend','resume','dispose','lateWork'])
});
const storage = Symbol.for('xtend.native-role-acceptance.test-ledger.v1');
const state = globalThis[storage] || {declared:[],executed:[]};
function clone(value) { return JSON.parse(JSON.stringify(value)); }
export function readRoleCaseResults() { return clone({schema:'xtend.rmtx.native-role-case-ledger.v1',apiVersion:NATIVE_ROLE_ACCEPTANCE_API_VERSION,declared:state.declared,executed:state.executed}); }
state.snapshot = readRoleCaseResults;
globalThis[storage] = state;
function ownData(value, label) {
  if(!value || typeof value!=='object' || Array.isArray(value) || ![Object.prototype,null].includes(Object.getPrototypeOf(value)))throw new TypeError(label+' must be an own data record');
  for(const key of Reflect.ownKeys(value))if(typeof key!=='string'||!Object.hasOwn(Object.getOwnPropertyDescriptor(value,key),'value'))throw new TypeError(label+' cannot contain accessors');
}
function canonical(value) {
  if(value===null || typeof value!=='object')return JSON.stringify(value);
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical(value[key])).join(',')+'}';
}
/** Every covered member needs an assertion in the actual executed test body.
 * The source-pinned body, not a matrix flag or a synthetic event count, is the evidence. */
export function roleCase(test, spec, body) {
  ownData(spec,'Role case');
  if(Object.keys(spec).some(key=>!['tag','category','members','id'].includes(key)) || typeof spec.tag!=='string' || !/^(?:x-|xtend-)[a-z0-9-]+$/u.test(spec.tag) || !NATIVE_ROLE_CATEGORIES.includes(spec.category) || typeof spec.id!=='string' || !spec.id.trim() || !Array.isArray(spec.members) || !spec.members.length || spec.members.some(member=>typeof member!=='string'||!member.trim()) || new Set(spec.members).size!==spec.members.length || typeof body!=='function')throw new TypeError('A named native role case with explicit category and members is required');
  const row=Object.freeze({...spec,members:Object.freeze([...spec.members]),name:`native role ${spec.tag} / ${spec.category} / ${spec.id}`});
  if(state.declared.some(previous=>previous.name===row.name))throw new TypeError('Native role case names must be unique');
  state.declared.push(clone(row));
  test(row.name,async()=>{
    let assertions=0;
    const fail=message=>{throw new Error(message||row.name+' assertion failed');};
    const proof=Object.freeze({
      ok(value,message){assertions++;if(!value)fail(message);},
      equal(actual,expected,message){assertions++;if(!Object.is(actual,expected))fail((message||'Values differ')+`; actual=${String(actual)} expected=${String(expected)}`);},
      deepEqual(actual,expected,message){assertions++;if(canonical(actual)!==canonical(expected))fail((message||'Records differ')+`; actual=${canonical(actual)} expected=${canonical(expected)}`);},
      match(actual,pattern,message){assertions++;if(!(pattern instanceof RegExp)||!pattern.test(String(actual)))fail(message||'Value does not match '+String(pattern));},
      throws(fn,pattern,message){assertions++;let caught;try{fn();}catch(error){caught=error;}if(!caught || pattern && !pattern.test(String(caught.message||caught)))fail(message||'Expected matching exception');return caught;},
      async rejects(fn,pattern,message){assertions++;let caught;try{await(typeof fn==='function'?fn():fn);}catch(error){caught=error;}if(!caught || pattern && !pattern.test(String(caught.message||caught)))fail(message||'Expected matching rejection');return caught;}
    });
    await body(proof);
    if(assertions<row.members.length)fail(`Native role coverage requires at least one assertion per member (${assertions}/${row.members.length})`);
    state.executed.push({...clone(row),assertions,passed:true});
  });
}
export function offeredRoleMembers(component, category) {
  if(component.role==='service' && serviceMembers.members[component.tag]?.[category])return [...serviceMembers.members[component.tag][category]].sort();
  if(category==='attributes'||category==='properties'||category==='events'||category==='commands')return Object.keys(component[category]||{}).sort();
  if(category==='resources')return [...component.capabilities||[]].sort();
  if(component.role==='demo'&&['definition','properties','events','commands','state','resources'].includes(category))return [];
  if(component.role==='demo'&&category==='slotsAndOwnership')return ['authorChildren','foreignRoot','nativeRejection',...(component.slots||[]).map(name=>'slot:'+name)].sort();
  if(component.role==='demo'&&category==='classicCompatibility')return ['originalImplementation','nativeRejection'].sort();
  if(component.role==='demo'&&category==='browserLifecycle')return ['hydrate','disconnect','reconnect','authorHooks'].sort();
  if(category==='slotsAndOwnership')return [...NATIVE_ROLE_DIMENSIONS.slotsAndOwnership,...(component.slots||[]).map(name=>'slot:'+name)].sort();
  if(category==='browserLifecycle'&&component.role==='service')return [];
  if(category==='definition'&&component.role==='demo')return [];
  return [...NATIVE_ROLE_DIMENSIONS[category]||[]].sort();
}
