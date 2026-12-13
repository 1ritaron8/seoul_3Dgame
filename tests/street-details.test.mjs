import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import B from 'babylonjs';
import { bays, court, inRearParking, parked, rails } from '../web/rear-parking.js';
import { mapPoint } from '../web/hud.js';
import { createWalker } from '../web/walker.js';
import { cars, aprons } from '../web/street-details.js';
import { trees } from '../web/street-green.js';
import { nearbyFronts, panes, entranceFrames } from '../web/shop-displays.js';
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

test('double doors use the authored opening centres and a separate transom', async () => {
  const frames=entranceFrames();
  const route=await asset('walk.json');
  const [x,,z]=route.door_targets_m.front;
  assert.equal(frames.length,3);
  assert(Math.hypot(frames[0].x-x,frames[0].z-z)<.015);
  assert(Math.abs(frames[0].width-1.55)<.001);
  assert(Math.abs(frames[1].x+7.69)<.001);
  assert(Math.abs(frames[1].z-4.7365)<.001);
  assert(Math.abs(frames[2].width-1.27)<.001);
  assert(Math.abs(frames[2].z+5.895)<.001);
  for(const {head,sill,top,width} of frames) {
    assert(head-sill>=2 && head-sill<=2.1);
    assert(top-head>.2);
    assert(width/2>.6 && width/2<1.06);
  }
});

test('front approach is flush with the sidewalk and leaves the service lanes low', () => {
  const engine=new B.NullEngine();
  try{
    const scene=new B.Scene(engine);scene.useRightHandedSystem=true;
    assert.equal(aprons(B,scene,[]),undefined);
    const material=new B.StandardMaterial('M_Walkway_Draft',scene);
    const mesh=aprons(B,scene,[{material}]);
    assert.equal(mesh.material,material);
    const walker=createWalker(B,scene,[mesh],[-21.5,.12,-2.4]);
    for(let step=0;step<22;step++){
      assert(walker.move(.1,0)>.098);
      assert(Math.abs(walker.body.position.y-.12)<.004);
    }
    const outside=new B.Ray(new B.Vector3(-8,3,6),new B.Vector3(0,-1,0));
    assert.equal(mesh.intersects(outside).hit,false);
    assert(scene.getMeshByName('paved-shop-aprons').getBoundingInfo().boundingBox.maximumWorld.y<0);
  }finally{engine.dispose();}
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
    for(const [a,b,c,d] of rails){
      const dx=Math.max(Math.min(a,c)-x,0,x-Math.max(a,c));
      const dz=Math.max(Math.min(b,d)-z,0,z-Math.max(b,d));
      assert(Math.hypot(dx,dz)>route.capsule_radius_m+.12);
    }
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

test('rear parking is enclosed on three sides and leaves the lift and walk clear',async()=>{
  const {east,west,north,south}=court;
  assert(rails.some(([x,z,X,Z])=>x===east && X===east && z===north && Z===south));
  assert(rails.some(([x,z,X,Z])=>x===west && X===east && z===north && Z===north));
  assert(rails.some(([x,z,X,Z])=>x===east && X>25.5 && z===south && Z===south));
  assert(mapPoint(east,south,320).every(v=>v>0 && v<320));
  const {waypoints}=await asset('walk.json');
  for(const point of waypoints){
    const [x,,z]=point.position_m;
    assert.equal(inRearParking({x,z}),point.id.startsWith('rear_'),point.id);
  }
  const boxes=[];
  for(const {x,z,width,depth,angle} of bays){
    const w=(angle===0?depth:width)/2, d=(angle===0?width:depth)/2;
    assert(x-w>west && x+w<east && z-d>north && z+d<south);
    // Lift faces east at X=23.7, the double doors open into the gap to its south.
    assert(x-w>=28 || z-d>=-4.1);
    for(const b of boxes)assert(Math.abs(x-b.x)>=w+b.w-.001 || Math.abs(z-b.z)>=d+b.d-.001);
    boxes.push({x,z,w,d});
  }
  assert(parked.length>0 && parked.length<bays.length);
  assert.deepEqual(cars.filter(([x,z])=>inRearParking({x,z})),parked);
  for(const [x,z] of trees)assert(!inRearParking({x,z}));
});

test('street vegetation is a compact local GLB with paired tree meshes and bedding',async()=>{
  const bytes=await readFile(new URL('../web/assets/street-plants.glb',import.meta.url));
  assert.equal(bytes.readUInt32LE(0),0x46546c67);
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  assert(bytes.length<1024*1024);
  const gltf=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  assert(gltf.images.length && [...gltf.images,...gltf.buffers].every(r=>!r.uri));
  const names=new Set(gltf.meshes.map(m=>m.name));
  for(const type of ['round','slender','oval']){
    for(const part of ['trunk','crown'])assert(names.has('trees-'+type+'-'+part));
  }
  for(const bed of ['grass','flowers','shrub'])assert(names.has('garden-'+bed));
  for(const m of gltf.meshes){
    const p=m.primitives[0],v=gltf.accessors[p.attributes.POSITION];
    assert(v.count>0 && v.min[1]<=.4 && v.max[1]<=1.001);
    assert.equal(gltf.accessors[p.indices].count%3,0);
  }
});
