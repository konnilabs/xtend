// SPDX-License-Identifier: Apache-2.0
// Genuine compiled Model/Kernel/Fabric/Renderer regression under a DOM adapter;
// no claim of browser media playback or hardware execution.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{JSDOM,VirtualConsole}=require('jsdom');
const errors=[],consolePort=new VirtualConsole();consolePort.on('jsdomError',error=>{if(!/Not implemented:.*HTMLMediaElement/u.test(error.message))errors.push(error.message);});
const dom=new JSDOM('<!doctype html><body></body>',{url:'http://localhost/',pretendToBeVisual:true,virtualConsole:consolePort});
for(const name of ['window','document','HTMLElement','Element','Node','Event','CustomEvent','customElements','MutationObserver','DOMParser','ShadowRoot','AbortController','AbortSignal'])globalThis[name]=dom.window[name];
globalThis.requestAnimationFrame=window.requestAnimationFrame.bind(window);globalThis.cancelAnimationFrame=window.cancelAnimationFrame.bind(window);globalThis.getComputedStyle=window.getComputedStyle.bind(window);
globalThis.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};window.ResizeObserver=globalThis.ResizeObserver;window.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
const {createMaracaBuildPlan}=require('../../xtend-maraca');
const {createUiRoleRuntime}=await import('../../development/rmtx-a06/native-component-catalog/acceptance/ui-runtime.mjs');
const definition=await import('../../components/xplayer.definition.js');
const descriptor=require('../../tools/rmt-language/rmtx-native-components-v2.json').components.find(row=>row.tag==='x-player');
const rootDir=new URL('../../',import.meta.url).pathname;
async function fixture(serviceDispatch){return createUiRoleRuntime({tag:'x-player',intentOperation:'file.download',descriptor,definitions:new Map([['x-player',definition]]),createMaracaBuildPlan,rootDir,attributes:{src:'/accepted.wav',type:'audio'},properties:{playing:false,currentTime:0,volume:0.6,muted:false},commandArgs:{seek:{time:0},fullscreen:{enabled:false},setMediaState:{state:{playing:false}}},serviceDispatch});}
const settle=async f=>{await Promise.resolve();await Promise.resolve();await f.idle();};
test('actual Model and Renderer reject false media admission before mutating controlled Host or media source',async()=>{
 let denied=false;const requests=[],f=await fixture((capability,args)=>{requests.push({capability,args});return capability==='resource.media'&&denied?false:{release(){}};});
 try{
  const before=f.snapshot(),host=f.element.getAttribute('src'),media=f.element._media,source=media.src;denied=true;
  let error;try{await f.project({attributes:{src:'/denied.wav'}});}catch(value){error=value;}
  assert.ok(error,'The actual Model command must reject its failed Renderer resource preflight');assert.match(error.message,/denied|projection|commit|render|media/iu);
  assert.equal(f.element.getAttribute('src'),host);assert.equal(f.element._media,media);assert.equal(media.src,source);
  const key=Object.keys(descriptor.attributes).filter(name=>!Object.keys({playing:false,currentTime:0,volume:0.6,muted:false}).includes(name)).indexOf('src');
  assert.equal(f.snapshot().state.states.ui['a'+key],'/denied.wav','The existing Model keeps the requested state while its Renderer projection is rejected');
  assert.equal(before.state.states.ui['a'+key],'/accepted.wav');
  assert.ok(requests.some(row=>row.capability==='resource.media'&&row.args.src==='/denied.wav'));assert.equal(f.snapshot().kernel.fallbackCount,0);
 }finally{await f.close();}
});
test('actual denied playback event reconciles through Model and Renderer once without retry feedback',async()=>{
 let plays=0;const f=await fixture((capability,args)=>{if(capability==='media.request'&&args.operation==='play'){plays++;return false;}return{release(){}};});
 try{
  const eventIndex=Object.keys(descriptor.events).indexOf('player-error'),action='event'+eventIndex;
  const before=f.modelActions.filter(name=>name===action).length;
  await f.project({properties:{playing:true}});await settle(f);
  assert.equal(plays,1,'One actual denied host request, even after player-error changed the Model');
  assert.equal(f.modelActions.filter(name=>name===action).length,before+1,'Exactly one real error event is committed through its declared Model Action');
  await f.project({properties:{playing:true}});await settle(f);assert.equal(plays,1);
  await f.project({properties:{playing:false}});await f.project({properties:{playing:true}});await settle(f);assert.equal(plays,2,'A genuine desired-state transition admits a new explicit attempt');
  assert.equal(f.modelActions.filter(name=>name===action).length,before+2);assert.equal(f.snapshot().kernel.fallbackCount,0);
 }finally{await f.close();}
});
test.after(()=>{dom.window.close();assert.deepEqual(errors,[]);});
