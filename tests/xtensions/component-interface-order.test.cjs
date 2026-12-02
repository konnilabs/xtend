// SPDX-License-Identifier: Apache-2.0
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const capture=require('../../tools/xtensions/component-interface-build');
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const root=path.resolve(__dirname,'../..');
for(const reversed of [false,true])test('actual provider capture orders local paths independently of IDs and '+(reversed?'reversed':'original')+' interface order',async()=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'xtend-component-order-'));
  try{
    const interfaces=[];
    for(const [framework,module]of [['react','./z-react.mjs'],['vue','./a-vue.mjs']]){
      const definition=JSON.parse(fs.readFileSync(path.join(root,'development/rmtx-a06/providers',framework+'.interface.json'),'utf8'));
      const source='export function createComponent(){return function Captured(){return null;};}\n';
      definition.entry.module=module;definition.entry.sha256=sha(source);
      fs.writeFileSync(path.join(directory,module),source);
      const bytes=JSON.stringify(definition),file='./'+framework+'.json';fs.writeFileSync(path.join(directory,file),bytes);
      interfaces.push({file,sha256:sha(bytes)});
    }
    if(reversed)interfaces.reverse();
    // Calls the real Rollup AST/provider graph capture; no fake capture port and
    // no evaluation of trusted component factories is needed to prove provenance.
    const result=await capture.captureComponentInterfaces({rootDir:directory,interfaces});
    assert.equal(result.apiVersion,capture.COMPONENT_INTERFACE_BUILD_API_VERSION);
    const expected=reversed?['vue-product-reviews','react-product-gallery']:['react-product-gallery','vue-product-reviews'];
    assert.deepEqual(result.records.map(row=>row.definition.providerId),expected,'The retained caller record order must stay unchanged.');
    const modules=Object.fromEntries(result.records.map(row=>[row.definition.providerId,row.definition.entry.module]));
    assert.deepEqual(modules,{'react-product-gallery':'./z-react.mjs','vue-product-reviews':'./a-vue.mjs'});
    for(const row of result.records)assert.equal(row.moduleSha256,row.definition.entry.sha256);
    fs.appendFileSync(path.join(directory,'z-react.mjs'),'// altered bytes\n');
    await assert.rejects(capture.captureComponentInterfaces({rootDir:directory,interfaces}),/Provider code differs from its interface pin/);
  }finally{fs.rmSync(directory,{recursive:true,force:true});}
});
