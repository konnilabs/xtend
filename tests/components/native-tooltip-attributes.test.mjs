// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{JSDOM}=require('jsdom');
const dom=new JSDOM('<!doctype html><main></main>',{url:'http://localhost/',pretendToBeVisual:true});
for(const name of ['window','document','HTMLElement','Element','Node','Event','CustomEvent','MutationObserver','customElements','DOMParser','AbortController','AbortSignal'])globalThis[name]=dom.window[name];
globalThis.getComputedStyle=window.getComputedStyle.bind(window);
const bridge=require('../../tools/xtensions/native-component-managed');
const descriptor=require('../../tools/xtensions/native-component-catalog-v2').NATIVE_COMPONENT_CATALOG_V2.find(row=>row.tag==='x-tooltip');
const {default:XTooltip}=await import('../../components/xtooltip.definition.js');customElements.define('x-tooltip',XTooltip);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));let sequence=0;
function fixture(){
 const element=document.createElement('x-tooltip'),actions=[];
 const context=bridge.prepareNativeComponent(element,{descriptor,owner:{documentId:'tooltip',surfaceId:'owner',controllerId:'controller',generation:1},ref:'tip'+(++sequence),keys:[1,'1'],isCurrent:()=>true,ports:{dispatch(capability){if(capability==='overlay.acquire')return{release(){}};throw Error('Unexpected '+capability);},dispatchValidatedIntent(action,payload){actions.push({action,payload});}}});
 bridge.bindNativeComponentEvents(element,[{event:'tooltip-opened',action:'open',payload:{}},{event:'tooltip-closed',action:'close',payload:{}}]);
 bridge.updateNativeComponent(element,{attributes:{delay:'60'},properties:{}});document.querySelector('main').append(element);
 return{element,context,actions,close(){bridge.disposeNativeComponent(element);element.remove();}};
}
test('actual tooltip delay waits and hide supersedes a pending show',async()=>{
 const f=fixture();try{
  f.element.show();await wait(15);assert.equal(f.actions.length,0);await wait(70);assert.equal(f.actions.length,1);assert.equal(f.actions[0].action,'open');
  f.element.show();f.element.hide();await wait(80);assert.deepEqual(f.actions.map(row=>row.action),['open','close']);
 }finally{f.close();}
});
test('a delayed tooltip cannot impersonate a resumed owner activity',async()=>{
 const f=fixture();try{
  f.element.show();bridge.suspendNativeComponent(f.element);bridge.resumeNativeComponent(f.element);await wait(80);assert.equal(f.actions.length,0);
  f.element.show();f.close();await wait(80);assert.equal(f.actions.length,0);assert.equal(f.context.isCurrent(),false);
 }finally{f.close();}
});
test('open tooltip placement consumes its actual current anchor geometry',()=>{
 const f=fixture();try{
  const anchor=f.element.shadowRoot.querySelector('.trigger'),tip=f.element._tooltip;
  anchor.getBoundingClientRect=()=>({left:100,right:180,top:100,bottom:140,width:80,height:40});tip.getBoundingClientRect=()=>({width:40,height:20});
  bridge.updateNativeComponent(f.element,{attributes:{open:true,placement:'bottom'},properties:{}});assert.equal(tip.style.getPropertyValue('--xtooltip-top'),'148px');
  bridge.updateNativeComponent(f.element,{attributes:{open:true,placement:'right'},properties:{}});assert.equal(tip.style.getPropertyValue('--xtooltip-left'),'188px');assert.equal(tip.style.getPropertyValue('--xtooltip-top'),'110px');
 }finally{f.close();}
});
test.after(()=>dom.window.close());
