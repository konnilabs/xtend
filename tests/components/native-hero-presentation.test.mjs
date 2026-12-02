// SPDX-License-Identifier: Apache-2.0
// Actual managed bridge/CustomElement and MutationObserver; no browser-layout claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{JSDOM}=require('jsdom');
const dom=new JSDOM('<!doctype html><main></main>',{url:'http://localhost/',pretendToBeVisual:true});
for(const name of ['window','document','HTMLElement','Element','Node','Event','CustomEvent','MutationObserver','customElements','DOMParser','AbortController','AbortSignal'])globalThis[name]=dom.window[name];
globalThis.getComputedStyle=window.getComputedStyle.bind(window);
globalThis.requestAnimationFrame=window.requestAnimationFrame.bind(window);globalThis.cancelAnimationFrame=window.cancelAnimationFrame.bind(window);
const observed=[],ActualObserver=window.MutationObserver;
window.MutationObserver=class{
 constructor(callback){this.actual=new ActualObserver(callback);}
 observe(target,options){observed.push(target);this.actual.observe(target,options);}
 disconnect(){this.actual.disconnect();}
};
const bridge=require('../../tools/xtensions/native-component-managed');
const descriptor=require('../../tools/xtensions/native-component-catalog-v2').NATIVE_COMPONENT_CATALOG_V2.find(row=>row.tag==='x-hero');
const {default:XHero}=await import('../../components/xhero.definition.js');
customElements.define('x-hero',XHero);
const flush=()=>new Promise(resolve=>setTimeout(resolve,0));let sequence=0;
const colors={background:'#112233','background-light':'#123456','background-dark':'#654321','font-color':'#102030','font-color-light':'#234567','font-color-dark':'#765432','overlay-light':'rgba(10, 20, 30, 0.2)','overlay-dark':'rgba(30, 20, 10, 0.4)',overlay:true};
function fixture(theme='light',attributes=colors,dispatch){
 const scope=document.createElement('section');scope.setAttribute('data-theme',theme);document.querySelector('main').append(scope);
 const element=document.createElement('x-hero'),requests=[],actions=[];let current=true,values={...attributes};
 const context=bridge.prepareNativeComponent(element,{descriptor,owner:{documentId:'hero-theme',surfaceId:'owner'+(++sequence),controllerId:'controller',generation:1},ref:'hero'+sequence,keys:[1,'1'],isCurrent:()=>current,
  ports:{dispatch(capability,args,lease){requests.push({capability,args});return dispatch?dispatch(capability,args,lease):null;},dispatchValidatedIntent(action,payload){actions.push({action,payload});}}});
 bridge.updateNativeComponent(element,{attributes:values});scope.append(element);
 return{scope,element,context,requests,actions,project(next){values={...values,...next};bridge.updateNativeComponent(element,{attributes:values});},retire(){current=false;},close(){bridge.disposeNativeComponent(element);scope.remove();}};
}
function presentation(element){const hero=element.shadowRoot.querySelector('.hero'),overlay=element.shadowRoot.querySelector('.overlay');return{hero,background:hero.style.backgroundColor,color:hero.style.color,overlay:overlay?.style.backgroundColor};}
test('parallel managed Hero owners render their actual local theme colors and overlays',async()=>{
 const light=fixture('light'),dark=fixture('dark');try{
  const first=presentation(light.element),second=presentation(dark.element);
  assert.equal(first.background,'rgb(18, 52, 86)');assert.equal(first.color,'rgb(35, 69, 103)');assert.equal(first.overlay,'rgba(10, 20, 30, 0.2)');
  assert.equal(second.background,'rgb(101, 67, 33)');assert.equal(second.color,'rgb(118, 84, 50)');assert.equal(second.overlay,'rgba(30, 20, 10, 0.4)');
  const foreign=dark.element.outerHTML,foreignShadow=dark.element.shadowRoot.innerHTML;
  light.scope.setAttribute('data-theme','dark');await flush();
  assert.equal(presentation(light.element).hero,first.hero,'A theme change must preserve the current rendered controls.');
  assert.equal(presentation(light.element).background,second.background);assert.equal(presentation(light.element).color,second.color);
  assert.equal(dark.element.outerHTML,foreign);assert.equal(dark.element.shadowRoot.innerHTML,foreignShadow);
  assert.deepEqual(light.requests,[]);assert.deepEqual(dark.requests,[]);
  assert(!observed.includes(document)&&!observed.includes(document.body)&&!observed.includes(document.documentElement),'Managed theme observation stays inside local owners.');
 }finally{light.close();dark.close();}
});
test('missing themed values retain generic colors and scoped CSS defaults',async()=>{
 const f=fixture('dark',{background:'#112233','font-color':'#102030',overlay:true});try{
  assert.equal(presentation(f.element).background,'rgb(17, 34, 51)');assert.equal(presentation(f.element).color,'rgb(16, 32, 48)');
  f.project({background:null,'font-color':null});const hero=presentation(f.element).hero;
  assert.equal(hero.style.backgroundColor,'');assert.equal(hero.style.getPropertyValue('--xtend-layout-surface-default'),'#121212');assert.equal(hero.style.getPropertyValue('--xtend-layout-text-default'),'#ffffff');
  f.scope.setAttribute('data-theme','light');await flush();assert.equal(hero.style.getPropertyValue('--xtend-layout-surface-default'),'#ffffff');assert.equal(hero.style.getPropertyValue('--xtend-layout-text-default'),'#000000');
  assert.equal(f.element.style.cssText,'','Presentation does not rewrite host or author CSS.');
 }finally{f.close();}
});
test('suspend, resume, replacement and dispose fence old theme continuations',async()=>{
 const f=fixture('light');try{
  const old=presentation(f.element).hero;
  f.scope.setAttribute('data-theme','dark');bridge.suspendNativeComponent(f.element);await flush();assert.equal(old.style.backgroundColor,'rgb(18, 52, 86)');
  bridge.resumeNativeComponent(f.element);const resumed=presentation(f.element).hero;assert.notEqual(resumed,old);assert.equal(resumed.style.backgroundColor,'rgb(101, 67, 33)');
  f.project({'background-dark':'#010203'});const replaced=presentation(f.element).hero;assert.notEqual(replaced,resumed);assert.equal(replaced.style.backgroundColor,'rgb(1, 2, 3)');
  f.scope.setAttribute('data-theme','light');f.close();const before=replaced.style.cssText;await flush();assert.equal(replaced.style.cssText,before);assert.equal(f.context.isCurrent(),false);
 }finally{f.close();}
});
test('invalid theme colors cannot change the actual managed host or image boundary',()=>{
 const f=fixture('light');try{
  for(const name of ['background-light','background-dark','overlay-light','overlay-dark','font-color-light','font-color-dark']){
   const host=f.element.outerHTML,shadow=f.element.shadowRoot.innerHTML;
   assert.throws(()=>f.project({[name]:'url(https://hero-denied.invalid/image)'}),/managed|function|color/iu);
   assert.equal(f.element.outerHTML,host);assert.equal(f.element.shadowRoot.innerHTML,shadow);assert.deepEqual(f.requests,[]);
   // A rejected full projection is not a new approved input.
   f.project({[name]:colors[name]});
  }
 }finally{f.close();}
});
test('Hero image admission reuses the active owner fence before assigning CSS URLs',()=>{
 let element,releases=0,requests=0;
 const f=fixture('light',{},(capability,args)=>{
  assert.equal(capability,'resource.image');assert.equal(args.url,'http://localhost/owned-image.png');requests++;
  bridge.disposeNativeComponent(element);
  return{release(){releases++;}};
 });element=f.element;
 try{
  const before=element.shadowRoot.innerHTML;
  assert.throws(()=>f.project({'background-image':'/owned-image.png'}),/ended activity/iu);
  assert.equal(requests,1);assert.equal(releases,1);assert.equal(f.context.isCurrent(),false);
  assert.equal(element.shadowRoot.innerHTML,before,'The ended owner cannot assign its admitted image URL.');
  assert.equal(element.shadowRoot.querySelector('.hero').style.backgroundImage,'');
 }finally{f.close();}
});
test('managed text-box targets the actual authored title without rewriting owned slot children',()=>{
 const f=fixture('light',{});try{
  const title=document.createElement('h1');title.slot='hero-title';title.textContent='Owned hero title';
  const body=document.createElement('p');body.textContent='Owned body';f.element.append(title,body);
  const before=title.outerHTML,bodyBefore=body.outerHTML;
  f.project({'text-box':'true'});
  assert.equal(title.assignedSlot,f.element.shadowRoot.querySelector('slot[name="hero-title"]'));
  assert.equal(title.outerHTML,before);assert.equal(body.outerHTML,bodyBefore);
  const css=f.element.shadowRoot.querySelector('style').textContent;
  assert.match(css,/:host\(\[text-box="true"\]\) ::slotted\(h1\[slot="hero-title"\]\)\s*\{/u);
  assert.match(css,/padding: var\(--hero-title-padding, 0\.5em 1\.2em\)/u);
  assert.equal(title.classList.contains('hero-title-box'),false,'Managed presentation cannot mutate the authored title class');
  f.project({'text-box':null});assert.equal(f.element.hasAttribute('text-box'),false);
  assert.equal(title.assignedSlot,f.element.shadowRoot.querySelector('slot[name="hero-title"]'));
  assert.equal(title.outerHTML,before);assert.equal(body.outerHTML,bodyBefore);
  const stale=f.element.shadowRoot.innerHTML;bridge.suspendNativeComponent(f.element);
  f.project({'text-box':'true'});assert.equal(f.element.shadowRoot.innerHTML,stale,'A suspended owner does not rewrite its rendered presentation');
  bridge.resumeNativeComponent(f.element);assert.equal(title.assignedSlot,f.element.shadowRoot.querySelector('slot[name="hero-title"]'));
  assert.equal(title.outerHTML,before);assert.equal(body.outerHTML,bodyBefore);
 }finally{f.close();}
});
const frame=()=>new Promise(resolve=>window.requestAnimationFrame(()=>resolve()));
const animated=f=>bridge.bindNativeComponentEvents(f.element,[{event:'hero-animated',action:'animated',payload:{}}]);
test('one actual RAF completes initial and later accepted Hero animations without duplicate completion',async()=>{
 const f=fixture('light',{animate:true});animated(f);try{
  const initial=f.element.shadowRoot.querySelector('.content');assert.equal(initial.classList.contains('show'),false);
  await frame();assert.equal(initial.classList.contains('show'),true);assert.equal(f.actions.length,1);
  f.project({animate:true});await frame();assert.equal(f.actions.length,1);
  f.project({animate:false});assert.equal(f.element.shadowRoot.querySelector('.content').classList.contains('show'),true);
  f.project({animate:true});const current=f.element.shadowRoot.querySelector('.content');assert.notEqual(current,initial);assert.equal(current.classList.contains('show'),false);
  await frame();assert.equal(current.classList.contains('show'),true);assert.equal(f.actions.length,2);
 }finally{f.close();}
});
test('rejected Hero projections, replaced controls and ended activities cannot complete stale animations',async()=>{
 const f=fixture('light',{});animated(f);try{
  const fail=f.context.onProjection(()=>{throw Error('later projector failed');});
  assert.throws(()=>f.project({animate:true}),/later projector failed/);fail();await frame();assert.equal(f.actions.length,0);
  f.project({animate:false});f.project({animate:true});const retired=f.element.shadowRoot.querySelector('.content');
  bridge.suspendNativeComponent(f.element);bridge.resumeNativeComponent(f.element);const current=f.element.shadowRoot.querySelector('.content');
  assert.notEqual(current,retired);await frame();assert.equal(retired.classList.contains('show'),false);assert.equal(current.classList.contains('show'),true);assert.equal(f.actions.length,1);
  f.project({align:'left'});const pending=f.element.shadowRoot.querySelector('.content');f.close();await frame();assert.equal(pending.classList.contains('show'),false);assert.equal(f.actions.length,1);
 }finally{f.close();}
});
test.after(()=>{dom.window.close();});
