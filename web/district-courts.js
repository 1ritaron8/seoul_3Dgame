import {seeded,batch} from './street-kit.js';
import {car,paintUV} from './vehicles.js';
import {lotVehicles} from './district-lots.js';
import {plantInstances} from './street-green.js';

// The service lines locate a parking aisle, not a surveyed row of bays.
// Keep this visual layer on an existing compound, separate from street
// geometry, route finding, the parking inventory and all collision sets.
function loop(points,pad=0,open=false){
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
  for(const [x,z] of points){
    x0=Math.min(x,x0);x1=Math.max(x,x1);z0=Math.min(z,z0);z1=Math.max(z,z1);
  }
  return {points,open,pad,x0:x0-pad,x1:x1+pad,z0:z0-pad,z1:z1+pad};
}

// Signed clearance checks for points, open polylines and closed parcels.
// Test a radius covering the car, its contact shade and both painted corners.
function overlap(shape,x,z,radius){
  const {points,open,pad,x0,x1,z0,z1}=shape;
  if(x<x0-radius||x>x1+radius||z<z0-radius||z>z1+radius)return false;
  const d=(pad+radius)**2;
  let inside=false;
  for(let i=open?1:0,j=open?0:points.length-1;i<points.length;j=i++){
    const [a,b]=points[j],[u,v]=points[i];
    const dx=u-a,dz=v-b;
    if(!open&&(b>z)!==(v>z)&&x<a+(z-b)*dx/dz)inside=!inside;
    if(z<Math.min(b,v)-Math.abs(radius)-pad||z>Math.max(b,v)+Math.abs(radius)+pad)continue;
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
    if((x-a-t*dx)**2+(z-b-t*dz)**2<=d)return radius>=0;
  }
  return inside;
}

const bayWidth=2.61;
const paints={
  sedan:[0xdedddb,0x273443,0x8c9996],
  crossover:[0xa7aaac,0xf1efea,0x493c38],
  suv:[0x47525a,0x24272c,0xf6f6f1],
};
export function courtRows(data){
  if(!data?.boundary?.length||!data.paths||!data.features||!data.chunks?.length||!data.guideEdges?.length)return [];
  const edge=loop(data.boundary),sites=[],blocked=[],aisles=[],rows=[];
  for(const f of data.features){
    const [ring,...holes]=f.rings??[];
    if(ring){
      if(f.kind==='land'||(f.kind==='paving'&&f.surfaceKind==='parking_surface'))
        sites.push({...loop(ring),id:f.id});
      else blocked.push(loop(ring));
      for(const hole of holes)blocked.push(loop(hole));
    }
    for(const line of f.lines??[])blocked.push(loop(line,2.4,true));
  }
  if(!sites.length)return rows;
  for(const p of data.paths){
    const lot=p.tags?.highway==='service'&&p.tags?.service==='parking_aisle';
    if(lot)aisles.push(p);
    if(p.points?.length>1)blocked.push(loop(p.points,lot?2.7:p.kind==='path'?1.4:3.3,true));
  }
  for(const p of data.guideEdges??[])blocked.push(loop(p.points.map(([x,,z])=>[x,z]),1.6,true));
  for(const {position:[x,,z]} of data.nodes??[])blocked.push(loop([[x,z]],3.4));
  for(const {x,z} of [...data.streetTrees?.points??[],...data.transitStops?.points??[]])
    blocked.push(loop([[x,z]],.9));
  const reserved=lotVehicles(data).map(({spec:[x,z]})=>[x,z]);
  const random=seeded(90971);
  for(const path of aisles.sort((a,b)=>a.id.localeCompare(b.id))){
    for(let i=1;i<path.points.length;i++){
      const [x0,z0]=path.points[i-1],[x1,z1]=path.points[i],angle=Math.atan2(z1-z0,x1-x0);
      const c=Math.cos(angle),s=Math.sin(angle),len=Math.hypot(x1-x0,z1-z0);
      if(len<12)continue;
      const near=blocked.filter(f=>f.x1>=Math.min(x0,x1)-13&&f.x0<=Math.max(x0,x1)+13&&
        f.z1>=Math.min(z0,z1)-13&&f.z0<=Math.max(z0,z1)+13);
      for(const side of [-1,1]){
        const row=[];
        for(let t=5.7;t<len-5;t+=bayWidth){
          const x=x0+c*t-s*side*6.1,z=z0+s*t+c*side*6.1;
          if(x>-72&&x<62&&z>-62&&z<62)continue;
          const lot=sites.find(f=>overlap(f,x,z,-3.01));
          if(!lot||!overlap(edge,x,z,-3.01)||near.some(f=>overlap(f,x,z,3.01)))continue;
          if(reserved.some(([a,b])=>(a-x)**2+(b-z)**2<6.3**2))continue;
          if(row.length&&Math.hypot(x-row.at(-1).x,z-row.at(-1).z) < bayWidth-.001)continue;
          const model=['sedan','crossover','suv'][Math.floor(random()*3)];
          row.push({x,z,angle,side,lot:lot.id,source:path.id,model,
            paint:paints[model][Math.floor(random()*3)],reversed:random()<.19,occupied:random()<.76});
        }
        // A row is admitted only where there is room for a group.
        if(row.length<3)continue;
        for(const p of row)reserved.push([p.x,p.z]);
        rows.push(...row);
      }
    }
  }
  return rows;
}

export function planCourts(data){
  const rows=courtRows(data);
  data.detailBays=[...rows.map(p=>[p.x,p.z]),...lotVehicles(data).map(p=>p.spec.slice(0,2))];
  data.courtRows=rows;
}

// Group identical finishes instead of building a mesh (and 1000 faces)
// for every parked car. Reuse the existing frozen-instance frustum filter.
function cars(B,scene,rows,material){
  if(!scene.getEngine().getCaps().instancedArrays)return;
  const groups=new Map();
  for(const p of rows){
    if(!p.occupied)continue;
    const key=p.model+'/'+p.paint;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(p);
  }
  const cell=v=>Math.floor(v/48);
  for(const [key,group] of groups){
    const matrices=[],{paint,model}=group[0];
    group.sort((a,b)=>cell(a.x)-cell(b.x)||cell(a.z)-cell(b.z));
    const kit=batch(B,scene,'courtyard-cars/'+key,paintUV);
    car(kit,null,null,[0,0,0,paint,model,0],true);
    const mesh=kit.finish({material,receive:false});
    for(const p of group){
      const angle=p.angle+(p.reversed?-1:1)*p.side*Math.PI*.5;
      const c=Math.cos(angle),s=Math.sin(angle);
      matrices.push(c,0,s,0,0,1,0,0,-s,0,c,0,p.x,-.014,p.z,1);
    }
    const selectPlants=plantInstances(B,mesh,matrices,128,false,0);
    mesh.metadata={mapKind:'courtCars',illustrative:true,ground:false,selectPlants};
  }
}

export function dressCourts(B,scene,data,material){
  const rows=data?.courtRows??[];
  if(!rows.length)return [];
  cars(B,scene,rows,material);
  const groups=new Map();
  const paint=new B.StandardMaterial('court-markings',scene);
  paint.ambientTexture=scene.getMaterialByName('district-paving')?.ambientTexture??null;
  paint.specularColor=B.Color3.Black();
  paint.zOffsetUnits=-3;
  const [a,b,A,Z]=data.bounds;
  for(const p of rows){
    const key=Math.floor(p.x/96)+','+Math.floor(p.z/96);
    if(!groups.has(key))groups.set(key,batch(B,scene,'court-stripes/'+key));
    const kit=groups.get(key),s=Math.sin(p.angle),c=Math.cos(p.angle);
    const point=(t,d,h)=>[p.x+t*c-d*s,h,p.z+t*s+d*c];
    function strip(t,T,d,D,h,color){
      const corners=[point(t,d,h),point(t,D,h),point(T,D,h),point(T,d,h)];
      kit.quad(...corners,color,corners.flatMap(([x,,z])=>[x/5,z/5]));
    }
    const half=bayWidth/2;
    strip(-half,-half+.062,-2.53,2.53,-.011,0xf8f8ed);
    strip(half-.062,half,-2.53,2.53,-.011,0xf8f8ed);
    strip(-half+.062,half-.062,p.side*2.38,p.side*2.38+.115,-.011,0xf7f7eb);
    if(!p.occupied){
      for(const offset of [-.5,.5]){
        kit.box(...point(offset,p.side*1.95,.031),.61,.087,.14,0x343539,p.angle);
        kit.box(...point(offset,p.side*1.95,.077),.18,.018,.14,0xf9c553,p.angle);
      }
    }
  }
  return Array.from(groups.values(),kit=>{
    const mesh=kit.finish({material:paint,receive:false});
    mesh.metadata={mapKind:'courtStripe',illustrative:true,ground:false};
    const coords=mesh.getVerticesData(B.VertexBuffer.PositionKind),uv=new Float32Array(coords.length/3*2);
    for(let j=0,k=0;j<coords.length;j+=3){
      uv[k++]=(coords[j]-a)/(A-a);uv[k++]=1-(coords[j+2]-b)/(Z-b);
    }
    mesh.setVerticesData(B.VertexBuffer.UV2Kind,uv);
    return mesh;
  });
}
