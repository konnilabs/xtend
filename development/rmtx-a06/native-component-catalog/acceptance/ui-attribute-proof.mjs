// SPDX-License-Identifier: Apache-2.0
// API 1: effects of individual offered attributes, through the actual Model.
// Host reflection is necessary; the oracle additionally observes the consuming
// control, physical presentation, validated intent, or native constraint.
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const choices={speed:'2',pause:'10',duration:'60',max:'200',placement:'right',pack:'lucide','icon-pack':'lucide','menu-mode':'fullscreen','menu-placement':'start','menu-breakpoint':'2000px',texts:'["Owned AB"]',cursor:'~','text-box':'true'};
function control(element){return element._input||element._select||element._textarea||element.shadowRoot.querySelector('input,select,textarea');}
function observable(element){
 const styles=['display','position','width','height','color','backgroundColor','backgroundImage','padding','gap','gridTemplateColumns','flexDirection','fontSize','visibility','animationDuration','animationPlayState','top','left','right','bottom','borderColor','borderWidth','lineHeight','alignItems','justifyContent'];
 return JSON.stringify({html:element.shadowRoot.innerHTML,style:element.style.cssText,computed:[element,...element.shadowRoot.querySelectorAll('*')].filter(node=>!['style','slot'].includes(node.localName)).map(node=>styles.map(name=>getComputedStyle(node)[name]))});
}
async function until(predicate,message,deadline=2500){const end=Date.now()+deadline;while(!predicate()&&Date.now()<end)await wait(5);if(!predicate())throw Error(message);}
function assertControlAttribute(proof,element,name,value){
 const input=control(element);if(!input)return false;
 if(!(name in input))return false;
 if(['value','name','placeholder','type','accept','rows','minLength','maxLength','multiple','required','disabled','readOnly','checked'].includes(name)){
  proof.equal(input[name],typeof input[name]==='number'?Number(value):value,`Actual ${element.localName} control.${name}`);return true;
 }
 return false;
}
export async function assertUiAttributes({f,row,proof,browserRun,attributeValue,eventCount}){
 const element=f.element,failures=[];
 for(const[name,spec]of Object.entries(row.attributes)){
  try{
   await f.project({attributes:Object.fromEntries(Object.keys(row.attributes).map(key=>[key,null]))});
   const beforeCount=eventCount?eventCount(f,'before-navigate'):0;
   let value=Object.hasOwn(choices,name)?choices[name]:attributeValue(row,name),base={};
   if(row.tag==='x-calendar'){
    base={value:'2026-11-15'};
    if(name==='min')value='2026-11-10';if(name==='max')value='2026-11-20';
    if(name==='required')base.value='';if(name==='value')value='2026-11-19';
   }
   if(row.tag==='x-progress'&&name==='max')base.value='37';
   if(row.tag==='x-section'&&name==='layout')value='row';
   if(row.tag==='x-status'&&name==='polite')base.type='warning';
   if(row.tag==='x-lightbox'&&['src','alt'].includes(name))base.open=true;
   if(row.tag==='x-header'){
    if(name!=='menu-open')base['menu-open']=true;
    if(name==='brand-collapse')base.title='Owned header title';
    if(name==='menu-mode')base['menu-mode']='drawer';
   }
   if(row.tag==='x-popover'&&name==='placement')base.open=true;
   if(row.tag==='x-drawer'&&name==='placement'){base.open=true;value='left';}
   if(row.tag==='x-button'&&name==='overlay')base={loading:false,label:'Owned button'};
   if(row.tag==='x-toast'&&name==='hidden')base={open:true,duration:'0'};
   if(row.tag==='x-tooltip'){
    if(name==='placement')base={open:true,label:'Owned tooltip text',for:'afterView'};
    if(name==='for'){base={open:true,label:'Owned tooltip text'};value='afterView';};
    if(name==='delay')base.open=false;
   }
   if(row.tag==='x-link'&&name==='navigation')base.href='/role-target';
   if(['x-alert','x-toast'].includes(row.tag)&&name==='duration'){if(row.tag==='x-toast'){base.hidden=false;base.open=true;}base.duration='0';}
   if(row.tag==='x-icon'&&!['name','pack','src'].includes(name))base={name:'close',pack:'core',...(name==='decorative'?{label:'Owned icon'}:{})};
   if(row.tag==='x-icon'&&name==='pack')base.name='accessibility';
   if(row.tag==='x-icon'&&name==='name'){base.pack='core';value='close';}
   if(row.tag==='x-icon'&&name==='size')value='24px';
   if(row.tag==='x-button'&&name==='icon-pack')base['icon-name']='accessibility';
   if(row.tag==='x-keymap'&&['locale','platform'].includes(name))base.open=true;
   if(row.tag==='x-button'&&name==='size')value='large';
   if(row.tag==='x-spinner'&&name==='size')value='32';
   if(row.tag==='x-spinner'&&name==='speed')value='2s';
   if(row.tag==='x-icon'&&name==='size')value='24px';
   if(row.tag==='x-header'&&name==='logo-size')base.src=window.location.origin+'/role-image.svg';
   if(row.tag==='x-popover'&&name==='anchor'){base.open=true;value='afterView';}
   if(row.tag==='x-hero'){f.root.setAttribute('data-theme',name.endsWith('-dark')?'dark':'light');if(name.startsWith('overlay-'))base.overlay=true;}
   if(row.tag==='x-type')base={texts:'["AB"]',speed:'1',pause:'2000',loop:false};
   if(row.tag==='x-textarea'&&['lang','language','highlight','syntax-highlight','line-numbering'].includes(name))base={value:'const owned = 1;\nconst next = 2;',...(name==='lang'||name==='language'?{'syntax-highlight':true}:{})};
   if(name==='value'&&row.tag==='x-select')value='two';
   await f.project({attributes:base});
   if(row.tag==='x-status'&&name==='polite')proof.equal(element._status.getAttribute('aria-live'),'assertive','The prerequisite warning must start as an actual alert');
   if(browserRun&&row.tag==='x-tooltip'&&name==='placement')f.root.querySelector('[data-native-role-command="fullscreen"]').scrollIntoView({block:'center'});
   const beforeButton=browserRun&&row.tag==='x-button'&&name==='overlay'?element._btn.getBoundingClientRect():null;
   const before=observable(element),eventName=row.tag==='x-alert'?'alert-dismissed':row.tag==='x-toast'?'toast-dismissed':null,eventBefore=eventName?eventCount(f,eventName):null;
   if(row.tag==='x-button'&&name==='overlay')await f.project({attributes:{loading:true}});
   const heroBefore=eventCount(f,'hero-animated'),typedBefore=eventCount(f,'typing-completed'),start=Date.now();await f.project({attributes:{[name]:value}});
   proof.equal(element.hasAttribute(name),true,row.tag+'.'+name);
   proof.equal(element.getAttribute(name),spec.type==='boolean'?'':String(value),row.tag+'.'+name+' reflection');
   let observed=false;
   if(row.tag==='x-calendar'){
    if(name==='min'||name==='max'){
     const blocked=name==='min'?'2026-11-01':'2026-11-30',available='2026-11-15';
     proof.equal(element._nativeDayNodes.get(blocked).getAttribute('aria-disabled'),'true');proof.ok(element._nativeDayNodes.get(available).getAttribute('aria-disabled')!=='true');observed=true;
    }else if(name==='required'){proof.equal(element.checkValidity(),false);await f.project({attributes:{value:'2026-11-15'}});proof.equal(element.checkValidity(),true);observed=true;}
    else if(name==='name'){
     // The name is consumed by the real form owner, rather than asserted only
     // against the custom-element host. Calendar's facade participates too.
     proof.equal(element.getAttribute('name'),value);proof.equal(element.value,'2026-11-15');
     if(browserRun){proof.ok(f.root.localName==='form','Calendar attribute fixture must have an authored form owner');proof.equal(new FormData(f.root).get(value),'2026-11-15');}observed=true;
    }
   }
   if(['x-input','x-select','x-textarea','x-checkbox','x-radio','x-toggle'].includes(row.tag)){
    const alias={maxlength:'maxLength',minlength:'minLength',readonly:'readOnly'}[name]||name;
    observed=assertControlAttribute(proof,element,alias,spec.type==='boolean'?true:value)||observed;
   }
   if(row.tag==='x-select'&&name==='placeholder'){
    const option=control(element).options[0];proof.ok(option);proof.equal(option.disabled,element.hasAttribute('required'));proof.equal(option.value,'');proof.equal(option.textContent,value);observed=true;
   }
   if(['x-alert','x-toast'].includes(row.tag)&&name==='duration'){
    await until(()=>eventCount(f,eventName)>eventBefore,'Actual '+row.tag+' duration must request its Model dismiss');proof.ok(Date.now()-start>=Number(value)-15,'Dismiss cannot precede its configured duration');observed=true;
   }
   if(row.tag==='x-masonry'&&name==='save-positions'){
    const before=eventCount(f,'masonry-persist-requested');element.shadowRoot.querySelector('[part="move-down control"]').click();
    await until(()=>eventCount(f,'masonry-persist-requested')===before+1,'A real admitted reorder must ask its Model to persist');await f.idle();
    const state=f.snapshot().state.states.ui;proof.deepEqual(state.persistedOrder,element.order);proof.equal(state.persistedSchema,'xtend.rmt.native-masonry-persist-request.v1');proof.equal(state.persistedApiVersion,'1.0.0');proof.ok(state.persistedOrder.some(key=>typeof key==='number')&&state.persistedOrder.some(key=>typeof key==='string'),'Persisted keys must preserve number/string identities');observed=true;
   }
   if(row.tag==='x-progress'&&name==='max'){
    proof.equal(element._track.getAttribute('aria-valuemax'),'200');proof.equal(element.percent,19);observed=true;
   }
   if(row.tag==='x-drawer'&&name==='route-aware'){
    const before=eventCount(f,'drawer-route-selected');element.querySelector('a').click();await f.idle();proof.equal(eventCount(f,'drawer-route-selected'),before+1);
    await f.project({attributes:{'route-aware':false}});const disabled=eventCount(f,'drawer-route-selected'),fallback=element.querySelector('a');fallback.addEventListener('click',event=>event.preventDefault(),{once:true});fallback.click();await f.idle();proof.equal(eventCount(f,'drawer-route-selected'),disabled);observed=true;
   }
   if(name.startsWith('aria-')){
    if(row.tag==='x-spinner')proof.equal(element._spinner.getAttribute(name),String(value),'The actual inner status consumes its controlled ARIA value');
    const property=({'aria-valuetext':'ariaValueText'})[name]||name.replace(/-([a-z])/g,(_,char)=>char.toUpperCase());
    if(browserRun)proof.equal(element[property],String(value),'The browser accessibility reflection must consume the authored ARIA value');
    observed=true;
   }
   if(row.tag==='x-popover'&&name==='anchor'){
    const anchor=f.root.querySelector('[data-native-role-command="fullscreen"]'),before=eventCount(f,'popover-closed');
    proof.ok(f.calls.some(call=>call.renderer==='createNativeOverlayLease'&&call.args?.[1]?.schema==='xtend.rmt.native-popover-anchor-request.v1'),'The explicit local ref must acquire its actual Renderer anchor lease');
    proof.equal(element._panel.style.position,'fixed');anchor.click();await f.idle();proof.equal(eventCount(f,'popover-closed'),before+1);observed=true;
   }
   if(row.tag==='x-icon'&&['name','pack'].includes(name)){
    proof.equal(element.snapshot().resolved,true);proof.ok(element.shadowRoot.querySelector('svg'),'The actual named local icon must render SVG');proof.equal(element.snapshot()[name],value);observed=true;
   }
   if(row.tag==='x-hero'&&name==='animate'){
    await until(()=>eventCount(f,'hero-animated')>heroBefore,'A live animate projection must execute its actual owner-bound animation frame');proof.ok(element.shadowRoot.querySelector('.content').classList.contains('show'));observed=true;
   }
   if(row.tag==='x-status'&&name==='polite'){
    proof.equal(element._status.getAttribute('aria-live'),'polite','The actual warning status must adopt the declared polite announcement policy');observed=true;
   }
   if(row.tag==='x-button'&&name==='overlay'){
    const button=element._btn,label=button.querySelector('.label'),spinner=element._spinner;
    proof.equal(button.disabled,true);proof.equal(label.textContent.includes('Owned button'),true);proof.equal(button.getAttribute('aria-busy'),'true');
    if(browserRun){
     const rect=button.getBoundingClientRect(),spin=spinner.getBoundingClientRect();proof.equal(getComputedStyle(label).opacity,'0');proof.ok(Math.abs(rect.width-beforeButton.width)<0.01&&Math.abs(rect.height-beforeButton.height)<0.01,'The loading overlay must preserve resting button dimensions');proof.ok(Math.abs((spin.left+spin.width/2)-(rect.left+rect.width/2))<1&&Math.abs((spin.top+spin.height/2)-(rect.top+rect.height/2))<1,'The actual loading spinner must be centered');
     await f.project({attributes:{loading:false}});const restored=button.getBoundingClientRect();proof.equal(getComputedStyle(label).opacity,'1');proof.ok(Math.abs(restored.width-beforeButton.width)<0.01&&Math.abs(restored.height-beforeButton.height)<0.01,'Leaving overlay loading restores resting layout');
     await f.project({attributes:{loading:true,overlay:false}});proof.equal(getComputedStyle(label).opacity,'1');proof.equal(getComputedStyle(spinner).position,'static');
     await f.project({attributes:{overlay:true}});proof.equal(getComputedStyle(label).opacity,'0');proof.equal(getComputedStyle(spinner).position,'absolute');
    }observed=true;
   }
   if(row.tag==='x-header'&&name==='shadow'){
    if(browserRun){proof.ok(getComputedStyle(element.shadowRoot.querySelector('header')).boxShadow!=='none');await f.project({attributes:{shadow:false}});proof.equal(getComputedStyle(element.shadowRoot.querySelector('header')).boxShadow,'none');}observed=true;
   }
   if(row.tag==='x-hero'&&name==='text-box'){
    const heading=element.querySelector('h1[slot="hero-title"]');proof.ok(heading,'The actual Hero title slot must contain its supported authored H1');
    if(browserRun){const style=getComputedStyle(heading);proof.ok(Number.parseFloat(style.paddingTop)>0,'The actual slotted heading consumes text-box padding');proof.ok(Number(style.fontWeight)>=600);proof.ok(style.backgroundColor!=='rgba(0, 0, 0, 0)');}observed=true;
   }
   if(row.tag==='x-form'&&name==='disabled'){
    proof.equal(element.getAttribute('aria-disabled'),'true');if(browserRun)proof.ok(Number(getComputedStyle(element._form).opacity)<1);observed=true;
   }
   if(row.tag==='x-icon'&&name==='label'){proof.equal(element.getAttribute('role'),'img');proof.equal(element.getAttribute('aria-label'),value);proof.equal(element.hasAttribute('aria-hidden'),false);observed=true;}
   if(row.tag==='x-icon'&&name==='decorative'){proof.equal(element.getAttribute('aria-hidden'),'true');proof.equal(element.hasAttribute('role'),false);proof.equal(element.hasAttribute('aria-label'),false);observed=true;}
   if(row.tag==='x-status'&&name==='state'){await f.command('snapshot');proof.equal(f.lastCommandEffect.result.status,value);observed=true;}
   if(row.tag==='x-toast'&&name==='hidden'){if(browserRun){proof.equal(getComputedStyle(element).display,'none');proof.equal(element.getBoundingClientRect().height,0);}observed=true;}
   if(row.tag==='x-keymap'&&name==='locale'){
    proof.equal(element.shadowRoot.querySelector('[part="surface"]').lang,value);observed=true;
   }
   if(row.tag==='x-keymap'&&name==='platform'){
    const keys=[...element.shadowRoot.querySelectorAll('kbd')].map(node=>node.textContent).join(' ');
    proof.ok(keys.includes('Ctrl+S'),'The actual pc key label must project Mod+S as Ctrl+S');
    await f.project({attributes:{platform:'mac'}});proof.ok([...element.shadowRoot.querySelectorAll('kbd')].some(node=>node.textContent==='⌘+S'));observed=true;
   }
   if(row.tag==='x-link'&&name==='navigation'){
    element._anchor.click();await f.idle();
    proof.equal(f.snapshot().state.states.ui.navigationKind,value);proof.ok(eventCount(f,'before-navigate')>beforeCount);observed=true;
   }
   if(row.tag==='x-type'){
    if(name==='texts'){await until(()=>element._textSpan.textContent.includes('Owned AB'),'Actual typing must consume the new texts');observed=true;}
    if(name==='speed'||name==='pause'){proof.equal(name==='speed'?element._speed:element._pause,Number(value));await until(()=>eventCount(f,'typing-completed')>typedBefore,'Configured typing cycle must actually complete');observed=true;}
    if(name==='cursor'){await until(()=>element._textSpan.textContent.includes('~'),'Configured cursor must be rendered');observed=true;}
    if(name==='loop'){const n=eventCount(f,'typing-started');await f.project({attributes:{pause:'1'}});await until(()=>eventCount(f,'typing-started')>=n+2,'Loop must execute more than one real typing cycle');await f.project({attributes:{loop:false}});observed=true;}
    if(name==='blinking-cursor'){proof.ok(element.shadowRoot.contains(element._cursorSpan));observed=true;}
   }
   if(row.tag==='x-textarea'&&name==='submit-on-enter'){
    const n=eventCount(f,'textarea-submit'),input=control(element);input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));await f.idle();proof.equal(eventCount(f,'textarea-submit'),n+1);
    await f.project({attributes:{'submit-on-enter':false}});input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));await f.idle();proof.equal(eventCount(f,'textarea-submit'),n+1);observed=true;
   }
   if(row.tag==='x-tooltip'&&name==='delay'){
    await f.project({attributes:{delay:'80'}});const n=eventCount(f,'tooltip-opened');element.show({source:'attribute-proof'});await wait(20);proof.equal(eventCount(f,'tooltip-opened'),n);await until(()=>eventCount(f,'tooltip-opened')===n+1,'Configured tooltip delay must expire');observed=true;
   }
   if(!observed){
    // DOM/CSSOM effects include actual shadow controls and computed host state,
    // not the host attribute serialization being tested above.
    if(browserRun)proof.ok(observable(element)!==before,`No actual consuming presentation effect for ${row.tag}.${name}`);
    else proof.ok(element.shadowRoot,'Node projection must keep its actual admitted implementation');
   }
  }catch(error){failures.push(row.tag+'.'+name+': '+error.message);}
 }
 if(failures.length)throw Error('Individual attribute effects failed:\n'+failures.join('\n'));
}
