import {court, rails} from './rear-parking.js';
import { SHOP } from './experience.js';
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
    ctx.fillStyle=mesh.name.startsWith('Shinyeong')?landmarkColor:mesh.name.includes('Walkway')?'#70827f':'#354852';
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

function drawCourt(ctx,project) {
  const {west,east,north,south}=court;
  const [x,z]=project(west,north),[X,Z]=project(east,south);
  const w=X-x;
  ctx.save();
  ctx.fillStyle='#425b66';ctx.fillRect(x,z,w,Z-z);
  ctx.strokeStyle='#afc9ca';ctx.lineWidth=Math.max(1,w*.024);
  ctx.beginPath();
  for(const [a,b,c,d] of rails) {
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
  const canvases=[document.querySelector('#minimap'),document.querySelector('#large-map')];
  function update(position, forward) {
    for(const canvas of canvases) {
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
  }
  return {update};
}

function createNeighborhoodRadar(B,surfaces,data) {
  const [minX,minZ,maxX,maxZ]=data.bounds;
  const span=Math.max(maxX-minX,maxZ-minZ), size=1536;
  const ox=(minX+maxX-span)/2, oz=(minZ+maxZ-span)/2;
  const project=(x,z)=>[(x-ox)/span*size,(z-oz)/span*size];
  const base=document.createElement('canvas');base.width=base.height=size;
  const c=base.getContext('2d');c.fillStyle='#263831';c.fillRect(0,0,size,size);
  const colors={land:'#354d3b',green:'#4c6749',water:'#406b7b',school:'#5e6853',rail:'#3e484c',paving:'#6a7065',road:'#526067',walkway:'#8a978d',commercial:'#cbb18b',building:'#b7b3a2',apartment:'#c1c3b3'};
  const order=Object.keys(colors);
  for(const kind of order) for(const f of data.features.filter(f=>f.kind===kind)) {
    c.fillStyle=colors[kind];c.beginPath();
    for(const ring of f.rings) {ring.forEach(([x,z],i)=>{const p=project(x,z);i?c.lineTo(...p):c.moveTo(...p);});c.closePath();}c.fill('evenodd');
  }
  c.strokeStyle='#e3c78c90';c.lineWidth=1.3;c.setLineDash([4,4]);
  for(const path of data.paths.filter(p=>p.kind==='path')) {c.beginPath();path.points.forEach(([x,z],i)=>i?c.lineTo(...project(x,z)):c.moveTo(...project(x,z)));c.stroke();}
  c.setLineDash([]);c.strokeStyle='#efc47d99';c.lineWidth=2;c.beginPath();data.boundary.forEach(([x,z],i)=>i?c.lineTo(...project(x,z)):c.moveTo(...project(x,z)));c.closePath();c.stroke();
  drawCourt(c,project);
  drawSurfaces(B,c,surfaces.filter(m=>m.name.startsWith('Shinyeong')),project,'#efc47d');
  const commercialLabels = data.features.filter(f => f.kind === 'commercial' && f.name).map(f => {
    const ring=f.rings[0].slice(0,-1);
    const center=[0,1].map(axis => ring.reduce((sum,p)=>sum+p[axis],0)/ring.length);
    return {...f,center};
  });
  const mini=document.querySelector('#minimap'),large=document.querySelector('#large-map');
  function draw(canvas,position,forward,local) {
    const ctx=canvas.getContext('2d'),w=canvas.width;
    const crop=local?180/span*size:size;
    const p=project(position.x,position.z),left=local?p[0]-crop/2:0,top=local?p[1]-crop/2:0;
    ctx.fillStyle='#18262e';ctx.fillRect(0,0,w,w);ctx.drawImage(base,left,top,crop,crop,0,0,w,w);
    const at=(x,z)=>{const q=project(x,z);return [(q[0]-left)/crop*w,(q[1]-top)/crop*w];};
    for(const f of commercialLabels) {
      const surveyed=f.source?.layer==='N1A_B0010000';
      if(local!==surveyed) continue;
      const [x,z]=f.center, p=at(x,z);
      if(p[0]<0 || p[1]<0 || p[0]>w || p[1]>w) continue;
      ctx.font='12px sans-serif';ctx.fillStyle='#f1d7aa';ctx.strokeStyle='#18262e';ctx.lineWidth=3;
      const label=surveyed?f.name.replace(' 입점 건물','').replace('구일쇼핑 · ',''):f.name;
      ctx.strokeText(label,p[0]+4,p[1]);ctx.fillText(label,p[0]+4,p[1]);
    }
    for(const node of data.nodes) {
      const [x,y]=at(node.position[0],node.position[2]);ctx.fillStyle='#efc47d';ctx.beginPath();ctx.arc(x,y,local?4:5,0,Math.PI*2);ctx.fill();
      if(!local){ctx.font='15px sans-serif';ctx.fillStyle='#ffffff';ctx.fillText(node.name,x+9,y-7);}
    }
    const shop=at(SHOP.entrance[0],SHOP.entrance[2]);ctx.fillStyle='#efc47d';ctx.beginPath();ctx.arc(...shop,local?7:5,0,Math.PI*2);ctx.fill();
    const player=at(position.x,position.z),r=local?10:8;
    ctx.save();ctx.translate(...player);ctx.rotate(Math.atan2(forward.x,-forward.z));ctx.beginPath();ctx.moveTo(0,-r);ctx.lineTo(r*.7,r*.8);ctx.lineTo(0,r*.4);ctx.lineTo(-r*.7,r*.8);ctx.closePath();ctx.fillStyle='#fff9eb';ctx.fill();ctx.strokeStyle='#17242b';ctx.lineWidth=2;ctx.stroke();ctx.restore();
    ctx.fillStyle='#efc47d';ctx.font=`bold ${local?18:20}px sans-serif`;ctx.fillText('N',w-25,25);
    ctx.font=`${local?16:14}px sans-serif`;ctx.fillStyle='#fff9eb';ctx.fillText(local?'180m 주변':'OSM · NGII / 잠정 경계',10,w-10);
  }
  return {update(position,forward){if (document.querySelector('#pause-menu').open) draw(large,position,forward,false);
    else draw(mini,position,forward,true);}};
}
