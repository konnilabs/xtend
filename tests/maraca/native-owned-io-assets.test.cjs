// SPDX-License-Identifier: Apache-2.0
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {buildMaracaBundleAsync}=require('../../xtend-maraca');
const root=path.resolve(__dirname,'../..');
test('a real Maraca output retains the Plan runtime entire relative import closure and its IO package bytes',async()=>{
  const out=fs.mkdtempSync(path.join(os.tmpdir(),'xtend-native-io-assets-'));
  try{
    const source=`import {RMT} from '@ccslabs/xtend/rmt-language/rmtx';export default <RMT.Program id=\"assetFixture\"><RMT.Surface id=\"owner\" component=\"section\"><RMT.Lane name=\"visible\"><RMT.Mount target=\"owner\"/></RMT.Lane><RMT.View><RMT.Element tag=\"p\"><RMT.Text value=\"Owned\"/></RMT.Element></RMT.View></RMT.Surface></RMT.Program>`;
    const result=await buildMaracaBundleAsync({sourceText:source,virtualSourcePath:'assetFixture.rmtx',rmtxSyntaxVersion:'5.0.0',out,profile:'debug',orchestration:'strict',kernel:'strict',hydration:'off',validation:'off',transitions:'off',services:false,pwa:false},{rootDir:root});
    assert.equal(result.ok,true,JSON.stringify(result.diagnostics||result.plan?.diagnostics));
    const files=result.bundleReport.bundleFiles,byName=new Map(files.map(row=>[row.fileName,row]));
    const planName='runtime/xtend-maraca-plan-runtime.mjs',helperName='runtime/native-owned-io-runtime.mjs';
    assert.ok(byName.has(helperName),'The transitive IO module must be inventoried, not only installed in the source tree');
    assert.ok(byName.get(planName).imports.includes(helperName),'Integrity/deployment reports must expose the real import edge');
    const queue=[planName],visited=new Set();
    for(let i=0;i<queue.length;i++){
      const name=queue[i];if(visited.has(name))continue;visited.add(name);
      assert.ok(byName.has(name),'Undeclared runtime asset: '+name);
      const file=path.join(out,name),bytes=fs.readFileSync(file);
      assert.equal(bytes.length,byName.get(name).bytes,'The report must describe emitted bytes');
      for(const match of bytes.toString().matchAll(/\b(?:import|export)\s+(?:[^'";]*?\s+from\s+)?['"](\.[^'"]+)['"]/gu)){
        const resolved=path.posix.normalize(path.posix.join(path.posix.dirname(name),match[1]));
        assert.ok(!resolved.startsWith('../'),'Runtime imports cannot escape the output');
        assert.ok(fs.statSync(path.join(out,resolved)).isFile(),'Missing runtime import '+resolved);queue.push(resolved);
      }
    }
    assert.ok(visited.has(helperName),'The actual emitted Plan module must import the delivered helper');
    assert.deepEqual(fs.readFileSync(path.join(out,helperName)),fs.readFileSync(path.join(root,'xtend-maraca/native-owned-io-runtime.mjs')));
    const manifest=JSON.parse(fs.readFileSync(path.join(root,'xtend-maraca/package.json'),'utf8'));
    assert.ok(manifest.files.includes('native-owned-io-runtime.mjs'));assert.ok(manifest.files.includes('native-owned-io-runtime.d.ts'));
  }finally{fs.rmSync(out,{recursive:true,force:true});}
});

test('portable client asset runtime v1 preserves production entry bytes, Node writers and host registration',async()=>{
  const {pathToFileURL}=require('node:url');
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'xtend-client-assets-'));
  const fixtures=require('../../development/rmtx-a06/release-acceptance/targets-runtime/fixtures.cjs');
  const fixture=fixtures.writeFixture(path.join(directory,'source'),8,{nativeOnly:false,projectMode:'standalone'});
  const runtime=await import(pathToFileURL(path.join(root,'xtend-maraca/browser-host-adapter.mjs')).href);
  const configurations=[
    {out:path.join(directory,'a'),profile:'production',pwa:false,webAppManifest:false},
    {out:path.join(directory,'a-deliberately-longer-build-location-with-the-same-directory-depth'),profile:'production',pwa:false,webAppManifest:false},
    {out:path.join(directory,'enabled'),profile:'debug',pwa:{enabled:true,serviceWorker:{type:'module'}},webAppManifest:true},
    {out:path.join(directory,'manifest-with-disabled-worker'),profile:'debug',pwa:false,webAppManifest:true}
  ],generated=[],builds=[];
  try{
    for(const configuration of configurations){
      const {out}=configuration,input=await fixtures.createInput(fixture,out);
      const build=await buildMaracaBundleAsync({...input,...configuration},{rootDir:root});
      if(!build.ok){const retained=fs.mkdtempSync(path.join(os.tmpdir(),'xtend-client-assets-failed-'));fs.cpSync(out,path.join(retained,'build'),{recursive:true});fs.writeFileSync(path.join(retained,'actual-builder-result.json'),JSON.stringify(build,null,2)+'\n');assert.fail('Actual client-assets build failed; retained at '+retained+': '+JSON.stringify({status:build.status,framework:build.sizeBudgetReport?.framework,diagnostics:build.diagnostics||build.plan?.diagnostics}));}builds.push(build);
      const reportPath=path.join(out,'xtend.xtensions.report.json'),reportText=fs.readFileSync(reportPath,'utf8'),report=JSON.parse(reportText);
      const companion=await import(pathToFileURL(path.join(out,report.artifact.entryFile)).href);
      assert.deepEqual(report.artifact,JSON.parse(JSON.stringify(companion.artifact)),'The entire real composition artifact must remain in the Node build report');
      assert.equal(report.entryPath,path.join(out,report.artifact.entryFile),'The Node report retains its actual filesystem target');
      assert.equal(reportText,JSON.stringify(report,null,configuration.profile==='debug'?2:undefined)+'\n','Production changes only JSON whitespace; debug remains readable');
      assert.equal(build.bundleReport.bundleFiles.find(file=>file.fileName==='xtend.xtensions.report.json').bytes,Buffer.byteLength(reportText));
      assert.equal(build.sizeBudgetReport.accounting.files.find(file=>file.fileName==='xtend.xtensions.report.json').bytes,Buffer.byteLength(reportText));
      assert.equal(build.sizeBudgetReport.xtensions.buildEvidenceBytes,Buffer.byteLength(reportText),'The full actual metadata bytes stay in the framework budget');
      const entry=fs.readFileSync(build.plan.outputs.entry,'utf8');
      const module=await import(pathToFileURL(build.plan.outputs.entry).href);generated.push(module);
      assert.equal(module.MARACA_WEB_APP_MANIFEST.schema,'xtend.maraca.web-app-manifest-runtime.v1');
      assert.equal(module.MARACA_PWA.schema,'xtend.maraca.pwa-service-worker-runtime.v1');
      assert.equal(module.MARACA_WEB_APP_MANIFEST.apiVersion,'1.0.0');assert.equal(module.MARACA_PWA.apiVersion,'1.0.0');
      assert(Object.isFrozen(module.MARACA_WEB_APP_MANIFEST.assets));assert(Object.isFrozen(module.MARACA_PWA.serviceWorker));
      for(const data of [module.MARACA_WEB_APP_MANIFEST,module.MARACA_PWA]){
        assert.equal(JSON.stringify(data).includes(root),false);assert.equal(JSON.stringify(data).includes(out),false);
        const inspect=value=>{if(!value||typeof value!=='object')return;for(const[key,child]of Object.entries(value)){assert(!['outputs','files','sourcePath','outputPath'].includes(key),'Node field escaped into the client data: '+key);inspect(child);}};inspect(data);
      }
      assert.equal(build.plan.webAppManifest.schema,'xtend.maraca.web-app-manifest-plan.v1');
      assert.equal(build.plan.pwa.schema,'xtend.maraca.pwa-service-worker-plan.v1');
      assert.equal(build.plan.webAppManifest.outputs.manifest,path.join(out,'xtend.webmanifest'));
      assert.equal(fs.existsSync(build.plan.webAppManifest.outputs.manifest),Boolean(build.plan.webAppManifest.enabled));
      assert.equal(fs.existsSync(build.plan.pwa.outputs.serviceWorker),build.plan.pwa.enabled&&build.plan.pwa.serviceWorker.enabled);
      assert(build.plan.webAppManifest.assets.some(asset=>path.isAbsolute(asset.sourcePath)&&path.isAbsolute(asset.outputPath)),'The complete Node asset plan must retain its diagnostic filesystem data');
      const calls=[],dependencies={platformTarget:{},windowTarget:{navigator:{serviceWorker:{async register(url,options){calls.push({url,options});return{scope:options.scope};}}}}};
      assert.equal(module.MARACA_PWA.serviceWorker.enabled,build.plan.pwa.serviceWorker.enabled);
      const projected=runtime.createMaracaBrowserHostAdapter({pwa:module.MARACA_PWA,webAppManifest:module.MARACA_WEB_APP_MANIFEST},dependencies);
      const active=build.plan.pwa.enabled&&build.plan.pwa.serviceWorker.enabled;
      assert.equal((await projected.registerPwa()).status,active?'registered':'disabled');
      if(active)assert.deepEqual(calls[0],{url:build.plan.pwa.serviceWorker.registrationUrl,options:{scope:build.plan.pwa.serviceWorker.scope,...(build.plan.pwa.serviceWorker.type==='module'?{type:'module'}:{})}});
      const legacy=runtime.createMaracaBrowserHostAdapter({pwa:build.plan.pwa,webAppManifest:build.plan.webAppManifest},dependencies);
      assert.equal((await legacy.registerPwa()).status,build.plan.pwa.enabled?'registered':'disabled');
      const untagged=structuredClone(build.plan.pwa);delete untagged.schema;
      assert.equal((await runtime.createMaracaBrowserHostAdapter({pwa:untagged},dependencies).registerPwa()).status,build.plan.pwa.enabled?'registered':'disabled');
      const disabled=structuredClone(module.MARACA_PWA);disabled.enabled=true;disabled.serviceWorker.enabled=false;
      const beforeDisabled=calls.length;
      assert.equal((await runtime.createMaracaBrowserHostAdapter({pwa:disabled},dependencies).registerPwa()).status,'disabled');
      assert.equal(calls.length,beforeDisabled,'An explicitly disabled runtime service worker cannot reach the host');
      const beforeInvalid=calls.length;
      for(const mutate of [
        value=>{value.schema=value.schema.replace(/\.v1$/u,'.v2');},
        value=>{value.apiVersion='2.0.0';},
        value=>{value.outputs={serviceWorker:out};},
        value=>{value.webAppManifest.assets[0].sourcePath=out;},
        value=>{value.serviceWorker.enabled='false';},
        value=>{value.webAppManifest.schema=value.schema;},
        value=>{value.schema=module.MARACA_WEB_APP_MANIFEST.schema;},
        value=>{value.schema=build.plan.pwa.schema.replace(/\.v1$/u,'.v2');}
      ]){
        const invalid=structuredClone(module.MARACA_PWA);mutate(invalid);
        assert.throws(()=>runtime.createMaracaBrowserHostAdapter({pwa:invalid},dependencies),/runtime|client/i);
        assert.equal(calls.length,beforeInvalid);
      }
    }
    assert.equal(builds[3].plan.pwa.enabled,false);assert.equal(builds[3].plan.pwa.serviceWorker.enabled,false);
    assert.equal(generated[3].MARACA_PWA.serviceWorker.enabled,false,'The producer must preserve explicitly disabled service-worker state');
    assert.equal(builds[0].plan.sourceHash,builds[1].plan.sourceHash);
    assert.deepEqual(generated[0].MARACA_WEB_APP_MANIFEST,generated[1].MARACA_WEB_APP_MANIFEST);
    assert.deepEqual(generated[0].MARACA_PWA,generated[1].MARACA_PWA);
    assert.equal(fs.readFileSync(builds[0].plan.outputs.entry,'utf8'),fs.readFileSync(builds[1].plan.outputs.entry,'utf8'),'Actual emitted production browser entry bytes must be independent of output path name length at equal directory depth');
  }catch(error){const retained=fs.mkdtempSync(path.join(os.tmpdir(),'xtend-client-assets-proof-failed-'));fs.cpSync(directory,path.join(retained,'actual'),{recursive:true});error.message+='; actual proof inputs and outputs retained at '+retained;throw error;}finally{fs.rmSync(directory,{recursive:true,force:true});}
});


test('Source7 Classic-entry SSR defers browser-only lazy:none components while CSR remains eager',async()=>{
  const {pathToFileURL}=require('node:url');
  const {webcrypto}=require('node:crypto');
  const {JSDOM}=require('jsdom');
  const maraca=require('../../xtend-maraca');
  const fixtures=require('../../development/rmtx-a06/release-acceptance/targets-runtime/fixtures.cjs');
  const delivery=require('../../xtend-maraca/xtension-composition');
  const results=path.join(root,'.xtend-test-results');fs.mkdirSync(results,{recursive:true});
  const directory=fs.mkdtempSync(path.join(results,'source7-ssr-eager-regression-'));
  let dom,fabric;
  try{
    for(const name of ['window','document','HTMLElement'])assert.equal(typeof globalThis[name],'undefined','SSR must not borrow ambient browser globals');
    const fixture=fixtures.writeFixture(path.join(directory,'source'),7,{nativeOnly:true,projectMode:'project-classic-entry-effective-rmtx'});
    const input=await fixtures.createInput(fixture,path.join(directory,'ssr'));
    assert.equal(input.lazy,'none');
    const result=await maraca.buildMaracaRmtxSSRBundleAsync({schema:'xtend.maraca.rmtx-ssr-build-options.v1',input},{rootDir:root});
    assert.equal(result.ok,true,JSON.stringify({status:result.status,diagnostics:result.diagnostics,budget:result.build?.sizeBudgetReport}));
    assert.equal(result.build.plan.rmt.compilerSchema,'xtend.rmtx.compile-result.v7');
    assert.equal(result.project.sourceSyntax,'rmt-vnext');
    assert.deepEqual(result.project.effectiveSourceProfile,{syntax:'rmtx',version:'7.0.0'});
    assert.equal(result.project.order.length,2,'The real Classic entry must import the RMTX view');
    assert.equal(result.build.plan.lazy,'none');
    const keys=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
    const sign=async text=>Buffer.from(await webcrypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},keys.privateKey,Buffer.from(text))).toString('hex');
    dom=new JSDOM('<main id="xtend-maraca-root"></main>',{url:'http://localhost/'});
    fabric=require('../../fabric/xtend-fabric').createXtendFabric();
    const initialState=structuredClone(result.build.plan.state);initialState.product.title='Captured server title';
    const response=await delivery.renderMaracaXTensionSSR({schema:'xtend.maraca.xtension-ssr-render-options.v3',build:result.build,
      generation:'source7-classic-entry-no-ambient-dom',initialState,expiresInMs:600000,sign,fabric,
      documentTarget:dom.window.document,root:dom.window.document.querySelector('main')});
    assert.equal(response.schema,'xtend.maraca.xtension-ssr-response.v3');
    assert.deepEqual(response.snapshot.payload.sourceIdentity,result.sourceIdentity);
    const shell=new JSDOM(response.html);
    try{
      assert.equal(shell.window.document.querySelector('[data-target-title]').textContent,'Captured server title');
      assert.ok(shell.window.document.querySelector('x-header'),'The browser-only component remains a real server shell');
      assert.equal(shell.window.document.querySelector('x-header').shadowRoot,null);
    }finally{shell.window.close();}
    assert.equal(dom.window.customElements.get('x-header'),undefined,'Server render must not register the Classic browser component');
    assert.ok(fabric.getFibers().some(row=>row.status==='completed'),'Actual Model/Kernel/Fabric rendering must finish');
    for(const name of ['window','document','HTMLElement'])assert.equal(typeof globalThis[name],'undefined');
    const csr=await maraca.buildMaracaProjectBundleAsync({...input,out:path.join(directory,'csr')},{rootDir:root});
    assert.equal(csr.ok,true,JSON.stringify({status:csr.status,diagnostics:csr.diagnostics,budget:csr.build?.sizeBudgetReport}));
    assert.equal(csr.build.plan.lazy,'none');
    // The retained browser contract still eagerly evaluates the actual Classic
    // definition. Running its emitted graph in Node must therefore need the
    // browser's HTMLElement; the SSR-only fix cannot silently make CSR lazy.
    await assert.rejects(import(pathToFileURL(csr.build.plan.outputs.entry).href),error=>error instanceof ReferenceError&&/HTMLElement is not defined/u.test(error.message));
    for(const name of ['window','document','HTMLElement'])assert.equal(typeof globalThis[name],'undefined');
  }catch(error){
    const retained=fs.mkdtempSync(path.join(os.tmpdir(),'xtend-source7-ssr-eager-failed-'));
    fs.cpSync(directory,path.join(retained,'actual'),{recursive:true});
    error.message+='; actual source and emitted builds retained at '+retained;throw error;
  }finally{fabric?.dispose();dom?.window.close();fs.rmSync(directory,{recursive:true,force:true});}
});
