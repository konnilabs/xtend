// SPDX-License-Identifier: Apache-2.0
import {getManagedContext,managedLocal,onManagedCleanup,requestManaged,emitManagedEvent} from './native-managed.js';
/** API 1: an explicit local authored ref, measured by its canonical Renderer. */
export function prepareManagedPopoverAnchorV1(element,context){
 const state=managedLocal(element),panel=element._panel;
 context.onCleanup(context.registerProjectionValidator(values=>{const ref=values.attributes.anchor;if(ref!==undefined&&ref!==null&&(typeof ref!=='string'||!/^[A-Za-z][A-Za-z0-9_-]*$/.test(ref)))throw new TypeError('Popover anchor requires an explicit authored ref.');}));
 let binding=null;
 const clear=()=>{binding?.cleanup();binding=null;for(const name of ['position','left','top','right','bottom','margin'])panel.style.removeProperty(name);};
 const position=()=>{
  if(!binding?.lease.isCurrent()||!context.isActive()||!element.hasAttribute('open'))return;
  const rect=binding.lease.measure(),box=panel.getBoundingClientRect(),placement=element.getAttribute('placement')||'bottom';
  let left=rect.left+(rect.width-box.width)/2,top=rect.bottom+8;
  if(placement==='top')top=rect.top-box.height-8;
  if(placement==='left'){left=rect.left-box.width-8;top=rect.top+(rect.height-box.height)/2;}
  if(placement==='right'){left=rect.right+8;top=rect.top+(rect.height-box.height)/2;}
  const margin=8;left=Math.max(margin,Math.min(left,Math.max(margin,rect.viewportWidth-box.width-margin)));top=Math.max(margin,Math.min(top,Math.max(margin,rect.viewportHeight-box.height-margin)));
  panel.style.position='fixed';panel.style.left=Math.round(left)+'px';panel.style.top=Math.round(top)+'px';panel.style.right='auto';panel.style.bottom='auto';panel.style.margin='0';
 };
 const refresh=()=>{
  const ref=element.getAttribute('anchor');
  if(!context.isActive()||!ref){clear();return;}
  if(binding&&(binding.ref!==ref||binding.signal!==context.activitySignal||!binding.lease.isCurrent()))clear();
  if(!binding){
   const lease=requestManaged(element,'overlay.acquire',{schema:'xtend.rmt.native-popover-anchor-request.v1',apiVersion:'1.0.0',ref,allowMissing:true});
   if(!lease)return;
   if(lease.schema!=='xtend.rmt.native-popover-anchor-lease.v1'||lease.apiVersion!=='1.0.0'||typeof lease.measure!=='function'||typeof lease.isCurrent!=='function'||typeof lease.subscribe!=='function'||typeof lease.release!=='function')throw new TypeError('Popover requires its exact versioned Renderer anchor lease');
   const signal=context.activitySignal,current=()=>!signal.aborted&&getManagedContext(element)===context&&context.isActive()&&lease.isCurrent();
   const toggle=()=>{if(current())emitManagedEvent(element,element.hasAttribute('open')?'popover-closed':'popover-opened',{id:element.id||'',open:!element.hasAttribute('open'),source:'owned-anchor',placement:element.getAttribute('placement')||'bottom',modal:element.modal});};
   const unsubscribe=lease.subscribe({click:toggle,keydown:({key})=>{if(key==='Enter'||key===' ')toggle();},reposition:()=>{if(current())position();}});
   const cleanup=onManagedCleanup(element,()=>{unsubscribe();lease.release();});binding={ref,signal,lease,cleanup};
  }
  position();
 };
 const refreshCommitted=()=>{const signal=context.activitySignal;queueMicrotask(()=>{if(!signal.aborted&&getManagedContext(element)===context&&context.isActive())refresh();});};
 context.onCleanup(context.onProjection(refresh));context.onCleanup(context.projectionCommitPortV1.subscribe(refreshCommitted));context.onCleanup(context.onActivation(refreshCommitted));context.onCleanup(context.onDeactivation(clear));context.onCleanup(clear);
 state.popoverAnchorV1={refresh};
}
