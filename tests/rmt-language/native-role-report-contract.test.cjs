// SPDX-License-Identifier: Apache-2.0
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const contract=require('../../development/rmtx-a06/native-component-catalog/acceptance/role-report-contract.cjs');
const catalog=require('../../tools/rmt-language/rmtx-native-components-v2.json');
test('portable ledger and closed report validator offer the identical complete 47-role member surface',async()=>{
 const ledger=await import('../../development/rmtx-a06/native-component-catalog/acceptance/role-ledger.mjs');assert.equal(catalog.components.length,47);
 for(const row of catalog.components)for(const category of contract.NATIVE_ROLE_CATEGORIES)assert.deepEqual(ledger.offeredRoleMembers(row,category),contract.offeredRoleMembers(row,category),row.tag+'/'+category);
});
test('diagnostic reports, historical matrices and flags-only claims cannot become role acceptance',()=>{
 for(const report of [{schema:'xtend.rmtx.native-role-debug.v1',apiVersion:'1.0.0',passed:true,complete:false,acceptedForRelease:false},require('../../development/rmtx-a06/native-component-catalog/matrix.v2.json'),{schema:contract.NATIVE_ROLE_ACCEPTANCE_SCHEMA,apiVersion:'1.0.0',passed:true,acceptedForRelease:false,roles:catalog.components.map(row=>({tag:row.tag,verification:'verified',remainingMembers:[]}))}]){const validation=contract.validateRoleReport(report,{rootDir:require('node:path').resolve(__dirname,'../..'),node:process.version});assert.equal(validation.valid,false);assert.ok(validation.errors.length>0);}
});
test('role acceptance refuses accessor and executable evidence before inspecting a claimed success',()=>{
 let accessed=false;const report={apiVersion:'1.0.0',passed:true,acceptedForRelease:false};Object.defineProperty(report,'schema',{enumerable:true,get(){accessed=true;return contract.NATIVE_ROLE_ACCEPTANCE_SCHEMA;}});assert.equal(contract.validateRoleReport(report,{rootDir:process.cwd(),node:process.version}).valid,false);assert.equal(accessed,false);
 const executable={schema:contract.NATIVE_ROLE_ACCEPTANCE_SCHEMA,apiVersion:'1.0.0',passed:true,acceptedForRelease:false,proof(){return true}};assert.equal(contract.validateRoleReport(executable,{rootDir:process.cwd(),node:process.version}).valid,false);
});
