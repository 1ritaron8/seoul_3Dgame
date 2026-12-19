import {court, rearLayout, inRearParking, parkingBays, parkingPose, transferStrip, bayOutline} from './rear-parking.js';
import {vehicles} from './vehicles.js';
import { SHOP } from './experience.js';

// F3 only changes the readout. Model, collision and source coordinates stay
// relative to Shinyeong. Use the district boundary, not the padded mesh bounds.
export function coordinateOrigin(boundary) {
  if (!boundary?.length) return {x:0,z:0};
  const midpoint=axis=>{
    const values=boundary.map(p=>p[axis]);
    return (Math.min(...values)+Math.max(...values))/2;
  };
  return {x:midpoint(0),z:midpoint(1)};
}

export function coordinateText({x,y,z},origin) {
  const metres=n=>Math.abs(n)<.005?'0.00':n.toFixed(2);
  return `X ${metres(x-origin.x)}   Y ${metres(y)}   Z ${metres(z-origin.z)} m`;
}

export function areaLabel({x,z}, nodes, path114, rear) {
  if (inRearParking({x,z},rear)) return '신영상가 · 뒷문 주차장';
  if (path114 && Math.hypot(x-path114[0][0],z-path114[0][2]) < 10) return '구로1동 · 주공 114동 주변';
  // The landmark street model spans X [-65,55], Z [-55,55] metres.
  if (!nodes?.length || (x>=-65 && x<=55 && z>=-55 && z<=55)) return '구로1동 · 신영상가 앞';
  let nearest, best = Infinity;
  for (const node of nodes) {
    const dx = node.position[0]-x, dz = node.position[2]-z;
    const distance = dx*dx + dz*dz;
    if (distance < best) { nearest=node; best=distance; }
  }
  return `구로1동 · ${path114 && nearest.id==='apartment114' ? '단지 남쪽 보도' : nearest.name}`;
}

export const MAP_BOUNDS = Object.freeze({ x: -48, z: -45, span: 90 });
export function mapPoint(x, z, size) { return [(x - MAP_BOUNDS.x) / MAP_BOUNDS.span * size, (z - MAP_BOUNDS.z) / MAP_BOUNDS.span * size]; }
// Bake actual landmark triangles once for both map modes, including the rear extension.
function drawSurfaces(B,ctx,surfaces,project,landmarkColor) {
  const ordered = [...surfaces].sort((a,b) => Number(a.name.startsWith('Shinyeong'))-Number(b.name.startsWith('Shinyeong')));
  for (const mesh of ordered) {
    if (mesh.name.includes('UnknownGround')) continue;
    const vertices=mesh.getVerticesData(B.VertexBuffer.PositionKind), indices=mesh.getIndices();
    if (!vertices || !indices) continue;
    const matrix=mesh.computeWorldMatrix(true), points=[];
    for(let i=0;i<vertices.length;i+=3) {
      const v=B.Vector3.TransformCoordinates(new B.Vector3(vertices[i],vertices[i+1],vertices[i+2]),matrix);
      points.push(project(v.x,v.z));
    }
    ctx.fillStyle=mesh.name.startsWith('Shinyeong')?landmarkColor:
      mesh.name.includes('Walkway')||mesh.name==='front-paving'?'#70827f':'#354852';
    ctx.beginPath();
    for(let i=0;i<indices.length;i+=3) {
      const a=points[indices[i]], b=points[indices[i+1]], c=points[indices[i+2]];
      const area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
      if(Math.abs(area)<.001) continue;
      ctx.moveTo(...a);ctx.lineTo(...(area>0?b:c));ctx.lineTo(...(area>0?c:b));ctx.closePath();
    }
    ctx.fill();
  }
}

function drawCourt(ctx,project,layout=rearLayout()) {
  const {west,east,north,south}=court;
  const [x,z]=project(west,north),[X,Z]=project(east,south);
  const w=X-x;
  ctx.save();
  ctx.fillStyle='#425b66';
  if(layout.ring){
    ctx.beginPath();
    layout.ring.forEach(([u,v],i)=>i?ctx.lineTo(...project(u,v)):ctx.moveTo(...project(u,v)));
    ctx.fill();
    for(const bay of layout.bays){
      ctx.fillStyle=bay.model?'#a7acac':'#75777b';
      ctx.beginPath();
      bayOutline(bay).forEach(([u,v],i)=>i?ctx.lineTo(...project(u,v)):ctx.moveTo(...project(u,v)));
      ctx.closePath();ctx.fill();
    }
  }else ctx.fillRect(x,z,w,Z-z);
  ctx.strokeStyle='#afc9ca';ctx.lineWidth=Math.max(1,w*.024);
  ctx.beginPath();
  for(const [a,b,c,d] of layout.rails) {
    ctx.moveTo(...project(a,b));ctx.lineTo(...project(c,d));
  }
  ctx.stroke();
  ctx.fillStyle='#eefbf6';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='bold '+Math.round(w*.48)+'px sans-serif';
  ctx.fillText('P', ...project(west+(east-west)*.58,(north+south)/2));
  ctx.restore();
}
export function createRadar(B, surfaces, neighborhood) {
  if (neighborhood) return createNeighborhoodRadar(B,surfaces,neighborhood);
  const base = document.createElement('canvas'); base.width = base.height = 512;
  const ctx = base.getContext('2d'); ctx.fillStyle = '#18262e'; ctx.fillRect(0,0,512,512);
  const project=(x,z)=>mapPoint(x,z,512);
  drawCourt(ctx,project);
  drawSurfaces(B,ctx,surfaces,project,'#b1bbab');
  const mini=document.querySelector('#minimap'),large=document.querySelector('#large-map');
  function update(position, forward) {
      const canvas = document.querySelector('#pause-menu').open ? large : mini;
      const c=canvas.getContext('2d'), size=canvas.width, scale=size/320;
      c.clearRect(0,0,size,size); c.drawImage(base,0,0,size,size);
      const shop=mapPoint(SHOP.entrance[0],SHOP.entrance[2],size);
      c.fillStyle='#efc47d';c.beginPath();c.arc(...shop,6*scale,0,Math.PI*2);c.fill();
      c.strokeStyle='#18262e';c.lineWidth=2*scale;c.stroke();
      const player=mapPoint(position.x,position.z,size);
      const heading=Math.atan2(forward.x,-forward.z);
      c.save();c.translate(...player);c.rotate(heading);
      c.fillStyle='#efc47d18';c.beginPath();c.moveTo(0,0);c.arc(0,0,40*scale,-Math.PI*.74,-Math.PI*.26);c.closePath();c.fill();
      c.beginPath();c.moveTo(0,-10*scale);c.lineTo(7*scale,8*scale);c.lineTo(0,4*scale);c.lineTo(-7*scale,8*scale);c.closePath();
      c.fillStyle='#fff9eb';c.fill();c.strokeStyle='#17242b';c.lineWidth=2*scale;c.stroke();c.restore();
      c.fillStyle='#efc47d';c.font=`bold ${18*scale}px sans-serif`;c.fillText('N',size-27*scale,26*scale);
  }
  return {update};
}

function createNeighborhoodRadar(B,surfaces,data) {
  const rear=rearLayout(data);
  const [minX,minZ,maxX,maxZ]=data.bounds;
  const span=Math.max(maxX-minX,maxZ-minZ), size=1536;
  const ox=(minX+maxX-span)/2, oz=(minZ+maxZ-span)/2;
  const project=(x,z)=>[(x-ox)/span*size,(z-oz)/span*size];
  const base=document.createElement('canvas');base.width=base.height=size;
  const c=base.getContext('2d');c.fillStyle='#263831';c.fillRect(0,0,size,size);
  const colors={land:'#354d3b',green:'#4c6749',water:'#406b7b',school:'#5e6853',rail:'#3e484c',paving:'#6a7065',road:'#526067',walkway:'#8a978d',commercial:'#cbb18b',building:'#b7b3a2',apartment:'#c1c3b3'};
  colors.footbridge='#decda5';
  colors.siteWalk='#aca797';
  colors.bicycleShelter='#509379';
  colors.entryPad='#c2bfb8';
  colors.crosswalk='#e9e7d9';
  Object.assign(colors,{trafficPaint:'#e3b448',openRoof:'#819da1',vent:'#879391',allotment:'#8c7753'});
  Object.assign(colors,{sharedDrive:'#646464',serviceLane:'#746e67',steps:'#decda5',ramp:'#b99e74',planting:'#47714b'});
  const tracks=data.features.filter(f=>f.kind==='railTrack'||f.kind==='railBarrier');
  const rearFence=data.features.find(f=>f.id==='shinyeong/service-lane')?.railing;
  const slots=parkingBays(data.features.find(f=>f.id==='114/shared-drive'));
  const order=Object.keys(colors);
  // The NGII polygons extend under the preserved GLB. Use the exact clipped
  // ground triangles here, then composite the landmark's actual street.
  const groundKinds=new Set(['road','walkway','siteWalk','entryPad','sharedDrive','serviceLane','steps','ramp','footbridge']);
  const mapped=order.flatMap(kind=>groundKinds.has(kind)?
    data.chunks.filter(c=>c.kind===kind):data.features.filter(f=>f.kind===kind));
  const street=surfaces.filter(m=>!m.name.startsWith('Shinyeong'));
  function drawAreas(ctx,at) {
    for(const f of mapped) {
      ctx.fillStyle=colors[f.kind];ctx.beginPath();
      if(f.positions){
        const p=f.positions;
        for(let i=0;i<p.length;i+=9){
          ctx.moveTo(...at(p[i],p[i+2]));
          ctx.lineTo(...at(p[i+3],p[i+5]));
          ctx.lineTo(...at(p[i+6],p[i+8]));
          ctx.closePath();
        }
        ctx.fill();
      }else{
        for(const ring of f.rings) {ring.forEach(([x,z],i)=>{const p=at(x,z);i?ctx.lineTo(...p):ctx.moveTo(...p);});ctx.closePath();}ctx.fill('evenodd');
      }
      if(f.kind==='walkway' && f===lastSidewalk)drawSurfaces(B,ctx,street,at,'#efc47d');
    }
    if(rearFence){
      ctx.strokeStyle='#193e35';ctx.lineWidth=1;
      ctx.beginPath();
      rearFence.forEach(([x,z],i)=>i?ctx.lineTo(...at(x,z)):ctx.moveTo(...at(x,z)));
      ctx.stroke();
    }
    for(const f of tracks){
      ctx.lineWidth=f.kind==='railBarrier'?1.5:.7;
      ctx.strokeStyle=f.kind==='railBarrier'?'#ccae8d':f.role==='yard'?'#687579':'#a6a6a3';
      ctx.beginPath();
      for(const line of f.lines)line.forEach(([x,z],i)=>i?ctx.lineTo(...at(x,z)):ctx.moveTo(...at(x,z)));
      ctx.stroke();
    }
    function mark(rect,color){
      ctx.fillStyle=color;
      ctx.beginPath();
      bayOutline(rect).forEach(([x,z],i)=>i?ctx.lineTo(...at(x,z)):ctx.moveTo(...at(x,z)));
      ctx.closePath();ctx.fill();
    }
    for(const bay of slots){
      mark(bay,bay.transfer?'#3273bd':'#75777b');
      if(bay.transfer){
        mark(transferStrip(bay),'#91c6ff');
        ctx.strokeStyle='#f3f5ff';ctx.lineWidth=.8;ctx.stroke();
      }
      const car=vehicles[bay.model];
      if(car)mark({...parkingPose(bay),width:car.width,depth:car.length},'#c2c8c8');
    }
  }
  const lastSidewalk=mapped.findLast(f=>f.kind==='walkway');
  drawAreas(c,project);
  c.strokeStyle='#e3c78c90';c.lineWidth=1.3;c.setLineDash([4,4]);
  for(const {kind,points,tags} of data.paths) {
    if(kind!=='path' || tags?.foot==='no' || ['private','no'].includes(tags?.access))continue;
    if(tags?.highway==='cycleway' && !['yes','designated'].includes(tags.foot))continue;
    c.beginPath();
    points.forEach(([x,z],i)=>i?c.lineTo(...project(x,z)):c.moveTo(...project(x,z)));
    c.stroke();
  }
  c.setLineDash([]);c.strokeStyle='#efc47d99';c.lineWidth=2;c.beginPath();data.boundary.forEach(([x,z],i)=>i?c.lineTo(...project(x,z)):c.moveTo(...project(x,z)));c.closePath();c.stroke();
  drawCourt(c,project,rear);
  drawSurfaces(B,c,surfaces.filter(m=>m.name.startsWith('Shinyeong')),project,'#efc47d');
  const commercialLabels = data.features.filter(f => f.kind === 'commercial' && f.name).map(f => {
    const ring=f.rings[0].slice(0,-1);
    const center=[0,1].map(axis => ring.reduce((sum,p)=>sum+p[axis],0)/ring.length);
    return {...f,center};
  });
  const mini=document.querySelector('#minimap'),large=document.querySelector('#large-map');
  // Turning in place changes only the player's arrow. Cache the crop, pins and labels.
  const layer=document.createElement('canvas');
  layer.width=mini.width;layer.height=mini.height;
  let lastX, lastZ, center, lastLeg;
  function drawBase(canvas,position,local,trip) {
    const ctx=canvas.getContext('2d'),w=canvas.width;
    const spanM = trip ? 96 : 180;
    const crop=local ? spanM/span*size:size;
    const p=project(position.x,position.z),left=local?p[0]-crop/2:0,top=local?p[1]-crop/2:0;
    ctx.fillStyle='#18262e';ctx.fillRect(0,0,w,w);
    let at=(x,z)=>{const q=project(x,z);return [(q[0]-left)/crop*w,(q[1]-top)/crop*w];};
    if (trip && !local) {
      // Fit the full trip and any detour. Draw vectors only when opening M.
      const xs=trip.points.map(v=>v[0]),zs=trip.points.map(v=>v[2]);
      // A preview can start far away. Keep the selected route readable.
      if(!trip.name){xs.push(position.x);zs.push(position.z);}
      const minX=Math.min(...xs),minZ=Math.min(...zs);
      const dx=Math.max(...xs)-minX,dz=Math.max(...zs)-minZ;
      const scale=(w-70)/(Math.max(dx,dz)+26);
      at=(x,z)=>[w/2+(x-minX-dx/2)*scale,w/2+(z-minZ-dz/2)*scale];
      drawAreas(ctx,at);
      drawCourt(ctx,at,rear);
      drawSurfaces(B,ctx,surfaces.filter(m=>m.name.startsWith('Shinyeong')),at,'#efc47d');
    } else ctx.drawImage(base,left,top,crop,crop,0,0,w,w);
    for(const f of commercialLabels) {
      const surveyed=f.source?.layer==='N1A_B0010000';
      if(local!==surveyed || (!local&&!trip)) continue;
      const [x,z]=f.center, p=at(x,z);
      if(p[0]<0 || p[1]<0 || p[0]>w || p[1]>w) continue;
      ctx.font='12px sans-serif';ctx.fillStyle='#f1d7aa';ctx.strokeStyle='#18262e';ctx.lineWidth=3;
      const label=surveyed?f.name.replace(' 입점 건물','').replace('구일쇼핑 · ',''):f.name;
      ctx.strokeText(label,p[0]+4,p[1]);ctx.fillText(label,p[0]+4,p[1]);
    }
    if (trip) {
      const path = trip.points.map(([x,,z])=>at(x,z));
      ctx.save();
      ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();
      for (const v of path) ctx.lineTo(...v);
      ctx.strokeStyle='#102b32';ctx.lineWidth=local?8:12;ctx.stroke();
      ctx.setLineDash(local?[6,6]:[12,10]);ctx.strokeStyle='#97ffdc';ctx.lineWidth=local?4:6;ctx.stroke();
      ctx.setLineDash([]);
      if (!local) {
        const [x,y]=trip.returning?path[0]:path.at(-1);
        ctx.font='bold 24px sans-serif';ctx.lineWidth=5;
        ctx.strokeStyle='#132b30';ctx.fillStyle='#97ffdc';
        const label=trip.name??SHOP.name;
        ctx.textAlign=x>w*.5?'right':'left';
        const tx=x+(x>w*.5?-20:20),ty=Math.max(28,Math.min(w-24,y+(y<60?42:-30)));
        ctx.strokeText(label,tx,ty);ctx.fillText(label,tx,ty);
      }
      if(trip.name){
        if(!local){
          const [x,y]=path[0];
          ctx.fillStyle='#faf5d3';ctx.textAlign=x>w/2?'right':'left';
          const tx=x+(x>w/2?-18:18),ty=y>w-72?y-19:y+36;
          ctx.strokeText('출발',tx,ty);ctx.fillText('출발',tx,ty);
        }
        for(const [i,color] of [[0,'#faf5d3'],[path.length-1,'#97ffdc']]){
          ctx.fillStyle=color;ctx.beginPath();ctx.arc(...path[i],local?7:10,0,Math.PI*2);ctx.fill();ctx.stroke();
        }
      }
      // Offset badges below the post so the player arrow cannot cover the number.
      const r=local?16:24;
      ctx.textAlign='center';ctx.textBaseline='middle';
      for (const {position:[px,,pz],number,label,color} of trip.posts) {
        const [x,y]=at(px,pz), cy=y+r+13;
        ctx.fillStyle=color;ctx.strokeStyle='#132b30';ctx.lineWidth=3;
        ctx.fillRect(x-2,y,4,cy-y);
        ctx.beginPath();ctx.arc(x,cy,r,0,Math.PI*2);ctx.fill();ctx.stroke();
        ctx.fillStyle='#132b30';ctx.font='900 '+(local?24:36)+'px Arial';
        ctx.fillText(number,x,cy+1);
        if (!local) {
          ctx.font='bold 23px sans-serif';ctx.lineWidth=6;ctx.fillStyle=color;
          ctx.strokeText(label,x,cy+r+20);ctx.fillText(label,x,cy+r+20);
        }
      }
      ctx.restore();
    } else {
      const occupied=[];
      for(const node of data.nodes) {
        const [x,y]=at(node.position[0],node.position[2]);ctx.fillStyle='#efc47d';ctx.beginPath();ctx.arc(x,y,local?4:5,0,Math.PI*2);ctx.fill();
        if(local)continue;
        const label=node.id==='apartment114'?'단지 남쪽 보도':node.name;
        ctx.font='bold 18px sans-serif';ctx.fillStyle='#ffffff';ctx.strokeStyle='#162b2e';ctx.lineWidth=4;
        const size=ctx.measureText(label).width;
        const tx=Math.max(4,Math.min(w-size-4,x+11));
        let ty=y-8;
        for(const off of [-8,21,-36,48,-62,75]){
          const v=y+off;
          if(v<22||v>w-20||occupied.some(b=>Math.abs(v-b.y)<23&&tx<b.x2&&tx+size>b.x1))continue;
          ty=v;break;
        }
        occupied.push({x1:tx-4,x2:tx+size+4,y:ty});
        ctx.strokeText(label,tx,ty);ctx.fillText(label,tx,ty);
      }
    }
    const shop=at(SHOP.entrance[0],SHOP.entrance[2]);ctx.fillStyle='#efc47d';ctx.beginPath();ctx.arc(...shop,local?7:5,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#efc47d';ctx.font=`bold ${local?18:20}px sans-serif`;ctx.fillText('N',w-25,25);
    ctx.font=`${local?16:14}px sans-serif`;ctx.fillStyle='#fff9eb';ctx.fillText(local?`${spanM}m 주변`:'OSM · NGII / 잠정 경계',10,w-10);
    return at(position.x,position.z);
  }
  return {update(position,forward,errand){
    const trip=errand?.done?null:errand;
    const local=!document.querySelector('#pause-menu').open;
    const ctx=(local?mini:large).getContext('2d'),r=local?10:8;
    if(local){
      if(position.x!==lastX || position.z!==lastZ || trip?.points!==lastLeg){
        center=drawBase(layer,position,true,trip);
        lastLeg=trip?.points;
        lastX=position.x; lastZ=position.z;
      }
      ctx.drawImage(layer,0,0);
    }
    const player=local?center:drawBase(large,position,false,trip);
    ctx.save();ctx.translate(...player);ctx.rotate(Math.atan2(forward.x,-forward.z));ctx.beginPath();ctx.moveTo(0,-r);ctx.lineTo(r*.7,r*.8);ctx.lineTo(0,r*.4);ctx.lineTo(-r*.7,r*.8);ctx.closePath();ctx.fillStyle='#fff9eb';ctx.fill();ctx.strokeStyle='#17242b';ctx.lineWidth=2;ctx.stroke();ctx.restore();
  }};
}
