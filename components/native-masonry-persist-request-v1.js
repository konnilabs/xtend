// SPDX-License-Identifier: Apache-2.0
// Additive Native-only DTO API1. It grants no storage or host I/O authority.
export const NATIVE_MASONRY_PERSIST_REQUEST_SCHEMA_V1='xtend.rmt.native-masonry-persist-request.v1';
export const NATIVE_MASONRY_PERSIST_REQUEST_API_VERSION_V1='1.0.0';
export function createNativeMasonryPersistRequestV1(order){
 if(!Array.isArray(order)||Object.getPrototypeOf(order)!==Array.prototype||Reflect.ownKeys(order).length!==order.length+1)throw new TypeError('Masonry persistence requires a dense typed-key array');
 const seen=new Set(),values=[];
 for(let index=0;index<order.length;index++){
  const descriptor=Object.getOwnPropertyDescriptor(order,String(index));
  if(!descriptor||!Object.hasOwn(descriptor,'value')||!descriptor.enumerable)throw new TypeError('Masonry persistence keys must be own data');
  const key=descriptor.value,valid=typeof key==='string'?key.length>0&&key.trim()===key&&!['__proto__','constructor','prototype'].includes(key):typeof key==='number'&&Number.isSafeInteger(key)&&key>=0&&!Object.is(key,-0);
  if(!valid)throw new TypeError('Masonry persistence requires stable typed keys');
  const id=JSON.stringify([typeof key,key]);if(seen.has(id))throw new TypeError('Masonry persistence order contains duplicate typed keys');seen.add(id);values.push(key);
 }
 return Object.freeze({schema:NATIVE_MASONRY_PERSIST_REQUEST_SCHEMA_V1,apiVersion:NATIVE_MASONRY_PERSIST_REQUEST_API_VERSION_V1,order:Object.freeze(values)});
}
