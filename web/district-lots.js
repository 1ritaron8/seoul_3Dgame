import {batch,seeded} from './street-kit.js';
import {car,paintUV,vehicles} from './vehicles.js';

// The mapped polygons combine parking and access lanes. Vehicles illustrate
// scale only. No surveyed bay layout, capacity, occupancy or access is inferred.
const finishes={
  sports_ground:[1.16,.83,.63],
  school_courtyard:[1.08,1.05,1],
  parking_surface:[.71,.73,.76]
};
const colours=[0xe7e7e1,0x535b63,0xa2acb0,0x233544,0x444549,0xf0f0ed];

function contains(points,x,z){
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [a,b]=points[j],[u,v]=points[i];
    if((b>z)!==(v>z)&&x<a+(z-b)*(u-a)/(v-b))inside=!inside;
  }
  return inside;
}

function boundary(points,margin=0,closed=true){
  const X=points.map(p=>p[0]),Z=points.map(p=>p[1]);
  return {points,margin,closed,left:Math.min(...X)-margin,right:Math.max(...X)+margin,
    north:Math.min(...Z)-margin,south:Math.max(...Z)+margin};
}

// The body and its contact patch fit within a 3.3 m disc at every angle.
const radius=3.3;
function nearEdge({points,margin,closed},x,z){
  for(let i=closed?0:1;i<points.length;i++){
    const [a,b]=points[i?i-1:points.length-1],[u,v]=points[i];
    const dx=u-a,dz=v-b;
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
    if((x-a-t*dx)**2+(z-b-t*dz)**2<=(radius+margin)**2)return true;
  }
  return false;
}

function backing(data){
  const surfaces=[];
  for(const {kind,positions:p,solid,support} of data.chunks){
    if(kind!=='paving'||support||solid)continue;
    for(let i=0;i<p.length;i+=9){
      if(p[i+1]!==p[i+4]||p[i+1]!==p[i+7])continue;
      surfaces.push({y:p[i+1],points:[[p[i],p[i+2]],[p[i+3],p[i+5]],[p[i+6],p[i+8]]]});
    }
  }
  return surfaces;
}

export function lotVehicles(data){
  if(!data?.features||!data.chunks)return [];
  const lots=[],blocks=[],placed=[];
  for(const f of data.features){
    if(f.kind==='paving'&&f.surfaceKind==='parking_surface'&&f.walkable===false&&f.rings?.length===1){
      lots.push({id:f.id,...boundary(f.rings[0])});
    }else if(f.kind!=='land'&&f.rings?.length)blocks.push(boundary(f.rings[0]));
    for(const line of f.lines??[])blocks.push(boundary(line,2,false));
  }
  if(!lots.length)return [];
  for(const p of data.paths??[])blocks.push(boundary(p.points,Math.max(p.kind==='path'?2:3.6,Number(p.tags?.width)/2||0),false));
  for(const node of data.nodes??[])blocks.push(boundary([[node.position[0],node.position[2]]],3));
  const floor=backing(data),edge=data.boundary?.length?boundary(data.boundary):null;
  const random=seeded(20041);
  for(const lot of lots.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)){
    const nearby=blocks.concat(lots).filter(b=>b!==lot&&b.right>=lot.left&&b.left<=lot.right&&
      b.north<=lot.south&&b.south>=lot.north);
    const edges=lot.points.slice(1).map(([u,v],i)=>{
      const [x,z]=lot.points[i];
      return {x,z,angle:Math.atan2(v-z,u-x),len:Math.hypot(u-x,v-z)};
    }).sort((a,b)=>b.len-a.len);
    // Leave the centre open. Try the long edges only, with wide gaps and
    // a small rendering budget per polygon. Skip narrow or uncertain sites.
    let count=0;
    for(const {x:a,z:b,angle,len} of edges.slice(0,2)){
      if(len<18)continue;
      const c=Math.cos(angle),s=Math.sin(angle);
      for(let t=7+random()*4;t<len-5&&count<4;t+=8+random()*3){
        for(const offset of [4,-4,5.5,-5.5]){
          const x=a+t*c-offset*s,z=b+t*s+offset*c;
          if(!contains(lot.points,x,z)||nearEdge(lot,x,z))continue;
          if(edge&&(!contains(edge.points,x,z)||nearEdge(edge,x,z)))continue;
          if(placed.some(p=>(p.spec[0]-x)**2+(p.spec[1]-z)**2<7**2))continue;
          if(nearby.some(o=>x>=o.left-radius&&x<=o.right+radius&&z>=o.north-radius&&z<=o.south+radius&&
            ((o.closed&&contains(o.points,x,z))||nearEdge(o,x,z))))continue;
          const base=floor.find(f=>contains(f.points,x,z));
          if(!base)continue;
          const yaw=angle+Math.PI*(random()<.5?.5:-.5);
          const model=['sedan','suv','crossover'][Math.floor(random()*3)];
          const colour=colours[Math.floor(random()*colours.length)];
          const spec=[x,z,yaw,colour,model,base.y];
          if(!patch(spec).every(([X,,Z])=>floor.some(f=>f.y===base.y&&contains(f.points,X,Z))))continue;
          placed.push({lot:lot.id,spec});count++;
          break;
        }
      }
    }
  }
  return placed;
}

function patch([x,z,yaw,,name,y]){
  const {width,length}=vehicles[name];
  const a=length/2+.46,b=width/2+.49,c=Math.cos(yaw),s=Math.sin(yaw);
  return [[-a,-b],[-a,b],[a,b],[a,-b]].map(([u,v])=>[x+u*c-v*s,y+.014,z+u*s+v*c]);
}

export function dressLots(B,scene,data,material,shadow){
  const surfaces=data?.features?.filter(f=>f.kind==='paving'&&finishes[f.surfaceKind]);
  if(!surfaces?.length)return [];
  // Each rendered triangle owns its vertices. Keep the original positions,
  // UVs, light mask, support flag and distance culling of the terrain.
  for(const mesh of scene.meshes){
    if(mesh.metadata?.mapKind!=='paving')continue;
    const p=mesh.getVerticesData(B.VertexBuffer.PositionKind);
    const colors=new Float32Array(p.length/3*4).fill(1);
    for(let i=0;i<p.length;i+=9){
      const x=(p[i]+p[i+3]+p[i+6])/3,z=(p[i+2]+p[i+5]+p[i+8])/3;
      const f=surfaces.find(f=>contains(f.rings[0],x,z));
      if(f)for(let j=0;j<3;j++)colors.set(finishes[f.surfaceKind],(i/3+j)*4);
    }
    mesh.setVerticesData(B.VertexBuffer.ColorKind,colors);
  }
  if(!material||!shadow)return [];
  const meshes=[],groups=new Map();
  for(const {lot,spec} of lotVehicles(data)){
    if(!groups.has(lot))groups.set(lot,[]);
    groups.get(lot).push(spec);
  }
  for(const [id,specs] of groups){
    const cars=batch(B,scene,'lot-cars/'+id,paintUV),shade=batch(B,scene,'lot-shade/'+id);
    for(const spec of specs){
      car(cars,null,null,spec,true);
      shade.quad(...patch(spec),0xffffff);
    }
    for(const mesh of [cars.finish({material,receive:false}),shade.finish({material:shadow,receive:false})]){
      mesh.metadata={lot:id,ground:false,illustrative:true};
      meshes.push(mesh);
    }
  }
  return meshes;
}
