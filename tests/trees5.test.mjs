import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import B from 'babylonjs';
import {plantInstances} from '../web/street-green.js';

test('four bent canopies retain their silhouette at half detail inside the original triangle budget',async()=>{
  const data=await readFile(new URL('../web/assets/street-plants.glb',import.meta.url));
  const end=20+data.readUInt32LE(12),g=JSON.parse(data.toString('utf8',20,end));
  function stream(id,Type){
    const view=g.bufferViews[g.accessors[id].bufferView];
    return new Type(data.buffer,data.byteOffset+end+8+view.byteOffset,view.byteLength/Type.BYTES_PER_ELEMENT);
  }
  const dominant=new Set();
  for(const type of ['round','slender','oval','vase']){
    const part=name=>g.meshes.find(m=>m.name==='trees-'+type+'-'+name).primitives[0];
    const crown=part('crown'),indices=stream(crown.indices,Uint16Array);
    assert(indices.length+g.accessors[part('trunk').indices].count<=3394*3);
    const p=stream(crown.attributes.POSITION,Float32Array),n=stream(crown.attributes.NORMAL,Float32Array);
    const uv=stream(crown.attributes.TEXCOORD_0,Float32Array),tiles=[0,0,0,0];
    let high=0,span=0,lowSpan=0;
    for(let i=0;i<indices.length;i++){
      const j=3*indices[i],r=Math.hypot(p[j],p[j+2]);
      assert(Math.abs(Math.hypot(n[j],n[j+1],n[j+2])-1)<1e-5);
      span=Math.max(span,r);
      if(i<indices.length/2){
        lowSpan=Math.max(lowSpan,r);
        high=Math.max(high,p[j+1]);
      }
    }
    assert(span<=.54&&lowSpan>.9*span&&high>.92);
    for(let i=0;i<p.length/3;i+=4){
      const v=k=>B.Vector3.FromArray(p,3*(i+k));
      const a=v(0),plane=B.Plane.FromPoints(a,v(1),v(2));
      assert(Math.abs(plane.dotCoordinate(v(3)))>.001);
      const tile=k=>Math.floor(uv[(i+k)*2]*2)+2*Math.floor(uv[(i+k)*2+1]*2);
      assert([1,2,3].every(k=>tile(k)===tile(0)));
      tiles[tile(0)]++;
    }
    dominant.add(tiles.indexOf(Math.max(...tiles)));
  }
  assert.equal(dominant.size,4);
});

test('authored street trees receive stable roof shade in the existing instanced draw',()=>{
  const buffers={},eye=B.Vector3.Zero();
  const mesh={
    getScene:()=>({activeCamera:{position:eye}}),
    getBoundingInfo:()=>({boundingSphere:{center:B.Vector3.Zero(),radius:1}}),
    getTotalIndices:()=>96,subMeshes:[{}],
    thinInstanceSetBuffer:(k,v)=>{buffers[k]=v;},thinInstanceBufferUpdated(){}
  };
  const matrices=[0,35].flatMap(x=>Array.from(B.Matrix.Translation(x,0,0).m));
  const select=plantInstances(B,mesh,matrices,20,true,2,x=>x===0?10:0);
  assert.deepEqual(Object.keys(buffers),['matrix','color']);
  const colors=buffers.color.slice();
  assert(colors[1]<colors[5]&&colors[3]===1&&colors[7]===1);
  for(const i of [0,1,0]){
    eye.x=i*35;
    assert(select(null));
    assert.equal(mesh.thinInstanceCount,1);
    assert.equal(buffers.matrix[12],eye.x);
    assert.deepEqual(buffers.color.slice(0,4),colors.slice(i*4,i*4+4));
  }
});
