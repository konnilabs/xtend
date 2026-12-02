'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const API_VERSION='1.0.0';
const REPORT_SCHEMA='xtend.rmtx.target-runtime-acceptance.v1';
const ROOT=path.resolve(__dirname,'../../../..');
const MATRIX='development/rmtx-a06/release-acceptance/targets.v1.json';
const SOURCE_FILES=Object.freeze([
  MATRIX,
  'development/rmtx-a06/release-acceptance/targets-runtime/fixtures.cjs',
  'development/rmtx-a06/release-acceptance/targets-runtime/bootstrap.mjs',
  'development/rmtx-a06/release-acceptance/targets-runtime/worker.cjs',
  'development/rmtx-a06/release-acceptance/targets-runtime/contract.cjs',
  'tests/release/rmtx-target-contracts.test.cjs',
  'development/rmtx-a06/release-acceptance/targets-runtime/runtime-test.cjs',
  'development/rmtx-a06/release-acceptance/targets-runtime/authoring-policy.cjs',
  'development/rmtx-a06/release-acceptance/targets-runtime/auxiliary.cjs',
  'development/rmtx-a06/release-acceptance/targets-runtime/nested-fixtures.cjs',
  'development/rmtx-a06/release-acceptance/targets-runtime/nested-bootstrap.mjs',
  'development/rmtx-a06/release-acceptance/targets-runtime/case-bindings.cjs',
  'development/rmtx-a06/release-acceptance/targets-runtime/io-fixture.cjs',
  'development/rmtx-a06/release-acceptance/targets-runtime/provider-negative.cjs',
  'development/rmtx-a06/native-component-catalog/acceptance/io-source8.rmtx',
  'development/rmtx-a06/native-component-catalog/acceptance/io-source8-bootstrap.mjs',
  'tools/rmt-language/rmt-project.js','tools/rmt-language/rmtx-language-service.js',
  'xtend-maraca/index.js','xtend-maraca/index.d.ts','xtend-maraca/browser-host-adapter.mjs',
  'tests/maraca/native-owned-io-assets.test.cjs','xtend-maraca/project-build.js','xtend-maraca/xtension-ssr.js',
  'tools/xtensions/component-interface-build.js','tests/xtensions/component-interface-order.test.cjs','tools/xtensions/framework-ssr.js',
  'xtend-maraca/xtension-provider-graph.js','xtend-maraca/xtension-composition-contract.mjs',
  'xtend-maraca/xtension-ssr-runtime.mjs','xtend-maraca/browser-composition-runtime.mjs',
  'xtend-maraca/xtension-composition-runtime.mjs','xtend-maraca/plan-runtime.mjs',
  'xtend-maraca/xtension-deployment.js','xtend-maraca/xtension-platform-build.js',
  'components/native-managed.js','tools/rmt-language/rmtx-native-components-v2.json',
  'xtend-maraca/native-owned-io-runtime.mjs','tools/rmt-language/rmtx-compiler.js','tools/rmt-language/rmtx-parser.js',
  'package-lock.json','tests/xtensions/runtime-peers/package-lock.json'
]);
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const hex=value=>typeof value==='string'&&/^[a-f0-9]{64}$/u.test(value);
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
const key=(targetId,sourceProfile,framework,projectMode)=>[targetId,sourceProfile,framework,projectMode].join(':');
function matrix(rootDir=ROOT){return JSON.parse(fs.readFileSync(path.join(rootDir,MATRIX),'utf8'));}
function expectedRows(rootDir=ROOT){
  const m=matrix(rootDir);
  return m.targets.flatMap(target=>target.sourceProfiles.flatMap(sourceProfile=>target.frameworks.flatMap(framework=>target.projectModes.map(projectMode=>({
    id:key(target.id,sourceProfile,framework,projectMode),targetId:target.id,mode:target.mode,sourceProfile,framework,projectMode
  }))))).sort((a,b)=>a.id.localeCompare(b.id));
}
function expectedGroups(rootDir=ROOT){
  const groups=new Map();
  for(const row of expectedRows(rootDir)){
    const nativeOnly=row.framework==='native',id=[row.mode,row.sourceProfile,row.projectMode,nativeOnly?'native':'framework'].join(':');
    if(!groups.has(id))groups.set(id,{id,mode:row.mode,sourceProfile:row.sourceProfile,projectMode:row.projectMode,nativeOnly,rows:[]});
    groups.get(id).rows.push(row.id);
  }
  return [...groups.values()];
}
function sourcePins(rootDir=ROOT){return Object.fromEntries(SOURCE_FILES.map(file=>[file,hash(fs.readFileSync(path.join(rootDir,file)))]));}
function requiredChecks(row){
  return [
    'production-source-profile','actual-project-mode','actual-model-action','kernel-fabric','dispose-fence','entry-byte-integrity','transitive-byte-integrity','author-owned-layout',
    ...(row.framework==='native'?['native-controlled-text','native-controlled-property','native-declared-event']
      :['controlled-props','live-intent','invalid-intent-no-effect','unknown-props-denied','sibling-preserved','owner-generation-fenced']),
    ...(row.sourceProfile>=2?['declared-selector-projection']:[]),
    ...(row.sourceProfile>=6?['native-guard-retirement-reincarnation']:[]),
    ...(row.mode==='csr'?['csr-adoption-denied']:[]),
    ...(row.mode==='node-ssr-sync'?['sync-profile-guards','server-native-internals-not-executed','signed-server-state','ordered-restore-adoption-replay','dom-identity-preserved','invalid-signature-no-effect',
      'signed-project-mismatch-no-effect','trusted-generation-rejected',...(row.framework!=='native'?['overlapping-container-denied']:[]),'old-wire-denied','shell-tamper-denied','cancellation-no-late-work',
      row.framework==='native'?'native-event-replay-denied':'batch-replay-atomic-and-deduplicated']:[])
  ].sort();
}
function exactKeys(value,expected){return record(value)&&JSON.stringify(Object.keys(value).sort())===JSON.stringify([...expected].sort());}
function unique(values){return Array.isArray(values)&&new Set(values).size===values.length;}
function safeFile(value){return typeof value==='string'&&/^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/u.test(value)&&value.split('/').every(x=>x!=='.'&&x!=='..');}

function validateBuildEvidence(build,group,{node=process.version,parentRunId}={}){
  const errors=[],fail=message=>errors.push(message);
  if(!record(build)||build.schema!=='xtend.rmtx.target-worker-result.v1'||build.apiVersion!==API_VERSION||build.passed!==true||build.acceptedForRelease!==false)return {valid:false,errors:['A genuine complete worker-result.v1 is required.']};
  if(build.node!==node||typeof build.browser!=='string'||!build.browser||build.parentRunId!==parentRunId)fail('Worker runtime/run identity differs.');
  if(!exactKeys(build.group,Object.keys(group))||Object.entries(group).some(([k,v])=>k==='rows'?JSON.stringify(build.group[k])!==JSON.stringify(v):build.group[k]!==v))fail('Worker target group differs.');
  if(build.compilerSchema!=='xtend.rmtx.compile-result.v'+group.sourceProfile||!hex(build.sourceHash))fail('Worker source profile/hash differs.');
  if(group.projectMode==='standalone'&&group.mode==='csr'){
    if(build.project!==null)fail('Standalone CSR cannot substitute a project graph.');
  }else{
    const syntax=group.projectMode==='project-classic-entry-effective-rmtx'?'rmt-vnext':'rmtx';
    if(!record(build.project)||build.project.sourceSyntax!==syntax||!hex(build.project.identity)
      ||!unique(build.project.order)||build.project.order.length!==(group.projectMode==='standalone'?1:2))fail('Actual project entry/dependency graph differs.');
  }
  if(!record(build.fixtureFiles)||Object.keys(build.fixtureFiles).length!==(group.projectMode==='standalone'?1:2)||Object.entries(build.fixtureFiles).some(([file,sha])=>!safeFile(file)||!hex(sha)))fail('Actual source fixture inventory differs.');
  for(const field of ['files','emittedFiles','deliveredFiles']){
    if(!Array.isArray(build[field])||!build[field].length||build[field].length>2048||!unique(build[field].map(row=>row.fileName))
      ||build[field].some(row=>!record(row)||!safeFile(row.fileName)||!hex(row.sha256)||!Number.isSafeInteger(row.bytes)||row.bytes<0))fail('Invalid actual '+field+' byte inventory.');
  }
  if(Array.isArray(build.emittedFiles)&&Array.isArray(build.files)){
    const inventory=new Map(build.emittedFiles.map(row=>[row.fileName,row]));
    if(build.emittedFiles.length!==build.files.length+2||!['xtend.maraca.report.json','xtend.maraca.size.json'].every(name=>inventory.has(name))
      ||build.files.some(row=>JSON.stringify(inventory.get(row.fileName))!==JSON.stringify(row)))fail('The full emitted runtime and build/size report inventory is required.');
  }
  if(Array.isArray(build.deliveredFiles)&&Array.isArray(build.files)){
    const delivered=new Map(build.deliveredFiles.map(row=>[row.fileName,row]));
    const expected=[...new Set([...build.files.map(row=>row.fileName),'bootstrap.mjs','index.html','fixture.json',...(!group.nativeOnly?['vendor.mjs']:[])])].sort();
    if(JSON.stringify(build.deliveredFiles.map(row=>row.fileName).sort())!==JSON.stringify(expected)
      ||build.files.some(row=>row.fileName!=='index.html'&&(!delivered.has(row.fileName)||['fileName','bytes','sha256'].some(field=>delivered.get(row.fileName)[field]!==row[field]))))fail('The exact complete HTTP delivery inventory must preserve every emitted runtime hash and include its actual document, bootstrap, fixture and framework peers.');
  }
  const budget=build.budgets;
  if(!record(budget)||budget.withinBudget!==true||!Number.isFinite(budget.frameworkBytes)||budget.frameworkBytes<=0||budget.frameworkBytes>2200000
    ||!Number.isFinite(budget.componentRuntimeBytes)||budget.componentRuntimeBytes<0||budget.componentRuntimeBytes>280000
    ||!Number.isFinite(budget.nativeViewBytes)||budget.nativeViewBytes<0||budget.nativeViewBytes>240000
    ||group.sourceProfile>=5&&budget.nativeViewBytes===0||group.nativeOnly&&budget.componentRuntimeBytes!==0)fail('Actual unchanged production budgets differ.');
  const delivery=build.delivery;
  if(!record(delivery)||delivery.kind!==(group.nativeOnly&&group.mode==='csr'?'pinned-native-http':'sealed-native-esm')||delivery.csp!==true||delivery.allModulesPinned!==true)fail('Actual delivery authority differs.');
  for(const target of ['entry','transitive']){
    const proof=delivery?.integrity?.[target];
    if(!record(proof)||!safeFile(proof.mutatedFile)||proof.requested!==true||proof.byteMismatchRejected!==true||proof.executed!==false||proof.modelBoots!==0)fail('An actual '+target+' integrity rejection is required.');
  }
  return {valid:errors.length===0,errors};
}
function validateWorkerResult(build,group,options={}){
  const base=validateBuildEvidence(build,group,options);
  if(!base.valid)return base;
  const errors=[],fail=message=>errors.push(message);
  const exercise=build.cases?.exercise;
  if(!record(exercise)||exercise.error!==undefined||exercise.realFabricCompleted!==true||exercise.disposedCommandRejected!==true
    ||exercise.kernelFallbacks!==0||exercise.disposedStateUnchanged!==true||exercise.disposedFabricUnchanged!==true||exercise.remainingFrameworkRoots!==0||exercise.authorLayoutPreserved!==true)fail('Actual successful Model/Fabric/disposal effects are required.');
  if(group.sourceProfile>=2&&exercise?.selectorProjected!==true)fail('The declared selector must project a real changed source into Model and controlled props.');
  if(group.sourceProfile>=6&&(!record(exercise?.lifecycle)||exercise.lifecycle.retired!==true||exercise.lifecycle.renewed!==true||exercise.lifecycle.staleEventFenced!==true))fail('Actual Source6+ native guard retirement and fresh reincarnation are required.');
  if(group.sourceProfile>=5&&exercise?.staleNativeEventAttempted!==true)fail('Disposal must actually attempt a held stale native event before proving no effects.');
  if(group.nativeOnly){
    if(exercise?.loads!==0||!record(exercise?.native)||!['controlledText','controlledProperty','declaredEvent'].every(k=>exercise.native[k]===true))fail('Actual native-only controlled effects are required.');
  }else{
    if(!Number.isSafeInteger(exercise?.admissions)||exercise.admissions<2)fail('Actual Kernel/Fabric admissions are required.');
    for(const framework of ['react','vue'])if(!record(exercise?.framework?.[framework])
      ||!['controlled','liveIntent','invalidIntentNoEffect','unknownPropsDenied','siblingPreserved','ownerGenerationFenced'].every(k=>exercise.framework[framework][k]===true))fail('Complete actual '+framework+' controlled/boundary/owner effects are required.');
  }
  if(group.mode==='csr'){
    const rejected=build.cases?.['csr-adopt'];
    if(typeof rejected?.error!=='string'||!rejected.error||rejected.loads!==0||rejected.commits!==0||rejected.unchanged!==true)fail('CSR cannot implicitly acquire SSR/adoption authority.');
  }
  if(group.mode==='node-ssr-sync'){
    if(JSON.stringify(build.server?.unsupportedProfiles)!==JSON.stringify(['streaming','asyncRender'].map(field=>({field,rejected:true,noPeerLoad:true,noSignature:true,noFabric:true,noDomMutation:true}))))fail('Actual closed synchronous Node render profile rejections are required.');
    for(const name of ['stream-profile','async-adoption-profile']){const denied=build.cases?.[name];if(!denied?.error||denied.loads!==0||denied.commits!==0||denied.unchanged!==true)fail('Actual closed synchronous client '+name+' rejection required.');}
    if(!record(build.server)||build.server.wireVersion!==3||build.server.customElementsDefined!==0||build.server.nativeShadowRoots!==0||build.server.fabricCompleted!==true)fail('Actual inert server shell evidence is required.');
    if(!record(build.sourceIdentity)||build.sourceIdentity.sourceProfile?.version!==group.sourceProfile+'.0.0'
      ||build.sourceIdentity.project?.identity!==build.project?.identity)fail('SSR source/project identity differs.');
    const resume=build.cases?.resume;
    if(resume?.error!==undefined||resume?.preserved!==true||resume?.product?.title!=='Server title'
      ||resume?.report?.schema!=='xtend.maraca.xtension-ssr-report.v3'||resume?.report?.status!=='resumed'
      ||JSON.stringify(resume.report.phases)!==JSON.stringify(['verified','restored','adopted','replayed']))fail('Actual signed ordered native adoption is required.');
    if(exercise?.report?.replayedIntents!==(group.nativeOnly?0:2))fail('Actual unique replay count differs.');
    for(const scenario of ['invalid-signature','source-mismatch','old-wire','dom-tamper','verifier-generation','cancel',...(!group.nativeOnly?['container-overlap']:[])]){
      const proof=build.cases?.[scenario];
      if(typeof proof?.error!=='string'||!proof.error||proof.loads!==0||proof.commits!==0||proof.unchanged!==true)fail('Actual pre-admission '+scenario+' rejection is required.');
    }
    if(build.cases?.['verifier-generation']?.verifierProof?.cryptographicallyValid!==true||build.cases?.['verifier-generation']?.verifierProof?.generationRejected!==true)fail('A valid cryptographic snapshot must be rejected by the trusted application generation verifier.');
    if(!group.nativeOnly)for(const scenario of ['cancel-load','cancel-adopt']){
      const proof=build.cases?.[scenario];
      if(typeof proof?.error!=='string'||!proof.error||proof.commits!==resume?.baselineCommits||!Number.isSafeInteger(proof.loads)||proof.loads<1
        ||proof.lateWorkFenced?.restoredModelProjection!==true||(!Number.isSafeInteger(proof.lateWorkFenced?.projectionWritesBeforeRelease)||proof.lateWorkFenced.projectionWritesBeforeRelease<1)
        ||!['modelUnchanged','domUnchanged','commitsUnchanged','loadsUnchanged','noNewBusinessFibers'].every(key=>proof.lateWorkFenced?.[key]===true))fail('Actual '+scenario+' held continuation must not produce late business/DOM/Model/loader effects.');
    }
    const batch=build.cases?.[group.nativeOnly?'native-event-replay':'invalid-replay'];
    if(typeof batch?.error!=='string'||!batch.error||batch.commits!==resume?.baselineCommits)fail('Invalid replay must publish no partial Model commit.');
  }
  return {valid:errors.length===0,errors};
}
function inspectTargetReport(report,{rootDir=ROOT,node=process.version}={}){
  const errors=[],fail=message=>errors.push(message);
  if(!record(report)||report.schema!==REPORT_SCHEMA||report.apiVersion!==API_VERSION||report.passed!==true||report.complete!==true||report.acceptedForRelease!==false)return {valid:false,errors:['Complete target-runtime-acceptance.v1 is required.']};
  if(!exactKeys(report,['schema','apiVersion','runId','node','browser','toolchain','passed','complete','scope','sourcePins','builds','rows','authoring','auxiliary','requiredCaseBindings','acceptedForRelease']))fail('Unknown/missing target acceptance v1 fields.');
  if(report.node!==node||typeof report.browser!=='string'||!report.browser||typeof report.runId!=='string'||!report.runId)fail('Actual executing Node/Chromium/run identity is required.');
  const pins=sourcePins(rootDir);
  if(!exactKeys(report.sourcePins,Object.keys(pins))||Object.entries(pins).some(([file,sha])=>report.sourcePins[file]!==sha))fail('Current target/runtime source pins differ.');
  const lock=JSON.parse(fs.readFileSync(path.join(rootDir,'package-lock.json'))),peers=JSON.parse(fs.readFileSync(path.join(rootDir,'tests/xtensions/runtime-peers/package-lock.json')));
  const tools=['typescript','rollup','esbuild','terser','jsdom','playwright','react','react-dom','vue'];
  if(!exactKeys(report.toolchain,tools)||tools.some(name=>report.toolchain?.[name]!==(['jsdom','playwright','react','react-dom','vue'].includes(name)?peers:lock).packages['node_modules/'+name].version))fail('Actual exact compiler/bundler/browser/framework toolchain differs from committed locks.');
  const expected=expectedRows(rootDir),groups=expectedGroups(rootDir),byRow=new Map(expected.map(row=>[row.id,row]));
  if(!Array.isArray(report.rows)||report.rows.length!==expected.length||!unique(report.rows.map(row=>row.id)))fail('Exactly all 120 selected target combinations are required.');
  else for(const row of report.rows){
    const declared=byRow.get(row.id);
    if(!declared||!exactKeys(row,[...Object.keys(declared),'buildId','passed','checks'])||Object.entries(declared).some(([key,value])=>row[key]!==value)||row.passed!==true||row.buildId!==[declared.mode,declared.sourceProfile,declared.projectMode,declared.framework==='native'?'native':'framework'].join(':'))fail('Target row identity/result differs: '+row.id);
    else if(!unique(row.checks)||JSON.stringify([...row.checks].sort())!==JSON.stringify(requiredChecks(declared)))fail('Required actual target effects differ: '+row.id);
  }
  if(!Array.isArray(report.builds)||report.builds.length!==groups.length||!unique(report.builds.map(build=>build.group?.id)))fail('Exactly all 72 independent production build groups are required.');
  else{
    const actual=new Map(report.builds.map(build=>[build.group?.id,build]));
    for(const group of groups){
      const result=validateWorkerResult(actual.get(group.id),group,{node,parentRunId:report.runId});
      if(actual.get(group.id)?.browser!==report.browser)fail('Worker Chromium identity differs.');
      for(const error of result.errors)fail(group.id+': '+error);
    }
  }
  if(report.scope?.selectedCombinations!==120||report.scope?.independentBuilds!==72||report.scope?.sourceProfiles!==8||report.scope?.projectModes!==3)fail('Complete selected scope differs.');
  const required=requiredCaseBindings(rootDir);
  if(JSON.stringify(report.requiredCaseBindings)!==JSON.stringify(required))fail('All 53 exact current case witness bindings are required.');
  const authoring=require('./authoring-policy.cjs').validateAuthoringPolicyReport(report.authoring,node);
  for(const error of authoring.errors)fail(error);
  const auxiliary=require('./auxiliary.cjs');
  if(report.scope?.auxiliaryBuilds!==auxiliary.GROUPS.length||report.scope?.totalProductionBuilds!==72+auxiliary.GROUPS.length)fail('Complete independent auxiliary production build inventory is required.');
  if(!Array.isArray(report.auxiliary)||report.auxiliary.length!==auxiliary.GROUPS.length||!unique(report.auxiliary.map(row=>row.group?.id)))fail('All independent lane/nested-scope/production-I/O runs are required.');
  else for(const proof of report.auxiliary){
    const result=auxiliary.validateAuxiliaryResult(proof,{node,parentRunId:report.runId});
    if(proof.group?.policy==='provider-negative'?proof.worker?.browser!==null:proof.worker?.browser!==report.browser)fail('Auxiliary Chromium identity differs.');
    for(const error of result.errors)fail(error);
  }
  return {valid:errors.length===0,errors,selectedCombinations:expected.length,independentBuilds:groups.length,acceptedForRelease:false};
}

function requiredCaseBindings(rootDir=ROOT){return require('./case-bindings.cjs').requiredCaseBindings(expectedRows(rootDir),rootDir);}
function validateTargetReport(report,options={}){
  try{return inspectTargetReport(report,options);}
  catch(error){return {valid:false,errors:['Malformed target acceptance: '+error.message],acceptedForRelease:false};}
}
function validateRequiredCaseWitnesses(targetReport,executionReport,{rootDir=ROOT,node=process.version}={}){
  const errors=[],verifiedCases=[],fail=message=>errors.push(message);
  try{
    const validation=validateTargetReport(targetReport,{rootDir,node});
    if(!validation.valid)return {valid:false,errors:validation.errors,requiredCases:53,verifiedCases};
    if(!record(executionReport)||executionReport.schema!=='xtend.test.execution-report.v1'||executionReport.complete!==true||executionReport.status!=='passed'
      ||executionReport.runtime?.node!==node||!Array.isArray(executionReport.results))throw Error('A complete same-runtime StandardExecution is required.');
    const rows=new Map(targetReport.rows.map(row=>[row.id,row]));
    const authoring=new Map(targetReport.authoring.cases.map(row=>[row.id,row]));
    const auxiliary=new Map(targetReport.auxiliary.map(row=>[row.group.id,row]));
    for(const binding of requiredCaseBindings(rootDir)){
      const before=errors.length;
      for(const witness of binding.witnesses){
        if(witness.kind==='rows'){
          if(!witness.ids.length)fail(binding.id+': empty actual row witness.');
          for(const id of witness.ids){
            const row=rows.get(id);
            if(row?.passed!==true||witness.checks.some(check=>!row.checks.includes(check)))fail(binding.id+': missing actual row effect '+id);
          }
        }else if(witness.kind==='authoring'){
          if(authoring.get(witness.id)?.passed!==true)fail(binding.id+': missing current closed authoring/API rejection.');
        }else if(witness.kind==='auxiliary'){
          for(const id of witness.ids)if(auxiliary.get(id)?.passed!==true)fail(binding.id+': missing actual auxiliary execution '+id);
        }else if(witness.kind==='external'){
          const entries=executionReport.results.filter(row=>row.id===witness.suite);
          const suite=entries.length===1?entries[0]:null;
          if(!suite?.completedAt||suite.result?.status!=='passed'||suite.result?.skipCount!==0||suite.result?.failureCount!==0){
            fail(binding.id+': missing complete non-skipped same-execution suite '+witness.suite);continue;
          }
          const policy=suite.result.report;
          if(policy?.schema!=='xtend.rmtx.runtime-policy-evidence.v1'||policy.node!==node||policy.mode!=='chromium'){
            fail(binding.id+': missing fresh actual Chromium policy report.');continue;
          }
          const envelope=policy.rawReports?.[witness.artifact],raw=envelope?.raw;
          if(!record(raw)||raw.node!==node||envelope.canonicalSha256!==hash(JSON.stringify(raw))){
            fail(binding.id+': missing or altered embedded raw artifact '+witness.artifact);continue;
          }
          let names;
          if(raw.schema==='xtend.xtensions.runtime-acceptance-report.v2'){
            if(raw.ok!==true||!Array.isArray(raw.failed)||raw.failed.length||!Array.isArray(raw.passed)||raw.mode!=='chromium')throw Error('Actual complete RuntimeBrowser raw is required.');
            names=raw.passed;
          }else if(raw.schema==='xtend.xtensions.ssr-acceptance-report.v1'){
            if(raw.ok!==true||!Array.isArray(raw.cases)||raw.cases.length<84||raw.cases.some(row=>row.passed!==true))throw Error('Complete fresh retained SSR proof is required.');
            names=raw.cases.map(row=>row.name);
          }else if(raw.schema==='xtend.xtensions.component-ssr-acceptance.v1'){
            if(raw.format!==1||raw.stage!=='A05-scoped-component-ssr'||raw.passed!==true||raw.acceptedForRelease!==false||raw.ssrWireVersion!==2||raw.nativeSealedJavaScript!==true||raw.trustedServerComposedDocument!==true||typeof raw.browser!=='string'||!raw.browser||!Array.isArray(raw.names)||raw.cases!==raw.names.length||raw.cases<35)throw Error('Complete fresh retained scoped SSR-v2 proof required.');
            names=raw.names;
          }else if(raw.schema==='xtend.rmtx.ssr-runtime-acceptance.v1'){
            if(!require('../../../../tests/xtensions/xtensions_runtime_gate_suite').validateRmtxSSRRuntimeReport(raw,node))throw Error('Complete actual RMTX wire3 mixed/native proof is required.');
            names=raw.names;
          }else throw Error('Unknown supplemental witness raw schema.');
          if(!unique(names)||names.some(name=>typeof name!=='string'))throw Error('Actual raw names must be distinct strings.');
          for(const name of witness.names)if(!names.includes(name))fail(binding.id+': actual fresh case is missing: '+name);
        }else fail(binding.id+': unknown witness kind.');
      }
      if(errors.length===before)verifiedCases.push(binding.id);
    }
  }catch(error){fail(error.message);}
  return {valid:errors.length===0&&verifiedCases.length===53,errors,requiredCases:53,verifiedCases};
}
module.exports={API_VERSION,REPORT_SCHEMA,SOURCE_FILES,key,expectedRows,expectedGroups,sourcePins,requiredChecks,validateBuildEvidence,validateWorkerResult,validateTargetReport,requiredCaseBindings,validateRequiredCaseWitnesses};
