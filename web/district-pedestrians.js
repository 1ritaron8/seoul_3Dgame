import {createCharacter,footShade,stridePose} from './citizens.js';
import {seeded} from './street-kit.js';

// A few ambient walkers on long, raised stretches of sidewalk. Their
// straight line has to fit on the actual game floor at every step, not
// just the uncut source polygon. They cannot unlock a route or block it.
export function pedestrianPaths(data){
  if(!data?.guideEdges||!data.chunks?.length)return [];
  const records=new Map(),random=seeded(18073);
  const cell=v=>Math.floor(v/24),key=(i,j)=>i*65536+j;
  const near=(x,z)=>records.get(key(cell(x),cell(z)));
  function index(x0,z0,x1,z1,type,value){
    for(let i=cell(x0);i<=cell(x1);i++)for(let j=cell(z0);j<=cell(z1);j++){
      const id=key(i,j);
      if(!records.has(id))records.set(id,{floor:[],avoid:[]});
      records.get(id)[type].push(value);
    }
  }
  function reserve(x,z,a,b,r){
    const dx=a-x,dz=b-z,den=dx*dx+dz*dz||1;
    index(Math.min(x,a)-r,Math.min(z,b)-r,Math.max(x,a)+r,Math.max(z,b)+r,'avoid',(u,v)=>{
      const t=Math.max(0,Math.min(1,((u-x)*dx+(v-z)*dz)/den));
      return (u-x-t*dx)**2+(v-z-t*dz)**2<r*r;
    });
  }
  for(const {kind,positions:p,support} of data.chunks){
    if(!support||!['walkway','siteWalk'].includes(kind))continue;
    for(let i=0;i<p.length;i+=9){
      if(p[i+1]!==.12||p[i+4]!==.12||p[i+7]!==.12)continue;
      const x=p[i],z=p[i+2],a=p[i+3],b=p[i+5],u=p[i+6],v=p[i+8];
      const A=a-x,B=b-z,C=u-x,D=v-z,det=A*D-B*C;
      if(Math.abs(det)<1e-6)continue;
      index(Math.min(x,a,u),Math.min(z,b,v),Math.max(x,a,u),Math.max(z,b,v),'floor',(X,Z)=>{
        const t=((X-x)*D-(Z-z)*C)/det,s=((Z-z)*A-(X-x)*B)/det;
        return s>=0&&t>=0&&t+s<=1;
      });
    }
  }
  for(const p of data.roadFurniture??[]){
    if(p.kind==='rail'){
      const a=p.length*p.u/2,b=p.length*p.v/2;
      reserve(p.x-a,p.z-b,p.x+a,p.z+b,.65);
    }else if(p.kind==='lamp'||p.kind==='parkLight')reserve(p.x,p.z,p.x,p.z,.83);
  }
  for(const {x,z} of [...data.gardenPlants??[],...data.transitStops?.points??[]])
    reserve(x,z,x,z,.94);
  for(const {position:[x,,z]} of data.nodes??[])reserve(x,z,x,z,1.25);
  for(const f of data.features){
    if(!['apartment','building','commercial','crosswalk','vent','openRoof','footbridge'].includes(f.kind))continue;
    for(const r of f.rings)for(let i=1;i<r.length;i++)reserve(...r[i-1],...r[i],1.06);
  }
  for(const {points} of data.guideEdges){
    for(let i=1;i<points.length;i++)reserve(points[i-1][0],points[i-1][2],points[i][0],points[i][2],.95);
  }
  const hit=(x,z)=>near(x,z)?.floor.some(f=>f(x,z));
  function supported(x,z){
    if(Math.abs(x)<82&&Math.abs(z)<82)return false;
    const zone=near(x,z);
    if(!zone||zone.avoid.some(block=>block(x,z)))return false;
    return hit(x,z)&&hit(x-.36,z)&&hit(x+.36,z)&&hit(x,z-.36)&&hit(x,z+.36);
  }
  // Only cast over the same raised sidewalk. Keep a constant reach per
  // path to avoid jitter on narrow corners and additional runtime raycasts.
  function shadowReach(x,z,c,s,len){
    let reach=1;
    for(let t=0;t<=len;t+=.32){
      for(const r of [.38,.59,.8,1]){
        if(r>reach)break;
        const u=x+t*c+1.18*r,v=z+t*s+.94*r;
        if(!hit(u,v)||!hit(u+.16,v-.2)||!hit(u-.16,v+.2)){
          reach=Math.max(.34,r-.21);break;
        }
      }
      if(reach<.38)break;
    }
    return reach;
  }
  const paths=[],edges=[];
  for(const f of data.features){
    if(f.kind!=='walkway'&&f.id!=='anyang/park-walk')continue;
    const r=f.rings[0];
    const sign=Math.sign(r.slice(1).reduce((sum,[x,z],i)=>sum+r[i][0]*z-r[i][1]*x,0));
    for(let i=1;i<r.length;i++){
      const [x,z]=r[i-1],a=r[i][0]-x,b=r[i][1]-z,len=Math.hypot(a,b);
      if(len>=12)edges.push({x,z,c:a/len,s:b/len,len,sign,id:f.id});
    }
  }
  for(const {x,z,c,s,len,sign,id} of edges.sort((a,b)=>b.len-a.len)){
    // A busy street can have several disconnected walks, each on one side
    // of a crossing. No pedestrian crosses the intervening road.
    for(const offset of [1.26,2.4]){
      let start=null;
      for(let t=1;t<=len;t+=.32){
        const valid=t<len-.4&&supported(x+c*t-s*offset*sign,z+s*t+c*offset*sign);
        if(valid&&start===null)start=t;
        if(start===null||(valid&&t-start<31))continue;
        const L=t-start-.32;
        if(L>=9.5){
          const X=x+c*start-s*offset*sign,Z=z+s*start+c*offset*sign;
          const mx=X+c*L/2,mz=Z+s*L/2;
          if(!paths.some(p=>(p.mx-mx)**2+(p.mz-mz)**2<20**2)){
            paths.push({x:X,z:Z,c,s,len:L,mx,mz,id,speed:.82+random()*.45,start:random()*2*L,
              shade:shadowReach(X,Z,c,s,L)});
            reserve(X,Z,X+c*L,Z+s*L,1.5);
          }
        }
        start=null;
      }
    }
  }
  return paths;
}

export function walkingPose(path,time){
  const {x,z,c,s,speed,start,len}=path;
  const span=len/speed,cycle=span+1.4;
  const t=(time+start/speed)%(cycle*2),phase=t%cycle;
  const d=Math.min(phase,span)*speed,u=t>=cycle?len-d:d;
  const turn=Math.max(0,Math.min(1,(phase-span-.21)/.92));
  const weight=Math.min(1,Math.max(0,Math.min(d,len-d)*3)),gait=6.06*d;
  return {x:x+c*u,z:z+s*u,yaw:Math.atan2(c,s)+Math.PI*((t>=cycle?1:0)+turn*turn*(3-2*turn)),
    stride:Math.sin(gait)*weight,gait,weight};
}

// A bounded actor pool gives even remote blocks moving figures at human
// scale. Far paths cost no scene nodes, simulation ticks or collision work.
export function ambientWalkers(B,scene,data){
  const paths=pedestrianPaths(data);
  if(!paths.length)return null;
  const shadow=scene.getMaterialByName('citizen-contact-shadow');
  const active=new Set();
  const pool=['#364453','#baa487','#af5e45','#456861','#574951','#506c88'].map((coat,i)=>{
    const actor=createCharacter(B,scene,'citizen-'+[3,2,1,2,3,1][i],['#d29877','#e5b896','#b67758'][i%3],coat,i+1);
    actor.root.name='district-pedestrian/'+i;
    actor.motion=1;
    actor.root.scaling.setAll([1.015,.95,1,.916,1.02,.98][i]);
    if(shadow)actor.shade=footShade(B,scene,actor.root,shadow,true);
    actor.root.setEnabled(false);
    return actor;
  });
  let lastX=Infinity,lastZ=Infinity,lastLow,elapsed=0;
  return (dt,eye)=>{
    elapsed+=dt;
    const low=scene.metadata?.streetQuality==='low';
    const limit=low?4:pool.length;
    if((eye.x-lastX)**2+(eye.z-lastZ)**2>4||low!==lastLow){
      lastX=eye.x;lastZ=eye.z;lastLow=low;
      const candidates=[];
      for(const p of paths){
        const dist=(p.mx-eye.x)**2+(p.mz-eye.z)**2;
        if(dist<74*74){p.dist=dist;candidates.push(p);}
      }
      candidates.sort((a,b)=>a.dist-b.dist);
      for(let i=0;i<pool.length;i++){
        const a=pool[i],p=a.path;
        if(p&&(i>=limit||(p.mx-eye.x)**2+(p.mz-eye.z)**2>84*84)){
          a.path=null;active.delete(p);a.root.setEnabled(false);
        }
      }
      for(const p of candidates){
        if(active.has(p))continue;
        const a=pool.find((a,i)=>i<limit&&!a.path);
        if(!a)break;
        a.path=p;active.add(p);a.time=p.time??0;a.motion=1;a.root.setEnabled(true);
      }
    }
    for(const a of pool){
      if(!a.path)continue;
      const p=a.path,pose=walkingPose(p,a.time);
      const distanceSquared=(pose.x-eye.x)**2+(pose.z-eye.z)**2;
      const waiting=distanceSquared<1.1**2;
      if(!waiting)p.time=a.time+=dt;
      a.root.position.set(pose.x,.12,pose.z);
      a.root.rotation.y=pose.yaw;
      a.shade?.(p.shade);
      a.motion=Math.min(1,Math.max(0,a.motion+(waiting?-6:6)*dt));
      stridePose(a,pose.gait,pose.weight*a.motion);
      a.express(elapsed,distanceSquared);
    }
  };
}
