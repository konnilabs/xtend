'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {createRequire}=require('node:module');
const contract=require('./contract.cjs');
const {rootDir}=require('./fixtures.cjs');

function parseArgs(args){
  const result={};
  for(let index=0;index<args.length;index++){
    const flag=args[index];
    if(!['--output','--only','--worker'].includes(flag)||Object.hasOwn(result,flag))throw Error('Usage: runtime-test.cjs --output <report.json> [--only <build-group-id>]');
    const value=args[++index];if(!value||value.startsWith('--'))throw Error(flag+' requires a value.');
    result[flag]=value;
  }
  if(result['--worker']&&result['--only'])throw Error('Worker execution cannot select a different group.');
  return result;
}
function rowFromBuild(row,build){
  // Each label is appended only after the worker has asserted its actual
  // corresponding Model/DOM/Kernel/browser effect. The closed validator also
  // checks the complete raw worker proof, not just these summary strings.
  return {...row,buildId:build.group.id,passed:true,checks:contract.requiredChecks(row)};
}
async function run({output,only,peerRoot=process.env.XTENSIONS_TEST_PEERS,executablePath=process.env.CHROME_BIN}={}){
  if(!peerRoot||!executablePath)throw Error('Target acceptance requires actual isolated peers and Chromium; no skip.');
  peerRoot=path.resolve(peerRoot);executablePath=path.resolve(executablePath);
  const peers=createRequire(path.join(peerRoot,'package.json'));
  const allRows=contract.expectedRows(rootDir),allGroups=contract.expectedGroups(rootDir);
  assert.equal(allRows.length,120);assert.equal(allGroups.length,72);
  const auxiliaryApi=require('./auxiliary.cjs');
  const groups=only?allGroups.filter(group=>group.id===only||group.rows.includes(only)):allGroups;
  const auxiliaryGroups=only?auxiliaryApi.GROUPS.filter(group=>group.id===only):auxiliaryApi.GROUPS;
  const runAuthoring=!only||only==='authoring';
  if(!groups.length&&!auxiliaryGroups.length&&!runAuthoring)throw Error('Unknown selected build group: '+only);
  const runId=crypto.randomUUID(),sources=contract.sourcePins(rootDir);
  const resultRoot=path.join(rootDir,'.xtend-test-results');fs.mkdirSync(resultRoot,{recursive:true});
  const temporary=fs.mkdtempSync(path.join(resultRoot,'a0664-targets-'));
  const providerRoot=auxiliaryGroups.some(group=>group.policy==='provider-negative')?path.join(rootDir,'development/rmtx-a06/release-acceptance','provider-fixture-'+runId):null;
  if(providerRoot)fs.mkdirSync(providerRoot);
  const builds=[],auxiliary=[];let authoring=null,completed=false;
  if(output)fs.rmSync(path.resolve(output),{force:true});
  try{
    if(runAuthoring){
      console.log('A06.6.4 actual authoring/exclusion policies');
      authoring=await require('./authoring-policy.cjs').runAuthoringPolicies(temporary);
    }
    const selections=[...groups,...auxiliaryGroups];
    for(const [index,group]of selections.entries()){
      const workerSpec={schema:'xtend.rmtx.target-worker-options.v1',parentRunId:runId,group,temporary,peerRoot,executablePath,providerRoot,failureOutput:output?path.resolve(output)+'.failure.json':null};
      const specFile=path.join(temporary,'worker-'+index+'.json'),reportFile=path.join(temporary,'worker-'+index+'.result.json');
      fs.writeFileSync(specFile,JSON.stringify(workerSpec)+'\n');
      fs.rmSync(reportFile,{force:true});
      console.log('A06.6.4 '+(index+1)+'/'+selections.length+' '+group.id);
      const execution=spawnSync(process.execPath,['--max-old-space-size=1024',__filename,'--worker',specFile,'--output',reportFile],
        {cwd:rootDir,env:{...process.env,XTENSIONS_TEST_PEERS:peerRoot,CHROME_BIN:executablePath},encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
      assert.equal(execution.error,undefined,execution.error?.stack||'Worker failed.');
      assert.equal(execution.status,0,(execution.stderr||execution.stdout||'').slice(-30000));
      const build=JSON.parse(fs.readFileSync(reportFile,'utf8'));
      const validation=group.policy?auxiliaryApi.validateAuxiliaryResult(build,{node:process.version,parentRunId:runId})
        :contract.validateWorkerResult(build,group,{node:process.version,parentRunId:runId});
      assert.equal(validation.valid,true,JSON.stringify(validation.errors));
      (group.policy?auxiliary:builds).push(build);
    }
    assert.deepEqual(contract.sourcePins(rootDir),sources,'Target or productive source bytes changed during actual acceptance.');
    const rows=allRows.filter(row=>builds.some(build=>build.group.rows.includes(row.id))).map(row=>rowFromBuild(row,builds.find(build=>build.group.rows.includes(row.id))));
    const browser=builds[0]?.browser||auxiliary[0]?.worker.browser||null;
    assert.ok(builds.every(build=>build.browser===browser));
    assert.ok(auxiliary.every(proof=>proof.group.policy==='provider-negative'?proof.worker.browser===null:proof.worker.browser===browser));
    const complete=!only&&groups.length===allGroups.length&&auxiliary.length===auxiliaryApi.GROUPS.length&&!!authoring;
    const report={schema:contract.REPORT_SCHEMA,apiVersion:contract.API_VERSION,runId,node:process.version,browser,
      toolchain:Object.fromEntries(['typescript','rollup','esbuild','terser','jsdom','playwright','react','react-dom','vue'].map(name=>[name,
        ['jsdom','playwright','react','react-dom','vue'].includes(name)?peers(name+'/package.json').version:require(name+'/package.json').version])),
      passed:true,complete,scope:{selectedCombinations:rows.length,independentBuilds:builds.length,auxiliaryBuilds:auxiliary.length,totalProductionBuilds:builds.length+auxiliary.length,sourceProfiles:new Set(rows.map(row=>row.sourceProfile)).size,projectModes:new Set(rows.map(row=>row.projectMode)).size},
      sourcePins:sources,builds,rows,authoring,auxiliary,requiredCaseBindings:contract.requiredCaseBindings(rootDir),acceptedForRelease:false};
    const raw=JSON.parse(JSON.stringify(report));
    if(complete){
      const validation=contract.validateTargetReport(raw,{rootDir,node:process.version});
      assert.equal(validation.valid,true,JSON.stringify(validation.errors));
    }
    if(output)fs.writeFileSync(path.resolve(output),JSON.stringify(raw,null,2)+'\n');
    console.log(JSON.stringify({schema:raw.schema,passed:true,complete,rows:rows.length,builds:builds.length,node:raw.node,browser}));
    completed=true;
    return raw;
  }finally{
    // Retain actual failed workers, specs and emitted modules for diagnosis.
    // A failed attempt never produces a successful acceptance report.
    if(completed)fs.rmSync(temporary,{recursive:true,force:true});
    else console.error('Failed target acceptance work retained at '+temporary);
    if(providerRoot)fs.rmSync(providerRoot,{recursive:true,force:true});
  }
}
async function main(args=process.argv.slice(2)){
  const options=parseArgs(args);
  if(options['--worker']){
    if(!options['--output'])throw Error('A bounded worker requires its new output path.');
    const spec=JSON.parse(fs.readFileSync(path.resolve(options['--worker']),'utf8'));
    const result=spec.group.policy?await require('./auxiliary.cjs').runAuxiliary(spec):await require('./worker.cjs').runWorker(spec);
    fs.writeFileSync(path.resolve(options['--output']),JSON.stringify(result,null,2)+'\n');
  }else await run({output:options['--output'],only:options['--only']});
}
if(require.main===module)main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run,parseArgs,rowFromBuild,main};
