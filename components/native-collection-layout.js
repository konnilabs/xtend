/** Collection UI uses only explicit Renderer refs and typed keys. Author nodes remain Renderer-owned. */
import { createNativeMasonryPersistRequestV1 } from './native-masonry-persist-request-v1.js';
import { getManagedContext, managedLocal, onManagedCleanup, requestManaged, emitManagedEvent, componentListen } from './native-managed.js';
const identity = (key) => {
  const safeString = typeof key === 'string' && key.length > 0 && key.trim() === key && !['__proto__','constructor','prototype'].includes(key);
  const safeNumber = typeof key === 'number' && Number.isSafeInteger(key) && key >= 0 && !Object.is(key,-0);
  if (!safeString && !safeNumber) throw new TypeError('Collection keys must use safe nonempty strings or nonnegative safe integers');
  return JSON.stringify([typeof key,key]);
};
export function validateCollectionItems(items) {
  if (!Array.isArray(items)) throw new TypeError('Collection items must be an array');
  const seen = new Set();
  return items.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item) || Object.keys(item).some(key => !['key','ref','title','disabled','collapsed','keys'].includes(key)) || typeof item.ref !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]*$/.test(item.ref)) throw new TypeError('Collection items require explicit local Renderer refs');
    const key = identity(item.key); if (seen.has(key)) throw new TypeError('Duplicate typed collection key'); seen.add(key);
    if (item.keys !== undefined && (!Array.isArray(item.keys) || item.keys.some(value => { identity(value); return false; }))) throw new TypeError('Item keys require a full typed tuple');
    if (item.title !== undefined && typeof item.title !== 'string' || item.disabled !== undefined && typeof item.disabled !== 'boolean' || item.collapsed !== undefined && typeof item.collapsed !== 'boolean') throw new TypeError('Invalid collection item DTO');
    return { ...item, ...(item.keys ? {keys:item.keys.slice()} : {}) };
  });
}
function keys(element, values, complete = false) {
  if (!Array.isArray(values)) throw new TypeError('Collection key projection must be an array');
  const known = new Set((element._nativeItems || []).map(item => identity(item.key))), seen = new Set();
  for (const value of values) { const id = identity(value); if (!known.has(id) || seen.has(id)) throw new TypeError('Collection projection references an unknown or duplicate typed key'); seen.add(id); }
  if (complete && seen.size !== known.size) throw new TypeError('Collection order must contain every typed item key');
  return values.slice();
}
function stateFor(element) { const state = managedLocal(element); return state.collection || (state.collection = { lease:null, signature:null, controls:null, dragged:null, preview:null }); }
function request(element, name, detail) {
  if (!emitManagedEvent(element,name,detail)) throw new TypeError(`Collection transition requires a validated RMT.On Action for ${name}`);
}
/** A managed tab gesture requests Model state; its notification waits for the
 * actual Renderer projection. Controlled property writes alone stay silent. */
export function requestNativeTabSelection(element,key) {
  const context=getManagedContext(element), state=stateFor(element), id=identity(key);
  const item=(element._nativeItems || []).find(row=>identity(row.key)===id);
  if (!context?.isActive() || !item || item.disabled) throw new TypeError('Tab selection requires an active owner and an enabled known key');
  const port=receiptPort(context),pending={key:id,previous:identityNullable(selection(element,orderedItems(element))),signal:context.activitySignal,context,port,receipt:null,committed:false,revision:null,index:null};
  state.pendingSelection=pending;
  try {
    if(!port){request(element,'tab-selection-requested',{key:item.key});return;}
    pending.receipt=port.dispatch('tab-selection-requested',{detail:{key:item.key}});
    if(!pending.receipt)throw new TypeError('Collection transition requires a validated RMT.On Action for tab-selection-requested');
    port.whenSuccessful(pending.receipt).then(success=>{
      if(!success||!pending.committed){if(state.pendingSelection===pending)state.pendingSelection=null;return;}
      notifyTabSelection(element,state,pending);
    },()=>{if(state.pendingSelection===pending)state.pendingSelection=null;});
  } catch(error) { if(state.pendingSelection===pending)state.pendingSelection=null;throw error; }
}
function tabCurrent(element,state,pending){
  const context=getManagedContext(element);
  return state.pendingSelection===pending&&context===pending.context&&!pending.signal.aborted&&context.isCurrent()&&context.isActive()&&element.isConnected;
}
function notifyTabSelection(element,state,pending){
  if(!pending.committed||!pending.port.isSuccessful(pending.receipt))return;
  queueMicrotask(()=>{
    const current=orderedItems(element);
    if(!tabCurrent(element,state,pending)||pending.revision!==state.tabRevision||!pending.port.isSuccessful(pending.receipt)||identityNullable(selection(element,current))!==pending.key||current.findIndex(item=>identity(item.key)===pending.key)!==pending.index){if(state.pendingSelection===pending)state.pendingSelection=null;return;}
    state.pendingSelection=null;emitManagedEvent(element,'tab-selected',{index:pending.index});
  });
}
function confirmTabSelection(element,state,items,selected,commitPhase=false) {
  const context=getManagedContext(element), selectedId=identityNullable(selected);
  state.selectedIdentity=selectedId;
  if(context?.isApplyingUpdate?.())state.tabConfirmation=null;
  if(!context?.isApplyingUpdate?.() || !state.pendingSelection)return;
  const pending=state.pendingSelection;
  if(pending.port){
    // Attribute reactions precede the complete prospective property projection.
    if(!commitPhase)return;
    state.tabRevision=(state.tabRevision||0)+1;
    if(!pending.receipt||!pending.port.isProjectionOf(pending.receipt))return;
    if(!tabCurrent(element,state,pending)||selected===null||pending.key!==selectedId||pending.previous===selectedId||state.tabCommittedIdentity===selectedId){state.pendingSelection=null;return;}
    pending.index=items.findIndex(item=>identity(item.key)===selectedId);pending.revision=state.tabRevision;
    state.tabConfirmation=()=>{if(!tabCurrent(element,state,pending))return;pending.committed=true;notifyTabSelection(element,state,pending);};return;
  }
  // Retained pre-receipt bridges keep their historical notification contract.
  state.pendingSelection=null;
  if(selected===null || pending.key!==selectedId || pending.previous===selectedId)return;
  const index=items.findIndex(item=>identity(item.key)===selectedId);
  const notify=()=>queueMicrotask(()=>{
    if(pending.signal?.aborted || !context.isActive() || state.selectedIdentity!==selectedId)return;
    const current=orderedItems(element);
    if(index<0 || current.findIndex(item=>identity(item.key)===selectedId)!==index)return;
    emitManagedEvent(element,'tab-selected',{index});
  });
  if(context.projectionCommitPortV1)state.tabConfirmation=notify;else notify();
}
function orderIdentity(order){return JSON.stringify(order.map(identity));}
function itemMapping(element,context){return JSON.stringify((element._nativeItems||[]).map(item=>[identity(item.key),item.ref,item.keys||context.keys]).sort((a,b)=>a[0].localeCompare(b[0])));}
function receiptPort(context){
 const port=context.intentDispatchReceiptPortV1;
 return port?.schema==='xtend.rmt.native-intent-dispatch-receipt-port.v1'&&port.apiVersion==='1.0.0'&&['dispatch','isCurrent','isProjectionOf','isSuccessful','whenSuccessful'].every(name=>typeof port[name]==='function')?port:null;
}
function persistCurrent(element,state,pending){
 const context=getManagedContext(element);
 return state.pendingPersist===pending&&context===pending.context&&!pending.signal.aborted&&context.isCurrent()&&context.isActive()&&element.isConnected&&element.hasAttribute('save-positions')&&itemMapping(element,context)===pending.items;
}
function notifyMasonryPersist(element,state,pending){
 if(!pending.committed||!pending.port.isSuccessful(pending.receipt))return;
 queueMicrotask(()=>{
  if(!persistCurrent(element,state,pending)||pending.revision!==state.persistRevision||!pending.port.isSuccessful(pending.receipt)||orderIdentity(orderedItems(element).map(item=>item.key))!==pending.orderId){if(state.pendingPersist===pending)state.pendingPersist=null;return;}
  state.pendingPersist=null;
  emitManagedEvent(element,'masonry-persist-requested',createNativeMasonryPersistRequestV1(pending.order));
 });
}
function requestMasonryOrder(element,order,collapsedKeys){
 const context=getManagedContext(element),state=stateFor(element),port=receiptPort(context);
 const previous=orderedItems(element).map(item=>item.key),orderId=orderIdentity(order),items=itemMapping(element,context),detail={order,collapsed:collapsedKeys};
 if(!element.hasAttribute('save-positions')||!port||orderId===orderIdentity(previous)){state.pendingPersist=null;request(element,'masonry-change-requested',detail);return;}
 if(state.pendingPersist&&persistCurrent(element,state,state.pendingPersist)&&state.pendingPersist.orderId===orderId){request(element,'masonry-change-requested',detail);return;}
 const pending={context,port,signal:context.activitySignal,items,previous:orderIdentity(previous),order:order.slice(),orderId,receipt:null,committed:false,revision:null};
 state.pendingPersist=pending;state.persistConfirmation=null;
 try{pending.receipt=port.dispatch('masonry-change-requested',{detail});if(!pending.receipt)throw new TypeError('Collection transition requires a validated RMT.On Action for masonry-change-requested');}
 catch(error){if(state.pendingPersist===pending)state.pendingPersist=null;throw error;}
 port.whenSuccessful(pending.receipt).then(success=>{
  if(!success||!pending.committed||!persistCurrent(element,state,pending)){if(state.pendingPersist===pending)state.pendingPersist=null;return;}
  notifyMasonryPersist(element,state,pending);
 },()=>{if(state.pendingPersist===pending)state.pendingPersist=null;});
}
function confirmMasonryPersist(element,state,items){
 const context=getManagedContext(element);
 if(!context.isApplyingUpdate?.())return;
 const previous=state.masonryOrderIdentity,order=items.map(item=>item.key),orderId=orderIdentity(order);
 state.masonryOrderIdentity=orderId;state.persistRevision=(state.persistRevision||0)+1;state.persistConfirmation=null;
 const pending=state.pendingPersist;
 if(!pending||!pending.receipt||!pending.port.isProjectionOf(pending.receipt))return;
 if(!persistCurrent(element,state,pending)||orderId!==pending.orderId||orderId===previous||orderId===pending.previous){state.pendingPersist=null;return;}
 pending.revision=state.persistRevision;
 state.persistConfirmation=()=>{if(!persistCurrent(element,state,pending))return;pending.committed=true;notifyMasonryPersist(element,state,pending);};
}
function orderedItems(element) {
  const items = element._nativeItems || [];
  const order = element._nativeOrder === undefined ? items.map(item => item.key) : keys(element,element._nativeOrder,true);
  return order.map(key => items.find(item => identity(item.key) === identity(key)));
}
function selection(element, items) {
  const selected = element._nativeSelectedKey === undefined ? items.find(item => !item.disabled)?.key ?? null : element._nativeSelectedKey;
  if (selected !== null && !items.some(item => identity(item.key) === identity(selected) && !item.disabled)) throw new TypeError('Selected tab key is absent or disabled');
  return selected;
}
function collapsed(element, items) { return element._nativeCollapsed === undefined ? items.filter(item => item.collapsed).map(item => item.key) : keys(element,element._nativeCollapsed); }
function bind(element, kind, items) {
  const state = stateFor(element), context = getManagedContext(element);
  const refs = items.map(item => ({key:item.key,ref:item.ref,keys:item.keys || context.keys,...(item.title === undefined ? {} : {title:item.title}),...(item.disabled === undefined ? {} : {disabled:item.disabled}),...(item.collapsed === undefined ? {} : {collapsed:item.collapsed})}));
  const signature = JSON.stringify([kind,refs]);
  if (state.signature !== signature) {
    state.lease?.release(); state.lease = null;
    if (items.length) {
      const lease = requestManaged(element,'layout.bind',{kind,items:refs});
      if (!lease || typeof lease.project !== 'function' || typeof lease.release !== 'function') throw new TypeError('A Renderer-owned collection presentation lease is required');
      state.lease = lease;
    }
    state.signature = signature;
  }
  return state.lease;
}
function listenGesture(element,node,type,handler) {
  const context=getManagedContext(element),signal=context?.activitySignal;
  node.addEventListener(type,event=>{
    // A retained control cannot reuse an old activity or a replaced collection.
    if(signal?.aborted || getManagedContext(element)!==context || !context?.isActive() || context.isApplyingUpdate?.() || !element.shadowRoot?.contains(event.currentTarget))return;
    return handler(event);
  });
}
function button(element,label,part,handler) {
  const node=element.ownerDocument.createElement('button');node.type='button';node.textContent=label;node.setAttribute('part',part);listenGesture(element,node,'click',handler);return node;
}
function renderTabs(element,items,lease,commitPhase) {
  const header=element.shadowRoot.querySelector('.tabs'), state=stateFor(element), root=element.shadowRoot;
  const fallback=root.querySelector('slot:not([name])');
  if (!state.tabNodes) state.tabNodes=new Map();
  if (!state.panels) { state.panels=element.ownerDocument.createElement('div');state.panels.setAttribute('part','panels');root.insertBefore(state.panels,fallback); }
  if (fallback) fallback.hidden=items.length>0;
  const selected=selection(element,items), focusKey=selected===null?items.find(item=>!item.disabled)?.key ?? null:selected, retained=new Set(items.map(item=>identity(item.key)));
  for(const [key,nodes] of state.tabNodes)if(!retained.has(key)){nodes.button.remove();nodes.panel.remove();state.tabNodes.delete(key);}
  // The actual Renderer validates and projects all owned originals before controls acquire links.
  lease?.project({kind:'tabs',items:items.map(item=>({key:item.key,ref:item.ref,keys:item.keys || getManagedContext(element).keys})),selectedKey:selected});
  element._tabs=items.map((item)=>{
    const key=identity(item.key);let nodes=state.tabNodes.get(key);
    if(!nodes){
      const control=button(element,'','tab control',()=>{const current=(element._nativeItems||[]).find(row=>identity(row.key)===key);if(current&&!current.disabled)requestNativeTabSelection(element,current.key);});
      const panel=element.ownerDocument.createElement('div'),slot=element.ownerDocument.createElement('slot');panel.setAttribute('part','panel');panel.append(slot);
      listenGesture(element,control,'keydown',(event)=>{
        if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
        event.preventDefault();const available=(element._nativeItems||[]).filter(candidate=>!candidate.disabled),current=available.findIndex(candidate=>identity(candidate.key)===key);
        const next=event.key==='Home'?available[0]:event.key==='End'?available.at(-1):available[(current+(/Left|Up/.test(event.key)?-1:1)+available.length)%available.length];
        if(next){requestNativeTabSelection(element,next.key);state.tabNodes.get(identity(next.key))?.button.focus();}
      });
      nodes={button:control,panel,slot};state.tabNodes.set(key,nodes);
    }
    const node=nodes.button;node.textContent=item.title || String(item.key);node.setAttribute('role','tab');node.disabled=!!item.disabled;
    node.tabIndex=key===identityNullable(focusKey)?0:-1;node.setAttribute('aria-selected',String(key===identityNullable(selected)));
    header.append(node);state.panels.append(nodes.panel);
    if(lease){if(typeof lease.linkControl!=='function')throw new TypeError('Renderer-owned tab accessibility links are required');lease.linkControl(item.key,node,nodes.panel,nodes.slot);}
    return node;
  });
  element._hasRenderedTabs=true;
  confirmTabSelection(element,state,items,selected,commitPhase);
}

function identityNullable(key) { return key===null?null:identity(key); }
function confirmMasonryLayout(element,items,collapsedKeys) {
  const context=getManagedContext(element),state=stateFor(element),activity=context.activitySignal;
  const detail={columns:element.getAttribute('columns')||'3',gap:element.getAttribute('gap')||'1.5rem',order:items.map(item=>String(item.key))};
  const signature=JSON.stringify([detail.columns,detail.gap,items.map(item=>[identity(item.key),item.ref,item.keys||context.keys]),collapsedKeys.map(identity)]);
  const notify=()=>queueMicrotask(()=>{
    if(activity.aborted||getManagedContext(element)!==context||!context.isActive()||state.layoutSignature===signature)return;
    const current=orderedItems(element),now=JSON.stringify([element.getAttribute('columns')||'3',element.getAttribute('gap')||'1.5rem',current.map(item=>[identity(item.key),item.ref,item.keys||context.keys]),collapsed(element,current).map(identity)]);
    if(now!==signature)return;
    state.layoutSignature=signature;
    emitManagedEvent(element,'masonry-layout',detail);
  });
  if(context.isApplyingUpdate?.()&&context.projectionCommitPortV1)state.layoutConfirmation=notify;else notify();
}
function renderMasonry(element,items,lease,commitPhase) {
  const state=stateFor(element), root=element.shadowRoot, slot=root.querySelector('slot');
  slot.hidden=false;slot.style.display='contents';element._applyAttributes();
  if (!state.controls) { state.controls=element.ownerDocument.createElement('div');state.controls.setAttribute('part','collection-controls');state.controls.setAttribute('role','toolbar');state.controls.setAttribute('aria-label','Masonry layout');root.insertBefore(state.controls,element._container); }
  state.controls.replaceChildren();
  const collapsedKeys=collapsed(element,items), collapsedSet=new Set(collapsedKeys.map(identity));
  const emitOrder=(from,to)=>{if(from<0||to<0||from>=items.length||to>=items.length||from===to)return;const order=items.map(item=>item.key);const moved=order.splice(from,1)[0];order.splice(to,0,moved);requestMasonryOrder(element,order,collapsedKeys);};
  items.forEach((item,index)=>{
    const control=element.ownerDocument.createElement('span');control.setAttribute('part','item-controls');
    const toggle=button(element,item.title || String(item.key),'collapse control',()=>{const next=collapsedKeys.filter(key=>identity(key)!==identity(item.key));if(!collapsedSet.has(identity(item.key)))next.push(item.key);request(element,'masonry-change-requested',{order:items.map(entry=>entry.key),collapsed:next});});
    toggle.setAttribute('aria-expanded',String(!collapsedSet.has(identity(item.key))));toggle.disabled=!!item.disabled;
    const up=button(element,'↑','move-up control',()=>emitOrder(index,index-1));up.disabled=index===0 || !!item.disabled;up.setAttribute('aria-label',`Move ${item.title || item.key} up`);
    const down=button(element,'↓','move-down control',()=>emitOrder(index,index+1));down.disabled=index===items.length-1 || !!item.disabled;down.setAttribute('aria-label',`Move ${item.title || item.key} down`);
    control.append(toggle,up,down);control.draggable=!item.disabled;
    listenGesture(element,control,'dragstart',(event)=>{state.dragged=item.key;state.preview=element.ownerDocument.createElement('div');state.preview.textContent=item.title || String(item.key);state.preview.inert=true;state.preview.setAttribute('aria-hidden','true');state.preview.setAttribute('part','drag-preview');root.append(state.preview);const rect=lease?.measure?.(item.ref,item.keys);if(rect){state.preview.style.width=`${rect.width}px`;state.preview.style.height=`${rect.height}px`;}event.dataTransfer?.setDragImage?.(state.preview,0,0);});
    listenGesture(element,control,'dragover',(event)=>{if(state.dragged!==null)event.preventDefault();});
    listenGesture(element,control,'drop',(event)=>{if(state.dragged===null)return;event.preventDefault();const from=items.findIndex(entry=>identity(entry.key)===identity(state.dragged));if(from>=0)emitOrder(from,index);state.dragged=null;state.preview?.remove();state.preview=null;});
    listenGesture(element,control,'dragend',()=>{state.dragged=null;state.preview?.remove();state.preview=null;});
    state.controls.append(control);
  });
  lease?.project({kind:'masonry',items:items.map(item=>({key:item.key,ref:item.ref,keys:item.keys || getManagedContext(element).keys})),order:items.map(item=>item.key),collapsed:collapsedKeys});
  confirmMasonryLayout(element,items,collapsedKeys);
  if(commitPhase)confirmMasonryPersist(element,state,items);
}
export function projectNativeCollection(element,kind,commitPhase=false) {
  const context=getManagedContext(element);if(!context?.isActive())return;
  const state=stateFor(element);if(kind==='masonry'&&context.isApplyingUpdate?.())state.layoutConfirmation=null;
  if(kind==='masonry'&&context.isApplyingUpdate?.())state.persistConfirmation=null;
  const items=orderedItems(element), lease=bind(element,kind,items);
  if(!context.isApplyingUpdate?.()){if(kind==='masonry')state.masonryOrderIdentity=orderIdentity(items.map(item=>item.key));else state.tabCommittedIdentity=identityNullable(selection(element,items));}
  if(kind==='tabs')renderTabs(element,items,lease,commitPhase);else renderMasonry(element,items,lease,commitPhase);
}
export function prepareNativeCollection(element,kind) {
  const context = getManagedContext(element);
  if (context.registerProjectionValidator) context.onCleanup(context.registerProjectionValidator((next) => {
    const items = validateCollectionItems(next.properties.items || element._nativeItems || []), known = new Set(items.map(item => identity(item.key)));
    for (const field of ['order','collapsed']) if (next.properties[field] !== undefined) {
      const values = next.properties[field], ids = values.map(identity);
      if (new Set(ids).size !== ids.length || ids.some(id => !known.has(id)) || field === 'order' && ids.length !== items.length) throw new TypeError('Invalid atomic collection key projection');
    }
    if (next.properties.selectedKey != null && !known.has(identity(next.properties.selectedKey))) throw new TypeError('Unknown selected tab key');
  }));
  if(context.projectionCommitPortV1){
    const port=context.projectionCommitPortV1;
    if(port.schema!=='xtend.rmt.native-projection-commit-port.v1'||port.apiVersion!=='1.0.0'||typeof port.subscribe!=='function')throw new TypeError('Collection notification requires projection completion API1');
    context.onCleanup(port.subscribe(()=>{const state=stateFor(element),field=kind==='tabs'?'tabConfirmation':'layoutConfirmation',notify=state[field],persist=kind==='masonry'?state.persistConfirmation:null;state[field]=null;state.persistConfirmation=null;if(kind==='tabs')state.tabCommittedIdentity=identityNullable(selection(element,orderedItems(element)));notify?.();persist?.();}));
  }
  if (context.onProjection) context.onCleanup(context.onProjection(() => projectNativeCollection(element,kind,true)));
}
export function connectNativeCollection(element,kind) {
  projectNativeCollection(element,kind);
  const slot=element.shadowRoot.querySelector('slot:not([name])');if(slot)componentListen(element,slot,'slotchange',()=>projectNativeCollection(element,kind));
  onManagedCleanup(element,()=>{const state=stateFor(element);state.lease?.release();state.lease=null;state.signature=null;state.preview?.remove();state.preview=null;state.dragged=null;state.controls?.remove();state.controls=null;state.panels?.remove();state.panels=null;state.tabNodes?.clear();state.pendingSelection=null;state.tabCommittedIdentity=undefined;state.tabRevision=0;state.pendingPersist=null;state.persistConfirmation=null;state.persistRevision=0;state.masonryOrderIdentity=undefined;state.tabConfirmation=null;state.layoutConfirmation=null;state.layoutSignature=undefined;state.selectedIdentity=undefined;element._tabs=kind==='tabs'?[]:element._tabs;if(kind==='tabs'){const fallback=element.shadowRoot.querySelector('slot:not([name])');if(fallback)fallback.hidden=false;element.shadowRoot.querySelector('.tabs').replaceChildren();}});
}
export function setNativeCollectionItems(element,items,kind) {if(items===undefined&&getManagedContext(element)?.isApplyingUpdate()){element._nativeItems=[];return;}element._nativeItems=validateCollectionItems(items);if (!getManagedContext(element)?.isApplyingUpdate()) projectNativeCollection(element,kind);}
export function setNativeCollectionSelection(element,key) {if(key===undefined&&getManagedContext(element)?.isApplyingUpdate()){element._nativeSelectedKey=undefined;return;}if(key!==null)identity(key);element._nativeSelectedKey=key;if (!getManagedContext(element)?.isApplyingUpdate()) projectNativeCollection(element,'tabs');}
export function setNativeCollectionOrder(element,order) {if(order===undefined&&getManagedContext(element)?.isApplyingUpdate()){element._nativeOrder=undefined;return;}element._nativeOrder=getManagedContext(element)?.isApplyingUpdate()?order.slice():keys(element,order,true);if (!getManagedContext(element)?.isApplyingUpdate()) projectNativeCollection(element,'masonry');}
export function setNativeCollectionCollapsed(element,values) {if(values===undefined&&getManagedContext(element)?.isApplyingUpdate()){element._nativeCollapsed=undefined;return;}element._nativeCollapsed=getManagedContext(element)?.isApplyingUpdate()?values.slice():keys(element,values);if (!getManagedContext(element)?.isApplyingUpdate()) projectNativeCollection(element,'masonry');}
