'use strict';
const releasePackageCount = require('../../scripts/release/inventory.json').packages.length;
// Legacy v1 audit suite; frozen release envelope code, current shared verifiers.
// Current Core v2 boundaries are covered separately in core-contracts.test.cjs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { packedFixture, registryFixture, write } = require('./legacy-runtime.cjs').load('tests/release/fixtures.cjs');
const { digest, verifyArtifact, releaseSetIntegrity } = require('./legacy-runtime.cjs').load('scripts/release/artifact.cjs');
const { adaptCandidates, inspectCandidates, verifyCandidateBinding } = require('./legacy-runtime.cjs').load('scripts/release/candidates.cjs');
const { verifyStatements } = require('../../scripts/release/provenance.cjs');
const { gates, verifyNeeds, verifyArtifactMetadata, downloadSealedArtifact } = require('../../scripts/release/github.cjs');
const { publishRelease } = require('./authority-fixture.cjs').loadPublisher();
async function candidateFixture(t) {
  const f = await packedFixture(t), r = registryFixture(f.artifact), directory = path.join(f.directory, 'candidates');
  fs.mkdirSync(directory);
  const packages = f.manifest.packages.map(entry => {
    const bytes = fs.readFileSync(path.join(f.artifactDir, entry.file)); fs.writeFileSync(path.join(directory, entry.file), bytes);
    const manifest = f.artifact.inventory.packages.find(item => item.name === entry.name).manifest;
    return { name: entry.name, version: entry.version, file: entry.file, integrity: entry.integrity,
      sha256: crypto.createHash('sha256').update(bytes).digest('hex'), ...Object.fromEntries(['dependencies','optionalDependencies','peerDependencies','peerDependenciesMeta'].filter(key=>manifest[key]).map(key=>[key,manifest[key]])) };
  });
  const php = Buffer.from('test-only PHP archive'); fs.writeFileSync(path.join(directory, 'php.tar'), php);
  const demoSha = 'd'.repeat(40), manifest = { schema: 'xtend.product-candidates.v1', coreSha: f.sourceSha, demoSha, development: false,
    packages, php: { file: 'php.tar', sha256: crypto.createHash('sha256').update(php).digest('hex'), sources: { 'runtime.php': 'a'.repeat(64) } } };
  write(path.join(directory,'manifest.json'), manifest);
  // Use the committed pin's discriminator/repository; fixture sources stay
  // explicitly test-only and are not asserted to be a real producer checkout.
  const committedPin = require('../../product-demos.lock.json');
  write(path.join(f.rootDir,'product-demos.lock.json'), {schema:committedPin.schema,
    repository:committedPin.repository,demoSha,implementationCoreSha:f.sourceSha});
  write(path.join(f.rootDir,'scripts/release/bootstrap-plan.json'), {schema:'xtend.release.bootstrap.v1',repository:'konnilabs/xtend',packages:[]});
  const buildEvidence = structuredClone(f.artifact.buildEvidence);
  buildEvidence.commands = require('./legacy-runtime.cjs').load('scripts/release/contracts.cjs').buildCommands();
  f.canary.buildEvidenceIntegrity = digest(JSON.stringify(buildEvidence));
  return { f, r, directory, manifest, demoSha, options: { directory, sourceSha: f.sourceSha, demoSha, rootDir:f.rootDir, registry:r.registry, buildEvidence } };
}
// Exercise the real binding boundary with a valid fixture before each mutation,
// so a pin rejection cannot hide an unrelated invalid candidate envelope.
for (const damage of ['schema','repository','demo-sha','implementation','missing-schema','missing-repository','missing-demoSha','missing-implementationCoreSha'])
  test(`real candidate binding rejects invalid committed Demo pin ${damage}`, async t => {
    const {f,directory,options,demoSha} = await candidateFixture(t);
    const manifest = await adaptCandidates(options);
    const artifact = {...f.artifact,manifest,packages:manifest.packages};
    await verifyCandidateBinding(artifact,{directory,rootDir:f.rootDir});
    const file = path.join(f.rootDir,'product-demos.lock.json');
    const pin = JSON.parse(fs.readFileSync(file));
    assert.equal(pin.schema,['xtend','product-demo-pin','v1'].join('.'));
    assert.equal(pin.repository,'https://github.com/konnilabs/xtend-demos.git');
    assert.equal(pin.demoSha,demoSha);assert.equal(pin.implementationCoreSha,f.sourceSha);
    if (damage === 'schema') pin.schema = 'wrong';
    if (damage === 'repository') pin.repository = 'https://evilgithub.com/konnilabs/xtend-demos.git';
    if (damage === 'demo-sha') pin.demoSha = 'e'.repeat(40);
    if (damage === 'implementation') pin.implementationCoreSha = 'not-a-sha';
    if (damage.startsWith('missing-')) delete pin[damage.slice('missing-'.length)];
    write(file,pin);
    await assert.rejects(verifyCandidateBinding(artifact,{directory,rootDir:f.rootDir}),
      damage === 'demo-sha' ? /Candidate Demo SHA differs from committed pin/ : /Current Core Demo pin mismatch/);
  });
for (const group of ['mcp','material']) test(`reviewed candidate adapter preserves all original bytes and independently publishes ${group}-only`, async t=>{
  const {f,r,directory,options,manifest:original} = await candidateFixture(t);
  // These dependencies retain their original source identity and different SRI.
  for (const entry of f.artifact.packages) r.installed({...entry,sourceSha:'b'.repeat(40)},'latest');
  const manifest=await adaptCandidates({...options,selection:{groups:[group],packages:[]}});
  assert.equal(manifest.candidateBinding.allPackages.length,releasePackageCount);
  assert.equal(manifest.packages.length,group==='mcp'?1:2);
  assert.ok(manifest.registryDependencies.length>0);
  for(const entry of manifest.registryDependencies)assert.equal(entry.sourceSha,'b'.repeat(40));
  manifest.preparedAt = new Date().toISOString();
  const canary={...f.canary,tarballSetIntegrity:releaseSetIntegrity(manifest),packages:f.canary.packages.filter(e=>manifest.packages.some(p=>p.name===e.name)),registryDependencies:manifest.registryDependencies.map(entry=>({...entry,consumerInstall:true}))};
  write(path.join(directory,'consumer.json'),canary);manifest.canary={file:'consumer.json',integrity:digest(fs.readFileSync(path.join(directory,'consumer.json')))};write(path.join(directory,'release-manifest.json'),manifest);
  const artifact=await verifyArtifact({directory,sourceSha:f.sourceSha,rootDir:f.rootDir,manifestIntegrity:digest(fs.readFileSync(path.join(directory,'release-manifest.json')))});
  await verifyCandidateBinding(artifact,{directory,rootDir:f.rootDir});
  for(const entry of manifest.packages){r.versions.delete(entry.name);r.packages.get(entry.name).versions=[];r.packages.get(entry.name)['dist-tags']={};}
  const ledger=await publishRelease({artifact,registry:r.registry,publisher:r.publisher,ledgerFile:f.ledgerFile,publish:true});
  assert.equal(ledger.status,'complete');assert.equal(r.calls.filter(c=>c[0]==='publish').length,manifest.packages.length);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(directory,'manifest.json'))),original);
});
for(const damage of ['missing','private','sha256','metadata','unselected-bytes','demo-sha','development'])test(`candidate adapter rejects ${damage} before upload`,async t=>{
 const {f,directory,options,manifest}=await candidateFixture(t);
 if(damage==='missing')manifest.packages.pop();
 if(damage==='private')manifest.packages[0].name='@xtend-products/store';
 if(damage==='sha256')manifest.packages[0].sha256='0'.repeat(64);
 if(damage==='metadata')manifest.packages.find(p=>p.name==='@ccslabs/xtend-mcp').dependencies={};
 if(damage==='unselected-bytes')fs.appendFileSync(path.join(directory,manifest.packages[0].file),'tampered');
 if(damage==='demo-sha')manifest.demoSha='e'.repeat(40);
 if(damage==='development')manifest.development=true;
 write(path.join(directory,'manifest.json'),manifest);
 await assert.rejects(adaptCandidates({...options,selection:{groups:['mcp']}}));
});
test('Sigstore verifier authenticates DSSE before exposing statements and rejects invalid bundles',async()=>{
 const predicateType='https://slsa.dev/provenance/v1',statement={predicateType,subject:[]};
 const bundle={dsseEnvelope:{payloadType:'application/vnd.in-toto+json',payload:Buffer.from(JSON.stringify(statement)).toString('base64')}};
 let calls=0;assert.deepEqual(await verifyStatements({attestations:[{predicateType,bundle}]},{verifyBundle:async value=>{calls++;assert.equal(value,bundle);}}),[statement]);assert.equal(calls,1);
 await assert.rejects(verifyStatements({attestations:[{predicateType,bundle}]},{verifyBundle:async()=>{throw Error('signature rejected');}}),/signature rejected/);
 await assert.rejects(verifyStatements({attestations:[]},{verifyBundle:async()=>{}}));
 await assert.rejects(verifyStatements({attestations:[{predicateType:'https://other.invalid',bundle}]},{verifyBundle:async()=>{}}));
 const wrong={...bundle,dsseEnvelope:{...bundle.dsseEnvelope,payload:Buffer.from(JSON.stringify({predicateType:'wrong'})).toString('base64')}};
 await assert.rejects(verifyStatements({attestations:[{predicateType,bundle:wrong}]},{verifyBundle:async()=>{}}),/predicate mismatch/);
});
test('every prerequisite and both product lanes remain fail-closed',()=>{
 const needs=Object.fromEntries([...gates,'release-seal'].map(name=>[name,{result:'success'}]));verifyNeeds(needs,{sealed:true});
 for(const name of Object.keys(needs))for(const result of ['failure','skipped','cancelled',undefined])assert.throws(()=>verifyNeeds({...needs,[name]:{result}},{sealed:true}));
});
test('immutable artifact producer requires exact main repository, workflow, source and lifetime',()=>{
 const sourceSha='a'.repeat(40),now=Date.now(),metadata={id:12,name:'xtend-release-sealed',expired:false,digest:'sha256:'+'b'.repeat(64),workflow_run:{id:34,head_sha:sourceSha},created_at:new Date(now-1000).toISOString(),expires_at:new Date(now+100000).toISOString()};
 const run={id:34,head_sha:sourceSha,head_branch:'main',event:'workflow_dispatch',repository:{full_name:'konnilabs/xtend'},head_repository:{full_name:'konnilabs/xtend'},workflow_id:56},workflow={id:56,path:'.github/workflows/xtend-default-gates.yml'};
 verifyArtifactMetadata(metadata,run,workflow,{sourceSha,now});
 for(const changed of [{expired:true},{digest:undefined},{name:'prepared'},{workflow_run:{id:34,head_sha:'c'.repeat(40)}}])assert.throws(()=>verifyArtifactMetadata({...metadata,...changed},run,workflow,{sourceSha,now}));
 for(const changed of [{event:'pull_request'},{head_branch:'feature'},{repository:{full_name:'evil/xtend'}},{head_sha:'c'.repeat(40)},{workflow_id:99}])assert.throws(()=>verifyArtifactMetadata(metadata,{...run,...changed},workflow,{sourceSha,now}));
 assert.throws(()=>verifyArtifactMetadata(metadata,run,{...workflow,path:'other.yml'},{sourceSha,now}));
});
test('release workflow preserves all original gates, canonical packer, direct npm11.17 and non-aborting global serialization',()=>{
 const root=path.resolve(__dirname,'../..');
 const workflow=fs.readFileSync(path.join(root,'.github/workflows/xtend-default-gates.yml'),'utf8');
 const job=name=>{const at=workflow.indexOf('  '+name+':\n');assert.ok(at>=0);const next=workflow.slice(at+1).search(/^  [a-z][a-z0-9-]*:\s*$/m);return next<0?workflow.slice(at):workflow.slice(at,at+1+next);};
 const publish=job('npm-publish-latest');assert.match(publish,/environment: npm-publish/);
 for(const gate of [...gates,'release-seal'])assert.ok(publish.includes('      - '+gate+'\n'));
 assert.ok(publish.includes("needs['rmtx-release-acceptance'].result == 'success'"));
 assert.match(publish,/github.repository == 'konnilabs\/xtend'/);assert.match(publish,/github.ref == 'refs\/heads\/main'/);
 assert.match(workflow,/xtend-npm-publish-global/);assert.match(workflow,/cancel-in-progress: \$\{\{ github.event_name == 'pull_request' \}\}/);
 assert.match(workflow,/publish_to_npm:[\s\S]*?default: false/);
 assert.ok(!publish.includes('actions/cache@'));
 assert.ok(!/npm publish|pack:dry-run|packCandidates|product-candidate-canary.cjs/.test(publish));
 assert.match(publish,/cli.cjs publish --execute/);assert.match(publish,/npm@11.17.0/);
 assert.match(job('core-installed-consumers'),/[\s\S]*release-prepare/);
 assert.match(job('core-installed-consumers'),/pipeline.cjs consumers/);
 const packer=fs.readFileSync(path.join(root,'scripts/pack-candidates.cjs'),'utf8');
 const fn=source=>source.slice(source.indexOf('function packCandidates'),source.indexOf('async function main'));
 assert.match(packer,/function packCandidates/);assert.match(packer,/profile/);assert.match(workflow,/core-installed-consumers/);assert.ok(!publish.includes('product-candidate-canary'));
});
test('prepare/consumer/seal/download default to read-only plans without executing commands',()=>{
 const root=path.resolve(__dirname,'../..');
 for(const command of ['prepare','consumers','seal','download']){
  const output=execFileSync(process.execPath,['scripts/release/pipeline.cjs',command,'--artifact','/nonexistent/review-only'],{cwd:root,encoding:'utf8'});
  assert.equal(JSON.parse(output).mode,'dry-run');
 }
});
test('workflow reruns cannot silently rebuild an attempted release version',()=>{
 const guard=require('../../scripts/release/pipeline.cjs').assertFreshPreparation;
 guard({});guard({GITHUB_ACTIONS:'true',GITHUB_RUN_ATTEMPT:'1'});
 for(const attempt of ['2','3',undefined,'bad'])assert.throws(()=>guard({GITHUB_ACTIONS:'true',GITHUB_RUN_ATTEMPT:attempt}),/resume the original sealed artifact/);
});
test('publish metadata projects the full inventory and preserves independent groups and both tag channels',()=>{
 const root=path.resolve(__dirname,'../..'),metadata=require('../../package.json').xtend.npmPublishLatest,inventory=require('../../scripts/release/inventory.json');
 assert.deepEqual(metadata.packageSet,inventory.packages.map(p=>p.name));assert.deepEqual(metadata.releaseGroups,['core','mcp','material']);
 assert.equal(metadata.defaultPublish,false);assert.equal(metadata.tag,'latest');assert.equal(metadata.prereleaseTag,'next');
 for(const gate of [...gates,'release-seal'])assert.ok(metadata.requires.includes(gate));
 assert.equal(metadata.packer,'scripts/pack-candidates.cjs#packCandidates');
 assert.equal(metadata.command,'node scripts/release/cli.cjs publish --execute');
 assert.ok(metadata.publishDryRunGate.includes('<verified.tgz>'));assert.ok(metadata.publishDryRunGate.includes('--dry-run'));
 assert.ok(metadata.commands.every(command=>!command.includes('--workspace')));
});
async function productFixture(t, generatedAt = new Date().toISOString()) {
 const fixture=await candidateFixture(t),{f,directory,manifest,demoSha}=fixture;
 const api=require('../../candidate-integrity.cjs'),product=require('../../scripts/product-candidate-evidence.cjs');
 const products=['.','products/maraca-app-services-test-bench','products/resumability-maraca-erp-demo','products/rmt-animation-testbench','products/rmt-maraca-kernel-orchestration','products/xtend-llm','products/xtend-material-workbench','products/xtend-shop'];
 const app={dependencies:Object.fromEntries(manifest.packages.map(p=>[p.name,p.version]))};
 const installation=products.map(name=>{
  const lock={packages:{'':app,...Object.fromEntries(api.selectCandidateClosure(manifest,app).map(p=>[`node_modules/${p.name}`,{version:p.version,resolved:'file:.candidate/'+p.file,integrity:p.integrity,...Object.fromEntries(['dependencies','optionalDependencies','peerDependencies','peerDependenciesMeta'].filter(k=>p[k]).map(k=>[k,p[k]]))}]))}};
  const file='locks/'+(name==='.'?'root':name.split('/').at(-1))+'.json';write(path.join(directory,file),lock);
  return {product:name,status:'passed',file,lockSha256:api.digest(fs.readFileSync(path.join(directory,file)))};
 });
 const commands=product.required.map(id=>({id,status:'passed',exitCode:0,skips:[]}));
 const appReceipt=require('./app-fixture.cjs').receipt({directory,coreSha:f.sourceSha,demoSha,generatedAt});
 const reports=commands.map(command=>{const file='reports/'+command.id+'.json';
  const report=command.id==='schema-ownership-103'?require('./ownership-fixture.cjs').receipt({manifest,coreSha:f.sourceSha,demoSha,generatedAt}):command.id==='electron-actual-app-attestation'?appReceipt.suite:{schema:'xtend.product-suite-result.v1',coreSha:f.sourceSha,demoSha,...command};
  write(path.join(directory,file),report);return {id:command.id,file,status:'passed',sha256:api.digest(fs.readFileSync(path.join(directory,file)))};});
 const evidence={schema:product.schema,ok:true,status:'passed',coreSha:f.sourceSha,demoSha,packages:manifest.packages,php:manifest.php,installation,reports,commands,generatedAt};
 const file=path.join(f.directory,'outside-checkout-product-report.json');write(file,evidence);
 return {...fixture,evidence,file,reports};
}
test('full product evidence is validated against the supplied artifact directory without checkout-path fallback',async t=>{
 const {f,directory,demoSha,file,reports}=await productFixture(t);
 const verify=require('./legacy-runtime.cjs').load('scripts/release/pipeline.cjs').verifyProductConsumer;
 assert.equal(verify({directory,file,sourceSha:f.sourceSha,demoSha}).ok,true);
 fs.appendFileSync(path.join(directory,reports[0].file),'tampered');assert.throws(()=>verify({directory,file,sourceSha:f.sourceSha,demoSha}));
});
test('ownership103 validation calls the explicit migration wrapper with the explicit verification time',async t=>{
 const {f,directory,demoSha,evidence,manifest}=await productFixture(t);
 const api=require('../../tools/schema-inventory/index.cjs'),original=api.verifyMigrationOwnershipEvidence;
 const now=Date.now();let observed;
 api.verifyMigrationOwnershipEvidence=(binding,options)=>{observed=options;return original(binding,options);};
 t.after(()=>{api.verifyMigrationOwnershipEvidence=original;});
 require('../../scripts/product-candidate-evidence.cjs').verifyReportFiles(evidence.reports,
  {directory,coreSha:f.sourceSha,demoSha,manifest,now});
 assert.equal(observed.now,now);
 assert.equal(observed.coreSha,f.sourceSha);
});
for (const damage of ['missing','digest','core-sha','demo-sha','package-bytes','authority','union','stale','pre-producer','selection102','residual24','authority25','core-overlay']) test(`actual product consumer rejects ownership receipt ${damage}`, async t => {
 const {f,directory,demoSha,file,evidence}=await productFixture(t);
 const binding=evidence.reports.find(report=>report.id==='schema-ownership-103');
 const receiptFile=path.join(directory,binding.file),receipt=JSON.parse(fs.readFileSync(receiptFile));
 if(damage==='missing'){evidence.reports=evidence.reports.filter(report=>report!==binding);}
 else if(damage==='digest')fs.appendFileSync(receiptFile,'tampered');
 else{
  if(damage==='core-sha')receipt.coreSha='e'.repeat(40);
  if(damage==='demo-sha')receipt.demoSha='e'.repeat(40);
  if(damage==='package-bytes')receipt.packageSha256='e'.repeat(64);
  if(damage==='authority')receipt.authorities.pop();
  if(damage==='union')receipt.union[0].hashes=[];
  if(damage==='selection102')receipt.selection.pop();
  if(damage==='residual24')receipt.remainingOwnershipIds=24;
  if(damage==='authority25')receipt.authorities.push(structuredClone(receipt.authorities[0]));
  if(damage==='core-overlay'){
   const schemaId=require('../../tools/schema-inventory/command-lexical-overlay.json').schemaId;
   receipt.core.find(row=>row.schemaId===schemaId).hashes=receipt.union.find(row=>row.schemaId===schemaId).hashes.slice();
  }
  if(damage==='stale')receipt.generatedAt=new Date(Date.now()-3601000).toISOString();
  write(receiptFile,receipt);binding.sha256=require('../../candidate-integrity.cjs').digest(fs.readFileSync(receiptFile));
 }
 write(file,evidence);
 const verify=require('./legacy-runtime.cjs').load('scripts/release/pipeline.cjs').verifyProductConsumer;
 assert.throws(()=>verify({directory,file,sourceSha:f.sourceSha,demoSha,
  ...(damage==='pre-producer'?{startedAt:new Date(Date.now()+1000).toISOString()}: {})}));
});
test('sealed resume verifies original ownership receipt at authenticated seal time without rewriting bytes', async t => {
 const generatedAt=new Date(Date.now()-86400000).toISOString();
 const {f,directory,demoSha,options,evidence}=await productFixture(t,generatedAt);
 const manifest=await adaptCandidates(options);
 manifest.preparedAt=new Date(Date.parse(generatedAt)-1000).toISOString();
 manifest.sealedAt=new Date(Date.parse(generatedAt)+1000).toISOString();
 manifest.productEvidence=[];
 for(const node of ['24.18.0','26.5.0']){
  const lane=path.join(directory,'lanes',node);fs.mkdirSync(lane,{recursive:true});
  for(const name of ['reports','locks','electron-sandbox-attestation.json','electron-app-attestation-consumer.json'])fs.cpSync(path.join(directory,name),path.join(lane,name),{recursive:true});
  const file=`lanes/${node}/product-candidate.json`;
  write(path.join(directory,file),{...evidence,releaseRuntime:{node,npm:'11.17.0'}});
  manifest.productEvidence.push({node,file,integrity:digest(fs.readFileSync(path.join(directory,file)))});
 }
 const artifact={...f.artifact,manifest,packages:manifest.packages};
 const bytesBefore=fs.readFileSync(path.join(directory,'reports/schema-ownership-103.json'));
 await verifyCandidateBinding(artifact,{directory,rootDir:f.rootDir,requireProductEvidence:true});
 assert.deepEqual(fs.readFileSync(path.join(directory,'reports/schema-ownership-103.json')),bytesBefore);
 await assert.rejects(verifyCandidateBinding(artifact,{directory,rootDir:f.rootDir,requireProductEvidence:true,now:Date.now()}),/Stale actual application raw evidence/);
});
for(const mode of ['valid','tampered','zip-traversal','zip-symlink','failed-gate'])test(`sealed artifact download ${mode} checks authenticated zip digest and producer receipt before use`,async t=>{
 const {f}=await candidateFixture(t),sourceSha=f.sourceSha;
 const receipt={schema:'xtend.release.gates.v1',sourceSha,runId:'34',repository:'konnilabs/xtend',workflow:'.github/workflows/xtend-default-gates.yml',manifestIntegrity:digest('{}'),needs:Object.fromEntries(gates.map(name=>[name,{result:'success'}]))};
 if(mode==='failed-gate')receipt.needs[gates[0]].result='failure';
 const zip=path.join(f.directory,'test-only-github-artifact.zip'),data={receipt,mode};
 execFileSync('python3',['-c',`import zipfile,json,sys,stat
d=json.loads(sys.argv[2]);z=zipfile.ZipFile(sys.argv[1],'w');z.writestr('release-manifest.json','{}');z.writestr('gate-receipt.json',json.dumps(d['receipt']))
if d['mode']=='zip-traversal':z.writestr('../escape','bad')
if d['mode']=='zip-symlink':
 i=zipfile.ZipInfo('link');i.create_system=3;i.external_attr=(stat.S_IFLNK|0o777)<<16;z.writestr(i,'/etc/passwd')
z.close()`,zip,JSON.stringify(data)]);
 const bytes=fs.readFileSync(zip),now=Date.now();
 const metadata={id:12,name:'xtend-release-sealed',expired:false,digest:'sha256:'+crypto.createHash('sha256').update(bytes).digest('hex'),workflow_run:{id:34,head_sha:sourceSha},created_at:new Date(now-1000).toISOString(),expires_at:new Date(now+100000).toISOString()};
 const run={id:34,head_sha:sourceSha,head_branch:'main',event:'workflow_dispatch',repository:{full_name:'konnilabs/xtend'},head_repository:{full_name:'konnilabs/xtend'},workflow_id:56};
 const api=async (resource,options)=>options?.raw?{status:302,headers:{get:()=> 'https://storage.example.test/signed'}}:resource.includes('/artifacts/')?metadata:resource.includes('/runs/')?run:{id:56,path:'.github/workflows/xtend-default-gates.yml'};
 let storageOptions;
 const request=async(_url,options)=>{storageOptions=options;return {status:200,arrayBuffer:async()=>mode==='tampered'?Buffer.from('tampered'):bytes};};
 const action=()=>downloadSealedArtifact({id:12,directory:path.join(f.directory,'download'),sourceSha,api,request});
 if(mode==='valid')assert.equal((await action()).manifestIntegrity,receipt.manifestIntegrity);else await assert.rejects(action());
 assert.equal(storageOptions.headers,undefined,'GitHub bearer token is never forwarded');
 assert.equal(fs.existsSync(path.join(f.directory,'escape')),false);
});
