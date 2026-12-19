import assert from 'node:assert/strict';
import test from 'node:test';
import {districtUV} from '../web/street-surfaces.js';
import {groundFinish,paintGroundWear} from '../web/ground-materials.js';

test('road, parking and shop walkways use continuous metre coordinates across chunks',()=>{
  const tri=[-10,0,3, -6.6,0,21.45, -6.6,0,23.35];
  const adjacent=[-6.6,0,21.45, 4,0,20, -6.6,0,23.35];
  const service=districtUV('serviceLane',tri),parking=districtUV('sharedDrive',adjacent);
  assert.deepEqual(service,districtUV('road',tri));
  assert.deepEqual(service.slice(2,4),parking.slice(0,2));
  assert.deepEqual(service.slice(4),parking.slice(4));
  const ramp=[-10,0,3, -6.6,.12,21.45, -6.6,.12,23.35];
  const shop=[-10/2.4,-3/2.4, -6.6/2.4,-21.45/2.4, -6.6/2.4,-23.35/2.4];
  for(const kind of ['walkway','siteWalk','ramp'])assert.deepEqual(districtUV(kind,ramp),shop);
  for(const kind of ['land','water','crosswalk','unverified-ground']){
    assert.equal(districtUV(kind,tri),undefined);
  }
});

test('planted beds have a separate soil mapping and no paving material',()=>{
  const triangle=[0,.2,0, 1.6,.2,0, 0,.2,1.6];
  const uv=districtUV('planting',triangle);
  assert.equal(uv.length,6);
  assert.equal(uv[2],1);
  assert.equal(uv[5],-1);
  assert.equal(fixture().finish('planting'),undefined);
});

test('stair risers keep two-dimensional texture coordinates along both axes',()=>{
  const east=[0,0,0, 0,.16,0, 4,.16,0],south=[0,0,0, 0,.16,0, 0,.16,4];
  const uv=districtUV('riser',east);
  assert.deepEqual(uv,districtUV('riser',south));
  assert.notEqual(uv[3],uv[1]);assert.notEqual(uv[4],uv[2]);
  // Both triangles of a tall concrete face meet at the same worn top edge.
  const tall=districtUV('riser',[2,0,1, 2,.87,1, 4,.87,.9, 2,0,1, 4,.87,.9, 4,0,.9]);
  assert.equal(tall[3],0);assert.equal(tall[5],0);
  assert.deepEqual(tall.slice(4,6),tall.slice(8,10));
  assert.deepEqual(tall.slice(0,2),tall.slice(6,8));
});

test('pavement wear is baked deterministically inside local rings without touching source data',()=>{
  const marks=features=>{
    let depth=0,clips=0,edges=0,spots=0;
    const origins=[];
    paintGroundWear({
      save(){depth++;},restore(){assert(depth>0);depth--;},
      translate(x,z){assert(Number.isFinite(x+z));origins.push([x,z]);},
      rotate(){},scale(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},
      clip(){clips++;},stroke(){assert.equal(depth,2);edges++;},
      createRadialGradient(){return {addColorStop(){}};},
      fillRect(){if(depth===3)spots++;}
    },features,-56,-60,128);
    assert.equal(depth,0);
    return {origins,clips,edges,spots};
  };
  const ring=[[0,0],[10,0],[10,4],[0,4],[0,0]];
  const court={kind:'sharedDrive',rings:[ring],centerline:[[0,2],[0,2],[10,2]]};
  const outside={...court,rings:[ring.map(([x,z])=>[x+200,z])]};
  const untouched=[outside,{...court,kind:'land'},{...court,kind:'crosswalk'}];
  assert.deepEqual(marks(untouched),marks([]));
  const features=[court,...untouched],source=structuredClone(features);
  const trace=marks(features);
  assert.equal(trace.clips,1);
  assert(trace.edges>0&&trace.spots>0);
  assert.deepEqual(trace,marks(features));
  assert.deepEqual(features,source);
});

// Record the actual generated pixel buffers without a browser or a GPU.
function fixture(){
  const cache=new Map();
  const scene={getTextureByName:name=>cache.get(name)??null,getEngine:()=>({getCaps:()=>({maxAnisotropy:4})})};
  class DynamicTexture{
    constructor(name,{width,height},scene,mips,sampling){
      assert(mips);assert.equal(sampling,3);
      this.pixels=new Uint8ClampedArray(width*height*4);
      cache.set(name,this);
    }
    getContext(){return {createImageData:()=>({data:this.pixels}),putImageData(){}};}
    update(){}
  }
  const B={DynamicTexture,Texture:{TRILINEAR_SAMPLINGMODE:3,WRAP_ADDRESSMODE:1}};
  return {cache,finish:kind=>groundFinish(B,scene,kind)};
}

test('two bounded normal maps are reused for asphalt and pavers, with no map on concrete',()=>{
  const {finish,cache}=fixture(),road=finish('road'),blocks=finish('walkway');
  for(const kind of ['serviceLane','sharedDrive']){
    assert.equal(finish(kind).normal,road.normal);
    assert.equal(finish(kind).color,road.color);
  }
  for(const kind of ['siteWalk','ramp'])assert.equal(finish(kind).normal,blocks.normal);
  assert.equal(finish('steps').color,finish('entryPad').color);
  assert.equal(finish('steps').normal,null);
  assert.equal(finish('land'),undefined);
  assert.equal(cache.size,5);
  for(const {normal,color} of [road,blocks]){
    assert.equal(normal.gammaSpace,false);
    assert.equal(normal.pixels.length,color.pixels.length);
    assert.equal(normal.anisotropicFilteringLevel,4);
    assert.equal(normal.wrapU,1);assert.equal(normal.wrapV,1);
    let min=255,max=0;
    for(let i=0;i<normal.pixels.length;i+=4){
      min=Math.min(min,normal.pixels[i+2]);max=Math.max(max,normal.pixels[i+2]);
    }
    assert(min>220 && min<max && max===255);
    // Limit single-texel grain while keeping visible tonal variety in sunlight.
    let difference=0,low=255,high=0;
    for(let i=1;i<color.pixels.length;i+=4){
      const green=color.pixels[i];
      low=Math.min(low,green);high=Math.max(high,green);
      if(i>1)difference+=Math.abs(green-color.pixels[i-4]);
    }
    assert(high-low>35);
    assert(difference/(color.pixels.length/4)<7);
  }
  assert.deepEqual(fixture().finish('road').color.pixels,road.color.pixels);
});
