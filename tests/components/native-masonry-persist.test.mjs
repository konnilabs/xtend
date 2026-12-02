// SPDX-License-Identifier: Apache-2.0
// Genuine compiled Model/Kernel/Fabric/Renderer plus actual managed controls.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createNativeMasonryPersistRequestV1,NATIVE_MASONRY_PERSIST_REQUEST_SCHEMA_V1} from '../../components/native-masonry-persist-request-v1.js';
const require=createRequire(import.meta.url),{JSDOM,VirtualConsole}=require('jsdom');
const errors=[],consolePort=new VirtualConsole();consolePort.on('jsdomError',error=>errors.push(error.message));
const dom=new JSDOM('<!doctype html><body></body>',{url:'http://localhost/',pretendToBeVisual:true,virtualConsole:consolePort});
for(const name of ['window','document','HTMLElement','Element','Node','Event','CustomEvent','KeyboardEvent','MouseEvent','customElements','MutationObserver','DOMParser','ShadowRoot','AbortController','AbortSignal'])globalThis[name]=dom.window[name];
globalThis.getComputedStyle=window.getComputedStyle.bind(window);globalThis.requestAnimationFrame=window.requestAnimationFrame.bind(window);globalThis.cancelAnimationFrame=window.cancelAnimationFrame.bind(window);globalThis.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};window.ResizeObserver=globalThis.ResizeObserver;window.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
const definition=await import('../../components/xmasonry.definition.js');customElements.define('x-masonry',definition.default);
const {createMaracaBuildPlan}=require('../../xtend-maraca'),bridge=require('../../tools/xtensions/native-component-managed');
const {createUiRoleRuntime}=await import('../../development/rmtx-a06/native-component-catalog/acceptance/ui-runtime.mjs');
const descriptor=require('../../tools/rmt-language/rmtx-native-components-v2.json').components.find(row=>row.tag==='x-masonry'),rootDir=new URL('../../',import.meta.url).pathname;
const items=[{key:1,ref:'child0',title:'First'},{key:'1',ref:'child1',title:'Second'}];
const children='<RMT.Slot name="default"><RMT.Element ref="child0" tag="section"><RMT.Text value="First"/></RMT.Element><RMT.Element ref="child1" tag="section"><RMT.Text value="Second"/></RMT.Element></RMT.Slot>';
async function fixture({save=true,reorder=true,persist=true,noReduce=false}={}){
 function compile(config,options){let source=config.sourceText;if(!reorder)source=source.replace(/<RMT.On event="masonry-change-requested"[^>]*\/>/u,'');if(!persist)source=source.replace(/<RMT.On event="masonry-persist-requested"[^>]*\/>/u,'');if(noReduce){const action='event'+Object.keys(descriptor.events).indexOf('masonry-change-requested'),start=source.indexOf('<RMT.Action id="'+action+'">'),end=source.indexOf('</RMT.Action>',start);assert.ok(start>=0&&end>start);const body=source.slice(start,end).replace(/<RMT.Reduce state="ui" path="p[0-9]+" value=\{input\.(?:order|collapsed)\}\/>/gu,'');source=source.slice(0,start)+body+source.slice(end);}return createMaracaBuildPlan({...config,sourceText:source},options);}
 const f=await createUiRoleRuntime({tag:'x-masonry',descriptor,definitions:new Map([['x-masonry',definition]]),createMaracaBuildPlan:compile,rootDir,attributes:{'save-positions':save},properties:{items,order:[1,'1'],collapsed:[]},children,serviceDispatch(){throw Error('Masonry persistence must not invoke any host storage capability');}});
 f.persistAction='event'+Object.keys(descriptor.events).indexOf('masonry-persist-requested');f.persistCount=()=>f.modelActions.filter(name=>name===f.persistAction).length;f.move=()=>f.element.shadowRoot.querySelector('[part="move-down control"]').click();return f;
}
async function settle(f){await Promise.resolve();await Promise.resolve();await f.idle();await Promise.resolve();await f.idle();}
test('new persistence DTO is explicitly versioned, immutable and preserves 1 versus string 1',()=>{const dto=createNativeMasonryPersistRequestV1([1,'1']);assert.equal(dto.schema,NATIVE_MASONRY_PERSIST_REQUEST_SCHEMA_V1);assert.equal(dto.apiVersion,'1.0.0');assert.deepEqual(dto.order,[1,'1']);assert.equal(typeof dto.order[0],'number');assert.equal(typeof dto.order[1],'string');assert.ok(Object.isFrozen(dto.order));for(const value of [[1,1],[-0],[1.5],[' constructor'],['__proto__'],[NaN]])assert.throws(()=>createNativeMasonryPersistRequestV1(value));let reads=0;const hostile=Object.defineProperty([],'0',{enumerable:true,get(){reads++;return 1;}});hostile.length=1;assert.throws(()=>createNativeMasonryPersistRequestV1(hostile));assert.equal(reads,0);});
test('only a real move followed by its successful Model/Renderer commit emits one typed persistence intent',async()=>{
 const f=await fixture();try{await settle(f);assert.equal(f.persistCount(),0);f.move();assert.equal(f.persistCount(),0,'A user request is not a persistence acknowledgement');await settle(f);assert.equal(f.persistCount(),1);assert.deepEqual(f.element.order,['1',1]);assert.equal(f.current.persistedSchema,NATIVE_MASONRY_PERSIST_REQUEST_SCHEMA_V1);assert.equal(f.current.persistedApiVersion,'1.0.0');assert.deepEqual(f.current.persistedOrder,['1',1]);assert.ok(f.snapshot().kernel.fallbackCount===0);await f.project({properties:{order:['1',1]}});await settle(f);assert.equal(f.persistCount(),1,'Identical props cannot feed back into persistence');}finally{await f.close();}
});
test('initial and independent props, collapse and a disabled save flag never request persistence',async()=>{
 for(const save of [false,true]){const f=await fixture({save});try{await settle(f);await f.project({properties:{order:['1',1]}});await settle(f);assert.equal(f.persistCount(),0);f.element.shadowRoot.querySelector('[part="collapse control"]').click();await settle(f);assert.equal(f.persistCount(),0);if(!save){f.move();await settle(f);assert.equal(f.persistCount(),0);}}finally{await f.close();}}
});
test('missing or disabled On routes and successful Actions that decline the requested order cannot mint persistence',async()=>{
 for(const options of [{reorder:false},{persist:false},{noReduce:true},{disabled:true}]){const f=await fixture(options);try{if(options.disabled)await f.project({events:false});if(options.reorder===false){const controlled=f.element.shadowRoot.querySelector('[part="move-down control"]');const before=errors.length;controlled.click();assert.ok(errors.length>before);errors.splice(before);}else f.move();await settle(f);assert.equal(f.persistCount(),0);await f.project({events:true,properties:{order:['1',1]}});await settle(f);assert.equal(f.persistCount(),0,'A later unrelated matching order cannot acknowledge a declined or absent route');}finally{await f.close();}}
});
test('failed later projectors cannot acknowledge, replay or persist a rejected local projection',async()=>{
 const f=await fixture();let release;try{release=f.context.onProjection(()=>{throw Error('Later scoped projector denied');});f.move();await settle(f).catch(()=>{});assert.equal(f.persistCount(),0);release();release=null;await f.project({properties:{order:['1',1]}});await settle(f);assert.equal(f.persistCount(),0);}finally{release?.();await f.close();}
});
test('suspension and recreation revoke the original gesture even if a matching later order is projected',async()=>{
 const f=await fixture();try{f.move();bridge.suspendNativeComponent(f.element);bridge.resumeNativeComponent(f.element);await settle(f);assert.equal(f.persistCount(),0);await f.project({properties:{order:['1',1]}});await settle(f);assert.equal(f.persistCount(),0);}finally{await f.close();}
 const old=await fixture();old.move();await old.close();const fresh=await fixture();try{await fresh.project({properties:{order:['1',1]}});await settle(fresh);assert.equal(fresh.persistCount(),0);}finally{await fresh.close();}
});
test('Native flag presence follows the canonical Model boolean and old layout/reorder wire rules stay unchanged',async()=>{
 for(const save of [true,false]){const f=await fixture({save});try{
  assert.equal(f.element.hasAttribute('save-positions'),save);
  f.element.setAttribute('save-positions','false');assert.equal(f.element.hasAttribute('save-positions'),true,'A textual false remains a present DOM boolean flag until the Model projects');
  f.move();await settle(f);assert.equal(f.persistCount(),save?1:0);assert.equal(f.element.hasAttribute('save-positions'),save,'The committed Model boolean remains authoritative over a raw DOM attribute');
  if(save)assert.deepEqual(f.current.persistedOrder,['1',1]);
  const layout=descriptor.events['masonry-layout'].payload.fields.detail.fields.order;assert.equal(layout.items.type,'string');const reorder=descriptor.events['masonry-change-requested'].payload.fields.detail.fields;assert.deepEqual(Object.keys(reorder).sort(),['collapsed','order']);assert.equal(reorder.order.items.type,'key');
 }finally{await f.close();}}
});
test('Native masonry API1 retains a strict NodeNext consumer and inherited HTMLElement listeners',()=>{
 const ts=require('typescript'),directory=fs.mkdtempSync(path.join(os.tmpdir(),'xtend-native-masonry-types-'));
 const imported=relative=>JSON.stringify(path.resolve(rootDir,relative).split(path.sep).join('/'));
 const file=path.join(directory,'consumer.mts');
 try{
  fs.writeFileSync(file,`import {XMasonry,NATIVE_MASONRY_PERSIST_REQUEST_SCHEMA_V1,type NativeMasonryPersistRequestV1} from ${imported('components/xmasonry.definition.js')};
import type {XMasonryElement} from ${imported('components/xmasonry.js')};
import type {RmtxNativeComponentTypeMapV2} from ${imported('tools/rmt-language/rmtx-native-components-v2.generated.js')};
const value:NativeMasonryPersistRequestV1={schema:NATIVE_MASONRY_PERSIST_REQUEST_SCHEMA_V1,apiVersion:'1.0.0',order:[1,'1']};
const boundary:RmtxNativeComponentTypeMapV2['x-masonry']['events']['masonry-persist-requested']['detail']=value;
const element=new XMasonry();
element.addEventListener('masonry-persist-requested',event=>{
 const schema:'xtend.rmt.native-masonry-persist-request.v1'=event.detail.schema;
 const api:'1.0.0'=event.detail.apiVersion;
 const order:readonly(string|number)[]=event.detail.order;
 // @ts-expect-error The Native persistence DTO is closed.
 event.detail.unreviewed;
 void schema;void api;void order;
});
declare const classic:XMasonryElement;
classic.addEventListener('masonry-layout',event=>{const order:string[]=event.detail.order;void order;});
classic.addEventListener('click',((event:Event)=>{void event.type;}) satisfies EventListener);
// @ts-expect-error Typed element keys cannot contain Booleans.
const invalid:NativeMasonryPersistRequestV1={...value,order:[true]};
void boundary;void invalid;
`);
  const program=ts.createProgram([file],{strict:true,noEmit:true,skipLibCheck:false,target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.NodeNext,moduleResolution:ts.ModuleResolutionKind.NodeNext,types:['node'],typeRoots:[path.join(rootDir,'node_modules/@types')]});
  const diagnostics=ts.getPreEmitDiagnostics(program);
  assert.equal(diagnostics.length,0,ts.formatDiagnosticsWithColorAndContext(diagnostics,{getCurrentDirectory:()=>rootDir,getCanonicalFileName:value=>value,getNewLine:()=> '\n'}));
 }finally{fs.rmSync(directory,{recursive:true,force:true});}
});
test.after(()=>{dom.window.close();assert.deepEqual(errors,[]);});
