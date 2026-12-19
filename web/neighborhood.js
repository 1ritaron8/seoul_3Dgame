import {openWindows} from './window-cut.js';
import {dressDistrict,curbEdges,curbMeshes} from './district-landscape.js';
import {dressRoadside} from './district-roadside.js';
import {dressSchools} from './district-schools.js';
import {dressRail} from './district-rail.js';
import {dressLabels} from './district-labels.js';
import {dressHorizon} from './district-horizon.js';
import {dressPlots} from './district-plots.js';
import {dressCommons} from './district-commons.js';
import {dressBasin,dressBorders} from './district-verges.js';
import {dressBridges,dressStops} from './district-bridges.js';
import { createResidentialFacades } from './residential-facades.js';
import { districtFinishes, districtUV } from './street-surfaces.js';
import { SHOP } from './experience.js';
import { batch, paint } from './street-kit.js';

// In the district the north crossing is mapped. Keep the original walk
// intact for the standalone model and older local maps without this feature.
export function districtTour(data,route) {
  const crossing=data?.features?.find(f=>f.kind==='crosswalk' && f.id==='ngii/376120316/N1A_A0043325/4');
  if(!crossing)return route;
  const front=route.waypoints.findIndex(p=>p.id==='front_door_view');
  if(front<1)return route;
  // Authored bends in metres clear the two trees, utility pole and planters.
  // The 2025 polygon locates the paint. Curb heights and offsets are estimates.
  const approach=[
    ['west_sidewalk',-38.39,.12,-20.5],
    ['west_landing',-38.95,.12,-24.5],
    ['east_landing',-26.18,.12,-25.15],
    ['east_sidewalk',-25.85,.12,-22.6],
    ['north_corner',-25.33,.12,-17],
    ['front_sidewalk',-23.35,.12,-14.1],
    ['shop_sidewalk',-23.2,.12,-8.84],
    ['shop_paving',-21.5,.122,-8.84],
    ['shop_approach',...SHOP.approach],
  ].map(([id,...position_m])=>({id,position_m}));
  const tail=route.waypoints.slice(front);
  const bend=tail.findIndex(p=>p.id==='south_lane_east');
  if(bend>=0 && data.features.some(f=>f.kind==='bicycleShelter')){
    // Enter the rear court on the shop side of the shelter and boundary rail.
    tail.splice(bend,1,
      {id:'shelter_west',position_m:[17.4,-.12,9.4]},
      {id:'shelter_back',position_m:[19.3,-.12,6.5]},
      {id:'south_lane_east',position_m:[25.5,-.12,5.65]});
  }
  return {...route,waypoints:[route.waypoints[0],...approach,...tail]};
}

// The 2025 photos establish a shared drive, not a dedicated pedestrian crossing.
// The old apartment114 pin is on a separate sidewalk south of the building.
export function apartmentWalk(data) {
  const pin = data?.nodes.find(node => node.id === 'apartment114');
  if (pin?.sourceId !== 'way/252997596') return null;
  const building = data.features.find(f => f.id === pin.sourceId && f.kind === 'apartment');
  const aisle = data.paths?.find(f => f.id === 'way/253001659');
  if (!building || !aisle) return null;
  const paving=data.features.find(f=>f.id==='114/north-walkway');
  const sidePath=data.features.find(f=>f.id==='guil4-26/north-walkway');
  const drive=data.features.find(f=>f.id==='114/shared-drive');
  const entry=building.entrances?.north;
  if(entry){
    if(!paving||!drive?.centerline||!sidePath?.centerline||!data.features.some(f=>f.id==='114/north-apron'))return null;
    const [[bx,bz],[,cz]]=drive.centerline;
    const [west,,east]=sidePath.centerline;
    return [entry.start.slice(),[entry.start[0],drive.height,cz],[bx,drive.height,bz],
      [east[0],sidePath.height,east[1]],[west[0],sidePath.height,west[1]],
      [-22.2,.12,23],[-22.2,0,19],[SHOP.approach[0],.12,12],SHOP.approach];
  }
  // Legacy rectangular local builds only. Derive the northern wall from
  // its orientation, with no assumptions about vertex order or indices.
  const ring=building.rings[0];
  if(ring.length!==5)return null;
  const [west,east]=ring.slice(0,-1).sort((a,b)=>a[1]-b[1]).slice(0,2).sort((a,b)=>a[0]-b[0]);
  const bend=aisle.points.reduce((a,b)=>!a||b[0]<a[0]?b:a,null);
  if (!bend || east[0]-west[0]<50) return null;
  const dx=east[0]-west[0], dz=east[1]-west[1], offset=3.45/Math.hypot(dx,dz);
  const north = (t,y=-.12) => [west[0]+dx*t+dz*offset,y,west[1]+dz*t-dx*offset];
  const direct=drive && sidePath && paving && data.features.some(f=>f.id==='114/north-apron');
  const approach=sidePath ? [[-7.2,sidePath.height,22.5],[-20.8,sidePath.height,23],
                            [-22.2,.12,23],[-22.2,0,19]] : [[SHOP.approach[0],0,19]];
  return [
    north(.5,paving?.height),
    direct ? [north(.5)[0],drive.height,22.3] : north(0),
    [bend[0]+.9,direct?drive.height:-.12,bend[1]+(sidePath?1.91:.45)],
    ...approach,
    [SHOP.approach[0],.12,12],
    SHOP.approach,
  ];
}

// Keep the same numbers on both legs. Signs stand clear of the walking line.
export function reviewPosts(path) {
  const [[x,y,z],[turnX,,turnZ],[bx,by,bz]] = path;
  const central=Math.abs(turnX-x)<1;
  return [
    {number:1, label:'114동 북측', color:'#ffcf62',
      position:central?[x+1.55,y>.3?.12:y,z-3.2]:[x-3.2,y,z+1.55], angle:central?Math.PI*.08:-Math.PI*.58,
      lines:central?['가게 가는 길','계단 앞 왼쪽 주차 통로']:['건물을 따라','주차 통로 쪽으로']},
    {number:2, label:'주차 통로 굽이', color:'#86deff',
      position:[bx,by,central?bz-1.6:turnZ+1.55], angle:central?-Math.PI*.42:-Math.PI*.58,
      lines:['가게 가는 길','26번 옆길 끝에서 오른쪽']},
  ];
}

export function createReviewPosts(B,scene,posts) {
  const frame=batch(B,scene,'114-review-posts');
  const faces=batch(B,scene,'114-review-numbers');
  const texture=paint(B,scene,'114-review-signs',2048,640,ctx=>{
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    posts.forEach(({number,label,color,lines},i)=>{
      const cx=512+i*1024;
      ctx.fillStyle=color;
      ctx.fillRect(cx-512,0,1024,640);
      ctx.fillStyle='#122734';
      ctx.fillRect(cx-452,36,174,174);
      ctx.font='bold 108px "Malgun Gothic", sans-serif';
      ctx.fillText(label,cx+98,126,694);
      ctx.fillRect(cx-495,244,990,378);
      ctx.fillStyle='#fffdfa';
      ctx.font='900 154px Arial';
      ctx.fillText(number,cx-365,133);
      ctx.font='bold 97px "Malgun Gothic", sans-serif';
      lines.forEach((line,row)=>ctx.fillText(line,cx,359+row*150,920));
    });
  });
  posts.forEach(({position:[x,y,z],angle},i)=>{
    frame.box(x,y+.59,z,.11,1.18,.11,0x895736,angle);
    frame.box(x,y+.09,z,.36,.18,.36,0x263743,angle);
    frame.box(x,y+1.76,z,2,1.28,.12,0x152c39,angle);
    const c=Math.cos(angle), s=Math.sin(angle);
    for (const side of [1,-1]) {
      const point=(u,v)=>[x+side*(c*u-s*.061),y+1.76+v,z+side*(s*u+c*.061)];
      const l=i*.5+.003, r=l+.494;
      faces.quad(point(-.96,-.6),point(.96,-.6),point(.96,.6),point(-.96,.6),
        0xffffff,[l,0,r,0,r,1,l,1]);
    }
  });
  const meshes=[frame.finish(),faces.finish({texture,luminous:.65,receive:false})];
  return visible => { for (const mesh of meshes) mesh.isVisible=visible; };
}

// Only a purchase made during this walk starts the return leg. Destinations
// on the map cancel the walk, so jumping home cannot finish it.
export function createErrand(path, posts = []) {
  let points = path, returning = false, done = false;
  const distance = (pos, p) => Math.hypot(pos.x-p[0],pos.z-p[2]);
  return {
    posts,
    get points() { return points; },
    get returning() { return returning; },
    get done() { return done; },
    leg(pos) {
      return {
        points: points.slice(this.next(pos)),
        lookAt: returning ? null : [SHOP.entrance[0],1.65,SHOP.entrance[2]],
        arrival: returning ? '114동 북측 도착' : SHOP.name+' 앞 도착',
      };
    },
    bought() {
      if (returning) return;
      returning = true;
      points = [...path].reverse();
    },
    update(pos) {
      // The last treads are within the arrival radius in plan.
      if (done || !returning || distance(pos,path[0]) > 1.2 ||
          Math.abs((pos.y??0)-path[0][1]) > .05) return false;
      done = true;
      return true;
    },
    // Select the next bend from the closest leg, including after a detour.
    next(pos) {
      let best = Infinity, index = 1;
      for (let i=1;i<points.length;i++) {
        const [x,,z] = points[i-1], [X,,Z] = points[i];
        const dx = X-x, dz = Z-z;
        const t = Math.max(0, Math.min(1, ((pos.x-x)*dx+(pos.z-z)*dz)/(dx*dx+dz*dz)));
        const gap = Math.hypot(pos.x-x-t*dx,pos.z-z-t*dz);
        if (gap <= best) {
          best = gap;
          index = distance(pos,points[i]) < .6 ? Math.min(i+1,points.length-1) : i;
        }
      }
      return index;
    },
  };
}

// The single-block walk uses the landmark GLB for its streets and radar.
// Only a build that supplies the district asset should request the larger map.
export async function loadNeighborhoodData(request = fetch) {
  const info = await request('./build.json');
  if (!info.ok) throw new Error('빌드 정보를 불러오지 못했습니다.');
  const build=await info.json();
  if (build.hasNeighborhood !== true) return null;
  const response = await request('./assets/neighborhood.json');
  if (!response.ok) throw new Error('동네 지도를 불러오지 못했습니다.');
  const data=await response.json();
  if(build.borderRuns?.length)data.borderRuns=build.borderRuns;
  return data;
}

// Data-driven base geometry, kept separate from the preserved landmark GLB.
// Small painted and landscape surfaces often have only a handful of faces
// per map tile. Group adjacent patches with the same material and shadow
// settings. Leave walking surfaces, walls and detailed windows in their
// surveyed chunks so collision and close-range culling keep their precision.
export function renderChunks(chunks){
  const groups=new Map(),out=[];
  for(const part of chunks){
    const p=part.positions;
    if(part.solid!==false || part.support!==false || part.kind==='windows' || p.length>9*300){
      out.push(part);
      continue;
    }
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
    for(let i=0;i<p.length;i+=3){
      minX=Math.min(minX,p[i]);maxX=Math.max(maxX,p[i]);
      minZ=Math.min(minZ,p[i+2]);maxZ=Math.max(maxZ,p[i+2]);
    }
    // Keep nonreceivers on one side of the shadow region even after merging.
    const side=minX>=55?'east':maxX<=-55?'west':minZ>=55?'south':maxZ<=-55?'north':'lit';
    const key=part.kind+'/'+part.chunk.map(n=>Math.floor((n+1)/3)).join(',')+'/'+side;
    let group=groups.get(key);
    if(!group){
      group={...part,positions:[]};
      groups.set(key,group);
      out.push(group);
    }
    group.positions.push(...p);
  }
  return out;
}

export function createNeighborhood(B, scene, data, storefronts=[]) {
  if (data.coordinateSystem !== 'GLTF_METERS_X_EAST_Y_UP_Z_SOUTH_RIGHT_HANDED') throw new Error('동네 지도의 좌표계가 맞지 않습니다.');
  const palette = {commercial:'#d1bea0',shopfront:'#607b82',fascia:'#a08c69',road:'#3d4549',walkway:'#b4b6a9',apartment:'#d7d8cb',building:'#c9c1ad',windows:'#657e89',school:'#b6b69c',green:'#8ba383',water:'#75a5b2',land:'#a4ad90',rail:'#7f8880',paving:'#b5ae9d'};
  palette.footbridge='#c1b79e';
  palette.bridgeSide='#536a73';
  palette.siteWalk='#aaa69c';
  palette.entryPad='#a6a39d';
  palette.crosswalk='#e9e7d9';
  Object.assign(palette,{trafficPaint:'#e3b448',openRoof:'#778b8b',shelterFrame:'#646869',vent:'#82878b',allotment:'#8c7753'});
  Object.assign(palette,{depotWall:'#827d74',depotPanel:'#96a0aa',
    steps:'#c8bda9',riser:'#928a7e',planting:'#685942',ramp:'#a99885',
    sharedDrive:'#505356',serviceLane:'#605e5e',track:'#a4a6a6',trackBed:'#474443',noiseBarrier:'#798488'});
  const materials = Object.fromEntries(Object.entries(palette).map(([kind,color])=>{
    const m=new B.StandardMaterial(`district-${kind}`,scene);
    m.diffuseColor=B.Color3.FromHexString(color);m.specularColor=B.Color3.Black();m.backFaceCulling=false;
    return [kind,m];
  }));
  if (scene.getEngine().getRenderingCanvas()) districtFinishes(B,scene,materials);
  const meshes=[],collision=[], renderBounds=[];
  const excluded=data.features?.filter(f=>f.railRole||f.kind==='planting').map(f=>{
    const ring=f.rings[0],xs=ring.map(a=>a[0]),zs=ring.map(a=>a[1]);
    return {ring,role:f.railRole??'planting',minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs)};
  })??[];
  function restricted(x,z){
    for(const {ring,role,minX,maxX,minZ,maxZ} of excluded){
      if(x<minX||x>maxX||z<minZ||z>maxZ)continue;
      let inside=false;
      for(let i=1;i<ring.length;i++){
        const [a,b]=ring[i-1],[u,v]=ring[i];
        if((b>z)!==(v>z)&&x<a+(z-b)*(u-a)/(v-b))inside=!inside;
      }
      if(inside)return role;
    }
    return false;
  }
  for (const part of renderChunks(data.chunks)) {
    const mesh=new B.Mesh(`district/${part.chunk.join(',')}/${part.kind}`,scene);
    // The generator winds faces counterclockwise from outside. The collision
    // solver uses mesh orientation even when the material draws both sides.
    mesh.sideOrientation=B.Material.CounterClockWiseSideOrientation;
    const vertex=new B.VertexData();vertex.positions=part.positions;
    vertex.indices=Array.from({length:part.positions.length/3},(_,i)=>i);
    const normals=[];B.VertexData.ComputeNormals(vertex.positions,vertex.indices,normals,{useRightHandedSystem:true});vertex.normals=normals;
    const uv=districtUV(part.kind,part.positions,part.kind==='windows'&&!!materials.windows.diffuseTexture);
    if(uv)vertex.uvs=uv;
    vertex.applyToMesh(mesh);mesh.material=materials[part.kind];mesh.metadata={mapKind:part.kind};
    // The park boundary spans the river. On the flat model the two land
    // covers are at -25 mm and -40 mm. Show the river above overlapping
    // grass, below road grade, without raising any supporting vertices.
    if(part.kind==='water'&&!part.solid&&!part.support)mesh.position.y=.03;
    mesh.computeWorldMatrix(true);mesh.freezeWorldMatrix();
    const {minimumWorld:min, maximumWorld:max}=mesh.getBoundingInfo().boundingBox;
    // This shadow map covers the landmark only; distant shapes still use sun lighting.
    mesh.receiveShadows=min.x<55 && max.x>-55 && min.z<55 && max.z>-55;
    const support=part.support??['road','walkway','siteWalk','entryPad','footbridge','steps','ramp','sharedDrive','serviceLane'].includes(part.kind);
    const solid=part.solid??(support||['apartment','building','commercial','noiseBarrier'].includes(part.kind));
    mesh.isPickable=solid;mesh.checkCollisions=solid;
    mesh.metadata.ground=support;
    if(solid)collision.push(mesh);
    const visible=part.kind==='shopfront'||part.kind==='commercial' ? openWindows(B,mesh,storefronts) : mesh;
    if(visible){
      renderBounds.push({mesh:visible,min,max});
      meshes.push(visible);
    }
  }
  if(data.report?.ground?.unknownGroundSupport===false || data.features?.some(f=>f.kind==='sharedDrive')){
    for(const mesh of collision)mesh.metadata.restricted=restricted;
  }
  // Allow for camera offset and the 6 m between culling updates.
  const drawLimit = scene.fogMode===B.Scene.FOGMODE_LINEAR ? scene.fogEnd+15 : 340;
  const visibilityAnchor=new B.Vector3(Infinity,0,0);
  function addDetails(details,range){
    for(const mesh of details){
      const {minimumWorld:min,maximumWorld:max}=mesh.getBoundingInfo().boundingBox;
      renderBounds.push({mesh,min,max,range});
      meshes.push(mesh);
    }
  }
  if(scene.getEngine().getRenderingCanvas()){
    const edges=curbEdges(data.chunks);
    dressDistrict(B,scene,data,materials,meshes,edges);
    addDetails(curbMeshes(B,scene,data.chunks,edges),96);
    addDetails(dressBridges(B,scene,data),210);
    addDetails(dressStops(B,scene,data),98);
    addDetails(dressRoadside(B,scene,data),155);
    addDetails(dressSchools(B,scene,data),180);
    addDetails(dressRail(B,scene,data),220);
    addDetails(dressLabels(B,scene,data),105);
    addDetails(dressHorizon(B,scene,data),270);
    addDetails(dressPlots(B,scene,data),95);
    // Distance is to the closest point of a whole 114 m planting cell.
    // Keep the denser layer local and retain the larger plot furniture beyond it.
    addDetails(dressCommons(B,scene,data),78);
    addDetails(dressBorders(B,scene,data),115);
    addDetails(dressBasin(B,scene,data),220);
  }
  const facades=createResidentialFacades(B,scene,data);
  meshes.push(...facades.meshes);
  function updateVisibility(position) {
    facades.update(position);
    if (B.Vector3.DistanceSquared(position,visibilityAnchor)<36) return;
    visibilityAnchor.copyFrom(position);
    // Meshes already hidden in the distant fog can skip the render pass.
    // Keep enabled/collision state independent from draw visibility.
    for (const {mesh,min,max,range=drawLimit} of renderBounds) {
      const x=Math.max(min.x-position.x,0,position.x-max.x);
      const z=Math.max(min.z-position.z,0,position.z-max.z);
      mesh.isVisible=x*x+z*z<range*range;
    }
  }
  return {data,meshes,collision,updateVisibility,addDetails};
}
