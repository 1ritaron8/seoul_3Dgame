import {batch} from './street-kit.js';

// The 2026 OSM extract supplies horizontal geometry, layer order, and rail
// role. Keep the existing illustrative heights and 2.84 m track bed from
// tools/rail_geometry.py. No piers, new deck surfaces or inferred operations.
function section(id,a,b,y){
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  if(length<.01)return null;
  const u=(b[0]-a[0])/length,v=(b[1]-a[1])/length;
  return {id,x:(a[0]+b[0])/2,z:(a[1]+b[1])/2,u,v,length,y};
}
function point(s,t,d,h=0){
  return [s.x+s.u*t-s.v*d,s.y+h,s.z+s.v*t+s.u*d];
}
function within(r,x,z){
  let inside=false;
  for(let i=0,j=r.length-1;i<r.length;j=i++){
    const a=r[i],b=r[j];
    if((a[1]>z)!==(b[1]>z)&&x<a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]))inside=!inside;
  }
  return inside;
}
// Test a whole rectangle including narrow crossings and fence segments.
function intersects(s,line,width,pad=0){
  const half=s.length/2+pad;
  let u,v;
  for(const [x,z] of line){
    const a=(x-s.x)*s.u+(z-s.z)*s.v,b=(z-s.z)*s.u-(x-s.x)*s.v;
    if(Math.min(a,u)<=half&&Math.max(a,u)>=-half&&Math.min(b,v)<=width&&Math.max(b,v)>=-width&&
      Math.abs(a*v-b*u)<=half*Math.abs(b-v)+width*Math.abs(a-u)+1e-7)return true;
    u=a;v=b;
  }
  return false;
}
function around(s,ring,width,pad){
  return within(ring,s.x,s.z)&&!intersects(s,ring,width,pad);
}
const pitch=19.7;
const blocked=new Set(['road','walkway','crosswalk','siteWalk','ramp','steps','footbridge','water',
  'entryPad','serviceLane','sharedDrive','apartment','commercial','building','openRoof','vent','bicycleShelter']);
export function railLayout(data){
  if(!data?.boundary?.length||!data.features?.length)return [];
  const parts=[],yard=[],rails=[],obstacles=[],lines=[],boundary=data.boundary.slice();
  boundary.push(boundary[0]);
  const depot=data.features.find(f=>f.kind==='rail'&&f.railRole==='depot')?.rings[0];
  for(const e of data.guideEdges??[])lines.push(e.points.map(([x,,z])=>[x,z]));
  for(const f of data.features){
    if(f.kind==='railBarrier')lines.push(...f.lines);
    if((blocked.has(f.kind)||f.railRole==='control')&&f.rings?.length){
      const r=f.rings[0],xs=r.map(p=>p[0]),zs=r.map(p=>p[1]);
      obstacles.push({r:[...r,r[0]],x:Math.min(...xs),z:Math.min(...zs),X:Math.max(...xs),Z:Math.max(...zs)});
    }
    if(f.kind!=='railTrack'||f.walkable!==false)continue;
    rails.push(f);
    for(let j=0;j<f.lines.length;j++){
      const line=f.lines[j],heights=f.profileM?.[j];
      if(!heights||heights.length!==line.length)continue;
      for(let i=1;i<line.length;i++){
        const y=heights[i];
        if(!Number.isFinite(y)||y!==heights[i-1])continue;
        const s=section(f.id,line[i-1],line[i],y);
        if(!s)continue;
        if(f.bridge===true&&f.layer>0&&y>=5){
          const count=Math.ceil(s.length/14),length=s.length/count;
          for(let k=0;k<count;k++){
            const [x,,z]=point(s,(k+.5)*length-s.length/2,0);
            const bay={...s,kind:'girder',x,z,length};
            if(around(bay,boundary,2,.12))parts.push(bay);
          }
        }
        if(depot&&f.role==='yard'&&f.bridge===false&&f.layer===0&&y===.015&&
           f.gaugeM===1.435&&!f.crossings?.length&&s.length>pitch*3+8)yard.push(s);
      }
    }
  }
  // Give priority to visible western sidings. Never join separate line
  // fragments or span a switch, road, building, waterway or another rail.
  const parked=[];
  function clear(s,width,pad){
    if(!around(s,depot,width,pad)||!around(s,boundary,width,pad))return false;
    if(lines.some(l=>intersects(s,l,width,pad)))return false;
    if(rails.some(f=>f.id!==s.id&&f.lines.some(l=>intersects(s,l,width,pad))))return false;
    const rx=Math.abs(s.u)*(s.length/2+pad)+Math.abs(s.v)*width;
    const rz=Math.abs(s.v)*(s.length/2+pad)+Math.abs(s.u)*width;
    return !obstacles.some(o=>s.x+rx>=o.x&&s.x-rx<=o.X&&s.z+rz>=o.z&&s.z-rz<=o.Z&&
      (within(o.r,s.x,s.z)||intersects(s,o.r,width,pad)));
  }
  for(const s of yard.sort((a,b)=>a.x-b.x)){
    if(parked.length>=11)break;
    const cars=Math.min(5,Math.floor((s.length-8)/pitch)),length=cars*pitch;
    for(const shift of [0,-.42,.42]){
      const [x,,z]=point(s,shift*(s.length-length),0);
      const train={...s,kind:'train',x,z,cars,length};
      if(parked.some(a=>Math.hypot(a.x-x,a.z-z)<34||
         intersects(train,[[a.x-a.u*a.length/2,a.z-a.v*a.length/2],
           [a.x+a.u*a.length/2,a.z+a.v*a.length/2]],12,12)))continue;
      if(!clear(train,3.5,3.5))continue;
      parked.push(train);parts.push(train);
      // Two cantilever supports with a short wire run, only when clear of
      // adjacent sidings on the entire length. Do not extend into a turnout.
      for(const side of [-1,1]){
        const [mx,,mz]=point(train,0,side*2.42);
        if(clear({...train,x:mx,z:mz},2.06,2.5)){train.mastSide=side;break;}
      }
      break;
    }
  }
  return parts;
}

function girder(kit,s){
  const L=s.length,H=L/2;
  // Two-sided plate webs and flange faces keep the viaduct inexpensive
  // even when multiple neighbouring lines are visible at the same time.
  const strip=(d,h,D,H2,color)=>kit.quad(point(s,-H,d,h),point(s,H,d,h),
    point(s,H,D,H2),point(s,-H,D,H2),color);
  // Stay entirely above the existing (deck - 0.55 m) soffit. The beam
  // webs and lower flanges are visible from the lane under the river tracks.
  strip(-1.42,-.22,1.42,-.22,0x646866);
  for(const side of [-1,1]){
    strip(side*.84,-.22,side*.84,-.536,0x47575e);
    strip(side*.68,-.536,side,-.536,0x66747a);
    strip(side*1.465,-.53,side*1.465,-.014,0x869799);
    strip(side*1.4,-.53,side*1.56,-.53,0x526469);
    strip(side*1.4,-.012,side*1.56,-.012,0xb0b9b7);
    // Weathered steel lattice along the edge, never across the track.
    const d=side*1.493;
    strip(d,.98,d,1.092,0x536b72);
    strip(side*1.428,1.092,side*1.56,1.092,0x899996);
    const n=Math.max(1,Math.ceil(L/2.85));
    for(let i=0;i<n;i++){
      const t=L*i/n-H;
      const post=side*1.516;
      kit.quad(point(s,t,post,-.52),point(s,t+.094,post,-.52),
        point(s,t+.094,post,1.075),point(s,t,post,1.075),0x6a8285);
      const start=i%2?.99:.044,end=i%2?.044:.99;
      const brace=side*1.48;
      kit.quad(point(s,t,brace,start-.05),point(s,t,brace,start+.05),
        point(s,t+L/n,brace,end+.05),point(s,t+L/n,brace,end-.05),0x7b9290);
    }
  }
  for(const t of [-H+.08,0])kit.quad(point(s,t,-1.413,-.22),point(s,t,1.413,-.22),
    point(s,t,1.413,-.5),point(s,t,-1.413,-.5),0x50585b);
}

// An original static commuter-car silhouette. Dimensions and colours are
// artistic choices. No operator logos, destination signs, route or service.
function consist(kit,s){
  const angle=Math.atan2(s.v,s.u),half=pitch/2-.22;
  const accent=s.x>195?0x16767e:0x295c92;
  const box=(t,d,h,l,w,b,color)=>{
    const [x,y,z]=point(s,t,d,h);
    kit.box(x,y,z,l,b,w,color,angle);
  };
  for(let i=0;i<s.cars;i++){
    const c=(i+.5)*pitch-s.length/2;
    const at=(t,d,h)=>point(s,c+t,d,h);
    // Bogies sit on the same two strips as the generated 1.435 m rails.
    for(const t of [-6.7,6.7]){
      box(c+t,0,.51,3.23,2.3,.48,0x343e41);
      for(const a of [-1,1])for(const side of [-1,1]){
        const q=t+a*1.04;
        kit.rod(at(q,side*.70,.441),at(q,side*.89,.441),.385,0x252b31,.385,8);
      }
    }
    box(c,0,.849,half*2,2.58,.30,0x495358);
    box(c,0,.613,7.77,2.03,.58,0x515d60);
    box(c,0,2.227,half*2,2.79,2.60,0xc2c9c8);
    box(c,0,3.63,half*2-.06,2.4,.215,0xd3d5d1);
    for(const t of [-5.4,5.4]){
      box(c+t,0,3.877,2.63,1.68,.315,0x7d898d);
      box(c+t,0,4.04,1.97,1.4,.051,0x495255);
    }
    for(const side of [-1,1]){
      const panel=(t,d,h,l,b,color)=>{
        const q=d*side;
        kit.quad(at(t-l/2,q,h-b/2),at(t+l/2,q,h-b/2),
          at(t+l/2,q,h+b/2),at(t-l/2,q,h+b/2),color);
      };
      kit.quad(at(-half,1.40*side,3.52),at(half,1.40*side,3.52),
        at(half,1.196*side,3.75),at(-half,1.196*side,3.75),0xb5bbbb);
      panel(0,1.404,1.47,2*half,.30,accent);
      panel(0,1.406,3.33,2*half,.179,accent);
      for(const t of [-7.3,-2.43,2.43,7.3]){
        panel(t,1.414,2.06,1.54,2.23,0x6d7f89);
        panel(t,1.426,2.07,1.41,2.14,0xd4d9d6);
        for(const j of [-1,1])panel(t+j*.35,1.436,2.52,.48,.81,0x344957);
        panel(t,1.443,2.065,.039,2.11,0x5b6365);
      }
      for(const t of [-4.865,0,4.865]){
        panel(t,1.412,2.54,2.81,1.09,0x263b4a);
        panel(t,1.421,2.83,2.73,.38,0x536976);
        panel(t,1.433,2.54,.065,1.09,0x929b9b);
      }
      if(side>0?i===s.cars-1:i===0){
        box(c+side*(half+.011),0,2.27,.06,2.78,2.51,accent);
        box(c+side*(half+.055),0,2.69,.06,2.6,1.28,0x192c3c);
        for(const d of [-.91,.91])box(c+side*(half+.059),d,1.69,.078,.421,.174,0xe2dacc);
      }
    }
    if(i>0)box(c-pitch/2,0,2.13,.49,1.57,2.35,0x3b4245);
  }
  if(!s.mastSide)return;
  const d=s.mastSide*2.42,span=s.length-2,n=Math.ceil(span/31);
  for(let i=0;i<=n;i++){
    const t=span*(i/n-.5);
    box(t,d,.24,.54,.5,.56,0x90928f);
    box(t,d,3.52,.17,.21,6.84,0x637273);
    box(t,d*.47,6.57,.115,2.88,.118,0x647778);
    kit.rod(point(s,t,d,5.32),point(s,t,.25*d,6.56),.056,0x556768,.056,4);
    box(t,0,6.225,.12,.12,.66,0x343f44);
  }
  box(0,0,5.899,span,.038,.038,0x384447);
}

export function dressRail(B,scene,data){
  const pieces=railLayout(data);
  if(!pieces.length)return [];
  const material=new B.StandardMaterial('rail-satin',scene);
  material.backFaceCulling=false;
  material.twoSidedLighting=true;
  material.specularColor.set(.075,.084,.09);
  const groups=new Map();
  for(const s of pieces){
    const key=s.kind+'/'+Math.floor(s.x/144)+','+Math.floor(s.z/144);
    if(!groups.has(key))groups.set(key,batch(B,scene,'rail-detail/'+key));
    (s.kind==='girder'?girder:consist)(groups.get(key),s);
  }
  return [...groups].map(([key,kit])=>{
    const mesh=kit.finish({material,receive:false});
    mesh.checkCollisions=false;
    mesh.metadata={ground:false,mapKind:key.startsWith('girder/')?'railGirder':'stationaryTrain',
      finishStatus:'illustrative_no_service_inferred'};
    return mesh;
  });
}
