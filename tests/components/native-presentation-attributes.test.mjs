// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{JSDOM}=require('jsdom');
const dom=new JSDOM('<!doctype html><main></main>',{url:'http://localhost/',pretendToBeVisual:true});
for(const name of ['window','document','HTMLElement','Element','Node','Event','CustomEvent','MutationObserver','customElements','DOMParser','AbortController','AbortSignal'])globalThis[name]=dom.window[name];
globalThis.getComputedStyle=window.getComputedStyle.bind(window);
const bridge=require('../../tools/xtensions/native-component-managed'),catalog=require('../../tools/xtensions/native-component-catalog-v2').NATIVE_COMPONENT_CATALOG_V2;
const {default:XSpinner}=await import('../../components/xspinner.definition.js'),{default:XType}=await import('../../components/xtype.definition.js');customElements.define('x-spinner',XSpinner);customElements.define('x-type',XType);let sequence=0;
function fixture(tag,attributes){const element=document.createElement(tag);bridge.prepareNativeComponent(element,{descriptor:catalog.find(row=>row.tag===tag),owner:{documentId:'presentation',surfaceId:'owner',controllerId:'controller',generation:1},ref:'role'+(++sequence),keys:[],isCurrent:()=>true,ports:{dispatch(capability){throw Error('Unexpected '+capability);}}});bridge.updateNativeComponent(element,{attributes,properties:{}});document.querySelector('main').append(element);return{element,project(attributes){bridge.updateNativeComponent(element,{attributes,properties:{}});},close(){bridge.disposeNativeComponent(element);element.remove();}};}
test('managed Spinner projects controlled ARIA into its actual status and restores state-derived defaults',()=>{
 const f=fixture('x-spinner',{'aria-label':'Initial','aria-busy':'false','aria-valuetext':'Initial progress'});try{
  const status=f.element._spinner;assert.equal(status.getAttribute('role'),'status');assert.equal(status.getAttribute('aria-label'),'Initial');assert.equal(status.getAttribute('aria-busy'),'false');assert.equal(status.getAttribute('aria-valuetext'),'Initial progress');
  f.project({'aria-label':'Working','aria-busy':'true','aria-valuetext':'Halfway'});assert.equal(status.getAttribute('aria-label'),'Working');assert.equal(status.getAttribute('aria-busy'),'true');assert.equal(status.getAttribute('aria-valuetext'),'Halfway');
  f.project({'aria-label':null,'aria-busy':null,'aria-valuetext':null,paused:true});assert.equal(status.getAttribute('aria-label'),'Loading...');assert.equal(status.getAttribute('aria-busy'),'false');assert.equal(status.hasAttribute('aria-valuetext'),false);
  f.project({paused:false});assert.equal(status.getAttribute('aria-busy'),'true');
 }finally{f.close();}
});
test('controlled Type cursor and blinking mode update the actual active shadow cursor',()=>{
 const f=fixture('x-type',{texts:'["AB"]',speed:'1000',pause:'1000',cursor:'|','blinking-cursor':false});try{
  assert.equal(f.element.shadowRoot.contains(f.element._cursorSpan),false);
  f.project({cursor:'~','blinking-cursor':true});assert.equal(f.element.shadowRoot.contains(f.element._cursorSpan),true);assert.equal(f.element._cursorSpan.textContent,'~');
  f.project({'blinking-cursor':false});assert.equal(f.element.shadowRoot.contains(f.element._cursorSpan),false);
 }finally{f.close();}
});
test.after(()=>dom.window.close());
