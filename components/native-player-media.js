// SPDX-License-Identifier: Apache-2.0
// Private managed player bridge. Importing this module never reads browser globals.
import {getManagedContext,emitManagedEvent,onManagedCleanup,requestManaged} from './native-managed.js';
export const NATIVE_PLAYER_MEDIA_API_VERSION='1.0.0';
const instances=new WeakMap(),preparations=new WeakMap();
const sourceNames=['src','poster','type'];
const sameSource=(a,b)=>!!a&&!!b&&sourceNames.every(name=>a[name]===b[name]);
function sourceRequest(element,attributes={}){
 const request={operation:'load',src:attributes.src||'',poster:attributes.poster||'',type:attributes.type||'video'};
 for(const value of [request.src,request.poster])if(value&&!['http:','https:','blob:'].includes(new URL(value,element.ownerDocument.baseURI).protocol))throw new TypeError('Unsafe managed media URL');
 return Object.freeze(request);
}
function actualSource(element){return sourceRequest(element,Object.fromEntries(sourceNames.map(name=>[name,element.getAttribute(name)])));}
function releaseUnused(record,admission){if(admission!==record.mediaAdmission)releaseMediaAdmission(admission);}
function finite(value,fallback){return typeof value==='number'&&Number.isFinite(value)?value:fallback;}
function projectedState(element){
 const state=element._managedMediaState||{},media=element._media,fullscreen=element.ownerDocument?.fullscreenElement||element.ownerDocument?.webkitFullscreenElement;
 return Object.freeze({src:element.getAttribute('src'),type:element.getAttribute('type')||'video',playing:typeof state.playing==='boolean'?state.playing:!!media&&!media.paused,currentTime:finite(state.currentTime,finite(media?.currentTime,0)),volume:finite(state.volume,finite(media?.volume,1)),muted:typeof state.muted==='boolean'?state.muted:!!media?.muted,fullscreen:!!fullscreen&&(fullscreen===element||!!element.shadowRoot?.contains(fullscreen))});
}
function current(record,media=record.media){
 return !record.disposed&&instances.get(record.element)===record&&getManagedContext(record.element)===record.context&&!record.signal.aborted&&record.context.isCurrent()===true&&record.context.isActive()===true&&record.element.isConnected&&(!media||record.element._media===media&&media.isConnected);
}
function releaseMediaAdmission(admission){
 if(!admission||admission.released)return;admission.released=true;
 if(typeof admission.value?.release==='function')admission.value.release();
}
function dispose(record){
 if(record.disposed)return;record.disposed=true;record.epoch++;
 const failures=[];
 for(const cleanup of [()=>record.detachMedia?.(),()=>record.unsubscribe?.(),()=>releaseMediaAdmission(record.mediaAdmission),()=>releaseMediaAdmission(record.pendingMediaAdmission),()=>{const prepared=preparations.get(record.element);if(prepared?.frame?.record===record){releaseMediaAdmission(prepared.frame.admission);prepared.frame=null;}}])try{cleanup();}catch(error){failures.push(error);}
 record.detachMedia=null;record.unsubscribe=null;record.mediaAdmission=null;record.pendingMediaAdmission=null;
 if(instances.get(record.element)===record)instances.delete(record.element);
 if(failures.length)throw failures[0];
}
function recordFor(element){
 const context=getManagedContext(element);if(!context||context.isActive()!==true)throw new TypeError('Managed player media requires its actual active owner');
 const previous=instances.get(element),signal=context.activitySignal||context.signal;
 if(previous&&previous.context===context&&previous.signal===signal&&!previous.disposed)return previous;
 if(previous)dispose(previous);
 const port=context.projectionCommitPortV1;
 if(port?.schema!=='xtend.rmt.native-projection-commit-port.v1'||port.apiVersion!=='1.0.0'||typeof port.subscribe!=='function')throw new TypeError('Managed player requires the actual native projection-commit API1');
 const record={element,context,signal,media:null,detachMedia:null,unsubscribe:null,mediaAdmission:null,pendingMediaAdmission:null,disposed:false,epoch:0,playingAttempt:null,lastSignature:JSON.stringify(projectedState(element))};
 instances.set(element,record);
 record.unsubscribe=port.subscribe(()=>{
  if(!current(record))return;
  const state=projectedState(element),signature=JSON.stringify(state),epoch=++record.epoch;
  // A later projection/rollback or an activity transition revokes this delivery.
  queueMicrotask(()=>{
   if(!current(record)||epoch!==record.epoch||context.isApplyingUpdate?.()||JSON.stringify(projectedState(element))!==signature||signature===record.lastSignature)return;
   record.lastSignature=signature;
   emitManagedEvent(element,'xplayer-state',state);
  });
 });
 onManagedCleanup(element,()=>dispose(record));
 return record;
}
/** Preflight the complete prospective source before the first CustomElement setter. */
export function prepareManagedPlayerMedia(element,context){
 const baseline=Object.fromEntries(sourceNames.map(name=>[name,element.getAttribute(name)]));
 const prepared={context,baseline,controlled:new Set(),confirmed:actualSource(element),frame:null,unconfirmed:false};preparations.set(element,prepared);
 context.onCleanup(context.registerProjectionValidator(values=>{
  const previous=prepared.frame;prepared.frame=null;
  if(previous)releaseUnused(previous.record,previous.admission);
  const attributes={};
  for(const name of sourceNames)attributes[name]=Object.hasOwn(values.attributes,name)?values.attributes[name]:prepared.controlled.has(name)?baseline[name]:element.getAttribute(name);
  const request=sourceRequest(element,attributes);
  if(!context.isActive())return;
  const record=recordFor(element),admission=acquireMediaAdmission(record,request);
  prepared.unconfirmed=true;prepared.frame={record,request,admission,controlled:new Set(Object.keys(values.attributes))};
 }));
 context.onCleanup(context.projectionCommitPortV1.subscribe(values=>{
  const frame=prepared.frame;
  if(frame&&current(frame.record)){prepared.confirmed=frame.request;prepared.controlled=frame.controlled;prepared.frame=null;prepared.unconfirmed=false;releaseUnused(frame.record,frame.admission);}
  else if(!context.isActive()){prepared.confirmed=actualSource(element);prepared.controlled=new Set(Object.keys(values.attributes));prepared.unconfirmed=false;}
 }));
 context.onCleanup(()=>{const frame=prepared.frame;if(frame)releaseMediaAdmission(frame.admission);prepared.frame=null;preparations.delete(element);});
}
/** Never consume a rejected preparation outside its synchronous owner update. */
export function managedPlayerMediaRequest(element){
 const prepared=preparations.get(element),frame=prepared?.frame;
 if(frame){
  if(frame.record.context.isApplyingUpdate()&&current(frame.record))return frame.request;
  return prepared.confirmed;
 }
 return prepared?.unconfirmed?prepared.confirmed:actualSource(element);
}
function acquireMediaAdmission(record,request){
 if(!current(record))throw new TypeError('Native media resource requires its original active owner');
 if(record.mediaAdmission&&!record.mediaAdmission.released&&sameSource(record.mediaAdmission.request,request))return record.mediaAdmission;
 if(!request.src&&!request.poster)return null;
 const value=requestManaged(record.element,'resource.media',request);
 if(value&&typeof value.then==='function'){
  Promise.resolve(value).then(grant=>releaseMediaAdmission({value:grant,released:false}),()=>{}).catch(()=>{});
  throw new TypeError('Media load admission must resolve before assigning the browser URL');
 }
 if(value===false)throw new TypeError('Native media resource admission denied');
 const admission={value,request,released:false};
 if(!current(record)){releaseMediaAdmission(admission);throw new TypeError('Native media resource belongs to a stale activity');}
 return admission;
}
/** Consume only the original preflight grant, or admit a direct current-source load. */
export function admitManagedPlayerMedia(element,request){
 const record=recordFor(element),frame=preparations.get(element)?.frame;
 const admission=frame&&frame.record===record&&record.context.isApplyingUpdate()&&sameSource(frame.request,request)?frame.admission:acquireMediaAdmission(record,request);
 if(record.pendingMediaAdmission!==admission)releaseUnused(record,record.pendingMediaAdmission);
 record.pendingMediaAdmission=admission;
 return admission?.value;
}
/** Reconciliation retries only after a changed desired state, actual medium or activity. */
export function applyManagedPlayerPlaying(element,desired){
 const record=recordFor(element),media=element._media;if(!current(record,media)||!media)return;
 const previous=record.playingAttempt;
 if(previous?.media===media&&previous.desired===desired)return;
 record.playingAttempt={media,desired};
 if(!desired){if(!media.paused)media.pause();return;}
 // The decorated actual medium is the sole error publisher; this property is a sink.
 try{Promise.resolve(element.playMedia()).catch(()=>{});}catch{}
}
/** One exact current medium per owner/activity; every src/type recreation replaces its bridge. */
export function bindManagedPlayerMedia(element,media){
 const record=recordFor(element);
 if(record.media===media&&record.detachMedia)return;
 record.detachMedia?.();record.detachMedia=null;record.media=media;
 const previousAdmission=record.mediaAdmission;record.mediaAdmission=record.pendingMediaAdmission;record.pendingMediaAdmission=null;if(previousAdmission!==record.mediaAdmission)releaseMediaAdmission(previousAdmission);
 if(!media||typeof media.addEventListener!=='function')throw new TypeError('The actual newly assigned media element is required');
 const listeners=[];
 for(const type of ['play','pause','timeupdate','volumechange','ended','loadedmetadata']){
  const listener=()=>{
   if(!current(record,media)||record.context.isApplyingUpdate?.())return;
   const expected=element._managedMediaState||{},playing=!media.paused;
   if(type==='volumechange'&&expected.volume===media.volume&&expected.muted===media.muted||type==='timeupdate'&&expected.currentTime===media.currentTime||['play','pause'].includes(type)&&expected.playing===playing)return;
   emitManagedEvent(element,'player-state-changed',{playing,currentTime:finite(media.currentTime,0),volume:finite(media.volume,1),muted:!!media.muted,duration:finite(media.duration,0),source:type});
  };
  media.addEventListener(type,listener);listeners.push([type,listener]);
 }
 const onError=()=>{if(current(record,media))emitManagedEvent(element,'player-error',{error:{name:'MediaError',message:media.error?.message||'Media playback failed'},operation:'load'});};
 media.addEventListener('error',onError);listeners.push(['error',onError]);
 record.detachMedia=()=>{for(const[type,listener]of listeners)media.removeEventListener(type,listener);};
}
/** Called by the captured managed connect path; Classic playback handlers remain canonical. */
export function connectManagedPlayerMedia(element){
 const record=recordFor(element);
 element._loadMedia();element._updateOverlay();element._updateDimensions();element._observePlayerResize();
 for(const[name,value]of Object.entries(element._managedMediaState||{}))element[name]=value;
 bindManagedPlayerMedia(element,element._media);
 record.lastSignature=JSON.stringify(projectedState(element));
}
