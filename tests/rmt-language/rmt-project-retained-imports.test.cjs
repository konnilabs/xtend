'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { compileRmtProjectSource } = require('../../tools/rmt-language/rmt-project');
const { compileRmtxSource } = require('../../tools/rmt-language/rmtx-compiler');
const prefix = "import {RMT,model,input} from '@ccslabs/xtend/rmt-language/rmtx';\n";
const body = '<RMT.Action id="value.change"><RMT.Input name="value" type="string"/><RMT.Reduce state="value" value={input.value}/></RMT.Action>';
function fixture(t) {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xtend-project-retained-'));
  t.after(() => fs.rmSync(rootDir, { recursive:true, force:true }));
  return { rootDir, write(name,text) { const file=path.join(rootDir,name);fs.writeFileSync(file,text);return file; } };
}
for (const profile of [1,2,3,4,5,6,7,8]) {
  const version=profile+'.0.0';
  test('project imports preserve Source'+profile+' in both real mixed entry directions', t => {
    const f=fixture(t);
    f.write('shared.rmt','template shared {\n state value type string initial "classic"\n}\n');
    const rmtx=f.write('entry.rmtx',prefix+'export default <RMT.Program id="entry"><RMT.Import path="./shared.rmt"/>'+body+'</RMT.Program>;\n');
    const first=compileRmtProjectSource({filePath:rmtx},{rootDir:f.rootDir,rmtxSyntaxVersion:version});
    assert.equal(first.ok,true,JSON.stringify(first.diagnostics));
    assert.equal(first.schema,'xtend.rmtx.compile-result.v'+profile);
    assert.deepEqual(first.sourceProfile,{syntax:'rmtx',version});
    assert.equal(first.project.sourceSyntax,'rmtx');
    assert.equal(first.project.order.length,2);
    assert.equal(first.orchestrationArtifacts.state.states.find(row=>row.id==='value').initial,'classic');
    assert.equal(first.orchestrationArtifacts.actions.actions.some(row=>row.id==='value.change'),true);
    f.write('view.rmtx',prefix+'export default <RMT.Program id="view">'+body+'</RMT.Program>;\n');
    const classic=f.write('entry.rmt','import "./view.rmtx"\ntemplate entry {\n state value type string initial "classic-entry"\n}\n');
    const second=compileRmtProjectSource({filePath:classic},{rootDir:f.rootDir,rmtxSyntaxVersion:version});
    assert.equal(second.ok,true,JSON.stringify(second.diagnostics));
    assert.equal(second.schema,'xtend.rmtx.compile-result.v'+profile);
    assert.deepEqual(second.project.effectiveSourceProfile,{syntax:'rmtx',version});
    assert.equal(second.project.sourceSyntax,'rmt-vnext');
    assert.equal(second.project.order.length,2);
    assert.equal(second.orchestrationArtifacts.state.states.find(row=>row.id==='value').initial,'classic-entry');
  });
}
for (const profile of [1,2,3]) {
  test('Source'+profile+' project import support does not widen direct source or body grammar', t => {
    const f=fixture(t),version=profile+'.0.0';
    f.write('shared.rmt','template shared {\n state value type string initial "classic"\n}\n');
    const source=prefix+'export default <RMT.Program id="entry">\n<RMT.Import path="./shared.rmt"/>\n'+body+'\n</RMT.Program>;\n';
    const file=f.write('entry.rmtx',source);
    const direct=compileRmtxSource({text:source,filePath:file},{syntaxVersion:version});
    assert.equal(direct.ok,false);
    assert.equal(direct.diagnostics.some(row=>row.code==='rmtx.operator.unknown'&&row.message.includes('Import')),true);
    const unsupported=source.replace(body,'<RMT.View/>');
    fs.writeFileSync(file,unsupported);
    const result=compileRmtProjectSource({filePath:file},{rootDir:f.rootDir,rmtxSyntaxVersion:version});
    assert.equal(result.ok,false);
    const diagnostic=result.diagnostics.find(row=>row.code==='rmtx.operator.unknown'&&row.message.includes('View'));
    assert.ok(diagnostic,JSON.stringify(result.diagnostics));
    assert.equal(diagnostic.file,file);
    assert.equal(diagnostic.range.start.line,3);
    assert.equal(unsupported.slice(diagnostic.range.startOffset,diagnostic.range.endOffset),'View');
    assert.equal(result.orchestrationArtifacts,null);
  });
  test('Source'+profile+' project imports retain traversal and physical symlink boundaries', t => {
    const f=fixture(t),version=profile+'.0.0';
    const outside=fs.mkdtempSync(path.join(os.tmpdir(),'xtend-project-outside-'));
    t.after(()=>fs.rmSync(outside,{recursive:true,force:true}));
    const target=path.join(outside,'foreign.rmt');fs.writeFileSync(target,'template foreign { state value type string initial "bad" }\n');
    fs.symlinkSync(target,path.join(f.rootDir,'foreign.rmt'));
    const file=f.write('entry.rmtx',prefix+'export default <RMT.Program id="entry"><RMT.Import path="./foreign.rmt"/>'+body+'</RMT.Program>;');
    const result=compileRmtProjectSource({filePath:file},{rootDir:f.rootDir,rmtxSyntaxVersion:version});
    assert.equal(result.ok,false);
    assert.equal(result.orchestrationArtifacts,null);
    assert.equal(result.project.dependencies.some(row=>row.sha256&&row.filePath===target),false);
    assert.ok(result.diagnostics.some(row=>/boundary|project root|escape/iu.test(row.message)),JSON.stringify(result.diagnostics));
  });
}
for (const profile of [1,2,3]) {
  test('Source'+profile+' project-only Import stays illegal inside a Surface body and direct virtual SDK typing', t => {
    const f=fixture(t),version=profile+'.0.0';
    const shared=f.write('shared.rmt','template shared {\n state value type string initial "classic"\n}\n');
    const nested=prefix+'export default <RMT.Program id="entry"><RMT.Surface id="body"><RMT.Import path="./shared.rmt"/></RMT.Surface></RMT.Program>;';
    const file=f.write('entry.rmtx',nested);
    const invalid=compileRmtProjectSource({filePath:file},{rootDir:f.rootDir,rmtxSyntaxVersion:version});
    assert.equal(invalid.ok,false);
    assert.equal(invalid.project.order.length,1);
    assert.equal(invalid.project.dependencies.some(row=>row.filePath===shared),false);
    assert.ok(invalid.diagnostics.some(row=>row.code==='rmtx.operator.unknown'&&row.message.includes('Import')),JSON.stringify(invalid.diagnostics));
    const source=prefix+'export default <RMT.Program id="entry"><RMT.Import path="./shared.rmt"/>'+body+'</RMT.Program>;';
    const virtual=require('../../tools/rmt-language/rmtx-language-service').createRmtxVirtualDocument({filePath:file,text:source},{rootDir:f.rootDir,syntaxVersion:version});
    const ts=require('typescript'),options={strict:true,noEmit:true,types:[],jsx:ts.JsxEmit.Preserve,target:ts.ScriptTarget.ES2022,moduleResolution:ts.ModuleResolutionKind.Node10};
    const host=ts.createCompilerHost(options),getSource=host.getSourceFile;
    host.getSourceFile=(name,languageVersion,...rest)=>name===virtual.fileName?ts.createSourceFile(name,virtual.text,languageVersion,true,ts.ScriptKind.TSX):getSource(name,languageVersion,...rest);
    const program=ts.createProgram([virtual.fileName],options,host);
    assert.ok(ts.getPreEmitDiagnostics(program).some(row=>row.code===2339&&ts.flattenDiagnosticMessageText(row.messageText,' ').includes("Property 'Import'")), 'A direct virtual source retains the standalone namespace.');
  });
}
