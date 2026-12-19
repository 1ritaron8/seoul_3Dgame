import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import B from 'babylonjs';
import { bays, court, inRearParking, parked, rails } from '../web/rear-parking.js';
import { mapPoint } from '../web/hud.js';
import { createWalker } from '../web/walker.js';
import { vehicles } from '../web/vehicles.js';
import { cars, aprons } from '../web/street-details.js';
import { trees,plantInstances,shrubData } from '../web/street-green.js';
import { nearbyFronts, panes, entranceFrames } from '../web/shop-displays.js';
import { districtUV } from '../web/street-surfaces.js';
import { batch } from '../web/street-kit.js';
import { SHOP } from '../web/experience.js';
import { signPanels,signPage } from '../web/shop-signs.js';

const asset = async name => JSON.parse(await readFile(new URL('../web/assets/'+name,import.meta.url)));
test('plant culling keeps edge instances, restores matrices and uploads only changed selections',()=>{
  const engine=new B.NullEngine();
  try{
    const scene=new B.Scene(engine);
    const mesh=B.MeshBuilder.CreateBox('plants',{size:1},scene);
    const matrices=[-4,-.1,4].flatMap(x=>Array.from(B.Matrix.Translation(x,0,0).m));
    let writes=0,buffer;
    mesh.thinInstanceSetBuffer=(_,data)=>{buffer=data;};
    Object.defineProperty(mesh,'thinInstanceCount',{value:3,writable:true});
    mesh.thinInstanceBufferUpdated=()=>writes++;
    const select=plantInstances(B,mesh,matrices);
    const right=[new B.Plane(1,0,0,0)];
    assert(select(right));
    assert.equal(mesh.thinInstanceCount,2);
    assert(Math.abs(buffer[12]+.1)<1e-6);
    assert.equal(buffer[28],4);
    assert(select(right));
    assert.equal(writes,1);
    assert(!select([new B.Plane(1,0,0,-10)]));
    assert(select([new B.Plane(-1,0,0,0)]));
    assert.equal(mesh.thinInstanceCount,2);
    assert.equal(buffer[12],-4);
    assert(select(null));
    assert.equal(mesh.thinInstanceCount,3);
    assert.deepEqual(buffer,new Float32Array(matrices));
  }finally{engine.dispose();}
});
test('each sign face samples a single panel and the shop names match the west and south facades',async()=>{
  const glb=await readFile(new URL('../web/assets/shinyeong.glb',import.meta.url));
  const offset=20+glb.readUInt32LE(12);
  const model=JSON.parse(glb.toString('utf8',20,offset));
  const used=new Set();
  for(const mesh of model.meshes)for(const primitive of mesh.primitives){
    const mat=model.materials[primitive.material];
    if(mat.name!=='Miniature_sign_atlas')continue;
    const page=model.textures[mat.pbrMetallicRoughness.baseColorTexture.index].source;
    const acc=model.accessors[primitive.attributes.TEXCOORD_0];
    const view=model.bufferViews[acc.bufferView];
    const start=offset+8+(view.byteOffset??0)+(acc.byteOffset??0);
    for(let i=0;i<acc.count;i++){
      const x=glb.readFloatLE(start+i*8)*2048;
      const y=glb.readFloatLE(start+i*8+4)*(page===10?1024:2048);
      const matches=signPanels.filter(([p,u,v,w,h])=>p===page && x>=u && x<=u+w && y>=v && y<=v+h);
      assert.equal(matches.length,1,`image ${page}, pixel ${x},${y}`);
      used.add(matches[0]);
    }
  }
  assert.equal(used.size,signPanels.length);
  const names=signPanels.map(p=>p[5]);
  for(const name of ['Isaac','해솔온누리약국','종합부동산','블루클럽','신라공인중개사','아이스크림 할인점','낙원떡볶이','JuJubar','문구야놀자','오늘도헤어']){
    assert(names.includes(name),name);
  }
  assert.equal(SHOP.name,'이삭토스트');
});

test('all 98 shop panels fit without overlaps after packing, including their gutters',()=>{
  assert.equal(signPanels.length,98);
  const bounds=[];
  for(const [image,x,y,w,h] of signPanels){
    const {name,width,height,u,v,scale}=signPage(image);
    const ratio=scale*width/2048;
    if(image===8)assert.equal(ratio,1);
    const left=u*width+(x-7)*ratio,right=left+(w+14)*ratio;
    const bottom=v*height+(y-7)*ratio,top=bottom+(h+14)*ratio;
    assert(left>=0&&bottom>=0&&right<=width&&top<=height);
    for(const b of bounds)if(b.name===name)
      assert(left>=b.right||right<=b.left||bottom>=b.top||top<=b.bottom);
    bounds.push({name,left,right,top,bottom});
  }
});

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
    for(const [X,Z,a,,model] of cars){
      const {length,width}=vehicles[model];
      const u=Math.abs((x-X)*Math.cos(a)+(z-Z)*Math.sin(a));
      const v=Math.abs((z-Z)*Math.cos(a)-(x-X)*Math.sin(a));
      assert(Math.hypot(Math.max(u-length/2,0),Math.max(v-width/2,0))>route.capsule_radius_m);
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
  assert.match(gltf.asset.generator,/GUIL procedural street trees/);
  for(const type of ['round','slender','oval','vase']){
    for(const part of ['trunk','crown'])assert(names.has('trees-'+type+'-'+part));
    const primitive=part=>gltf.meshes.find(m=>m.name==='trees-'+type+'-'+part).primitives[0];
    const trunk=primitive('trunk'),crown=primitive('crown');
    assert.equal(gltf.accessors[trunk.attributes.TEXCOORD_0].count,gltf.accessors[trunk.attributes.POSITION].count);
    assert.equal(gltf.materials[trunk.material].pbrMetallicRoughness.baseColorTexture.index,0);
    assert.equal(gltf.accessors[crown.indices].count%48,0);
    assert.equal(gltf.accessors[crown.attributes.POSITION].max[1],1);
  }
  for(const bed of ['grass','flowers','shrub'])assert(names.has('garden-'+bed));
  for(const m of gltf.meshes){
    const p=m.primitives[0],v=gltf.accessors[p.attributes.POSITION];
    assert(v.count>0 && v.min[1]<=.4 && v.max[1]<=1.001);
    assert.equal(gltf.accessors[p.indices].count%3,0);
  }
});

test('leaf detail uses the nearest visible tree and a stable transition band',()=>{
  const engine=new B.NullEngine();
  try{
    const scene=new B.Scene(engine),mesh=B.MeshBuilder.CreateBox('crown',{},scene);
    const eye=new B.FreeCamera('view',B.Vector3.Zero(),scene);
    mesh.thinInstanceSetBuffer=()=>{};
    Object.defineProperty(mesh,'thinInstanceCount',{value:2,writable:true});
    mesh.thinInstanceBufferUpdated=()=>{};
    mesh.getTotalIndices=()=>480;
    const select=plantInstances(B,mesh,[0,120].flatMap(x=>Array.from(B.Matrix.Translation(x,0,0).m)),205,true);
    const check=(x,count,planes=null)=>{
      eye.position.x=x;
      assert(select(planes));
      assert.equal(mesh.subMeshes[0].indexCount,count);
    };
    check(0,480);check(-38,360);check(-36,360);check(-31,480);
    check(0,240,[new B.Plane(1,0,0,-100)]);
    check(120,480);
    eye.position.x=104;
    assert(select(null,true));assert.equal(mesh.subMeshes[0].indexCount,360);
    assert(select(null,false));assert.equal(mesh.subMeshes[0].indexCount,480);
    eye.position.x=76;
    assert(select(null,true));assert.equal(mesh.subMeshes[0].indexCount,240);
    check(120,480);
    assert(!select([new B.Plane(1,0,0,-200)]));
    assert.deepEqual(shrubData(true),shrubData(true));
    assert.notDeepEqual(shrubData(true).positions,shrubData().positions);
  }finally{engine.dispose();}
});

test('two triangles of an angled window sample the same curtain cell',()=>{
  const a=[-7,9,12],b=[-7,10,12],c=[-5,10,11],d=[-5,9,11];
  const one=districtUV('windows',[...a,...b,...c],true);
  const two=districtUV('windows',[...a,...c,...d],true);
  assert.deepEqual(one.slice(0,2),two.slice(0,2));
  assert.deepEqual(one.slice(4),two.slice(2,4));
  assert(one.every(n=>n>0&&n<1));
});
