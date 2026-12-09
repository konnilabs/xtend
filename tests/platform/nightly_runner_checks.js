'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { catalog, profileIds, canonicalSuite } = require('../../scripts/test-runner/catalog');
const { summaryFor, SCHEMA } = require('../../scripts/test-runner/executor');
const { normalizeSuiteResult, createRunSummary, writeJsonReport } = require('../utils/reporting');
const { begin, runPhase } = require('../../scripts/test-runner/nightly');
const { SESSION_PATH, inspectArtifact, validateNightly } = require('../../scripts/test-runner/nightly-evidence');
const { probeCapabilities, requirementsFor, toolchainIdentity, PHP_PROBE } = require('../../scripts/test-runner/capabilities');
const { verifyCiDependencyLocks } = require('../../scripts/verify_ci_dependency_locks');

// Documents current workflow behavior, not a historical no-cache provenance guarantee.
function assertWorkflowCachePolicy(name, source) {
  assert(!/^\s+cache: npm\s*$/m.test(source),'setup-node must not query npm before its version is pinned');
  assert(!/^\s+NPM_CONFIG_CACHE: \.xtend/m.test(source),'cache paths must remain absolute across working directories');
  const jobs=[...source.matchAll(/^  ([a-zA-Z0-9_-]+):\s*$/gm)];
  let checked=0,seenCanary=false;
  for(let i=0;i<jobs.length;i++) {
    const job=source.slice(jobs[i].index,i+1<jobs.length?jobs[i+1].index:source.length);
    const setups=(job.match(/uses: actions\/setup-node@/g)||[]).length;
    if(!setups)continue;
    checked+=setups;
    assert.equal(setups,1,`Unexpected setup-node multiplicity in ${name}/${jobs[i][1]}`);
    const configure=(job.match(/run: node scripts\/configure_npm_cache.js/g)||[]).length;
    const restore=(job.match(/uses: actions\/cache@[a-f0-9]{40}/g)||[]).length;
    const setupAt=job.indexOf('uses: actions/setup-node@');
    const nextStep=job.indexOf('\n      - ',setupAt);
    const setupStep=job.slice(setupAt,nextStep<0?job.length:nextStep);
    const canary=name==='xtend-default-gates.yml' && jobs[i][1]==='core-installed-consumers';
    const publisher=name==='xtend-default-gates.yml' && jobs[i][1]==='npm-publish-latest';
    if(canary) {
      seenCanary=true;
      assert.equal(configure,0,'Candidate canary must not configure the persisted download cache');
      assert(!/uses:\s*['"]?actions\/cache(?:[\/@]|\s|['"]|$)/im.test(job),'Candidate canary must not restore persisted cache');
      assert(/package-manager-cache: false\s*$/m.test(setupStep),'Candidate canary must disable setup-node package-manager caching');
      assert(!/^\s+cache(?:-dependency-path)?:/m.test(setupStep),'Candidate canary must not enable setup-node cache');
    } else {
      assert.equal(configure,setups,`Missing cache configuration in ${name}/${jobs[i][1]}`);
      if(publisher) {
        assert(!/uses:\s*['"]?actions\/cache(?:[\/@]|\s|['"]|$)/im.test(job),'Publisher must not restore a separate dependency cache');
        assert(/package-manager-cache: false\s*$/m.test(setupStep),'Publisher must disable setup-node package-manager caching');
        assert(!/^\s+cache(?:-dependency-path)?:/m.test(setupStep),'Publisher must not enable setup-node cache');
      } else {
        assert.equal(restore,setups,`Missing cache restoration in ${name}/${jobs[i][1]}`);
        assert(/path: \$\{\{ runner\.temp \}\}\/xtend-npm-cache/.test(job),'Cache must use the explicit runner-temp download path');
      }
    }
  }
  if(name==='xtend-default-gates.yml')assert(seenCanary,'Required named candidate canary setup-node step missing');
  assert.equal(checked,(source.match(/uses: actions\/setup-node@/g)||[]).length,'Every setup-node step must have a recognized job policy');
}

async function runNightlyRunnerChecks({ check, temp, identity, rootDir }) {
  const fixture = path.join(temp, 'nightly'); fs.mkdirSync(fixture);
  const save = (name, value) => writeJsonReport(value, name, fixture);
  await check('Current CI contracts pack and capture the standalone RMT kernel', () => {
    const output = '.xtend-test-results/xtend-pack-dry-run-rmt-kernel.json';
    const args = ['pack', '--workspace', 'rmt-kernel', '--dry-run', '--json', '--silent'];
    const line = `npm ${args.join(' ')} > ${output}`;
    function projections(definition) {
      return Object.entries(definition.ci).flatMap(([profile, spec]) => (spec.additionalChecks || []).flatMap((row, index) =>
        ['command', 'commands'].flatMap(key => (Array.isArray(row[key]) ? row[key] : row[key] ? [row[key]] : [])
          .map((command, commandIndex) => ({ profile, index, key, commandIndex, command })))))
        .filter(row => row.command.includes('npm pack --workspace xtendrmt'));
    }
    function verify(definition) {
      const projected = projections(definition);
      for (const profile of ['ci-pr', 'ci-release', 'ci-nightly', 'ci-validation'])
        assert(projected.some(row => row.profile === profile), `Missing current workspace pack projection: ${profile}`);
      for (const row of projected)
        assert.equal(row.command.split('\n').filter(command => command === line).length, 1, `Missing or duplicate kernel pack: ${row.profile}/${row.index}`);
      const nightly = definition.ci['ci-nightly'];
      const producer = nightly.phases.pack_workspaces.commands.filter(command => command.command === 'npm'
        && command.args[0] === 'pack' && command.args[command.args.indexOf('--workspace') + 1] === 'rmt-kernel');
      assert.equal(producer.length, 1, 'Nightly must execute exactly one kernel pack command');
      assert.deepEqual(producer[0], { command: 'npm', args, output });
      assert.deepEqual(nightly.artifacts.filter(artifact => artifact.path === output),
        [{ path: output, kind: 'pack', producer: 'pack_workspaces' }], 'Nightly must capture exactly the produced kernel pack evidence');
    }
    verify(catalog);
    for (const row of projections(catalog)) {
      const missing = structuredClone(catalog), target = missing.ci[row.profile].additionalChecks[row.index];
      if (Array.isArray(target[row.key])) target[row.key][row.commandIndex] = target[row.key][row.commandIndex].replace(line + '\n', '');
      else target[row.key] = target[row.key].replace(line + '\n', '');
      assert.throws(() => verify(missing), /kernel pack/);
    }
    for (const mutate of [
      nightly => { nightly.phases.pack_workspaces.commands = nightly.phases.pack_workspaces.commands.filter(command => command.output !== output); },
      nightly => { nightly.phases.pack_workspaces.commands.push(structuredClone(nightly.phases.pack_workspaces.commands.find(command => command.output === output))); },
      nightly => { nightly.artifacts = nightly.artifacts.filter(artifact => artifact.path !== output); },
      nightly => { nightly.artifacts.find(artifact => artifact.path === output).producer = 'pack_root'; }
    ]) {
      const missing = structuredClone(catalog); mutate(missing.ci['ci-nightly']);
      assert.throws(() => verify(missing), /kernel pack/);
    }
  });
  await check('Nightly locks reject missing root locks, dependency drift and internal registry copies', () => {
    assert(verifyCiDependencyLocks({rootDir}).ok);
    const manifest = {name:'root',version:'1.0.0',workspaces:['packages/internal'],devDependencies:{external:'1.0.0'}};
    const internal = {name:'@fixture/internal',version:'1.0.0'};
    const lock = {packages:{'':manifest,'packages/internal':internal,'node_modules/@fixture/internal':{link:true,resolved:'packages/internal'}}};
    save('package.json',manifest);save('packages/internal/package.json',internal);
    const inspect=()=>verifyCiDependencyLocks({rootDir:fixture,productPaths:[]});
    assert.equal(inspect().ok,false);
    save('package-lock.json',lock);assert.equal(inspect().ok,true);
    lock.packages['node_modules/external/node_modules/@fixture/internal']={version:'1.0.0',resolved:'https://registry.example/internal'};
    save('package-lock.json',lock);assert.equal(inspect().ok,false);
    delete lock.packages['node_modules/external/node_modules/@fixture/internal'];
    save('package-lock.json',lock);manifest.devDependencies.external='2.0.0';save('package.json',manifest);assert.equal(inspect().ok,false);
  });
  await check('Nightly rejects unknown, empty, contradictory and missing-browser Runtime artifacts', () => {
    const {inspectArtifact}=require('../../scripts/test-runner/nightly-evidence');
    const definition=catalog.ci['ci-nightly'].artifacts.find(a=>a.path.endsWith('xtend-xtensions-runtime-browser-report.json'));
    const file=path.join(temp,'runtime-outcome.json');
    const spec={...definition,path:path.basename(file)};
    const good={schema:definition.expectedSchema,ok:true,passed:Array.from({length:86},(_,i)=>`case-${i}`),failed:[],pageErrors:[],versions:{react:'18.3.1',vue:'3.5.22'},node:process.version,mode:'chromium',browser:'actual-browser',exports:{legacySynchronousContracts:true,declarationExportParity:true,browserConditionParity:true,actualBrowserParity:true}};
    const inspect=value=>{fs.writeFileSync(file,JSON.stringify(value));return inspectArtifact(spec,{rootDir:temp});};
    assert(inspect(good).valid);
    for(const bad of [{...good,schema:'unrelated'},{...good,passed:[]},{...good,failed:[{name:'broken'}]},{...good,pageErrors:['crash']},{...good,browser:null},{...good,mode:'jsdom'},{...good,exports:{...good.exports,actualBrowserParity:false}}])assert(!inspect(bad).valid);
  });
  await check('Missing PHP or browser capabilities are explicit failures', async () => {
    const positive=await probeCapabilities({commandProbe:()=> 'available',browserProbe:()=>({ok:true})});
    assert(positive.ok);
    const negative=await probeCapabilities({commandProbe:command=>{if(command==='php')throw Error('PHP unavailable');return 'available';},browserProbe:()=>{throw Error('Browser unavailable');}});
    assert(!negative.ok);assert.equal(negative.checks.filter(c=>!c.ok).length,2);
  });
  await check('Profile preflight preserves optional coverage and validates PHP iconv behavior', async () => {
    const {spawnSync}=require('node:child_process');
    const commandProbe=(command,args)=>{
      const result=spawnSync(command,args,{encoding:'utf8',timeout:10000});
      if(result.error || result.status!==0)throw Error(result.error?.message || result.stderr);
      return result.stdout.trim();
    };
    assert.match(commandProbe('php',['-r',PHP_PROBE]),/^\d+\./);
    assert.throws(()=>commandProbe('php',['-n','-d','disable_functions=iconv','-r',PHP_PROBE]),/iconv/);
    const withoutPhp=await probeCapabilities({profile:'core',commandProbe:(command)=>{assert.notEqual(command,'php');return 'available';},browserProbe:()=>{throw Error('must not probe unselected browser');}});
    assert(withoutPhp.ok);
    const optional=await probeCapabilities({suiteIds:['maraca-app-services-build'],commandProbe:()=> 'available',browserProbe:()=>{throw Error('optional browser absent');}});
    assert(optional.ok);assert.equal(optional.checks.find(c=>c.id==='browser-and-loopback').required,false);
    const mandatory=await probeCapabilities({suiteIds:['ssr-pages-browser'],commandProbe:()=> 'available',browserProbe:()=>{throw Error('required browser absent');}});
    assert(!mandatory.ok);
    const laravel=await probeCapabilities({suiteIds:['ssr-pages-laravel'],commandProbe:()=> 'available'});
    if(!process.env.XTEND_LARAVEL_FIXTURE)assert(!laravel.ok,'unset fixture cannot count as installed');
    for(const profile of ['ci-pr','ci-release','ci-nightly']){
      const r=requirementsFor({profile});
      assert.equal(r.requireNoSkips,Boolean(catalog.profiles[profile].requireNoSkips));
      assert.deepEqual(r.advisory,catalog.profiles[profile].advisory || []);
    }
    assert.throws(()=>requirementsFor({profile:'nonexistent-profile'}),/Unknown/);
    const previousPhp=process.env.XTEND_PHP_BINARY;
    try {
      process.env.XTEND_PHP_BINARY='explicit-php';
      assert.deepEqual(requirementsFor({suiteIds:['ssr-pages-php']}).phpCommands,['explicit-php']);
      assert.deepEqual(requirementsFor({suiteIds:['rmt-php-ssr-adapter']}).phpCommands,['php']);
    } finally {if(previousPhp===undefined)delete process.env.XTEND_PHP_BINARY;else process.env.XTEND_PHP_BINARY=previousPhp;}
  });
  await check('Toolchain provenance changes with PHP configuration and executable identity', () => {
    const {spawnSync}=require('node:child_process');
    const regular=toolchainIdentity();
    const withoutIni=toolchainIdentity({commandProbe:(command,args)=>{
      const result=spawnSync(command,command==='php'?['-n',...args]:args,{encoding:'utf8',timeout:10000});
      if(result.error || result.status!==0)throw Error('unavailable');return result.stdout.trim();
    }});
    assert(regular.php.find(p=>p.command==='php').available);
    assert.notDeepEqual(regular.php,withoutIni.php);
    const changed=toolchainIdentity({commandProbe:()=> 'different runtime identity'});
    assert.notDeepEqual(regular,changed);
    const missing=toolchainIdentity({commandProbe:()=>{throw Error('missing');}});
    assert(missing.php.every(p=>p.available===false),'unavailable tools are identity evidence, not a provenance crash');
  });
  await check('Catalog readers bind suite registration and implementation without CLI text markers', () => {
    const {readRunnerCatalog}=require('../utils/test-catalog');
    const directory=path.join(temp,'catalog-probe');fs.mkdirSync(path.join(directory,'scripts/test-runner'),{recursive:true});
    const source={suites:[{id:'fixture',label:'Fixture',description:'probe',implementations:[{path:'tests/fixture.js',function:'runFixture'}]}]};
    const file=path.join(directory,'scripts/test-runner/catalog.json');fs.writeFileSync(file,JSON.stringify(source));
    let view=readRunnerCatalog(directory);assert(view.hasSuite('fixture'));assert(view.hasImplementation({path:'tests/fixture.js',function:'runFixture'}));
    source.suites[0].id='different';source.suites[0].implementations[0].function='wrong';fs.writeFileSync(file,JSON.stringify(source));
    view=readRunnerCatalog(directory);assert(!view.hasSuite('fixture'));assert(!view.hasImplementation({path:'tests/fixture.js',function:'runFixture'}));
  });
  await check('CI cache setup needs no npm invocation before the required package manager is installed', () => {
    const {configureNpmCache}=require('../../scripts/configure_npm_cache');
    const commandFile=path.join(fixture,'github-env');
    const directory=configureNpmCache({RUNNER_TEMP:fixture,GITHUB_ENV:commandFile});
    assert.equal(fs.readFileSync(commandFile,'utf8'),`NPM_CONFIG_CACHE=${directory}\nXTEND_NPM_CACHE=${directory}\n`);
    assert(fs.statSync(directory).isDirectory());
    assert.throws(()=>configureNpmCache({}),/required/);
    for(const name of ['xtend-default-gates.yml','xtend-nightly-build.yml','xtend-browser-hypervisor-matrix.yml']){
      const source=fs.readFileSync(path.join(rootDir,'.github/workflows',name),'utf8');
      assertWorkflowCachePolicy(name,source);
    }
  });
  await check('CI cache policy rejects canary caching, missing ordinary caches and unknown uncached jobs', () => {
    const name='xtend-default-gates.yml';
    const source=fs.readFileSync(path.join(rootDir,'.github/workflows',name),'utf8');
    const start=source.indexOf('  core-installed-consumers:');
    assert(start>=0);
    const prefix=source.slice(0,start),canary=source.slice(start);
    assertWorkflowCachePolicy(name,source);
    assert.throws(()=>assertWorkflowCachePolicy(name,prefix+canary.replace('package-manager-cache: false','package-manager-cache: true')),/disable setup-node/);
    assert.throws(()=>assertWorkflowCachePolicy(name,prefix+canary.replace('package-manager-cache: false','package-manager-cache: false\n          cache: npm')),/must not query npm/);
    assert.throws(()=>assertWorkflowCachePolicy(name,prefix+canary.replace('    steps:','    steps:\n      - uses: actions/cache@55cc8345863c7cc4c66a329aec7e433d2d1c52a9')),/must not restore persisted cache/);
    assert.throws(()=>assertWorkflowCachePolicy(name,prefix+canary.replace('    steps:','    steps:\n      - uses: actions/cache@v4')),/must not restore persisted cache/);
    assert.throws(()=>assertWorkflowCachePolicy(name,prefix+canary.replace('    steps:','    steps:\n      - uses: actions/cache/restore@55cc8345863c7cc4c66a329aec7e433d2d1c52a9')),/must not restore persisted cache/);
    assert.throws(()=>assertWorkflowCachePolicy(name,source.replace('run: node scripts/configure_npm_cache.js','run: node scripts/unrecognized-cache.js')),/Missing cache configuration/);
    assert.throws(()=>assertWorkflowCachePolicy(name,source.replace('uses: actions/cache@55cc8345863c7cc4c66a329aec7e433d2d1c52a9','uses: actions/checkout@55cc8345863c7cc4c66a329aec7e433d2d1c52a9')),/Missing cache restoration/);
    assert.throws(()=>assertWorkflowCachePolicy(name,source+'\n'+canary.replace('  core-installed-consumers:','  unrecognized-uncached-job:')),/Missing cache configuration/);
  });
  await check('Publisher cache policy preserves configuration and rejects every separate restoration', () => {
    const name='xtend-default-gates.yml';
    const source=fs.readFileSync(path.join(rootDir,'.github/workflows',name),'utf8');
    const start=source.indexOf('  npm-publish-latest:');
    assert(start>=0);
    const next=source.slice(start+1).search(/^  [a-zA-Z0-9_-]+:\s*$/m);
    const end=next<0?source.length:start+1+next;
    const prefix=source.slice(0,start),publisher=source.slice(start,end<0?source.length:end),suffix=end<0?'':source.slice(end);
    const mutate=replacement=>prefix+replacement+suffix;
    assertWorkflowCachePolicy(name,source);
    for(const action of ['actions/cache@55cc8345863c7cc4c66a329aec7e433d2d1c52a9','actions/cache@v4','actions/cache/restore@55cc8345863c7cc4c66a329aec7e433d2d1c52a9']) {
      assert.throws(()=>assertWorkflowCachePolicy(name,mutate(publisher.replace('    steps:','    steps:\n      - uses: '+action))),/must not restore a separate dependency cache/);
    }
    assert.throws(()=>assertWorkflowCachePolicy(name,mutate(publisher.replace('package-manager-cache: false','package-manager-cache: true'))),/disable setup-node/);
    assert.throws(()=>assertWorkflowCachePolicy(name,mutate(publisher.replace('run: node scripts/configure_npm_cache.js','run: node scripts/unrecognized-cache.js'))),/Missing cache configuration/);
  });
  await check('Failed prerequisites block dependent commands; independent phases and partial receipts survive a timeout', async () => {
    const artifact={path:'phase.json',kind:'outcome',producer:'last'};
    const command=args=>({command:'node',args});
    const contract={artifacts:[artifact],phases:{
      first:{commands:[command(['-e','console.error("controlled failure");process.exit(4)'])],timeoutMs:10000},
      blocked:{commands:[command(['-e','throw Error("must not execute")'])],dependsOn:['first'],timeoutMs:10000},
      timeout:{commands:[command(['-e',`const fs=require('fs'); const child=require('child_process').spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'});fs.writeFileSync('owned-child.pid',String(child.pid));process.on('SIGTERM',()=>{});setInterval(()=>{},1000);`])],timeoutMs:500},
      last:{commands:[{...command(['-e','console.log(JSON.stringify({schema:"fixture",ok:true}))']),output:artifact.path}],timeoutMs:10000}
    }};
    const previousRun = process.env.XTEND_TEST_RUN_ID;
    begin({rootDir:fixture,provenance:identity});
    if (previousRun === undefined) delete process.env.XTEND_TEST_RUN_ID; else process.env.XTEND_TEST_RUN_ID = previousRun;
    const run=id=>runPhase(id,{rootDir:fixture,contract,provenance:identity,cleanupMs:100});
    assert.equal((await run('first')).status,'failed');
    const blocked=await run('blocked');assert.equal(blocked.commands.length,0);assert.match(blocked.errors[0],/prerequisite/);
    const timed=await run('timeout');assert.equal(timed.commands[0].abortCause,'timeout');assert(timed.durationMs<5000);
    const ownedPid=Number(fs.readFileSync(path.join(fixture,'owned-child.pid'),'utf8'));
    await new Promise(resolve=>setTimeout(resolve,100));
    let alive=false;
    try { process.kill(ownedPid,0);alive=process.platform!=='linux'||!/\) Z /.test(fs.readFileSync(`/proc/${ownedPid}/stat`,'utf8')); } catch(error) {if(!['ESRCH','ENOENT'].includes(error.code))throw error;}
    assert(!alive,'owned descendants must terminate when the parent ignores SIGTERM');
    const last=await run('last');assert.equal(last.status,'passed');assert(last.artifacts[0].valid);
    await assert.rejects(run('last'),/already attempted/);
    await assert.rejects(runPhase('first',{rootDir:fixture,contract,provenance:{...identity,commit:'foreign'}}),/changed/);
    const receipt=JSON.parse(fs.readFileSync(path.join(fixture,SESSION_PATH)));assert.equal(Object.keys(receipt.phases).length,4);
  });
  await check('Nightly acceptance binds complete suite results and fresh artifacts to their producing phase and runtime', () => {
    const now=new Date().toISOString();
    const ids=profileIds('ci-nightly');
    const execution={schema:SCHEMA,executionId:'fixture-run',...identity,expected:ids,complete:true,status:'passed',startedAt:now,
      results:ids.map(id=>({id,executionId:canonicalSuite(id).id,startedAt:now,completedAt:now,result:normalizeSuiteResult({id,ok:true})}))};
    const definition={phases:{full_release:{blocking:true}},artifacts:[{path:'release.json',kind:'outcome',producer:'full_release',profile:'release'}]};
    save('release.json',summaryFor(execution,profileIds('release')));
    const receipt=inspectArtifact(definition.artifacts[0],{rootDir:fixture,startedAt:now,executionReport:execution});assert(receipt.valid);
    const previousRun=process.env.XTEND_TEST_RUN_ID;
    const session=begin({rootDir:fixture,provenance:identity});
    if(previousRun===undefined)delete process.env.XTEND_TEST_RUN_ID;else process.env.XTEND_TEST_RUN_ID=previousRun;
    session.phases={full_release:{status:'passed',startedAt:now,completedAt:now,artifacts:[receipt]}};
    const validate=(extra={})=>validateNightly({rootDir:fixture,contract:definition,provenance:identity,executionReport:execution,session,...extra});
    assert(validate().ok);
    for(const key of ['run','commit','sourceFingerprint','catalogFingerprint','runtime']) assert(!validate({provenance:{...identity,[key]:'foreign'}}).ok,key);
    assert(!validate({executionReport:{...execution,complete:false}}).ok);
    assert(!validate({executionReport:{...execution,results:execution.results.slice(1)}}).ok);
    const bad=structuredClone(execution);bad.results[0].result.skipCount=1;assert(!validate({executionReport:bad}).ok);
    save('release.json',createRunSummary([]));assert(!validate().ok);
    save('release.json',{schema:'fixture',ok:false});assert(!validate().ok);
    fs.writeFileSync(path.join(fixture,'release.json'),'');assert(!validate().ok);
    fs.rmSync(path.join(fixture,'release.json'));assert(!validate().ok);
    save('release.json',summaryFor(execution,profileIds('release')));fs.utimesSync(path.join(fixture,'release.json'),1,1);assert(!validate().ok);
    const pack={path:'pack.json',kind:'pack'};save(pack.path,[]);assert(!inspectArtifact(pack,{rootDir:fixture}).valid);
    const png={path:'shot.png',kind:'png'};fs.writeFileSync(path.join(fixture,png.path),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5xkAAAAASUVORK5CYII=','base64'));assert(!inspectArtifact(png,{rootDir:fixture}).valid,'corrupt CRC must fail');
  });
  await check('Nightly recognizes boolean acceptance outcomes without bypassing failure, identity or freshness checks', () => {
    const definitions = catalog.ci['ci-nightly'].artifacts.filter(spec =>
      spec.expectedSchema === 'xtend.xtensions.component-ssr-acceptance.v1'
      || spec.expectedSchema === 'xtend.rmtx.frontend-runtime-acceptance.v1');
    assert(definitions.length >= 3, 'Actual component SSR and both frontend execution modes remain mandatory');
    const now = new Date().toISOString();
    for (const definition of definitions) {
      const spec = { ...definition, path: 'boolean-acceptance.json' };
      const report = { schema: spec.expectedSchema, mode: spec.expectedMode, passed: true, acceptedForRelease: false };
      const inspect = value => { save(spec.path, value); return inspectArtifact(spec, { rootDir: fixture, startedAt: now }); };
      assert(inspect(report).valid, definition.path);
      for (const invalid of [
        { passed: false }, { passed: 'true' }, { passed: 1 }, { passed: null },
        { ok: false }, { status: 'failed' }, { failedCount: 1 }, { failureCount: 1 }, { errors: ['controlled failure'] },
        { schema: 'foreign.schema' }, ...(spec.expectedMode ? [{ mode: 'foreign-mode' }] : [])
      ]) assert(!inspect({ ...report, ...invalid }).valid, JSON.stringify(invalid));
      assert(!inspect({ ...report, ok: true, passed: false }).valid, 'A contradictory success flag cannot hide an explicit failure');
      assert(inspect(report).valid);
      fs.utimesSync(path.join(fixture, spec.path), 1, 1);
      assert(!inspectArtifact(spec, { rootDir: fixture, startedAt: now }).valid, 'Passed reports must still be fresh');
    }
  });
  await check('Nightly catalog keeps all additional checks blocking and uses one suite execution', () => {
    assert(catalog.profiles['ci-nightly'].requireNoSkips);
    assert(catalog.ci['ci-nightly'].additionalChecks.every(check=>check.advisory===false));
    const workflow=fs.readFileSync(path.join(rootDir,'.github/workflows/xtend-nightly-build.yml'),'utf8');
    assert(!workflow.includes('install_erp'));
    const mainJob = workflow.split('  nightly-build:\n')[1].split(/\n  [\w-]+:\n/)[0];
    assert(!mainJob.includes('--verify '), 'The bounded legacy Nightly phase still executes its suite plan once');
    const rmtxProducer = workflow.split('  rmtx-release-acceptance:\n')[1].split(/\n  [\w-]+:\n/)[0];
    assert.equal((workflow.match(/--verify /g)||[]).length, 1, 'Only the separate actual RMTX producer re-verifies its execution');
    assert(rmtxProducer.includes('--verify rmtx-joint-release'));
    assert.equal((workflow.match(/nightly.js phase full_release/g)||[]).length,1);
    assert(workflow.includes('runs-on: ubuntu-24.04'));
    const jobs=workflow.slice(workflow.indexOf('\njobs:\n')).split(/\n  [\w-]+:\n/).slice(1);
    assert.equal(jobs.length,5);
    for(const job of jobs){
      const setup=job.indexOf('uses: actions/setup-node@');
      const configure=job.indexOf('name: Configure npm download cache');
      assert(configure>=0 && configure<setup,'npm cache must be configured before setup-node queries it');
      const header=job.slice(0,job.indexOf('\n    steps:'));
      const jobEnv=header.match(/^    env:\n(?:      .*\n)*/m)?.[0] || '';
      assert(!jobEnv.includes('${{ runner.'),'runner context is unavailable in job-level env');
    }
    assert(workflow.includes('nightly_finalize.outputs.accepted') || workflow.includes('steps.nightly_finalize.outcome'));
  });
}
module.exports = {runNightlyRunnerChecks};
