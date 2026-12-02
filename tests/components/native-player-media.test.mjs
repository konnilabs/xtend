// SPDX-License-Identifier: Apache-2.0
// Actual managed CJS bridge and production CustomElement under DOM; no claim of browser playback.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{JSDOM,VirtualConsole}=require('jsdom');
const errors=[],consolePort=new VirtualConsole();consolePort.on('jsdomError',error=>{if(!/Not implemented:.*HTMLMediaElement/u.test(error.message))errors.push(error.message)});
const dom=new JSDOM('<!doctype html><main></main>',{url:'http://localhost/',pretendToBeVisual:true,virtualConsole:consolePort});
for(const name of ['window','document','HTMLElement','Element','Node','Event','CustomEvent','MutationObserver','DOMParser','ShadowRoot','AbortController','AbortSignal'])globalThis[name]=dom.window[name];
globalThis.requestAnimationFrame=window.requestAnimationFrame.bind(window);globalThis.cancelAnimationFrame=window.cancelAnimationFrame.bind(window);globalThis.getComputedStyle=window.getComputedStyle.bind(window);
globalThis.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};window.ResizeObserver=globalThis.ResizeObserver;window.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
const {XPlayer}=await import('../../components/xplayer.definition.js');customElementsSet();
function customElementsSet(){window.customElements.define('x-player',XPlayer)}
const {prepareNativeComponent,updateNativeComponent,bindNativeComponentEvents,disposeNativeComponent,suspendNativeComponent,resumeNativeComponent}=require('../../tools/xtensions/native-component-managed');
const {NATIVE_COMPONENT_CATALOG_V2}=require('../../tools/xtensions/native-component-catalog-v2');
const descriptor=NATIVE_COMPONENT_CATALOG_V2.find(row=>row.tag==='x-player');let sequence=0;
function fixture(options={}){
 const element=document.createElement('x-player'),actions=[],requests=[];
 const context=prepareNativeComponent(element,{descriptor,owner:{documentId:'player-test',surfaceId:'surface',controllerId:'controller',generation:1},ref:'player'+(++sequence),keys:[1,'1'],isCurrent:()=>true,ports:{isNativeEventEnabled:()=>options.remoteEnabled!==false,dispatch:(capability,args,lease)=>{requests.push({capability,args,lease});return typeof options.dispatch==='function'?options.dispatch(capability,args,lease):{accepted:true}},dispatchValidatedIntent:(action,payload)=>{actions.push({action,payload});options.onIntent?.(action,payload);}}});
 bindNativeComponentEvents(element,[{event:'player-state-changed',action:'intent',payload:{source:['detail','source'],currentTime:['detail','currentTime'],playing:['detail','playing'],volume:['detail','volume'],muted:['detail','muted']}},{event:'xplayer-state',action:'committed',payload:{volume:['detail','volume'],muted:['detail','muted'],src:['detail','src']}},{event:'xplayer-play',action:'actual-play',payload:{}},{event:'xplayer-pause',action:'actual-pause',payload:{}},{event:'xplayer-mute',action:'mute-intent',payload:{muted:['detail','muted']}},{event:'xplayer-fullscreen',action:'fullscreen-intent',payload:{fullscreen:['detail','fullscreen']}},{event:'xplayer-pip',action:'pip-intent',payload:{}},{event:'xplayer-caption',action:'caption-intent',payload:{}},{event:'player-error',action:'media-error',payload:{operation:['detail','operation'],message:['detail','error','message']}},...(options.remoteBinding===false?[]:[{event:'xplayer-remote-play',eventId:'remote-request-v1',action:'remote-intent',payload:{src:['detail','src'],type:['detail','type'],playing:['detail','playing'],currentTime:['detail','currentTime'],volume:['detail','volume'],muted:['detail','muted']}}])]);
 document.querySelector('main').append(element);
 const project=(volume,extra={})=>updateNativeComponent(element,{attributes:{},properties:{playing:false,currentTime:0,volume,muted:false,...extra}});
 const cleanup=()=>{disposeNativeComponent(element);element.remove()};
 return{element,context,actions,requests,project,cleanup};
}
const flush=async()=>{await Promise.resolve();await Promise.resolve()};
test('real managed bridge follows each replacement DOM medium and removes its old listeners',async()=>{
 const f=fixture();try{
  const first=f.element._media;first.currentTime=2;first.dispatchEvent(new Event('timeupdate'));assert.equal(f.actions.filter(row=>row.action==='intent').length,1);
  updateNativeComponent(f.element,{attributes:{src:'/new.wav',type:'audio'},properties:{}});await flush();const replacement=f.element._media;
  assert.notEqual(first,replacement);assert.equal(replacement.localName,'audio');const before=f.actions.filter(row=>row.action==='intent').length;
  first.currentTime=3;first.dispatchEvent(new Event('timeupdate'));assert.equal(f.actions.filter(row=>row.action==='intent').length,before);
  replacement.currentTime=4;replacement.dispatchEvent(new Event('timeupdate'));assert.equal(f.actions.filter(row=>row.action==='intent').length,before+1);assert.equal(f.actions.at(-1).payload.currentTime,4);
 }finally{f.cleanup()}
});
test('only successful actual Model property projection emits one deduplicated state completion',async()=>{
 const f=fixture();try{
  f.project(0.4,{muted:true});await flush();const values=f.actions.filter(row=>row.action==='committed');assert.equal(values.length,1);assert.deepEqual(values[0].payload,{volume:0.4,muted:true,src:null});
  f.project(0.4,{muted:true});await flush();assert.equal(f.actions.filter(row=>row.action==='committed').length,1);
  const before=f.actions.filter(row=>row.action==='committed').length;f.element._media.currentTime=9;f.element._media.dispatchEvent(new Event('timeupdate'));await flush();assert.equal(f.actions.filter(row=>row.action==='committed').length,before,'timeupdate is no committed-state alias');
 }finally{f.cleanup()}
});
test('a later failed synchronous projector cannot fabricate a successful state completion',async()=>{
 const f=fixture();try{
  f.project(0.4);await flush();const before=f.actions.filter(row=>row.action==='committed').length;
  const stop=f.context.onProjection(()=>{throw Error('real later projection failure')});assert.throws(()=>f.project(0.7),/later projection failure/);stop();await flush();assert.equal(f.actions.filter(row=>row.action==='committed').length,before);
  f.project(0.4);await flush();assert.equal(f.actions.filter(row=>row.action==='committed').length,before);
 }finally{f.cleanup()}
});
test('superseding projection and rollback in the same turn cannot publish stale state',async()=>{
 const f=fixture();try{
  f.project(0.4);await flush();const before=f.actions.filter(row=>row.action==='committed').length;
  f.project(0.6);f.project(0.4);await flush();assert.equal(f.actions.filter(row=>row.action==='committed').length,before);
 }finally{f.cleanup()}
});
test('queued old activity deliveries cannot revive after actual suspend and resume',async()=>{
 const f=fixture();try{
  f.project(0.4);await flush();const before=f.actions.filter(row=>row.action==='committed').length;
  f.project(0.8);suspendNativeComponent(f.element);resumeNativeComponent(f.element);await flush();assert.equal(f.actions.filter(row=>row.action==='committed').length,before);
  f.project(0.9);await flush();assert.equal(f.actions.filter(row=>row.action==='committed').length,before+1);
 }finally{f.cleanup()}
});
test('disposal removes replacement listeners and drops queued completion',async()=>{
 const f=fixture();f.project(0.4);await flush();const before=f.actions.length,media=f.element._media;
 f.project(0.6);f.cleanup();media.currentTime=8;media.dispatchEvent(new Event('timeupdate'));await flush();assert.equal(f.actions.length,before);
});
test.after(()=>{dom.window.close();assert.deepEqual(errors,[])});

test('actual managed mute and volume controls propose Model state without mutating the medium',async()=>{
 const f=fixture();try{
  f.project(0.6,{muted:false});await flush();const media=f.element._media,root=f.element.shadowRoot;
  root.querySelector('#mute').click();assert.equal(media.muted,false);assert.deepEqual(f.actions.filter(row=>row.action==='mute-intent').at(-1).payload,{muted:true});
  const proposed=f.actions.filter(row=>row.action==='intent').at(-1);assert.equal(proposed.payload.source,'mute');assert.equal(proposed.payload.muted,true);
  const slider=root.querySelector('#volume');slider.value='0';slider.dispatchEvent(new Event('input',{bubbles:true}));assert.equal(media.volume,0.6);assert.equal(media.muted,false);
  const volume=f.actions.filter(row=>row.action==='intent').at(-1);assert.equal(volume.payload.volume,0);assert.equal(volume.payload.muted,true);assert.equal(volume.payload.source,'volume');
 }finally{f.cleanup()}
});
test('play, big-play, seek and keyboard use actual toolbar input without direct playback or state mutation',async()=>{
 const f=fixture();try{
  f.project(0.6,{currentTime:20});await flush();const media=f.element._media,root=f.element.shadowRoot;Object.defineProperty(media,'duration',{value:100,configurable:true});
  let plays=0,pauses=0;media.play=()=>{plays++;return Promise.resolve()};media.pause=()=>{pauses++};
  for(const id of ['play','big-play','backward','forward'])root.querySelector('#'+id).click();assert.equal(plays,0);assert.equal(pauses,0);assert.equal(media.currentTime,20);
  const values=f.actions.filter(row=>row.action==='intent');assert.equal(values.at(-2).payload.currentTime,10);assert.equal(values.at(-1).payload.currentTime,30);
  root.querySelector('.player').dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));assert.equal(media.currentTime,20);assert.equal(f.actions.filter(row=>row.action==='intent').at(-1).payload.currentTime,30);
  const seekbar=root.querySelector('#seekbar');seekbar.getBoundingClientRect=()=>({left:0,width:100});seekbar.dispatchEvent(new dom.window.MouseEvent('click',{clientX:50,bubbles:true,cancelable:true}));assert.equal(media.currentTime,20);assert.equal(f.actions.filter(row=>row.action==='intent').at(-1).payload.currentTime,50);
  const actual=f.element._media,currentTime=actual.currentTime,volume=actual.volume;
  root.querySelector('.player').dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true}));assert.equal(actual.volume,volume);
  const slider=root.querySelector('#volume');slider.value='0.2';slider.dispatchEvent(new Event('input',{bubbles:true,cancelable:true}));assert.equal(actual.volume,volume);assert.equal(f.actions.at(-1).payload.volume,0.2);
  assert.equal(actual.currentTime,currentTime);assert.equal(f.actions.some(row=>row.action==='actual-play'||row.action==='actual-pause'),false);
 }finally{f.cleanup()}
});
test('actual PiP, fullscreen and caption buttons emit neutral declared intents without host I/O',async()=>{
 const f=fixture();try{
  f.project(0.6);await flush();const media=f.element._media,root=f.element.shadowRoot;let hostCalls=0;
  media.requestPictureInPicture=()=>{hostCalls++;return Promise.resolve()};f.element.requestFullscreen=()=>{hostCalls++;return Promise.resolve()};
  for(const id of ['pip','fullscreen','subtitles'])root.querySelector('#'+id).click();assert.equal(hostCalls,0);assert.deepEqual(f.requests,[]);
  assert.equal(f.actions.filter(row=>row.action==='pip-intent').length,1);assert.equal(f.actions.filter(row=>row.action==='caption-intent').length,1);
  const fullscreen=f.actions.filter(row=>row.action==='fullscreen-intent');assert.equal(fullscreen.length,1);assert.deepEqual(fullscreen[0].payload,{fullscreen:true});
 }finally{f.cleanup()}
});
test('inactive and disposed actual shadow controls cannot mutate or dispatch retained input',async()=>{
 const f=fixture();f.project(0.6);await flush();const button=f.element.shadowRoot.querySelector('#mute'),media=f.element._media,before=f.actions.length;
 suspendNativeComponent(f.element);button.click();assert.equal(f.actions.length,before);assert.equal(media.muted,false);
 resumeNativeComponent(f.element);const resumed=f.actions.length;button.click();assert.equal(f.actions.length,resumed+2);assert.equal(f.element._media.muted,false);
 f.cleanup();const disposed=f.actions.length;button.click();assert.equal(f.actions.length,disposed);assert.equal(media.muted,false);
});

test('canonical media aliases use valid DTOs and cannot revive from a replaced medium or old activity',async()=>{
 const f=fixture();try{
  const first=f.element._media;first.dispatchEvent(new Event('play'));first.dispatchEvent(new Event('pause'));
  assert.equal(f.actions.filter(row=>row.action==='actual-play').length,1);assert.equal(f.actions.filter(row=>row.action==='actual-pause').length,1);
  updateNativeComponent(f.element,{attributes:{src:'/replacement.mp4'},properties:{}});await flush();const replacement=f.element._media,before=f.actions.filter(row=>row.action==='actual-play'||row.action==='actual-pause').length;
  first.dispatchEvent(new Event('play'));first.dispatchEvent(new Event('pause'));assert.equal(f.actions.filter(row=>row.action==='actual-play'||row.action==='actual-pause').length,before);
  const requests=f.requests.length;await assert.rejects(first.play(),/original active owner/);assert.equal(f.requests.length,requests);
  replacement.dispatchEvent(new Event('play'));replacement.dispatchEvent(new Event('pause'));assert.equal(f.actions.filter(row=>row.action==='actual-play'||row.action==='actual-pause').length,before+2);
  suspendNativeComponent(f.element);resumeNativeComponent(f.element);const resumed=f.actions.filter(row=>row.action==='actual-play'||row.action==='actual-pause').length;
  replacement.dispatchEvent(new Event('play'));replacement.dispatchEvent(new Event('pause'));assert.equal(f.actions.filter(row=>row.action==='actual-play'||row.action==='actual-pause').length,resumed);
  const active=f.element._media;assert.notEqual(active,replacement);active.dispatchEvent(new Event('play'));assert.equal(f.actions.filter(row=>row.action==='actual-play'||row.action==='actual-pause').length,resumed+1);
 }finally{f.cleanup()}
});

test('actual pending play rejection preserves its error and cannot emit across source replacement or a resumed activity',async()=>{
 const prototype=window.HTMLMediaElement.prototype,originalPlay=prototype.play,pending=[];
 prototype.play=function(){return new Promise((resolve,reject)=>{pending.push({element:this,reject});});};
 const f=fixture();try{
  const first=f.element._media,error=new Error('old source play failed'),operation=first.play(),rejection=assert.rejects(operation,value=>value===error);
  updateNativeComponent(f.element,{attributes:{src:'/replacement.wav',type:'audio'},properties:{}});
  pending.shift().reject(error);await rejection;await flush();assert.equal(f.actions.filter(row=>row.action==='media-error').length,0);
  const second=f.element._media,activityError=new Error('old activity play failed'),activityOperation=second.play(),activityRejection=assert.rejects(activityOperation,value=>value===activityError);
  suspendNativeComponent(f.element);resumeNativeComponent(f.element);pending.shift().reject(activityError);await activityRejection;await flush();
  assert.equal(f.actions.filter(row=>row.action==='media-error').length,0);
  const currentError=new Error('current source play failed'),currentOperation=f.element._media.play(),currentRejection=assert.rejects(currentOperation,value=>value===currentError);
  pending.shift().reject(currentError);await currentRejection;await flush();
  assert.deepEqual(f.actions.filter(row=>row.action==='media-error').map(row=>row.payload),[{operation:'play',message:currentError.message}]);
 }finally{prototype.play=originalPlay;f.cleanup()}
 assert.equal(pending.length,0);
});

test('public managed remotePlay forwards its actual external request as a validated Model intent without local I/O',async()=>{
 const f=fixture();try{
  f.project(0.6);await flush();const originalMedia=f.element._media,html=f.element.shadowRoot.innerHTML,requests=f.requests.length,source=f.element.getAttribute('src');
  await f.element.remotePlay({src:'/external-request.wav',type:'audio',currentTime:4,volume:0.25,muted:true});await flush();
  assert.deepEqual(f.actions.filter(row=>row.action==='remote-intent').map(row=>row.payload),[{src:'/external-request.wav',type:'audio',playing:true,currentTime:4,volume:0.25,muted:true}]);
  assert.equal(f.element._media,originalMedia);assert.equal(f.element.shadowRoot.innerHTML,html);assert.equal(f.element.getAttribute('src'),source);assert.equal(originalMedia.volume,0.6);assert.equal(originalMedia.muted,false);assert.equal(f.requests.length,requests);assert.equal(f.actions.some(row=>row.action==='actual-play'),false);
 }finally{f.cleanup()}
});
test('invalid external remote requests cannot mutate source, invoke accessors or start host work',async()=>{
 const f=fixture();try{
  f.project(0.6);await flush();let reads=0;const getter=Object.defineProperty({src:'/external.wav'},'volume',{enumerable:true,get(){reads++;return 0.5}});
  const before=f.element.shadowRoot.innerHTML,source=f.element.getAttribute('src'),requests=f.requests.length;
  for(const request of [{src:'/external.wav',playing:'yes'},{src:'/external.wav',volume:2},{src:'/external.wav',muted:'yes'},{src:'/external.wav',unknown:'unadvertised'},{src:'/external.wav',source:'/legacy-alias.wav'},{src:'/external.wav',onSuccess(){assert.fail('Executable request must never run')}},getter])await assert.rejects(()=>f.element.remotePlay(request),/native|request|data|field|type|DTO|schema|number|volume|boolean|unknown|unsupported|accessor|function/iu);
  assert.equal(reads,0);assert.equal(f.element.shadowRoot.innerHTML,before);assert.equal(f.element.getAttribute('src'),source);assert.equal(f.requests.length,requests);assert.equal(f.actions.some(row=>row.action==='remote-intent'||row.action==='actual-play'),false);
 }finally{f.cleanup()}
});
test('missing and disabled native remote bindings never produce local playback or source mutation',async()=>{
 for(const options of [{remoteBinding:false},{remoteEnabled:false}]){
  const f=fixture(options);try{
   f.project(0.6);await flush();const originalMedia=f.element._media,html=f.element.shadowRoot.innerHTML,requests=f.requests.length;
   if(options.remoteBinding===false)await assert.rejects(()=>f.element.remotePlay({src:'/unbound-request.wav',type:'audio'}),/Model|bound|intent|action|owner|request/iu);
   else{try{await f.element.remotePlay({src:'/disabled-request.wav',type:'audio'});}catch(error){assert.match(error.message,/Model|bound|intent|action|owner|request|disabled/iu);}}
   await flush();assert.equal(f.element._media,originalMedia);assert.equal(f.element.shadowRoot.innerHTML,html);assert.equal(f.element.getAttribute('src'),null);assert.equal(f.requests.length,requests);assert.equal(f.actions.some(row=>row.action==='remote-intent'||row.action==='actual-play'),false);
  }finally{f.cleanup()}
 }
});
test('external remote requests require the actual current active component lifetime',async()=>{
 const f=fixture();try{
  f.project(0.6);await flush();const request={src:'/external-request.wav',type:'audio',currentTime:0,volume:0.6,muted:false},before=f.requests.length;
  suspendNativeComponent(f.element);await assert.rejects(()=>f.element.remotePlay(request),/Model|bound|intent|action|owner|request|active|current/iu);assert.equal(f.requests.length,before);assert.equal(f.actions.some(row=>row.action==='remote-intent'),false);
  resumeNativeComponent(f.element);const resumed=f.requests.length;await f.element.remotePlay(request);await flush();assert.equal(f.actions.filter(row=>row.action==='remote-intent').length,1);assert.equal(f.requests.length,resumed);assert.equal(f.element.getAttribute('src'),null);
  f.cleanup();const disposed=f.requests.length;await assert.rejects(()=>f.element.remotePlay(request),/Model|bound|intent|action|owner|request|active|current/iu);assert.equal(f.actions.filter(row=>row.action==='remote-intent').length,1);assert.equal(f.requests.length,disposed);
 }finally{f.cleanup()}
});

test('media URL admission uses the actual resource.media owner port before any browser src assignment',()=>{
 const steps=[],grants=[];let f;
 const prototype=window.HTMLMediaElement.prototype,source=Object.getOwnPropertyDescriptor(prototype,'src');
 try{
  f=fixture({dispatch(capability,args,lease){
   if(capability!=='resource.media')return{accepted:true};
   assert.equal(args.operation,'load');assert.equal(lease.isCurrent(),true);assert.equal(lease.isActive(),true);assert.equal(lease.signal.aborted,false);assert.deepEqual(lease.keys,[1,'1']);
   const grant={src:args.src,lease,releases:0};grants.push(grant);steps.push({kind:'admit',src:args.src});
   return{release(){grant.releases++;assert.equal(grant.releases,1);}};
  }});
  Object.defineProperty(prototype,'src',{...source,set(value){steps.push({kind:'src',src:value});return source.set.call(this,value);}});
  const project=src=>updateNativeComponent(f.element,{attributes:{src,type:'audio'},properties:{playing:false,currentTime:0,volume:0.6,muted:false}});
  project('/one.wav');assert.ok(f.element._media.src.endsWith('/one.wav'));assert.equal(grants.filter(row=>!row.releases).length,1);
  project('/two.wav');assert.ok(f.element._media.src.endsWith('/two.wav'));assert.equal(grants.filter(row=>!row.releases).length,1);
  let lastGrant;for(const row of steps){if(row.kind==='admit')lastGrant=row;else assert.equal(row.src,lastGrant?.src,'Every real src assignment must use its complete preflighted source');}
  assert.equal(grants.length,2,'One actual grant covers all CE reactions of each complete Model source projection');assert.ok(steps.filter(row=>row.kind==='src').length>=grants.length);assert.equal(f.requests.some(row=>row.capability==='media.request'&&row.args.operation==='load'),false);
  const oldActivity=grants.at(-1).lease.signal;suspendNativeComponent(f.element);assert.equal(grants.filter(row=>!row.releases).length,0);assert.equal(oldActivity.aborted,true);
  resumeNativeComponent(f.element);assert.equal(grants.filter(row=>!row.releases).length,1);assert.notEqual(grants.at(-1).lease.signal,oldActivity);assert.equal(grants.at(-1).lease.signal.aborted,false);
  f.cleanup();assert.equal(grants.filter(row=>!row.releases).length,0);assert.ok(grants.every(row=>row.releases===1));
 }finally{Object.defineProperty(prototype,'src',source);f?.cleanup();}
});
test('explicit false media or poster admission cannot reach a browser URL setter or revive the owner',()=>{
 for(const attributes of [{src:'/denied.wav',type:'audio'},{poster:'/denied.png',type:'video'}]){
  let denied=false;const assignments=[],f=fixture({dispatch(capability){return capability==='resource.media'&&denied?false:{accepted:true};}});
  const mediaPrototype=window.HTMLMediaElement.prototype,videoPrototype=window.HTMLVideoElement.prototype,source=Object.getOwnPropertyDescriptor(mediaPrototype,'src'),poster=Object.getOwnPropertyDescriptor(videoPrototype,'poster');
  try{
   const previous=f.element._media;suspendNativeComponent(f.element);updateNativeComponent(f.element,{attributes,properties:{}});denied=true;
   Object.defineProperty(mediaPrototype,'src',{...source,set(value){assignments.push({kind:'src',value});return source.set.call(this,value);}});
   Object.defineProperty(videoPrototype,'poster',{...poster,set(value){assignments.push({kind:'poster',value});return poster.set.call(this,value);}});
   assert.throws(()=>resumeNativeComponent(f.element),/media resource admission denied/iu);assert.deepEqual(assignments,[]);assert.equal(f.element._media,previous);assert.equal(f.context.isCurrent(),true);assert.equal(f.context.isActive(),false);
   assert.ok(f.requests.some(row=>row.capability==='resource.media'&&row.args.operation==='load'));
  }finally{Object.defineProperty(mediaPrototype,'src',source);Object.defineProperty(videoPrototype,'poster',poster);f.cleanup();}
 }
});
test('unexpected asynchronous media grants reject before assignment and release their late actual lease',async()=>{
 let resolveGrant,armed=false,releases=0;const f=fixture({dispatch(capability){if(capability==='resource.media'&&armed)return new Promise(resolve=>{resolveGrant=resolve;});return{accepted:true};}});
 try{
  const previous=f.element._media;suspendNativeComponent(f.element);updateNativeComponent(f.element,{attributes:{src:'/late.wav'},properties:{}});armed=true;
  assert.throws(()=>resumeNativeComponent(f.element),/resolve before assigning/iu);assert.equal(f.element._media,previous);assert.equal(f.context.isActive(),false);
  resolveGrant({release(){releases++;}});await flush();await flush();assert.equal(releases,1);assert.equal(f.element._media,previous);
 }finally{f.cleanup()}
});


test('whole source preflight rejects false before Host attributes and uses one final source tuple in every CE reaction',()=>{
 let denied=false;const grants=[],f=fixture({dispatch(capability,args){if(capability!=='resource.media')return{accepted:true};grants.push({...args});return denied?false:{release(){}};}});
 try{
  const previous=f.element._media;denied=true;
  assert.throws(()=>updateNativeComponent(f.element,{attributes:{src:'/denied.wav',poster:'/denied.png',type:'audio'},properties:{}}),/media resource admission denied/iu);
  assert.equal(f.element._media,previous);assert.equal(f.element.getAttribute('src'),null);assert.equal(f.element.getAttribute('poster'),null);assert.equal(f.element.getAttribute('type'),null);
  denied=false;const before=grants.length;updateNativeComponent(f.element,{attributes:{src:'/final.wav',poster:'/final.png',type:'audio'},properties:{}});
  assert.equal(grants.length,before+1);assert.deepEqual(grants.at(-1),{operation:'load',src:'/final.wav',poster:'/final.png',type:'audio'});assert.equal(f.element._media.localName,'audio');assert.ok(f.element._media.src.endsWith('/final.wav'));
 }finally{f.cleanup()}
});
test('a rejected later validator cannot authorize its prepared URL outside that update or a subsequent activity',()=>{
 const grants=[],releases=[],f=fixture({dispatch(capability,args){if(capability!=='resource.media')return{accepted:true};grants.push(args.src);return{release(){releases.push(args.src)}};}});
 try{
  updateNativeComponent(f.element,{attributes:{src:'/accepted.wav',type:'audio'},properties:{}});const before=f.element._media;
  const stop=f.context.registerProjectionValidator(()=>{throw Error('later validation denied')});assert.throws(()=>updateNativeComponent(f.element,{attributes:{src:'/rejected.wav',type:'audio'},properties:{}}),/later validation denied/);stop();
  assert.equal(f.element._media,before);assert.equal(f.element.getAttribute('src'),'/accepted.wav');f.element._loadMedia();assert.ok(f.element._media.src.endsWith('/accepted.wav'));
  suspendNativeComponent(f.element);resumeNativeComponent(f.element);assert.ok(f.element._media.src.endsWith('/accepted.wav'));
  updateNativeComponent(f.element,{attributes:{src:'/next.wav',type:'audio'},properties:{}});assert.ok(f.element._media.src.endsWith('/next.wav'));assert.equal(grants.filter(src=>src==='/rejected.wav').length,1);assert.equal(releases.filter(src=>src==='/rejected.wav').length,1);
 }finally{f.cleanup()}
});
test('a rejected later projector leaves no future authority for an unconfirmed source input',()=>{
 const f=fixture();try{
  updateNativeComponent(f.element,{attributes:{src:'/accepted.wav',type:'audio'},properties:{}});
  const stop=f.context.onProjection(()=>{throw Error('later projection denied')});assert.throws(()=>updateNativeComponent(f.element,{attributes:{src:'/unconfirmed.wav',type:'audio'},properties:{}}),/later projection denied/);stop();
  assert.equal(f.element.getAttribute('src'),'/unconfirmed.wav','The existing bridge has no generic DOM transaction rollback');
  f.element._loadMedia();assert.ok(f.element._media.src.endsWith('/accepted.wav'),'Outside _loadMedia may only use the last actual successful source projection');
  suspendNativeComponent(f.element);resumeNativeComponent(f.element);assert.ok(f.element._media.src.endsWith('/accepted.wav'),'Activity replacement cannot revive the failed source');
  updateNativeComponent(f.element,{attributes:{src:'/next.wav',type:'audio'},properties:{}});assert.ok(f.element._media.src.endsWith('/next.wav'));
 }finally{f.cleanup()}
});
test('identical desired playback does not retry a denied actual owner request; transitions, source and activity can retry',async()=>{
 let calls=0,physical=0;const prototype=window.HTMLMediaElement.prototype,original=prototype.play;prototype.play=function(){physical++;return Promise.resolve()};
 const f=fixture({dispatch(capability,args){if(capability==='media.request'&&args.operation==='play'){calls++;return false;}return{accepted:true};}});
 try{
  f.project(0.6,{playing:true});await flush();assert.equal(calls,1);assert.equal(physical,0);assert.equal(f.actions.filter(row=>row.action==='media-error').length,1);
  for(let index=0;index<5;index++){f.project(0.6,{playing:true});await flush();}assert.equal(calls,1);assert.equal(f.actions.filter(row=>row.action==='media-error').length,1);
  f.project(0.6,{playing:false});f.project(0.6,{playing:true});await flush();assert.equal(calls,2);
  updateNativeComponent(f.element,{attributes:{src:'/new-attempt.wav',type:'audio'},properties:{playing:true}});await flush();assert.equal(calls,3);
  suspendNativeComponent(f.element);resumeNativeComponent(f.element);await flush();assert.equal(calls,4);assert.equal(physical,0);assert.equal(f.actions.filter(row=>row.action==='media-error').length,4);
 }finally{prototype.play=original;f.cleanup()}
});
test('actual autoplay rejection is reported once and identical replay consumes its rejected attempt',async()=>{
 let calls=0;const prototype=window.HTMLMediaElement.prototype,original=prototype.play;prototype.play=function(){calls++;return Promise.reject(new Error('Actual autoplay denied'))};
 const f=fixture();try{
  f.project(0.6,{playing:true});await flush();await flush();assert.equal(calls,1);assert.equal(f.actions.filter(row=>row.action==='media-error').length,1);
  f.project(0.6,{playing:true});await flush();assert.equal(calls,1);assert.equal(f.actions.filter(row=>row.action==='media-error').length,1);
  f.project(0.6,{playing:false});f.project(0.6,{playing:true});await flush();await flush();assert.equal(calls,2);assert.equal(f.actions.filter(row=>row.action==='media-error').length,2);
 }finally{prototype.play=original;f.cleanup()}
});
