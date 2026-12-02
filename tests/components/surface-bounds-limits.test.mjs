// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSurfaceController,normalizeSurfaceBounds,SURFACE_CONTROLLER_SCHEMA} from '../../components/xsurfacemanager-controller.js';
import {constrainSurfaceBounds,SURFACE_BOUNDS_LIMITS_API_VERSION,SURFACE_BOUNDS_LIMITS_SCHEMA} from '../../components/surface-bounds-limits.js';
const keys=['x','y','width','height','minWidth','minHeight'].sort();
function fixture(){const c=createSurfaceController({managerId:'bounds-test'});c.registerSurface({id:'a',manager:'bounds-test',type:'window'});c.registerSurface({id:'foreign',manager:'bounds-test',type:'window'});return c;}
const row=(c,id='a')=>c.readSnapshot({includeDestroyed:true}).surfaces.find(x=>x.id===id);
test('native max-command implementation has its own contract and preserves legacy record shapes',()=>{assert.equal(SURFACE_BOUNDS_LIMITS_API_VERSION,'1.0.0');assert.equal(SURFACE_BOUNDS_LIMITS_SCHEMA,'xtend.surface.bounds-limits.v1');assert.equal(SURFACE_CONTROLLER_SCHEMA,'xtend.surface.controller.v2');assert.deepEqual(Object.keys(normalizeSurfaceBounds({width:900,maxWidth:400})).sort(),keys);const c=fixture();try{c.resizeSurface('a',{width:900,height:800,maxWidth:400,maxHeight:300});assert.equal(row(c).bounds.width,400);assert.equal(row(c).bounds.height,300);assert.deepEqual(Object.keys(row(c).bounds).sort(),keys);assert.equal(row(c).schema,'xtend.surface.record.v1');assert.equal(c.readSnapshot().schema,'xtend.surface.snapshot.v1');}finally{c.dispose();}});
test('the canonical owner retains maxima across update, resize, open, move and restore',()=>{const c=fixture();try{c.updateSurface('a',{bounds:{maxWidth:400,maxHeight:300}});c.resizeSurface('a',{width:900,height:900});assert.equal(row(c).bounds.width,400);assert.equal(row(c).bounds.height,300);c.openSurface('a',{bounds:{width:700,height:700}});assert.equal(row(c).bounds.width,400);c.moveSurface('a',{x:100,y:200});assert.equal(row(c).bounds.height,300);c.maximizeSurface('a');c.restoreSurface('a');assert.equal(row(c).bounds.width,400);assert.equal(row(c).bounds.height,300);c.resizeSurface('foreign',{width:900,height:800});assert.equal(row(c,'foreign').bounds.width,900);}finally{c.dispose();}});
test('impossible max/min updates fail before label or bounds can change',()=>{const c=fixture();try{const before=row(c);let notifications=0;const stop=c.subscribe(()=>notifications++);assert.throws(()=>c.updateSurface('a',{label:'must-not-commit',bounds:{minWidth:300,maxWidth:200}}),/maximum.*minimum/);assert.deepEqual(row(c),before);assert.equal(notifications,0);stop();}finally{c.dispose();}});
test('failed atomic apply restores both bounds and private constraint ownership',()=>{const c=fixture();try{c.resizeSurface('a',{width:400,maxWidth:500});const failure=c.apply([{operation:'resize',id:'a',bounds:{width:300,maxWidth:300}},{operation:'resize',id:'missing',bounds:{width:1}}]);assert.equal(failure.ok,false);c.resizeSurface('a',{width:800});assert.equal(row(c).bounds.width,500);}finally{c.dispose();}});
test('destroy and recreate revoke prior-generation maxima',()=>{const c=fixture();try{c.resizeSurface('a',{width:400,maxWidth:400});const generation=row(c).generation;c.destroySurface('a');c.openSurface('a',{recreate:true,bounds:{width:900,height:600}});assert.equal(row(c).generation,generation+1);assert.equal(row(c).bounds.width,900);}finally{c.dispose();}});
test('current-source re-registration retains admitted maxima without leaking them to foreign owners',()=>{const c=fixture();try{c.resizeSurface('a',{maxWidth:400});c.registerSurface({id:'a',manager:'bounds-test',type:'window'});c.resizeSurface('a',{width:900});assert.equal(row(c).bounds.width,400);assert.equal(row(c,'foreign').bounds.width,640);}finally{c.dispose();}});
test('initial maximum admission uses the same canonical owner',()=>{const c=createSurfaceController({managerId:'initial-limits'});try{c.registerSurface({id:'a',type:'region',bounds:{width:900,height:700,maxWidth:400,maxHeight:250}});assert.equal(row(c).bounds.width,400);assert.equal(row(c).bounds.height,250);}finally{c.dispose();}});
test('new limits reject invalid forms and accessor-valued maximums',()=>{const b=normalizeSurfaceBounds();for(const value of [NaN,Infinity,-1,'300',null])assert.throws(()=>constrainSurfaceBounds(b,{maxWidth:value}),/finite/);const validLimits=constrainSurfaceBounds(b,{}).limits;assert.throws(()=>constrainSurfaceBounds(b,{}, {schema:validLimits.schema.replace(/\.v1$/u,'.v2')}),/require v1/);let reads=0;const input=Object.defineProperty({},'maxWidth',{get(){reads++;return 400;}});assert.throws(()=>constrainSurfaceBounds(b,input),/own numeric data/);assert.equal(reads,0);});

test('an invalid or refused recreation leaves the destroyed owner generation intact',()=>{
  const c=fixture();try {
    c.resizeSurface('a',{maxWidth:400});c.destroySurface('a');const before=row(c);let notifications=0;const stop=c.subscribe(()=>notifications++);
    assert.throws(()=>c.openSurface('a',{recreate:true,bounds:{minWidth:300,maxWidth:200}}),/maximum.*minimum/);
    assert.deepEqual(row(c),before);assert.equal(notifications,0);
    c.openSurface('a',{recreate:true,bounds:{width:900,height:600}});
    assert.equal(row(c).generation,before.generation+1);assert.equal(row(c).bounds.width,900);
    stop();
    c.registerSurface({id:'refused',type:'window',disabledCapabilities:['open']});c.destroySurface('refused');
    const refused=row(c,'refused');assert.equal(c.openSurface('refused',{recreate:true,bounds:{maxWidth:1}}).ok,false);
    assert.deepEqual(row(c,'refused'),refused);
  } finally {c.dispose();}
});
test('the Controller rejects accessor maxima before registration, update, resize or open can observe them',()=>{
  const c=fixture();let reads=0;const input=Object.defineProperty({width:900},'maxWidth',{enumerable:true,get(){reads++;return 400;}});
  try {
    const before=row(c);
    for(const invoke of [()=>c.registerSurface({id:'new',type:'window',bounds:input}),()=>c.updateSurface('a',{bounds:input}),()=>c.resizeSurface('a',input),()=>c.openSurface('a',{bounds:input})]){
      assert.throws(invoke,/own numeric data/);assert.deepEqual(row(c),before);
    }
    assert.equal(row(c,'new'),undefined);assert.equal(reads,0);
  } finally {c.dispose();}
});
