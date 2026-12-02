import fabricApi from '../../../../fabric/xtend-fabric.js';

window.__XTendMaracaDisableAutoBoot = true;
const until = async (predicate, message) => {
  const deadline = performance.now() + 12000;
  while (!predicate()) {
    if (performance.now() > deadline) throw Error(message);
    await new Promise(resolve => setTimeout(resolve, 5));
  }
};
const check = (condition, message) => { if (!condition) throw Error(message); };
try {
  const fixture = await (await fetch('./fixture.json')).json();
  const generated = await import('./__ENTRY__');
  const platform = fixture.nativeOnly && fixture.mode === 'csr' ? null : (await import('./runtime/xtension-platform.mjs')).default;
  const peers = fixture.nativeOnly ? null : await import('./vendor.mjs');
  window.runTargetScenario = async scenario => {
    const root = document.getElementById('xtend-maraca-root'), original = [...root.querySelectorAll('*')];
    const before = root.outerHTML, originalSelects = [...root.querySelectorAll('select')];
    const layoutOwner = document.getElementById('author-reservation');
    const layoutBefore = {style:layoutOwner.getAttribute('style'),width:getComputedStyle(layoutOwner).width,minHeight:getComputedStyle(layoutOwner).minHeight};
    const nativeBeforeVerification = original.some(node => node.localName === 'x-header' && node.shadowRoot !== null);
    const actualFabric = fabricApi.createXtendFabric(), admissions = [], handles = {}, events = [];
    const fabric = { ...actualFabric, createBoundary(...args) {
      const boundary = actualFabric.createBoundary(...args);
      return { ...boundary, run(name, task, metadata) {
        if (metadata?.kernelJobId) admissions.push({ name, jobId:metadata.kernelJobId, lane:metadata.lane });
        return boundary.run(name, task, metadata);
      } };
    } };
    let loads = 0, loaderEntered=false,adoptionEntered=false,releaseLoader,releaseAdoption,lateBaseline=null;
    let projectedModel=null,projectionWrites=0;
    const projectionTarget={batchUpdate(values){projectedModel=structuredClone(values);projectionWrites++;}};
    const loaderGate=new Promise(resolve=>{releaseLoader=resolve;}),adoptionGate=new Promise(resolve=>{releaseAdoption=resolve;});
    const adapters = platform && !fixture.nativeOnly ? Object.fromEntries(Object.entries(platform.adapters).map(([framework, api]) => {
      const title = framework === 'react' ? 'React' : 'Vue';
      const method = 'create' + title + (fixture.mode === 'csr' ? 'Kernel' : 'SSR') + 'RuntimeAdapter';
      return [framework, { ...api, [method](options) {
        const entry = { options }, component = options.component;
        const proxy = framework === 'react'
          ? props => { entry.facade = props.xtension; return peers.React.createElement(component, props); }
          : { inheritAttrs:false, setup(_props, {attrs}) { return () => { entry.facade = attrs.xtension; return peers.Vue.h(component, {...attrs}); }; } };
        entry.host = api[method]({ ...options, component:proxy });
        if(scenario==='cancel-adopt'&&framework==='vue'){const actual=entry.host;entry.host={...actual,async adopt(...args){adoptionEntered=true;await adoptionGate;return actual.adopt(...args);}};}
        handles[framework] = entry;
        return entry.host;
      } }];
    })) : null;
    const app = generated[fixture.mode === 'csr' ? 'createXtendMaraca' : 'createXtendRmtxSSR']({
      windowTarget:window, documentTarget:document, platformTarget:{},
      ...(adapters ? {xtensionPlatform:{...platform, adapters}} : {})
    });
    app.facade.subscribeEvents(event => { if (event.type === 'state') events.push(event); });
    const snapshot = fixture.mode === 'csr' ? null : structuredClone(fixture.variants[scenario] || fixture.snapshot);
    if (scenario === 'invalid-signature') snapshot.signature = '0'.repeat(128);
    if (scenario === 'old-wire') snapshot.schema = 'xtend.maraca.xtension-ssr-snapshot.v2';
    if(scenario==='container-overlap'){const gallery=originalSelects[0]?.closest('[data-maraca-surface]'),reviews=originalSelects[1]?.closest('[data-maraca-surface]');check(gallery&&reviews&&gallery!==reviews,'Two actual independent provider containers required for overlap probe.');gallery.append(reviews);}
    if (scenario === 'dom-tamper') {
      const native = root.querySelector('[data-target-title]');
      if (native) native.textContent = 'tampered'; else root.append(document.createElement('aside'));
    }
    const afterTamper = root.outerHTML;
    let queue = [];
    if (snapshot && !fixture.nativeOnly && ['exercise','invalid-replay'].includes(scenario)) {
      const gallery = snapshot.payload.hosts.find(host => host.address.declarationId === 'product-gallery');
      const reviews = snapshot.payload.hosts.find(host => host.address.declarationId === 'product-reviews');
      const first = {schema:'xtend.maraca.xtension-ssr-intent.v3',id:'gallery-early',generation:snapshot.payload.generation,
        address:gallery.address,event:'selectImage',payload:{imageId:'front'},payloadOrigin:'provider'};
      queue = [first, structuredClone(first), {schema:first.schema,id:'reviews-early',generation:first.generation,
        address:reviews.address,event:'changeSort',payload:{order:scenario === 'invalid-replay' ? 42 : 'rating'},payloadOrigin:'provider'}];
    }
    if (scenario === 'native-event-replay') queue = [{schema:'xtend.maraca.xtension-ssr-intent.v3',id:'native-event',
      generation:snapshot.payload.generation,address:{documentId:'a0664.target',declarationId:'product-details',keys:[]},
      event:'native-change',payload:{title:'unauthorized-replay'},payloadOrigin:'provider'}];
    let verifierEntered = false, releaseVerifier;const verifierProof={cryptographicallyValid:false,generationRejected:false};
    const held = new Promise(resolve => { releaseVerifier = resolve; });
    const key = snapshot ? await crypto.subtle.importKey('jwk',fixture.jwk,{name:'ECDSA',namedCurve:'P-256'},false,['verify']) : null;
    const verify = async (text, signature) => {
      if (scenario === 'cancel') { verifierEntered = true; await held; }
      const valid=typeof signature === 'string' && signature.length === 128 && await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,
        Uint8Array.from(signature.match(/../g) || [],value => parseInt(value,16)),new TextEncoder().encode(text));
      if(scenario==='verifier-generation'&&valid){check(JSON.parse(text).generation===fixture.snapshot.payload.generation,'Trusted verifier received another generation.');verifierProof.cryptographicallyValid=true;verifierProof.generationRejected=true;return false;}
      return valid;
    };
    const xtensions = {
      ...(!fixture.nativeOnly ? {grants:fixture.grants,async loadPeerGroup({group}) {
        loads++;if(scenario==='cancel-load'){loaderEntered=true;await loaderGate;}
        return group.framework === 'react' ? {React:peers.React,ReactDOM:peers.ReactDOM} : {Vue:peers.Vue};
      }} : {}),
      ...(snapshot ? {ssr:{schema:'xtend.maraca.xtension-ssr-options.v3',mode:'client',snapshot,verify,intents:() => queue,...(scenario==='stream-profile'?{streaming:true}:scenario==='async-adoption-profile'?{asyncAdoption:true}:{})}} : {})
    };
    window.__targetBootCalls = (window.__targetBootCalls || 0) + 1;
    const bootOptions = {root,fabric,...(['cancel-load','cancel-adopt'].includes(scenario)?{stateProjectionTarget:projectionTarget}:{}),...(fixture.nativeOnly && !snapshot ? {} : {xtensions})};
    if (scenario === 'csr-adopt') bootOptions.adoptExisting = true;
    const pending = app.boot(bootOptions);
    pending.catch(()=>{}); // Disposal may reject boot before the held continuation is released.
    if (scenario === 'cancel') { await until(() => verifierEntered,'Verifier was not entered');app.dispose();releaseVerifier(); }
    if(scenario==='cancel-load'||scenario==='cancel-adopt'){
      await until(()=>scenario==='cancel-load'?loaderEntered:adoptionEntered,'Actual pending loader/adoption was not entered.');
      check(projectionWrites>0&&Object.entries(snapshot.payload.state).every(([id,value])=>JSON.stringify(projectedModel?.[id])===JSON.stringify(value)),
        'Cancellation must follow the official Model projection restoring every signed state.');
      app.dispose();
      let cleanupComplete=false,cleanupFailure;
      app.facade.whenXTensionsIdle().then(()=>{cleanupComplete=true;},failure=>{cleanupFailure=failure;});
      await until(()=>cleanupComplete||cleanupFailure,'Cancellation cleanup still waits for its revoked loader/adoption continuation.');
      if(cleanupFailure)throw cleanupFailure;
      lateBaseline={state:JSON.stringify(projectedModel),projectionWrites,restoredModelProjection:true,dom:root.innerHTML,commits:events.length,loads,fibers:new Set(actualFabric.getFibers().map(row=>row.id))};
      releaseLoader();releaseAdoption();
    }
    let error, report, baselineCommits = 0, product, framework = {}, native = {}, lifecycle = null, selectorProjected = null;
    try {
      await pending; await app.facade.whenXTensionsIdle();
      baselineCommits = events.length;
      report = app.facade.snapshot().xtensionSSR;
      product = structuredClone(app.facade.model.getState('product'));
      if (snapshot) {
        check(report.schema === 'xtend.maraca.xtension-ssr-report.v3','Wrong SSR report version');
        check(JSON.stringify(report.phases) === JSON.stringify(['verified','restored','adopted','replayed']),'Incorrect handoff ordering');
        check(original.every(node => root.contains(node)),'SSR adoption replaced server nodes');
        check(product.title === 'Server title','Signed Model state was not restored');
        if (!fixture.nativeOnly) {
          check(report.replayedIntents === (scenario === 'exercise' ? 2 : 0),'Replay/deduplication count differs');
          check(product.selectedImageId === (scenario === 'exercise' ? 'front' : 'back'),'React props/restored replay differ');
          check(product.reviewsSort === (scenario === 'exercise' ? 'rating' : 'recent'),'Vue props/restored replay differ');
        }
      }
      if (scenario === 'exercise') {
        if(fixture.sourceProfile>=2){
          const retained=fixture.nativeOnly?null:root.querySelector('select[aria-label="Sort"]');
          await app.facade.dispatchCommand('sourceImages.replace',{images:['back','front','unlisted']});
          await app.facade.dispatchCommand('product.applyImages');await app.facade.whenXTensionsIdle();
          check(JSON.stringify(app.facade.model.getState('product').images)===JSON.stringify(['back','front']),'Declared selector did not filter and project its actual source mutation.');
          if(!fixture.nativeOnly){check(JSON.stringify([...root.querySelector('select[aria-label="Image"]').options].map(option=>option.value))===JSON.stringify(['back','front']),'Actual selector result did not update React controlled props.');check(root.contains(retained),'Selector update replaced the Vue sibling.');}
          selectorProjected=true;
        }
        if (!fixture.nativeOnly) {
          const gallery = root.querySelector('select[aria-label="Image"]'), reviews = root.querySelector('select[aria-label="Sort"]');
          check(gallery && reviews,'Both actual framework roots are required');
          const reactCommits=events.length;
          gallery.value = 'back';gallery.dispatchEvent(new Event('change',{bubbles:true}));
          await until(() => app.facade.model.getState('product').selectedImageId === 'back','React intent did not reach Model');
          await app.facade.whenXTensionsIdle();check(events.length>reactCommits,'Live React intent did not publish its actual Model update.');check(root.contains(reviews),'React update replaced Vue root');
          const vueCommits=events.length,nextSort=app.facade.model.getState('product').reviewsSort==='rating'?'recent':'rating';
          reviews.value = nextSort;reviews.dispatchEvent(new Event('change',{bubbles:true}));
          await until(() => app.facade.model.getState('product').reviewsSort === nextSort,'Vue intent did not reach Model');
          await app.facade.whenXTensionsIdle();check(events.length>vueCommits,'Live Vue intent did not publish its actual Model update.');check(root.contains(gallery),'Vue update replaced React root');
          const controlledImage=app.facade.model.getState('product').selectedImageId==='front'?'back':'front';
          await app.facade.dispatchCommand('product.selectImage',{imageId:controlledImage});await app.facade.whenXTensionsIdle();
          check(root.querySelector('select[aria-label="Image"]')===gallery&&gallery.value===controlledImage&&root.contains(reviews),'Model change did not control the retained React element.');
          const controlledSort=app.facade.model.getState('product').reviewsSort==='rating'?'recent':'rating';
          await app.facade.dispatchCommand('product.changeSort',{sort:controlledSort});await app.facade.whenXTensionsIdle();
          check(root.querySelector('select[aria-label="Sort"]')===reviews&&reviews.value===controlledSort&&root.contains(gallery),'Model change did not control the retained Vue element.');
          for (const name of ['react','vue']) {
            const handle = handles[name], value = structuredClone(app.facade.model.getState('product')), commits = events.length;
            try { await handle.facade.emit({type:name === 'react' ? 'selectImage' : 'changeSort',payload:name === 'react' ? {imageId:42} : {order:42}}); } catch {}
            await app.facade.whenXTensionsIdle();
            check(JSON.stringify(app.facade.model.getState('product')) === JSON.stringify(value),'Invalid provider intent mutated Model');
            check(events.length === commits,'Invalid provider intent published a Model commit');
            const domBeforeUnknown=root.innerHTML;
            const wrong = await handle.host.update({type:'props.update',props:{...(name === 'react' ? {images:['front','back'],selectedImageId:'back',...(fixture.sourceProfile >= 4 ? {context:{displayId:'p1',flags:[true]}} : {})} : {productId:'p1',sort:'rating'}),foreign:'forbidden'}});
            await app.facade.whenXTensionsIdle();
            check(wrong?.ok === false,'Unknown props were accepted');
            check(root.innerHTML===domBeforeUnknown&&JSON.stringify(app.facade.model.getState('product'))===JSON.stringify(value)&&events.length===commits,'Rejected unknown props changed DOM, Model or commit stream.');
            check(!root.querySelector('[foreign]'),'Unknown props fell through to DOM');
            framework[name] = {controlled:true,liveIntent:true,invalidIntentNoEffect:true,unknownPropsDenied:true,siblingPreserved:true};
          }
          for (const name of ['react','vue']) {
            const label = name === 'react' ? 'Image' : 'Sort', siblingLabel = name === 'react' ? 'Sort' : 'Image';
            const retired = root.querySelector('select[aria-label="' + label + '"]'), sibling = root.querySelector('select[aria-label="' + siblingLabel + '"]');
            const stale = handles[name].facade, state = JSON.stringify(app.facade.model.getState('product')),staleSort=app.facade.model.getState('product').reviewsSort==='rating'?'recent':'rating',staleImage=app.facade.model.getState('product').selectedImageId==='front'?'back':'front';
            await app.facade.dispatchCommand('hosts.replace',{hosts:name === 'react' ? {gallery:false,reviews:true} : {gallery:true,reviews:false}});
            await app.facade.whenXTensionsIdle();
            check(!root.contains(retired) && root.contains(sibling),'Conditional disposal did not retain the sibling of ' + name);
            const commits = events.length;
            try { await stale.emit(name === 'react' ? {type:'selectImage',payload:{imageId:staleImage}} : {type:'changeSort',payload:{order:staleSort}}); } catch {}
            await app.facade.whenXTensionsIdle();
            check(JSON.stringify(app.facade.model.getState('product')) === state && commits === events.length,'Stale ' + name + ' owner mutated Model after removal');
            await app.facade.dispatchCommand('hosts.replace',{hosts:{gallery:true,reviews:true}});await app.facade.whenXTensionsIdle();
            check(root.querySelector('select[aria-label="' + label + '"]') !== retired && root.contains(sibling),'Reincarnation reused stale ' + name + ' owner or replaced sibling');
            const renewedState=JSON.stringify(app.facade.model.getState('product')),renewedCommits=events.length;
            try { await stale.emit(name === 'react' ? {type:'selectImage',payload:{imageId:staleImage}} : {type:'changeSort',payload:{order:staleSort}}); } catch {}
            await app.facade.whenXTensionsIdle();
            check(JSON.stringify(app.facade.model.getState('product'))===renewedState&&events.length===renewedCommits,'Reincarnated '+name+' owner accepted an old generation intent.');
            framework[name].ownerGenerationFenced = true;
          }
        }
        await app.facade.dispatchCommand('product.rename',{title:'Updated title'});await app.facade.whenXTensionsIdle();
        check(app.facade.model.getState('product').title === 'Updated title','Declared Action did not update Model');
        if (fixture.sourceProfile >= 5) {
          check(root.querySelector('[data-target-title]').textContent === 'Updated title','Native text did not project Model');
          check(root.querySelector('[data-target-input]').value === 'Updated title','Native controlled property did not project Model');
          root.querySelector('[data-target-input]').dispatchEvent(new CustomEvent('native-change',{detail:{title:'Native event'},bubbles:true}));
          await until(() => app.facade.model.getState('product').title === 'Native event','Declared native event did not reach Model');
          await app.facade.whenXTensionsIdle();
          check(root.querySelector('[data-target-title]').textContent === 'Native event','Native event result was not projected');
          native = {controlledText:true,controlledProperty:true,declaredEvent:true};
          if(fixture.sourceProfile>=6){
            const retired=root.querySelector('[data-target-title]'),heldInput=root.querySelector('[data-target-input]');
            await app.facade.dispatchCommand('lifecycle.toggle',{ready:false});await app.facade.whenXTensionsIdle();
            check(!root.contains(retired),'False native Mount guard did not retire its own native view.');
            const guardState=JSON.stringify(app.facade.model.getState('product')),guardCommits=events.length;
            heldInput.dispatchEvent(new CustomEvent('native-change',{detail:{title:'revoked-guard'},bubbles:true}));await app.facade.whenXTensionsIdle();
            check(JSON.stringify(app.facade.model.getState('product'))===guardState&&events.length===guardCommits,'Retired native listener crossed its false Mount guard.');
            await app.facade.dispatchCommand('lifecycle.toggle',{ready:true});await app.facade.whenXTensionsIdle();
            const renewed=root.querySelector('[data-target-title]');
            check(renewed&&renewed!==retired&&renewed.textContent==='Native event','True native Mount guard did not create a fresh controlled native view.');
            lifecycle={retired:true,renewed:true,staleEventFenced:true};
          }
        }
      }
      product = structuredClone(app.facade.model.getState('product'));
    } catch (failure) { error = String(failure.stack || failure.message); }
    if(lateBaseline){await app.facade.whenXTensionsIdle();await new Promise(resolve=>setTimeout(resolve,10));await app.facade.whenXTensionsIdle();}
    const layoutAfter = {style:layoutOwner.getAttribute('style'),width:getComputedStyle(layoutOwner).width,minHeight:getComputedStyle(layoutOwner).minHeight};
    check(JSON.stringify(layoutBefore) === JSON.stringify(layoutAfter) && layoutAfter.width === '640px' && layoutAfter.minHeight === '120px','Platform wrote or ignored the author-owned layout reservation.');
    const lateWorkFenced=lateBaseline?{restoredModelProjection:lateBaseline.restoredModelProjection,projectionWritesBeforeRelease:lateBaseline.projectionWrites,modelUnchanged:JSON.stringify(projectedModel)===lateBaseline.state&&projectionWrites===lateBaseline.projectionWrites,domUnchanged:root.innerHTML===lateBaseline.dom,commitsUnchanged:events.length===lateBaseline.commits,loadsUnchanged:loads===lateBaseline.loads,noNewBusinessFibers:actualFabric.getFibers().filter(row=>!lateBaseline.fibers.has(row.id)).every(row=>/unmount|dispose|destroy|cleanup|release|disconnect/iu.test([row.kind,row.phase,row.metadata?.operation,row.metadata?.lifecycleOperation,row.metadata?.schedulerEvent?.endpointName].filter(Boolean).join(' ')))}:null;
    const result = {lateWorkFenced,verifierProof,error,report,framework,native,lifecycle,selectorProjected,kernelFallbacks:app.facade.snapshot().kernel?.fallbackCount,authorLayoutPreserved:true,baselineCommits,commits:events.length,loads,admissions:admissions.length,
      realFabricCompleted:actualFabric.getFibers().some(row => row.status === 'completed'),fabricFibers:actualFabric.getFibers().filter(row=>row.status==='completed').map(row=>({id:row.id,kind:row.kind,phase:row.phase,lane:row.lane,metadata:row.metadata})),product,
      unchanged:root.outerHTML === afterTamper,preserved:original.every(node => root.contains(node)),
      nativeBeforeVerification,
      captureBeforeDispose:app.facade.model?.snapshot()};
    const model = app.facade.model,heldNativeInput=root.querySelector('[data-target-input]');
    app.dispose();await app.facade.whenXTensionsIdle();
    const state = JSON.stringify(model?.snapshot()), fibers = JSON.stringify(actualFabric.getFibers());
    try { await app.facade.dispatchCommand('product.rename',{title:'obsolete'});result.disposedCommandRejected = false; }
    catch { result.disposedCommandRejected = true; }
    heldNativeInput?.dispatchEvent(new CustomEvent('native-change',{detail:{title:'obsolete'},bubbles:true}));
    await app.facade.whenXTensionsIdle();
    result.staleNativeEventAttempted=heldNativeInput!==null;
    result.disposedStateUnchanged = JSON.stringify(model?.snapshot()) === state;
    result.disposedFabricUnchanged = JSON.stringify(actualFabric.getFibers()) === fibers;
    result.remainingFrameworkRoots = root.querySelectorAll('select').length;
    actualFabric.dispose();
    return result;
  };
  window.targetReady = true;
} catch (error) { window.targetBootstrapFailure = String(error.stack || error.message); }
