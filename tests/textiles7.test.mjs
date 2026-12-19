import test from 'node:test';
import assert from 'node:assert/strict';
import B from 'babylonjs';
import {createCharacter} from '../web/citizens.js';

// Classify the atlas at its gutters. A triangle spanning two panels would
// interpolate across unrelated skin, fabric or fastener texels.
function panel(u,v){
  assert.ok(0<=u&&u<=1&&0<=v&&v<=1);
  const x=u*1024,y=(1-v)*1024;
  if(y<767)return (y<383?0:2)+(x<640?0:1);
  if(y>930&&x>876)return 8;
  return x<376?4:x<627?5:x<876?6:7;
}

test('garments and cheeks share one stable mipmapped sheet with no triangles across panels',t=>{
  const engine=new B.NullEngine();
  t.after(()=>engine.dispose());
  const noop=()=>{},gradient=()=>({addColorStop:noop});
  const ctx={save:noop,restore:noop,translate:noop,beginPath:noop,rect:noop,clip:noop,
    moveTo:noop,lineTo:noop,stroke:noop,fillRect:noop,
    createLinearGradient:gradient,createRadialGradient:gradient};
  // The NullEngine defaults to 512, below the WebGL 2 minimum.
  engine.getCaps().maxTextureSize=2048;
  engine.getRenderingCanvas=()=>({});
  engine.createCanvas=(width,height)=>({width,height,getContext:()=>ctx});
  const scene=new B.Scene(engine),seen=new Set();
  let sheet;
  for(const [variant,name] of ['citizen-1','citizen-3','citizen-2','citizen-1',
    'citizen-2','citizen-3','citizen-1','counter-toast'].entries()){
    const actor=createCharacter(B,scene,name,undefined,undefined,variant);
    const texture=actor.body.material.diffuseTexture;
    sheet??=texture;
    assert.ok(texture===sheet&&texture.getSize().width===1024&&texture.getSize().height===1024);
    assert.equal(texture.samplingMode,B.Texture.TRILINEAR_SAMPLINGMODE);
    const meshes=actor.root.getChildMeshes();
    assert.equal(meshes.length,7);
    assert.ok(meshes.reduce((sum,m)=>sum+m.getTotalIndices()/3,0)<=7500);
    for(const mesh of meshes){
      assert.ok(mesh.material===actor.body.material);
      const uv=mesh.getVerticesData('uv'),indices=mesh.getIndices();
      assert.equal(uv.length,mesh.getTotalVertices()*2);
      const ids=Array.from({length:uv.length/2},(_,i)=>panel(uv[2*i],uv[2*i+1]));
      for(let j=0;j<indices.length;j+=3){
        const id=ids[indices[j]];
        assert.equal(ids[indices[j+1]],id);
        assert.equal(ids[indices[j+2]],id);
        seen.add(id);
      }
    }
    const uv=actor.body.getVerticesData('uv').slice();
    actor.express(2.24,1);
    assert.deepEqual(actor.body.getVerticesData('uv'),uv);
  }
  assert.equal(seen.size,9);
  assert.equal(scene.textures.filter(t=>t.name==='citizen-fabrics').length,1);
});
