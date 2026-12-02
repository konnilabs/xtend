// SPDX-License-Identifier: Apache-2.0
// Private API1: the pure XCommand keymap projection for the captured Native DTO.
// String labels remain literal; this module never reads a browser or singleton.
export const NATIVE_KEYMAP_MODEL_API_VERSION='1.0.0';
export function createNativeKeymapModelV1(entries=[],options={}){
 const locale=options.locale||'en',platform=options.platform||(/Mac|iPhone|iPad/u.test(options.navigatorPlatform||'')?'mac':'pc'),groups=new Map();
 for(const entry of entries){
  const group=entry.group||'general';if(!groups.has(group))groups.set(group,[]);
  groups.get(group).push(Object.freeze({id:entry.id,icon:entry.icon,label:entry.label||entry.id,sequence:Object.freeze((entry.sequence||[]).map(token=>token.replace(/^Mod\+/u,platform==='mac'?'⌘+':'Ctrl+')))}));
 }
 const language=locale.toLowerCase().split(/[-_]/u)[0],title=language==='de'?'Tastenkombinationen':'Keyboard shortcuts';
 return Object.freeze({locale,platform,title,groups:Object.freeze([...groups].map(([id,commands])=>Object.freeze({id,commands:Object.freeze(commands)})))});
}
