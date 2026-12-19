import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import B from 'babylonjs';

const file=await readFile(new URL('../web/assets/street-plants.glb',import.meta.url));
const end=20+file.readUInt32LE(12),g=JSON.parse(file.toString('utf8',20,end));
function read(id,Type=Float32Array){
  const view=g.bufferViews[g.accessors[id].bufferView];
  return new Type(file.buffer,file.byteOffset+end+8+view.byteOffset,view.byteLength/Type.BYTES_PER_ELEMENT);
}
function part(type,name){
  const mesh=g.meshes.find(m=>m.name==='trees-'+type+'-'+name);
  assert.equal(mesh.primitives.length,1);
  const {indices,attributes:a}=mesh.primitives[0];
  const p=read(a.POSITION),n=read(a.NORMAL);
  return {
    indices:read(indices,Uint16Array),colors:read(a.COLOR_0,Uint8Array),
    count:p.length/3,point:i=>B.Vector3.FromArray(p,i*3),normal:i=>B.Vector3.FromArray(n,i*3)
  };
}
const types=['round','slender','oval','vase'];

test('each woody terminal carries a joined leafy centre and splayed tips at every LOD',()=>{
  for(const type of types){
    const crown=part(type,'crown'),wood=part(type,'trunk');
    const {point,indices}=crown;
    assert.ok((indices.length+wood.indices.length)/3<=3258);
    const bark=Array.from({length:wood.count},(_,i)=>wood.point(i));
    const far=new Set(indices.subarray(0,indices.length/2));
    for(let i=0;i<crown.count;i+=32){
      const root=point(i);
      assert.ok(bark.some(p=>B.Vector3.DistanceSquared(root,p)<.0014**2));
      for(let k=0;k<32;k+=4)assert.ok(point(i+k).equals(root));
      for(let k=0;k<16;k+=4){
        const next=i+(k+4)%16;
        assert.ok(point(i+k+3).equals(point(next+1)));
        assert.ok(crown.normal(i+k+3).equals(crown.normal(next+1)));
        assert.ok(B.Vector3.Distance(point(i+k+2),point(next+2))>.02);
      }
      const tips=[i+2,i+18,i+26];
      assert.ok(tips.every(j=>far.has(j)));
      for(const j of tips)for(const k of tips)if(k>j)assert.ok(B.Vector3.Distance(point(j),point(k))>.05);
    }
  }
});

test('all crown triangles face their shading normals and the shaded undersides are distinct',()=>{
  for(const type of types){
    const {point,normal,indices,count,colors}=part(type,'crown');
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2];
      const face=B.Vector3.Cross(point(b).subtract(point(a)),point(c).subtract(point(a)));
      assert.ok(B.Vector3.Dot(face,normal(a).add(normal(b)).add(normal(c)))>0);
    }
    let up=0,down=0,sun=0,shade=0;
    for(let i=0;i<count;i++){
      const y=normal(i).y;
      if(y>.3){up++;sun+=colors[4*i+1];}
      if(y<-.25){down++;shade+=colors[4*i+1];}
    }
    assert.ok(down>count*.2&&up>count*.35);
    assert.ok(sun/up-shade/down>25&&shade/down>140);
  }
});
