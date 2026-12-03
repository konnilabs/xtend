const defaults = Object.freeze({maxBytes:262144,maxDepth:32,maxNodes:10000});

function limit(value, fallback) {
  if (value === undefined) return fallback;
  if (!Number.isSafeInteger(value) || value <= 0) throw new RangeError('Remote preflight limits must be positive safe integers.');
  return value;
}

// Count containers and values before JSON.parse allocates the remote object graph.
function checkStructure(text, maxDepth, maxNodes) {
  let depth=0, nodes=0, quoted=false, escaped=false, token=false;
  const count=()=>{if(++nodes>maxNodes)throw new RangeError('Remote preflight exceeds the member limit.');};
  for (const character of text) {
    if (quoted) {
      if (escaped) escaped=false;
      else if(character==='\\') escaped=true;
      else if(character==='"') quoted=false;
      continue;
    }
    if(character==='"'){count();quoted=true;token=false;}
    else if(character==='{'||character==='['){count();if(++depth>maxDepth)throw new RangeError('Remote preflight exceeds the depth limit.');token=false;}
    else if(character==='}'||character===']'){depth--;token=false;}
    else if(character===','||character===':'||/\s/u.test(character))token=false;
    else if(!token){count();token=true;}
  }
}

/** Read an untrusted preflight without an unbounded response.json()/text() allocation. */
export async function readBoundedRemotePreflight(response, options = {}) {
  const maxBytes=limit(options.maxBytes,defaults.maxBytes);
  const maxDepth=limit(options.maxDepth,defaults.maxDepth);
  const maxNodes=limit(options.maxNodes,defaults.maxNodes);
  const declared=response.headers?.get('content-length');
  if(declared!==null && declared!==undefined && (!/^\d+$/u.test(declared)||Number(declared)>maxBytes)) {
    void response.body?.cancel().catch(()=>{});
    throw new RangeError('Remote preflight exceeds the byte limit.');
  }
  if(!response.body?.getReader)throw new Error('Remote preflight requires a readable response body.');
  const reader=response.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true});
  let bytes=0, text='', complete=false;
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done){complete=true;break;}
      bytes+=value.byteLength;
      if(bytes>maxBytes)throw new RangeError('Remote preflight exceeds the byte limit.');
      text+=decoder.decode(value,{stream:true});
    }
    text+=decoder.decode();
    checkStructure(text,maxDepth,maxNodes);
    const result=JSON.parse(text);
    if(!result || typeof result!=='object' || Array.isArray(result))throw new Error('Remote preflight must be a JSON object.');
    return result;
  } finally {
    if(!complete)void reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
}
