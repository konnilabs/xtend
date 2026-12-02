// SPDX-License-Identifier: Apache-2.0
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),http=require('node:http');
const {spawnSync}=require('node:child_process'),{createRequire}=require('node:module');
const {offeredRoleMembers,validateRoleReport,NATIVE_ROLE_CATEGORIES}=require('./acceptance/role-report-contract.cjs');
const root=path.resolve(__dirname,'../../..'),sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const suiteDefinitions=[{id:'metadata',file:'tests/components/native-role-metadata.test.mjs',mode:'node'},{id:'ui',file:'tests/components/native-role-ui.test.mjs',mode:'chromium-real-api'},{id:'platform-services',file:'tests/components/native-role-platform-services.test.mjs',mode:'chromium-real-api'}];
function read(file){return fs.readFileSync(path.join(root,file),'utf8');}
function json(value){return JSON.stringify(value,null,2)+'\n';}
const testEngine=`const tests=[],after=[];function test(name,fn){tests.push({name,fn});}test.after=fn=>after.push(fn);globalThis.__runRoleTests=async()=>{const cases=[],selected=diagnosticPattern?tests.filter(row=>new RegExp(diagnosticPattern).test(row.name)):tests;if(!selected.length)throw Error('No actual diagnostic cases selected');globalThis.__roleCaseProgress={phase:'tests',declared:selected.length,completed:0,current:null};for(const row of selected){globalThis.__roleCaseProgress.current=row.name;try{await row.fn();cases.push({name:row.name,passed:true});}catch(error){cases.push({name:row.name,passed:false,error:{message:error.message,stack:error.stack}});}globalThis.__roleCaseProgress.completed=cases.length;}globalThis.__roleCaseProgress.phase='cleanup';for(const fn of after)try{await fn();}catch(error){cases.push({name:'role suite cleanup',passed:false,error:{message:error.message,stack:error.stack}});}globalThis.__roleCaseProgress.phase='complete';globalThis.__roleCaseProgress.current=null;globalThis.__roleCaseResults=cases;globalThis.__roleLedger=globalThis[Symbol.for('xtend.native-role-acceptance.test-ledger.v1')]?.snapshot();};export default test;`;
const assertionEngine=`function fail(message){throw new Error(message||'Assertion failed');}function canonical(value){if(value===null||typeof value!=='object')return JSON.stringify(value);if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical(value[key])).join(',')+'}';}function matches(error,expected){if(expected instanceof RegExp)return expected.test(String(error.message||error));if(typeof expected==='function')return error instanceof expected;if(expected&&typeof expected==='object')return Object.keys(expected).every(key=>error[key]===expected[key]);return expected===undefined;}export default{fail,ok(value,message){if(!value)fail(message);},equal(actual,expected,message){if(!Object.is(actual,expected))fail((message||'Values differ')+'; actual='+String(actual)+' expected='+String(expected));},notEqual(actual,expected,message){if(Object.is(actual,expected))fail(message||'Values unexpectedly equal');},deepEqual(actual,expected,message){if(canonical(actual)!==canonical(expected))fail((message||'Records differ')+'; actual='+canonical(actual)+' expected='+canonical(expected));},match(actual,pattern,message){if(!pattern.test(String(actual)))fail(message||'Pattern mismatch');},throws(fn,expected,message){let error;try{fn();}catch(caught){error=caught;}if(!error||!matches(error,expected))fail(message||'Expected exception');},async rejects(fn,expected,message){let error;try{await(typeof fn==='function'?fn():fn);}catch(caught){error=caught;}if(!error||!matches(error,expected))fail(message||'Expected rejection');}};`;
function captureSuite(suite,out,diagnosticPattern=null){
 const capture=path.join(out,suite.id+'.capture.json'),preload=path.join(out,suite.id+'.capture.cjs');
 const environment={node:process.version,builderSha256:sha(read('xtend-maraca/index.js')),compilerSha256:sha(read('tools/rmt-language/rmtx-compiler.js')),TZ:'Europe/Berlin',NODE_ENV:process.env.NODE_ENV||null};
 fs.writeFileSync(preload,`'use strict';const fs=require('node:fs');const environment=${JSON.stringify(environment)},plans=new Map(),compiled=new Map();const maraca=require(${JSON.stringify(path.join(root,'xtend-maraca'))}),compiler=require(${JSON.stringify(path.join(root,'tools/rmt-language/rmtx-compiler'))});const actualPlan=maraca.createMaracaBuildPlan,actualCompile=compiler.compileRmtxSource;maraca.createMaracaBuildPlan=function(config,options){const result=actualPlan.apply(this,arguments),key=JSON.stringify([config,options,environment]);plans.set(key,{key,result});return result;};compiler.compileRmtxSource=function(source,options){const result=actualCompile.apply(this,arguments),key=JSON.stringify([source,options,environment]);compiled.set(key,{key,result});return result;};process.on('exit',()=>fs.writeFileSync(${JSON.stringify(capture)},JSON.stringify({environment,plans:[...plans.values()],compiled:[...compiled.values()],ledger:globalThis[Symbol.for('xtend.native-role-acceptance.test-ledger.v1')]?.snapshot(),typeCheck:globalThis[Symbol.for('xtend.native-role-acceptance.type-check.v1')]},null,2)+'\\n'));`);
 const execution=spawnSync(process.execPath,['--max-old-space-size=768','--require',preload,'--test','--test-concurrency=1','--test-isolation=none','--test-reporter=tap',...(diagnosticPattern?['--test-name-pattern',diagnosticPattern]:[]),suite.file],{cwd:root,env:{...process.env,TZ:'Europe/Berlin'},encoding:'utf8',timeout:240000,maxBuffer:16*1024*1024});
 fs.writeFileSync(path.join(out,suite.id+'.node.log'),(execution.stdout||'')+(execution.stderr||''));
 if(execution.error||execution.status!==0&&!(diagnosticPattern&&execution.status===1))throw Error('Actual '+suite.id+' Node qualification failed: '+(execution.error?.message||execution.status)+'; see '+path.join(out,suite.id+'.node.log'));
 const value=JSON.parse(fs.readFileSync(capture,'utf8'));
 const selected=diagnosticPattern?value.ledger?.declared?.filter(row=>new RegExp(diagnosticPattern).test(row.name)):value.ledger?.declared;
 const actualCases=[...(execution.stdout||'').matchAll(/^(not )?ok \d+ - (.+)$/gmu)].map(match=>({name:match[2],passed:!match[1]}));
 if(!selected?.length||selected.some(row=>!actualCases.some(actual=>actual.name===row.name)))throw Error('Actual '+suite.id+' selected Node cases did not all finish');
 if(!diagnosticPattern&&(selected.length!==value.ledger.executed.length||selected.some(row=>!value.ledger.executed.some(actual=>actual.name===row.name&&actual.passed===true))))throw Error('Actual '+suite.id+' member assertions did not all execute');
 if(diagnosticPattern&&value.ledger.executed.some(row=>!new RegExp(diagnosticPattern).test(row.name)))throw Error('A diagnostic Node case escaped its exact name selection');
 const declaredNames=new Set(value.ledger.declared.map(item=>item.name)),prerequisiteCases=actualCases.filter(item=>!declaredNames.has(item.name));
 if(!actualCases.length||value.ledger.executed.some(item=>!actualCases.some(actual=>actual.name===item.name&&actual.passed))||suite.id!=='metadata'&&prerequisiteCases.length)throw Error('Unexpected or unexecuted native role case');
 const nodeCases=diagnosticPattern?actualCases.filter(item=>selected.some(row=>row.name===item.name)):value.ledger.executed.map(item=>({name:item.name,passed:item.passed}));
 return{...value,nodeCases,prerequisiteCases,captureSha256:sha(fs.readFileSync(capture))};
}
function lookupModule(records,method,keyFields,environment){const values=Object.fromEntries(records.map(row=>[row.key,row.result]));return`const records=${JSON.stringify(values)},environment=${JSON.stringify(environment)};export function ${method}(${keyFields.join(',')}){const key=JSON.stringify([${keyFields.join(',')},environment]);if(!Object.hasOwn(records,key))throw new Error('Uncaptured actual Node source/options/host environment');return structuredClone(records[key]);}`;}
async function bundleSuite(suite,capture,out,requirePeers,diagnosticPattern=null){
 const source=read(suite.file),marker='// ROLE_BROWSER_BODY',at=source.indexOf(marker);if(at<0||source.indexOf(marker,at+1)>=0)throw Error('One reviewed native role browser boundary is required');
 const setup=source.slice(0,at),imports=setup.split('\n').filter(line=>/^import /u.test(line)&&!/["']node:/u.test(line));
 const dependencies=setup.split('\n').filter(line=>/require\(['"]\.\.\//u.test(line)&&!line.includes('createRequire')&&!line.includes('jsdom'));
 let body=source.slice(at+marker.length).replaceAll('dom.window.close();','').replaceAll('dom.window.','window.');
 body=body.replace("const rootDir=new URL('../../',import.meta.url).pathname;",'const rootDir='+JSON.stringify(root+path.sep)+';');
 const prelude=`import test from 'native-role-test';import assert from 'native-role-assert';const errors=[],browserErrors=[];window.addEventListener('error',event=>{errors.push(event.error?.message||event.message);browserErrors.push(event.error?.message||event.message);});\n`+imports.join('\n')+'\n'+dependencies.join('\n')+'\n';
 let transformed=prelude+body+'\nawait globalThis.__runRoleTests();\n';
 transformed=transformed.replaceAll("require('../../xtend-maraca')","require('native-role-maraca')").replaceAll("require('../../tools/rmt-language/rmtx-compiler')","require('native-role-compiler')");
 if(/\b(?:JSDOM|VirtualConsole|createRequire)\b|attachInternals\s*=|ResizeObserver\s*=|matchMedia\s*=/u.test(transformed))throw Error('A simulated browser API crossed the role browser boundary');
 const modules={'native-role-test':'const diagnosticPattern='+JSON.stringify(diagnosticPattern)+';'+testEngine,'native-role-assert':assertionEngine,'native-role-maraca':lookupModule(capture.plans,'createMaracaBuildPlan',['config','options'],capture.environment),'native-role-compiler':lookupModule(capture.compiled,'compileRmtxSource',['source','options'],capture.environment)};
 const destination=path.join(out,suite.id+'.browser.mjs');
 const result=await require('esbuild').build({stdin:{contents:transformed,sourcefile:path.join(root,suite.file),resolveDir:path.dirname(path.join(root,suite.file)),loader:'js'},bundle:true,platform:'browser',format:'esm',target:'chrome136',outfile:destination,write:true,metafile:true,external:['node:*'],plugins:[{name:'actual-native-role-capture',setup(build){build.onResolve({filter:/^native-role-/},input=>({path:input.path,namespace:'native-role'}));build.onLoad({filter:/.*/,namespace:'native-role'},input=>({contents:modules[input.path],loader:'js'}));}}]});
 fs.writeFileSync(path.join(out,suite.id+'.browser-source.mjs'),transformed);
 return{file:destination,sha256:sha(fs.readFileSync(destination)),inputs:Object.keys(result.metafile.inputs).map(file=>path.resolve(root,file)).filter(file=>fs.existsSync(file)&&fs.statSync(file).isFile()).map(file=>path.relative(root,file).split(path.sep).join('/'))};
}
function pins(catalog,compiled){
 const names=new Set([...require('./source-files.cjs').sourceFiles(),'development/rmtx-a06/native-component-catalog/acceptance/ui-runtime.mjs','package.json','package-lock.json','components/manifest.json','tools/rmt-language/rmtx-native-components-v2.json','tools/rmt-language/rmtx-native-components-v2.generated.d.ts','tools/rmt-language/rmtx-native-components-v2.d.ts','tools/rmt-language/rmtx.d.ts','components/native-services.d.ts','tests/components/surface-bounds-limits.test.mjs','tools/rmt-language/rmtx-compiler.js','xtend-maraca/index.js',...suiteDefinitions.map(s=>s.file),'development/rmtx-a06/native-component-catalog/roles-test.cjs','development/rmtx-a06/native-component-catalog/acceptance/role-ledger.mjs','development/rmtx-a06/native-component-catalog/acceptance/role-report-contract.cjs','development/rmtx-a06/native-component-catalog/acceptance/service-members.cjs']);
 for(const component of catalog.components)for(const file of [component.module,component.managedModule,...(component.dependencies||[]).map(row=>row.module)].filter(Boolean))names.add(file);
 for(const bundle of compiled.values())for(const file of bundle.inputs)if(!file.startsWith('node_modules/'))names.add(file);
 return[...names].sort().map(file=>({file,sha256:sha(fs.readFileSync(path.join(root,file)))}));
}
function assertPins(rows){for(const row of rows)if(sha(fs.readFileSync(path.join(root,row.file)))!==row.sha256)throw Error('Native role inputs changed during actual execution: '+row.file);}
async function browserSuites(compiled,out,chrome,requirePeers){
 const results=[],issues=[],asset=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><path d="M0 0h2v2H0z"/></svg>');
 const server=http.createServer((request,response)=>{
  const url=new URL(request.url,'http://127.0.0.1');response.setHeader('Content-Security-Policy',"default-src 'none';script-src 'self';style-src 'unsafe-inline';img-src 'self' data: blob:;media-src 'self' blob:;connect-src 'self';base-uri 'none';object-src 'none'");
  if(url.pathname==='/favicon.ico'){response.statusCode=204;response.end();return;}
  if(url.pathname==='/role-image.svg'){response.setHeader('Content-Type','image/svg+xml');response.end(asset);return;}
  if(url.pathname==='/role-invalid-media.wav'){response.setHeader('Content-Type','audio/wav');response.end(Buffer.from('This deliberately invalid owned media fixture is not a WAV stream.'));return;}
  if(url.pathname==='/role-media.wav'){const wav=Buffer.alloc(16044);wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);for(let index=44;index<wav.length;index+=2)wav.writeInt16LE(Math.round(Math.sin((index-44)/2*2*Math.PI*220/8000)*1000),index);response.setHeader('Content-Type','audio/wav');response.end(wav);return;}
  for(const suite of suiteDefinitions.filter(s=>s.mode!=='node'&&compiled.has(s.id))){
   if(url.pathname==='/'+suite.id+'.html'){response.setHeader('Content-Type','text/html');response.end('<!doctype html><meta charset="utf-8"><aside id="foreign-root">untouched</aside><main id="a"></main><main id="b"></main><script type="module" src="/'+suite.id+'.mjs"></script>');return;}
   if(url.pathname==='/'+suite.id+'.mjs'){response.setHeader('Content-Type','text/javascript');response.end(fs.readFileSync(compiled.get(suite.id).file));return;}
  }
  issues.push('Unexpected role request '+url.pathname);response.statusCode=404;response.end();
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port,browser=await requirePeers('playwright').chromium.launch({executablePath:chrome,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--renderer-process-limit=1','--autoplay-policy=no-user-gesture-required']});
 const browserVersion=browser.version();
 try{for(const suite of suiteDefinitions.filter(s=>s.mode!=='node'&&compiled.has(s.id))){
  const context=await browser.newContext({acceptDownloads:true,timezoneId:'Europe/Berlin',viewport:{width:1280,height:900}}),page=await context.newPage(),pageErrors=[],consoleErrors=[];
  await context.grantPermissions(['clipboard-read','clipboard-write'],{origin});
  await page.exposeBinding('__nativeRolePointerGesture',async(source,payload)=>{
   if(source.page!==page||source.frame!==page.mainFrame()||!payload||Object.getPrototypeOf(payload)!==Object.prototype||Object.keys(payload).sort().join(',')!=='dx,dy,rootId,tag'||typeof payload.rootId!=='string'||!/^native-platform-root-[0-9]+$/.test(payload.rootId)||!['x-side-panel','x-surface-window'].includes(payload.tag)||!Number.isFinite(payload.dx)||!Number.isFinite(payload.dy)||Math.abs(payload.dx)>100||Math.abs(payload.dy)>100)throw Error('Invalid native role pointer gesture request');
   const handle=page.locator('#'+payload.rootId).locator(payload.tag).locator('.resize');
   if(await handle.count()!==1)throw Error('Expected exactly one authored native resize control');
   const bounds=await handle.boundingBox();if(!bounds||bounds.width<=0||bounds.height<=0)throw Error('Native resize control is not physically visible');
   const x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2;await page.mouse.move(x,y);await page.mouse.down();try{await page.mouse.move(x+payload.dx,y+payload.dy,{steps:4});}finally{await page.mouse.up();}
   return {completed:true};
  });
  await page.exposeBinding('__nativeRoleViewport',async(source,payload)=>{
   if(source.page!==page||source.frame!==page.mainFrame()||!payload||Object.getPrototypeOf(payload)!==Object.prototype||Object.keys(payload).sort().join(',')!=='height,rootId,tag,width'||!/^role-ui-[1-9][0-9]*$/.test(payload.rootId)||payload.tag!=='x-header'||![800,1280].includes(payload.width)||payload.height!==900)throw Error('Invalid native role viewport request');
   const owner=page.locator('#'+payload.rootId).locator('x-header');
   if(await owner.count()!==1||!await owner.evaluate(element=>element.isConnected))throw Error('A real connected owned Header is required');
   await page.setViewportSize({width:payload.width,height:payload.height});
   const width=await page.evaluate(async()=>{await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));return window.innerWidth;});
   if(width!==payload.width)throw Error('The browser did not adopt the actual viewport width');
   return{completed:true,width};
  });
  await page.exposeBinding('__nativeRolePlayerGesture',async(source,payload)=>{
   if(source.page!==page||source.frame!==page.mainFrame()||!payload||Object.getPrototypeOf(payload)!==Object.prototype||Object.keys(payload).sort().join(',')!=='control,rootId'||!/^role-ui-[1-9][0-9]*$/.test(payload.rootId)||!['fullscreen','command-fullscreen'].includes(payload.control))throw Error('Invalid actual native player gesture');
   const root=page.locator('#'+payload.rootId),owner=root.locator('x-player');if(await owner.count()!==1||!await owner.evaluate(element=>element.isConnected))throw Error('An actual owned Player is required');
   const control=payload.control==='fullscreen'?owner.locator('#fullscreen'):root.locator('[data-native-role-command="fullscreen"]');if(await control.count()!==1)throw Error('Exactly one actual authored player control is required');
   await control.click({timeout:5000});return{performed:true,control:payload.control};
  });
  let downloadSequence=0;
  await page.exposeBinding('__nativeRoleDownload',async(source,payload)=>{
   const fields=['content','filename','rootId','tag'];
   if(source.page!==page||source.frame!==page.mainFrame()||!payload||Object.getPrototypeOf(payload)!==Object.prototype||Object.keys(payload).sort().join(',')!==fields.join(',')||!/^role-ui-[1-9][0-9]*$/.test(payload.rootId)||!['x-link','x-player'].includes(payload.tag)||payload.filename!=='native-role-download.txt'||typeof payload.content!=='string'||!payload.content||Buffer.byteLength(payload.content,'utf8')>65536)throw Error('Invalid owned native download proof request');
   const owner=page.locator('#'+payload.rootId).locator(payload.tag);
   if(await owner.count()!==1)throw Error('Exactly one actual native download owner is required');
   const allowed=await owner.evaluate((element,input)=>element.isConnected&&(input.tag==='x-link'?element.getAttribute('download')===input.filename:element.hasAttribute('downloadable')&&!!element.shadowRoot.querySelector('#download-container button')),payload);
   if(!allowed)throw Error('The actual controlled native owner did not enable this download');
   let url;
   try{
    const [download]=await Promise.all([page.waitForEvent('download',{timeout:15000}),page.evaluate(input=>{
     const root=document.getElementById(input.rootId),owner=root?.querySelector(input.tag);
     if(!root?.isConnected||!owner?.isConnected)throw Error('Native download owner ended before Host I/O');
     const url=URL.createObjectURL(new Blob([input.content],{type:'text/plain;charset=utf-8'})),anchor=document.createElement('a');
     anchor.href=url;anchor.download=input.filename;anchor.hidden=true;root.append(anchor);try{anchor.click();}finally{anchor.remove();}return url;
    },payload).then(value=>{url=value;})]);
    if(download.url()!==url||download.suggestedFilename()!==payload.filename||await download.failure())throw Error('The browser did not complete the exact owned file download');
    const directory=path.join(out,'downloads');fs.mkdirSync(directory,{recursive:true});
    const destination=path.join(directory,suite.id+'-'+(++downloadSequence)+'-'+payload.filename);await download.saveAs(destination);
    const actual=fs.readFileSync(destination),expected=Buffer.from(payload.content,'utf8');
    if(!actual.equals(expected))throw Error('Actual browser download bytes differ from the Host payload');
    return{filename:download.suggestedFilename(),bytes:actual.length,sha256:sha(actual)};
   }finally{if(url)await page.evaluate(value=>URL.revokeObjectURL(value),url);}
  });
  page.on('pageerror',error=>pageErrors.push(error.message));page.on('console',message=>{if(message.type()==='error')consoleErrors.push(message.text());});page.on('request',request=>{if(!request.url().startsWith(origin+'/')&&!request.url().startsWith('data:')&&!request.url().startsWith('blob:'))issues.push('External role request '+request.url());});
  let progressPending=false;
  const progressTimer=setInterval(()=>{if(progressPending||page.isClosed())return;progressPending=true;page.evaluate(()=>globalThis.__roleCaseProgress||null).then(progress=>fs.writeFileSync(path.join(out,suite.id+'.browser-progress.json'),json({schema:'xtend.rmtx.native-role-browser-progress.v1',apiVersion:'1.0.0',complete:false,acceptedForRelease:false,suite:suite.id,progress,pageErrors,consoleErrors}))).catch(()=>{}).finally(()=>{progressPending=false;});},1000);progressTimer.unref();
  try{
   await page.goto(origin+'/'+suite.id+'.html',{waitUntil:'load',timeout:30000});
   await page.waitForFunction(()=>globalThis.__roleCaseResults,undefined,{timeout:240000});
  }catch(error){
   let deadline,progress;
   try{progress=await Promise.race([page.evaluate(()=>({progress:globalThis.__roleCaseProgress||null,cases:globalThis.__roleCaseResults||null})),new Promise(resolve=>{deadline=setTimeout(()=>resolve({unavailable:'The browser did not answer within the bounded diagnostic window'}),2000);})]);}catch(diagnosticError){progress={unavailable:diagnosticError.message};}finally{clearTimeout(deadline);}
   fs.writeFileSync(path.join(out,suite.id+'.browser-timeout.json'),json({schema:'xtend.rmtx.native-role-browser-timeout.v1',apiVersion:'1.0.0',complete:false,acceptedForRelease:false,suite:suite.id,error:error.message,progress,pageErrors,consoleErrors}));throw error;
  }finally{clearInterval(progressTimer);}

  const value=await page.evaluate(()=>({cases:globalThis.__roleCaseResults,ledger:globalThis.__roleLedger}));
  results.push({id:suite.id,file:suite.file,mode:suite.mode,...value,pageErrors,consoleErrors,passed:value.cases.length>0&&value.cases.every(row=>row.passed)&&!pageErrors.length&&!consoleErrors.length});
  fs.writeFileSync(path.join(out,suite.id+'.browser-result.json'),json(results.at(-1)));await context.close();
 }}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
 if(issues.length)throw Error(issues.join('\n'));
 return{browserVersion,suites:results};
}
async function run(options={}){
 const args=process.argv.slice(2),option=(flag,fallback)=>{const at=args.indexOf(flag);return at<0?fallback:args[at+1];};
 const out=path.resolve(options.out||option('--out',path.join(root,'.xtend-test-results/rmtx-release/roles-work'))),output=path.resolve(options.output||option('--output',path.join(root,'.xtend-test-results/rmtx-release/native-role-acceptance.json')));
 const peerRoot=options.dependencies||option('--dependencies',process.env.XTENSIONS_TEST_PEERS||root),requirePeers=createRequire(path.join(path.resolve(peerRoot),'package.json'));
 const chrome=options.chrome||option('--chrome',process.env.CHROME_BIN);if(!chrome||!fs.existsSync(chrome))throw Error('A real Chromium executable is mandatory; set CHROME_BIN');
 fs.mkdirSync(out,{recursive:true});fs.mkdirSync(path.dirname(output),{recursive:true});fs.rmSync(output,{force:true});
 const catalogBytes=fs.readFileSync(path.join(root,'tools/rmt-language/rmtx-native-components-v2.json')),catalog=JSON.parse(catalogBytes),captures=new Map(),compiled=new Map();
 const initialPins=pins(catalog,compiled);
 for(const suite of suiteDefinitions){assertPins(initialPins);captures.set(suite.id,captureSuite(suite,out));if(suite.mode!=='node')compiled.set(suite.id,await bundleSuite(suite,captures.get(suite.id),out,requirePeers));assertPins(initialPins);}
 const sourcePins=pins(catalog,compiled);assertPins(initialPins);assertPins(sourcePins);
 const actual=await browserSuites(compiled,out,chrome,requirePeers),metadata=captures.get('metadata');
 const suites=[{id:'metadata',file:suiteDefinitions[0].file,mode:'node',cases:metadata.nodeCases,ledger:metadata.ledger,passed:true},...actual.suites];
 const executed=suites.flatMap(suite=>suite.ledger.executed),roles=catalog.components.map(component=>({tag:component.tag,role:component.role,features:Object.fromEntries(NATIVE_ROLE_CATEGORIES.map(category=>{const offeredMembers=offeredRoleMembers(component,category),cases=executed.filter(row=>row.tag===component.tag&&row.category===category),executedMembers=[...new Set(cases.flatMap(row=>row.members))].sort(),remainingMembers=offeredMembers.filter(member=>!executedMembers.includes(member));return[category,{offeredMembers,executedMembers,remainingMembers,verification:offeredMembers.length?(remainingMembers.length?'pending':'verified'):'not-applicable',evidenceCases:cases.map(row=>row.name).sort(),...(!offeredMembers.length?{notApplicableReason:component.role==='demo'?'Classic reference only; no productive native grant in this category.':component.role==='service'?'The explicitly authored delegated service surface has no members in this category.':'No advertised native members in this category.'}:{})}];}))}));
 const prerequisites=[{schema:'xtend.rmtx.native-role-prerequisite.v1',id:'surface-bounds-limits-v1',file:'tests/components/surface-bounds-limits.test.mjs',sourceSha256:sha(read('tests/components/surface-bounds-limits.test.mjs')),node:process.version,cases:metadata.prerequisiteCases}];
 const cases=[...suites.flatMap(suite=>suite.cases),...metadata.prerequisiteCases],report={schema:'xtend.rmtx.native-role-acceptance.v1',apiVersion:'1.0.0',node:process.version,browserVersion:actual.browserVersion,browserMode:'chromium-real-api',passed:suites.every(suite=>suite.passed),acceptedForRelease:false,catalog:{file:'tools/rmt-language/rmtx-native-components-v2.json',schema:catalog.schema,apiVersion:catalog.apiVersion,sha256:sha(catalogBytes)},sourcePins,typeCheck:metadata.typeCheck,prerequisites,suites,roles,tests:{tests:cases.length,pass:cases.filter(row=>row.passed).length,fail:cases.filter(row=>!row.passed).length,cancelled:0,skipped:0,todo:0}};
 assertPins(sourcePins);const validation=validateRoleReport(report,{rootDir:root,node:process.version});if(!validation.valid)throw Error('Native role acceptance incomplete: '+validation.errors.join('; '));
 fs.writeFileSync(output,json(report));console.log(`A06.6.3: ${report.tests.pass} actual Node/Chromium assertions cover all 47 role surfaces.`);return report;
}
/** Diagnostic runs never produce the mandatory all-role acceptance schema. */
async function debugSuite(options={}){
 const args=process.argv.slice(2),option=(flag,fallback)=>{const at=args.indexOf(flag);return at<0?fallback:args[at+1];};
 const diagnosticPattern=options.testNamePattern||option('--debug-test-pattern',null);if(diagnosticPattern!==null&&(typeof diagnosticPattern!=='string'||!diagnosticPattern||diagnosticPattern.length>1024))throw Error('A diagnostic case pattern must be a bounded nonempty expression');if(diagnosticPattern)new RegExp(diagnosticPattern);
 const id=options.suite;
 const suite=suiteDefinitions.find(row=>row.id===id&&row.mode!=='node');
 if(!suite)throw Error('A diagnostic suite must be ui or platform-services');
 const out=path.resolve(options.out||option('--out',path.join(root,'.xtend-test-results/rmtx-release/roles-debug-'+id)));
 const output=path.join(out,'debug-report.json');
 const peerRoot=options.dependencies||process.env.XTENSIONS_TEST_PEERS||root,requirePeers=createRequire(path.join(path.resolve(peerRoot),'package.json'));
 const chrome=options.chrome||process.env.CHROME_BIN;if(!chrome||!fs.existsSync(chrome))throw Error('A real Chromium executable is mandatory');
 fs.mkdirSync(out,{recursive:true});fs.rmSync(output,{force:true});
 const catalog=JSON.parse(read('tools/rmt-language/rmtx-native-components-v2.json')),compiled=new Map(),initialPins=pins(catalog,compiled);
 const captured=captureSuite(suite,out,diagnosticPattern);assertPins(initialPins);
 compiled.set(suite.id,await bundleSuite(suite,captured,out,requirePeers,diagnosticPattern));assertPins(initialPins);
 const sourcePins=pins(catalog,compiled),actual=await browserSuites(compiled,out,chrome,requirePeers);assertPins(sourcePins);
 const report={schema:'xtend.rmtx.native-role-debug.v1',apiVersion:'1.0.0',complete:false,acceptedForRelease:false,node:process.version,browserVersion:actual.browserVersion,
  suite:id,testNamePattern:diagnosticPattern,sourcePins,nodeCases:captured.nodeCases,nodeLedger:captured.ledger,browser:actual.suites,passed:captured.nodeCases.every(row=>row.passed)&&actual.suites.length===1&&actual.suites.every(row=>row.passed)};
 const expected=report.nodeCases.map(row=>row.name).sort(),observed=report.browser.flatMap(row=>row.cases).map(row=>row.name).sort();if(JSON.stringify(expected)!==JSON.stringify(observed))report.passed=false;
 fs.writeFileSync(output,json(report));
 console.log('Native role diagnostic '+id+': '+captured.nodeCases.length+' Node cases, '+actual.suites.reduce((count,row)=>count+row.cases.length,0)+' Chromium cases, passed='+report.passed);
 if(!report.passed)throw Error('Native role diagnostic failed; see '+output);
 return report;
}
/** Reuse actual Node captures only for diagnostics; this never emits all-role acceptance. */
async function debugReplayCapturedSuites(options={}){
 const args=process.argv.slice(2),option=(flag,fallback)=>{const at=args.indexOf(flag);return at<0?fallback:args[at+1];};
 const captureDir=path.resolve(options.captureDir||option('--debug-replay-captures',''));
 const selectedId=options.suite||option('--debug-replay-suite',null),pattern=options.pattern||option('--debug-replay-pattern',null);if(Boolean(selectedId)!==Boolean(pattern)||selectedId&&!suiteDefinitions.some(row=>row.id===selectedId&&row.mode!=='node'))throw Error('Selected diagnostic replay requires an exact browser suite and test pattern');
 const out=path.resolve(options.out||option('--out',path.join(root,'.xtend-test-results/rmtx-release/roles-capture-replay')));
 if(captureDir===out)throw Error('Diagnostic replay must preserve its original Node capture directory');
 const peerRoot=options.dependencies||option('--dependencies',process.env.XTENSIONS_TEST_PEERS||root),requirePeers=createRequire(path.join(path.resolve(peerRoot),'package.json'));
 const chrome=options.chrome||option('--chrome',process.env.CHROME_BIN);if(!chrome||!fs.existsSync(chrome))throw Error('A real Chromium executable is mandatory');
 fs.mkdirSync(out,{recursive:true});const catalog=JSON.parse(read('tools/rmt-language/rmtx-native-components-v2.json')),compiled=new Map(),sourcePins=pins(catalog,compiled),captures=[];
 for(const suite of suiteDefinitions.filter(row=>row.mode!=='node'&&(!selectedId||row.id===selectedId))){
  const file=path.join(captureDir,suite.id+'.capture.json'),logFile=path.join(captureDir,suite.id+'.node.log'),bytes=fs.readFileSync(file),capture=JSON.parse(bytes),log=fs.readFileSync(logFile,'utf8');
  const selected=pattern?capture.ledger?.declared?.filter(row=>new RegExp(pattern).test(row.name)):capture.ledger?.declared;
  if(capture.environment.node!==process.version||capture.environment.builderSha256!==sha(read('xtend-maraca/index.js'))||capture.environment.compilerSha256!==sha(read('tools/rmt-language/rmtx-compiler.js'))||!selected?.length||capture.ledger.executed.length!==selected.length||selected.some(row=>!capture.ledger.executed.some(actual=>actual.name===row.name&&actual.passed===true))||!/^# fail 0$/m.test(log)||!/^# skipped 0$/m.test(log))throw Error('A diagnostic replay requires each actual selected Node case to have passed '+suite.id);
  captures.push({suite:suite.id,file:path.relative(root,file),sha256:sha(bytes),log:path.relative(root,logFile),logSha256:sha(log),selectedCases:selected.map(row=>row.name).sort(),nodeCleanupFailed:/failureType: 'hookFailed'/u.test(log)});
  compiled.set(suite.id,await bundleSuite(suite,capture,out,requirePeers,pattern));
 }
 assertPins(sourcePins);const manifest={schema:'xtend.rmtx.native-role-capture-replay-inputs.v1',apiVersion:'1.0.0',complete:false,acceptedForRelease:false,node:process.version,selectedSuite:selectedId,testNamePattern:pattern,runnerSha256:sha(read('development/rmtx-a06/native-component-catalog/roles-test.cjs')),sourcePins,captures,bundles:[...compiled.entries()].map(([suite,value])=>({suite,file:path.relative(root,value.file),sha256:value.sha256}))};
 fs.writeFileSync(path.join(out,'diagnostic-inputs.json'),json(manifest));
 const actual=await browserSuites(compiled,out,chrome,requirePeers);assertPins(sourcePins);
 const report={schema:'xtend.rmtx.native-role-capture-replay-debug.v1',apiVersion:'1.0.0',complete:false,acceptedForRelease:false,node:process.version,inputsSha256:sha(json(manifest)),browserVersion:actual.browserVersion,suites:actual.suites,browserPassed:actual.suites.every(row=>row.passed),nodeCleanupFailed:captures.some(row=>row.nodeCleanupFailed),passed:actual.suites.every(row=>row.passed)&&!captures.some(row=>row.nodeCleanupFailed)};
 const expected=captures.flatMap(row=>row.selectedCases).sort(),observed=actual.suites.flatMap(row=>row.cases).map(row=>row.name).sort();if(JSON.stringify(expected)!==JSON.stringify(observed))report.passed=false;
 fs.writeFileSync(path.join(out,'debug-report.json'),json(report));if(!report.passed)throw Error('Actual capture-replay browser diagnostics failed; see '+out);return report;
}
if(require.main===module){
 const at=process.argv.indexOf('--debug-suite');
 const replay=process.argv.indexOf('--debug-replay-captures');
 if(process.argv.includes('--debug-test-pattern')&&(at<0||replay>=0))throw Error('--debug-test-pattern requires a fresh explicitly diagnostic suite');
 const execution=replay>=0?debugReplayCapturedSuites():at<0?run():debugSuite({suite:process.argv[at+1]});
 execution.catch(error=>{console.error(error.stack||error);process.exitCode=1;});
}
module.exports={run,debugSuite,debugReplayCapturedSuites};
