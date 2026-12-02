'use strict';
const assert=require('node:assert/strict');
const LANES=Object.freeze(['user-blocking','visible','transition','idle','background','diagnostics']);
const GROUPS=Object.freeze([
  Object.freeze({id:'auxiliary:source7-lanes',mode:'csr',sourceProfile:7,projectMode:'standalone',nativeOnly:true,policy:'lanes',caseId:'lane-forwarding'}),
  Object.freeze({id:'auxiliary:source3-nested-ssr',mode:'node-ssr-sync',sourceProfile:3,projectMode:'standalone',nativeOnly:false,policy:'nested',caseId:'ssr-typed-nested-keys'}),
  Object.freeze({id:'auxiliary:source8-nested-ssr',mode:'node-ssr-sync',sourceProfile:8,projectMode:'standalone',nativeOnly:false,policy:'nested',caseId:'ssr-typed-nested-keys'}),
  Object.freeze({id:'auxiliary:source8-lanes',mode:'csr',sourceProfile:8,projectMode:'standalone',nativeOnly:true,policy:'lanes',caseId:'lane-forwarding'}),
  Object.freeze({id:'auxiliary:source8-owned-io',mode:'csr',sourceProfile:8,projectMode:'standalone',nativeOnly:true,policy:'owned-io',caseId:'native-owned-io'}),
  ...require('./provider-negative.cjs').names.map(providerCase=>Object.freeze({id:'auxiliary:'+providerCase,mode:'node-ssr-sync',sourceProfile:8,projectMode:'standalone',nativeOnly:false,policy:'provider-negative',framework:providerCase.startsWith('react-')?'react':'vue',providerCase,caseId:'ssr-async-streaming-denied'}))
]);
function inspectAuxiliaryResult(report,{node=process.version,parentRunId}={}){
  const errors=[];
  if(!report||report.schema!=='xtend.rmtx.target-auxiliary-acceptance.v1'||report.apiVersion!=='1.0.0'||report.node!==node||report.parentRunId!==parentRunId||report.passed!==true||report.acceptedForRelease!==false)
    return {valid:false,errors:['Actual auxiliary acceptance v1 with matching runtime/run required.']};
  const group=GROUPS.find(row=>row.id===report.group?.id);
  if(!group||Object.entries(group).some(([key,value])=>report.group[key]!==value))errors.push('Auxiliary group differs.');
  if(group?.policy==='provider-negative'){
    errors.push(...require('./provider-negative.cjs').validateProviderNegative(report.worker,group,{node,parentRunId}).errors);
    return {valid:errors.length===0,errors};
  }
  if(group){
    const build=require('./contract.cjs').validateBuildEvidence(report.worker,group,{node,parentRunId});
    errors.push(...build.errors);
  }
  if(group?.policy==='lanes'){
    const generic=require('./contract.cjs').validateWorkerResult(report.worker,group,{node,parentRunId});errors.push(...generic.errors);
    for(const proof of report.lanes||[]){
      const actual=report.worker.cases?.exercise?.fabricFibers?.filter(row=>row.lane===proof.lane&&row.id===proof.sourceFiberId&&typeof row.id==='string'&&(row.id.includes('/'+proof.surface+'/')||row.id.endsWith('/'+proof.surface+'.mount'))&&row.metadata?.schedulerJobId===proof.kernelJobId);
      if(!actual?.length)errors.push('Auxiliary lane has no matching actual completed Fiber.');
    }
    if(JSON.stringify(report.lanes?.map(row=>row.lane).sort())!==JSON.stringify([...LANES].sort())||report.lanes.some(row=>row.completed!==true||!row.kernelJobId||row.surface!=='lane-'+row.lane))
      errors.push('All six explicit native lifecycle lanes require their own actual Kernel/Fabric completion.');
  }else if(group?.policy==='owned-io'){
    try{require('./io-fixture.cjs').assertIOResult(report.worker.cases.exercise);}catch(error){errors.push('Actual Source8 production I/O effects differ: '+error.message);}
    if(JSON.stringify(report.productionProof)!==JSON.stringify(report.worker.cases.exercise))errors.push('Production I/O proof must match the actual bounded worker result.');
  }else if(group){
    for(const scenario of ['resume','replay-string-product','replay-number-product','reorder','renew','presence','empty','wrong-parent','invalid-batch','cancel']){
      if(!Object.hasOwn(report.worker.cases||{},scenario))errors.push('Missing scoped scenario: '+scenario);
    }
    for(const [scenario,result]of Object.entries(report.worker.cases||{})){
      try{require('./nested-fixtures.cjs').assertNestedResult(group.sourceProfile,scenario,result,report.worker.cases.resume);}catch(error){errors.push('Actual nested '+scenario+' effects differ: '+error.message);}
    }
    if(report.worker.server?.wireVersion!==3||report.worker.server.hosts!==6||report.worker.server.peerLoads!==2||report.worker.server.fabricCompleted!==true)errors.push('Actual wire3 server execution for all six scoped hosts is required.');
    if(report.nested?.levels!==2||report.nested.typedKeyReplay!==true||report.nested.reordering!==true||report.nested.reincarnation!==true
      ||report.nested.presenceToggled!==true||report.nested.emptyRestored!==true||report.nested.staleOwnerFenced!==true||report.nested.batchAtomic!==true)errors.push('Nested type-preserving replay/identity/atomicity proof missing.');
  }
  return {valid:errors.length===0,errors};
}
async function runAuxiliary(spec){
  const group=GROUPS.find(row=>row.id===spec.group.id);
  assert.ok(group);assert.deepEqual(spec.group,group);
  const worker=group.policy==='provider-negative'?await require('./provider-negative.cjs').runProviderNegative(spec):await require('./worker.cjs').runWorker(spec);
  let proof={};
  if(group.policy==='lanes'){
    const fibers=worker.cases.exercise.fabricFibers;
    proof.lanes=LANES.map(lane=>{
      const surface='lane-'+lane;
      const fiber=fibers.find(row=>row.lane===lane&&typeof row.id==='string'&&(row.id.includes('/'+surface+'/')||row.id.endsWith('/'+surface+'.mount')));
      assert.ok(fiber,'No actual '+lane+' native lifecycle Fiber for '+surface+': '+JSON.stringify(fibers));
      assert.ok(fiber.metadata?.schedulerJobId,'Native lane was not admitted by the actual Kernel.');
      return {lane,surface,sourceFiberId:fiber.id,kernelJobId:fiber.metadata.schedulerJobId,completed:true};
    });
  }else if(group.policy==='owned-io'){
    proof.productionProof=worker.cases.exercise;
  }else if(group.policy==='provider-negative'){
    proof.rejectedProfile=group.providerCase;
  }else{
    proof.nested={levels:2,typedKeyReplay:true,presenceToggled:worker.cases.presence.renewed,emptyRestored:worker.cases.empty.emptyRestored,reordering:worker.cases.reorder.reordered,reincarnation:worker.cases.renew.renewed,
      staleOwnerFenced:worker.cases.renew.staleScopedOwnerFenced,batchAtomic:worker.cases['invalid-batch'].commits===worker.cases.resume.baselineCommits};
  }
  const report={schema:'xtend.rmtx.target-auxiliary-acceptance.v1',apiVersion:'1.0.0',node:process.version,parentRunId:spec.parentRunId,
    group,passed:true,worker,...proof,acceptedForRelease:false};
  const checked=validateAuxiliaryResult(report,{node:process.version,parentRunId:spec.parentRunId});
  assert.equal(checked.valid,true,JSON.stringify(checked.errors));
  return report;
}
function validateAuxiliaryResult(report,options={}){try{return inspectAuxiliaryResult(report,options);}catch(error){return {valid:false,errors:['Malformed actual auxiliary evidence: '+error.message]};}}
module.exports={GROUPS,LANES,runAuxiliary,validateAuxiliaryResult};
