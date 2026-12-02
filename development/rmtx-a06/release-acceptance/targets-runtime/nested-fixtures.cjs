'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const fixtureApi=require('./fixtures.cjs');
const nestedSource=[
  "import {RMT,model,input,item} from '@ccslabs/xtend/rmt-language/rmtx';",
  'export default <RMT.Program id="a0664.nested">',
  '<RMT.State id="catalog" type="object" initial={{items:[',
  '{id:1,products:[{id:1,title:"n-n",images:["front","back"],selectedImageId:"front",sort:"recent",enabled:true},{id:"1",title:"n-s",images:["front","back"],selectedImageId:"front",sort:"recent",enabled:true}]},',
  '{id:"1",products:[{id:1,title:"s-n",images:["front","back"],selectedImageId:"front",sort:"recent",enabled:true}]}]}}/>',
  '<RMT.State id="capture" type="object" initial={{groupId:null,productId:null,value:"",kind:""}}/>',
  '<RMT.Action id="catalog.replace"><RMT.Input name="catalog" type="object"/><RMT.Reduce state="catalog" value={input.catalog}/></RMT.Action>',
  '<RMT.Action id="image.select"><RMT.Input name="groupId" type="json"/><RMT.Input name="productId" type="json"/><RMT.Input name="imageId" type="string"/><RMT.Reduce state="capture" path="groupId" value={input.groupId}/><RMT.Reduce state="capture" path="productId" value={input.productId}/><RMT.Reduce state="capture" path="value" value={input.imageId}/><RMT.Reduce state="capture" path="kind" value="image"/></RMT.Action>',
  '<RMT.Action id="reviews.sort"><RMT.Input name="groupId" type="json"/><RMT.Input name="productId" type="json"/><RMT.Input name="sort" type="string"/><RMT.Reduce state="capture" path="groupId" value={input.groupId}/><RMT.Reduce state="capture" path="productId" value={input.productId}/><RMT.Reduce state="capture" path="value" value={input.sort}/><RMT.Reduce state="capture" path="kind" value="reviews"/></RMT.Action>',
  '<RMT.Repeat from={model.catalog.items} keyBy={item.id}><RMT.Repeat from={item.products} keyBy={item.id}>',
  '<RMT.Surface id="product" component="article" present={item.enabled}>',
  '<RMT.Lane name="visible"><RMT.Mount target="product"/><RMT.Hydrate target="product"/></RMT.Lane>',
  '<RMT.View><RMT.Element tag="output" attributes={{"data-nested-title":item.title}}><RMT.Text value={item.title}/></RMT.Element></RMT.View>',
  '<RMT.Surface id="gallery" component="div"><RMT.XTension id="product-gallery" provider="react-product-gallery" owner="product" lane="visible" props={{images:item.images,selectedImageId:item.selectedImageId,context:{displayId:item.title,flags:[true]}}} intents={{selectImage:{action:"image.select",payload:{imageId:"imageId"},keys:{groupId:0,productId:1}}}}/></RMT.Surface>',
  '<RMT.Surface id="reviews" component="div"><RMT.XTension id="product-reviews" provider="vue-product-reviews" owner="product" lane="idle" props={{productId:item.title,sort:item.sort}} intents={{changeSort:{action:"reviews.sort",payload:{sort:"order"},keys:{groupId:0,productId:1}}}}/></RMT.Surface>',
  '</RMT.Surface></RMT.Repeat></RMT.Repeat></RMT.Program>;'
].join('\n');

async function createNestedFixture(directory,sourceProfile,outputDir){
  assert.ok([3,8].includes(sourceProfile));
  fs.mkdirSync(directory,{recursive:true});
  const source=sourceProfile===3?fs.readFileSync(path.join(fixtureApi.rootDir,'development/rmtx-a06/keyed-profile/source.rmtx'),'utf8'):nestedSource;
  const entry=path.join(directory,'entry.rmtx');fs.writeFileSync(entry,source);
  const fixture={entry,authoring:entry,sourceProfile,projectMode:'standalone',nativeOnly:false,files:{'entry.rmtx':fixtureApi.hash(source)}};
  const input=sourceProfile===3?await require('../../keyed-profile/reference.cjs').createInput(outputDir):await fixtureApi.createInput(fixture,outputDir);
  input.source=path.relative(fixtureApi.rootDir,entry).replaceAll('\\','/');input.rmtxSyntaxVersion=sourceProfile+'.0.0';
  return {fixture,input,expectedHosts:6,bootstrapFile:'nested-bootstrap.mjs',scenarios:['resume','replay-string-product','replay-number-product','reorder','renew','presence','empty','wrong-parent','invalid-batch','cancel'],
    client:{captureState:sourceProfile===3?'intentCapture':'capture',profile:sourceProfile,firstLabel:sourceProfile===3?'numeric':'n-n'},
    prepareServerState(state){state.catalog.items[0].products[0].selectedImageId='back';},
    assertNode(document){assert.equal(document.querySelectorAll('select').length,6);},
    assertResult:(scenario,result,resume)=>assertNestedResult(sourceProfile,scenario,result,resume)};
}
function assertNestedResult(sourceProfile,scenario,result,resume){
  assert.ok([3,8].includes(sourceProfile));
  assert.ok(result&&typeof result==='object');
  assert.equal(result.disposedCommandRejected,true);assert.equal(result.disposedStateUnchanged,true);
  if(['resume','replay-string-product','replay-number-product','reorder','renew','presence','empty'].includes(scenario)){
    assert.equal(result.error,undefined,JSON.stringify(result));
    assert.equal(result.report.schema,'xtend.maraca.xtension-ssr-report.v3');
    assert.equal(result.report.status,'resumed');
    assert.deepEqual(result.report.phases,['verified','restored','adopted','replayed']);
    if(['renew','presence','empty'].includes(scenario)){
      const proof=result.lifecycle,message=JSON.stringify({sourceProfile,scenario,loads:result.loads,lifecycle:proof});
      assert.equal(proof?.schema,'xtend.rmtx.target-nested-lifecycle-proof.v1',message);assert.equal(proof.apiVersion,'1.0.0',message);
      assert.deepEqual(proof.initial,{loads:2,loadFrameworks:proof.initial.loadFrameworks,selects:6},message);
      assert.deepEqual([...proof.initial.loadFrameworks].sort(),['react','vue'],message);
      const empty=scenario==='empty',retired=empty?6:2,preserved=6-retired;
      assert.deepEqual(proof.retired,{loads:2,loadFrameworks:proof.initial.loadFrameworks,selects:preserved,retired,preserved},message);
      assert.deepEqual(proof.restored,{loads:empty?4:2,loadFrameworks:proof.restored.loadFrameworks,selects:6,fresh:retired,preserved},message);
      assert.deepEqual(proof.restored.loadFrameworks.slice(0,2),proof.initial.loadFrameworks,message);
      assert.deepEqual(proof.restored.loadFrameworks.slice(2).sort(),empty?['react','vue']:[],message);
      assert.equal(result.loads,proof.restored.loads,message);
    }else assert.equal(result.loads,2,JSON.stringify({sourceProfile,scenario,result}));
    if(scenario.startsWith('replay-')){
      const numeric=scenario==='replay-number-product';
      const expected=sourceProfile===3?(numeric?['h',1]:['g','1']):(numeric?['1',1]:[1,'1']);
      assert.deepEqual(result.expectedKeys,expected,'Actual selected source3/8 two-level address must retain both key types.');
      assert.deepEqual([result.capture.groupId,result.capture.productId],expected);
      assert.equal(result.capture.kind,numeric?'image':'reviews');
      assert.equal(result.capture.value,numeric?'back':'rating');
      assert.equal(result.report.replayedIntents,1,'The duplicate early event must execute once.');
    }else assert.equal(result.report.replayedIntents,0);
    if(scenario==='reorder')assert.equal(result.reordered,true);
    if(scenario==='renew'||scenario==='presence'){assert.equal(result.renewed,true,JSON.stringify(result));assert.equal(result.staleScopedOwnerFenced,true);}
    else if(scenario==='empty'){assert.equal(result.emptyRestored,true);assert.equal(result.staleScopedOwnerFenced,true);}
    else assert.equal(result.preserved,true,'Real server and keyed framework nodes must remain identical.');
  }else{
    assert.ok(['wrong-parent','invalid-batch','cancel'].includes(scenario),'Unknown scoped scenario.');
    assert.equal(typeof result.error,'string');assert.ok(result.error);
    if(scenario==='invalid-batch'||scenario==='wrong-parent')assert.equal(result.commits,resume.baselineCommits,'An invalid later event cannot publish a partial earlier replay.');
    if(scenario==='cancel'){assert.equal(result.loads,0);assert.equal(result.commits,0);assert.equal(result.preserved,true);}
  }
}
module.exports={createNestedFixture,nestedSource,assertNestedResult};
