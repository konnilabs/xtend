// SPDX-License-Identifier: Apache-2.0
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const serviceMembers=require('./service-members.cjs');
const API_VERSION='1.0.0',SCHEMA='xtend.rmtx.native-role-acceptance.v1';
const CATEGORIES=Object.freeze(['metadata','definition','attributes','properties','events','commands','state','slotsAndOwnership','resources','classicCompatibility','browserLifecycle']);
const DIMENSIONS=Object.freeze({metadata:['identity','sourceGraph','typedContract','pureImport'],definition:['implementation'],state:['modelOwned','ephemeralOnly','noClassicWrites','validatedModelReturn'],slotsAndOwnership:['owner','foreignOwner','generation'],classicCompatibility:['sharedImplementation','managedIsolation'],browserLifecycle:['suspend','resume','dispose','lateWork']});
const CAT_FILE='tools/rmt-language/rmtx-native-components-v2.json';
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function offered(component,category){
 if(component.role==='service' && serviceMembers.members[component.tag]?.[category])return [...serviceMembers.members[component.tag][category]].sort();
 if(component.role==='demo'&&['definition','properties','events','commands','state','resources'].includes(category))return[];
 if(component.role==='demo'&&category==='slotsAndOwnership')return ['authorChildren','foreignRoot','nativeRejection',...(component.slots||[]).map(name=>'slot:'+name)].sort();
 if(component.role==='demo'&&category==='classicCompatibility')return ['originalImplementation','nativeRejection'].sort();
 if(component.role==='demo'&&category==='browserLifecycle')return ['hydrate','disconnect','reconnect','authorHooks'].sort();
 if(['attributes','properties','events','commands'].includes(category))return Object.keys(component[category]||{}).sort();
 if(category==='resources')return[...component.capabilities||[]].sort();
 if(category==='slotsAndOwnership')return[...DIMENSIONS.slotsAndOwnership,...(component.slots||[]).map(name=>'slot:'+name)].sort();
 if(category==='browserLifecycle'&&component.role==='service')return[];
 return[...DIMENSIONS[category]||[]].sort();
}
function record(value){return!!value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Reflect.ownKeys(value).every(key=>typeof key==='string'&&Object.hasOwn(Object.getOwnPropertyDescriptor(value,key),'value'));}
function strings(value){return Array.isArray(value)&&value.every(x=>typeof x==='string'&&x.length>0)&&new Set(value).size===value.length;}
function safeData(value,depth=0,budget={nodes:0}){
 if(++budget.nodes>250000||depth>64)throw Error('Role report exceeds its bounded data envelope');
 if(value===null||typeof value==='boolean'||typeof value==='string'){if(typeof value==='string'&&value.length>32768)throw Error('Role report string exceeds its bound');return;}
 if(typeof value==='number'){if(!Number.isFinite(value))throw Error('Role report numbers must be finite');return;}
 if(Array.isArray(value)){if(value.length>50000||Object.getPrototypeOf(value)!==Array.prototype||Reflect.ownKeys(value).some(key=>typeof key!=='string'||key!=='length'&&!/^(?:0|[1-9][0-9]*)$/u.test(key)))throw Error('Role report arrays must be closed data');for(let index=0;index<value.length;index++){const descriptor=Object.getOwnPropertyDescriptor(value,String(index));if(!descriptor||!Object.hasOwn(descriptor,'value'))throw Error('Role report arrays cannot contain holes or accessors');safeData(descriptor.value,depth+1,budget);}return;}
 if(!record(value))throw Error('Role reports cannot contain objects, functions or accessors');
 for(const descriptor of Object.values(Object.getOwnPropertyDescriptors(value)))safeData(descriptor.value,depth+1,budget);
}
function closed(value,keys,label){if(!record(value)||Object.keys(value).some(key=>!keys.includes(key)))throw Error(label+' has unknown fields');}

function validateRoleReport(report,{rootDir=path.resolve(__dirname,'../../../..'),node}={}){
 const errors=[];
 try{
  safeData(report);closed(report,['schema','apiVersion','node','browserVersion','browserMode','passed','acceptedForRelease','catalog','sourcePins','typeCheck','prerequisites','suites','roles','tests'],'Role report');
  if(!record(report)||report.schema!==SCHEMA||report.apiVersion!==API_VERSION||report.passed!==true||report.acceptedForRelease!==false)throw Error('A successful explicit native-role report v1 is required');
  if(typeof report.node!=='string'||node!==undefined&&report.node!==node||typeof report.browserVersion!=='string'||!report.browserVersion||report.browserMode!=='chromium-real-api')throw Error('The exact Node lane and actual Chromium execution are required');
  const root=fs.realpathSync(rootDir),catalogBytes=fs.readFileSync(path.join(root,CAT_FILE)),catalog=JSON.parse(catalogBytes);
  closed(report.catalog,['file','sha256','schema','apiVersion'],'Role catalog');
  if(report.catalog?.file!==CAT_FILE||report.catalog.sha256!==hash(catalogBytes)||report.catalog.schema!==catalog.schema||report.catalog.apiVersion!==catalog.apiVersion||catalog.components.length!==47)throw Error('The complete current 47-role catalog must be pinned');
  if(!Array.isArray(report.sourcePins)||!report.sourcePins.length)throw Error('Actual source pins are required');
  const pinned=new Map();
  for(const row of report.sourcePins){
   closed(row,['file','sha256'],'Source pin');
   if(!record(row)||typeof row.file!=='string'||row.file.includes('\\')||path.isAbsolute(row.file)||row.file.split('/').some(x=>!x||x==='.'||x==='..')||!/^[a-f0-9]{64}$/u.test(row.sha256)||pinned.has(row.file))throw Error('Source pins must be unique safe repository files');
   const target=fs.realpathSync(path.join(root,row.file));if(!target.startsWith(root+path.sep)||!fs.statSync(target).isFile()||hash(fs.readFileSync(target))!==row.sha256)throw Error('A role input changed: '+row.file);
   pinned.set(row.file,row.sha256);
  }
  const needed=[CAT_FILE,'components/manifest.json','tools/rmt-language/rmtx-native-components-v2.generated.d.ts','tests/components/native-role-ui.test.mjs','tests/components/native-role-platform-services.test.mjs','development/rmtx-a06/native-component-catalog/acceptance/role-ledger.mjs','development/rmtx-a06/native-component-catalog/acceptance/role-report-contract.cjs','development/rmtx-a06/native-component-catalog/roles-test.cjs','development/rmtx-a06/native-component-catalog/acceptance/service-members.cjs','tests/components/native-role-metadata.test.mjs','tests/components/surface-bounds-limits.test.mjs','package-lock.json','development/rmtx-a06/native-component-catalog/acceptance/ui-runtime.mjs'];
  for(const component of catalog.components)for(const file of [component.module,component.managedModule,...(component.dependencies||[]).map(x=>x.module)].filter(Boolean))needed.push(file);
  for(const file of needed)if(!pinned.has(file))throw Error('Required role implementation/type input is not pinned: '+file);
  closed(report.typeCheck,['passed','strict','skipLibCheck','tags','typescript','qualificationSha256','diagnostics'],'Type qualification');
  if(!record(report.typeCheck)||report.typeCheck.passed!==true||report.typeCheck.strict!==true||report.typeCheck.skipLibCheck!==false||report.typeCheck.diagnostics!==0||!/^[a-f0-9]{64}$/u.test(report.typeCheck.qualificationSha256)||!equal([...report.typeCheck.tags||[]].sort(),catalog.components.map(c=>c.tag).sort()))throw Error('Actual strict complete-tag TypeScript qualification is required');
  if(!Array.isArray(report.suites)||report.suites.length!==3||!equal(report.suites.map(s=>s.id).sort(),['metadata','platform-services','ui']))throw Error('The actual metadata, UI and platform/service suites must all execute');
  const declarations=new Map(),executions=new Map(),caseResults=new Map();
  for(const suite of report.suites){
   closed(suite,['id','file','mode','cases','ledger','passed','pageErrors','consoleErrors'],'Role suite');
   if(suite.mode!==(suite.id==='metadata'?'node':'chromium-real-api')||suite.file!==({'metadata':'tests/components/native-role-metadata.test.mjs','ui':'tests/components/native-role-ui.test.mjs','platform-services':'tests/components/native-role-platform-services.test.mjs'})[suite.id]||suite.pageErrors?.length||suite.consoleErrors?.length)throw Error('Role suite requires its exact source, actual mode and error-free browser');
   if(!['metadata','ui','platform-services'].includes(suite.id)||!pinned.has(suite.file)||!Array.isArray(suite.cases)||!suite.cases.length||suite.passed!==true||!record(suite.ledger)||suite.ledger.schema!=='xtend.rmtx.native-role-case-ledger.v1'||suite.ledger.apiVersion!==API_VERSION)throw Error('A complete successful source-pinned role suite is required');
   closed(suite.ledger,['schema','apiVersion','declared','executed'],'Role ledger');
   for(const result of suite.cases){closed(result,['name','passed'],'Role case result');if(!record(result)||typeof result.name!=='string'||result.passed!==true||result.skipped||caseResults.has(result.name))throw Error('Every role case must run successfully without skips');caseResults.set(result.name,result);}
   for(const item of suite.ledger.declared||[]){closed(item,['tag','category','members','id','name'],'Declared role case');if(!record(item)||!strings(item.members)||!item.members.length||!CATEGORIES.includes(item.category)||typeof item.tag!=='string'||typeof item.id!=='string'||item.name!==`native role ${item.tag} / ${item.category} / ${item.id}`||declarations.has(item.name))throw Error('Invalid or duplicate declared member case');declarations.set(item.name,item);}
   for(const item of suite.ledger.executed||[]){closed(item,['tag','category','members','id','name','assertions','passed'],'Executed role case');const declaration=declarations.get(item.name);if(!declaration||!caseResults.has(item.name)||item.passed!==true||!Number.isSafeInteger(item.assertions)||item.assertions<item.members.length||!equal(item.members,declaration.members)||item.tag!==declaration.tag||item.category!==declaration.category||executions.has(item.name))throw Error('A member claim lacks its actual successful assertion body');executions.set(item.name,item);}
  }
  if(declarations.size!==executions.size||declarations.size!==caseResults.size)throw Error('Every declared role assertion must actually execute');
  const tags=catalog.components.map(c=>c.tag).sort();
  if(!Array.isArray(report.roles)||!equal(report.roles.map(c=>c.tag).sort(),tags)||new Set(report.roles.map(c=>c.tag)).size!==47)throw Error('Every role must occur exactly once');
  for(const component of catalog.components){
   const row=report.roles.find(x=>x.tag===component.tag);closed(row,['tag','role','features'],'Observed role');if(!record(row)||row.role!==component.role||!record(row.features)||!equal(Object.keys(row.features).sort(),[...CATEGORIES].sort()))throw Error('Role categories are not complete: '+component.tag);
   for(const category of CATEGORIES){
    const feature=row.features[category],members=offered(component,category),cases=[...executions.values()].filter(item=>item.tag===component.tag&&item.category===category),covered=[...new Set(cases.flatMap(item=>item.members))].sort();
    closed(feature,['offeredMembers','executedMembers','remainingMembers','verification','evidenceCases','notApplicableReason'],'Role feature');
    if(!record(feature)||!equal(feature.offeredMembers,members)||!equal(feature.executedMembers,covered)||!equal(feature.remainingMembers,members.filter(member=>!covered.includes(member)))||covered.some(member=>!members.includes(member))||!equal(feature.evidenceCases,cases.map(c=>c.name).sort()))throw Error('Member coverage differs from executed cases: '+component.tag+'/'+category);
    if(!members.length){if(feature.verification!=='not-applicable'||typeof feature.notApplicableReason!=='string'||!feature.notApplicableReason.trim()||covered.length)throw Error('An empty/nonproductive surface needs explicit justified N/A');}
    else if(feature.verification!=='verified'||feature.remainingMembers.length||!cases.length)throw Error('A complete advertised member surface remains unverified: '+component.tag+'/'+category);
   }
  }
  for(const item of executions.values())if(!tags.includes(item.tag))throw Error('A non-catalog role was claimed');
  if(!Array.isArray(report.prerequisites)||report.prerequisites.length!==1)throw Error('The actual bounds regression prerequisite must execute');
  const prerequisite=report.prerequisites[0],prerequisiteFile='tests/components/surface-bounds-limits.test.mjs';
  closed(prerequisite,['schema','id','file','sourceSha256','node','cases'],'Role prerequisite');
  const expectedPrerequisiteNames=[...fs.readFileSync(path.join(root,prerequisiteFile),'utf8').matchAll(/test\('([^']+)'/gu)].map(match=>match[1]).sort();
  if(prerequisite.schema!=='xtend.rmtx.native-role-prerequisite.v1'||prerequisite.id!=='surface-bounds-limits-v1'||prerequisite.file!==prerequisiteFile||prerequisite.sourceSha256!==pinned.get(prerequisiteFile)||prerequisite.node!==report.node||!expectedPrerequisiteNames.length||!Array.isArray(prerequisite.cases)||!equal(prerequisite.cases.map(row=>row.name).sort(),expectedPrerequisiteNames))throw Error('Exact actual bounds regression cases are required');
  for(const row of prerequisite.cases){closed(row,['name','passed'],'Prerequisite case');if(row.passed!==true)throw Error('Bounds regression prerequisite failed');}
  const totalCases=caseResults.size+prerequisite.cases.length;
  const tests=report.tests;closed(tests,['tests','pass','fail','cancelled','skipped','todo'],'Role counts');if(!record(tests)||tests.tests!==totalCases||tests.pass!==totalCases||['fail','cancelled','skipped','todo'].some(key=>tests[key]!==0))throw Error('Exact no-skip role execution counts are required');
  return{valid:true,errors:[],roles:report.roles,tests:tests.tests};
 }catch(error){errors.push(error.message);return{valid:false,errors};}
}
module.exports={NATIVE_ROLE_ACCEPTANCE_API_VERSION:API_VERSION,NATIVE_ROLE_ACCEPTANCE_SCHEMA:SCHEMA,NATIVE_ROLE_CATEGORIES:CATEGORIES,offeredRoleMembers:offered,validateRoleReport};
