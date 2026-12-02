// SPDX-License-Identifier: Apache-2.0
// Controlled protocol fixtures exercise the real Bridge; they are not Model/CI acceptance.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const dom=new JSDOM('<!doctype html><main></main>',{url:'http://localhost/',pretendToBeVisual:true});
for(const name of ['window','document','HTMLElement','Element','Node','Event','CustomEvent','MutationObserver','AbortController','AbortSignal','customElements'])globalThis[name]=dom.window[name];
const bridge=require('../../tools/xtensions/native-component-managed'),provider=bridge.NATIVE_COMPONENT_INTENT_DISPATCH_RECEIPT_PORT_V1,catalog=require('../../tools/xtensions/native-component-catalog-v2').NATIVE_COMPONENT_CATALOG_V2;
const definition=import('../../components/xlink.definition.js');let sequence=0;
async function fixture({enabled=true,bound=true,operation}={}){
 const actual=await definition;if(!customElements.get('x-link'))customElements.define('x-link',actual.default);
 const element=document.createElement('x-link'),calls=[],errors=[];let ticket;
 const context=bridge.prepareNativeComponent(element,{descriptor:catalog.find(row=>row.tag==='x-link'),owner:{documentId:'receipt-protocol',surfaceId:'surface',controllerId:'controller',generation:1},ref:'link'+(++sequence),keys:[1,'1'],isCurrent:()=>true,ports:{isNativeEventEnabled:()=>enabled,onError:error=>errors.push(error.message),async dispatchValidatedIntentWithOriginV1(action,payload,lease,origin){const claim=provider.capture(origin,lease,action);calls.push({action,payload,lease,origin,claim});await Promise.resolve();return operation?operation({claim,context,element,ticket}):provider.withProjection(claim,()=>{assert.equal(context.intentDispatchReceiptPortV1.isProjectionOf(ticket),true);bridge.updateNativeComponent(element,{attributes:{href:'/confirmed'}});return{status:'success'};});}}});
 if(bound)bridge.bindNativeComponentEvents(element,[{event:'before-navigate',eventId:'native-event',action:'navigate',payload:{href:'detail.href'}}]);document.querySelector('main').append(element);
 return{element,context,calls,errors,dispatch(){ticket=context.intentDispatchReceiptPortV1.dispatch('before-navigate',{detail:{href:'/requested'}});return ticket;},close(){bridge.disposeNativeComponent(element);element.remove();}};
}
test('receipt API1 observes actual allowed Dispatcher completion and only its private synchronous projection',async()=>{
 const f=await fixture();try{const port=f.context.intentDispatchReceiptPortV1;assert.equal(port.apiVersion,'1.0.0');const receipt=f.dispatch();assert.ok(receipt);assert.deepEqual(Object.keys(receipt),[]);assert.equal(port.isProjectionOf(receipt),false);assert.equal(await port.whenSuccessful(receipt),true);assert.equal(port.isSuccessful(receipt),true);assert.equal(port.isProjectionOf(receipt),false);assert.equal(f.element.getAttribute('href'),'/confirmed');assert.equal(f.calls.length,1);assert.equal(port.isCurrent(JSON.parse(JSON.stringify(receipt))),false);assert.equal(await port.whenSuccessful({}),false);assert.deepEqual(f.errors,[]);}finally{f.close();}
});
test('missing and disabled On routes mint no successful dispatch proof while legacy emit semantics stay unchanged',async()=>{
 for(const options of [{bound:false},{enabled:false}]){const f=await fixture(options);try{const port=f.context.intentDispatchReceiptPortV1,receipt=f.dispatch();assert.equal(await port.whenSuccessful(receipt||{}),false);assert.equal(f.calls.length,0);assert.equal(f.context.emit('before-navigate',{detail:{href:'/legacy'}}),options.bound===false?false:true);assert.equal(f.calls.length,0);}finally{f.close();}}
});
test('callback throws and thenables always close the scope and cannot become successful projection completions',async()=>{
 for(const mode of ['throw','thenable']){const f=await fixture({operation({claim,context,ticket}){return provider.withProjection(claim,()=>{assert.equal(context.intentDispatchReceiptPortV1.isProjectionOf(ticket),true);if(mode==='throw')throw Error('Actual callback failed');return Promise.reject(Error('Rejected async projection'));});}});try{const port=f.context.intentDispatchReceiptPortV1,receipt=f.dispatch();assert.equal(await port.whenSuccessful(receipt),false);await Promise.resolve();await Promise.resolve();assert.equal(port.isProjectionOf(receipt),false);assert.equal(port.isSuccessful(receipt),false);assert.ok(f.errors.length>0);}finally{f.close();}}
});
test('JSON claims cannot execute callbacks and a stale genuine caller cannot scope its continuing Model commit',async()=>{
 let f,operationCount=0;f=await fixture({operation({claim,context,ticket}){assert.throws(()=>provider.withProjection(JSON.parse(JSON.stringify(claim)),()=>operationCount++),/genuine/);bridge.suspendNativeComponent(f.element);bridge.resumeNativeComponent(f.element);const result=provider.withProjection(claim,()=>{operationCount++;assert.equal(context.intentDispatchReceiptPortV1.isProjectionOf(ticket),false);return{status:'success'};});assert.throws(()=>provider.withProjection(claim,()=>operationCount++),/unused/);return result;}});try{const receipt=f.dispatch();assert.equal(await f.context.intentDispatchReceiptPortV1.whenSuccessful(receipt),false);assert.equal(operationCount,1);assert.equal(f.context.intentDispatchReceiptPortV1.isCurrent(receipt),false);}finally{f.close();}
});
test('a serialized success-looking return without the actual correlated projection grants no scope',async()=>{
 const f=await fixture({operation(){return{status:'success',projectionConfirmed:true};}});try{const receipt=f.dispatch();assert.equal(await f.context.intentDispatchReceiptPortV1.whenSuccessful(receipt),true,'Dispatcher success is only one prerequisite');assert.equal(f.context.intentDispatchReceiptPortV1.isProjectionOf(receipt),false);assert.equal(f.element.getAttribute('href'),null);}finally{f.close();}
});
test('a shadow descendant cannot inherit the owning components business-dispatch receipt capability',async()=>{
 const f=await fixture();try{const {getManagedContext}=await import('../../components/native-managed.js');const child=document.createElement('span');f.element.shadowRoot.append(child);const inherited=getManagedContext(child);assert.equal(inherited.intentDispatchReceiptPortV1,undefined);assert.equal(inherited.emit('before-navigate',{detail:{href:'/forged-child'}}),false);assert.equal(f.calls.length,0);}finally{f.close();}
});
test.after(()=>dom.window.close());
