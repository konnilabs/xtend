// SPDX-License-Identifier: Apache-2.0
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const bridge=require('../../tools/xtensions/native-component-managed');
const catalog=require('../../tools/xtensions/native-component-catalog-v2').NATIVE_COMPONENT_CATALOG_V2;
const originPort=bridge.NATIVE_COMPONENT_INTENT_ORIGIN_PORT_V1;
const dom=new JSDOM('<!doctype html><main></main>',{url:'http://localhost/',pretendToBeVisual:true}),saved=new Map();
for(const name of ['window','document','HTMLElement','Element','Node','Event','CustomEvent','MouseEvent','KeyboardEvent','customElements','MutationObserver','DOMParser','ShadowRoot','AbortController','AbortSignal']){saved.set(name,Object.getOwnPropertyDescriptor(globalThis,name));globalThis[name]=dom.window[name];}
const definition=import('../../components/xlink.definition.js');let sequence=0;const active=[];
async function fixture({legacy=false,enabled=true,onError}={}){
 const actual=await definition;if(!customElements.get('x-link'))customElements.define('x-link',actual.default);
 const element=document.createElement('x-link'),received=[];let current=true,admitted=true;
 const ports={onError,isNativeEventEnabled(){return enabled;},...(legacy?{dispatchValidatedIntent(...args){received.push(args);}}:{dispatchValidatedIntentWithOriginV1(...args){received.push(args);}})};
 const context=bridge.prepareNativeComponent(element,{descriptor:catalog.find(row=>row.tag==='x-link'),owner:{documentId:'native-origin-unit',surfaceId:'owner',controllerId:'origin-'+(++sequence),generation:1},ref:'link',keys:[1,'1'],isCurrent:()=>current,isActive:()=>admitted,ports});
 bridge.bindNativeComponentEvents(element,[{event:'before-navigate',eventId:'before',action:'navigate',payload:{href:'detail.href'}},{event:'after-navigate',eventId:'after',action:'completed',payload:{}}]);
 bridge.updateNativeComponent(element,{attributes:{href:'/owned'}});document.querySelector('main').append(element);
 const f={element,context,received,click(){element._anchor.click();},suspend(){admitted=false;bridge.synchronizeNativeComponentActivity(element);},resume(){admitted=true;bridge.synchronizeNativeComponentActivity(element);},invalidate(){current=false;},close(){bridge.disposeNativeComponent(element);element.remove();}};active.push(f);return f;
}
test('native origin API1 is separate and legacy intent callbacks retain exactly three arguments',async()=>{
 assert.equal(bridge.NATIVE_COMPONENT_INTENT_ORIGIN_API_VERSION,'1.0.0');assert.equal(originPort.schema,'xtend.rmt.native-intent-origin-port.v1');
 const f=await fixture({legacy:true});try{f.click();assert.equal(f.received.length,1);assert.equal(f.received[0].length,3);assert.deepEqual(f.received[0][1],{href:'/owned'});}finally{f.close();}
});
test('only an actual compiled native event produces the exact private same-lease origin proof',async()=>{
 const f=await fixture();try{f.click();assert.equal(f.received.length,1);const[action,payload,lease,origin]=f.received[0];assert.equal(action,'navigate');assert.deepEqual(payload,{href:'/owned'});assert.equal(Object.isFrozen(origin),true);assert.deepEqual(origin.keys,[1,'1']);
 assert.equal(originPort.claim(JSON.parse(JSON.stringify(origin)),lease,action),null);assert.equal(originPort.claim(origin,{...lease},action),null);assert.equal(originPort.claim(origin,lease,'other'),null);
 const claim=originPort.claim(origin,lease,action);assert.ok(claim);assert.equal(originPort.isCurrent(claim),true);assert.equal(originPort.read(claim).eventId,'before');assert.deepEqual(originPort.readEventPayload(claim).detail.href,'/owned');assert.equal(Object.isFrozen(originPort.readEventPayload(claim)),true);assert.equal(originPort.readEventPayload(JSON.parse(JSON.stringify(claim))),null);assert.equal(originPort.claim(origin,lease,action),null);assert.equal(originPort.read(JSON.parse(JSON.stringify(claim))),null);
 }finally{f.close();}
});
test('a disabled exact native On condition never dispatches or creates an origin ticket',async()=>{
 const f=await fixture({enabled:false});try{f.click();assert.equal(f.received.length,0);}finally{f.close();}
});
test('old activity claims never revive after actual Suspend and Resume of the same owner',async()=>{
 const f=await fixture();try{f.click();const[action,,lease,origin]=f.received[0],claim=originPort.claim(origin,lease,action);assert.ok(claim);f.suspend();assert.equal(lease.signal.aborted,true);assert.equal(originPort.isCurrent(claim),false);f.resume();assert.equal(f.context.isActive(),true);assert.equal(originPort.isCurrent(claim),false);assert.equal(originPort.complete(claim,'after-navigate',{href:'/owned'}),false);assert.equal(f.received.length,1);}finally{f.close();}
});
test('a current claimed completion uses the existing declared event ingress only once',async()=>{
 const f=await fixture();try{f.click();const[action,,lease,origin]=f.received[0],claim=originPort.claim(origin,lease,action);assert.ok(claim);assert.equal(originPort.complete(claim,'writer:save',{status:200,response:null}),false);assert.equal(originPort.complete(claim,'after-navigate',{href:'/owned'}),true);assert.equal(f.received.length,2);assert.equal(f.received[1][0],'completed');assert.equal(f.received[1][3].event,'after-navigate');assert.equal(originPort.complete(claim,'after-navigate',{href:'/owned'}),false);assert.equal(f.received.length,2);}finally{f.close();}
});
test('disposed and cross-generation owners cannot confirm through retained proof objects',async()=>{
 for(const change of ['invalidate','close']){const f=await fixture();f.click();const[action,,lease,origin]=f.received[0],claim=originPort.claim(origin,lease,action);assert.ok(claim);f[change]();assert.equal(originPort.isCurrent(claim),false);assert.equal(originPort.read(claim),null);assert.equal(originPort.complete(claim,'after-navigate',{href:'/owned'}),false);assert.equal(f.received.length,1);f.close();}
});
test('projection completion API1 runs after all successful projectors and never confirms a rejected projector',async()=>{
 const f=await fixture();try{const port=f.context.projectionCommitPortV1,seen=[];assert.equal(port.schema,'xtend.rmt.native-projection-commit-port.v1');assert.equal(port.apiVersion,'1.0.0');
 const release=port.subscribe(snapshot=>{assert.equal(f.context.isApplyingUpdate(),false);assert.equal(Object.isFrozen(snapshot),true);seen.push(snapshot);});
 const success=f.context.onProjection(()=>{assert.equal(f.context.isApplyingUpdate(),true);});bridge.updateNativeComponent(f.element,{attributes:{href:'/completed'}});assert.equal(seen.length,1);assert.equal(seen[0].attributes.href,'/completed');success();
 const fail=f.context.onProjection(()=>{throw Error('rejected local projector');});assert.throws(()=>bridge.updateNativeComponent(f.element,{attributes:{href:'/rejected'}}),/rejected local projector/);assert.equal(seen.length,1);fail();
 const asyncProjector=f.context.onProjection(()=>Promise.resolve());assert.throws(()=>bridge.updateNativeComponent(f.element,{attributes:{href:'/async-rejected'}}),/synchronously/);assert.equal(seen.length,1);asyncProjector();
 release();bridge.updateNativeComponent(f.element,{attributes:{href:'/unsubscribed'}});assert.equal(seen.length,1);f.close();assert.throws(()=>port.subscribe(()=>{}),/current|lifetime/iu);
 }finally{f.close();}
});
test('rejected asynchronous validators, projectors and completion observers are consumed and never become successful completion',async()=>{
 const diagnostics=[],f=await fixture({onError:error=>diagnostics.push(error.message)}),completed=[];try{
  f.context.projectionCommitPortV1.subscribe(value=>completed.push(value));
  for(const[register,label]of [[f.context.registerProjectionValidator,'validator'],[f.context.onProjection,'projector']]){const release=register(()=>Promise.reject(Error('rejected '+label)));assert.throws(()=>bridge.updateNativeComponent(f.element,{attributes:{href:'/invalid'}}),/synchronously/);release();await Promise.resolve();await Promise.resolve();assert.ok(diagnostics.includes('rejected '+label));assert.equal(completed.length,0);}
  const release=f.context.projectionCommitPortV1.subscribe(()=>Promise.reject(Error('rejected observer')));bridge.updateNativeComponent(f.element,{attributes:{href:'/completed'}});await Promise.resolve();await Promise.resolve();assert.ok(diagnostics.includes('rejected observer'));assert.ok(diagnostics.some(value=>/observers must finish synchronously/.test(value)));assert.equal(completed.length,1);release();
 }finally{f.close();}
});
test.after(()=>{for(const f of active)f.close();dom.window.close();for(const[name,descriptor]of saved){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}});
