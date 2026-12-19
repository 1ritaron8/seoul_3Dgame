import {batch} from './street-kit.js';

// NGII (2025) polygons provide the ground. OSM ground-level ways supply only
// orientation. Colour, lane division, stop bars and fittings are scenery,
// never evidence of traffic rules, a real lamp, access or a new crossing.
const cell=32, margin=9;
const key=(x,z)=>Math.floor(x/cell)*4096+Math.floor(z/cell);
function index(){
  const cells=new Map(),empty=[];
  function add(item,x,z,X,Z){
    for(let i=Math.floor((x-margin)/cell);i<=Math.floor((X+margin)/cell);i++)
      for(let j=Math.floor((z-margin)/cell);j<=Math.floor((Z+margin)/cell);j++){
        const k=i*4096+j;
        if(!cells.has(k))cells.set(k,[]);
        cells.get(k).push(item);
      }
  }
  return {add,at:(x,z)=>cells.get(key(x,z))??empty};
}
function polygon(layer,ring,feature){
  const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
  const x=Math.min(...xs),z=Math.min(...zs),X=Math.max(...xs),Z=Math.max(...zs);
  const item={x,z,X,Z,ring,feature};
  layer?.add(item,x,z,X,Z);
  return item;
}
function inside(s,x,z){
  if(x<s.x||z<s.z||x>s.X||z>s.Z)return false;
  const r=s.ring;
  let ok=false;
  for(let i=0,j=r.length-1;i<r.length;j=i++){
    const a=r[i],b=r[j];
    if((a[1]>z)!==(b[1]>z)&&x<a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]))ok=!ok;
  }
  return ok;
}

// A part is a rectangle in a tangent (u,v) / left-normal (-v,u) frame.
// Test its full perimeter. Checking just the corners misses concave islands.
function edgesTouch(s,p,pad){
  const {x,z,u,v}=p,a=p.length/2+pad,b=p.width/2+pad;
  if(s.x>x+a+b||s.X<x-a-b||s.z>z+a+b||s.Z<z-a-b)return false;
  const r=s.ring;
  let dx=r.at(-1)[0]-x,dz=r.at(-1)[1]-z,U=u*dx+v*dz,V=-v*dx+u*dz;
  for(let i=0;i<r.length;i++){
    dx=r[i][0]-x;dz=r[i][1]-z;
    const A=dx*u+dz*v,B=-dx*v+dz*u;
    if(Math.min(U,A)<=a&&Math.max(U,A)>=-a&&Math.min(V,B)<=b&&Math.max(V,B)>=-b&&
       Math.abs(U*B-V*A)<=a*Math.abs(B-V)+b*Math.abs(A-U)+1e-8)return true;
    U=A;V=B;
  }
  return false;
}
const fits=(s,p,pad=.01)=>inside(s,p.x,p.z)&&!edgesTouch(s,p,pad);
const touches=(s,p,pad=0)=>inside(s,p.x,p.z)||edgesTouch(s,p,pad);
function axis([x,z],[X,Z]){
  const length=Math.hypot(X-x,Z-z);
  if(length<.01)return null;
  return {x,z,u:(X-x)/length,v:(Z-z)/length,length};
}
function offset(a,t,d){
  return [a.x+t*a.u-d*a.v,a.z+t*a.v+d*a.u];
}
function part(kind,id,a,t,d,length,width){
  const [x,z]=offset(a,t,d);
  return {kind,id,x,z,u:a.u,v:a.v,length,width};
}
function distance(a,x,z){
  const dx=x-a.x,dz=z-a.z,t=Math.max(0,Math.min(a.length,dx*a.u+dz*a.v));
  return Math.hypot(dx-a.u*t,dz-a.v*t);
}
function line(layer,points,info){
  for(let i=1;i<points.length;i++){
    const s=axis(points[i-1],points[i]);
    if(!s)continue;
    const [x,z]=points[i-1],[X,Z]=points[i];
    layer.add(Object.assign(s,info),Math.min(x,X),Math.min(z,Z),Math.max(x,X),Math.max(z,Z));
  }
}
const noDress=new Set(['apartment','commercial','school','building','serviceLane','sharedDrive',
  'entryPad','ramp','steps','planting','footbridge','rail','water','vent','openRoof','bicycleShelter']);

export function roadsideLayout(data){
  if(!data?.boundary?.length||!data.guideEdges?.length||!data.features?.length||!data.paths?.length)return [];
  const boundary=polygon(null,data.boundary);
  const roads=index(),walks=index(),keep=index(),crossings=index(),axes=index(),buffers=index();
  const paths=[],curbs=[],zebras=[],parts=[];
  // Leave the landmark and apartment hand-dressed, including both approaches.
  polygon(keep,[[-66,-56],[-66,78],[61,78],[61,-56]]);
  for(const f of data.features){
    const r=f.rings?.[0];
    if(r){
      if(f.kind==='road'&&f.surfaceKind==='road_corridor'&&f.height===0)polygon(roads,r,f);
      else if(f.kind==='walkway'||f.kind==='siteWalk'){
        const shape=polygon(walks,r,f);
        if(f.height===.12&&(f.kind==='walkway'||f.id==='anyang/park-walk'))curbs.push(shape);
      }else if(f.kind==='crosswalk'||f.kind==='trafficPaint'){
        polygon(crossings,r,f);
        if(f.kind==='crosswalk')zebras.push(f);
      }else if(noDress.has(f.kind))polygon(keep,r,f);
    }
    for(const points of f.lines??[])line(buffers,points,{radius:2});
  }
  for(const edge of data.guideEdges)line(buffers,edge.points.map(([x,,z])=>[x,z]),{radius:1.2});
  function reserve(x,z,radius){
    buffers.add({x,z,u:0,v:0,length:0,radius},x,z,x,z);
  }
  for(const n of data.nodes??[])reserve(n.position[0],n.position[2],1.8);
  for(const t of data.streetTrees?.points??[])reserve(t.x,t.z,2.7);
  for(const t of data.transitStops?.points??[])reserve(t.x,t.z,4);
  for(const path of data.paths){
    const h=path.tags?.highway;
    if(path.tags?.tunnel||path.tags?.bridge||Number(path.tags?.layer))continue;
    if(path.kind!=='road'||h==='service'){
      line(buffers,path.points,{radius:h==='service'?2.8:1});
    }else if(['primary','secondary','tertiary','residential','secondary_link','primary_link','tertiary_link'].includes(h)){
      paths.push(path);
      line(axes,path.points,{id:path.id,highway:h});
    }
  }
  function clear(p,bar=.45){
    return fits(boundary,p,.06)&&!keep.at(p.x,p.z).some(s=>touches(s,p,.12))&&
      !crossings.at(p.x,p.z).some(s=>touches(s,p,bar));
  }
  function asphalt(p,pad=.06){
    return roads.at(p.x,p.z).some(s=>fits(s,p,pad))&&!walks.at(p.x,p.z).some(s=>touches(s,p,pad));
  }
  function asphaltAt(x,z){
    return roads.at(x,z).some(s=>inside(s,x,z))&&!walks.at(x,z).some(s=>inside(s,x,z));
  }
  function junction(p){
    return axes.at(p.x,p.z).some(s=>Math.abs(p.u*s.v-p.v*s.u)>.38&&distance(s,p.x,p.z)<5.5);
  }
  // Suppress overlaps where two way segments meet at a tight angle.
  const ink=index();
  function mark(p,bar){
    if(!asphalt(p)||!clear(p,bar))return;
    for(const s of ink.at(p.x,p.z)){
      if(Math.abs(p.x-s.x)>6||Math.abs(p.z-s.z)>6)continue;
      if(touches(s,p,.001))return;
    }
    const a=p.length/2,b=p.width/2;
    polygon(ink,[offset(p,-a,-b),offset(p,-a,b),offset(p,a,b),offset(p,a,-b)]);
    parts.push(p);
    return true;
  }
  // A single transverse bar on the approaching half of a ground street.
  // No arrows, signals or additional zebra stripes on unverified approaches.
  for(const f of zebras){
    const r=f.rings[0];
    if(r.length!==5)continue;
    const a=axis(r[0],r[1]),b=axis(r[1],r[2]);
    if(!a||!b)continue;
    const cross=a.length>b.length?a:b;
    if(cross.length<6.6)continue;
    const x=(r[0][0]+r[2][0])/2,z=(r[0][1]+r[2][1])/2;
    const street=axes.at(x,z).find(s=>['secondary','tertiary','residential'].includes(s.highway)&&
      distance(s,x,z)<2&&Math.abs(s.u*cross.u+s.v*cross.v)<.24);
    if(!street)continue;
    const mid={x,z,u:cross.u,v:cross.v};
    for(const side of [-1,1]){
      const width=Math.min(5.9,cross.length*.43);
      mark(part('stop',f.id,mid,side*(width/2+.32),side*(Math.min(a.length,b.length)/2+1.65),width,.32),.65);
    }
  }
  // Width checks run across the whole painted strip. Dual major roads and
  // ramps get white dashes only. Never project a tunnel onto surface asphalt.
  for(const path of paths){
    const split=path.tags.highway==='primary'||path.tags.highway.endsWith('_link');
    for(let i=1;i<path.points.length;i++){
      const s=axis(path.points[i-1],path.points[i]);
      if(!s||s.length<2)continue;
      const count=Math.ceil(s.length/4.1),step=s.length/count;
      for(let j=0;j<count;j++){
        const t=(j+.5)*step;
        const p=part(split?'dash':'centre',path.id,s,t,0,step-.006,.145);
        if(!asphaltAt(p.x,p.z)||junction(p))continue;
        if(!split||j%2===0){
          if(asphalt({...p,width:5.4}))mark(p,2.1);
        }
        if(j%2||path.tags.highway==='residential'||path.tags.highway.endsWith('_link'))continue;
        for(const side of [-1,1]){
          const stripe=part('dash',path.id,s,t,side*3.2,step-.05,.125);
          if(asphalt({...stripe,width:5.35}))mark(stripe,2.1);
        }
      }
    }
  }

  function fixture(shape,p,insideWidth){
    if(!fits(shape,p,.09)||!clear(p,2.45))return false;
    const [a,b]=offset(p,0,-insideWidth);
    if(!inside(shape,a,b))return false;
    const reach=p.length/2;
    for(const s of buffers.at(p.x,p.z)){
      if(distance(s,p.x,p.z)<s.radius+reach)return false;
    }
    return true;
  }
  const lamps=[],drains=[];
  for(const shape of curbs){
    const {ring:r,feature:f}=shape,park=f.id==='anyang/park-walk';
    // Point the local normal outward, independently of the ring's winding.
    let area=0;
    for(let i=1;i<r.length;i++)area+=r[i-1][0]*r[i][1]-r[i][0]*r[i-1][1];
    for(let i=1;i<r.length;i++){
      const s=area>0?axis(r[i],r[i-1]):axis(r[i-1],r[i]);
      if(!s||s.length<1.25)continue;
      const count=Math.ceil(s.length/5.3),step=s.length/count;
      for(let j=0;j<count;j++){
        const t=(j+.5)*step;
        const p=part('edge',f.id,s,t,.57,step-.014,.115);
        if(!park){
          if(!asphaltAt(p.x,p.z)||!asphaltAt(...offset(s,t,2.85))||junction(p))continue;
          if(!inside(shape,...offset(s,t,-.3)))continue;
          if(mark(p,1.5)){
            const gutter=part('gutter',f.id,s,t,.245,step-.02,.36);
            if(asphalt(gutter,.024)&&clear(gutter,1.25))parts.push(gutter);
          }
          if(step>2.2&&drains.every(a=>Math.hypot(a.x-p.x,a.z-p.z)>12)){
            if(mark(part('drain',f.id,s,t,.245,.72,.29),1.3))drains.push(p);
          }
        }
        if(step<2.7)continue;
        const pole=park?part('parkLight',f.id,s,t,-.26,.28,.28):part('lamp',f.id,s,t,-.44,.42,.42);
        if(!lamps.some(a=>Math.hypot(a.x-pole.x,a.z-pole.z)<(park?22:18))&&
           fixture(shape,pole,park?1.85:1.8)&&clear(part('arm',f.id,s,t,.57,.55,2.8),1)&&
           (park||asphaltAt(...offset(s,t,1.9)))){
          parts.push(pole);lamps.push(pole);reserve(pole.x,pole.z,.55);
        }else if(!park&&step>3.2&&s.length>10&&j%6!==5){
          const rail=part('rail',f.id,s,t,-.29,step-.18,.18);
          if(fixture(shape,rail,1.85)&&asphalt({...p,width:.35})&&asphaltAt(...offset(s,t,4.7))){
            parts.push(rail);
            reserve(rail.x,rail.z,rail.length/2);
          }
        }
      }
    }
  }
  // A flush cast-iron cover between paint strips. The original footprint
  // tests exclude even narrow islands, raised surfaces and zebra crossings.
  const covers=[];
  for(const p of [...parts]){
    if(p.kind!=='centre'&&p.kind!=='dash')continue;
    const cover=part('cover',p.id,p,0,1.41,.84,.84);
    if(junction(cover)||covers.some(q=>Math.hypot(q.x-cover.x,q.z-cover.z)<37))continue;
    if(mark(cover,3.8))covers.push(cover);
  }
  return parts;
}

// One horizontal face per stripe. Within each invisible footprint, keep
// the small relief layers separated without raising any collision surface.
function face(kit,p,t,d,y,length,width,color,light=1){
  const point=(a,b)=>{
    const [x,z]=offset(p,t+a*length/2,d+b*width/2);
    return [x,y,z];
  };
  kit.quad(point(-1,-1),point(-1,1),point(1,1),point(1,-1),color,undefined,light);
}
function drain(kit,p){
  face(kit,p,0,0,.008,.72,.29,0x777973);
  face(kit,p,0,0,.011,.66,.245,0x202a2d);
  for(let i=-4;i<=4;i++)face(kit,p,i*.07,0,.013,.033,.235,0x687072,[.8,1,1,.8]);
  face(kit,p,0,0,.015,.655,.018,0x818282);
}
function lamp(kit,p){
  const park=p.kind==='parkLight',h=park?3.8:7.25;
  const angle=Math.atan2(p.v,p.u),metal=0x56636a,cap=0x39494f;
  const point=(y,d=0)=>[p.x-d*p.v,y+.12,p.z+d*p.u];
  const base=park?.24:.35;
  face(kit,p,0,0,.124,p.width,p.width,0x595954);
  kit.box(p.x,.177,p.z,base,.113,base,cap,angle);
  kit.rod(point(.11),point(.68),park?.12:.151,metal,.115,8);
  kit.rod(point(.68),point(.73),.122,cap,.124,8);
  kit.rod(point(.73),point(h),.088,0x849194,.053,8);
  for(const y of [.85,1.04])kit.rod(point(y),point(y+.062),.09,0xd9b15a,.089,8);
  if(park){
    kit.rod(point(h-.18),point(h+.04),.07,cap,.23,8);
    kit.rod(point(h+.04),point(h+.33),.215,0xfff3d3,.24,8);
    kit.rod(point(h+.33),point(h+.42),.32,cap,.012,8);
    return;
  }
  const arm=[[h,0],[h+.23,.11],[h+.4,.34],[h+.53,.78],[h+.61,1.53]];
  for(let i=1;i<arm.length;i++)kit.rod(point(...arm[i-1]),point(...arm[i]),.057,metal,.057,6);
  kit.rod(point(h-.68),point(h+.48,.78),.029,metal,.029,5);
  const [x,y,z]=point(h+.62,1.86);
  kit.box(x,y,z,.356,.125,.8,cap,angle);
  kit.box(x,y+.075,z,.315,.04,.675,0x889499,angle);
  kit.box(x,y-.079,z,.266,.049,.652,0xf6f4e4,angle);
}
function rail(kit,p){
  const angle=Math.atan2(p.v,p.u),span=p.length-.1;
  for(let j=-1;j<=1;j++){
    const [x,z]=offset(p,j*span/2,0);
    kit.box(x,.598,z,.085,.956,.084,0x36494d,angle);
    kit.box(x,1.028,z,.093,.057,.095,j?0xe7dfbc:0xe9a337,angle);
  }
  for(const h of [.37,.69,1.11])kit.box(p.x,h,p.z,p.length,.063,.07,h>1?0x9ca8a9:0x677678,angle);
}
const paint={centre:0xf4b343,stop:0xf0ebd9,dash:0xe5e3d8,edge:0xcfcec4};
function manhole(kit,p){
  const at=(a,r,h)=>[p.x+r*Math.cos(a),h,p.z+r*Math.sin(a)];
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
    kit.quad(at(a,.328,.008),at(b,.328,.008),at(b,.406,.008),at(a,.406,.008),0x504c49);
    kit.quad(at(a,0,.01),at(b,0,.01),at(b,.318,.01),at(a,.318,.01),0x323538);
  }
  for(let j=-3;j<=3;j++)face(kit,p,0,.066*j,.014,.56-Math.abs(j)*.047,.022,0x727674);
}
export function dressRoadside(B,scene,data){
  const parts=data?.roadFurniture??roadsideLayout(data);
  if(!parts.length)return [];
  const material=new B.StandardMaterial('roadside-satin',scene);
  // At walking eye height the 10 mm paint separation projects to less
  // than a depth unit in the distance. Bias paint instead of lifting it.
  material.zOffsetUnits=-3;
  material.specularColor.set(.047,.051,.052);
  material.specularPower=23;
  const groups=new Map();
  function group(p){
    const key=Math.floor(p.x/128)+','+Math.floor(p.z/128);
    if(!groups.has(key))groups.set(key,batch(B,scene,'roadside/'+key));
    return groups.get(key);
  }
  for(const p of parts){
    const kit=group(p);
    if(p.kind==='cover')manhole(kit,p);
    else if(p.kind==='drain')drain(kit,p);
    else if(p.kind==='gutter')face(kit,p,0,0,.005,p.length,p.width,0x706e69,[.6,1,.91,.55]);
    else if(p.kind==='rail')rail(kit,p);
    else if(p.kind==='lamp'||p.kind==='parkLight')lamp(kit,p);
    else face(kit,p,0,0,.01,p.length,p.width,paint[p.kind],[.91,.98,.95,.90]);
  }
  // Sidewalk trees already pass a 28 cm radial clearance check. Fit a
  // flush circular grille entirely within that validated patch.
  for(const {x,y,z,ufid} of data.gardenPlants??[]){
    if(!ufid||y!==.12)continue;
    const kit=group({x,z});
    const point=(a,r,h)=>[x+r*Math.cos(a),y+h,z+r*Math.sin(a)];
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,b=(i+1)*Math.PI/8;
      const arc=(r,R,h,c)=>kit.quad(point(a,r,h),point(b,r,h),point(b,R,h),point(a,R,h),c);
      arc(.04,.243,.008,i%2?0x4b4940:0x282b28);
      arc(.243,.275,.008,0x747670);
    }
  }
  return Array.from(groups.values(),kit=>{
    const mesh=kit.finish({material,receive:false});
    mesh.checkCollisions=false;
    mesh.metadata={mapKind:'roadside',ground:false,finishStatus:'illustrative_not_surveyed'};
    return mesh;
  });
}
