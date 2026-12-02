'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const fixtures=require('./fixtures.cjs');

const CASE_IDS=Object.freeze(['lane-invalid-retained-source6','no-implicit-layout-guarantee','timeout-no-retry-ui','extra-framework-denied','cross-owner-slot-denied','isolated-host-denied','portable-rmtx-node-php-denied','arbitrary-platform-combinations-denied']);
async function runAuthoringPolicies(temporary){
  const names=[],results=[];
  const check=async(id,callback)=>{const details=await callback();results.push({id,passed:true,details});names.push(id);};
  const compiler=require('../../../../tools/rmt-language/rmtx-compiler');
  const project=require('../../../../tools/rmt-language/rmt-project');
  const interfaces=require('../../../../tools/xtensions/component-interface');
  const plain=fixtures.authoringSource(8,{nativeOnly:true});
  const compile=(text,profile=8)=>compiler.compileRmtxSource({text,filePath:path.join(temporary,'policy.rmtx')},{syntaxVersion:profile+'.0.0'});
  const denied=(value,pattern)=>{
    assert.equal(value.ok,false,JSON.stringify(value.diagnostics));
    assert.equal(value.orchestrationArtifacts,null);
    assert.ok(value.diagnostics.some(row=>pattern.test(row.message)),JSON.stringify(value.diagnostics));
    return value.diagnostics.map(row=>row.code);
  };
  await check('lane-invalid-retained-source6',async()=>{
    const source=fixtures.authoringSource(6,{nativeOnly:true});
    assert.equal(compile(source,6).ok,true);
    const retained=denied(compile(source.replace('name="visible"','name="idle"'),6),/lane|visible/iu);
    const unknown=denied(compile(plain.replace('name="visible"','name="render"'),8),/lane/iu);
    return {retainedSource:6,retained,unknown};
  });
  await check('no-implicit-layout-guarantee',async()=>{
    assert.equal(compile(plain).ok,true);
    return {diagnostics:denied(compile(plain.replace('<RMT.Lane name="visible"','<RMT.Lane reserveHeight={120} name="visible"')),/reserveHeight|attribute/iu),
      unsupportedRequest:'Lane.reserveHeight'};
  });
  await check('timeout-no-retry-ui',async()=>{
    return {diagnostics:denied(compile(plain.replace('</RMT.Program>','<RMT.ErrorFallback retry={true}/></RMT.Program>')),/ErrorFallback|operator/iu),
      unsupportedRequest:'ErrorFallback',implicitRetry:false};
  });
  const definition=JSON.parse(fs.readFileSync(path.join(fixtures.rootDir,'development/rmtx-a06/providers/react.interface.json'),'utf8'));
  assert.equal(interfaces.normalizeComponentInterface(definition).framework,'react');
  await check('extra-framework-denied',async()=>{
    const rejected=[];
    for(const framework of ['angular','vanilla','openui5']){
      assert.throws(()=>interfaces.normalizeComponentInterface({...definition,framework}),/React\/Vue|framework/iu);
      rejected.push(framework);
    }
    return {componentInterface:definition.schema,rejected};
  });
  await check('cross-owner-slot-denied',async()=>{
    const rejected=[];
    for(const key of ['children','slots']){
      assert.throws(()=>interfaces.normalizeComponentInterface({...definition,ownership:{...definition.ownership,[key]:'caller-owned'}}),/provider-owned|ownership/iu);
      rejected.push(key);
    }
    return {rejected,ownership:'provider-owned'};
  });
  await check('isolated-host-denied',async()=>{
    assert.throws(()=>interfaces.normalizeComponentInterface({...definition,isolation:'untrusted-process'}),/isolation|field/iu);
    return {rejectedRequest:'isolation',providerTrust:'trusted',sandboxClaim:false};
  });
  await check('portable-rmtx-node-php-denied',async()=>{
    const directory=path.join(temporary,'pages');fs.mkdirSync(directory);
    const source=path.join(directory,'view.rmtx'),entry=path.join(directory,'entry.rmt');
    fs.writeFileSync(source,"import {RMT} from '@ccslabs/xtend/rmt-language/rmtx';export default <RMT.Program id=\"portable\"><RMT.State id=\"value\" type=\"string\" initial=\"valid\"/></RMT.Program>;");
    fs.writeFileSync(entry,'import "./view.rmtx"\ntemplate portable {}\n');
    const valid=project.compileRmtProjectSource({filePath:entry},{rootDir:fixtures.rootDir,rmtxSyntaxVersion:'8.0.0'});
    assert.equal(valid.ok,true,JSON.stringify(valid.diagnostics));assert.equal(valid.project.effectiveSourceProfile.syntax,'rmtx');
    const observed=[];
    for(const target of ['node','php'])for(const file of [source,entry]){
      const config=path.join(directory,'pages-'+target+'-'+path.basename(file)+'.json');
      const output=path.join(directory,'must-not-exist-'+target+'-'+path.basename(file)+'.json');
      fs.writeFileSync(config,JSON.stringify({schema:'xtend.page-build.v1',target,output:path.relative(fixtures.rootDir,output),pages:{main:{source:path.relative(fixtures.rootDir,file)}}}));
      let calls=0;
      await assert.rejects(require('../../../../tools/rmt-language/page-build').buildPages({root:fixtures.rootDir,config:path.relative(fixtures.rootDir,config),target,
        compileSource(input){calls++;return project.compileRmtProjectSource(input,{rootDir:fixtures.rootDir,rmtxSyntaxVersion:'8.0.0'});}}),
        error=>error.code==='xtend.page_build.rmtx_ssr_unaccepted');
      assert.equal(fs.existsSync(output),false);
      if(file===source)assert.equal(calls,0);
      observed.push({target,entry:path.basename(file),sourceModuleExecuted:false,outputProduced:false});
    }
    return {requests:observed};
  });
  await check('arbitrary-platform-combinations-denied',async()=>{
    const fixture=fixtures.writeFixture(path.join(temporary,'platform'),8,{nativeOnly:true});
    const base=await fixtures.createInput(fixture,path.join(temporary,'forbidden-build'));
    const ordinary=require('../../../../xtend-maraca').createMaracaProjectBuildPlan({...base,pwa:true},{rootDir:fixtures.rootDir});
    assert.equal(ordinary.ok,true,JSON.stringify(ordinary.diagnostics));
    const rejected=[];
    for(const extra of [{pwa:true},{services:true}]){
      const result=await require('../../../../xtend-maraca').buildMaracaRmtxSSRBundleAsync({schema:'xtend.maraca.rmtx-ssr-build-options.v1',input:{...base,...extra}},{rootDir:fixtures.rootDir});
      assert.equal(result.ok,false);
      assert.equal(result.build,null);
      assert.ok(result.diagnostics.some(row=>/RMTX SSR requires.*separate PWA\/AppServices/iu.test(row.message)),JSON.stringify(result.diagnostics));
      rejected.push(Object.keys(extra)[0]);
    }
    return {ordinaryPwaPlanValid:true,rejected};
  });
  return {schema:'xtend.rmtx.target-authoring-policy-acceptance.v1',apiVersion:'1.0.0',node:process.version,passed:true,names,cases:results,acceptedForRelease:false};
}
function validateAuthoringPolicyReport(report,node=process.version){
  const errors=[];
  try{
    assert.equal(report.schema,'xtend.rmtx.target-authoring-policy-acceptance.v1');assert.equal(report.apiVersion,'1.0.0');assert.equal(report.node,node);
    assert.equal(report.passed,true);assert.equal(report.acceptedForRelease,false);assert.deepEqual(report.names,CASE_IDS);
    assert.deepEqual(report.cases.map(row=>row.id),CASE_IDS);assert.ok(report.cases.every(row=>row.passed===true));
    const byId=new Map(report.cases.map(row=>[row.id,row.details]));
    const diagnostics=value=>assert.ok(Array.isArray(value)&&value.length>0&&value.every(code=>typeof code==='string'&&code.startsWith('rmtx.')));
    const lane=byId.get('lane-invalid-retained-source6');assert.equal(lane.retainedSource,6);diagnostics(lane.retained);diagnostics(lane.unknown);
    const layout=byId.get('no-implicit-layout-guarantee');diagnostics(layout.diagnostics);assert.equal(layout.unsupportedRequest,'Lane.reserveHeight');
    const timeout=byId.get('timeout-no-retry-ui');diagnostics(timeout.diagnostics);assert.equal(timeout.unsupportedRequest,'ErrorFallback');assert.equal(timeout.implicitRetry,false);
    const frameworks=byId.get('extra-framework-denied');assert.equal(frameworks.componentInterface,'xtend.xtensions.component-interface.v1');assert.deepEqual(frameworks.rejected,['angular','vanilla','openui5']);
    const slots=byId.get('cross-owner-slot-denied');assert.deepEqual(slots.rejected,['children','slots']);assert.equal(slots.ownership,'provider-owned');
    const isolation=byId.get('isolated-host-denied');assert.equal(isolation.rejectedRequest,'isolation');assert.equal(isolation.providerTrust,'trusted');assert.equal(isolation.sandboxClaim,false);
    const requests=byId.get('portable-rmtx-node-php-denied').requests;
    assert.deepEqual(requests,['node','php'].flatMap(target=>['view.rmtx','entry.rmt'].map(entry=>({target,entry,sourceModuleExecuted:false,outputProduced:false}))));
    const combinations=byId.get('arbitrary-platform-combinations-denied');assert.equal(combinations.ordinaryPwaPlanValid,true);assert.deepEqual(combinations.rejected,['pwa','services']);
  }catch(error){errors.push('Complete actual authoring/exclusion observations required: '+error.message);}
  return {valid:errors.length===0,errors};
}
module.exports={CASE_IDS,runAuthoringPolicies,validateAuthoringPolicyReport};
