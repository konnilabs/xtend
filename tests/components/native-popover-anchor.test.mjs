// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{JSDOM}=require('jsdom');
const dom=new JSDOM('<!doctype html><main></main><aside id="foreign">foreign</aside>',{url:'http://localhost/',pretendToBeVisual:true});
for(const name of ['window','document','HTMLElement','Element','Node','Event','CustomEvent','MutationObserver','customElements','DOMParser','AbortController','AbortSignal'])globalThis[name]=dom.window[name];
globalThis.getComputedStyle=window.getComputedStyle.bind(window);
const {compileRmtxSource}=require('../../tools/rmt-language/rmtx-compiler'),port=require('../../tools/xtensions/native-managed-view-projection'),bridge=require('../../tools/xtensions/native-component-managed');
const {createRmtDomDescriptorRenderer,RMT_DOM_DESCRIPTOR_RENDERER_API_VERSION}=await import('../../xtendrmt/rmt-dom-descriptor-renderer.js');
const {evaluateRmtEventCondition}=await import('../../xtendrmt/rmt-event-routing-runtime.js');
const {default:XPopover}=await import('../../components/xpopover.definition.js');customElements.define('x-popover',XPopover);let sequence=0;
function fixture(initialAnchor=null,{repeated=false}={}){
 const rows=[{id:1},{id:'1'}];
 const compiled=compileRmtxSource(`import {RMT,model,item} from '@ccslabs/xtend/rmt-language/rmtx';export default <RMT.Program id="anchor${++sequence}"><RMT.State id="ui" type="object" initial={${JSON.stringify({anchor:initialAnchor,open:initialAnchor!==null,placement:'bottom'})}}/><RMT.State id="rows" type="array" initial={${JSON.stringify(rows)}}/><RMT.Action id="open"/><RMT.Action id="close"/><RMT.Surface id="owned"><RMT.View>${repeated?'<RMT.Repeat from={model.rows} keyBy={item.id}>':''}<RMT.Element ref="anchor" tag="button" attributes={{type:'button'}}><RMT.Text value="Anchor"/></RMT.Element><RMT.Component ref="popover" tag="x-popover" attributes={{anchor:model.ui.anchor,open:model.ui.open,placement:model.ui.placement}}><RMT.On event="popover-opened" action="open" payload={{}}/><RMT.On event="popover-closed" action="close" payload={{}}/></RMT.Component>${repeated?'</RMT.Repeat>':''}<RMT.Element ref="later" tag="button" attributes={{type:"button","data-anchor-later":"yes"}}/></RMT.View></RMT.Surface><RMT.Surface id="other"><RMT.View><RMT.Element ref="foreign" tag="button"/></RMT.View></RMT.Surface></RMT.Program>`,{syntaxVersion:'8.0.0'});
 assert.equal(compiled.ok,true,JSON.stringify(compiled.diagnostics));const artifact=compiled.orchestrationArtifacts,root=document.createElement('div');document.querySelector('main').append(root);
 let active=true,current=true,renderer;const intents=[],requests=[];
 const registry=port.createNativeComponentRegistry(artifact,{nativeRuntimeHost:{resolve(binding){return{owner:{documentId:artifact.render.nativeView.documentId,surfaceId:binding.surfaceId,controllerId:'owner',generation:1},isCurrent:()=>current,isActive:()=>active,ports:{isNativeEventEnabled(id){const event=artifact.events.find(row=>row.id===id);assert.ok(event);return evaluateRmtEventCondition(event.condition,{modelReader:{snapshot:()=>({states:{ui:state,rows},selectors:{}})}});},dispatch(capability,args,lease){assert.equal(capability,'overlay.acquire');const result=renderer.createNativeOverlayLease(lease.element,args,{root,owner:lease.owner,isCurrent:lease.isCurrent,signal:lease.signal});requests.push({args,lease,result});return result;},dispatchValidatedIntent(action,payload){intents.push({action,payload});},onError(error){throw error;}}};}}});
 renderer=createRmtDomDescriptorRenderer({documentTarget:document,componentRegistry:registry});let state={anchor:initialAnchor,open:initialAnchor!==null,placement:'bottom'};
 const render=patch=>{state={...state,...patch};const descriptor=port.materializeNativeManagedView(artifact,{states:{ui:state,rows},selectors:{}});renderer.commit({operation:'reconcile-children',target:root,descriptors:Array.isArray(descriptor)?descriptor:[descriptor],context:{componentRegistry:registry}});};render({});
 const element=root.querySelector('x-popover'),anchor=root.querySelector('button'),context=bridge.resolveManagedComponent(element);
 anchor.getBoundingClientRect=()=>({x:100,y:100,left:100,right:180,top:100,bottom:140,width:80,height:40});element._panel.getBoundingClientRect=()=>({width:40,height:20});
 return{root,element,anchor,context,elements:[...root.querySelectorAll('x-popover')],intents,requests,render,renderer,suspend(){active=false;registry.synchronizeNativeComponents();},resume(){active=true;registry.synchronizeNativeComponents();},close(){current=false;renderer.dispose(root);root.remove();}};
}
test('explicit authored Popover ref uses the actual canonical Renderer and preserves Model authority',()=>{
 const f=fixture();try{
  assert.equal(RMT_DOM_DESCRIPTOR_RENDERER_API_VERSION,'2.7.0');f.render({anchor:'anchor',open:true});
  const record=f.requests.find(row=>row.args.schema==='xtend.rmt.native-popover-anchor-request.v1');assert.ok(record);assert.equal(record.result.schema,'xtend.rmt.native-popover-anchor-lease.v1');assert.equal(record.result.apiVersion,'1.0.0');assert.equal(f.element._panel.style.left,'120px');assert.equal(f.element._panel.style.top,'148px');
  f.render({placement:'right'});assert.equal(f.element._panel.style.left,'188px');assert.equal(f.element._panel.style.top,'110px');
  const activate=new window.MouseEvent('click',{bubbles:true,cancelable:true});f.anchor.dispatchEvent(activate);assert.equal(activate.defaultPrevented,true);assert.equal(f.intents.length,1);assert.equal(f.intents[0].action,'close');assert.equal(f.element.hasAttribute('open'),true,'A gesture requests the Model; it cannot mutate its controlled open state');
 }finally{f.close();}
});
test('Popover anchor subport rejects unknown fields, foreign refs, keys and receivers without weakening old overlays',()=>{
 const f=fixture();try{
  const options={root:f.root,owner:f.context.owner,isCurrent:f.context.isCurrent,signal:f.context.activitySignal};
  const request={schema:'xtend.rmt.native-popover-anchor-request.v1',apiVersion:'1.0.0',ref:'anchor'};
  for(const bad of [{...request,ref:'#foreign'},{...request,ref:'foreign'},{...request,keys:[1]},{...request,selector:'button'},{...request,apiVersion:'0.0.0'}])assert.throws(()=>f.renderer.createNativeOverlayLease(f.element,bad,options),/anchor|overlay|ref|key/i);
  assert.throws(()=>f.renderer.createNativeOverlayLease(f.anchor,request,options),/anchor|overlay|owner/i);
  let reads=0;const accessor={...request};Object.defineProperty(accessor,'ref',{enumerable:true,get(){reads++;return'anchor';}});assert.throws(()=>f.renderer.createNativeOverlayLease(f.element,accessor,options),/own data/i);assert.equal(reads,0);
  const inherited=Object.create({get ref(){reads++;return'anchor';}});Object.assign(inherited,{schema:request.schema,apiVersion:request.apiVersion});assert.throws(()=>f.renderer.createNativeOverlayLease(f.element,inherited,options),/own closed record/i);assert.equal(reads,0);
  const keys=[];Object.defineProperty(keys,'0',{enumerable:true,get(){reads++;return 1;}});assert.throws(()=>f.renderer.createNativeOverlayLease(f.element,{...request,keys},options),/data tuple/i);assert.equal(reads,0);
  assert.throws(()=>f.render({anchor:'#foreign'}),/authored ref/i);assert.notEqual(f.element.getAttribute('anchor'),'#foreign');
  assert.equal(typeof f.renderer.createNativeOverlayLease(f.element,{open:true,modal:false},options).release,'function');
  const held=f.renderer.createNativeOverlayLease(f.element,request,options),other=document.createElement('div');document.body.append(other);other.append(f.anchor);assert.equal(held.isCurrent(),false);assert.throws(()=>held.measure(),/stale/i);f.anchor.click();assert.equal(f.intents.length,0);other.remove();
 }finally{f.close();}
});
test('held Popover anchor work cannot cross suspend/resume, removed refs or disposal',()=>{
 const f=fixture();try{
  f.render({anchor:'anchor',open:true});const record=f.requests.find(row=>row.args.schema==='xtend.rmt.native-popover-anchor-request.v1'),lease=record.result;
  f.suspend();assert.equal(lease.isCurrent(),false);assert.throws(()=>lease.measure(),/stale/i);f.anchor.click();assert.equal(f.intents.length,0);
  f.resume();f.render({});assert.equal(lease.isCurrent(),false);f.anchor.click();assert.equal(f.intents.length,1);
  f.close();f.anchor.click();assert.equal(f.intents.length,1);assert.equal(f.context.isCurrent(),false);
 }finally{f.close();}
});
test('initial anchor may resolve a following authored sibling only after the actual committed view',async()=>{
 const f=fixture('later');try{await Promise.resolve();await Promise.resolve();const record=f.requests.find(row=>row.args.schema==='xtend.rmt.native-popover-anchor-request.v1'&&row.args.ref==='later'&&row.result);assert.ok(record);assert.equal(record.result.isCurrent(),true);const later=f.root.querySelector('[data-anchor-later]');later.click();assert.equal(f.intents.length,1);assert.equal(f.intents[0].action,'close');}finally{f.close();}
});
test('typed repeated Popover refs remain in their exact captured element-key tuple',()=>{
 const f=fixture(null,{repeated:true});try{
  assert.equal(f.elements.length,2);assert.deepEqual(f.context.keys,[1]);assert.deepEqual(bridge.resolveManagedComponent(f.elements[1]).keys,['1']);
  f.render({anchor:'anchor',open:true});
  assert.equal(f.requests.filter(row=>row.args.schema==='xtend.rmt.native-popover-anchor-request.v1').length,2);
  const options={root:f.root,owner:f.context.owner,isCurrent:f.context.isCurrent,signal:f.context.activitySignal};
  assert.throws(()=>f.renderer.createNativeOverlayLease(f.element,{schema:'xtend.rmt.native-popover-anchor-request.v1',apiVersion:'1.0.0',ref:'anchor',keys:['1']},options),/typed element keys/i);
  assert.equal(f.intents.length,0);f.anchor.click();assert.equal(f.intents.length,1);
 }finally{f.close();}
});
test.after(()=>dom.window.close());
