import {React,ReactDOM,Vue} from './vendor.mjs';
import fabricApi from '../../../../fabric/xtend-fabric.js';
window.__XTendMaracaDisableAutoBoot=true;
const until=async fn=>{const end=performance.now()+12000;while(!fn()){if(performance.now()>end)throw Error('Nested scoped operation did not settle.');await new Promise(r=>setTimeout(r,5));}};
try{
  const fixture=await(await fetch('./fixture.json')).json(),generated=await import('./__ENTRY__'),platform=(await import('./runtime/xtension-platform.mjs')).default;
  window.runTargetScenario=async scenario=>{
    const root=document.getElementById('xtend-maraca-root'),nodes=[...root.querySelectorAll('*')],selects=[...root.querySelectorAll('select')],facades=new Map(),events=[];
    const captureState=fixture.captureState,snapshot=structuredClone(fixture.snapshot);
    const reviews=snapshot.payload.hosts.find(h=>h.address.declarationId==='product-reviews'&&typeof h.address.keys[1]==='string');
    const image=snapshot.payload.hosts.filter(h=>h.address.declarationId==='product-gallery'&&typeof h.address.keys[1]==='number').at(-1);
    const selected=scenario==='replay-number-product'?image:reviews;
    const intent={schema:'xtend.maraca.xtension-ssr-intent.v3',id:'nested-early',generation:snapshot.payload.generation,address:structuredClone(selected.address),
      event:scenario==='replay-number-product'?'selectImage':'changeSort',payload:scenario==='replay-number-product'?{imageId:'back'}:{order:'rating'},payloadOrigin:'provider'};
    let queue=scenario.startsWith('replay-')?[intent,structuredClone(intent)]:[];
    if(scenario==='wrong-parent'){intent.address.keys[0]='outside-parent';queue=[intent];}
    if(scenario==='invalid-batch')queue=[intent,{...structuredClone(intent),id:'invalid-later',payload:{order:42}}];
    const adapters={...platform.adapters,vue:{...platform.adapters.vue,createVueSSRRuntimeAdapter(options){
      const component=options.component,proxy={inheritAttrs:false,setup(_props,{attrs}){return()=>{facades.set(attrs.productId,attrs.xtension);return Vue.h(component,{...attrs});};}};
      return platform.adapters.vue.createVueSSRRuntimeAdapter({...options,component:proxy});
    }}};
    const app=generated.createXtendRmtxSSR({windowTarget:window,documentTarget:document,platformTarget:{},xtensionPlatform:{...platform,adapters}}),fabric=fabricApi.createXtendFabric();
    app.facade.subscribeEvents(event=>{if(event.type==='state')events.push(event);});
    const key=await crypto.subtle.importKey('jwk',fixture.jwk,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
    let entered=false,release;const hold=new Promise(r=>release=r),verify=async(text,signature)=>{
      if(scenario==='cancel'){entered=true;await hold;}
      return typeof signature==='string'&&signature.length===128&&crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,Uint8Array.from(signature.match(/../g)||[],x=>parseInt(x,16)),new TextEncoder().encode(text));
    };
    let loads=0;const loadFrameworks=[];let lifecycle=null;
    const stage=()=>({loads,loadFrameworks:[...loadFrameworks],selects:root.querySelectorAll('select').length});
    window.__targetBootCalls=(window.__targetBootCalls||0)+1;
    const pending=app.boot({root,fabric,xtensions:{grants:fixture.grants,ssr:{schema:'xtend.maraca.xtension-ssr-options.v3',mode:'client',snapshot,verify,intents:()=>queue},
      loadPeerGroup({group}){loads++;loadFrameworks.push(group.framework);return group.framework==='react'?{React,ReactDOM}:{Vue};}}});
    if(scenario==='cancel'){await until(()=>entered);app.dispose();release();}
    let error,report,capture,reordered=false,renewed=false,emptyRestored=false,staleScopedOwnerFenced=false,baselineCommits=0;
    try{
      await pending;await app.facade.whenXTensionsIdle();report=app.facade.snapshot().xtensionSSR;baselineCommits=events.length;
      const catalog=structuredClone(app.facade.model.getState('catalog'));
      if(['renew','presence','empty'].includes(scenario))lifecycle={schema:'xtend.rmtx.target-nested-lifecycle-proof.v1',apiVersion:'1.0.0',initial:stage()};
      if(scenario==='reorder'){
        catalog.items.reverse();catalog.items.forEach(g=>g.products.reverse());
        await app.facade.dispatchCommand('catalog.replace',{catalog});await app.facade.whenXTensionsIdle();
        reordered=selects.every(node=>root.contains(node));
      }
      if(scenario==='renew'||scenario==='presence'){
        const old=facades.get(fixture.firstLabel),removed=scenario==='renew'?catalog.items[0].products.shift():null;
        if(scenario==='presence')catalog.items[0].products[0].enabled=false;
        if(!old||typeof old.emit!=='function')throw Error('Actual scoped provider facade was not retained.');
        await app.facade.dispatchCommand('catalog.replace',{catalog});await app.facade.whenXTensionsIdle();
        const retired=selects.filter(node=>!root.contains(node));
        lifecycle.retired={...stage(),retired:retired.length,preserved:selects.filter(node=>root.contains(node)).length};
        if(scenario==='renew')catalog.items[0].products.unshift(removed);else catalog.items[0].products[0].enabled=true;
        await app.facade.dispatchCommand('catalog.replace',{catalog});await app.facade.whenXTensionsIdle();
        lifecycle.restored={...stage(),fresh:[...root.querySelectorAll('select')].filter(node=>!selects.includes(node)).length,preserved:selects.filter(node=>root.contains(node)).length};
        renewed=retired.length===2&&retired.every(node=>!root.contains(node))&&selects.filter(node=>!retired.includes(node)).every(node=>root.contains(node))&&[...root.querySelectorAll('select')].filter(node=>!selects.includes(node)).length===2;
        const value=JSON.stringify(app.facade.model.getState(captureState)),commits=events.length;
        try{await old.emit({type:'changeSort',payload:{order:'rating'}});}catch{}
        await app.facade.whenXTensionsIdle();
        staleScopedOwnerFenced=JSON.stringify(app.facade.model.getState(captureState))===value&&events.length===commits;
      }
      if(scenario==='empty'){
        const old=facades.get(fixture.firstLabel);if(!old||typeof old.emit!=='function')throw Error('Actual scoped provider facade missing.');
        await app.facade.dispatchCommand('catalog.replace',{catalog:{items:[]}});await app.facade.whenXTensionsIdle();
        lifecycle.retired={...stage(),retired:selects.filter(node=>!root.contains(node)).length,preserved:selects.filter(node=>root.contains(node)).length};
        if(root.querySelectorAll('select').length!==0||selects.some(node=>root.contains(node)))throw Error('Empty host collection retained a framework owner.');
        const value=JSON.stringify(app.facade.model.getState(captureState)),commits=events.length;
        try{await old.emit({type:'changeSort',payload:{order:'rating'}});}catch{}await app.facade.whenXTensionsIdle();
        staleScopedOwnerFenced=JSON.stringify(app.facade.model.getState(captureState))===value&&events.length===commits;
        await app.facade.dispatchCommand('catalog.replace',{catalog});await app.facade.whenXTensionsIdle();
        lifecycle.restored={...stage(),fresh:[...root.querySelectorAll('select')].filter(node=>!selects.includes(node)).length,preserved:selects.filter(node=>root.contains(node)).length};
        emptyRestored=root.querySelectorAll('select').length===6&&selects.every(node=>!root.contains(node));
      }
      capture=structuredClone(app.facade.model.getState(captureState));
    }catch(failure){error=String(failure.stack||failure.message);}
    const result={error,report,capture,baselineCommits,commits:events.length,loads,lifecycle,reordered,renewed,emptyRestored,staleScopedOwnerFenced,
      preserved:nodes.every(node=>root.contains(node)),expectedKeys:selected.address.keys};
    const model=app.facade.model;app.dispose();await app.facade.whenXTensionsIdle();
    const value=JSON.stringify(model?.snapshot());try{await app.facade.dispatchCommand('catalog.replace',{catalog:{items:[]}});result.disposedCommandRejected=false;}catch{result.disposedCommandRejected=true;}
    result.disposedStateUnchanged=JSON.stringify(model?.snapshot())===value;
    fabric.dispose();return result;
  };window.targetReady=true;
}catch(error){window.targetBootstrapFailure=String(error.stack||error.message);}
