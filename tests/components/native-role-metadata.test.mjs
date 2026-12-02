// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import './surface-bounds-limits.test.mjs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {roleCase} from '../../development/rmtx-a06/native-component-catalog/acceptance/role-ledger.mjs';
const require=createRequire(import.meta.url),ts=require('typescript'),{JSDOM}=require('jsdom');
const rootDir=path.resolve(fileURLToPath(new URL('../../',import.meta.url)));
const serviceMembers=require('../../development/rmtx-a06/native-component-catalog/acceptance/service-members.cjs');
const catalog=JSON.parse(fs.readFileSync(path.join(rootDir,'tools/rmt-language/rmtx-native-components-v2.json'),'utf8'));
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function valueType(rule){
 let type;
 if(rule.enum)type=rule.enum.map(value=>JSON.stringify(value)).join(' | ');
 else if(rule.type==='json')type='RmtJsonValue';
 else if(rule.type==='key')type='string | number';
 else if(rule.type==='array')type='ReadonlyArray<'+valueType(rule.items)+'>';
 else if(rule.type==='object')type=objectType(rule.fields,rule.optional||[]);
 else if(['string','number','boolean'].includes(rule.type))type=rule.type;
 else throw Error('Unqualified metadata type '+rule.type);
 return type+(rule.nullable?' | null':'');
}
function objectType(fields={},optional=[]){const entries=Object.entries(fields);return entries.length?'Readonly<{'+entries.map(([name,rule])=>'readonly '+JSON.stringify(name)+(optional.includes(name)?'?':'')+':'+valueType(rule)).join(';')+'}>':'Readonly<Record<string,never>>';}
function mapType(entries,field){return Object.keys(entries).length?'Readonly<{'+Object.entries(entries).map(([name,spec])=>'readonly '+JSON.stringify(name)+':'+field(spec)).join(';')+'}>':'Readonly<Record<string,never>>';}
let generated=`import type {RmtxNativeComponentTypeMapV2 as M} from '../../tools/rmt-language/rmtx-native-components-v2.js';\nimport type {RmtJsonValue} from '../../tools/rmt-language/rmt-tooling-public-types.js';\nimport {RMT} from '../../tools/rmt-language/rmtx.js';\ntype Equal<A,B>=(<T>()=>T extends A?1:2) extends (<T>()=>T extends B?1:2)?true:false;type Assert<T extends true>=T;\ntype AllTags=Assert<Equal<keyof M,${catalog.components.filter(c=>c.role==='ui'||c.role==='platform').map(c=>JSON.stringify(c.tag)).join('|')}>>;\n`;
for(const [index,c]of catalog.components.entries()){
 const expected='Readonly<{role:'+JSON.stringify(c.role)+';attributes:'+objectType(c.attributes)+';properties:'+objectType(c.properties)+';events:'+mapType(c.events,s=>valueType(s.payload))+';commands:'+mapType(c.commands,s=>'Readonly<{args:'+valueType(s.args)+';result:'+valueType(s.result)+';capability:'+JSON.stringify(s.capability)+'}>')+'}>';
 if(c.role==='ui'||c.role==='platform')generated+=`type Role${index}=Assert<Equal<M[${JSON.stringify(c.tag)}],${expected}>>;\n`;
 if(c.role==='ui'||c.role==='platform')generated+=`// @ts-expect-error Every advertised role keeps unknown attributes closed.\nRMT.Component({tag:${JSON.stringify(c.tag)},attributes:{__unadvertised_role_attribute:true}});\n`;
 else generated+=`// @ts-expect-error Service/demo roles confer no productive native view grant.\nRMT.Component({tag:${JSON.stringify(c.tag)}});\n`;
}
generated+=`import type {ManagedNativeServices} from '../../components/native-services.js';\n`;
for(const [tag,key]of Object.entries({'xtend-state':'state','x-utils':'utils','xtend-i18n':'i18n','x-theme':'theme'})){
 const members=serviceMembers.members[tag],names=[...new Set(['properties','commands','events'].flatMap(category=>members[category]||[]))].filter(name=>!name.includes('.')&&!name.includes('-'));
 generated+=`type Service_${key}=Assert<Equal<Exclude<${names.map(name=>JSON.stringify(name)).join('|')||'never'},keyof ManagedNativeServices[${JSON.stringify(key)}]>,never>>;\n`;
}
generated+=`import type {XtendI18nEventDetailMap} from '../../components/xtend-i18n.js';\nimport type {XThemeEventName} from '../../components/xtheme.js';\n`;
for(const[tag,type]of [['xtend-i18n','keyof XtendI18nEventDetailMap'],['x-theme','XThemeEventName']]){const names=(serviceMembers.members[tag].events||[]).filter(name=>name.includes('-'));generated+=`type Events_${tag.replace(/-/gu,'_')}=Assert<Equal<Exclude<${names.map(name=>JSON.stringify(name)).join('|')||'never'},${type}>,never>>;\n`;}
const virtualFile=path.join(rootDir,'tests/components/__native_role_metadata_qualification.mts');
const xtend = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
// Nested workspace declarations resolve the root package through these declared exports.
const paths = Object.fromEntries(Object.entries(xtend.exports).flatMap(([subpath, entry]) => {
  const target = typeof entry === 'string' ? entry : entry.node?.types ?? entry.types;
  if (typeof target !== 'string') return [];
  const specifier = subpath === '.' ? xtend.name : `${xtend.name}/${subpath.slice(2)}`;
  return [[specifier, [path.resolve(rootDir, target)]]];
}));
const options={strict:true,noEmit:true,skipLibCheck:false,types:[],target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.NodeNext,moduleResolution:ts.ModuleResolutionKind.NodeNext,lib:['lib.es2022.d.ts','lib.dom.d.ts'],paths};
const host=ts.createCompilerHost(options),read=host.readFile.bind(host),exists=host.fileExists.bind(host);
host.readFile=file=>path.resolve(file)===virtualFile?generated:read(file);host.fileExists=file=>path.resolve(file)===virtualFile||exists(file);
const program=ts.createProgram([virtualFile],options,host),diagnostics=ts.getPreEmitDiagnostics(program);
const diagnosticText=ts.formatDiagnosticsWithColorAndContext(diagnostics,{getCurrentDirectory:()=>rootDir,getCanonicalFileName:file=>file,getNewLine:()=> '\n'});
const typeCheck={passed:diagnostics.length===0,strict:true,skipLibCheck:false,tags:catalog.components.map(c=>c.tag).sort(),typescript:ts.version,qualificationSha256:hash(generated),diagnostics:diagnostics.length};
globalThis[Symbol.for('xtend.native-role-acceptance.type-check.v1')]=typeCheck;
const dom=new JSDOM('<!doctype html><main id="pure-reference"></main>',{url:'http://localhost/'}),saved=new Map();
for(const name of ['window','document','HTMLElement','Element','Node','Event','CustomEvent','customElements','MutationObserver','DOMParser','ShadowRoot','AbortController','AbortSignal']){saved.set(name,Object.getOwnPropertyDescriptor(globalThis,name));globalThis[name]=dom.window[name];}
const before=dom.window.document.body.innerHTML,modules=new Map();
for(const component of catalog.components.filter(c=>c.role!=='demo'))modules.set(component.tag,await import(pathToFileURL(path.join(rootDir,component.managedModule)).href));
const purity={html:dom.window.document.body.innerHTML,globals:{XTend:dom.window.XTend,icons:dom.window.__xtendIconRegistry},defined:catalog.components.filter(c=>dom.window.customElements.get(c.tag)).map(c=>c.tag)};
for(const component of catalog.components)roleCase(test,{tag:component.tag,category:'metadata',members:['identity','sourceGraph','typedContract','pureImport'],id:'complete current type, source and pure definition qualification'},proof=>{
 proof.equal(catalog.schema,'xtend.rmtx.native-components.v2');proof.equal(component.schema,'xtend.rmt.native-component-metadata.v2');proof.equal(catalog.components.filter(c=>c.tag===component.tag).length,1);
 for(const input of [{module:component.module,sha256:component.sha256},...(component.dependencies||[])])proof.equal(hash(fs.readFileSync(path.join(rootDir,input.module))),input.sha256,'Actual native source changed: '+input.module);
 proof.equal(typeCheck.passed,true,diagnosticText);proof.equal(typeCheck.tags.includes(component.tag),true);proof.equal(typeCheck.skipLibCheck,false);
 proof.equal(purity.html,before);proof.equal(purity.globals.XTend,undefined);proof.equal(purity.globals.icons,undefined);proof.equal(purity.defined.length,0);
 if(component.role==='ui'||component.role==='platform')proof.equal(typeof modules.get(component.tag)?.default,'function');
 else if(component.role==='service')proof.ok(Object.keys(modules.get(component.tag)||{}).length>0);
 else {proof.equal(component.role,'demo');proof.ok(generated.includes(`RMT.Component({tag:${JSON.stringify(component.tag)}})`),'Demo exclusion is part of the actual TypeScript qualification');}
});
test.after(()=>{dom.window.close();for(const[name,descriptor]of saved){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}});
