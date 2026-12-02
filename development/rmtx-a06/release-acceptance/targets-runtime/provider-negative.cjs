'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{createRequire}=require('node:module');
const fixtures=require('./fixtures.cjs');
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
const sources=Object.freeze({
 'react-async':"export function createComponent({React}){return async function AsyncGallery(props){return React.createElement('output',null,props?.selectedImageId??'front');};}\n",
 'react-suspense':"export function createComponent({React}){return function SuspenseGallery(props){return React.createElement(React.Suspense,{fallback:React.createElement('output',null,'pending')},React.createElement('output',null,props.selectedImageId));};}\n",
 'vue-async':"export function createComponent({Vue}){return {inheritAttrs:false,props:['productId','sort','xtension'],async setup(props){await Promise.resolve();return()=>Vue.h('output',null,props.sort);}};}\n",
 'vue-teleport':"export function createComponent({Vue}){return {inheritAttrs:false,props:['productId','sort','xtension'],setup(props){return()=>Vue.h(Vue.Teleport,{to:'body'},[Vue.h('output',null,props.sort)]);}};}\n"
});
const names=Object.freeze(Object.keys(sources));
const expectedError=Object.freeze({'react-async':/async|promise|synchronous/iu,'react-suspense':/suspense|synchronous/iu,'vue-async':/async|synchronous/iu,'vue-teleport':/teleport|exclusive/iu});
async function runProviderNegative(spec){
 const {group,parentRunId}=spec,name=group.providerCase;assert.ok(names.includes(name));
 const peers=createRequire(path.join(spec.peerRoot,'package.json')),{JSDOM}=peers('jsdom'),maraca=require('../../../../xtend-maraca'),delivery=require('../../../../xtend-maraca/xtension-composition');
 const directory=fs.mkdtempSync(path.join(spec.temporary,'provider-negative-')),providerDirectory=fs.mkdtempSync(path.join(spec.providerRoot,'case-')),started=performance.now();let fabric,dom;
 try{
  const fixture=fixtures.writeFixture(path.join(directory,'source'),8,{nativeOnly:false}),input=await fixtures.createInput(fixture,path.join(directory,'build'));
  input.rmtxProviders=structuredClone(input.rmtxProviders);
  const index=group.framework==='react'?0:1,pin=input.rmtxProviders.interfaces[index],definition=JSON.parse(fs.readFileSync(path.resolve(fixtures.rootDir,pin.file),'utf8'));
  const moduleFile=path.join(providerDirectory,'negative-provider.mjs'),interfaceFile=path.join(providerDirectory,'negative.interface.json');
  fs.writeFileSync(moduleFile,sources[name]);definition.entry.module='./'+path.relative(fixtures.rootDir,moduleFile).replaceAll('\\','/');definition.entry.sha256=hash(sources[name]);
  const bytes=JSON.stringify(definition,null,2)+'\n';fs.writeFileSync(interfaceFile,bytes);
  fixture.files['negative-provider.mjs']=hash(sources[name]);fixture.files['negative.interface.json']=hash(bytes);
  input.rmtxProviders.interfaces[index]={...pin,file:'./'+path.relative(fixtures.rootDir,interfaceFile).replaceAll('\\','/'),sha256:hash(bytes)};
  const built=await maraca.buildMaracaRmtxSSRBundleAsync({schema:'xtend.maraca.rmtx-ssr-build-options.v1',input},{rootDir:fixtures.rootDir});
  assert.equal(built.ok,true,JSON.stringify(built.diagnostics));const build=built.build;
  const captured=build.plan.xtensionComposition.providers.find(provider=>provider.id===definition.providerId);assert.equal(captured.integrity.sha256,definition.entry.sha256);
  assert.equal(build.plan.rmt.compilerSchema,'xtend.rmtx.compile-result.v8');
  assert.equal(build.sizeBudgetReport.ok,true);assert.ok(build.sizeBudgetReport.framework.bytes<=2200000);assert.ok(build.sizeBudgetReport.xtensions.runtimeBytes<=280000);
  const emitted=[];const visit=(dir,prefix='')=>{for(const row of fs.readdirSync(dir,{withFileTypes:true})){assert.equal(row.isSymbolicLink(),false);if(row.isDirectory())visit(path.join(dir,row.name),prefix+row.name+'/');else{const content=fs.readFileSync(path.join(dir,row.name));emitted.push({fileName:prefix+row.name,bytes:content.length,sha256:hash(content)});}}};visit(build.plan.outputDir);
  const nativeFile=emitted.find(row=>row.fileName==='runtime/xtend-maraca-native-view.mjs');assert.ok(nativeFile&&nativeFile.bytes>0&&nativeFile.bytes<=240000);
  const expected=[...build.bundleReport.bundleFiles.map(row=>row.fileName),'xtend.maraca.report.json','xtend.maraca.size.json'].sort();assert.deepEqual(emitted.map(row=>row.fileName).sort(),expected);
  const keys=await crypto.webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);let signCalls=0,loads=0,response=null,error;const rendererCalls={react:0,vue:0};
  fabric=require('../../../../fabric/xtend-fabric').createXtendFabric();dom=new JSDOM('<main id="xtend-maraca-root"></main>',{url:'http://localhost/'});
  const grants=Object.fromEntries(build.plan.xtensionComposition.hosts.map(host=>[host.declarationId,{work:{inspect:{lane:'background'}}}]));
  try{response=await delivery.renderMaracaXTensionSSR({schema:'xtend.maraca.xtension-ssr-render-options.v3',build,generation:'a0664-negative-'+name,initialState:structuredClone(build.plan.state),fabric,
   documentTarget:dom.window.document,root:dom.window.document.querySelector('main'),async sign(value){signCalls++;return Buffer.from(await crypto.webcrypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},keys.privateKey,Buffer.from(value))).toString('hex');},
   xtensions:{grants,loadPeerGroup({group}){loads++;if(group.framework==='react'){const stock=peers('react-dom/server');return{React:peers('react'),ReactDOMServer:{...stock,renderToString(...args){rendererCalls.react++;return stock.renderToString(...args);}}};}const stock=peers('vue/server-renderer');return{Vue:peers('vue'),VueServerRenderer:{...stock,renderToString(...args){rendererCalls.vue++;return stock.renderToString(...args);}},vueServerRendererVersion:peers('vue/package.json').version};}}});}
  catch(failure){error=String(failure.message||failure);}
  assert.equal(response,null,'Unsupported provider produced client handoff authority.');assert.ok(typeof error==='string'&&error);const boundaryDiagnostics=fabric.getDiagnostics().filter(row=>row.code==='xtensions.runtime.failure-contained'&&row.source==='xtension'&&row.severity==='error');assert.ok(boundaryDiagnostics.some(row=>expectedError[name].test(row.message)),JSON.stringify({error,boundaryDiagnostics}));assert.ok(loads>0,'The actual framework loader was never entered.');assert.equal(signCalls,0,'Unsupported output obtained a signed snapshot.');
  if(name==='react-suspense'||name==='vue-teleport')assert.ok(rendererCalls[group.framework]>0,'The stock framework renderer did not produce the rejected boundary output.');
  const fibers=fabric.getFibers();assert.ok(fibers.length>0,'The actual Model/Kernel/Fabric pipeline was not entered.');
  return {schema:'xtend.rmtx.provider-profile-negative.v1',apiVersion:'1.0.0',group,parentRunId,node:process.version,browser:null,passed:true,acceptedForRelease:false,
   compilerSchema:build.plan.rmt.compilerSchema,sourceHash:build.plan.sourceHash,sourceIdentity:built.sourceIdentity,project:{identity:built.project.identity,sourceSyntax:built.project.sourceSyntax,order:built.project.order.map(file=>path.basename(file))},
   fixtureFiles:{...fixture.files,'negative-provider.mjs':definition.entry.sha256,'negative.interface.json':hash(bytes)},
   provider:{id:definition.providerId,framework:definition.framework,moduleSha256:definition.entry.sha256,interfaceSha256:hash(bytes),interfaceVersion:definition.version,componentVersion:definition.componentVersion},
   emittedFiles:emitted,budgets:{frameworkBytes:build.sizeBudgetReport.framework.bytes,componentRuntimeBytes:build.sizeBudgetReport.xtensions.runtimeBytes,nativeViewBytes:nativeFile.bytes,withinBudget:true},
   rejection:{error,boundaryDiagnostics,peerLoads:loads,rendererCalls,signCalls,responseProduced:false,clientRestoreReplay:false,fabricFibers:fibers.map(row=>({id:row.id,kind:row.kind,lane:row.lane,status:row.status}))},elapsedMs:Math.round(performance.now()-started),maximumResidentSetSizeKiB:process.resourceUsage().maxRSS};
 }finally{dom?.window.close();fabric?.dispose();fs.rmSync(directory,{recursive:true,force:true});fs.rmSync(providerDirectory,{recursive:true,force:true});}
}
function validateProviderNegative(report,group,{node=process.version,parentRunId}={}){
 const errors=[];try{
  assert.equal(report.schema,'xtend.rmtx.provider-profile-negative.v1');assert.equal(report.apiVersion,'1.0.0');assert.equal(report.node,node);assert.equal(report.parentRunId,parentRunId);assert.deepEqual(report.group,group);assert.equal(report.browser,null);assert.equal(report.passed,true);assert.equal(report.acceptedForRelease,false);
  assert.equal(report.compilerSchema,'xtend.rmtx.compile-result.v8');assert.match(report.sourceHash,/^[a-f0-9]{64}$/u);assert.equal(report.sourceIdentity.sourceProfile.version,'8.0.0');assert.equal(report.sourceIdentity.project.identity,report.project.identity);
  assert.equal(report.provider.framework,group.framework);assert.equal(report.provider.moduleSha256,hash(sources[group.providerCase]));assert.equal(report.fixtureFiles['negative-provider.mjs'],report.provider.moduleSha256);assert.equal(report.fixtureFiles['negative.interface.json'],report.provider.interfaceSha256);
  assert.equal(report.project.sourceSyntax,'rmtx');assert.equal(report.project.order.length,1);
  assert.deepEqual(Object.keys(report.fixtureFiles).sort(),['entry.rmtx','negative-provider.mjs','negative.interface.json'].sort());
  assert.equal(report.budgets.withinBudget,true);assert.ok(report.budgets.nativeViewBytes>0&&report.budgets.nativeViewBytes<=240000);assert.ok(report.budgets.frameworkBytes>0&&report.budgets.frameworkBytes<=2200000);assert.ok(report.budgets.componentRuntimeBytes>0&&report.budgets.componentRuntimeBytes<=280000);
  assert.ok(Array.isArray(report.emittedFiles)&&report.emittedFiles.length>2);assert.equal(new Set(report.emittedFiles.map(row=>row.fileName)).size,report.emittedFiles.length);for(const row of report.emittedFiles){assert.match(row.sha256,/^[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(row.bytes)&&row.bytes>=0);assert.ok(!row.fileName.startsWith('/')&&!row.fileName.split('/').includes('..'));}
  assert.ok(typeof report.rejection.error==='string'&&report.rejection.error);assert.ok(Array.isArray(report.rejection.boundaryDiagnostics)&&report.rejection.boundaryDiagnostics.some(row=>row.schema==='xtend.fabric.diagnostic.v1'&&row.code==='xtensions.runtime.failure-contained'&&row.source==='xtension'&&row.severity==='error'&&expectedError[group.providerCase].test(row.message)));assert.ok(Number.isSafeInteger(report.rejection.peerLoads)&&report.rejection.peerLoads>0);assert.ok(Number.isSafeInteger(report.rejection.rendererCalls[group.framework])&&report.rejection.rendererCalls[group.framework]>=0);if(['react-suspense','vue-teleport'].includes(group.providerCase))assert.ok(report.rejection.rendererCalls[group.framework]>0);assert.equal(report.rejection.signCalls,0);assert.equal(report.rejection.responseProduced,false);assert.equal(report.rejection.clientRestoreReplay,false);assert.ok(report.rejection.fabricFibers.length>0);
 }catch(error){errors.push('Actual captured unsupported-provider production rejection missing: '+error.message);}return {valid:errors.length===0,errors};
}
module.exports={names,runProviderNegative,validateProviderNegative};
