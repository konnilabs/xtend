// SPDX-License-Identifier: Apache-2.0
import {assertUiImage} from './ui-image-proof.mjs';
/** Actual owner/control effects. This helper never marks a missing capability verified. */
function eventCount(f,name){
  const index=Object.keys(f.descriptor.events).indexOf(name);
  if(index<0)throw Error('Resource oracle requires a captured event '+name);
  return f.modelActions.filter(action=>action==='event'+index).length;
}
function keyboard(element,key){
  return new element.ownerDocument.defaultView.KeyboardEvent('keydown',{key,bubbles:true,composed:true,cancelable:true});
}
export async function assertUiResource({f,row,capability,proof,browserRun}){
  if(!f||f.tag!==row?.tag||!row.capabilities.includes(capability)||typeof proof?.ok!=='function')throw TypeError('An actual offered UI capability and its owner fixture are required');
  const element=f.element;
  if(await assertUiImage({f,row,capability,proof,browserRun}))return true;
  if(capability==='component.validity'){
    const command=['checkValidity','validate','reportValidity'].find(name=>row.commands[name]?.capability===capability);
    if(!command)throw Error('An actual captured validity command is required for '+row.tag);
    const attrs=Object.fromEntries(Object.entries({...(row.tag==='x-radio'?{name:'owned-required-radio'}:{}),required:true,type:'text',min:null,max:null,minlength:null,maxlength:null,pattern:null}).filter(([name])=>Object.hasOwn(row.attributes,name)));
    const checked=Object.hasOwn(row.properties,'checked'),value=Object.hasOwn(row.properties,'value'),values=Object.hasOwn(row.properties,'values');
    let positive,negative;
    if(row.tag==='x-form'){
      if(!Object.hasOwn(f.current,'fieldValue'))throw Error('Form validity needs its authored child value bound to actual Model ui.fieldValue');
      positive={attributes:attrs,fieldValue:'one'};negative={attributes:attrs,fieldValue:''};
    }else if(checked){
      positive={attributes:attrs,properties:{checked:true}};negative={attributes:attrs,properties:{checked:false}};
    }else if(value){
      const valid=row.tag==='x-calendar'?'2026-11-19':'one';
      positive={attributes:attrs,properties:{value:valid,...(values?{values:[valid]}:{})}};
      negative={attributes:attrs,properties:{value:'',...(values?{values:[]}:{})}};
    }else throw Error('An explicit Model-controlled constraint oracle is required for '+row.tag);
    await f.project(positive);await f.command(command);await f.idle();
    proof.equal(f.lastCommandEffect.result,true,'Actual valid controlled native fields must pass '+command);
    await f.project(negative);await f.command(command);await f.idle();
    proof.equal(f.lastCommandEffect.result,false,'Actual required empty/unchecked fields must fail '+command);
    proof.ok(f.context.isCurrent(),'Validity cannot replace the captured owner');
    await f.project(positive);
    return true;
  }
  if(capability==='keyboard.scoped'){
    if(row.tag!=='x-keymap')throw Error('An explicit scoped-keyboard oracle is required for '+row.tag);
    await f.project({attributes:{open:true}});
    proof.equal(element.isOpen(),true);
    const before=eventCount(f,'xkeymap-close');
    document.dispatchEvent(keyboard(element,'Escape'));window.dispatchEvent(keyboard(element,'Escape'));
    await f.idle();proof.equal(eventCount(f,'xkeymap-close'),before,'Foreign document/window keys cannot close an owned keymap');
    element.dispatchEvent(keyboard(element,'Escape'));await f.idle();
    proof.ok(eventCount(f,'xkeymap-close')>before,'The actual owned Escape listener must reach Model');
    proof.equal(element.isOpen(),true,'A gesture alone cannot overwrite controlled open state');
    await f.project({attributes:{open:false}});const closed=eventCount(f,'xkeymap-close');
    element.dispatchEvent(keyboard(element,'Escape'));await f.idle();
    proof.equal(eventCount(f,'xkeymap-close'),closed,'Closed keymaps must release their scoped keyboard lease');
    await f.project({suspended:true,resume:false});
    element.dispatchEvent(keyboard(element,'Escape'));await f.idle();
    proof.equal(eventCount(f,'xkeymap-close'),closed,'Inactive owners cannot deliver held keyboard work');
    await f.project({suspended:false,resume:true});
    return true;
  }
  if(capability==='layout.measure'){
    if(row.tag!=='x-masonry')throw Error('An explicit Renderer measurement oracle is required for '+row.tag);
    const original=[...element.children],control=element.shadowRoot.querySelector('[part="item-controls"]');
    proof.ok(control?.draggable,'The real collection drag control must exist');
    const items=element.items,first=items.find(item=>!item.disabled);
    proof.ok(first,'An enabled typed Renderer item is required');
    const source=f.root.querySelector('[data-role-ref="'+first.ref+'"]');
    proof.ok(source&&original.includes(source));
    const attributes=source.outerHTML,rect=source.getBoundingClientRect();
    control.dispatchEvent(new element.ownerDocument.defaultView.Event('dragstart',{bubbles:true,cancelable:true}));
    const preview=element.shadowRoot.querySelector('[part="drag-preview"]');
    proof.ok(preview,'The actual managed drag handler must acquire a measured preview');
    proof.equal(preview.inert,true);proof.equal(preview.getAttribute('aria-hidden'),'true');
    // CSSOM serializes fractional pixels to fewer decimal places than DOMRect.
    proof.ok(Math.abs(Number.parseFloat(preview.style.width)-rect.width)<0.001,'Preview width must preserve the measured layout within CSSOM serialization precision');
    proof.ok(Math.abs(Number.parseFloat(preview.style.height)-rect.height)<0.001,'Preview height must preserve the measured layout within CSSOM serialization precision');
    if(browserRun)proof.ok(rect.width>0&&rect.height>0,'Browser measurement must use physical authored layout');
    proof.equal(source.outerHTML,attributes,'Measurement cannot rewrite the Renderer-owned original');
    for(const child of original)proof.ok([...element.children].includes(child),'Measurement cannot clone or move author nodes');
    control.dispatchEvent(new element.ownerDocument.defaultView.Event('dragend',{bubbles:true}));
    proof.equal(element.shadowRoot.querySelector('[part="drag-preview"]'),null,'The ephemeral preview is released after drag');
    await f.project({suspended:true,resume:false});
    control.dispatchEvent(new element.ownerDocument.defaultView.Event('dragstart',{bubbles:true,cancelable:true}));
    proof.equal(element.shadowRoot.querySelector('[part="drag-preview"]'),null,'A retained inactive drag control cannot create a preview');
    await f.project({suspended:false,resume:true});
    control.dispatchEvent(new element.ownerDocument.defaultView.Event('dragstart',{bubbles:true,cancelable:true}));
    proof.equal(element.shadowRoot.querySelector('[part="drag-preview"]'),null,'Resume cannot revive a prior collection control');
    return true;
  }
  if(capability==='form.submit'||capability==='form.reset'){
    if(row.tag!=='x-form')throw Error('An explicit form owner oracle is required for '+row.tag);
    await f.project({});
    const action=capability==='form.submit'?'submit':'reset',before=eventCount(f,action);
    const fields=[...element.querySelectorAll('[name]')],data=element.getFormData(),values=fields.map(field=>field.value);
    proof.ok(fields.length>0,'A real authored managed form field is required');
    if(action==='submit')proof.equal(element.validate(),true,'The owned native field must pass actual validity');
    await f.command(action);await f.idle();
    proof.ok(eventCount(f,action)>before,'The actual form command must reach its compiled Model action');
    proof.ok(f.lastCommandEffect,'The exact command must have a Kernel/Fabric effect receipt');
    proof.deepEqual(element.getFormData(),data,'A form request cannot mutate controlled field state');
    proof.deepEqual(fields.map(field=>field.value),values);
    for(const field of fields)proof.ok(element.contains(field),'Form requests retain original authored field owners');
    return true;
  }
  if(capability==='a11y.announce'){
    if(row.tag!=='x-status')throw Error('An explicit live-region owner oracle is required for '+row.tag);
    const foreign=document.querySelector('#foreign-root'),saved=foreign.outerHTML,before=eventCount(f,'status-changed');
    await f.command('announce');await f.idle();
    proof.ok(eventCount(f,'status-changed')>before,'Announce must request its validated Model action');
    const message='Owned role accessibility announcement';
    await f.project({attributes:{message}});
    const region=element.shadowRoot.querySelector('[aria-live]');
    proof.ok(region,'The actual managed status implementation must render its live region');
    proof.equal(region.getRootNode().host,element,'Announcements remain within their managed owner');
    proof.ok(['polite','assertive'].includes(region.getAttribute('aria-live')));
    proof.ok(['status','alert'].includes(region.getAttribute('role')));
    proof.ok(region.textContent.includes(message),'The Model-approved text must reach the live region');
    proof.equal(region.getAttribute('aria-atomic'),'true');
    proof.equal(foreign.outerHTML,saved,'An announcement cannot rewrite a foreign owner');
    return true;
  }
  return false;
}
