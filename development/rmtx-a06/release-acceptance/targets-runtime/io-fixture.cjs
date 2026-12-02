'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const fixtures=require('./fixtures.cjs');
const sourceFile='development/rmtx-a06/native-component-catalog/acceptance/io-source8.rmtx';
const bootstrapFile='../../native-component-catalog/acceptance/io-source8-bootstrap.mjs';
async function createIOFixture(directory,outputDir){
  fs.mkdirSync(directory,{recursive:true});
  const source=fs.readFileSync(path.join(fixtures.rootDir,sourceFile),'utf8'),entry=path.join(directory,'entry.rmtx');fs.writeFileSync(entry,source);
  const fixture={entry,authoring:entry,sourceProfile:8,projectMode:'standalone',nativeOnly:true,files:{'entry.rmtx':fixtures.hash(source)}};
  return {fixture,input:await fixtures.createInput(fixture,outputDir),bootstrapFile,scenarios:['exercise'],client:{},
    bootstrapSuffix:"\nwindow.targetReady=window.nativeOwnedIOReady===true;window.targetBootstrapFailure=window.nativeOwnedIOBootstrapFailure;window.runTargetScenario=async scenario=>{if(scenario!=='exercise')throw Error('Unknown production I/O scenario.');window.__targetBootCalls=(window.__targetBootCalls||0)+1;return window.runNativeOwnedIO();};\n",
    assertResult:(_scenario,result)=>assertIOResult(result)};
}
function assertIOResult(result){
  assert.equal(result.schema,'xtend.rmtx.native-owned-io-production-proof.v1');assert.equal(result.apiVersion,'1.0.0');
  for(const key of ['onWhenFalseNoAuthority','reducerOnlyNoCompletion','actualNavigationAndModelCompletion','disposeFencesLateIO','kernelFabric'])assert.equal(result[key],true,key);
  assert.deepEqual(result.hostCalls,['/owned-completed']);assert.equal(result.origins.length,2);
  const first=result.origins[0],last=result.origins[1];
  assert.equal(first.event,'before-navigate');assert.equal(first.ref,'navigate');assert.equal(first.owner.documentId,'a066.native.io');
  assert.equal(last.event,'before-navigate');assert.equal(last.ref,'cancel');assert.equal(last.owner.documentId,'a066.native.io');
  assert.ok(first.id&&last.id&&first.id!==last.id);assert.deepEqual(first.keys,[]);assert.deepEqual(last.keys,[]);
}
module.exports={sourceFile,bootstrapFile,createIOFixture,assertIOResult};
