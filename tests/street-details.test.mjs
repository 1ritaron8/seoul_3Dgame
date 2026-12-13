import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import B from 'babylonjs';
import { cars } from '../web/street-details.js';
import { trees } from '../web/street-green.js';
import { nearbyFronts, panes } from '../web/shop-displays.js';
import { districtUV } from '../web/street-surfaces.js';
import { batch } from '../web/street-kit.js';
import { SHOP } from '../web/experience.js';

const asset = async name => JSON.parse(await readFile(new URL('../web/assets/'+name,import.meta.url)));
test('district storefronts keep their street edges', async t => {
  let data;
  try { data=await asset('neighborhood.json'); } catch(error) {
    if(error.code!=='ENOENT') throw error;
    return t.skip('local district asset not present');
  }
  const fronts = nearbyFronts(data);
  assert.deepEqual(new Set(fronts.map(f=>f.address)),new Set(['구일로4길 26','구일로4길 29','구일로4길 33','구일로4길 46']));
  for(const f of fronts){
    assert(Math.abs(f.len-Math.hypot(f.X-f.x,f.Z-f.z))<1e-6);
    assert(Math.abs((f.X-f.x)*f.nx+(f.Z-f.z)*f.nz)<1e-6);
  }
});

test('landmark panes and shop entrance work without district data', () => {
  assert.deepEqual(nearbyFronts({features:[]}),[]);
  for(const [x,z,X,Z,y,Y,index] of panes){
    assert(Math.hypot(X-x,Z-z)>.5 && Y>y && y>=0);
    assert(Number.isInteger(index) && index>=0 && index<8);
  }
  const [x,,z]=SHOP.entrance;
  assert(panes.some(([X,Z,,,y,Y,index])=>index===0 && Math.abs(x-X)<.5 && Math.abs(z-Z)<.5 && y<1 && Y>2));
  assert.equal(panes.filter(([x,,,,,,i])=>i===3&&x>18).length,2);
});

test('parked cars and trees leave the authored walk and shop approach clear', async () => {
  const route=await asset('walk.json');
  const check=(x,z)=>{
    for(const [X,Z,a] of cars){
      const u=Math.abs((x-X)*Math.cos(a)+(z-Z)*Math.sin(a));
      const v=Math.abs((z-Z)*Math.cos(a)-(x-X)*Math.sin(a));
      assert(Math.hypot(Math.max(u-2.18,0),Math.max(v-.91,0))>route.capsule_radius_m);
    }
    for(const [X,Z] of trees)assert(Math.hypot(x-X,z-Z)>route.capsule_radius_m+.25);
  };
  const points=route.waypoints.map(p=>p.position_m);
  for(let i=1;i<points.length;i++){
    const [x,,z]=points[i-1],[X,,Z]=points[i];
    const count=Math.ceil(Math.hypot(X-x,Z-z)*10);
    for(let k=0;k<=count;k++)check(x+(X-x)*k/count,z+(Z-z)*k/count);
  }
  check(SHOP.approach[0],SHOP.approach[2]);
});

test('static dressing batches face out and preserve window UVs across split triangles',()=>{
  const engine=new B.NullEngine();
  try{
    const scene=new B.Scene(engine);scene.useRightHandedSystem=true;
    const trim=batch(B,scene,'test');
    trim.quad([0,0,0],[0,0,1],[0,1,1],[0,1,0],0xffffff);
    trim.box(5,1,0,.5,2,.6,0x805040,.2);
    const mesh=trim.finish();
    assert.equal(mesh.getTotalVertices(),28);
    assert.equal(mesh.isPickable,false);
    assert.equal(mesh.checkCollisions,false);
    assert(mesh.getVerticesData(B.VertexBuffer.NormalKind)[0]<-.99);
    const a=[0,0,0],b=[0,1,0],c=[1,1,0],d=[1,0,0];
    assert.deepEqual(districtUV('windows',[...a,...b,...c]),[0,0,0,1,1,1]);
    assert.deepEqual(districtUV('windows',[...a,...c,...d]),[0,0,1,1,1,0]);
  }finally{engine.dispose();}
});
