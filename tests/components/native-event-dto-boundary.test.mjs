// SPDX-License-Identifier: Apache-2.0
// Actual definitions and their production managed bridge under DOM.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{JSDOM,VirtualConsole}=require('jsdom');
const errors=[],consolePort=new VirtualConsole();consolePort.on('jsdomError',error=>errors.push(error.message));
const dom=new JSDOM('<!doctype html><main></main>',{url:'http://localhost/',pretendToBeVisual:true,virtualConsole:consolePort});
for(const name of ['window','document','HTMLElement','Element','Node','Event','CustomEvent','KeyboardEvent','MouseEvent','customElements','MutationObserver','DOMParser','ShadowRoot','AbortController','AbortSignal'])globalThis[name]=dom.window[name];
globalThis.getComputedStyle=window.getComputedStyle.bind(window);globalThis.requestAnimationFrame=window.requestAnimationFrame.bind(window);globalThis.cancelAnimationFrame=window.cancelAnimationFrame.bind(window);globalThis.ResizeObserver=class{observe(){}disconnect(){}};
const definitions=new Map([['x-button',await import('../../components/xbutton.definition.js')],['x-keymap',await import('../../components/xkeymap.definition.js')]]);
for(const[tag,definition]of definitions)window.customElements.define(tag,definition.default);
const bridge=require('../../tools/xtensions/native-component-managed'),catalog=require('../../tools/xtensions/native-component-catalog-v2').NATIVE_COMPONENT_CATALOG_V2;
let sequence=0;
function fixture(tag,event,typed=false){
 const element=document.createElement(tag),actions=[],diagnostics=[];
 const context=bridge.prepareNativeComponent(element,{descriptor:catalog.find(row=>row.tag===tag),owner:{documentId:'dto-test',surfaceId:'surface',controllerId:'controller',generation:1},ref:'view'+(++sequence),keys:[1,'1'],isCurrent:()=>true,ports:{dispatch(){return{release(){}};},dispatchValidatedIntent(action,payload){if(typed)assert.equal(typeof payload[tag==='x-button'?'type':'key'],'string');actions.push({action,payload});},onError(error){diagnostics.push(error.message);}}});
 bridge.bindNativeComponentEvents(element,[{event,action:'physical',payload:typed?(tag==='x-button'?{type:'detail.type'}:{key:'detail.key'}):{}}]);
 if(tag==='x-keymap')bridge.updateNativeComponent(element,{attributes:{open:true},properties:{entries:[{id:'save',label:'Save',sequence:['Control','s']}]}});
 document.querySelector('main').append(element);
 return{element,context,actions,diagnostics,gesture(){if(tag==='x-button'){if(event==='focus'){element._btn.blur();element._btn.focus();}else if(event==='blur'){element._btn.focus();element._btn.blur();}else element._btn.click();}else element.shadowRoot.querySelector('[part="surface"]').dispatchEvent(new KeyboardEvent('keydown',{key:'k',bubbles:true,composed:true}));},close(){bridge.disposeNativeComponent(element);element.remove();}};
}
for(const[tag,event]of [['x-button','click'],['x-button','focus'],['x-button','blur'],['x-keymap','keydown']])for(const typed of [false,true])test(`one real ${tag} ${event} gesture reaches its ${typed?'typed':'empty'} native Action exactly once`,()=>{
 const f=fixture(tag,event,typed);try{f.gesture();assert.deepEqual(f.actions,[{action:'physical',payload:typed?(tag==='x-button'?{type:event}:{key:'k'}):{}}]);assert.deepEqual(f.diagnostics,[]);bridge.suspendNativeComponent(f.element);f.gesture();assert.equal(f.actions.length,1);bridge.resumeNativeComponent(f.element);f.gesture();assert.equal(f.actions.length,2);assert.deepEqual(f.diagnostics,[]);}finally{f.close();}
});
test('raw or accessor-backed DOM events cannot become DTOs; genuine CustomEvent and explicit own-data DTO transports remain legal',()=>{
 const f=fixture('x-button','click');try{
  const dispatch=window.EventTarget.prototype.dispatchEvent;
  for(const event of [new MouseEvent('click',{bubbles:true}),new Event('click'),new CustomEvent('click'),new CustomEvent('click',{detail:0})])dispatch.call(f.element,event);
  let reads=0;const hostile=new Event('click');Object.defineProperty(hostile,'detail',{get(){reads++;return{};}});dispatch.call(f.element,hostile);assert.equal(reads,0);assert.deepEqual(f.actions,[]);assert.deepEqual(f.diagnostics,[]);
  dispatch.call(f.element,new CustomEvent('click',{detail:{type:'click'}}));const explicit=new Event('click');Object.defineProperty(explicit,'detail',{value:{type:'click'}});dispatch.call(f.element,explicit);assert.equal(f.actions.length,2);assert.deepEqual(f.diagnostics,[]);
  const nested=Object.defineProperty({},'type',{enumerable:true,get(){reads++;return'click';}});dispatch.call(f.element,new CustomEvent('click',{detail:nested}));assert.equal(reads,0);assert.equal(f.actions.length,2);assert.equal(f.diagnostics.length,1,'An invalid DTO is diagnosed, never executed');
 }finally{f.close();}
});
test('Classic button keeps its original CustomEvent payload and bubbling native gesture without managed Actions',()=>{
 const element=document.createElement('x-button'),observations=[];element.addEventListener('click',event=>observations.push(event));document.querySelector('main').append(element);
 try{element._btn.click();const custom=observations.filter(event=>event instanceof CustomEvent),native=observations.filter(event=>event instanceof MouseEvent);assert.equal(custom.length,1);assert.equal(native.length,1);assert.ok(custom[0].detail===native[0]);}finally{element.remove();}
});
const {createMaracaBuildPlan}=require('../../xtend-maraca');
const {createUiRoleRuntime}=await import('../../development/rmtx-a06/native-component-catalog/acceptance/ui-runtime.mjs');
const rootDir=new URL('../../',import.meta.url).pathname;
for(const[tag,event,field]of [['x-button','click','type'],['x-button','focus','type'],['x-button','blur','type'],['x-keymap','keydown','key']])test(`actual compiled ${tag} ${event} validates its typed Action and commits one Model event`,async()=>{
 const descriptor=require('../../tools/rmt-language/rmtx-native-components-v2.json').components.find(row=>row.tag===tag),index=Object.keys(descriptor.events).indexOf(event),action='event'+index;
 function compile(config,options){
  const input='<RMT.Action id="'+action+'"><RMT.Input name="detail" type="json" optional default={{}}/>';
  const handler='<RMT.On event='+JSON.stringify(event)+' action="'+action+'" when={model.ui.events === true} payload={{}}/>';
  assert.equal(config.sourceText.split(input).length,2);assert.equal(config.sourceText.split(handler).length,2);
  return createMaracaBuildPlan({...config,sourceText:config.sourceText.replace(input,'<RMT.Action id="'+action+'"><RMT.Input name="'+field+'" type="string"/>').replace(handler,'<RMT.On event='+JSON.stringify(event)+' action="'+action+'" when={model.ui.events === true} payload={{'+field+':"detail.'+field+'"}}/>')},options);
 }
 const f=await createUiRoleRuntime({tag,descriptor,definitions,createMaracaBuildPlan:compile,rootDir,attributes:tag==='x-keymap'?{open:true}:{},properties:tag==='x-keymap'?{entries:[{id:'save',label:'Save',sequence:['Control','s']}]}:{},commandArgs:tag==='x-button'?{setLoading:{loading:false}}:{},serviceDispatch(){return{release(){}};}});
 try{const before=f.modelActions.filter(name=>name===action).length;if(tag==='x-button'){if(event==='focus'){f.element._btn.blur();f.element._btn.focus();}else if(event==='blur'){f.element._btn.focus();f.element._btn.blur();}else f.element._btn.click();}else f.element.shadowRoot.querySelector('[part="surface"]').dispatchEvent(new KeyboardEvent('keydown',{key:'k',bubbles:true,composed:true}));await f.idle();assert.equal(f.modelActions.filter(name=>name===action).length,before+1);assert.equal(f.snapshot().state.states.lastEvent,tag==='x-button'&&event==='click'?Object.keys(descriptor.events).indexOf('button-interaction'):index,'The real Button also publishes its distinct declared button-interaction after click');assert.equal(f.snapshot().kernel.fallbackCount,0);}finally{await f.close();}
});
test.after(()=>{dom.window.close();assert.deepEqual(errors,[]);});
