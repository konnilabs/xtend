'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
// Reviewed December 2026 baseline plus the scheduler package's dry-run command
// and its evidence member. The exact mandatory ownership step and all existing
// platform/security lanes remain byte-identical; the additive proof below checks
// this against the preceding reviewed baseline after removing those two lines.
const PRE_KERNEL_PACK_BASELINE_SHA256='4e2fea69815c43637ac717717bad446d89846f5f9eb714f171619947bddc8626';
const WORKFLOW_BEFORE_OWNERSHIP_GATE_SHA256='4642b1a5c629fb599b27aac771ba66836bc88801f380ca40b87ed717f0bdad48';
const filename=path.resolve(__dirname,'../../.github/workflows/xtend-default-gates.yml');const workflow=fs.readFileSync(filename,'utf8');
const command='test -f tests/maraca/ownership-command-projection.test.mjs && test -f tests/maraca/ownership-projection-gate.test.cjs && node --test --test-reporter=tap tests/maraca/ownership-command-projection.test.mjs tests/maraca/ownership-projection-gate.test.cjs';
const step="      - name: Required command-binding metadata ownership regression\n        if: ${{ !cancelled() && steps.install_1.outcome == 'success' }}\n        env:\n          NODE_OPTIONS: --trace-warnings --trace-deprecation --require=${{ github.workspace }}/scripts/node_warning_policy.cjs\n        run: "+command+'\n\n';
function gate(text){assert.equal(text.split(step).length,2,'exact mandatory gate must be present once');assert.match(text,/name: PR fast gates \(Node \$\{\{ matrix.node_version \}\}\)/);return command;}
test('scheduler package evidence is the only change to the preceding reviewed CI baseline',()=>{
 let previous=workflow.replace(step,'');
 for(const addition of [
  '          npm pack --workspace rmt-kernel --dry-run --json --silent > .xtend-test-results/xtend-pack-dry-run-rmt-kernel.json\n',
  '            .xtend-test-results/xtend-pack-dry-run-rmt-kernel.json\n'
 ]){assert.equal(previous.split(addition).length,2,'reviewed scheduler addition must occur exactly once');previous=previous.replace(addition,'');}
 assert.equal(crypto.createHash('sha256').update(previous).digest('hex'),PRE_KERNEL_PACK_BASELINE_SHA256);
});
test('source-bound gate is mandatory on existing Core matrix and matches the reviewed workflow baseline',()=>{gate(workflow);const before=workflow.replace(step,'');assert.equal(crypto.createHash('sha256').update(before).digest('hex'),WORKFLOW_BEFORE_OWNERSHIP_GATE_SHA256);for(const mutant of [workflow.replace(step,''),workflow.replace('        run: '+command,'        continue-on-error: true\n        run: '+command),workflow.replace(step,step.replace('node --test','node --help'))])assert.throws(()=>gate(mutant));});
for(const kind of ['missing','failed'])test('actual source-bound child command fails closed for '+kind+' regression',()=>{const exactCommand=gate(workflow);const root=fs.mkdtempSync(path.join(os.tmpdir(),'xtend-projection-gate-'));try{const dir=path.join(root,'tests/maraca');fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'ownership-projection-gate.test.cjs'),"require('node:test')('control',()=>{});\n");if(kind==='failed')fs.writeFileSync(path.join(dir,'ownership-command-projection.test.mjs'),"import test from 'node:test';import assert from 'node:assert/strict';test('intentional failure',()=>assert.fail('fixed controlled failure'));\n");const childEnv={...process.env};delete childEnv.NODE_TEST_CONTEXT;childEnv.PATH=path.dirname(process.execPath)+path.delimiter+(childEnv.PATH||'');const result=spawnSync('/bin/sh',['-c',exactCommand],{cwd:root,env:childEnv,encoding:'utf8',timeout:15000});assert.equal(result.error,undefined);assert.notEqual(result.status,0);assert.equal(result.signal,null);}finally{fs.rmSync(root,{recursive:true,force:true});}});
