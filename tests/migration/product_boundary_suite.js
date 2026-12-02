'use strict';
const fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
function run(rootDir,args,timeout=120000) {
 const result=spawnSync(process.execPath,args,{cwd:rootDir,encoding:'utf8',timeout,maxBuffer:8*1024*1024});
 const ok=result.status===0&&!result.error;
 const failure=[result.error?.message,result.stdout,result.stderr].filter(Boolean).join('\n');
 return {ok,exitCode:result.status,passes:ok?[result.stdout]:[],failures:ok?[]:[failure],skips:[]};
}
function runProductBoundarySuite({rootDir=path.resolve(__dirname,'../..')}={}) {return run(rootDir,['--test','--test-concurrency=4',...['tests/migration','tests/migration/manifest-initial-authority'].flatMap(directory=>fs.readdirSync(path.join(rootDir,directory)).filter(name=>name.endsWith('.test.cjs')).sort().map(name=>directory+'/'+name))],240000);}
function runCandidateEvidenceSuite({rootDir=path.resolve(__dirname,'../..')}={}) {return run(rootDir,['scripts/product-candidate-evidence.cjs']);}
module.exports={runProductBoundarySuite,runCandidateEvidenceSuite};
