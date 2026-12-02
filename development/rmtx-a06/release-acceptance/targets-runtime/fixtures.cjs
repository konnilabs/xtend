'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const API_VERSION = '1.0.0';
const rootDir = path.resolve(__dirname, '../../../..');
const projectModes = Object.freeze(['standalone', 'project-rmtx-entry', 'project-classic-entry-effective-rmtx']);
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const rmtxHeader = "import { RMT, model, input, item, selectors } from '@ccslabs/xtend/rmt-language/rmtx';\n";

const classicState = [
  '  state product type object preserve initial { id "p1"; images ["front" "back"]; selectedImageId "front"; reviewsSort "recent"; title "Client title" }',
  '  state hosts type object initial { gallery true; reviews true }',
  '  state lifecycleReady type boolean initial true',
  '  action lifecycle.toggle { input ready boolean; reduce state.lifecycleReady = input.ready }',
  '  state sourceImages type array initial ["front" "back"]',
  '  action product.selectImage { input imageId string; reduce state.product.selectedImageId = input.imageId }',
  '  action product.changeSort { input sort string; reduce state.product.reviewsSort = input.sort }',
  '  action product.rename { input title string; reduce state.product.title = input.title }',
  '  action hosts.replace { input hosts object; reduce state.hosts = input.hosts }'
].join('\n');

const rmtxState = [
  '  <RMT.State id="product" type="object" preserve initial={{id:"p1",images:["front","back"],selectedImageId:"front",reviewsSort:"recent",title:"Client title"}} />',
  '  <RMT.State id="hosts" type="object" initial={{gallery:true,reviews:true}} />',
  '  <RMT.State id="lifecycleReady" type="boolean" initial={true} />',
  '  <RMT.Action id="lifecycle.toggle"><RMT.Input name="ready" type="boolean"/><RMT.Reduce state="lifecycleReady" value={input.ready}/></RMT.Action>',
  '  <RMT.State id="sourceImages" type="array" initial={["front","back"]} />',
  '  <RMT.Action id="product.selectImage"><RMT.Input name="imageId" type="string"/><RMT.Reduce state="product" path="selectedImageId" value={input.imageId}/></RMT.Action>',
  '  <RMT.Action id="product.changeSort"><RMT.Input name="sort" type="string"/><RMT.Reduce state="product" path="reviewsSort" value={input.sort}/></RMT.Action>',
  '  <RMT.Action id="product.rename"><RMT.Input name="title" type="string"/><RMT.Reduce state="product" path="title" value={input.title}/></RMT.Action>',
  '  <RMT.Action id="hosts.replace"><RMT.Input name="hosts" type="object"/><RMT.Reduce state="hosts" value={input.hosts}/></RMT.Action>'
].join('\n');

function sourceParts(profile, nativeOnly = false) {
  if (!Number.isInteger(profile) || profile < 1 || profile > 8 || nativeOnly && profile < 5) throw TypeError('A selected Source1–8 or native Source5–8 profile is required.');
  const state = rmtxState;
  const declarations = profile >= 2 ? [
    '<RMT.Selector id="visibleImages" from={model.sourceImages}><RMT.Where test={item === "front" || item === "back"}/><RMT.Output type="string[]"/></RMT.Selector>',
    '<RMT.Action id="sourceImages.replace"><RMT.Input name="images" type="array"/><RMT.Reduce state="sourceImages" value={input.images}/></RMT.Action>',
    '<RMT.Action id="product.applyImages"><RMT.Reduce state="product" path="images" value={selectors.visibleImages}/></RMT.Action>'
  ].join('\n') : '';
  const heading = profile >= 7
    ? '<RMT.Component tag="x-header"' + (profile >= 8 ? ' ref="nativeHeader"' : '') + ' properties={{title:model.product.title}} />' : '';
  const native = profile >= 5 ? [
    '<RMT.View>',
    '<RMT.Element tag="output" attributes={{"data-target-title":"true"}}><RMT.Text value={model.product.title}/></RMT.Element>',
    '<RMT.Element tag="input" attributes={{"data-target-input":"true",type:"text"}} properties={{value:model.product.title}}/>',
    heading,
    '</RMT.View>'
  ].join('\n') : '';
  const portal = profile < 5 ? ' kind="region" portal="surface.root"' : '';
  const view = [
    profile < 5 ? '<RMT.Portal id="surface.root" root="#xtend-maraca-root" layer="surface"/>' : '',
    '<RMT.Surface id="product-details" component="section"' + portal + '>',
    '<RMT.Lane name="visible"><RMT.Mount target="product-details"' + (profile >= 6 ? ' when={model.lifecycleReady}' : '') + '/>' + (profile >= 7 ? '<RMT.Hydrate target="product-details"/>' : '') + '</RMT.Lane>',
    native,
    profile >= 3 ? '<RMT.On event="native-change" action="product.rename" payload={{title:"detail.title"}}/>' : '',
    '</RMT.Surface>'
  ];
  if (!nativeOnly) {
    for (const kind of ['gallery', 'reviews']) {
      const id = 'product-' + kind, present = profile >= 3 ? ' present={model.hosts.' + kind + '}' : '';
      view.push('<RMT.Surface id="' + id + '-host" component="div"' + portal + present + '>');
      if (profile < 4) view.push('<RMT.Lane name="' + (kind === 'gallery' ? 'visible' : 'idle') + '"><RMT.Mount target="' + id + '"/></RMT.Lane>');
      else view.push(kind === 'gallery'
        ? '<RMT.XTension id="product-gallery" provider="react-product-gallery" owner="product-details" lane="visible" props={{images:selectors.visibleImages,selectedImageId:model.product.selectedImageId,context:{displayId:model.product.id,flags:[true]}}} intents={{selectImage:{action:"product.selectImage",payload:{imageId:"imageId"}}}}/>'
        : '<RMT.XTension id="product-reviews" provider="vue-product-reviews" owner="product-details" lane="idle" props={{productId:model.product.id,sort:model.product.reviewsSort}} intents={{changeSort:{action:"product.changeSort",payload:{sort:"order"}}}}/>');
      view.push('</RMT.Surface>');
    }
  }
  return { state, declarations, view: view.join('\n') };
}

function authoringSource(profile, { nativeOnly = false, projectMode = 'standalone', policy = null } = {}) {
  if (!projectModes.includes(projectMode)) throw TypeError('Unknown project mode.');
  const parts = sourceParts(profile, nativeOnly);
  if(policy==='lanes')parts.view=parts.view.replace(/<RMT.Component[^>]*\/>/gu,'');
  const imports = profile === 1 ? "import {RMT,model,input} from '@ccslabs/xtend/rmt-language/rmtx';\n" : rmtxHeader;
  const body = [
    projectMode === 'project-rmtx-entry' ? '<RMT.Import path="./shared.rmt"/>' : '',
    projectMode === 'standalone' ? parts.state : '',
    parts.declarations, parts.view,
    policy === 'lanes' ? ['user-blocking','visible','transition','idle','background','diagnostics'].map(lane =>
      '<RMT.Surface id="lane-' + lane + '" component="section"><RMT.Lane name="' + lane + '"><RMT.Mount target="lane-' + lane + '" when={model.hosts.gallery}/><RMT.Hydrate target="lane-' + lane + '"/></RMT.Lane><RMT.View><RMT.Element tag="output" attributes={{"data-target-lane":"' + lane + '"}}><RMT.Text value={model.product.title}/></RMT.Element></RMT.View></RMT.Surface>').join('\n') : ''
  ].filter(Boolean).join('\n');
  return imports + 'export default <RMT.Program id="a0664.target">\n' + body + '\n</RMT.Program>;\n';
}

function writeFixture(directory, profile, options = {}) {
  const projectMode = options.projectMode || 'standalone';
  const source = authoringSource(profile, options);
  fs.mkdirSync(directory, { recursive: true });
  const entryName = projectMode === 'project-classic-entry-effective-rmtx' ? 'entry.rmt' : 'entry.rmtx';
  const files = {};
  if (projectMode === 'project-classic-entry-effective-rmtx') {
    files['view.rmtx'] = source;
    files['entry.rmt'] = 'import "./view.rmtx"\ntemplate a0664.entry {\n' + classicState + '\n}\n';
  } else {
    files['entry.rmtx'] = source;
    if (projectMode === 'project-rmtx-entry') files['shared.rmt'] = 'template a0664.shared {\n' + classicState + '\n}\n';
  }
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(directory, name), text);
  return { entry: path.join(directory, entryName), authoring: path.join(directory, projectMode === 'project-classic-entry-effective-rmtx' ? 'view.rmtx' : 'entry.rmtx'),
    sourceProfile: profile, nativeOnly: options.nativeOnly === true, projectMode,
    files: Object.fromEntries(Object.entries(files).map(([name, text]) => [name, hash(text)])) };
}

let baseInput;
async function createInput(fixture, outputDir) {
  const profile = fixture.sourceProfile;
  const input = { source: path.relative(rootDir, fixture.entry).replaceAll('\\', '/'), out: outputDir,
    profile: 'production', orchestration: 'strict', kernel: 'strict', lazy: 'none',
    hydration: 'off', validation: 'off', transitions: 'off', pwa: false, services: false, rmtxSyntaxVersion: profile + '.0.0' };
  if (fixture.nativeOnly) return input;
  if (profile >= 4) input.rmtxProviders = require('../../orchestration-profile/reference.cjs').providers();
  else {
    baseInput ||= await require('../../automatic-reference.cjs').createInput(outputDir);
    input.xtensionBindings = structuredClone(baseInput.xtensionBindings);
    input.xtensionComposition = structuredClone(baseInput.xtensionComposition);
    // Profile3 is an explicitly separate scoped artifact. The genuine parser
    // projects its own Surface/presence scopes; no repeat or positional key is invented.
    if (profile === 3) {
      input.xtensionComposition.schema = 'xtend.maraca.xtension-composition-manifest.v7';
      input.xtensionBindings.schema = 'xtend.xtensions.state-binding-artifact.v3';
      for (const host of input.xtensionComposition.hosts)for(const route of Object.values(host.intents))route.keyFields={};
      for (const row of input.xtensionBindings.bindings) {
        delete row.presence;
        row.binding.schema = 'xtend.xtensions.state-binding.v2';
        for (const intent of Object.values(row.binding.intents)) intent.keyFields = {};
      }
    }
  }
  return input;
}

module.exports = { API_VERSION, rootDir, projectModes, hash, sourceParts, authoringSource, writeFixture, createInput };
