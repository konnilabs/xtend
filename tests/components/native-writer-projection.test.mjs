// SPDX-License-Identifier: Apache-2.0
// Actual managed CustomElement/CJS projection under DOM. No browser caret/selection claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{JSDOM,VirtualConsole}=require('jsdom');
const errors=[],consolePort=new VirtualConsole();consolePort.on('jsdomError',error=>errors.push(error.message));
const dom=new JSDOM('<!doctype html><main></main>',{url:'http://localhost/',pretendToBeVisual:true,virtualConsole:consolePort});
for(const name of ['window','document','HTMLElement','Element','Node','Event','CustomEvent','MutationObserver','DOMParser','ShadowRoot','AbortController','AbortSignal'])globalThis[name]=dom.window[name];
globalThis.requestAnimationFrame=window.requestAnimationFrame.bind(window);globalThis.cancelAnimationFrame=window.cancelAnimationFrame.bind(window);globalThis.getComputedStyle=window.getComputedStyle.bind(window);
const {XWriter}=await import('../../components/xwriter.definition.js');window.customElements.define('x-writer',XWriter);
const bridge=require('../../tools/xtensions/native-component-managed');
const descriptor=require('../../tools/xtensions/native-component-catalog-v2').NATIVE_COMPONENT_CATALOG_V2.find(row=>row.tag==='x-writer');
const {xtendState}=await import('../../components/xtend-state.definition.js');let sequence=0;
function fixture(html){
 const element=document.createElement('x-writer'),requests=[],intents=[],classic=structuredClone(xtendState.snapshot().data);let denyImage=false;
 bridge.prepareNativeComponent(element,{descriptor,owner:{documentId:'writer-test',surfaceId:'surface',controllerId:'controller',generation:1},ref:'writer'+(++sequence),keys:[1,'1'],isCurrent:()=>true,ports:{
  dispatch(capability,args){requests.push({capability,args});if(capability==='writer.markdown'){const template=document.createElement('template');template.innerHTML=args.html;return template.content.textContent;}if(capability==='resource.image'){if(denyImage)throw Error('Current image admission denied');return{release(){}};}throw Error('Unexpected Writer capability '+capability);},
  dispatchValidatedIntent(action,payload){intents.push({action,payload});}
 }});
 bridge.bindNativeComponentEvents(element,[{event:'writer:change',action:'changed',payload:{html:'detail.html'}}]);
 bridge.updateNativeComponent(element,{properties:{value:html}});document.querySelector('main').append(element);
 return{element,editor:element.shadowRoot.querySelector('.editor'),requests,intents,project:value=>bridge.updateNativeComponent(element,{properties:{value}}),denyImage:()=>{denyImage=true;},cleanup(){bridge.disposeNativeComponent(element);element.remove();assert.deepEqual(xtendState.snapshot().data,classic);}};
}
const flush=async()=>{await Promise.resolve();await Promise.resolve();};
test('identical controlled Writer HTML keeps original text nodes and real DOM Range anchors',async()=>{
 const f=fixture('<p>Owned editor text</p>');try{
  const paragraph=f.editor.firstChild,text=paragraph.firstChild,range=document.createRange();range.setStart(text,2);range.setEnd(text,8);
  const mutations=[],observer=new MutationObserver(records=>mutations.push(...records));observer.observe(f.editor,{childList:true,subtree:true,characterData:true});
  const accepted=f.element.value;f.project(accepted);f.project(accepted);await flush();observer.disconnect();
  assert.equal(f.editor.firstChild,paragraph);assert.equal(paragraph.firstChild,text);assert.equal(range.startContainer,text);assert.equal(range.endContainer,text);assert.equal(range.startOffset,2);assert.equal(range.endOffset,8);assert.equal(range.toString(),'ned ed');assert.deepEqual(mutations,[]);assert.deepEqual(f.intents,[]);
 }finally{f.cleanup()}
});
test('changed controlled Writer HTML still replaces the actual owned DOM',()=>{
 const f=fixture('<p>Before</p>');try{
  const previous=f.editor.firstChild,previousText=previous.firstChild;f.project('<p>After <strong>edit</strong></p>');
  assert.notEqual(f.editor.firstChild,previous);assert.equal(previous.isConnected,false);assert.equal(previousText.isConnected,false);assert.equal(f.element.value,'<p>After <strong>edit</strong></p>');assert.equal(f.element._managedHTML,f.element.value);assert.equal(f.editor.querySelector('strong').textContent,'edit');assert.deepEqual(f.intents,[]);
 }finally{f.cleanup()}
});
test('sanitization still runs before comparing identical admitted Writer HTML',()=>{
 const f=fixture('<p>Owned editor text</p>');try{
  const original=f.editor.firstChild,text=original.firstChild;f.project('<p>Owned editor text</p><script>forbidden()</script>');
  assert.equal(f.editor.firstChild,original);assert.equal(original.firstChild,text);assert.equal(f.element._managedHTML,'<p>Owned editor text</p>');assert.equal(f.element.value,'<p>Owned editor text</p>');assert.equal(f.editor.querySelector('script'),null);assert.deepEqual(f.intents,[]);
 }finally{f.cleanup()}
});
test('identical Writer HTML reuses its active resource lease while a changed URL is admitted before any DOM write',()=>{
 const f=fixture('<p>Owned <img src="/owned.png"></p>');try{
  const paragraph=f.editor.firstChild,text=paragraph.firstChild,img=paragraph.querySelector('img'),accepted=f.element.value,before=f.requests.filter(row=>row.capability==='resource.image').length;
  f.project(accepted);assert.equal(f.requests.filter(row=>row.capability==='resource.image').length,before);assert.equal(paragraph.querySelector('img'),img);
  f.denyImage();assert.throws(()=>f.project('<p>Denied <img src="/denied.png"></p>'),/Current image admission denied/);assert.equal(f.requests.filter(row=>row.capability==='resource.image').length,before+1);assert.equal(f.editor.firstChild,paragraph);assert.equal(paragraph.firstChild,text);assert.equal(paragraph.querySelector('img'),img);assert.equal(f.element._managedHTML,accepted);assert.deepEqual(f.intents,[]);
 }finally{f.cleanup()}
});
test.after(()=>{dom.window.close();assert.deepEqual(errors,[])});
