// Executed against the real generated Source8 production entry, never a test runtime replacement.
import fabricApi from '../../../../fabric/xtend-fabric.js';
window.__XTendMaracaDisableAutoBoot=true;
const check=(value,message)=>{if(!value)throw Error(message);};
const until=async(predicate,message)=>{const end=performance.now()+12000;while(!predicate()){if(performance.now()>end)throw Error(message);await new Promise(resolve=>setTimeout(resolve,5));}};
try{
 const generated=await import('./__ENTRY__');
 window.runNativeOwnedIO=async()=>{
  const root=document.querySelector('main'),fabric=fabricApi.createXtendFabric(),calls=[],frames=[];let heldResolve,entered=false;
  const original=location.href;
  const app=generated.createXtendMaraca({windowTarget:window,documentTarget:document,platformTarget:{}});
  const adapter=async(effect,context)=>{
   const request=context.nativeOwnedIO;check(request?.schema==='xtend.maraca.native-owned-io-request.v1'&&request.apiVersion==='1.0.0','Missing genuine product Origin frame');
   check(request.isCurrent()&&!request.signal.aborted,'Host operation admitted a stale owner');
   check(effect.kind==='navigation'&&request.operation==='navigation'&&request.effectId===effect.id,'Incorrect actual Effect binding');
   frames.push({id:request.id,action:request.action,event:request.origin.event,ref:request.origin.ref,owner:request.origin.owner,keys:request.origin.keys});
   if(effect.path==='/owned-cancelled'){entered=true;await new Promise(resolve=>{heldResolve=resolve;});}
   if(!request.isCurrent()||request.signal.aborted)return undefined;
   const destination=new URL(effect.path,location.href);check(destination.origin===location.origin,'Foreign navigation');
   history.pushState({nativeOwnedIO:request.id},'',destination.href);check(location.pathname===destination.pathname&&history.state.nativeOwnedIO===request.id,'Actual browser navigation was not committed');calls.push(destination.pathname);
   return{schema:'xtend.maraca.native-owned-io-host-result.v1',apiVersion:'1.0.0',status:'success',requestId:request.id,operation:request.operation,detail:{path:destination.pathname,href:destination.href,navigationKind:'client',source:'owned-role-host'}};
  };
  try{
   await app.boot({root,fabric,effectAdapter:adapter});await app.facade.whenXTensionsIdle();
   const links=[...root.querySelectorAll('x-link')];check(links.length===3,'Missing actual production components');
   const click=index=>links[index].shadowRoot.querySelector('a').click();
   click(0);await new Promise(resolve=>setTimeout(resolve,30));await app.facade.whenXTensionsIdle();
   check(!app.facade.model.getState('observed').navigate&&calls.length===0&&frames.length===0,'On.when=false created authority or I/O');
   click(1);await until(()=>app.facade.model.getState('observed').fallback,'Reducer-only intent missing');await app.facade.whenXTensionsIdle();
   check(calls.length===0&&!app.facade.model.getState('observed').after,'No-effect Action fabricated I/O completion');
   await app.facade.dispatchCommand('controls.replace',{controls:{enabled:true,suspended:false,resume:false}});
   click(0);await until(()=>app.facade.model.getState('observed').after,'Genuine Hostreceipt did not reach after-navigate Model ingress');await app.facade.whenXTensionsIdle();
   check(calls.length===1&&calls[0]==='/owned-completed'&&frames.length===1,'Actual host navigation count differs');
   check(app.facade.snapshot().kernel.fallbackCount===0,'Production I/O bypassed strict Kernel/Fabric');
   click(2);await until(()=>entered,'Held Host operation not entered');
   // Disposal revokes the original activity independently of the Action queue.
   const retainedModel=app.facade.model;app.dispose();heldResolve();await app.facade.whenXTensionsIdle();
   check(calls.length===1&&!retainedModel.getState('observed').cancelAfter,'Disposed owner performed late I/O or fabricated completion');
   check(frames[0].event==='before-navigate'&&frames[0].ref==='navigate'&&frames[0].owner.documentId==='a066.native.io','Private bridge origin lost actual declaration identity');
   return{schema:'xtend.rmtx.native-owned-io-production-proof.v1',apiVersion:'1.0.0',onWhenFalseNoAuthority:true,reducerOnlyNoCompletion:true,actualNavigationAndModelCompletion:true,disposeFencesLateIO:true,kernelFabric:true,hostCalls:calls,origins:frames};
  }finally{app.dispose();heldResolve?.();await app.facade.whenXTensionsIdle();fabric.dispose();history.replaceState(null,'',original);}
 };
 window.nativeOwnedIOReady=true;
}catch(error){window.nativeOwnedIOBootstrapFailure=String(error.stack||error);}
