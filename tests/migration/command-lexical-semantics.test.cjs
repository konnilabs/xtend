'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),zlib=require('node:zlib'),ts=require('typescript');
const expectedSchema=require('../../tools/schema-inventory/command-lexical-overlay.json').schemaId;
const {createRequire}=require('node:module');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'../..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const canonical=fs.readFileSync(path.join(root,'xtend-maraca/plan-runtime.mjs'),'utf8'),output=zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'fixtures/command-runtime-d1.mjs.gz'))).toString();
// Retained historical D1 fixture plus separately bound current canonical generation.
// Reproduce the current Core production bytes from the bound inputs.
// Frozen migration and Demo observations have independent pins below.
const currentCoreGeneration = Object.freeze({
  canonicalSha256: 'a04f7d8b0ea295c3e6b25b0433e2cd658712168e30fb52a5f8cca7db671e0118',
  builderSha256: 'efd82c2cbbc0009d96549060f4db0694042877864dd9058783c0936127949a7d',
  packageLockSha256: '5b88b0e9d680a57942833499e69a2e513dc2066b3b67d64a567642c2f3fe7931',
  terserVersion: '5.51.3',
  typescriptVersion: '5.9.3',
  outputSha256: '00ce9efb8a2fe5939168297070517ea2ef84d4044a547458beba6c844682d1d9'
});
const historicalDemoOutputHash = require('../../tools/schema-inventory/current-pair-contract.cjs').generatedMirrors().sourceHashes['products/rmt-maraca-kernel-orchestration/site/build/runtime/xtend-maraca-plan-runtime.mjs'];
const currentOutputHash = currentCoreGeneration.outputSha256;
function findFunction(source,name){const file=ts.createSourceFile('actual.mjs',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS),found=[];function visit(n){if(ts.isFunctionDeclaration(n)&&n.name?.text===name)found.push(n);ts.forEachChild(n,visit);}visit(file);assert.equal(found.length,1,name);return found[0];}
function extract(source,name){return findFunction(source,name).getText();}
const builderPath=path.join(root,'xtend-maraca/index.js');
const builder=fs.readFileSync(builderPath,'utf8');
function productionMinifier(terser){
 const minify=extract(builder,'minifyCopiedMaracaRuntimeAssets');
 return new Function('fs','require','requireOptional','hashText',minify+';return minifyCopiedMaracaRuntimeAssets;')(
  fs,createRequire(builderPath),()=>({available:true,module:terser}),sha
 );
}
function adapters(source){return new Function(extract(source,'asRecord')+';const SYSTEM_REFRESH_COMMAND="xtend.system.refresh";function recordLegacyAdapter(){};function dispatchCommand(envelope){return envelope};'+extract(source,'render')+';'+extract(source,'refresh')+';return {render,refresh};')();}
function checkAdapters(api){for(const name of ['render','refresh']){for(const input of [undefined,null,'bad',[],0])assert.deepEqual(api[name](input),{schema:expectedSchema,command:'xtend.system.refresh',metadata:{operation:'maraca.'+name}});const input={operation:'custom.operation',correlationId:'fixed',extra:7};assert.deepEqual(api[name](input),{schema:expectedSchema,command:'xtend.system.refresh',metadata:input});assert.deepEqual(input,{operation:'custom.operation',correlationId:'fixed',extra:7});}}
function check(source){checkAdapters(adapters(source));}
async function checkProductionAdapters(source,directory){
 // Keep the minified module's full lexical scope and observe the exact object at
 // dispatch. Local binding names can change even when Terser keeps function names.
 const dispatch=findFunction(source,'dispatchCommand');
 const filename=path.join(directory,'command-probe.mjs');
 fs.writeFileSync(filename,source.slice(0,dispatch.body.getStart())+`{return ${dispatch.parameters[0].name.getText()};}`+source.slice(dispatch.body.end));
 for(const dependency of ['abort-boundary.mjs','fastpass.mjs','fastpass-contract.js','native-owned-io-runtime.mjs']){
  fs.copyFileSync(path.join(root,'xtend-maraca',dependency),path.join(directory,dependency));
 }
 const {createMaracaPlanRuntime}=await import(pathToFileURL(filename).href);
 checkAdapters(createMaracaPlanRuntime());
}
test('digest-bound historical D1 fixture and current canonical adapters preserve command construction',()=>{assert.equal(sha(output),'16e583631727612eac9922c20a24d078a30af0b10b43306fb3d8ee2f7b12673c');assert.equal(sha(canonical),currentCoreGeneration.canonicalSha256);check(canonical);check(output);});
test('schema default-operation metadata-spread and caller-override mutations fail',()=>{const body=extract(canonical,'render');for(const mutate of [s=>s.replace("schema: 'xtend.rmt.command.v1'","schema: 'wrong'"),s=>s.replace("|| 'maraca.render'","|| 'wrong.render'"),s=>s.replace('...asRecord(metadata),',''),s=>s.replace("asRecord(metadata).operation || 'maraca.render'","'maraca.render'")]){const bad=mutate(body);assert.notEqual(bad,body);assert.throws(()=>check(canonical.replace(body,bad)));}});
test('actual production minifier reproduces separately bound current Core bytes and command semantics',async t=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'command-reproduction-'));
 t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
 const filename=path.join(temp,'runtime.mjs');
 fs.writeFileSync(filename,canonical);
 assert.equal(sha(canonical),currentCoreGeneration.canonicalSha256);
 assert.equal(sha(builder),currentCoreGeneration.builderSha256);
 assert.equal(sha(fs.readFileSync(path.join(root,'package-lock.json'))),currentCoreGeneration.packageLockSha256);
 assert.equal(require('terser/package.json').version,currentCoreGeneration.terserVersion);
 assert.equal(ts.version,currentCoreGeneration.typescriptVersion);
 const asset={fileName:'runtime/xtend-maraca-plan-runtime.mjs',path:filename,sha256:sha(canonical),integrity:`sha256:${sha(canonical)}`};
 await productionMinifier(require('terser'))({profile:'production',rootDir:root},[asset]);
 const current=fs.readFileSync(filename,'utf8');
 assert.match(currentOutputHash,/^[a-f0-9]{64}$/);
 assert.equal(sha(current),currentOutputHash);
 assert.notEqual(sha(current),sha(output));
 assert.notEqual(sha(current),historicalDemoOutputHash);
 assert.equal(asset.bytes,Buffer.byteLength(current));
 assert.equal(asset.sha256,currentOutputHash);
 assert.equal(asset.integrity,`sha256:${currentOutputHash}`);
 await checkProductionAdapters(current,temp);
});
test('actual production minifier rejects missing code',async()=>{
 const minify=productionMinifier({minify:async()=>({})});
 await assert.rejects(minify({profile:'production',rootDir:root},[{fileName:'runtime/input.mjs',path:path.join(root,'xtend-maraca/plan-runtime.mjs')}]),/Terser did not return code/);
});

test('frozen Demo generation and historical fixtures remain separate from current Core',()=>{
  assert.equal(historicalDemoOutputHash,'0b2dabe143dc23d1e3e199a05d9f8b39457b105491243264ae5c31bc77560192');
  assert.equal(sha(output),'16e583631727612eac9922c20a24d078a30af0b10b43306fb3d8ee2f7b12673c');
  assert.notEqual(currentOutputHash,historicalDemoOutputHash);
});
