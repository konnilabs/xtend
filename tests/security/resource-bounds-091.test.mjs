import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {readBoundedRemotePreflight} from '../../xtend-maraca/remote-preflight.mjs';

const require=createRequire(import.meta.url);
const {createXSurfaceStreamFragment,createXSurfaceShardPlan,createXSurfaceShardServer,serializeXSurfaceShardPlan,
  XSURFACE_SHARD_PAYLOAD_LIMIT_CODE,XSURFACE_SHARD_NON_SERIALIZABLE_PAYLOAD_CODE}=require('../../xsurface-shard');

function streamed(chunks, headers={}) {
  let cancelled=false, reads=0;
  const body=new ReadableStream({pull(controller){reads++;if(chunks.length)controller.enqueue(chunks.shift());else controller.close();},cancel(){cancelled=true;}});
  return {response:{body,headers:new Headers(headers),json(){throw Error('Eager parsing is forbidden.');}},cancelled:()=>cancelled,reads:()=>reads};
}
const encode=value=>new TextEncoder().encode(value);

// acf_887ef5aebf4da2c61b97793a3a900b88
test('preflight rejects declared and streamed oversize bodies before JSON parsing',async()=>{
  const declared=streamed([encode('{}')],{'content-length':'1000'});
  await assert.rejects(readBoundedRemotePreflight(declared.response,{maxBytes:32}),/byte limit/);
  assert.equal(declared.cancelled(),true);
  const streamedBody=streamed(Array.from({length:100},()=>encode(' '.repeat(16))));
  await assert.rejects(readBoundedRemotePreflight(streamedBody.response,{maxBytes:32}),/byte limit/);
  assert.equal(streamedBody.cancelled(),true);
  assert.ok(streamedBody.reads()<=4,'network input is cancelled at the first over-limit chunk');
  const dishonest=streamed([encode('x'.repeat(33))],{'content-length':'2'});
  await assert.rejects(readBoundedRemotePreflight(dishonest.response,{maxBytes:32}),/byte limit/);
});

test('preflight bounds depth and members, preserves split UTF-8 and rejects malformed JSON',async()=>{
  const deep='{"plan":'+ '['.repeat(80)+'0'+']'.repeat(80)+'}';
  await assert.rejects(readBoundedRemotePreflight(new Response(deep)),/depth limit/);
  await assert.rejects(readBoundedRemotePreflight(new Response(JSON.stringify({values:Array(30).fill(0)})),{maxNodes:10}),/member limit/);
  const text='{"remoteSurfacePlan":{"owner":"équipe","literal":"[\\\"{}]"}}', bytes=encode(text);
  const chunks=Array.from(bytes,byte=>new Uint8Array([byte]));
  assert.deepEqual(await readBoundedRemotePreflight(streamed(chunks).response),JSON.parse(text));
  await assert.rejects(readBoundedRemotePreflight(new Response('{bad')));
  await assert.rejects(readBoundedRemotePreflight(new Response('[]')),/JSON object/);
  await assert.rejects(readBoundedRemotePreflight(new Response('{}'),{maxBytes:0}),/positive/);
});

// acf_7b5641299544ac8502b415a2ef323440
test('shard refuses deep, wide, byte-heavy, cyclic and executable values without recursion',()=>{
  let deep={};for(let index=0;index<20000;index++)deep={child:deep};
  for(const payload of [deep,Array(20000).fill(0),'x'.repeat(1048577)]){
    const fragment=createXSurfaceStreamFragment({payload});
    assert.equal(fragment.ok,false);
    assert.equal(fragment.payload,null);
    assert.equal(fragment.diagnostics[0].code,XSURFACE_SHARD_PAYLOAD_LIMIT_CODE);
  }
  const cycle={};cycle.self=cycle;
  let executed=false;
  const getter={get value(){executed=true;throw Error('Accessor executed.');}};
  for(const payload of [cycle,getter,{toJSON(){executed=true;return {}; }},{value:Infinity},{fn(){}}]){
    const result=createXSurfaceStreamFragment({payload});
    assert.equal(result.ok,false);assert.equal(result.diagnostics[0].code,XSURFACE_SHARD_NON_SERIALIZABLE_PAYLOAD_CODE);
  }
  assert.equal(executed,false);
  assert.throws(()=>createXSurfaceShardPlan({remoteSurface:{kind:'remote',data:deep}}),{code:XSURFACE_SHARD_PAYLOAD_LIMIT_CODE});
  assert.throws(()=>serializeXSurfaceShardPlan(deep),{code:XSURFACE_SHARD_PAYLOAD_LIMIT_CODE});
});

test('shard safely clones JSON, enforces configured caps, and preserves hostile property names as data',()=>{
  const payload=JSON.parse('{"__proto__":{"polluted":true},"safe":[1,"text",null,false]}');
  const result=createXSurfaceStreamFragment({surfaceId:'remoteSurface:safe',payload});
  assert.equal(result.ok,true);assert.deepEqual(result.payload,payload);assert.notEqual(result.payload,payload);
  assert.equal(Object.prototype.polluted,undefined);
  assert.equal(createXSurfaceStreamFragment({payload:{a:{b:1}}},{maxPayloadDepth:2}).ok,false);
  assert.equal(createXSurfaceStreamFragment({payload:Array(12).fill(0)},{maxPayloadNodes:10}).ok,false);
  assert.equal(createXSurfaceStreamFragment({payload:'é'.repeat(64)},{maxPayloadBytes:128}).ok,false);
  const serialized=serializeXSurfaceShardPlan({z:1,a:{d:2,b:3}});
  assert.equal(serialized,'{\n  "a": {\n    "b": 3,\n    "d": 2\n  },\n  "z": 1\n}\n');
});

test('shard retention is bounded, independent of returned payload mutations, and cleared by lifecycle',()=>{
  const input={remoteSurfaces:[{kind:'remote',surfaceId:'remoteSurface:a'},{kind:'remote',surfaceId:'remoteSurface:b'}]};
  const server=createXSurfaceShardServer({input,maxRetainedFragments:3});
  for(let index=0;index<50;index++)assert.equal(server.publishFragment({surfaceId:'remoteSurface:a',payload:{index}}).ok,true);
  assert.equal(server.snapshot().fragmentCount,3);
  const fragment=server.publishFragment({surfaceId:'remoteSurface:a',payload:{safe:true}});
  fragment.payload.huge='x'.repeat(1048577);
  assert.equal(server.snapshot().fragmentCount,3,'returned payloads are not retained by the server');
  server.publishFragment({surfaceId:'remoteSurface:b',payload:1});
  server.attach('remoteSurface:a');server.detach('remoteSurface:a');
  assert.equal(server.snapshot().fragmentCount,1,'detach clears only matching fragments');
  server.cancel('remoteSurface:b');assert.equal(server.snapshot().fragmentCount,0);
  server.publishFragment({payload:1});server.plan(input);assert.equal(server.snapshot().fragmentCount,0);
  server.publishFragment({payload:1});assert.equal(server.dispose().fragmentCount,0);assert.deepEqual(server.snapshot().lifecycle,[]);
  assert.equal(server.publishFragment({payload:1}).ok,false);
  const byteBounded=createXSurfaceShardServer({maxRetainedFragmentBytes:64});
  for(let index=0;index<30;index++)byteBounded.publishFragment({payload:'x'.repeat(400)});
  assert.ok(byteBounded.snapshot().fragmentCount<=1);
  byteBounded.dispose();
});

// acf_415834173b984f81649b0a4daf310841: Execute the production Laravel host
// with strict framework doubles; json() throws if eager decoding regresses.
test('Laravel caps raw reads before a single decode, validates route IDs, and invokes safe requests',()=>{
  const script=String.raw`
namespace Symfony\Component\HttpFoundation { class Response {public function __construct(public mixed $body=null,public int $status=200,public array $headers=[]){} } }
namespace Illuminate\Http {
class Request {
 public int $reads=0; public mixed $stream; public object $headers;
 public function __construct(string $raw,array $headers=[]) {$this->stream=fopen('php://temp','r+');fwrite($this->stream,$raw);rewind($this->stream);$this->headers=new class($headers) {public function __construct(private array $values){} public function get($name){return $this->values[strtolower($name)]??null;} public function all(){return $this->values;}};}
 public function json(){throw new \RuntimeException('Eager Laravel json() must never be called.');}
 public function getContent($resource=false){$this->reads++;if(!$resource)throw new \RuntimeException('Unbounded raw read.');rewind($this->stream);return $this->stream;}
} }
namespace Ccslabs\XTend {function json_decode(...$args){$GLOBALS['decodes']++;return \json_decode(...$args);} }
namespace {
$GLOBALS['decodes']=0;$GLOBALS['invoked']=0;
function response(...$args){if(count($args))return new \Symfony\Component\HttpFoundation\Response(...$args);return new class {function json($body,$status){return new \Symfony\Component\HttpFoundation\Response($body,$status);} };}
function report($error){throw $error;}
function createRmtPhpAppServiceAdapter($manifest,$registry,$options){return new class {function handleHttpRequest($body,$headers,$context){if(!is_array($body))throw new \RuntimeException('The already decoded body must be reused.');$GLOBALS['invoked']++;return ['body'=>'accepted','status'=>200,'headers'=>[]];}function dispose(){}};}
require getcwd().'/laravel/src/AppServiceHost.php';
function check($condition,$message){if(!$condition)throw new \RuntimeException($message);}
$host=new \Ccslabs\XTend\AppServiceHost([],[],['maxRequestBytes'=>128]);
foreach([[],['content-length'=>'1']] as $headers){$before=$GLOBALS['decodes'];$request=new \Illuminate\Http\Request(str_repeat('x',10000),$headers);check($host->handle($request,'save')->status===413,'Raw oversize accepted');check($GLOBALS['decodes']===$before,'Oversize decoded');check(ftell($request->stream)===129,'Read was not bounded');}
$request=new \Illuminate\Http\Request('{}',['content-length'=>'10000000']);$before=$GLOBALS['decodes'];check($host->handle($request,'save')->status===413,'Declared oversize accepted');check($request->reads===0 && $GLOBALS['decodes']===$before,'Declared oversize was read or decoded');
foreach(['{bad','[]','{"serviceId":[]}','{"serviceId":"other"}','{"serviceId":"bad/id"}'] as $raw){$request=new \Illuminate\Http\Request($raw);check($host->handle($request,'save')->status===400,'Invalid request accepted');}
$request=new \Illuminate\Http\Request('{"serviceId":"bad/id"}');check($host->handle($request,'bad/id')->status===400,'Invalid matching ID accepted');
$before=$GLOBALS['decodes'];$request=new \Illuminate\Http\Request('{"serviceId":"save","input":{"safe":true}}');check($host->handle($request,'save')->status===200,'Safe request rejected');check($GLOBALS['decodes']===$before+1 && $GLOBALS['invoked']===1,'Decode or dispatch count wrong');
foreach([0,-1,'abc',1.5] as $limit){try{(new \Ccslabs\XTend\AppServiceHost([],[],['maxRequestBytes'=>$limit]))->handle(new \Illuminate\Http\Request('{}'),'save');throw new \RuntimeException('Unsafe configured limit accepted');}catch(\InvalidArgumentException $expected){}}
echo 'passed';
}`;
  const output=execFileSync('php',['-r',script],{cwd:fileURLToPath(new URL('../..',import.meta.url)),encoding:'utf8'});
  assert.equal(output,'passed');
});
