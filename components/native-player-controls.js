// SPDX-License-Identifier: Apache-2.0
// Private API1. Managed toolbar input proposes Model state; it never performs host I/O.
import {getManagedContext,emitManagedEvent,onManagedCleanup} from './native-managed.js';
export const NATIVE_PLAYER_CONTROLS_API_VERSION='1.0.0';
const records=new WeakMap();
const finite=(value,fallback=0)=>typeof value==='number'&&Number.isFinite(value)?value:fallback;
function live(record){
 return !record.disposed&&records.get(record.element)===record&&getManagedContext(record.element)===record.context&&!record.signal.aborted&&record.context.isCurrent()===true&&record.context.isActive()===true&&record.element.isConnected&&record.element._media===record.media;
}
function release(record){
 if(record.disposed)return;record.disposed=true;
 for(const[target,type,handler,capture]of record.listeners)target.removeEventListener(type,handler,capture);
 record.listeners.length=0;record.unsubscribe?.();record.unsubscribe=null;
 if(records.get(record.element)===record)records.delete(record.element);
}
function state(record,patch={}){
 const media=record.media;
 return{playing:!media.paused,currentTime:finite(media.currentTime),volume:finite(media.volume,1),muted:!!media.muted,...patch};
}
function emit(record,type,detail){if(!live(record))return false;return emitManagedEvent(record.element,type,detail);}
function propose(record,source,patch){return emit(record,'player-state-changed',{...state(record,patch),source});}
function stop(event){event.preventDefault?.();event.stopImmediatePropagation?.();}
function button(root,event){
 const target=event.target,element=target?.nodeType===1?target:target?.parentElement;
 return element?.closest?.('button')||null;
}
function boundedTime(record,value){const duration=finite(record.media.duration,Infinity);return Math.max(0,Math.min(value,duration));}
function projectedVisuals(record){
 if(!live(record))return;
 const element=record.element,root=element.shadowRoot,media=record.media;
 element.updatePlayPauseIcon?.();
 const volume=root.querySelector('#volume');if(volume)volume.value=String(finite(media.volume,1));
 const mute=root.querySelector('#mute');if(mute){mute.setAttribute('aria-pressed',String(!!media.muted));mute.setAttribute('aria-label',media.muted?'Ton einschalten':'Stummschalten');}
 const current=root.querySelector('#current'),duration=root.querySelector('#duration');
 if(current)current.textContent=element._format(finite(media.currentTime));
 if(duration)duration.textContent=element._format(finite(media.duration));
 const percent=Number.isFinite(media.duration)&&media.duration>0?Math.max(0,Math.min(100,finite(media.currentTime)/media.duration*100)):0;
 const bar=root.querySelector('#bar'),knob=root.querySelector('#knob');if(bar)bar.style.width=percent+'%';if(knob)knob.style.left=percent+'%';
}
/** Returns false for an inactive managed owner; callers must still avoid Classic handlers. */
export function bindManagedPlayerControls(element){
 const previous=records.get(element);previous?.cleanup?.();
 const context=getManagedContext(element),media=element._media,root=element.shadowRoot;
 if(!context||context.isCurrent()!==true||context.isActive()!==true||context.signal.aborted||!media||!root)return false;
 const record={element,context,signal:context.signal,media,listeners:[],disposed:false,unsubscribe:null,cleanup:null,dragging:false};
 records.set(element,record);
 const listen=(target,type,handler,capture=false)=>{target.addEventListener(type,handler,capture);record.listeners.push([target,type,handler,capture]);};
 const seek=event=>{
  const bar=root.querySelector('#seekbar'),rect=bar?.getBoundingClientRect();
  const touch=event.touches?.[0],clientX=touch?touch.clientX:event.clientX;
  if(!rect||rect.width<=0||!Number.isFinite(clientX)||!Number.isFinite(media.duration)||media.duration<0)return;
  propose(record,'seek',{currentTime:boundedTime(record,(clientX-rect.left)/rect.width*media.duration)});
 };
 const click=event=>{
  if(!live(record)){stop(event);return;}
  const control=button(root,event),id=control?.id;
  if(['play','big-play','backward','forward','mute','fullscreen','pip','subtitles'].includes(id)){
   stop(event);
   if(id==='play'||id==='big-play')propose(record,'playback-toggle',{playing:media.paused,...(media.ended?{currentTime:0}:{})});
   else if(id==='backward'||id==='forward')propose(record,'seek',{currentTime:boundedTime(record,finite(media.currentTime)+(id==='forward'?10:-10))});
   else if(id==='mute'){
    const patch={muted:!media.muted};
    // The declared legacy event is the actual button's Model intent, never a hardware-success alias.
    emit(record,'xplayer-mute',patch);propose(record,'mute',patch);
   }else if(id==='fullscreen')emit(record,'xplayer-fullscreen',{fullscreen:!element._isFullscreenActive()});
   else emit(record,id==='pip'?'xplayer-pip':'xplayer-caption',{});
   return;
  }
  const target=event.target;
  if(target?.closest?.('#seekbar')){stop(event);seek(event);return;}
  if(target?.closest?.('.controls,.big-controls,#chooser-container,#download-container,.xplayer-context-menu,.xplayer-dialog-backdrop'))return;
  if(target===media||target?.closest?.('.player')){
   stop(event);propose(record,'playback-toggle',{playing:media.paused,...(media.ended?{currentTime:0}:{})});
  }
 };
 listen(root,'click',click,true);
 listen(root,'input',event=>{
  if(event.target?.id!=='volume')return;stop(event);if(!live(record))return;
  const volume=Number(event.target.value);if(!Number.isFinite(volume)||volume<0||volume>1)return;
  propose(record,'volume',{volume,muted:volume===0});
 },true);
 listen(root,'keydown',event=>{
  if(!live(record))return;
  if(event.target?.closest?.('input,select,textarea,[contenteditable="true"]'))return;
  const key=event.key;if(![' ','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(key))return;
  stop(event);
  if(key===' ')propose(record,'keyboard',{playing:media.paused});
  else if(key==='ArrowLeft'||key==='ArrowRight')propose(record,'keyboard',{currentTime:boundedTime(record,finite(media.currentTime)+(key==='ArrowRight'?10:-10))});
  else propose(record,'keyboard',{volume:Math.max(0,Math.min(1,finite(media.volume,1)+(key==='ArrowUp'?0.1:-0.1)))});
 },true);
 for(const type of ['mousedown','touchstart'])listen(root,type,event=>{
  const target=event.target;if(target?.closest?.('#knob')){stop(event);if(live(record)){record.dragging=true;seek(event);}return;}
  if(type==='touchstart'&&target?.closest?.('#seekbar')){stop(event);if(live(record))seek(event);return;}
  // A touch on fullscreen is handled once by its later canonical click.
  if(type==='touchstart'&&button(root,event)?.id==='fullscreen')event.stopImmediatePropagation?.();
 },true);
 for(const type of ['mousemove','touchmove'])listen(root,type,event=>{if(record.dragging){stop(event);if(live(record))seek(event);}},true);
 for(const type of ['mouseup','mouseleave','touchend','touchcancel'])listen(root,type,()=>{record.dragging=false;},true);
 for(const type of ['loadedmetadata','timeupdate','volumechange','play','pause'])listen(media,type,()=>projectedVisuals(record));
 const port=context.projectionCommitPortV1;
 if(port?.schema==='xtend.rmt.native-projection-commit-port.v1'&&port.apiVersion==='1.0.0'&&typeof port.subscribe==='function')record.unsubscribe=port.subscribe(()=>projectedVisuals(record));
 record.cleanup=onManagedCleanup(element,()=>release(record));
 root.querySelector('.controls')?.classList.add('visible');projectedVisuals(record);return true;
}
