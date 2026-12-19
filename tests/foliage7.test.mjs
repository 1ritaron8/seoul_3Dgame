import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import B from 'babylonjs';

const file=await readFile(new URL('../web/assets/street-plants.glb',import.meta.url));
const end=20+file.readUInt32LE(12);
const doc=JSON.parse(file.toString('utf8',20,end));
const crowns=doc.meshes.filter(m=>m.name.endsWith('-crown')).map(m=>{
  function read(id,Type=Float32Array){
    const view=doc.bufferViews[doc.accessors[id].bufferView];
    return new Type(file.buffer,file.byteOffset+end+8+view.byteOffset,view.byteLength/Type.BYTES_PER_ELEMENT);
  }
  const [{indices,attributes}]=m.primitives;
  const xyz=read(attributes.POSITION);
  return {point:i=>B.Vector3.FromArray(xyz,i*3),uv:read(attributes.TEXCOORD_0),indices:read(indices,Uint16Array)};
});

test('the fold is a shared woody stem, with both sides visible from different angles',()=>{
  assert.equal(crowns.length,4);
  for(const {point,indices} of crowns){
    for(let i=0;i<indices.length;i+=6){
      const [a,b,c,d,e,f]=indices.subarray(i,i+6);
      assert.equal(a,d);
      assert.equal(c,e);
      const root=point(a),axis=point(c).subtract(root);
      const left=B.Vector3.Cross(point(b).subtract(root),axis).normalize();
      const right=B.Vector3.Cross(axis,point(f).subtract(root)).normalize();
      const dot=B.Vector3.Dot(left,right);
      // Reject flattened sprays and folded-back overlapping faces.
      assert(dot<Math.cos(Math.PI/12)&&dot>Math.cos(3*Math.PI/4));
    }
  }
});

test('each foliage LOD retains both dense and open shoots within individual atlas cells',()=>{
  for(const {indices,uv} of crowns){
    const patterns=new Set(),cells=new Set();
    for(let i=0;i<indices.length;i+=6){
      const [root,b,tip,,,f]=indices.subarray(i,i+6);
      const col=Math.floor(4*uv[2*root]),row=Math.floor(4*(1-uv[2*root+1]));
      for(const j of [root,b,tip,f]){
        const x=4*uv[2*j]-col,y=4*(1-uv[2*j+1])-row;
        assert(x>.009&&x<.991&&y>.009&&y<.991);
      }
      assert.equal(uv[2*root],uv[2*tip]);
      assert(uv[2*tip+1]-uv[2*root+1]>.24);
      cells.add(col+4*row);
      patterns.add((col%2)+2*(row%2));
      // All higher levels also draw the first half of the index buffer.
      if(i+6===indices.length/2)assert.equal(patterns.size,4);
    }
    assert.equal(cells.size,16);
  }
});
