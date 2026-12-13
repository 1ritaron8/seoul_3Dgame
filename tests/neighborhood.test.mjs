import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import B from 'babylonjs';
import {createNeighborhood,loadNeighborhoodData} from '../web/neighborhood.js';
import {createWalker} from '../web/walker.js';
let map;
try {
  map=JSON.parse(await readFile(new URL('../web/assets/neighborhood.json',import.meta.url)));
} catch (error) {
  if (error.code!=='ENOENT') throw error;
}
const districtTest = map ? test : (name,fn)=>test(name,{skip:'local district asset not present'},fn);

test('a landmark-only build never requests district data',async()=>{
  const seen=[];
  const data=await loadNeighborhoodData(async url=>{
    seen.push(url);
    return {ok:true,json:async()=>({hasNeighborhood:false})};
  });
  assert.equal(data,null);
  assert.deepEqual(seen,['./build.json']);
});

test('a district build loads its map and reports missing assets',async()=>{
  const info={ok:true,json:async()=>({hasNeighborhood:true})};
  const mock=(ok)=>async url=>url==='./build.json'?info:{ok,json:async()=>({nodes:[]})};
  assert.deepEqual(await loadNeighborhoodData(mock(true)),{nodes:[]});
  await assert.rejects(loadNeighborhoodData(mock(false)),/동네 지도/);
});
districtTest('neighborhood retains source hashes, metre origin, mapped footprints and height uncertainty', async()=>{
  for(const source of map.sources) {
    let bytes;
    try {bytes=await readFile(new URL(`../${source.path}`,import.meta.url));}
    catch(error) {
      // The licensed raw NGII authoring input is local-only; runtime JSON is portable.
      if(error.code==='ENOENT' && ['docs/reference/guil_ngii_road_surfaces.geojson','docs/reference/guil_ngii_commercial_candidates.json'].includes(source.path)) continue;
      throw error;
    }
    assert.equal(createHash('sha256').update(bytes).digest('hex'),source.sha256);
  }
  assert.deepEqual(map.originLocalEN,[748.20765,763.5115]);
  const plan=JSON.parse(await readFile(new URL('../docs/guro1_plan_2d.geojson',import.meta.url)));
  for(const feature of map.features.filter(f=>['building','apartment','commercial'].includes(f.kind) && f.source?.layer!=='N1A_B0010000')) {
    const source=plan.features.find(f=>f.id===feature.id);assert(source,feature.id);
    const sourceRing=source.properties.local_geometry_m.type==='MultiPolygon'?source.properties.local_geometry_m.coordinates.flat(1).find(r=>Math.abs(r[0][0]-748.20765-feature.rings[0][0][0])<.01):source.properties.local_geometry_m.coordinates[0];
    assert(sourceRing,feature.id);assert(Math.abs(sourceRing[0][0]-748.20765-feature.rings[0][0][0])<.001);
    assert(feature.heightStatus);assert.equal(feature.facadeStatus,'schematic_not_surveyed');
  }
  assert(!map.features.some(f=>f.id==='south/shinyeong-footprint'));
  assert(map.features.filter(f=>f.kind==='apartment').length>60);
});
districtTest('mapped neighborhood jump points support standing and local walking',()=>{
 const engine=new B.NullEngine();
 try {
  const scene=new B.Scene(engine);scene.useRightHandedSystem=true;
  const district=createNeighborhood(B,scene,map);
  for(const node of map.nodes.filter(node=>node.status!=='existing_pilot_sidewalk_viewpoint')){
    const walker=createWalker(B,scene,district.collision,node.position);
    assert(walker.move(.05,0)>.03,`${node.name} has no safe foot support`);
    assert(Math.abs(walker.body.position.y-.12)<.02);
    const distances=[];
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {walker.place(node.position);distances.push(walker.move(dx,dz));}
    console.log(node.name,distances.map(d=>d.toFixed(2)).join('/'));
    assert(Math.max(...distances)>.8,`${node.name} cannot move at spawn`);
    assert(walker.body.position.y>=-.001 && walker.body.position.y<=.121);
    walker.dispose();
  }
 } finally{engine.dispose();}
});

districtTest('commercial shells reuse mapped footprints and block walking at the facade',()=>{
 const engine=new B.NullEngine();
 try {
  const scene=new B.Scene(engine);scene.useRightHandedSystem=true;
  const district=createNeighborhood(B,scene,map);
  const commercial=map.features.filter(f=>f.kind==='commercial');
  assert.equal(commercial.filter(f=>f.source?.layer!=='N1A_B0010000').length,7);
  assert(commercial.some(f=>f.name==='하이츠프라자'));
  assert(district.meshes.some(m=>m.metadata.mapKind==='shopfront'));
  const ring=commercial[0].rings[0],a=ring[0],b=ring[1];
  const mid=new B.Vector3((a[0]+b[0])/2,1.4,(a[1]+b[1])/2);
  const normal=new B.Vector3(b[1]-a[1],0,a[0]-b[0]).normalize();
  const solids=new Set(district.collision.filter(m=>m.metadata.mapKind==='commercial'));
  const ray=new B.Ray(mid.add(normal.scale(1)),normal.scale(-1),2);
  const hit=scene.pickWithRay(ray,m=>solids.has(m));
  assert(hit?.hit,'ground-floor glass must not remove the solid shell');
  assert(Math.abs(hit.distance-1)<.02);
 }finally{engine.dispose();}
});


districtTest('Guil-ro 4-gil missing buildings appear as distinct survey-backed exterior meshes', async () => {
 const surveyPath = new URL('../docs/reference/guil_ngii_commercial_candidates.json', import.meta.url);
 let input;
 try { input = JSON.parse(await readFile(surveyPath)); }
 catch (error) { if (error.code !== 'ENOENT') throw error; }
 const added = map.features.filter(f=>f.source?.layer==='N1A_B0010000');
 assert(added.length >= 50, 'only the named examples were added');
 assert(!added.some(f=>f.address==='구일로4길 30'), 'the landmark and its parking structures are already present');
 assert.equal(new Set(added.map(f=>f.source.ufid)).size,added.length);
 for (const f of added) {
   assert(f.source.ufid && f.heightStatus && f.alignment.status==='added');
   assert(f.alignment.areaM2 * f.alignment.roadOverlap <= 1.1);
   assert(f.alignment.areaM2 * f.alignment.buildingOverlap <= 1.1);
   if (!input) continue;
   const source = input.features.find(row=>row.id===f.id);
   assert.equal(f.floorCount,source.floorCount);
   assert.deepEqual(f.rings[0],source.localRings[0].map(([e,n])=>[
     Number((e-map.originLocalEN[0]).toFixed(4)), Number((map.originLocalEN[1]-n).toFixed(4)),
   ]));
 }
 const engine = new B.NullEngine();
 try {
   const scene = new B.Scene(engine);scene.useRightHandedSystem = true;
   const district = createNeighborhood(B,scene,map);
   const meshSet = new Set(district.collision.filter(mesh=>mesh.metadata.mapKind==='commercial'));
   for (const [number,floors,record] of [[29,3,52],[33,2,42]]) {
     const shell = added.find(f=>f.address===`구일로4길 ${number}` && f.floorCount===floors);
     assert.equal(shell?.id,`ngii/376120316/N1A_B0010000/${record}`);
     const ring=shell.rings[0].slice(0,-1);
     const point=[0,1].map(axis=>ring.reduce((sum,p)=>sum+p[axis],0)/ring.length);
     const roof=scene.pickWithRay(new B.Ray(new B.Vector3(point[0],20,point[1]),new B.Vector3(0,-1,0),20),mesh=>meshSet.has(mesh));
     assert(roof?.hit && Math.abs(roof.pickedPoint.y-shell.height)<1e-3, shell.address);
   }
 } finally { engine.dispose(); }
 const walk=JSON.parse(await readFile(new URL('../web/assets/walk.json',import.meta.url)));
 const stop=map.nodes.find(n=>n.id==='guil4-commercial');
 assert.deepEqual(stop.position,walk.waypoints.find(p=>p.id==='opposite_sidewalk').position_m);
 assert(stop.lookAt[0]<stop.position[0]);
});
