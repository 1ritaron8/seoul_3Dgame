import test from 'node:test';
import assert from 'node:assert/strict';
import B from 'babylonjs';
import {bakeDaylight,lightCoordinates,streetReflection} from '../web/daylight.js';
import {shrubData} from '../web/street-green.js';

test('the ground light mask stays aligned at chunk boundaries and on transformed surfaces',()=>{
  const origin=B.Matrix.Translation(-56,0,-60);
  const ends=lightCoordinates([0,0,0,128,3,128],origin.m);
  assert.deepEqual([...ends],[0,1,1,0]);
  const m=B.Matrix.Compose(new B.Vector3(-2,3,1),B.Quaternion.RotationYawPitchRoll(.51,.22,0),
    new B.Vector3(23,3,-13));
  const point=new B.Vector3(8,.4,-3);
  const p=B.Vector3.TransformCoordinates(point,m);
  const [u,v]=lightCoordinates(point.asArray(),m.m);
  assert(Math.abs(u*128-56-p.x)<1e-5);
  assert(Math.abs((1-v)*128-60-p.z)<1e-5);
});

test('daylight reuses glass and ground textures, preserving the original surface and its UVs',()=>{
  const engine=new B.NullEngine(),canvas=globalThis.OffscreenCanvas;
  try{
    globalThis.OffscreenCanvas=class {
      constructor(width,height){this.width=width;this.height=height;}
      getContext(){return new Proxy({canvas:this},{get:(o,k)=>o[k]??(()=>({addColorStop(){}}))});}
    };
    const scene=new B.Scene(engine);
    const make=kind=>{
      const mesh=B.MeshBuilder.CreateBox(kind,{},scene);
      mesh.material=new B.StandardMaterial(kind,scene);
      mesh.metadata={mapKind:kind};
      mesh.receiveShadows=true;
      return mesh;
    };
    const road=make('road'),step=make('steps'),wall=make('apartment'),door=make('glass');
    const pos=road.getVerticesData('position').slice(),uv=road.getVerticesData('uv').slice();
    const casters=[];
    engine.getRenderingCanvas=()=>({});
    bakeDaylight(B,scene,{addShadowCaster:m=>casters.push(m)},[
      {kind:'apartment',rings:[[[0,0],[1,0],[0,1],[0,0]]]}
    ],[[0,3]]);
    assert.deepEqual(casters,[wall]);
    assert.equal(wall.getVerticesData('color').length,wall.getTotalVertices()*4);
    assert.equal(door.material.ambientTexture,null);
    assert.equal(road.material.ambientTexture,step.material.ambientTexture);
    assert.equal(road.material.ambientTexture.coordinatesIndex,1);
    assert.equal(road.material.ambientTexture.wrapU,B.Texture.CLAMP_ADDRESSMODE);
    assert.equal(road.getVerticesData('uv2').length,road.getTotalVertices()*2);
    assert.deepEqual(road.getVerticesData('position'),pos);
    assert.deepEqual(road.getVerticesData('uv'),uv);
    streetReflection(B,scene,door.material);
    const glass=new B.StandardMaterial('window',scene);
    streetReflection(B,scene,glass);
    assert.equal(glass.reflectionTexture,door.material.reflectionTexture);
    assert.equal(scene.textures.length,2);
  }finally{
    if(canvas)globalThis.OffscreenCanvas=canvas;
    else delete globalThis.OffscreenCanvas;
    engine.dispose();
  }
});

test('instanced shrub geometry is repeatable, bounded and uses at most 68 triangles',()=>{
  const data=shrubData();
  assert.deepEqual(data,shrubData());
  const {positions,normals,indices,uvs,colors}=data;
  const count=positions.length/3;
  assert(indices.length>0&&indices.length<=68*3&&indices.every(i=>i>=0&&i<count));
  assert.equal(colors.length,count*4);
  assert.equal(uvs.length,count*2);
  assert.equal(normals.length,positions.length);
  for(let i=0;i<positions.length;i+=3){
    const [x,y,z]=positions.slice(i,i+3);
    assert(y>=0&&y<=1&&Math.hypot(x,z)<.8);
    assert(Math.abs(Math.hypot(...normals.slice(i,i+3))-1)<1e-6);
  }
});
