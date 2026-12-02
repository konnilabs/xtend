import {managedColor,managedImageURL,managedImageCSS} from './native-style-values.js';
import {admitManagedResource,getManagedContext,emitManagedEvent} from './native-managed.js';
const colorAttributes=['background','background-light','background-dark','overlay-light','overlay-dark','font-color','font-color-light','font-color-dark'];
function projection(element,attributes) {
  const values={};
  for(const name of colorAttributes)if(attributes[name]!==undefined&&attributes[name]!==null&&attributes[name]!=='')values[name]=managedColor(element,attributes[name],name);
  const align=attributes.align||'center',vertical=attributes['vertical-align']||'center';
  if(!['left','center','right','start','end','justify','match-parent'].includes(align))throw new TypeError('Invalid managed Hero align');
  if(!['top','center','bottom'].includes(vertical))throw new TypeError('Invalid managed Hero vertical-align');
  const image=attributes['background-image']?managedImageURL(element,attributes['background-image']):null;
  return{values,align,vertical,image,themed:attributes['background-light']!==undefined&&attributes['background-light']!==null||attributes['background-dark']!==undefined&&attributes['background-dark']!==null};
}
function admit(element,context,values){
  if(values.image&&context.isActive())admitManagedResource(element,'resource.image',{url:values.image,attribute:'background-image'});
}
function localAncestors(element){
  const ancestors=[],document=element.ownerDocument;
  for(let node=element;node&&node!==document.body&&node!==document.documentElement;node=node.parentElement||node.getRootNode()?.host){
    if(ancestors.includes(node))break;
    ancestors.push(node);
  }
  return ancestors;
}
function theme(element){
  return localAncestors(element).find(node=>node.hasAttribute('data-theme'))?.getAttribute('data-theme')==='dark'?'dark':'light';
}
function trackTheme(element,context){
  let observer,epoch=0;
  const stop=()=>{epoch++;observer?.disconnect();observer=null;};
  const resume=()=>{
    stop();
    if(!context.isActive())return;
    const currentEpoch=epoch,signal=context.activitySignal,Observer=element.ownerDocument.defaultView.MutationObserver;
    observer=new Observer(()=>{
      if(epoch!==currentEpoch||signal.aborted||context.signal.aborted||getManagedContext(element)!==context||!context.isActive())return;
      applyManagedHeroPresentation(element,managedHeroPresentation(element,context));
    });
    // Each observer belongs to this active Hero. Never observe the Classic
    // document/body theme or a shared singleton, including across Shadow roots.
    for(const ancestor of localAncestors(element))observer.observe(ancestor,{attributes:true,attributeFilter:['data-theme']});
  };
  context.onCleanup(context.registerActivityHooks({resume,suspend:stop}));
  context.onCleanup(stop);
}
const animations=new WeakMap();
function prepareAnimation(element,context){
  const view=element.ownerDocument.defaultView;
  let frame=null,epoch=0,content=null,animated=null;
  const cancel=()=>{epoch++;if(frame!==null)view.cancelAnimationFrame(frame);frame=null;content=null;animated=null;};
  const project=()=>{
    if(!context.isActive()||context.signal.aborted)return;
    const next=element.shadowRoot?.querySelector('.content'),animate=element.hasAttribute('animate');
    if(!next||next===content&&animate===animated)return;
    cancel();content=next;animated=animate;
    if(!animate){next.classList.add('show');return;}
    next.classList.remove('show');const currentEpoch=epoch,signal=context.activitySignal;
    frame=view.requestAnimationFrame(()=>{
      frame=null;
      if(epoch!==currentEpoch||signal.aborted||context.signal.aborted||getManagedContext(element)!==context||!context.isActive()
        ||element.shadowRoot?.querySelector('.content')!==next||!element.hasAttribute('animate'))return;
      next.classList.add('show');emitManagedEvent(element,'hero-animated');
    });
  };
  animations.set(element,project);
  context.onCleanup(context.registerActivityHooks({resume:cancel,suspend:cancel}));
  context.onCleanup(context.projectionCommitPortV1.subscribe(project));
  context.onCleanup(()=>{cancel();animations.delete(element);});
}
export function connectManagedHeroPresentation(element){animations.get(element)?.();}
export function prepareManagedHero(element,context){
  context.onCleanup(context.registerProjectionValidator(values=>{const checked=projection(element,values.attributes);admit(element,context,checked);}));
  trackTheme(element,context);prepareAnimation(element,context);
}
export function managedHeroPresentation(element,context){
  const attributes=Object.fromEntries([...colorAttributes,'background-image','align','vertical-align'].filter(name=>element.hasAttribute(name)).map(name=>[name,element.getAttribute(name)]));
  const checked=projection(element,attributes);admit(element,context,checked);return checked;
}
export function applyManagedHeroPresentation(element,checked){
  const context=getManagedContext(element),hero=element.shadowRoot?.querySelector('.hero');
  if(!hero||!context?.isActive()||context.signal.aborted)return;
  const selected=theme(element),dark=selected==='dark',values=checked.values;
  hero.style.setProperty('--xtend-layout-surface-default',dark?'#121212':'#ffffff');
  hero.style.setProperty('--xtend-layout-text-default',dark?'#ffffff':'#000000');
  hero.style.setProperty('--xtend-layout-overlay-default',dark?'rgba(0, 0, 0, 0.42)':'rgba(255, 255, 255, 0.18)');
  const background=values['background-'+selected]||values.background;
  if(background)hero.style.backgroundColor=background;else hero.style.removeProperty('background-color');
  hero.style.color=values['font-color-'+selected]||values['font-color']||'var(--hero-text, var(--xtend-layout-text, var(--xtend-layout-text-default)))';
  const overlay=element.shadowRoot.querySelector('.overlay');
  if(overlay)overlay.style.backgroundColor=values['overlay-'+selected]||'var(--overlay-color, var(--xtend-layout-overlay, var(--xtend-layout-overlay-default)))';
  hero.classList.toggle('has-bgimg',!!checked.image);
  if(checked.image){hero.style.backgroundImage=managedImageCSS(checked.image);hero.style.backgroundSize='cover';hero.style.backgroundPosition='center';}
  else for(const property of ['background-image','background-size','background-position'])hero.style.removeProperty(property);
}
