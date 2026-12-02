'use strict';
// Versioned portable A06.6 qualification; raw reports and authenticated ZIPs are immutable.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process'),{isDeepStrictEqual:same}=require('node:util');
const {check}=require('./inventory.cjs'),{artifactFile,digest}=require('./artifact.cjs');
const auth=require('./github.cjs'),{expectedProducer}=require('./rmtx-imported-ci.cjs');
const {selectArtifact}=require('../test-runner/imported-ci'),{fingerprint}=require('../test-runner/catalog');
const {LANES,PROFILES}=require('./rmtx-release-contract.cjs'),qualification=require('./rmtx-qualification.cjs');
const root=path.resolve(__dirname,'../..');
const API_VERSION='1.0.0',SCHEMA='xtend.release.rmtx-qualification-evidence.v1';
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
function expected(ctx,lane){return expectedProducer({XTEND_CI_LANE:lane.id,GITHUB_RUN_ID:ctx.runId,GITHUB_REPOSITORY:'konnilabs/xtend',GITHUB_WORKFLOW_REF:'konnilabs/xtend/.github/workflows/xtend-default-gates.yml@refs/heads/main',XTEND_TESTED_SHA:ctx.sourceSha});}
function payload(zip){
 const files=execFileSync('unzip',['-Z1',zip],{timeout:10000,maxBuffer:4*1024*1024,encoding:'utf8'}).trim().split('\n');
 check(files.filter(name=>name==='xtend-test-execution.json').length===1,'One exact execution report required in RMTX producer archive');
 return execFileSync('unzip',['-p',zip,'xtend-test-execution.json'],{timeout:10000,maxBuffer:32*1024*1024});
}
function bindingFor({jobs,available,ctx,lane}){
 const binding=selectArtifact({jobs,artifacts:available,expected:expected(ctx,lane)});
 check(binding.producer.attempt===ctx.runAttempt,'RMTX producer belongs to another workflow attempt');
 const metadata=available.find(row=>row.id===binding.artifact.id);
 auth.checkMetadata(metadata,binding.artifact.name,ctx);
 auth.checkJob(jobs,`RMTX release acceptance (Node ${lane.node})`,ctx);
 return{binding,metadata};
}
function verifyExecution(bytes,binding,{ctx,lane,rootDir=root}){
 const report=JSON.parse(bytes);
 qualification.validateExecutionIdentity(report,lane,ctx.sourceSha);
 check(report.profile===PROFILES.joint,'Portable qualification requires the complete joint profile');
 const provenance={commit:ctx.sourceSha,run:`${ctx.runId}:${ctx.runAttempt}`,sourceFingerprint:hash(Buffer.alloc(0)),catalogFingerprint:fingerprint()};
 const verified=require('../test-runner/executor').verifyExecution({verify:PROFILES.joint,executionReport:report,executionBytes:bytes,importedCi:binding,provenance,project:false});
 check(verified.status==='passed','Portable RMTX standard execution/provenance validation failed: '+(verified.errors||[]).join('; '));
 qualification.validateRoleEvidence(qualification.embeddedReport(report,'rmtx-native-roles',lane),lane,rootDir);
 qualification.validateTargetEvidence(qualification.embeddedReport(report,'rmtx-target-matrix',lane),lane,rootDir,report);
 return report;
}
function readBound(directory,binding){
 check(binding&&typeof binding.file==='string'&&/^sha512-[A-Za-z0-9+/]{86}==$/.test(binding.integrity||''),'Exact RMTX evidence file binding required');
 const bytes=fs.readFileSync(artifactFile(directory,binding.file));
 check(bytes.length<=32*1024*1024&&digest(bytes)===binding.integrity,'RMTX evidence file changed or exceeded its bound');return bytes;
}
function validateIndex(index,ctx){
 check(index&&same(Object.keys(index).sort(),['schema','apiVersion','profile','sourceSha','context','lanes'].sort())&&index.schema===SCHEMA&&index.apiVersion===API_VERSION&&index.profile===PROFILES.joint&&index.sourceSha===ctx.sourceSha&&same(index.context,{runId:ctx.runId,runAttempt:ctx.runAttempt}),'Portable RMTX qualification identity/version mismatch');
 check(Array.isArray(index.lanes)&&index.lanes.length===LANES.length&&same(index.lanes.map(row=>row.node),LANES.map(row=>row.node)),'Both ordered pinned RMTX qualification lanes required');
 for(const lane of index.lanes)check(same(Object.keys(lane).sort(),['node','archive','metadata','execution','binding'].sort())&&lane.archive===`core-evidence/rmtx/${lane.node}.zip`&&same(Object.keys(lane.execution).sort(),['file','integrity'])&&same(Object.keys(lane.binding).sort(),['file','integrity'])&&lane.execution.file===`core-evidence/rmtx/${lane.node}/xtend-test-execution.json`&&lane.binding.file===`core-evidence/rmtx/${lane.node}/imported-ci-binding.json`,'Portable RMTX lane paths/fields differ from policy');
 return index;
}
async function collect({directory,ctx,jobs,available,request,fetchBytes}){
 check(!fs.existsSync(directory),'Fresh RMTX qualification directory required');fs.mkdirSync(directory,{recursive:true});
 const index={schema:SCHEMA,apiVersion:API_VERSION,profile:PROFILES.joint,sourceSha:ctx.sourceSha,context:{runId:ctx.runId,runAttempt:ctx.runAttempt},lanes:[]};
 for(const lane of LANES){
  const selected=bindingFor({jobs,available,ctx,lane}),zip=path.join(directory,lane.node+'.zip');
  await auth.download(selected.metadata,zip,request,fetchBytes);
  const [confirmedJobs,confirmedArtifacts]=await Promise.all([auth.pages(request,auth.jobsResource(ctx),'jobs'),auth.pages(request,`/repos/konnilabs/xtend/actions/runs/${ctx.runId}/artifacts`,'artifacts')]);
  check(same(bindingFor({jobs:confirmedJobs,available:confirmedArtifacts,ctx,lane}),selected),'RMTX producer/artifact changed during portable collection');
  const bytes=payload(zip),binding={...selected.binding,executionDigest:hash(bytes)};
  verifyExecution(bytes,binding,{ctx,lane});
  const target=path.join(directory,lane.node);fs.mkdirSync(target);
  const bindingBytes=Buffer.from(JSON.stringify(binding,null,2)+'\n');
  fs.writeFileSync(path.join(target,'xtend-test-execution.json'),bytes,{flag:'wx'});fs.writeFileSync(path.join(target,'imported-ci-binding.json'),bindingBytes,{flag:'wx'});
  index.lanes.push({node:lane.node,archive:`core-evidence/rmtx/${lane.node}.zip`,metadata:selected.metadata,execution:{file:`core-evidence/rmtx/${lane.node}/xtend-test-execution.json`,integrity:digest(bytes)},binding:{file:`core-evidence/rmtx/${lane.node}/imported-ci-binding.json`,integrity:digest(bindingBytes)}});
 }
 // A completed producer or immutable artifact may not be substituted during collection.
 const confirmedJobs=await auth.pages(request,auth.jobsResource(ctx),'jobs'),confirmedAvailable=await auth.pages(request,`/repos/konnilabs/xtend/actions/runs/${ctx.runId}/artifacts`,'artifacts');
 for(const lane of LANES){const before=bindingFor({jobs,available,ctx,lane}),after=bindingFor({jobs:confirmedJobs,available:confirmedAvailable,ctx,lane});check(same(before,after),'RMTX producer or immutable artifact changed during collection');}
 validateIndex(index,ctx);const bytes=Buffer.from(JSON.stringify(index,null,2)+'\n');fs.writeFileSync(path.join(directory,'index.json'),bytes,{flag:'wx'});
 return{file:'core-evidence/rmtx/index.json',integrity:digest(bytes)};
}
function verifyStored(envelope,{directory,artifact}){
 const ctx={...envelope.context,sourceSha:artifact.sourceSha};
 check(envelope.rmtxQualification?.file==='core-evidence/rmtx/index.json','Mandatory portable RMTX qualification binding is absent');
 const index=validateIndex(JSON.parse(readBound(directory,envelope.rmtxQualification)),ctx),reports=[];
 for(const lane of LANES){
  const entry=index.lanes.find(row=>row.node===lane.node),binding=JSON.parse(readBound(directory,entry.binding)),bytes=readBound(directory,entry.execution),zip=artifactFile(directory,entry.archive);
  const selected=bindingFor({jobs:envelope.jobs,available:index.lanes.map(row=>row.metadata),ctx,lane});
  check(same(entry.metadata,selected.metadata)&&same(binding,{...selected.binding,executionDigest:hash(bytes)}),'Stored RMTX producer binding differs from authenticated job/artifact');
  check('sha256:'+hash(fs.readFileSync(zip))===entry.metadata.digest&&payload(zip).equals(bytes),'Stored RMTX execution differs from its immutable authenticated ZIP');
  reports.push(verifyExecution(bytes,binding,{ctx,lane}));
 }
 for(const key of ['commit','sourceFingerprint','catalogFingerprint','run'])check(reports.every(row=>row[key]===reports[0][key]),'Portable RMTX qualification lanes disagree: '+key);
 return index;
}
module.exports={API_VERSION,SCHEMA,validateIndex,bindingFor,verifyExecution,collect,verifyStored};
