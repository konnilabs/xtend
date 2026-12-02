'use strict';
// These are deliberately synthetic contract fixtures, never runtime evidence.
// Only runtime-test.cjs can produce the separately executed release raw.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const contract=require('../../development/rmtx-a06/release-acceptance/targets-runtime/contract.cjs');
const auxiliary=require('../../development/rmtx-a06/release-acceptance/targets-runtime/auxiliary.cjs');
const nested=require('../../development/rmtx-a06/release-acceptance/targets-runtime/nested-fixtures.cjs');
const root=path.resolve(__dirname,'../..'),clone=value=>structuredClone(value),sha='a'.repeat(64),run='unit-fixture';
function nativeWorker(group=contract.expectedGroups(root).find(row=>row.mode==='csr'&&row.sourceProfile===5&&row.nativeOnly&&row.projectMode==='standalone')){
  const integrity=Object.fromEntries(['entry','transitive'].map(target=>[target,{mutatedFile:target+'.mjs',requested:true,byteMismatchRejected:true,executed:false,modelBoots:0}]));
  return {schema:'xtend.rmtx.target-worker-result.v1',apiVersion:'1.0.0',node:process.version,browser:'unit-fixture-browser',parentRunId:run,group:clone(group),passed:true,acceptedForRelease:false,
    compilerSchema:'xtend.rmtx.compile-result.v'+group.sourceProfile,sourceHash:sha,project:null,fixtureFiles:{'entry.rmtx':sha},
    files:[{fileName:'entry.mjs',bytes:1,sha256:sha}],emittedFiles:['entry.mjs','xtend.maraca.report.json','xtend.maraca.size.json'].map(fileName=>({fileName,bytes:1,sha256:sha})),deliveredFiles:['entry.mjs','bootstrap.mjs','index.html','fixture.json'].map(fileName=>({fileName,bytes:1,sha256:sha})),
    budgets:{frameworkBytes:1,componentRuntimeBytes:0,nativeViewBytes:1,withinBudget:true},delivery:{kind:'pinned-native-http',csp:true,allModulesPinned:true,integrity},
    cases:{exercise:{staleNativeEventAttempted:true,kernelFallbacks:0,realFabricCompleted:true,disposedCommandRejected:true,disposedStateUnchanged:true,disposedFabricUnchanged:true,remainingFrameworkRoots:0,authorLayoutPreserved:true,loads:0,native:{controlledText:true,controlledProperty:true,declaredEvent:true},selectorProjected:group.sourceProfile>=2?true:null,lifecycle:group.sourceProfile>=6?{retired:true,renewed:true,staleEventFenced:true}:null},
      'csr-adopt':{error:'Denied fixture',loads:0,commits:0,unchanged:true}}};
}
test('target matrix retains all 120 rows, 72 actual build groups and every Source1–8/project mode',()=>{
  const rows=contract.expectedRows(root),groups=contract.expectedGroups(root);assert.equal(rows.length,120);assert.equal(groups.length,72);
  assert.equal(new Set(rows.map(row=>row.id)).size,120);
  for(let source=1;source<=8;source++)for(const mode of ['csr','node-ssr-sync'])for(const projectMode of ['standalone','project-rmtx-entry','project-classic-entry-effective-rmtx']){
    const selected=rows.filter(row=>row.sourceProfile===source&&row.mode===mode&&row.projectMode===projectMode);
    assert.deepEqual(selected.map(row=>row.framework).sort(),source<5?['react','vue']:['native','react','vue']);
  }
  assert.deepEqual(new Set(groups.flatMap(group=>group.rows)),new Set(rows.map(row=>row.id)));
});
test('all 53 case bindings name exact executing row effects or actual policy/scenario witnesses',()=>{
  const bindings=contract.requiredCaseBindings(root);assert.equal(bindings.length,53);assert.equal(new Set(bindings.map(row=>row.id)).size,53);
  const rows=new Map(contract.expectedRows(root).map(row=>[row.id,row]));
  for(const binding of bindings){assert(binding.witnesses.length);for(const witness of binding.witnesses){
    assert(['rows','authoring','auxiliary','external'].includes(witness.kind));
    if(witness.kind==='rows'){assert(witness.ids.length);for(const id of witness.ids){assert(rows.has(id));assert(witness.checks.every(check=>contract.requiredChecks(rows.get(id)).includes(check)));}}
    if(witness.kind==='auxiliary'){assert(witness.ids.length);for(const id of witness.ids)assert(auxiliary.GROUPS.some(group=>group.id===id),'A concrete executing auxiliary case is required.');}
    if(witness.kind==='external'){assert.equal(witness.suite,'xtensions-runtime-browser');assert(witness.artifact.endsWith('.json'));assert(witness.names.length);}
  }}
  assert.deepEqual(bindings.find(row=>row.id==='ssr-typed-nested-keys').witnesses[0].ids,['auxiliary:source3-nested-ssr','auxiliary:source8-nested-ssr']);
});
test('worker proof requires actual negative byte delivery, unchanged budgets and Model/native/disposal effects',()=>{
  const build=nativeWorker(),group=build.group,options={node:process.version,parentRunId:run};
  assert.equal(contract.validateWorkerResult(build,group,options).valid,true);
  const reordered=clone(build);reordered.deliveredFiles=reordered.deliveredFiles.map(({fileName,bytes,sha256})=>({sha256,fileName,bytes}));
  assert.equal(contract.validateWorkerResult(reordered,group,options).valid,true,'JSON field order cannot change captured byte identity.');
  const authored=clone(build),document={fileName:'index.html',bytes:1,sha256:sha};
  authored.files.push(document);authored.emittedFiles.push(clone(document));
  authored.deliveredFiles.find(row=>row.fileName==='index.html').sha256='b'.repeat(64);
  assert.equal(contract.validateWorkerResult(authored,group,options).valid,true,'The explicitly authored delivery document keeps its own hash and exactly one inventory row.');
  for(const mutate of [value=>{value.cases.exercise.native.declaredEvent=false},value=>{value.cases.exercise.disposedStateUnchanged=false},value=>{value.cases.exercise.authorLayoutPreserved=false},value=>{value.cases['csr-adopt'].commits=1},
    value=>{value.delivery.integrity.entry.requested=false},value=>{value.delivery.integrity.entry.modelBoots=1},value=>{value.delivery.integrity.transitive.executed=true},value=>{value.delivery.kind='inspected-files'},value=>{value.budgets.frameworkBytes=2200001},
    value=>{value.files=[]},value=>{value.deliveredFiles[0].fileName='../outside.mjs'},value=>{value.deliveredFiles=value.deliveredFiles.filter(row=>row.fileName!=='fixture.json')},value=>{value.deliveredFiles=value.deliveredFiles.filter(row=>row.fileName!=='bootstrap.mjs')},value=>{value.deliveredFiles[0].sha256='b'.repeat(64)},value=>{value.compilerSchema='xtend.rmtx.compile-result.v8'},value=>{value.parentRunId='old-run'},value=>{value.project={identity:sha}},value=>{value.group.sourceProfile=8}]){
    const invalid=clone(build);mutate(invalid);assert.equal(contract.validateWorkerResult(invalid,group,options).valid,false);
  }
});
test('all six lane summaries must bind to their own completed actual Kernel/Fabric records',()=>{
  const group=auxiliary.GROUPS.find(row=>row.policy==='lanes'),worker=nativeWorker(group);
  worker.cases.exercise.fabricFibers=auxiliary.LANES.map(lane=>({id:'fiber:a0664/lane-'+lane+'/mount',lane,metadata:{schedulerJobId:'job-'+lane}}));
  const proof={schema:'xtend.rmtx.target-auxiliary-acceptance.v1',apiVersion:'1.0.0',node:process.version,parentRunId:run,group,worker,passed:true,acceptedForRelease:false,
    lanes:auxiliary.LANES.map(lane=>({lane,surface:'lane-'+lane,sourceFiberId:'fiber:a0664/lane-'+lane+'/mount',kernelJobId:'job-'+lane,completed:true}))};
  assert.equal(auxiliary.validateAuxiliaryResult(proof,{node:process.version,parentRunId:run}).valid,true);
  for(const mutate of [value=>value.lanes.pop(),value=>value.worker.cases.exercise.fabricFibers.pop(),value=>{value.lanes[0].surface='foreign'},value=>{value.lanes[0].completed=false},value=>{value.lanes[0].kernelJobId='foreign-job'}]){
    const invalid=clone(proof);mutate(invalid);assert.equal(auxiliary.validateAuxiliaryResult(invalid,{node:process.version,parentRunId:run}).valid,false);
  }
});
test('new wire3 nested replay proves both child and parent key types on separate Source3 and Source8 paths',()=>{
  for(const source of [3,8])for(const [scenario,keys,kind,value]of [['replay-string-product',source===3?['g','1']:[1,'1'],'reviews','rating'],['replay-number-product',source===3?['h',1]:['1',1],'image','back']]){
    const result={disposedCommandRejected:true,disposedStateUnchanged:true,loads:2,preserved:true,expectedKeys:keys,capture:{groupId:keys[0],productId:keys[1],kind,value},
      report:{schema:'xtend.maraca.xtension-ssr-report.v3',status:'resumed',phases:['verified','restored','adopted','replayed'],replayedIntents:1}};
    assert.doesNotThrow(()=>nested.assertNestedResult(source,scenario,result));
    const invalid=clone(result);invalid.capture.productId=typeof keys[1]==='number'?String(keys[1]):Number(keys[1]);
    assert.throws(()=>nested.assertNestedResult(source,scenario,invalid));
  }
});
test('nested owner renewal requires exact initial, retired and fresh framework admission stages',()=>{
 for(const source of [3,8])for(const scenario of ['renew','presence','empty']){
  const empty=scenario==='empty',count=empty?6:2,preserved=6-count,loads=empty?4:2;
  const result={disposedCommandRejected:true,disposedStateUnchanged:true,loads,renewed:true,emptyRestored:true,staleScopedOwnerFenced:true,
   report:{schema:'xtend.maraca.xtension-ssr-report.v3',status:'resumed',phases:['verified','restored','adopted','replayed'],replayedIntents:0},
   lifecycle:{schema:'xtend.rmtx.target-nested-lifecycle-proof.v1',apiVersion:'1.0.0',initial:{loads:2,loadFrameworks:['vue','react'],selects:6},
    retired:{loads:2,loadFrameworks:['vue','react'],selects:preserved,retired:count,preserved},
    restored:{loads,loadFrameworks:empty?['vue','react','react','vue']:['vue','react'],selects:6,fresh:count,preserved}}};
  assert.doesNotThrow(()=>nested.assertNestedResult(source,scenario,result));
  for(const mutate of [value=>{value.loads=9},value=>{value.lifecycle.initial.loads=4},value=>{value.lifecycle.retired.loads=3},value=>{value.lifecycle.restored.loadFrameworks.push('react')},value=>{value.lifecycle.restored.fresh=0},value=>{value.lifecycle.restored.preserved=-1},value=>{value.staleScopedOwnerFenced=false}]){
   const invalid=clone(result);mutate(invalid);assert.throws(()=>nested.assertNestedResult(source,scenario,invalid));
  }
 }
});
test('partial, malformed, older or claimed-only reports cannot qualify full target acceptance',()=>{
  for(const report of [null,{},[],{schema:contract.REPORT_SCHEMA,apiVersion:'1.0.0',passed:true,complete:false,acceptedForRelease:false},{schema:contract.REPORT_SCHEMA,apiVersion:'1.0.0',passed:true,complete:true,acceptedForRelease:false,rows:[null]}]){
    assert.equal(contract.validateTargetReport(report,{rootDir:root}).valid,false);
    const witnesses=contract.validateRequiredCaseWitnesses(report,{status:'passed',complete:true},{rootDir:root});assert.equal(witnesses.valid,false);assert.notEqual(witnesses.verifiedCases.length,53);
  }
});

test('malformed auxiliary JSON cannot create witness authority',()=>{
  for(const raw of [undefined,null,{},[],{schema:'xtend.rmtx.target-auxiliary-acceptance.v1',apiVersion:'1.0.0',node:process.version,parentRunId:run,passed:true,acceptedForRelease:false,group:auxiliary.GROUPS[0]}])assert.equal(auxiliary.validateAuxiliaryResult(raw,{node:process.version,parentRunId:run}).valid,false);
  const value=contract.validateRequiredCaseWitnesses({schema:contract.REPORT_SCHEMA,apiVersion:'1.0.0',passed:true,complete:false,acceptedForRelease:false},{schema:'xtend.test.execution-report.v1',status:'passed',complete:true,results:[{id:'xtensions-runtime-browser',result:{status:'passed',skipCount:1}}]},{rootDir:root});
  assert.equal(value.valid,false);assert.deepEqual(value.verifiedCases,[]);
});
