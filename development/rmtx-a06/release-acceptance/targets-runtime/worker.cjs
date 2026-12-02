'use strict';
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const { createHash, webcrypto } = require('node:crypto');
const fixtureApi = require('./fixtures.cjs');
const hash = value => createHash('sha256').update(value).digest('hex');
const sri = value => 'sha256-' + createHash('sha256').update(value).digest('base64');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function runWorker(spec) {
  const { sourceProfile, projectMode, nativeOnly, mode } = spec.group;
  assert.ok([1,2,3,4,5,6,7,8].includes(sourceProfile));
  assert.ok(fixtureApi.projectModes.includes(projectMode));
  assert.ok(['csr','node-ssr-sync'].includes(mode));
  assert.ok(!nativeOnly || sourceProfile >= 5);
  const peers = createRequire(path.join(spec.peerRoot,'package.json'));
  const { JSDOM } = peers('jsdom'), esbuild = require('esbuild');
  const maraca = require('../../../../xtend-maraca');
  const delivery = require('../../../../xtend-maraca/xtension-composition');
  const directory = fs.mkdtempSync(path.join(spec.temporary,'build-worker-'));
  const started = performance.now();
  let browser, server, serverFabric, fault = null, faultRequests = 0, completed = false;
  try {
    const custom = spec.group.policy === 'nested' ? await require('./nested-fixtures.cjs').createNestedFixture(path.join(directory,'source'),sourceProfile,path.join(directory,'build'))
      :spec.group.policy==='owned-io'?await require('./io-fixture.cjs').createIOFixture(path.join(directory,'source'),path.join(directory,'build')):null;
    const fixture = custom?.fixture || fixtureApi.writeFixture(path.join(directory,'source'), sourceProfile, {nativeOnly,projectMode,policy:spec.group.policy||null});
    const input = custom?.input || await fixtureApi.createInput(fixture,path.join(directory,'build'));
    let build, project = null, sourceIdentity = null;
    if (mode === 'node-ssr-sync') {
      const result = await maraca.buildMaracaRmtxSSRBundleAsync({schema:'xtend.maraca.rmtx-ssr-build-options.v1',input},{rootDir:fixtureApi.rootDir});
      assert.equal(result.ok,true,JSON.stringify({status:result.status,diagnostics:result.diagnostics,budget:result.build?.sizeBudgetReport}));
      ({build,project,sourceIdentity}=result);
    } else if (projectMode === 'standalone') {
      const settings={...input};delete settings.rmtxSyntaxVersion;
      build=await maraca.buildMaracaBundleAsync(settings,{rootDir:fixtureApi.rootDir,
        compileSource:require('../../../../tools/rmt-language/rmtx-compiler').createRmtxCompiler({syntaxVersion:sourceProfile+'.0.0'}).compileSource});
    } else {
      const result=await maraca.buildMaracaProjectBundleAsync(input,{rootDir:fixtureApi.rootDir});
      assert.equal(result.ok,true,JSON.stringify({status:result.status,diagnostics:result.diagnostics,budget:result.build?.sizeBudgetReport}));
      ({build,project}=result);
    }
    assert.equal(build.ok,true,JSON.stringify({status:build.status,diagnostics:build.plan?.diagnostics,budget:build.sizeBudgetReport}));
    assert.equal(build.plan.rmt.compilerSchema,'xtend.rmtx.compile-result.v'+sourceProfile);
    assert.equal(build.sizeBudgetReport.ok,true,JSON.stringify(build.sizeBudgetReport));
    const frameworkBytes=build.sizeBudgetReport.framework.bytes,componentBytes=build.sizeBudgetReport.xtensions?.runtimeBytes||0;
    const retainedBudgetBuild=spec.failureOutput?spec.failureOutput+'.build':null;
    if(!(frameworkBytes<=2200000&&componentBytes<=280000)&&retainedBudgetBuild)
      fs.cpSync(directory,retainedBudgetBuild,{recursive:true,errorOnExist:true,force:false});
    assert.ok(frameworkBytes<=2200000,'Framework '+frameworkBytes+' bytes exceeds the unchanged 2200000-byte ceiling.'+(retainedBudgetBuild?' Actual build retained at '+retainedBudgetBuild:''));
    assert.ok(componentBytes<=280000,'Component runtime '+componentBytes+' bytes exceeds the unchanged 280000-byte ceiling.'+(retainedBudgetBuild?' Actual build retained at '+retainedBudgetBuild:''));
    assert.equal(!!build.plan.xtensionComposition,!nativeOnly);
    if (project) {
      assert.deepEqual(project.effectiveSourceProfile,{syntax:'rmtx',version:sourceProfile+'.0.0'});
      assert.equal(project.order.length,projectMode==='standalone'?1:2);
      assert.equal(project.sourceSyntax,projectMode==='project-classic-entry-effective-rmtx'?'rmt-vnext':'rmtx');
      assert.ok(project.order.includes(fixture.entry.replaceAll('\\','/')));
    }
    const actualFiles=[];
    const visit=(directory,prefix='')=>{for(const entry of fs.readdirSync(directory,{withFileTypes:true})){
      assert.equal(entry.isSymbolicLink(),false,'Emitted output cannot redirect outside its inventory.');
      const name=prefix+entry.name;
      if(entry.isDirectory())visit(path.join(directory,entry.name),name+'/');else if(entry.isFile())actualFiles.push(name);else assert.fail('Unsupported emitted filesystem entry.');
    }};
    visit(build.plan.outputDir);
    const expectedEmitted=[...build.bundleReport.bundleFiles.map(row=>row.fileName),...['bundleReport','sizeBudgetReport'].map(key=>path.relative(build.plan.outputDir,build.plan.outputs[key]).replaceAll('\\','/'))];
    assert.deepEqual(actualFiles.sort(),expectedEmitted.sort(),'Actual complete emitted file set differs from production runtime/report outputs.');
    const emittedFiles=actualFiles.map(fileName=>{const bytes=fs.readFileSync(path.join(build.plan.outputDir,fileName));return {fileName,bytes:bytes.length,sha256:hash(bytes)};});
    const files = build.bundleReport.bundleFiles.map(row => {
      const value=fs.readFileSync(path.join(build.plan.outputDir,row.fileName));
      assert.equal(value.length,row.bytes);
      return {fileName:row.fileName,bytes:value.length,sha256:hash(value)};
    });
    const nativeFile=files.find(row=>row.fileName==='runtime/xtend-maraca-native-view.mjs');
    if(sourceProfile>=5)assert.ok(nativeFile&&nativeFile.bytes<=240000);
    const grants=Object.fromEntries((build.plan.xtensionComposition?.hosts || []).map(host=>[host.declarationId,{work:{inspect:{lane:'background'}}}]));
    const keys=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
    const jwk=await webcrypto.subtle.exportKey('jwk',keys.publicKey);
    let signCalls=0;const sign=async text=>{signCalls++;return Buffer.from(await webcrypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},keys.privateKey,Buffer.from(text))).toString('hex');};
    let response, serverLoads=0, serverEvidence=null;
    if(mode==='node-ssr-sync'){
      serverFabric=require('../../../../fabric/xtend-fabric').createXtendFabric();
      const initialState=structuredClone(build.plan.state);
      if(custom)custom.prepareServerState(initialState);else Object.assign(initialState.product,{title:'Server title',selectedImageId:'back',reviewsSort:'recent'});
      const dom=new JSDOM('<main id="xtend-maraca-root"></main>',{url:'http://localhost/'});
      try{
        let actualRenderOptions;
        const render=options=>{actualRenderOptions=options;return delivery.renderMaracaXTensionSSR(options);};
        response=await render({schema:'xtend.maraca.xtension-ssr-render-options.v3',build,
          generation:'a0664-'+hash(spec.parentRunId+'|'+spec.group.id).slice(0,32),initialState,expiresInMs:600000,sign,fabric:serverFabric,
          documentTarget:dom.window.document,root:dom.window.document.querySelector('main'),
          ...(!nativeOnly?{xtensions:{grants,loadPeerGroup({group}){
            serverLoads++;return group.framework==='react'?{React:peers('react'),ReactDOMServer:peers('react-dom/server')}
              :{Vue:peers('vue'),VueServerRenderer:peers('vue/server-renderer'),vueServerRendererVersion:peers('vue/package.json').version};
          }}}:{})});
        const unsupportedProfiles=[];
        for(const field of ['streaming','asyncRender']){
          const peerBefore=serverLoads,signBefore=signCalls,fiberBefore=serverFabric.getFibers().length,domBefore=dom.window.document.documentElement.outerHTML;
          await assert.rejects(delivery.renderMaracaXTensionSSR({...actualRenderOptions,[field]:true}),/Closed Node SSR options/iu);
          assert.equal(serverLoads,peerBefore);assert.equal(signCalls,signBefore);assert.equal(serverFabric.getFibers().length,fiberBefore);assert.equal(dom.window.document.documentElement.outerHTML,domBefore);
          unsupportedProfiles.push({field,rejected:true,noPeerLoad:true,noSignature:true,noFabric:true,noDomMutation:true});
        }
        assert.equal(response.schema,'xtend.maraca.xtension-ssr-response.v3');
        assert.deepEqual(response.snapshot.payload.sourceIdentity,sourceIdentity);
        assert.equal(response.snapshot.payload.hosts.length,custom?custom.expectedHosts:nativeOnly?0:2);
        assert.equal(serverLoads,nativeOnly?0:2);
        assert.ok(serverFabric.getFibers().some(row=>row.status==='completed'));
        for(const tag of ['x-header','x-button'])assert.equal(dom.window.customElements.get(tag),undefined);
        const rendered=new JSDOM(response.html);
        try{
          assert.equal(rendered.window.document.querySelectorAll('select').length,custom?custom.expectedHosts:nativeOnly?0:2);
          if(custom)custom.assertNode(rendered.window.document);else if(sourceProfile>=5)assert.equal(rendered.window.document.querySelector('[data-target-title]').textContent,'Server title');
          assert.equal(rendered.window.document.querySelector('x-header')?.shadowRoot ?? null,null);
          serverEvidence={wireVersion:3,unsupportedProfiles,addresses:response.snapshot.payload.hosts.map(host=>({declarationId:host.address.declarationId,keys:host.address.keys})),hosts:response.snapshot.payload.hosts.length,peerLoads:serverLoads,
            customElementsDefined:0,nativeShadowRoots:0,fabricCompleted:serverFabric.getFibers().some(row=>row.status==='completed')};
        }finally{rendered.window.close();}
      }finally{dom.window.close();}
    }
    const entry=path.basename(build.plan.outputs.entry);
    const appRoot=path.join(directory,'application');fs.mkdirSync(appRoot);
    const assets=[];
    if(!nativeOnly){
      const vendor=await esbuild.build({stdin:{contents:"import React from 'react';import * as client from 'react-dom/client';import * as dom from 'react-dom';import * as Vue from 'vue';export {React,Vue};export const ReactDOM={...client,version:dom.version};",resolveDir:__dirname},
        nodePaths:[path.join(spec.peerRoot,'node_modules')],bundle:true,platform:'browser',format:'esm',write:false,
        define:{'process.env.NODE_ENV':'"production"',__VUE_OPTIONS_API__:'true',__VUE_PROD_DEVTOOLS__:'false',__VUE_PROD_HYDRATION_MISMATCH_DETAILS__:'true'}});
      fs.writeFileSync(path.join(appRoot,'vendor.mjs'),vendor.outputFiles[0].contents);
      assets.push({fileName:'vendor.mjs',sha256:hash(vendor.outputFiles[0].contents)});
    }
    let bootstrapSource=fs.readFileSync(path.join(__dirname,custom?.bootstrapFile||'bootstrap.mjs'),'utf8').replace('__ENTRY__',entry);
    if(custom?.bootstrapSuffix)bootstrapSource+=custom.bootstrapSuffix;
    if(nativeOnly)bootstrapSource=bootstrapSource.replace("const peers = fixture.nativeOnly ? null : await import('./vendor.mjs');",'const peers = null;');
    if(nativeOnly&&mode==='csr')bootstrapSource=bootstrapSource.replace("const platform = fixture.nativeOnly && fixture.mode === 'csr' ? null : (await import('./runtime/xtension-platform.mjs')).default;",'const platform = null;');
    const bootstrap=await esbuild.build({stdin:{contents:bootstrapSource,resolveDir:__dirname},external:['./vendor.mjs','./'+entry,'./runtime/xtension-platform.mjs'],
      bundle:true,platform:'browser',format:'esm',write:false});
    fs.writeFileSync(path.join(appRoot,'bootstrap.mjs'),bootstrap.outputFiles[0].contents);
    const variant = response ? structuredClone(response.snapshot) : null;
    if(variant){
      variant.payload.sourceIdentity.project.identity='0'.repeat(64);
      variant.signature=await sign(require('../../../../xtend-maraca/xtension-composition-contract.mjs').canonical(variant.payload));
    }
    const clientFixture={sourceProfile,projectMode,nativeOnly,mode:mode==='csr'?'csr':'ssr',grants,snapshot:response?.snapshot,jwk,
      variants:variant?{'source-mismatch':variant}:{},...(custom?.client||{})};
    const fixtureBytes=Buffer.from(JSON.stringify(clientFixture));
    const publicPath='/runtime/';
    let baseHTML,headers,handler,deliveredFiles;
    if(nativeOnly&&mode==='csr'){
      const captured=new Map(files.map(row=>[row.fileName,fs.readFileSync(path.join(build.plan.outputDir,row.fileName))]));
      captured.set('bootstrap.mjs',bootstrap.outputFiles[0].contents);
      deliveredFiles=[...captured].map(([fileName,bytes])=>({fileName,bytes:bytes.length,sha256:hash(bytes)}));
      const importMap=JSON.stringify({integrity:Object.fromEntries([...captured].filter(([name])=>/\.(?:m?js)$/u.test(name)).map(([name,bytes])=>[publicPath+name,sri(bytes)]))});
      baseHTML='<!doctype html><html><head><meta charset="utf-8"><script type="importmap">'+importMap+'</script></head><body><main id="xtend-maraca-root"></main><script type="module" src="'+publicPath+'bootstrap.mjs" integrity="'+sri(bootstrap.outputFiles[0].contents)+'" crossorigin="anonymous"></script></body></html>';
      headers={'Content-Security-Policy':"default-src 'none'; script-src 'self' '"+sri(Buffer.from(importMap))+"'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; object-src 'none'",
        'X-Content-Type-Options':'nosniff'};
      handler=(req,res)=>{
        const name=new URL(req.url,'http://local').pathname.slice(publicPath.length),bytes=captured.get(name);
        if(!bytes){res.writeHead(404);res.end();return;}
        res.setHeader('Content-Type',/\.(?:m?js)$/u.test(name)?'text/javascript':'application/octet-stream');
        res.setHeader('Cache-Control','no-store');res.end(bytes);
      };
    }else{
      const sealed=delivery.buildMaracaXTensionDeployment({schema:'xtend.maraca.xtension-deployment-config.v1',build,
        application:{rootDir:appRoot,bootstrap:{fileName:'bootstrap.mjs',sha256:hash(bootstrap.outputFiles[0].contents)},modules:assets},
        outputDir:path.join(directory,'public'),publicPath});
      handler=delivery.createMaracaXTensionDeploymentHandler(sealed);
      baseHTML=fs.readFileSync(path.join(sealed.outputDir,sealed.manifest.documentFile),'utf8');
      headers=sealed.headers;
      deliveredFiles=sealed.manifest.files.map(row=>({...row}));
    }
    if(response){
      const doc=new JSDOM(baseHTML);
      try{doc.window.document.getElementById('xtend-maraca-root').replaceWith(JSDOM.fragment(response.html));baseHTML=doc.serialize();}
      finally{doc.window.close();}
    }
    // The application owns reservation outside the compiled app root. It is
    // trusted document composition, not a synthetic platform/CLS guarantee.
    const authored=new JSDOM(baseHTML);
    try{
      const root=authored.window.document.getElementById('xtend-maraca-root'),owner=authored.window.document.createElement('div');
      owner.id='author-reservation';owner.style.cssText='width:640px;min-height:120px';
      root.parentNode.insertBefore(owner,root);owner.append(root);baseHTML=authored.serialize();
    }finally{authored.window.close();}
    deliveredFiles=deliveredFiles.filter(row=>row.fileName!=='index.html');
    deliveredFiles.push({fileName:'index.html',bytes:Buffer.byteLength(baseHTML),sha256:hash(Buffer.from(baseHTML))});
    deliveredFiles.push({fileName:'fixture.json',bytes:fixtureBytes.length,sha256:hash(fixtureBytes)});
    const expectedDelivery=[...new Set([...files.map(row=>row.fileName),'bootstrap.mjs','index.html','fixture.json',...(!nativeOnly?['vendor.mjs']:[])])].sort();
    assert.deepEqual(deliveredFiles.map(row=>row.fileName).sort(),expectedDelivery,'Actual complete HTTP delivery file set differs.');
    for(const file of files.filter(row=>row.fileName!=='index.html'))assert.deepEqual(deliveredFiles.find(row=>row.fileName===file.fileName),file,'Delivered production runtime bytes differ from the emitted inventory.');
    const transitive=files.find(row=>row.fileName==='runtime/xtend-maraca-plan-runtime.mjs');
    assert.ok(transitive,'The actual transitive plan module is required for the byte tamper test.');
    const faultFiles={entry,transitive:transitive.fileName};
    server=http.createServer((req,res)=>{
      const url=new URL(req.url,'http://local');
      if(url.pathname===publicPath+'index.html'){
        for(const[k,v]of Object.entries(headers))res.setHeader(k,v);
        res.setHeader('Content-Type','text/html');res.setHeader('Cache-Control','no-store');res.end(baseHTML);return;
      }
      if(url.pathname===publicPath+'fixture.json'){
        res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.end(fixtureBytes);return;
      }
      if(fault&&url.pathname===publicPath+faultFiles[fault]){
        faultRequests++;
        res.setHeader('Content-Type','text/javascript');res.setHeader('Cache-Control','no-store');
        res.end(Buffer.concat([fs.readFileSync(path.join(build.plan.outputDir,faultFiles[fault])),Buffer.from('\n;globalThis.__targetTamperExecuted=true;\n')]));
        return;
      }
      handler(req,res);
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    browser=await peers('playwright').chromium.launch({executablePath:spec.executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
    const cases={},errors=[];
    for(const scenario of custom?custom.scenarios:mode==='csr'?['exercise','csr-adopt']:['resume','exercise','invalid-signature','source-mismatch','old-wire','dom-tamper','verifier-generation','cancel',...(!nativeOnly?['container-overlap','cancel-load','cancel-adopt']:[]),'stream-profile','async-adoption-profile',nativeOnly?'native-event-replay':'invalid-replay']){
      const page=await browser.newPage(),pageErrors=[];
      page.on('pageerror',e=>pageErrors.push(e.message));
      try{
        await page.goto('http://127.0.0.1:'+server.address().port+publicPath+'index.html');
        await page.waitForFunction(()=>window.targetReady||window.targetBootstrapFailure,{timeout:20000});
        assert.equal(await page.evaluate(()=>window.targetBootstrapFailure),undefined);
        const result=await page.evaluate(value=>window.runTargetScenario(value),scenario);cases[scenario]=result;
        assert.deepEqual(pageErrors,[],JSON.stringify(pageErrors));
        if(custom){custom.assertResult(scenario,result,cases.resume);}else if(['resume','exercise'].includes(scenario)){
          assert.equal(result.error,undefined,JSON.stringify(result));
          assert.equal(result.nativeBeforeVerification,false);
          assert.equal(result.realFabricCompleted,true);
          if(!nativeOnly)assert.ok(result.admissions>=2);
          if(scenario==='exercise'){
            assert.equal(result.disposedCommandRejected,true);
            assert.equal(result.disposedStateUnchanged,true);
            assert.equal(result.disposedFabricUnchanged,true);
            assert.equal(result.remainingFrameworkRoots,0);
            if(nativeOnly)assert.equal(result.loads,0);
            else for(const framework of ['react','vue'])assert.deepEqual(result.framework[framework],
              {controlled:true,liveIntent:true,invalidIntentNoEffect:true,unknownPropsDenied:true,siblingPreserved:true,ownerGenerationFenced:true});
            if(sourceProfile>=5)assert.deepEqual(result.native,{controlledText:true,controlledProperty:true,declaredEvent:true});
          }
        }else{
          assert.equal(typeof result.error,'string',JSON.stringify(result));
          assert.equal(result.nativeBeforeVerification,false);
          if(scenario==='cancel-load'||scenario==='cancel-adopt'){
            assert.equal(result.commits,cases.resume.baselineCommits,'Cancellation after restore cannot publish a later Model effect.');
            assert.ok(result.loads>0,'Actual pending framework loader/adoption must have been entered.');
            assert.ok(['modelUnchanged','domUnchanged','commitsUnchanged','loadsUnchanged','noNewBusinessFibers'].every(key=>result.lateWorkFenced?.[key]===true),JSON.stringify(result));
          }else if(scenario==='csr-adopt')assert.match(result.error,/adoption|adopt|manual.*composition/iu);
          if(!['cancel-load','cancel-adopt'].includes(scenario)){
            if(scenario==='invalid-replay'||scenario==='native-event-replay')assert.equal(result.commits,cases.resume.baselineCommits,'Invalid replay published a partial Model commit.');
            else{assert.equal(result.loads,0);assert.equal(result.commits,0);}
          }
          if(!['invalid-replay','native-event-replay','cancel-load','cancel-adopt'].includes(scenario)) assert.equal(result.unchanged,true,'A pre-admission rejection changed its owned DOM.');
        }
      }catch(error){
        if(spec.failureOutput)fs.writeFileSync(spec.failureOutput,JSON.stringify({schema:'xtend.rmtx.target-scenario-failure.v1',apiVersion:'1.0.0',
          parentRunId:spec.parentRunId,group:spec.group,node:process.version,browser:browser.version(),passed:false,scenario,cases,pageErrors,
          error:{name:error.name,message:error.message,stack:error.stack},acceptedForRelease:false},null,2)+'\n',{flag:'wx'});
        error.stack=spec.group.id+' / '+scenario+(spec.failureOutput?' / '+spec.failureOutput:'')+'\n'+error.stack;throw error;
      }finally{await page.close();}
    }
    const integrity={};
    for(const target of ['entry','transitive']){
      fault=target;faultRequests=0;
      const page=await browser.newPage(),consoleErrors=[];
      page.on('console',message=>{if(message.type()==='error')consoleErrors.push(message.text());});
      try{
        await page.goto('http://127.0.0.1:'+server.address().port+publicPath+'index.html');
        await page.waitForFunction(()=>window.targetBootstrapFailure,{timeout:20000});
        await sleep(20);
        const state=await page.evaluate(()=>({executed:window.__targetTamperExecuted===true,boots:window.__targetBootCalls||0,ready:!!window.targetReady,native:document.querySelectorAll('select,[data-target-title]').length}));
        assert.ok(faultRequests>0,'Tampered actual module was not requested.');
        assert.equal(state.executed,false,'Mutated module executed before its digest was rejected.');
        assert.equal(state.boots,0,'The Model booted before module integrity was checked.');
        assert.equal(state.ready,false);
        assert.ok(consoleErrors.some(value=>/integrity|digest/iu.test(value)),JSON.stringify(consoleErrors));
        integrity[target]={mutatedFile:faultFiles[target],requested:true,byteMismatchRejected:true,executed:false,modelBoots:0};
      }finally{await page.close();fault=null;}
    }
    const report={schema:'xtend.rmtx.target-worker-result.v1',apiVersion:'1.0.0',parentRunId:spec.parentRunId,
      group:spec.group,node:process.version,browser:browser.version(),passed:true,compilerSchema:build.plan.rmt.compilerSchema,planSchema:build.plan.schema,
      sourceHash:build.plan.sourceHash,sourceIdentity,project:project?{identity:project.identity,sourceSyntax:project.sourceSyntax,order:project.order.map(file=>path.basename(file))}:null,
      fixtureFiles:fixture.files,files,emittedFiles,deliveredFiles,budgets:{frameworkBytes:build.sizeBudgetReport.framework.bytes,componentRuntimeBytes:build.sizeBudgetReport.xtensions?.runtimeBytes||0,
        nativeViewBytes:nativeFile?.bytes||0,withinBudget:true},delivery:{kind:nativeOnly&&mode==='csr'?'pinned-native-http':'sealed-native-esm',csp:true,allModulesPinned:true,trustedDocumentComposed:true,integrity},
      server:serverEvidence,cases,elapsedMs:Math.round(performance.now()-started),maximumResidentSetSizeKiB:process.resourceUsage().maxRSS,acceptedForRelease:false};
    completed = true;
    return report;
  }finally{
    await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));
    serverFabric?.dispose();
    if(completed)fs.rmSync(directory,{recursive:true,force:true});
    else console.error('Failed target worker build retained at '+directory);
  }
}
module.exports={runWorker};
