'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
function npmCliPath() {
  const candidates=[process.env.npm_execpath,path.join(path.dirname(process.execPath),'node_modules/npm/bin/npm-cli.js'),path.resolve(path.dirname(process.execPath),'../lib/node_modules/npm/bin/npm-cli.js')];
  for(const directory of (process.env.PATH || '').split(path.delimiter)) {
    candidates.push(path.join(directory,'node_modules/npm/bin/npm-cli.js'));
    try {candidates.push(fs.realpathSync(path.join(directory,'npm')));} catch {}
  }
  const cli=candidates.find(file=>file && path.basename(file)==='npm-cli.js' && fs.existsSync(file));
  if(!cli)throw new Error('The package acceptance requires an installed npm CLI.');
  return cli;
}
async function checkPackedNode(rootDir) {
  const output=fs.mkdtempSync(path.join(os.tmpdir(),'xtend-page-node-package-'));
  try {
    const npm=npmCliPath();
    const pack=JSON.parse(execFileSync(process.execPath,[npm,'pack','--ignore-scripts','--json','--pack-destination',output],{cwd:path.join(rootDir,'xtendrmt'),encoding:'utf8',timeout:30000}))[0];
    const kernelPack=JSON.parse(execFileSync(process.execPath,[npm,'pack','--ignore-scripts','--json','--pack-destination',output],{cwd:path.join(rootDir,'rmt-kernel'),encoding:'utf8',timeout:30000}))[0];
    const readPackedManifest=artifact=>JSON.parse(execFileSync('tar',['-xOf',path.join(output,artifact.filename),'package/package.json'],{encoding:'utf8',timeout:10000}));
    const packageManifest=readPackedManifest(pack);
    const kernelManifest=readPackedManifest(kernelPack);
    assert.equal(kernelPack.name,'@ccslabs/xtend-rmt-kernel');
    assert.equal(packageManifest.dependencies[kernelPack.name],kernelPack.version,'The packed RMT runtime requires the exact packed kernel version');
    for(const field of ['dependencies','peerDependencies','optionalDependencies'])assert.equal(Object.keys(kernelManifest[field] || {}).length,0,`The packed kernel has no ${field}`);
    assert.deepEqual(kernelPack.files.map(file=>file.path).sort(),['LICENSE','README.md','dist/output-manifest.json','dist/scheduler.d.ts','dist/scheduler.js','package.json']);
    const manifest={name:'xtend-page-isolated-test',version:'1.0.0',private:true,type:'module',dependencies:{'@ccslabs/xtend-rmt':`file:${pack.filename}`,[kernelPack.name]:`file:${kernelPack.filename}`}};
    const sourceLock=JSON.parse(fs.readFileSync(path.join(rootDir,'package-lock.json'),'utf8'));
    const packages={'':manifest,'node_modules/@ccslabs/xtend-rmt':{version:pack.version,resolved:`file:${pack.filename}`,integrity:pack.integrity,dependencies:packageManifest.dependencies,engines:packageManifest.engines},[`node_modules/${kernelPack.name}`]:{version:kernelPack.version,resolved:`file:${kernelPack.filename}`,integrity:kernelPack.integrity,engines:kernelManifest.engines}};
    // Reuse the CI-installed, integrity-pinned dependency closure. npm ci fills
    // tarball caches but need not cache registry metadata for an offline install.
    function addDependencies(dependencies, parent='') {
      for(const name of Object.keys(dependencies || {})) {
        let location=parent;
        let key;
        while(true) {
          key=location ? `${location}/node_modules/${name}` : `node_modules/${name}`;
          if(sourceLock.packages[key])break;
          if(!location)throw new Error(`Packed runtime dependency is absent from the lockfile: ${name}`);
          const separator=location.lastIndexOf('/node_modules/');
          location=separator<0 ? '' : location.slice(0,separator);
        }
        if(packages[key])continue;
        const entry=sourceLock.packages[key];
        assert(!entry.link, `Packed runtime dependency must be a registry package: ${name}`);
        packages[key]={...entry,dev:false};
        addDependencies({...entry.dependencies,...entry.optionalDependencies},key);
      }
    }
    addDependencies(packageManifest.dependencies);
    fs.writeFileSync(path.join(output,'package.json'),JSON.stringify(manifest));
    fs.writeFileSync(path.join(output,'package-lock.json'),JSON.stringify({name:manifest.name,version:manifest.version,lockfileVersion:3,requires:true,packages}));
    execFileSync(process.execPath,[npm,'ci','--offline','--ignore-scripts','--no-audit','--no-fund'],{cwd:output,encoding:'utf8',timeout:30000});
    fs.writeFileSync(path.join(output,'verify.mjs'),`
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {spawnSync} from 'node:child_process';
import {createNodePageHost} from '@ccslabs/xtend-rmt/node-page-host';
import {createRmtNodeSsrAdapter} from '@ccslabs/xtend-rmt/node-ssr-adapter';
import {createPortableRenderArtifact} from '@ccslabs/xtend-rmt/portable-render';
import {Prop,decodePageWire} from '@ccslabs/xtend-rmt/page-contract';
import {createPageClient} from '@ccslabs/xtend-rmt/page-client';
import {createPageForm} from '@ccslabs/xtend-rmt/page-form';
import {createRmtMotionPolicyRuntime} from '@ccslabs/xtend-rmt/motion-policy-runtime';
import {createRmtKernelScheduler} from '@ccslabs/xtend-rmt-kernel';
assert.equal(typeof createRmtKernelScheduler,'function');
const motion=createRmtMotionPolicyRuntime({mode:'reduced',windowTarget:null});
assert.equal(motion.getSnapshot().reduced,true);motion.dispose();
assert(spawnSync('php',['--version']).error, 'No PHP executable is available to this application');
assert.equal(typeof createRmtNodeSsrAdapter,'function');assert.equal(typeof createPageClient,'function');assert.equal(typeof createPageForm,'function');
const artifact=createPortableRenderArtifact({descriptor:{type:'text',text:'$model.title'}},{inputs:['title']});
const host=createNodePageHost({compactResponses:true,manifest:{schema:'xtend.page-manifest.v2',version:'pack',pages:{Home:{artifact}}},createContext:()=>({contextKey:'public'}),resolvePage:()=>({page:'Home',props:{title:Prop.once(async()=> 'Independent Node SSR')}})});
const server=createServer((req,res)=>host.handle(req,res));server.listen(0,'127.0.0.1');await once(server,'listening');
try{const response=await fetch('http://127.0.0.1:'+server.address().port);assert.equal(response.status,200);assert.match(await response.text(),/Independent Node SSR/);const navigation=await fetch('http://127.0.0.1:'+server.address().port,{headers:{'X-XTend-Page':'1','X-XTend-Page-Wire':'1'}});const wire=await navigation.json();assert.equal(wire.schema,'xtend.page-wire.v2');const page=decodePageWire(wire);assert.equal(page.props.title,'Independent Node SSR');assert.equal(page.ssr,undefined);assert.match(navigation.headers.get('vary'),/X-XTend-Page-Wire/);const legacy=await fetch('http://127.0.0.1:'+server.address().port,{headers:{'X-XTend-Page':'1'}});const ordinary=await legacy.json();assert.equal(ordinary.schema,'xtend.page-response.v2');assert(ordinary.ssr?.chunk,'Legacy JSON clients keep their SSR envelope');}finally{host.dispose();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
`);
    execFileSync(process.execPath,['verify.mjs'],{cwd:output,encoding:'utf8',timeout:15000,env:{...process.env,PATH:path.dirname(process.execPath),NODE_PATH:''}});
    fs.copyFileSync(path.join(rootDir,'tests/ssr-pages/type_consumer.mts'),path.join(output,'consumer.mts'));
    try { execFileSync(process.execPath,[require.resolve('typescript/bin/tsc'),'--noEmit','--strict','--target','es2022','--module','nodenext','--moduleResolution','nodenext','--types','node','--typeRoots',path.join(rootDir,'node_modules/@types'),'consumer.mts'],{cwd:output,encoding:'utf8',timeout:30000}); }
    catch(error) {throw new Error(`Packed TypeScript consumer failed:\n${error.stdout || ''}\n${error.stderr || ''}`);}
    assert(fs.existsSync(path.join(output,'node_modules/@ccslabs/xtend-rmt/page-client.d.ts')));
  } finally { fs.rmSync(output,{recursive:true,force:true}); }
}
module.exports={checkPackedNode};
