// SPDX-License-Identifier: Apache-2.0
/** Prove the offered image/icon admission reaches the owned rendered resource. */
function descendants(root){
  const result=[];
  for(const node of root.querySelectorAll('*')){
    result.push(node);
    if(node.shadowRoot)result.push(...descendants(node.shadowRoot));
  }
  return result;
}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(check,message){
  const deadline=Date.now()+4000;
  while(Date.now()<deadline){const value=check();if(value)return value;await pause(10);}
  throw Error(message);
}
export async function assertUiImage({f,row,capability,proof,browserRun}){
  if(capability!=='resource.image'&&capability!=='resource.icon')return false;
  const owner=f.context.owner,foreign=document.querySelector('#foreign-root'),saved=foreign.outerHTML;
  const url=new URL('/role-image.svg',f.element.ownerDocument.baseURI);
  url.searchParams.set('resource',row.tag);url.searchParams.set('owner',f.root.id);
  const href=url.href,before=f.calls.length;
  if(row.tag==='x-button')await f.project({attributes:{icon:href,'icon-name':null}});
  else if(['x-footer','x-header','x-icon','x-lightbox'].includes(row.tag))await f.project({attributes:{src:href,...(row.tag==='x-lightbox'?{open:true}:{})}});
  else if(row.tag==='x-hero')await f.project({attributes:{'background-image':href}});
  else if(row.tag==='x-modal')await f.project({attributes:{content:'<p>Owned resource<img src="'+href+'" alt="Owned resource"></p>'}});
  else if(row.tag==='x-writer')await f.project({properties:{value:'<p>Owned resource<img src="'+href+'" alt="Owned resource"></p>'}});
  else throw Error('An actual rendered image oracle is required for '+row.tag);
  await f.idle();
  const admitted=f.calls.slice(before).find(call=>call.capability===capability&&call.args?.url===href);
  proof.ok(admitted,'The new URL must acquire its actual declared resource capability');
  proof.deepEqual(admitted.owner,owner,'Resource admission must use the exact current Surface owner');
  if(row.tag==='x-hero'){
    const hero=f.element.shadowRoot.querySelector('.hero');
    proof.ok(hero,'The owned Hero must render its actual image surface');
    proof.ok(getComputedStyle(hero).backgroundImage.includes(href),'The approved URL must reach the real rendered CSS background');
    if(browserRun)await until(()=>performance.getEntriesByName(href,'resource').find(entry=>entry.responseEnd>0&&entry.decodedBodySize>0),'The actual Hero CSS image never loaded in Chromium');
  }else{
    const image=descendants(f.element.shadowRoot).find(node=>node.localName==='img'&&node.src===href);
    proof.ok(image,'The admitted URL must reach an actual image within its owned shadow tree');
    proof.ok(image.isConnected,'The rendered image must remain connected to its current owner');
    if(browserRun)await until(()=>image.isConnected&&image.complete&&image.naturalWidth>0&&image.naturalHeight>0,'The actual owned image never decoded in Chromium: '+row.tag);
  }
  proof.ok(f.context.isCurrent()&&f.context.isActive(),'Actual resource work must retain its admitted active owner');
  proof.equal(foreign.outerHTML,saved,'Image admission cannot rewrite a foreign Surface');
  return true;
}
