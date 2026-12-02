'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const fixtureApi=require('../../development/rmtx-a06/release-acceptance/targets-runtime/fixtures.cjs');
const maraca=require('../../xtend-maraca'),project=require('../../tools/rmt-language/rmt-project');
const parent=path.join(fixtureApi.rootDir,'.xtend-test-results');
fs.mkdirSync(parent,{recursive:true});
async function withFixture(sourceProfile,projectMode,callback){
  const directory=fs.mkdtempSync(path.join(parent,'a0664-project-native-'));
  try{const fixture=fixtureApi.writeFixture(path.join(directory,'source'),sourceProfile,{nativeOnly:false,projectMode});
    const input=await fixtureApi.createInput(fixture,path.join(directory,'output'));return await callback({directory,fixture,input});
  }finally{fs.rmSync(directory,{recursive:true,force:true});}
}
for(const sourceProfile of [1,2,3])for(const projectMode of ['project-rmtx-entry','project-classic-entry-effective-rmtx']){
  test('actual native project plan retains Source'+sourceProfile+' and scoped sidecars for '+projectMode,async()=>withFixture(sourceProfile,projectMode,({input})=>{
    const result=maraca.createMaracaProjectBuildPlan(input,{rootDir:fixtureApi.rootDir});
    assert.equal(result.ok,true,JSON.stringify(result.diagnostics));assert.equal(result.plan.rmt.compilerSchema,'xtend.rmtx.compile-result.v'+sourceProfile);
    assert.equal(result.project.order.length,2);assert.deepEqual(result.project.effectiveSourceProfile,{syntax:'rmtx',version:sourceProfile+'.0.0'});
    assert.equal(result.project.sourceSyntax,projectMode==='project-rmtx-entry'?'rmtx':'rmt-vnext');
    assert.equal(result.plan.xtensionComposition.hosts.length,2);
  }));
}
test('a callback returning genuine Source3 project metadata cannot replace standalone declarations',async()=>withFixture(3,'project-rmtx-entry',({input,fixture})=>{
  const linked=project.compileRmtProjectSource({filePath:fixture.entry},{rootDir:fixtureApi.rootDir,rmtxSyntaxVersion:'3.0.0',xtensionBindings:input.xtensionBindings});
  assert.equal(linked.ok,true,JSON.stringify(linked.diagnostics));
  const standalone={...input};delete standalone.rmtxSyntaxVersion;
  const result=maraca.createMaracaBuildPlan(standalone,{rootDir:fixtureApi.rootDir,compileSource:()=>linked});
  assert.equal(result.ok,false);
  assert.ok(result.diagnostics.some(row=>row.code==='rmtx.operator.unknown'&&/Import/u.test(row.message)),JSON.stringify(result.diagnostics));
}));
test('authenticated native project plan rejects Source3 Import inside Surface at its original range',async()=>withFixture(3,'project-rmtx-entry',({input,fixture})=>{
  const original=fs.readFileSync(fixture.entry,'utf8'),needle='<RMT.Import path="./shared.rmt"/>';
  const invalid=original.replace('<RMT.Lane name="visible">',needle+'<RMT.Lane name="visible">');fs.writeFileSync(fixture.entry,invalid);
  const result=maraca.createMaracaProjectBuildPlan(input,{rootDir:fixtureApi.rootDir});assert.equal(result.ok,false);
  const range=result.diagnostics.find(row=>/Import/u.test(row.message))?.range;assert.ok(range,JSON.stringify(result.diagnostics));
  const at=invalid.indexOf(needle,invalid.indexOf(needle)+needle.length);assert.equal(range.startOffset,at+5);
}));
