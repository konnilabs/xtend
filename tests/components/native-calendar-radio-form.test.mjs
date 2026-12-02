// SPDX-License-Identifier: Apache-2.0
// Actual native definitions and bridge under a DOM adapter. ElementInternals
// calls are recorded here; actual browser FormData is checked by role acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{JSDOM,VirtualConsole}=require('jsdom');
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',error=>errors.push(error.message));
const dom=new JSDOM('<!doctype html><body></body>',{url:'http://localhost/',pretendToBeVisual:true,virtualConsole:vc});
for(const name of ['window','document','HTMLElement','Element','Node','Event','CustomEvent','customElements','MutationObserver','DOMParser','ShadowRoot','AbortController','AbortSignal'])globalThis[name]=dom.window[name];
globalThis.getComputedStyle=window.getComputedStyle.bind(window);globalThis.requestAnimationFrame=window.requestAnimationFrame.bind(window);globalThis.cancelAnimationFrame=window.cancelAnimationFrame.bind(window);
const internals=new WeakMap();
HTMLElement.prototype.attachInternals=function(){const element=this,record={value:undefined,flags:{},message:'',writes:0};internals.set(element,record);return{get willValidate(){return !element.hasAttribute('disabled');},setFormValue(value){record.value=value;record.writes++;},setValidity(flags,message){record.flags={...flags};record.message=message;}};};
const bridge=require('../../tools/xtensions/native-component-managed');
const catalog=require('../../tools/xtensions/native-component-catalog-v2').NATIVE_COMPONENT_CATALOG_V2;
const definitions=new Map([['x-calendar',await import('../../components/xcalendar.definition.js')],['x-radio',await import('../../components/xradio.definition.js')],['x-checkbox',await import('../../components/xcheckbox.definition.js')],['x-toggle',await import('../../components/xtoggle.definition.js')]]);
let sequence=0;
function fixture(tag,input={},bindings=[]){
 const module=definitions.get(tag);for(const[name,ctor]of module.nativeDependencies||[])if(!customElements.get(name))customElements.define(name,ctor);
 if(!customElements.get(tag))customElements.define(tag,module.default);
 const element=document.createElement(tag),events=[];
 const context=bridge.prepareNativeComponent(element,{descriptor:catalog.find(row=>row.tag===tag),owner:{documentId:'native-form',surfaceId:'owner',controllerId:'form-controller',generation:1},ref:'form'+(++sequence),keys:[],isCurrent:()=>true,ports:{dispatch(){return null;},dispatchValidatedIntent(action,payload){events.push({action,payload});}}});
 bridge.bindNativeComponentEvents(element,bindings);bridge.updateNativeComponent(element,input);document.body.append(element);
 return{element,context,events,form:internals.get(element),close(){element.remove();bridge.disposeNativeComponent(element);}};
}
test('managed Calendar projects actual civil form values and all native constraint flags',()=>{
 const f=fixture('x-calendar',{attributes:{name:'appointment',required:true,min:'2026-11-01',max:'2026-11-30'},properties:{value:'2026-11-19'}});
 try{
  assert.equal(f.form.value,'2026-11-19');assert.deepEqual(f.form.flags,{});assert.equal(f.element.checkValidity(),true);
  bridge.updateNativeComponent(f.element,{attributes:{name:'appointment',required:true,min:'2026-11-20',max:'2026-11-30'},properties:{value:'2026-11-19'}});
  assert.deepEqual(f.form.flags,{rangeUnderflow:true});assert.equal(f.element.checkValidity(),false);
  bridge.updateNativeComponent(f.element,{attributes:{name:'appointment',required:true,max:'2026-11-18'},properties:{value:'2026-11-19'}});
  assert.deepEqual(f.form.flags,{rangeOverflow:true});assert.equal(f.element.checkValidity(),false);
  bridge.updateNativeComponent(f.element,{attributes:{name:'appointment',required:true},properties:{value:''}});
  assert.equal(f.form.value,'');assert.deepEqual(f.form.flags,{valueMissing:true});assert.equal(f.element.checkValidity(),false);
  bridge.updateNativeComponent(f.element,{attributes:{name:'appointment',required:true,disabled:true},properties:{value:''}});
  assert.deepEqual(f.form.flags,{});assert.equal(f.element.checkValidity(),true);
 }finally{f.close();}
});
test('Calendar rejects unreal prospective dates before changing Host, selection or admitted form value',()=>{
 const f=fixture('x-calendar',{attributes:{name:'appointment'},properties:{value:'2026-11-19'}});
 try{
  const before=f.element.outerHTML,shadow=f.element.shadowRoot.innerHTML,value=f.form.value,writes=f.form.writes;
  for(const input of [{attributes:{min:'2026-02-31'}},{attributes:{max:'bad'}},{properties:{value:'2026-11-31'}},{properties:{viewDate:'2026-13-01'}}]){
   assert.throws(()=>bridge.updateNativeComponent(f.element,input),/Calendar|civil|YYYY/i);
   assert.equal(f.element.outerHTML,before);assert.equal(f.element.shadowRoot.innerHTML,shadow);assert.equal(f.form.value,value);assert.equal(f.form.writes,writes);
  }
 }finally{f.close();}
});
test('managed Radio preserves Model invalid state and reports each actual named constraint failure once',()=>{
 const f=fixture('x-radio',{attributes:{name:'choice',required:true},properties:{checked:false}},[{event:'radio-invalid',action:'invalid',payload:{message:'detail.message'}}]);
 try{
  assert.equal(f.element.hasAttribute('invalid'),false,'Native constraint presentation cannot overwrite the controlled invalid attribute');
  assert.equal(f.element._control.getAttribute('aria-invalid'),'true');assert.equal(f.form.flags.valueMissing,true);
  assert.equal(f.element.reportValidity(),false);assert.equal(f.events.length,1);assert.ok(f.events[0].payload.message);
  bridge.updateNativeComponent(f.element,{attributes:{name:'choice',required:true,invalid:true},properties:{checked:true}});
  assert.equal(f.element.checkValidity(),true);assert.equal(f.element.hasAttribute('invalid'),true);assert.equal(f.element._control.getAttribute('aria-invalid'),'true');assert.deepEqual(f.form.flags,{});
  bridge.updateNativeComponent(f.element,{attributes:{name:'choice',required:true},properties:{checked:true}});
  assert.equal(f.element.hasAttribute('invalid'),false);assert.equal(f.element._control.getAttribute('aria-invalid'),'false');assert.equal(f.form.value,'on');
 }finally{f.close();}
});
for(const[tag,event]of [['x-checkbox','checkbox-invalid'],['x-toggle','toggle-invalid']])test(tag+' keeps controlled invalid and emits one actual constraint error per validation',()=>{
 const f=fixture(tag,{attributes:{name:'choice',required:true},properties:{checked:false}},[{event,action:'invalid',payload:{message:'detail.message'}}]);
 try{
  const control=f.element._control||f.element.control;
  assert.equal(f.element.hasAttribute('invalid'),false);assert.equal(control.getAttribute('aria-invalid'),'true');
  assert.equal(f.element.reportValidity(),false);assert.equal(f.events.length,1);assert.ok(f.events[0].payload.message);
  bridge.updateNativeComponent(f.element,{attributes:{name:'choice',required:true,invalid:true},properties:{checked:true}});
  assert.equal(f.element.checkValidity(),true);assert.equal(f.element.hasAttribute('invalid'),true);assert.equal(control.getAttribute('aria-invalid'),'true');assert.deepEqual(f.form.flags,{});
  bridge.updateNativeComponent(f.element,{attributes:{name:'choice',required:true},properties:{checked:true}});
  assert.equal(f.element.hasAttribute('invalid'),false);assert.equal(control.getAttribute('aria-invalid'),'false');assert.equal(f.form.value,'on');
 }finally{f.close();}
});
test.after(()=>{assert.deepEqual(errors,[]);dom.window.close();});
