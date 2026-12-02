// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{JSDOM}=require('jsdom');
const dom=new JSDOM('<!doctype html><main></main>',{url:'http://localhost/',pretendToBeVisual:true});
for(const name of ['window','document','HTMLElement','Element','Node','Event','CustomEvent','MutationObserver','customElements','DOMParser','AbortController','AbortSignal'])globalThis[name]=dom.window[name];
globalThis.getComputedStyle=window.getComputedStyle.bind(window);
const bridge=require('../../tools/xtensions/native-component-managed');
const descriptor=require('../../tools/xtensions/native-component-catalog-v2').NATIVE_COMPONENT_CATALOG_V2.find(row=>row.tag==='x-code');
const {default:XCode}=await import('../../components/xcode.definition.js');
customElements.define('x-code',XCode);
let sequence=0;
const flush=()=>new Promise(resolve=>setTimeout(resolve,0));
function fixture(){
 const element=document.createElement('x-code'),actions=[],pending=[];
 const context=bridge.prepareNativeComponent(element,{descriptor,owner:{documentId:'clipboard',surfaceId:'owner',controllerId:'clipboard-controller',generation:1},ref:'code'+(++sequence),keys:[1,'1'],isCurrent:()=>true,ports:{dispatch(capability,args){if(capability==='resource.highlight')return{html:String(args.code),highlighted:false,engine:'text'};assert.equal(capability,'clipboard.write');return new Promise((resolve,reject)=>pending.push({args,resolve,reject}));},dispatchValidatedIntent(action,payload){actions.push({action,payload});}}});
 bridge.bindNativeComponentEvents(element,[{event:'code-copied',action:'copied',payload:{code:['detail','code'],language:['detail','language']}}]);
 bridge.updateNativeComponent(element,{attributes:{language:'text'},properties:{code:'const original = 1;'}});document.querySelector('main').append(element);
 return{element,context,actions,pending,close(){bridge.disposeNativeComponent(element);element.remove();}};
}
test('retired code controls cannot confirm a completed clipboard request for a new render',async()=>{
 const f=fixture();try{
  const old=f.element.shadowRoot.querySelector('.copy-btn');old.click();assert.equal(f.pending.length,1);assert.equal(f.pending[0].args.text,'const original = 1;');
  bridge.updateNativeComponent(f.element,{attributes:{language:'text'},properties:{code:'const current = 2;'}});
  const current=f.element.shadowRoot.querySelector('.copy-btn');assert.notEqual(current,old);
  f.pending[0].resolve();await flush();assert.equal(f.actions.length,0);assert.equal(current.classList.contains('success'),false);
  current.click();assert.equal(f.pending.length,2);f.pending[1].resolve();await flush();assert.equal(f.actions.length,1);assert.equal(f.actions[0].payload.language,'text');assert.equal(f.actions[0].payload.code,'const current = 2;');assert.equal(current.classList.contains('success'),true);
 }finally{f.close();}
});
test('suspend/resume and disposal revoke a held real clipboard completion',async()=>{
 const f=fixture();try{
  const first=f.element.shadowRoot.querySelector('.copy-btn');first.click();assert.equal(f.pending.length,1);
  bridge.suspendNativeComponent(f.element);bridge.resumeNativeComponent(f.element);f.pending[0].resolve();await flush();assert.equal(f.actions.length,0);
  const current=f.element.shadowRoot.querySelector('.copy-btn');current.click();assert.equal(f.pending.length,2);f.close();f.pending[1].resolve();await flush();assert.equal(f.actions.length,0);assert.equal(f.context.isCurrent(),false);
 }finally{f.close();}
});
test.after(()=>dom.window.close());
