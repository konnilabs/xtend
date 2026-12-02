'use strict';
// Controlled pure relation fixtures, never authenticated source or release evidence.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const registry=require('../../tools/schema-inventory/rmtx-release-registration.cjs');
const root=path.resolve(__dirname,'../..'),copy=value=>structuredClone(value);
function fixture(){
 const scan={entries:registry.specs.map((spec,index)=>({schemaId:spec.schemaId,canonicalDefinition:{path:spec.declaration,symbol:null,definitionType:'json-schema',role:'definition',visibility:'internal'},shapeFingerprints:[{hash:'sha256:'+String(index+1).repeat(64),authoritative:true,completeness:'complete',sourcePaths:[spec.declaration]}],usages:[]}))};
 const lifecycle={status:'active',rollout:'planned'};
 const entries=scan.entries.map((row,index)=>({...copy(row),familyId:registry.specs[index].familyId,version:registry.specs[index].version,aliasOf:null,replacedBy:null,releasedFingerprintSetHash:null,lifecycle:copy(lifecycle),shapePolicy:{releasedFingerprintSetHash:null,acceptedFingerprints:row.shapeFingerprints.map(s=>s.hash),authoritativeFingerprints:row.shapeFingerprints.map(s=>s.hash)}}));
 entries.push({schemaId:'xtend.release.core-evidence.v1',canonicalDefinition:{path:'contracts/release/core-evidence-v1.schema.json'},releasedFingerprintSetHash:null,lifecycle:copy(lifecycle),aliasOf:null,replacedBy:null});
 const inventory={entries,schemaFamilies:[{familyId:'xtend.release.core-evidence',tombstones:[],currentVersion:2,activeSchemaId:'xtend.release.core-evidence.v2',versions:[1,2].map(version=>({schemaId:`xtend.release.core-evidence.v${version}`,version,lifecycle:copy(lifecycle),releasedFingerprintSetHash:null}))},{familyId:registry.specs[1].familyId,tombstones:[],currentVersion:1,activeSchemaId:registry.specs[1].schemaId,versions:[{schemaId:registry.specs[1].schemaId,version:1,lifecycle:copy(lifecycle),releasedFingerprintSetHash:null}]}]};
 // Controlled schema observations describe only validator relations; these are not source evidence.
 for(const spec of registry.RUNTIME_PROFILE_FAMILIES){
  const primary={schemaId:spec.profileSelections.ssr,version:spec.primaryVersion,lifecycle:copy(lifecycle),releasedFingerprintSetHash:null};
  const versions=[...copy(spec.retainedVersions),primary];
  inventory.schemaFamilies.push({familyId:spec.familyId,currentVersion:spec.primaryVersion,activeSchemaId:spec.profileSelections.ssr,versions:copy(versions),tombstones:copy(spec.tombstones)});
  for(const version of versions){
   const fingerprint='sha256:'+require('node:crypto').createHash('sha256').update('controlled-observation:'+version.schemaId).digest('hex');
   const retained=spec.retainedGovernance.find(row=>row.schemaId===version.schemaId),authorities=retained?.authoritativeFingerprints||[];
   const shapes=authorities.length?authorities.map(hash=>({hash,authoritative:true,completeness:'complete',sourcePaths:['xtend-maraca/plan-runtime.mjs']})):[{hash:fingerprint,authoritative:false,completeness:'partial',sourcePaths:['xtend-maraca/plan-runtime.mjs']}];
   const observed={schemaId:version.schemaId,canonicalDefinition:{path:'xtend-maraca/plan-runtime.mjs',symbol:null,definitionType:'object-shape',role:'producer',visibility:'public'},shapeFingerprints:shapes,usages:[]};
   scan.entries.push(observed);entries.push({...copy(observed),familyId:spec.familyId,version:version.version,lifecycle:copy(version.lifecycle),releasedFingerprintSetHash:version.releasedFingerprintSetHash,aliasOf:null,replacedBy:null,...copy(retained?.facts||{}),shapePolicy:{acceptedFingerprints:shapes.map(row=>row.hash),authoritativeFingerprints:copy(authorities),releasedFingerprintSetHash:version.releasedFingerprintSetHash}});
  }
 }
 const context={inventory,scan,readCurrent:file=>fs.readFileSync(path.join(root,file))};
 // A proposal may be drafted before the explicit family decisions are entered.
 const proposal=registry.draft(context),reviewed={...copy(proposal),status:'reviewed-current-source'};
 for(const spec of registry.RUNTIME_PROFILE_FAMILIES)inventory.schemaFamilies.find(row=>row.familyId===spec.familyId).profileSelections=copy(spec.profileSelections);
 return{context,proposal,reviewed};
}
test('a source draft or pending tracked registration cannot authorize new contracts',()=>{
 const f=fixture();assert.equal(f.proposal.status,'proposal-only-not-authorized');assert.equal(f.proposal.publicationGuardRetired,false);
 assert.throws(()=>registry.validate(f.proposal,f.context),/pending|unreviewed/);
 const tracked=JSON.parse(fs.readFileSync(path.join(root,registry.FILE)));
 assert.throws(()=>registry.validate(tracked,f.context),tracked.status==='reviewed-current-source'?/exact reviewed declarations/:/pending|unreviewed/);
 const result=registry.validate(f.reviewed,f.context);assert.equal(result.released,false);assert.equal(result.publicationGuardRetired,false);
});
test('exact observed shapes, declarations and current accepted authority sets remain mandatory',()=>{
 for(const mutate of [f=>{f.context.inventory.entries[0].shapePolicy.acceptedFingerprints=[]},f=>{f.context.scan.entries[0].shapeFingerprints[0].authoritative=false},f=>{f.context.inventory.entries[0].canonicalDefinition.path='contracts/release/core-evidence-v1.schema.json'},f=>{f.context.scan.entries[0].shapeFingerprints[0].completeness='partial'},f=>{f.context.inventory.entries[0].releasedFingerprintSetHash='claimed-release'},f=>{f.context.inventory.releaseRecords=[{schemaId:registry.specs[0].schemaId}]}]){
  const f=fixture();mutate(f);assert.throws(()=>registry.validate(f.reviewed,f.context));
 }
});
test('source substitutions and missing, reordered or enlarged registrations fail',()=>{
 for(const mutate of [f=>{f.reviewed.registrations.pop()},f=>{f.reviewed.registrations.reverse()},f=>{f.reviewed.registrations[0].sources[0].sha256='f'.repeat(64)},f=>{f.reviewed.registrations[0].sources.pop()},f=>{f.reviewed.publicationGuardRetired=true},f=>{f.reviewed.extra=true},f=>{const original=f.context.readCurrent;f.context.readCurrent=file=>file==='scripts/release/core-auth.cjs'?Buffer.from('substituted'):original(file)}]){
  const f=fixture();mutate(f);assert.throws(()=>registry.validate(f.reviewed,f.context));
 }
});
test('retained v1 release facts and both exact active family versions cannot be rewritten',()=>{
 for(const mutate of [f=>{f.context.inventory.entries[2].releasedFingerprintSetHash='invented'},f=>{f.context.inventory.entries[2].lifecycle.status='released'},f=>{f.context.inventory.entries[2].replacedBy=registry.specs[0].schemaId},f=>{f.context.inventory.schemaFamilies[0].versions.shift()},f=>{f.context.inventory.schemaFamilies[0].currentVersion=1},f=>{f.context.inventory.schemaFamilies[1].tombstones.push({schemaId:registry.specs[1].schemaId})}]){
  const f=fixture();mutate(f);assert.throws(()=>registry.validate(f.reviewed,f.context));
 }
});

test('unreviewed real-source families and caller-supplied success markers cannot select two active Core versions',()=>{
 const os=require('node:os'),directory=fs.mkdtempSync(path.join(os.tmpdir(),'xtend-unreviewed-core-family-'));
 try{
  const familyId=registry.specs[0].familyId;
  for(const version of [1,2])fs.writeFileSync(path.join(directory,'core-'+version+'.schema.json'),JSON.stringify({$schema:'https://json-schema.org/draft/2020-12/schema',$id:familyId+'.v'+version,type:'object',additionalProperties:false,properties:{value:{type:'string'}},required:['value']}));
  const scanner=require('../../tools/schema-inventory/engine.cjs').createLegacyScanner({typescript:require('typescript'),defaultRootDir:directory});
  const scan=scanner.scanSchemaInventory({rootDir:directory}),inventory=scanner.createInventoryDocument(scan);
  const result=scanner.validateInventoryDocument(inventory,scan,{rootDir:directory,coreUnreleasedRegistration:{schemaIds:[registry.specs[0].schemaId]}});
  assert.ok(result.errors.some(error=>error.code==='multiple-current-family-version'&&error.familyId===familyId),'Only an actual authenticated private registration may permit the exact coexistent family.');
 }finally{fs.rmSync(directory,{recursive:true,force:true});}
});

test('runtime API1 coexistence names exact CSR/SSR profiles and preserves all historical versions and tombstones',()=>{
 const f=fixture(),result=registry.validate(f.reviewed,f.context);
 assert.equal(result.runtimeProfiles.length,2);
 for(const [index,spec]of registry.RUNTIME_PROFILE_FAMILIES.entries()){
  const row=f.proposal.runtimeProfiles[index];
  assert.equal(row.familyId,spec.familyId);assert.deepEqual(row.profileSelections,spec.profileSelections);
  assert.deepEqual(row.versions.slice(0,-1),spec.retainedVersions);assert.deepEqual(row.tombstones,spec.tombstones);
  assert.equal(row.versions.at(-1).releasedFingerprintSetHash,null);
  assert.equal(result.runtimeProfiles[index].primaryVersion,spec.primaryVersion);
  assert.ok(row.sources.some(source=>source.path==='xtend-maraca/native-managed-integration.mjs'));
  assert.ok(row.sources.some(source=>source.path==='xtend-maraca/native-managed-ssr-runtime.mjs'));
 }
 assert.equal(f.proposal.runtimeProfiles[0].versions.length,16);assert.equal(f.proposal.runtimeProfiles[0].tombstones.length,2);
 assert.equal(f.proposal.runtimeProfiles[1].versions.length,11);
 assert.ok(Object.isFrozen(registry.RUNTIME_PROFILE_FAMILIES));assert.ok(Object.isFrozen(registry.RUNTIME_PROFILE_FAMILIES[0].retainedVersions[0].lifecycle));
});
test('runtime profile approval fails closed for missing decisions, arbitrary successors, old release edits and tombstone loss',()=>{
 for(const mutate of [
  f=>{delete f.context.inventory.schemaFamilies[2].profileSelections},
  f=>{f.context.inventory.schemaFamilies[2].profileSelections.csr=f.context.inventory.schemaFamilies[2].profileSelections.ssr},
  f=>{f.context.inventory.schemaFamilies[2].profileSelections.extra=f.context.inventory.schemaFamilies[2].profileSelections.ssr},
  f=>{f.context.inventory.schemaFamilies[2].versions[0].releasedFingerprintSetHash=null},
  f=>{f.context.inventory.schemaFamilies[2].tombstones.pop()},
  f=>{f.context.inventory.schemaFamilies[2].versions.at(-1).lifecycle.status='deprecated'},
  f=>{f.context.inventory.entries.find(row=>row.schemaId===registry.RUNTIME_PROFILE_FAMILIES[0].profileSelections.ssr).releaseHistory=[{released:true}]},
  f=>{f.reviewed.runtimeProfiles.reverse()},
  f=>{f.reviewed.runtimeProfiles[0].schemas[0].observedFingerprints=[]},
  f=>{f.reviewed.runtimeProfiles[0].sources.pop()},
  f=>{const original=f.context.readCurrent;f.context.readCurrent=file=>file==='xtend-maraca/native-managed-integration.mjs'?Buffer.from('substituted-profile-selector'):original(file)}
 ]){const f=fixture();mutate(f);assert.throws(()=>registry.validate(f.reviewed,f.context));}
});

test('retained runtime replacement decisions, own-presence and historical authority must remain exact',()=>{
 const schemaId=registry.RUNTIME_PROFILE_FAMILIES[0].retainedVersions[0].schemaId;
 const fresh=fixture();assert.ok(fresh.context.inventory.entries.find(row=>row.schemaId===schemaId).replacementDecision);
 assert.equal(registry.validate(fresh.reviewed,fresh.context).released,false);
 for(const mutate of [
  entry=>{delete entry.replacementDecision},
  entry=>{entry.replacementDecision.rationale+=' rewritten'},
  entry=>{entry.replacedBy=null},
  entry=>{entry.history=[]},
  entry=>{entry.releaseHistory=[]},
  entry=>{delete entry.aliasOf}
 ]){const f=fixture();mutate(f.context.inventory.entries.find(row=>row.schemaId===schemaId));assert.throws(()=>registry.validate(f.reviewed,f.context),/retained runtime governance/);}
 const f=fixture(),entry=f.context.inventory.entries.find(row=>row.schemaId===schemaId),observed=f.context.scan.entries.find(row=>row.schemaId===schemaId),hash='sha256:'+'f'.repeat(64);
 for(const row of [entry,observed])row.shapeFingerprints[0].hash=hash;
 entry.shapePolicy.acceptedFingerprints=[hash];entry.shapePolicy.authoritativeFingerprints=[hash];
 assert.throws(()=>registry.validate(f.reviewed,f.context),/retained runtime authority/);
});


test('Strict family validation rejects pure registration results and forged Core contexts before scanner calls',()=>{
 const f=fixture(),approved=registry.validate(f.reviewed,f.context);
 assert.equal(approved.runtimeProfiles.length,2);
 const suite=require('./schema_inventory_suite.js');
 let scannerCalls=0,providerReads=0;
 const fakeContext={inventory:f.context.inventory,scan:f.context.scan,
  provider:{provenance(){providerReads++;return{profile:'xtend.npm.core-only.v1'};}},
  scanner:{assertCoreUnreleasedContracts(){scannerCalls++;return approved;}}};
 for(const context of [fakeContext,{...fakeContext,coreUnreleasedRegistration:approved},approved]){
  assert.throws(()=>suite.runSchemaInventorySuite({coreContext:context}),/Original branded Core schema context required/);
 }
 assert.equal(scannerCalls,0);assert.equal(providerReads,0);
 assert.throws(()=>suite.runSchemaInventorySuite({inventory:f.context.inventory,scan:f.context.scan,coreUnreleasedRegistration:approved}),/Branded Core schema context required/);
});

test('matching caller-edited declarations cannot authorize a foreign runtime profile selection',()=>{
 const f=fixture(),foreign=registry.RUNTIME_PROFILE_FAMILIES[1].profileSelections.ssr;
 f.context.inventory.schemaFamilies.find(row=>row.familyId===registry.RUNTIME_PROFILE_FAMILIES[0].familyId).profileSelections.csr=foreign;
 f.reviewed.runtimeProfiles[0].profileSelections.csr=foreign;
 assert.throws(()=>registry.validate(f.reviewed,f.context),/runtime profile selections differ/);
});
