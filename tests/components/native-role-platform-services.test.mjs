import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createMaracaNativeManagedRuntime} from '../../xtend-maraca/native-managed-runtime.mjs';
import * as state from '../../xtendrmt/rmt-state-selector-runtime.js';
import * as action from '../../xtendrmt/rmt-action-effect-runtime.js';
import * as app from '../../xtendrmt/rmt-app-runtime.js';
import * as renderer from '../../xtendrmt/rmt-dom-descriptor-renderer.js';
import * as viewProjection from '../../xtendrmt/rmt-maraca-view-projection-adapter.js';
import * as presentation from '../../xtendrmt/rmt-presentation-effect-adapter.js';
import * as events from '../../xtendrmt/rmt-event-routing-runtime.js';
import * as surfaces from '../../xtendrmt/rmt-surface-resource-graph-runtime.js';
import * as surfaceController from '../../components/xsurfacemanager-controller.js';
import * as kernel from '../../xtendrmt/rmt-kernel-orchestration-controller.js';
import * as kernelRuntime from '../../xtendrmt/rmt-runtime.esm.js';
import {createRmtKernelScheduler} from '../../xtendrmt/rmt-kernel-scheduler.js';
const require=createRequire(import.meta.url),{JSDOM,VirtualConsole}=require('jsdom');
const {createMaracaBuildPlan}=require('../../xtend-maraca');
const {createXtendFabric}=require('../../fabric/xtend-fabric');
const nativePort=require('../../tools/xtensions/native-managed-view-projection').NATIVE_MANAGED_VIEW_RUNTIME;
const {resolveManagedComponent}=require('../../tools/xtensions/native-component-managed');
const errors=[],virtualConsole=new VirtualConsole();virtualConsole.on('jsdomError',error=>errors.push(error.message));
const dom=new JSDOM('<!doctype html><html><body><aside id="foreign-root">untouched</aside></body></html>',{pretendToBeVisual:true,url:'http://localhost/',virtualConsole});
for(const name of ['window','document','HTMLElement','Element','Node','Event','CustomEvent','KeyboardEvent','customElements','MutationObserver','DOMParser','ShadowRoot','AbortController','AbortSignal'])globalThis[name]=dom.window[name];
globalThis.getComputedStyle=dom.window.getComputedStyle.bind(dom.window);
globalThis.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
window.ResizeObserver=globalThis.ResizeObserver;window.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
window.__nativeRoleNodeEnvironment=true;
window.__nativeRolePointerCaptures=new WeakMap();
dom.window.HTMLElement.prototype.setPointerCapture=function(id){const calls=window.__nativeRolePointerCaptures.get(this)||[];calls.push(id);window.__nativeRolePointerCaptures.set(this,calls);};
// ROLE_BROWSER_BODY
const {roleCase}=await import('../../development/rmtx-a06/native-component-catalog/acceptance/role-ledger.mjs');
const {managedPlatformBinding}=await import('../../components/native-platform.js');
const tags=['x-surface-region','x-surface-window','x-side-panel','x-surface-manager','x-surface-portal','x-router'];
const files=['xsurfaceregion','xsurfacewindow','xsidepanel','xsurfacemanager','xsurfaceportal','xrouter'];
const definitions=await Promise.all([import('../../components/xsurfaceregion.definition.js'),import('../../components/xsurfacewindow.definition.js'),import('../../components/xsidepanel.definition.js'),import('../../components/xsurfacemanager.definition.js'),import('../../components/xsurfaceportal.definition.js'),import('../../components/xrouter.definition.js')]);
const modules=new Map(tags.map((tag,index)=>[tag,definitions[index]]));
const rootDir=new URL('../../',import.meta.url).pathname;
let sequence=0;
function define(tag){const module=modules.get(tag);for(const [name,constructor]of module.nativeDependencies||[])if(!customElements.get(name))customElements.define(name,constructor);const constructor=module.default;assert.equal(typeof constructor,'function',tag+' exports its pure constructor');if(!customElements.get(tag))customElements.define(tag,constructor);else assert.ok(customElements.get(tag)===constructor,'shared Classic/managed constructor');}
function sourceFor(tag,options={}){
 const kind=options.kind||(tag==='x-surface-window'?'window':tag==='x-side-panel'?'side-panel':'region');
 const attributes=options.attributesExpression?` attributes={${options.attributesExpression}}`:options.attributes===undefined?'':` attributes={${JSON.stringify(options.attributes)}}`;
 const properties=options.properties===undefined?'':` properties={${JSON.stringify(options.properties)}}`;
 const portal=tag==='x-surface-portal'?`<RMT.Portal id="ownedPortal" root="#${options.rootId}" layer="surface"/>`:'';
 const effect=options.command?`<RMT.Action id="run"><RMT.Effect kind="component-command" target="owner.platform" command=${JSON.stringify(options.command)} args={${JSON.stringify(options.args||{})}}/></RMT.Action>`:'';
 const on=tag==='x-router'?'<RMT.On event="route-changed" action="routeChanged" payload={{path:"detail.path"}}/>':'';
 const lifecycle=options.lifecycle?'<RMT.Suspend target="owner" when={model.ui.suspended}/><RMT.Resume target="owner" when={model.ui.resume}/>' : '';
 return `import {RMT,model,input} from '@ccslabs/xtend/rmt-language/rmtx';
 export default <RMT.Program id="native.platform"><RMT.State id="ui" type="object" initial={{path:'',enabled:false,suspended:false,resume:false}}/><RMT.Action id="routeChanged"><RMT.Input name="path" type="string"/><RMT.Reduce state="ui" path="path" value={input.path}/></RMT.Action><RMT.Action id="setFlag"><RMT.Input name="value" type="boolean"/><RMT.Reduce state="ui" path="enabled" value={input.value}/></RMT.Action><RMT.Action id="replaceUi"><RMT.Input name="ui" type="object"/><RMT.Reduce state="ui" value={input.ui}/></RMT.Action>${portal}${effect}<RMT.Surface id="owner" kind=${JSON.stringify(kind)} component="section"${tag==='x-surface-portal'?' portal="ownedPortal"':''}><RMT.Lane name="visible"><RMT.Mount target="owner"/>${lifecycle}</RMT.Lane><RMT.View><RMT.Component tag=${JSON.stringify(tag)} ref="platform"${attributes}${properties}>${on}${options.children||''}</RMT.Component></RMT.View></RMT.Surface></RMT.Program>`;
}
function historyHost(){const host=new dom.window.EventTarget();host.currentPath='/';host.calls=[];host.canNavigate=href=>href==='/next'||href==='/';host.snapshot=()=>({currentPath:host.currentPath});host.navigate=async(href,options)=>{host.calls.push({href,options});window.history[options.replace?'replaceState':'pushState'](options.state||null,'',href);host.currentPath=window.location.pathname;host.dispatchEvent(new dom.window.Event('route-changed'));return{path:host.currentPath};};return host;}
async function fixture(tag,options={}){
 const id=++sequence,root=document.createElement('main');root.id='native-platform-root-'+id;document.body.append(root);
 const attributes=typeof options.attributes==='function'?options.attributes(id,root):options.attributes;
 const text=sourceFor(tag,{...options,attributes,rootId:root.id});
 const plan=createMaracaBuildPlan({filePath:'tests/maraca/native-platform.rmtx',sourceText:text,rmtxSyntaxVersion:'8.0.0',orchestration:'strict',kernel:'strict',hydration:'off',validation:'off',transitions:'off',services:false,pwa:false},{rootDir,inspectToolchain:false});
 if(!plan.ok&&options.expectedFailure){root.remove();return{error:new Error(JSON.stringify(plan.diagnostics)),root,plan};}
 assert.equal(plan.ok,true,JSON.stringify(plan.diagnostics));
 const scheduler=createRmtKernelScheduler({preferPostTask:false}),controller=surfaceController.createSurfaceController({managerId:'native-platform-controller-'+id}),fabric=createXtendFabric();
 const foreign=controller.registerSurface({id:'foreign',type:'region',label:'Foreign',manager:controller.managerId});assert.equal(foreign.ok,true);
 const routerHost=options.routerHost||(tag==='x-router'?historyHost():undefined);
 const componentRegistry={async ensureTags(list){for(const name of list)define(name);},async hydrate(_root,list,metadata){await this.ensureTags(list);for(const target of metadata.targets||[])assert.ok(resolveManagedComponent(target));return null;}};
 const runtime=createMaracaNativeManagedRuntime({plan,root,fabric,scheduler,nativeViewRuntimePort:nativePort,componentRegistry,surfaceController:controller,routerHost,windowTarget:window,
  viewProjectionPort:viewProjection.createRmtMaracaViewProjectionAdapter({root,documentTarget:document}),moduleApis:{state,action,app,renderer,viewProjection,presentation,events,surfaces,surfaceController,kernelRuntime,kernel}});
 let closed=false;
 async function close(){if(closed)return;closed=true;await runtime.dispose();await runtime.whenXTensionsIdle();assert.ok(controller.readSnapshot({includeDestroyed:true}).surfaces.some(row=>row.id==='foreign'),'borrowed Controller and foreign record survive app cleanup');assert.equal(controller.registerSurface({id:'after-app-dispose',type:'region',manager:controller.managerId}).ok,true,'borrowed Controller remains usable');controller.dispose();scheduler.dispose();fabric.dispose();root.remove();}
 try{await runtime.boot();}catch(error){await close();if(options.expectedFailure)return{error,root,plan,controller};throw error;}
 if(options.expectedFailure){await close();assert.fail('forged native platform config was admitted');}
 const element=root.querySelector(tag);assert.ok(element,tag+' actual element mounted');const context=resolveManagedComponent(element);assert.ok(context?.isActive(),tag+' has actual admitted Controller scope');
 return{tag,plan,root,runtime,controller,fabric,scheduler,element,context,routerHost,close};
}
function record(f){return f.controller.readSnapshot({includeDestroyed:true}).surfaces.find(row=>row.id==='owner');}
async function assertScheduled(f,command){await new Promise(resolve=>setTimeout(resolve,0));const definition=f.plan.orchestration.artifact.render.nativeView.bindings.find(row=>row.ref==='platform'),operation=nativePort.resolveNativePlatformOperation(f.plan.orchestration.artifact,definition.declarationId,command);assert.ok(f.runtime.snapshot().kernel.fibers.some(row=>row.fiber===operation.fiberId),'actual Kernel fiber '+operation.fiberId);assert.ok(f.fabric.getFibers().some(row=>row.id===operation.fiberId&&row.status==='completed'&&typeof row.metadata?.schedulerJobId==='string'),'same declared operation delegated to Fabric');assert.equal(f.runtime.snapshot().kernel.fallbackCount,0);}

const {xtendState:roleClassicState}=await import('../../components/xtend-state.definition.js');
const catalogue=require('../../tools/rmt-language/rmtx-native-components-v2.json').components;
const platformEntries=catalogue.filter(row=>row.role==='platform');
const delay=()=>new Promise(resolve=>setTimeout(resolve,0));
function platformCase(tag,category,members,id,body){roleCase(test,{tag,category,members,id},body);}
const commandArguments={open:{},close:{reason:'role-acceptance'},focus:{},restore:{},update:{label:'Accepted controlled label',bounds:{x:12,y:24,width:440,height:300,minWidth:100,minHeight:90,maxWidth:900,maxHeight:800}},minimize:{},maximize:{},move:{x:35,y:45},resize:{x:22,y:33,width:460,height:310,minWidth:120,minHeight:100,maxWidth:950,maxHeight:850},pin:{},unpin:{},collapse:{},expand:{mode:'docked'},dock:{mode:'docked',placement:'left'},snapshot:{},canNavigate:{href:'/next'},navigate:{href:'/next',state:{selected:1},replace:true}};
for(const component of platformEntries){
 const tag=component.tag;
 platformCase(tag,'definition',['implementation'],'actual-prepared-class',async proof=>{
  const f=await fixture(tag,tag==='x-router'?{properties:{routes:[{path:'/'},{path:'/next'}]}}:{});
  try{proof.equal(f.element.constructor,modules.get(tag).default);proof.ok(f.context.isActive());proof.equal(managedPlatformBinding(f.element).controller,f.controller);}
  finally{await f.close();}
 });
 for(const member of Object.keys(component.attributes))platformCase(tag,'attributes',[member],'controlled-'+member,async proof=>{
  if(['draggable','resizable','closable','collapsible','collapsable','pinnable'].includes(member)){
   const f=await fixture(tag,{attributesExpression:`{${JSON.stringify(member)}:model.ui.enabled}`});
   try{
    const capabilities=[...record(f).capabilities];proof.equal(f.element.hasAttribute(member),false);
    await f.runtime.dispatchCommand('setFlag',{value:true});proof.equal(f.element.hasAttribute(member),true);
    const button=member==='closable'?f.element._closeButton:member==='pinnable'?f.element._pinButton:['collapsible','collapsable'].includes(member)?f.element._collapseButton:null;
    if(button)proof.equal(button.hidden,false);
    if(member==='draggable'){
     const before=record(f).bounds.x;f.element._titlebar.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));await delay();await f.runtime.whenXTensionsIdle();proof.ok(record(f).bounds.x>before);await assertScheduled(f,'move');
    }
    if(member==='resizable'){
     const handle=f.element._resizeHandle,beforeWidth=record(f).bounds.width;
     if(window.__nativeRoleNodeEnvironment){const event=new dom.window.Event('pointerdown',{bubbles:true,cancelable:true});for(const [key,value]of Object.entries({pointerId:7,clientX:10,clientY:10}))Object.defineProperty(event,key,{value});handle.dispatchEvent(event);proof.deepEqual(window.__nativeRolePointerCaptures.get(handle),[7]);proof.ok(f.element._resize);f.element._handlePointerMove({clientX:60,clientY:50});f.element._handlePointerUp();}
     else{proof.equal(typeof globalThis.__nativeRolePointerGesture,'function');const result=await globalThis.__nativeRolePointerGesture({rootId:f.root.id,tag,dx:50,dy:40});proof.equal(result.completed,true);}
     await delay();await f.runtime.whenXTensionsIdle();await assertScheduled(f,'resize');proof.ok(record(f).bounds.width>0);if(!window.__nativeRoleNodeEnvironment)proof.ok(record(f).bounds.width!==beforeWidth,'Actual browser resize must change canonical bounds');
    }
    await f.runtime.dispatchCommand('setFlag',{value:false});proof.equal(f.element.hasAttribute(member),false);if(button)proof.equal(button.hidden,true);proof.deepEqual(record(f).capabilities,capabilities);
   }finally{await f.close();}
  }else{
   const attributes=member==='surface-id'?{'surface-id':'owner'}:member==='manager-id'?(id=>({'manager-id':'native-platform-controller-'+id})):member==='role'?{role:'region'}:undefined;
   const f=await fixture(tag,{attributes});
   try{
    if(member==='surface-id')proof.equal(f.element.getAttribute(member),'owner');
    else if(member==='manager-id')proof.equal(f.element.getAttribute(member),f.controller.managerId);
    else if(member==='role'){proof.equal(f.element.getAttribute(member),'region');proof.equal(f.element._region.getAttribute('role'),'region');}
    else{const policy=managedPlatformBinding(f.element).policySnapshot();const fields={'portal-id':'id','for':'target','policy':'policy','layer':'layer','z-index-start':'zIndexStart','z-step':'zStep'};proof.ok(Object.hasOwn(fields,member));proof.equal(f.element.getAttribute(member),String(policy[fields[member]]));}
    proof.equal(f.controller.readSnapshot({includeDestroyed:true}).surfaces.find(row=>row.id==='foreign').label,'Foreign');
   }finally{await f.close();}
  }
 });
 for(const command of Object.keys(component.commands))platformCase(tag,'commands',[command],'actual-kernel-'+command,async proof=>{
  proof.ok(Object.hasOwn(commandArguments,command),'Every advertised command needs explicit semantic input');
  const f=await fixture(tag,tag==='x-router'?{properties:{routes:[{path:'/'},{path:'/next'}]}}:{});
  try{
   const binding=managedPlatformBinding(f.element);
   const args=tag==='x-surface-portal'?{}:commandArguments[command];
   const result=await binding.command(command,args);await delay();await f.runtime.whenXTensionsIdle();
   if(command==='snapshot')proof.deepEqual(result.surfaces.map(row=>row.id),['owner']);
   else if(command==='canNavigate'){proof.equal(result,true);proof.equal(await binding.command(command,{href:'https://foreign.invalid/'}),false);}
   else{
    await assertScheduled(f,command);const row=record(f);
    if(command==='close')proof.equal(row.status,'closed');
    if(command==='open'||command==='restore')proof.equal(row.status,'open');
    if(command==='focus')proof.equal(f.controller.readSnapshot().activeSurfaceId,'owner');
    if(command==='minimize')proof.equal(row.minimized,true);
    if(command==='maximize')proof.equal(row.maximized,true);
    if(command==='pin')proof.equal(row.pinned,true);
    if(command==='unpin')proof.equal(row.pinned,false);
    if(command==='collapse')proof.equal(row.collapsed,true);
    if(command==='expand')proof.equal(row.collapsed,false);
    if(command==='dock'){proof.equal(row.mode,'docked');proof.equal(row.placement,'left');}
    if(command==='move'){proof.equal(row.bounds.x,35);proof.equal(row.bounds.y,45);}
    if(command==='resize'){for(const [key,value]of Object.entries(args))if(!key.startsWith('max'))proof.equal(row.bounds[key],value);}
    if(command==='update'&&tag!=='x-surface-portal'){proof.equal(row.label,args.label);for(const [key,value]of Object.entries(args.bounds))if(!key.startsWith('max'))proof.equal(row.bounds[key],value);}
    if(command==='update'&&tag==='x-surface-portal')proof.equal(binding.policySnapshot().id,'ownedPortal');
    if(command==='navigate'){proof.equal(f.routerHost.calls.length,1);proof.equal(f.runtime.snapshot().state.states.ui.path,'/next');proof.deepEqual(f.routerHost.calls[0].options.state,{selected:1});proof.equal(f.routerHost.calls[0].options.replace,true);}
   }
   proof.equal(f.controller.readSnapshot({includeDestroyed:true}).surfaces.find(row=>row.id==='foreign').label,'Foreign');
  }finally{await f.close();if(tag==='x-router')window.history.replaceState(null,'','/');}
 });
 platformCase(tag,'slotsAndOwnership',['owner','foreignOwner','generation',...(component.slots||[]).map(name=>'slot:'+name)],'all-authored-slots-and-revoked-generations',async proof=>{
  const childrenSource=(component.slots||[]).map(name=>{const node=`<RMT.Element tag="span" attributes={{'data-role-slot':${JSON.stringify(name)}}}><RMT.Text value=${JSON.stringify('Original '+name)}/></RMT.Element>`;return name==='default'?node:`<RMT.Slot name=${JSON.stringify(name)}>${node}</RMT.Slot>`;}).join('');
  const f=await fixture(tag,{lifecycle:true,children:childrenSource,...(tag==='x-router'?{properties:{routes:[{path:'/'},{path:'/next'}]}}:{})});
  try{
   proof.ok(f.context.isCurrent());proof.equal(f.element.parentNode.closest('main'),f.root);
   const children=[];
   for(const name of component.slots||[]){const child=f.element.querySelector(`[data-role-slot="${name}"]`);proof.ok(child,'The original child must be authored through RMTX');children.push(child);proof.equal(child.parentNode,f.element);}
   const held=managedPlatformBinding(f.element),command=tag==='x-router'?'canNavigate':tag==='x-surface-manager'?'snapshot':tag==='x-surface-portal'?'update':'focus',args=tag==='x-router'?{href:'/next'}:{};
   const outsider=document.getElementById('foreign-root');proof.equal(outsider.textContent,'untouched');
   await f.runtime.dispatchCommand('replaceUi',{ui:{path:'',enabled:false,suspended:true,resume:false}});await proof.rejects(()=>held.command(command,args),/released|abort|inactive|stale|disposed/);
   await f.runtime.dispatchCommand('replaceUi',{ui:{path:'',enabled:false,suspended:false,resume:true}});proof.equal(f.root.querySelector(tag),f.element);proof.ok(managedPlatformBinding(f.element)!==held);for(const child of children)proof.equal(child.parentNode,f.element);await proof.rejects(()=>held.command(command,args),/released|abort|inactive|stale|disposed/);proof.equal(outsider.textContent,'untouched');
  }finally{await f.close();}
 });
 platformCase(tag,'browserLifecycle',['suspend','resume','dispose','lateWork'],'owned-lifetime-and-held-work',async proof=>{
  const f=await fixture(tag,{lifecycle:true,...(tag==='x-router'?{properties:{routes:[{path:'/'},{path:'/next'}]}}:{})});
  const held=managedPlatformBinding(f.element),command=tag==='x-router'?'canNavigate':tag==='x-surface-manager'?'snapshot':tag==='x-surface-portal'?'update':'focus',args=tag==='x-router'?{href:'/next'}:{};
  try{const signal=f.context.activitySignal;await f.runtime.dispatchCommand('replaceUi',{ui:{path:'',enabled:false,suspended:true,resume:false}});proof.equal(signal.aborted,true);proof.equal(f.context.isAlive(),true);await f.runtime.dispatchCommand('replaceUi',{ui:{path:'',enabled:false,suspended:false,resume:true}});proof.equal(f.context.isActive(),true);await proof.rejects(()=>held.command(command,args),/released|abort|inactive|stale|disposed/);await f.close();proof.equal(f.context.isAlive(),false);await proof.rejects(()=>held.command(command,args),/released|abort|inactive|stale|disposed/);}
  finally{await f.close();}
 });
 platformCase(tag,'classicCompatibility',['sharedImplementation','managedIsolation'],'shared-pure-definition-without-classic-escape',async proof=>{
  const before=xtendStateSnapshotForRoles();const f=await fixture(tag,tag==='x-router'?{properties:{routes:[{path:'/'},{path:'/next'}]}}:{});
  try{proof.equal(f.element.constructor,modules.get(tag).default);proof.ok(resolveManagedComponent(f.element));const events=[];const listener=e=>events.push(e);document.addEventListener('surface-window-command',listener);try{await managedPlatformBinding(f.element).command(tag==='x-surface-manager'?'snapshot':tag==='x-router'?'canNavigate':tag==='x-surface-portal'?'update':'focus',tag==='x-router'?{href:'/next'}:{});proof.equal(events.length,0);}finally{document.removeEventListener('surface-window-command',listener);}proof.equal(document.querySelector('#foreign-root').textContent,'untouched');proof.equal(xtendStateSnapshotForRoles(),before);}
  finally{await f.close();}
 });
 platformCase(tag,'state',['modelOwned','ephemeralOnly','noClassicWrites','validatedModelReturn'],'authoritative-controller-and-canonical-model',async proof=>{
  const f=await fixture(tag,tag==='x-router'?{properties:{routes:[{path:'/'},{path:'/next'}]}}:{});
  try{const before=JSON.stringify(f.runtime.snapshot().state.states);proof.equal(managedPlatformBinding(f.element).controller,f.controller);proof.equal(record(f).id,'owner');const oldFocus=f.element.shadowRoot?.activeElement;f.element.focus();proof.equal(JSON.stringify(f.runtime.snapshot().state.states),before);proof.equal(f.controller.readSnapshot({includeDestroyed:true}).surfaces.find(row=>row.id==='foreign').label,'Foreign');if(tag==='x-router'){await managedPlatformBinding(f.element).command('navigate',{href:'/next'});await delay();proof.equal(f.runtime.snapshot().state.states.ui.path,'/next');proof.equal(f.runtime.snapshot().actions.filter(row=>row.id==='routeChanged').length,1);}else{await managedPlatformBinding(f.element).command(tag==='x-surface-manager'?'snapshot':tag==='x-surface-portal'?'update':'focus',{});proof.equal(JSON.stringify(f.runtime.snapshot().state.states),before);}}
  finally{await f.close();if(tag==='x-router')window.history.replaceState(null,'','/');}
 });
 for(const capability of component.capabilities)platformCase(tag,'resources',[capability],'actual-scoped-'+capability,async proof=>{
  const f=await fixture(tag,tag==='x-router'?{properties:{routes:[{path:'/'},{path:'/next'}]}}:{});
  try{const binding=managedPlatformBinding(f.element);proof.equal(binding.controller,f.controller);proof.equal(record(f).id,'owner');const command=capability==='router.navigate'?'navigate':capability==='router.read'||capability==='router.bind'?'canNavigate':capability==='surface.snapshot'||capability==='surface.manager.bind'?'snapshot':capability.startsWith('surface.portal.')?'update':'focus';await binding.command(command,tag==='x-router'?{href:'/next'}:{});if(!['snapshot','canNavigate'].includes(command))await assertScheduled(f,command);proof.equal(f.controller.readSnapshot({includeDestroyed:true}).surfaces.find(row=>row.id==='foreign').label,'Foreign');await proof.rejects(()=>binding.command(command,{...commandArguments[command],surfaceId:'foreign'}),/unsupported|field|declaration/);}
  finally{await f.close();if(tag==='x-router')window.history.replaceState(null,'','/');}
 });
}
function xtendStateSnapshotForRoles(){const snapshot=roleClassicState.snapshot();assert.ok(snapshot.data&&typeof snapshot.data==='object');return JSON.stringify(Object.fromEntries(Object.entries(snapshot.data).filter(([key])=>!key.startsWith('rmt.native.'))));}
platformCase('x-router','properties',['routes'],'captured-routes-and-rejected-authority-fields',async proof=>{
 const f=await fixture('x-router',{properties:{routes:[{path:'/'},{path:'/next',id:'next',title:'Next page'}]}});try{proof.equal(f.element.routes[1].title,'Next page');proof.equal(await managedPlatformBinding(f.element).command('canNavigate',{href:'/next'}),true);await proof.rejects(()=>managedPlatformBinding(f.element).command('navigate',{href:'/outside'}),/outside/);proof.equal(f.routerHost.calls.length,0);}finally{await f.close();}
});
platformCase('x-router','events',['route-changed'],'genuine-history-event-to-one-validated-action',async proof=>{
 const f=await fixture('x-router',{properties:{routes:[{path:'/'},{path:'/next'}]}});try{const before=f.runtime.snapshot().actions.length;await managedPlatformBinding(f.element).command('navigate',{href:'/next'});await delay();proof.equal(f.runtime.snapshot().state.states.ui.path,'/next');proof.equal(f.runtime.snapshot().actions.length,before+1);proof.equal(f.runtime.snapshot().actions.at(-1).id,'routeChanged');}finally{await f.close();window.history.replaceState(null,'','/');}
});

for(const tag of ['x-surface-region','x-surface-window','x-side-panel'])for(const command of tag==='x-surface-region'?['update']:['update','resize'])platformCase(tag,'commands',[command],'maximum-constraints-'+command,async proof=>{
 const f=await fixture(tag);try{const binding=managedPlatformBinding(f.element);const limits={width:900,height:700,minWidth:100,minHeight:90,maxWidth:360,maxHeight:240};await binding.command(command,command==='update'?{bounds:limits}:limits);proof.equal(record(f).bounds.width,360);proof.equal(record(f).bounds.height,240);proof.deepEqual(Object.keys(record(f).bounds).sort(),['x','y','width','height','minWidth','minHeight'].sort());await binding.command(command,command==='update'?{bounds:{width:800,height:600}}:{width:800,height:600});proof.equal(record(f).bounds.width,360);proof.equal(record(f).bounds.height,240);const before=JSON.stringify(record(f));await proof.rejects(()=>binding.command(command,command==='update'?{bounds:{maxWidth:1}}:{maxWidth:1}),/maximum|minimum|failed|refus|apply/);proof.equal(JSON.stringify(record(f)),before);await assertScheduled(f,command);}finally{await f.close();}
});

const serviceMembers=(await import('../../development/rmtx-a06/native-component-catalog/acceptance/service-members.cjs')).default.members;
const {createManagedNativeServices,createManagedStatePort}=await import('../../components/native-services.js');
const {createRmtSurfaceTransitionRuntime}=await import('../../xtendrmt/rmt-surface-transition-runtime.js');
const {XUtils}=await import('../../components/xutils.definition.js');
const {createXtendI18n}=await import('../../components/xtend-i18n.definition.js');
const {createThemeManager}=await import('../../components/xtheme.definition.js');
function serviceFixture(tag,extra={}){
 const root=document.createElement('section'),foreign=document.createElement('aside'),target=document.createElement('div');
 root.append(target);foreign.textContent='Foreign service sentinel';document.body.append(root,foreign);
 const generation=++sequence,owner={documentId:'native-service-role',surfaceId:tag,generation},abort=new AbortController(),queries=new Map(),cssCalls=[];
 const media=query=>{if(!queries.has(query)){const q=new dom.window.EventTarget();q.matches=false;q.media=query;q.addListener=fn=>q.addEventListener('change',fn);q.removeListener=fn=>q.removeEventListener('change',fn);queries.set(query,q);}return queries.get(query);};
 const domRenderer=renderer.createRmtDomDescriptorRenderer({documentTarget:document});
 const transitions=createRmtSurfaceTransitionRuntime({root,domRenderer,xUtils:XUtils,strict:true,windowTarget:window});
 const transition={id:'native-service-role-transition',trigger:{kind:'action',id:'owned.service'},effect:'fade',durationMs:1,easing:'linear',from:[],to:[],interrupt:'replace'};
 const transitionCalls=[];
 const invokeTransition=input=>transitions.applyVisibilityPatch({...input,transition,element:input.target,surface:'service-role'});
 const ports={themeEnvironment:{matchMedia:media,async loadCss(url,context){cssCalls.push({url,context});if(extra.loadCss)return extra.loadCss(url,context);return context.scopeSelector+' { --role-external: 1; }';}},async transition(input){transitionCalls.push(input);if(extra.waitTransition)await extra.waitTransition;return invokeTransition(input);},...extra.ports};
 const services=createManagedNativeServices({root,owner,ports,signal:abort.signal});
 const property={'xtend-state':'state','xtend-i18n':'i18n','x-theme':'theme','x-utils':'utils'}[tag];
 const subject=services[property];
 if(tag==='xtend-i18n')subject.configure({locale:'en',fallbackLocale:'en',labels:{en:{hello:'Hello'},de:{hello:'Hallo'}}});
 let closed=false;
 return {root,foreign,target,owner,services,subject,abort,queries,cssCalls,transitionCalls,invokeTransition,
  close(){if(closed)return;closed=true;services.dispose();transitions.dispose();domRenderer.dispose(root);root.remove();foreign.remove();}};
}
function serviceCase(tag,category,members,id,body){roleCase(test,{tag,category,members,id},body);}
for(const [tag,surface]of Object.entries(serviceMembers)){
 serviceCase(tag,'definition',['implementation'],'actual-shared-service-factory',async proof=>{
  const f=serviceFixture(tag);try{proof.equal(f.services.apiVersion,'1.0.0');proof.ok(f.subject&&typeof f.subject==='object');if(tag==='xtend-state')proof.equal(f.subject.schema,'xtend.native-services.state-port.v1');if(tag==='x-theme')proof.equal(f.subject.getCurrentTheme(),f.root.getAttribute('data-theme'));if(tag==='x-utils')proof.equal(f.subject.formatNumber(1234.5,'en-US'),XUtils.formatNumber(1234.5,'en-US'));if(tag==='xtend-i18n')proof.equal(f.subject.getLabelRecord('hello').value,'Hello');}finally{f.close();}
 });
 for(const member of surface.properties)serviceCase(tag,'properties',[member],'delegated-read-'+member,async proof=>{
  const f=serviceFixture(tag);try{
   const s=f.subject;
   if(tag==='xtend-state'){s.set('value',{selected:1});if(member==='get')proof.deepEqual(s.get('value'),{selected:1});else if(member==='snapshot')proof.deepEqual(s.snapshot().value,{selected:1});else throw Error('Unimplemented State read '+member);}
   else if(tag==='xtend-i18n'){
    const expected={xtendI18nBoundaryContract:'xtend.i18n.boundary-probe.v1',stateAdapterContract:'xtend.i18n.state-adapter.v1',xtendRouterAdapterContract:'xtend.i18n.xrouter-adapter.v1'};
    if(Object.hasOwn(expected,member))proof.equal(s[member].schema,expected[member]);
    else if(member==='xtendComponentLabelContracts')proof.ok(s[member].has('x-button'));
    else if(member==='getLocale')proof.equal(s.getLocale(),'en');
    else if(member==='getLabelRecord')proof.equal(s.getLabelRecord('hello').value,'Hello');
    else if(member==='snapshot')proof.equal(s.snapshot().locale,'en');
    else if(member==='snapshotDiagnostics')proof.equal(s.snapshotDiagnostics().schema,'xtend.i18n.diagnostics.v1');
    else throw Error('Unimplemented I18n read '+member);
   }else if(tag==='x-theme'){
    s.setTheme('dark');s.setDensity('compact');s.setVariable('--role-token','12px');s.registerTheme('role-theme',{'--role-colour':'#123456'});
    if(member==='get')proof.equal(s.get('--role-token'),'12px');
    else if(member==='getCurrentTheme')proof.equal(s[member](),'dark');
    else if(member==='getDensity')proof.equal(s[member](),'compact');
    else if(member==='getAvailableThemes')proof.ok(s[member]().includes('role-theme'));
    else if(member==='getAvailableDensities')proof.ok(s[member]().includes('compact'));
    else if(member==='getThemeRegistry')proof.equal(s[member]()['role-theme']['--role-colour'],'#123456');
    else if(member==='getDesignTokens')proof.equal(s[member]('role-theme')['--role-colour'],'#123456');
    else if(member==='getDesignTokenContract'){proof.equal(s[member]().namespace,'--xtend-');proof.equal(s[member]().localOnly,true);}
    else if(member==='getTokenAliasLayer')proof.equal(s[member]().legacyAliases['--header-bg'],'--xtend-header-surface');
    else if(member==='getThemeContext'){proof.equal(s[member]().theme,'dark');proof.equal(s[member]().density,'compact');}
    else if(member==='snapshotPerformance'){proof.equal(s[member]().theme,'dark');proof.ok(s[member]().counters.themeChanges>0);}
    else if(member==='getMotionPreference')proof.equal(s[member](),s.getA11yPreferences().motion);
    else if(member==='getContrastPreference')proof.equal(s[member](),s.getA11yPreferences().contrast);
    else if(member==='getA11yPreferences')proof.equal(typeof s[member]().motion,'string');
    else if(member==='hasExternalCSS'){proof.equal(s[member]('role-theme'),false);await s.loadExternalTheme('role-theme','/role.css');proof.equal(s[member]('role-theme'),true);}
    else{const staticField={getA11yProfile:'xtendScaffoldA11yProfile',getMotionContrastPolicy:'xtendMotionContrastPolicy',getPerformanceProfile:'xtendScaffoldPerformanceProfile',getRmtMetadata:'xtendRmtMetadata',getComponentNetworkContext:'xtendComponentNetworkContract'}[member];if(!staticField)throw Error('Unimplemented Theme read '+member);proof.deepEqual(s[member](),s.constructor[staticField]);proof.ok(s[member]()&&typeof s[member]()==='object');}
   }else throw Error('Unimplemented service read '+tag+'.'+member);
   proof.equal(f.foreign.textContent,'Foreign service sentinel');
  }finally{f.close();}
 });
 for(const member of surface.commands)serviceCase(tag,'commands',[member],'delegated-command-'+member,async proof=>{
  const f=serviceFixture(tag);try{
   const s=f.subject;
   if(tag==='xtend-state'){
    if(member==='set'){s.set('value',1);proof.equal(s.get('value'),1);}
    else if(member==='remove'){s.set('value',1);s.remove('value');proof.equal(s.get('value'),undefined);}
    else if(member==='batchUpdate'){const before=s.snapshot();s.batchUpdate({a:1,b:2});proof.deepEqual(s.snapshot(),{...before,a:1,b:2});}
    else if(member==='dispose'){s.dispose();proof.throws(()=>s.set('after',1),/disposed/);}
    else throw Error('Unimplemented State command '+member);
   }else if(tag==='x-utils'){
    if(member==='hexToRgb')proof.deepEqual(s.hexToRgb('#123456'),[18,52,86]);
    else if(member==='contrastColor')proof.equal(s.contrastColor('#ffffff'),'#000');
    else if(member==='formatDate')proof.equal(s.formatDate('2026-11-19T12:00:00Z','de-DE'),'19.11.2026');
    else if(member==='formatNumber')proof.equal(s.formatNumber(1234.5,'en-US'),'1,234.5');
    else if(member==='deepClone'){const data={rows:[{id:1}]},copy=s.deepClone(data);proof.deepEqual(copy,data);proof.ok(copy!==data&&copy.rows!==data.rows);}
    else if(member==='setAria'){s.setAria(f.target,{label:'Owned label'});proof.equal(f.target.getAttribute('aria-label'),'Owned label');proof.throws(()=>s.setAria(f.foreign,{label:'Denied'}),/outside/);}
    else if(member==='runUiTransition'){const result=await s.runUiTransition({target:f.target,previousHidden:false,nextHidden:true});proof.equal(result.status,'complete');proof.equal(f.target.hidden,true);proof.equal(f.transitionCalls.length,1);proof.throws(()=>s.runUiTransition({target:f.foreign}),/outside/);}
    else throw Error('Unimplemented Utils command '+member);
   }else if(tag==='x-theme'){
    if(member==='setTheme'){s.setTheme('dark');proof.equal(f.root.getAttribute('data-theme'),'dark');}
    else if(member==='toggleDarkMode'){s.setTheme('light');s.toggleDarkMode();proof.equal(f.root.getAttribute('data-theme'),'dark');}
    else if(member==='setDensity'){s.setDensity('compact');proof.equal(s.getDensity(),'compact');}
    else if(member==='set'){s.set('--role-token','9px');proof.equal(s.get('--role-token'),'9px');}
    else if(member==='setVariable'){s.setVariable('--role-token','10px');proof.equal(f.root.style.getPropertyValue('--role-token'),'10px');}
    else if(member==='setThemeVariable'){s.setThemeVariable('role-theme','--role-token','11px');s.setTheme('role-theme');proof.equal(f.root.style.getPropertyValue('--role-token'),'11px');}
    else if(member==='registerTheme'){s.registerTheme('role-theme',{'--role-token':'13px'});s.setTheme('role-theme');proof.equal(f.root.style.getPropertyValue('--role-token'),'13px');}
    else if(member==='loadExternalTheme'){await s.loadExternalTheme('role-theme','/role.css');s.setTheme('role-theme');proof.equal(f.cssCalls.length,1);proof.ok(f.root.querySelector('style').textContent.includes('--role-external'));proof.equal(f.cssCalls[0].context.root,f.root);}
    else if(member==='removeExternalTheme'){await s.loadExternalTheme('role-theme','/role.css');proof.equal(s.removeExternalTheme('role-theme'),true);proof.equal(s.hasExternalCSS('role-theme'),false);}
    else if(member==='dispose'){s.dispose();proof.throws(()=>s.setTheme('light'),/disposed/);}
    else throw Error('Unimplemented Theme command '+member);
   }else if(tag==='xtend-i18n'){
    if(member==='configure'){s.configure({labels:{en:{hello:'Changed'}}});proof.equal(s.getLabelRecord('hello').value,'Changed');}
    else if(member==='registerLabels'){s.registerLabels('de',{labels:{hello:'Guten Tag'}});await s.setLocale('de');proof.equal(s.getLabelRecord('hello').value,'Guten Tag');}
    else if(member==='loadLocale'){let loads=0;s.registerLabels('fr',async()=>{loads++;return{labels:{hello:'Charge'}};});const bundle=await s.loadLocale('fr');proof.equal(bundle.labels.hello,'Charge');const cached=await s.loadLocale('fr');proof.equal(cached.cacheHit,true);proof.equal(loads,1);}
    else if(member==='setLocale'){await s.setLocale('de');proof.equal(s.getLocale(),'de');proof.equal(s.getLabelRecord('hello').value,'Hallo');}
    else if(member==='applyLabels'){const child=document.createElement('p');child.setAttribute('data-i18n-key','hello');child.textContent='Authored';f.root.append(child);s.applyLabels(f.root);proof.equal(child.textContent,'Authored');proof.throws(()=>s.applyLabels(f.foreign),/outside/);}
    else if(member==='bindComponent'){const child=document.createElement('x-button');child.innerHTML='<span>Original</span>';f.root.append(child);const before=child.innerHTML;s.bindComponent(child);proof.equal(child.innerHTML,before);proof.throws(()=>s.bindComponent(f.foreign),/outside/);}
    else if(member==='connectState'){const connection=s.connectState(f.services.state);f.services.state.set(connection.stateKeys.request,'de');await delay();proof.equal(s.getLocale(),'de');connection.dispose();f.services.state.set(connection.stateKeys.request,'en');await delay();proof.equal(s.getLocale(),'de');}
    else if(member==='connectRouter'){
     const appFixture=await fixture('x-router',{properties:{routes:[{path:'/'},{path:'/next'}]}});
     const linked=createManagedNativeServices({root:appFixture.root,owner:'role-i18n-router'});
     try{const connection=linked.i18n.connectRouter(appFixture.element);proof.equal(connection.schema,'xtend.i18n.xrouter-adapter.v1');await managedPlatformBinding(appFixture.element).command('navigate',{href:'/next'});await delay();proof.equal(appFixture.runtime.snapshot().state.states.ui.path,'/next');connection.dispose();}
     finally{linked.dispose();await appFixture.close();window.history.replaceState(null,'','/');}
    }
    else if(member==='dispose'){s.dispose();await proof.rejects(()=>s.setLocale('de'),/disposed/);}
    else throw Error('Unimplemented I18n command '+member);
   }
   proof.equal(f.foreign.textContent,'Foreign service sentinel');
  }finally{f.close();}
 });
 for(const member of surface.events)serviceCase(tag,'events',[member],'actual-producer-'+member,async proof=>{
  const f=serviceFixture(tag);try{
   const s=f.subject;
   if(tag==='xtend-state'){
    const seen=[];const release=s.subscribe((key,value)=>seen.push([key,value]),['value','other']);s.set('value',1);s.batchUpdate({value:2,other:3});proof.deepEqual(seen,[['value',1],['value',2],['other',3]]);release();s.set('value',4);proof.equal(seen.length,3);
   }else if(tag==='x-theme'){
    if(member==='subscribe'||member==='subscribe.release'){const seen=[];const release=s.subscribe(packet=>seen.push(packet));s.setTheme('dark');proof.equal(seen.at(-1).theme,'dark');const count=seen.length;release();s.setTheme('light');proof.equal(seen.length,count);}
    else{const seen=[];f.root.addEventListener(member,event=>seen.push(event.detail));
     if(member==='theme-changed')s.setTheme('dark');
     else if(member==='theme-density-changed')s.setDensity('compact');
     else if(member==='theme-variable-changed')s.setVariable('--role-event','1');
     else if(member==='theme-preference-changed'){const query=[...f.queries.values()].find(row=>row.media.includes('prefers-reduced-motion'));proof.ok(query);query.matches=true;query.dispatchEvent(new dom.window.Event('change'));}
     else throw Error('Unimplemented Theme event '+member);
     proof.ok(seen.length>0);proof.equal(seen.at(-1).theme,s.getCurrentTheme());if(member==='theme-density-changed')proof.equal(seen.at(-1).density,'compact');
    }
   }else if(tag==='xtend-i18n'){
    const seen=[];f.root.addEventListener(member,event=>seen.push(event.detail));
    if(member==='xtend-i18n-diagnostic')await s.loadLocale('zz');
    else if(member==='xtend-i18n-labels-loaded'){s.registerLabels('fr',async()=>({labels:{hello:'Bonjour'}}));await s.loadLocale('fr');}
    else if(member==='xtend-i18n-labels-applied')s.applyLabels(f.root);
    else if(member==='xtend-i18n-locale-changing'||member==='xtend-i18n-locale-changed')await s.setLocale('de');
    else if(member==='xtend-i18n-error'){s.registerLabels('fr',async()=>{throw Error('actual label-loader failure');});await proof.rejects(()=>s.setLocale('fr'),/actual label-loader failure/);}
    else throw Error('Unimplemented I18n event '+member);
    proof.ok(seen.length>0,'Actual I18n producer must emit '+member);proof.ok(seen.at(-1)&&typeof seen.at(-1)==='object');
   }else throw Error('No delegated service events '+tag);
  }finally{f.close();}
 });
 for(const member of surface.state)serviceCase(tag,'state',[member],'scoped-state-'+member,async proof=>{
  const f=serviceFixture(tag),before=f.foreign.outerHTML;try{
   if(tag==='xtend-state'){const other=createManagedStatePort({owner:'foreign-service-owner'});try{other.set('value','foreign');f.subject.set('value','owned');proof.equal(other.get('value'),'foreign');proof.equal(f.subject.get('value'),'owned');const events=[];const stop=f.subject.subscribe((key,value)=>events.push([key,value]),'value');f.subject.set('value','next');proof.deepEqual(events,[['value','next']]);stop();f.services.dispose();proof.throws(()=>f.subject.set('value','late'),/disposed/);}finally{other.dispose();}}
   else if(tag==='x-theme'){f.subject.setTheme('dark');proof.equal(f.root.getAttribute('data-theme'),'dark');proof.equal(f.foreign.outerHTML,before);f.services.dispose();proof.throws(()=>f.subject.setTheme('light'),/disposed/);}
   else if(tag==='x-utils'){const data={nested:[1]},copy=f.subject.deepClone(data);proof.deepEqual(copy,data);f.subject.setAria(f.target,{label:'Owned'});proof.throws(()=>f.subject.setAria(f.foreign,{label:'Denied'}),/outside/);f.services.dispose();proof.throws(()=>f.subject.setAria(f.target,{label:'Late'}),/disposed/);proof.equal(f.target.getAttribute('aria-label'),'Owned');}
   else if(tag==='xtend-i18n'){const child=document.createElement('p');child.textContent='Authored';f.root.append(child);await f.subject.setLocale('de');proof.equal(f.subject.getLocale(),'de');proof.equal(child.textContent,'Authored');f.services.dispose();await proof.rejects(()=>f.subject.setLocale('en'),/disposed/);}
   proof.equal(f.foreign.outerHTML,before);
  }finally{f.close();}
 });
 for(const capability of surface.resources)serviceCase(tag,'resources',[capability],'owner-port-'+capability,async proof=>{
  const f=serviceFixture(tag);try{
   if(tag==='xtend-state'){const seen=[];const stop=f.subject.subscribe((key,value)=>seen.push([key,value]),'value');f.subject.set('value',7);proof.equal(f.subject.get('value'),7);proof.deepEqual(seen,[['value',7]]);stop();f.services.dispose();proof.throws(()=>f.subject.set('value',8),/disposed/);}
   else if(tag==='x-theme'){f.subject.setTheme('dark');proof.equal(f.subject.getCurrentTheme(),'dark');proof.equal(f.root.getAttribute('data-theme'),'dark');proof.equal(f.foreign.getAttribute('data-theme'),null);}
   else if(tag==='x-utils'){if(capability==='utils.format')proof.equal(f.subject.formatNumber(1234.5,'en-US'),'1,234.5');else{const result=await f.subject.runUiTransition({target:f.target,previousHidden:false,nextHidden:true});proof.equal(result.hidden,true);proof.equal(f.target.hidden,true);proof.equal(f.transitionCalls[0].target,f.target);}}
   else if(tag==='xtend-i18n'){await f.subject.setLocale('de');proof.equal(f.subject.getLocale(),'de');proof.equal(f.subject.getLabelRecord('hello').value,'Hallo');proof.throws(()=>f.subject.bindComponent(f.foreign),/outside/);}
   proof.equal(f.foreign.textContent,'Foreign service sentinel');
  }finally{f.close();}
 });
 serviceCase(tag,'slotsAndOwnership',surface.slotsAndOwnership,'separate-owner-generation-and-cleanup',async proof=>{
  const f=serviceFixture(tag),g=serviceFixture(tag);try{
   proof.ok(f.services.owner!==g.services.owner);proof.ok(f.root!==g.root);
   if(tag==='xtend-state'){f.subject.set('value',1);g.subject.set('value',2);proof.equal(g.subject.get('value'),2);f.close();proof.throws(()=>f.subject.set('value',3),/disposed/);proof.equal(g.subject.get('value'),2);}
   if(tag==='x-theme'){f.subject.setTheme('dark');g.subject.setTheme('light');proof.equal(g.root.getAttribute('data-theme'),'light');f.close();proof.throws(()=>f.subject.setTheme('light'),/disposed/);proof.equal(g.root.getAttribute('data-theme'),'light');}
   if(tag==='x-utils'){proof.throws(()=>f.subject.setAria(g.target,{label:'foreign'}),/outside/);f.close();proof.throws(()=>f.subject.setAria(f.target,{label:'late'}),/disposed/);proof.equal(g.target.getAttribute('aria-label'),null);}
   if(tag==='xtend-i18n'){await f.subject.setLocale('de');proof.equal(g.subject.getLocale(),'en');f.close();await proof.rejects(()=>f.subject.setLocale('en'),/disposed/);proof.equal(g.subject.getLocale(),'en');}
  }finally{f.close();g.close();}
 });
 serviceCase(tag,'classicCompatibility',surface.classicCompatibility,'shared-definition-without-global-bootstrap',async proof=>{
  const before={theme:window.XTheme,utils:window.XUtils,i18n:window.xtendI18n,xtend:window.XTend},f=serviceFixture(tag);
  try{
   if(tag==='xtend-state'){f.subject.set('shared',7);proof.equal(f.subject.get('shared'),7);proof.equal(typeof roleClassicState.createRmtStateAdapter,'function');}
   if(tag==='x-utils'){proof.deepEqual(f.subject.hexToRgb('#123456'),XUtils.hexToRgb('#123456'));proof.equal(f.subject.formatNumber(1,'en-US'),XUtils.formatNumber(1,'en-US'));}
   if(tag==='xtend-i18n'){const other=createXtendI18n({managed:true,root:f.foreign});try{other.configure({labels:{en:{hello:'Other'}}});proof.equal(other.getLabelRecord('hello').value,'Other');proof.equal(f.subject.getLabelRecord('hello').value,'Hello');}finally{other.dispose();}}
   if(tag==='x-theme'){proof.equal(typeof createThemeManager,'function');f.subject.setTheme('dark');proof.equal(f.root.getAttribute('data-theme'),'dark');proof.equal(f.foreign.getAttribute('data-theme'),null);}
   proof.equal(window.XTheme,before.theme);proof.equal(window.XUtils,before.utils);proof.equal(window.xtendI18n,before.i18n);proof.equal(window.XTend,before.xtend);
  }finally{f.close();}
 });
}
serviceCase('x-utils','resources',['utils.effects'],'held-transition-cannot-write-a-fresh-owner',async proof=>{
 let release;const waitTransition=new Promise(resolve=>release=resolve);const f=serviceFixture('x-utils',{waitTransition});try{const pending=f.subject.runUiTransition({target:f.target,previousHidden:false,nextHidden:true});const signal=f.transitionCalls[0].signal;f.services.dispose();proof.equal(signal.aborted,true);release();const result=await pending;proof.equal(result.status,'superseded');proof.equal(f.target.hidden,false);proof.throws(()=>f.subject.runUiTransition({target:f.target}),/disposed/);}finally{release();f.close();}
});
serviceCase('x-theme','resources',['theme.write'],'held-css-load-cannot-commit-after-dispose',async proof=>{
 let release;const f=serviceFixture('x-theme',{loadCss:()=>new Promise(resolve=>release=resolve)});try{const pending=f.subject.loadExternalTheme('role-theme','/role.css');const before=f.root.innerHTML;f.services.dispose();const after=f.root.innerHTML;release('must-not-commit {color:red}');await proof.rejects(()=>pending,/disposed/);proof.equal(f.root.innerHTML,after);proof.equal(f.cssCalls[0].context.signal.aborted,true);proof.ok(before!==after);}finally{f.close();}
});
serviceCase('xtend-i18n','resources',['i18n.labels'],'held-label-load-cannot-commit-after-dispose',async proof=>{
 let release;const f=serviceFixture('xtend-i18n');try{f.subject.registerLabels('fr',()=>new Promise(resolve=>release=resolve));const pending=f.subject.setLocale('fr');await Promise.resolve();await Promise.resolve();f.services.dispose();release({labels:{hello:'Must not apply'}});await proof.rejects(()=>pending,/disposed/);proof.equal(f.foreign.textContent,'Foreign service sentinel');}finally{f.close();}
});

await import('../../components/x-rmt-lifecycle-demo-build.js');
const demoTag='x-rmt-lifecycle-demo-build';
function demoFixture(){const root=document.createElement('main'),element=document.createElement(demoTag),child=document.createElement('span'),foreign=document.createElement('aside'),hooks=[];child.textContent='Original author child';foreign.textContent='Foreign demo sentinel';element.append(child);for(const hook of ['beforeHydrate','afterHydrate','beforeRender','afterRender','onDisconnect'])element[hook]=()=>hooks.push(hook);root.append(element);document.body.append(root,foreign);return{root,element,child,foreign,hooks,close(){root.remove();foreign.remove();}};}
for(const member of ['variant','aria-label'])platformCase(demoTag,'attributes',[member],'escaped-classic-'+member,async proof=>{
 const f=demoFixture();try{const value='"><img src=x onerror=alert(1)>';f.element.setAttribute(member,value);proof.equal(f.element.shadowRoot.querySelector('section').getAttribute(member==='variant'?'data-variant':'aria-label'),value);proof.equal(f.element.shadowRoot.querySelectorAll('img').length,0);proof.equal(f.element.firstElementChild,f.child);proof.equal(f.foreign.textContent,'Foreign demo sentinel');}finally{f.close();}
});
platformCase(demoTag,'slotsAndOwnership',['authorChildren','foreignRoot','nativeRejection','slot:default'],'classic-authored-slot-is-not-a-native-grant',async proof=>{
 const f=demoFixture();try{proof.equal(f.child.parentNode,f.element);proof.ok(f.element.shadowRoot.querySelector('slot'));f.element.setAttribute('variant','changed');proof.equal(f.element.firstElementChild,f.child);proof.equal(f.foreign.textContent,'Foreign demo sentinel');const plan=createMaracaBuildPlan({filePath:'tests/components/native-demo-rejection.rmtx',sourceText:sourceFor(demoTag),rmtxSyntaxVersion:'8.0.0',orchestration:'strict',kernel:'strict',hydration:'off',validation:'off',transitions:'off',services:false,pwa:false},{rootDir,inspectToolchain:false});proof.equal(plan.ok,false);proof.ok(plan.diagnostics.length>0);proof.equal(resolveManagedComponent(f.element),null);}finally{f.close();}
});
platformCase(demoTag,'classicCompatibility',['originalImplementation','nativeRejection'],'original-bootstrap-and-reference-only-contract',async proof=>{
 const f=demoFixture();try{proof.equal(f.element.constructor,customElements.get(demoTag));proof.equal(f.element.getAttribute('data-xtend-hydrated'),'true');proof.equal(resolveManagedComponent(f.element),null);proof.equal(catalogue.find(row=>row.tag===demoTag).role,'demo');f.element.remove();f.root.append(f.element);proof.equal(f.element.firstElementChild,f.child);}finally{f.close();}
});
platformCase(demoTag,'browserLifecycle',['hydrate','disconnect','reconnect','authorHooks'],'actual-classic-hook-sequence',async proof=>{
 const f=demoFixture();try{proof.deepEqual(f.hooks,['beforeHydrate','beforeRender','afterRender','afterHydrate']);proof.equal(f.element.getAttribute('data-xtend-hydrated'),'true');const constructor=f.element.constructor;f.element.remove();proof.equal(f.hooks.at(-1),'onDisconnect');proof.equal(f.element.hasAttribute('data-xtend-hydrated'),false);f.root.append(f.element);proof.equal(f.element.constructor,constructor);proof.equal(f.element.firstElementChild,f.child);proof.equal(f.element.getAttribute('data-xtend-hydrated'),'true');}finally{f.close();}
});
test.after(()=>{assert.deepEqual(errors,[],'CustomElement reactions must not be swallowed as acceptance');dom.window.close();});
