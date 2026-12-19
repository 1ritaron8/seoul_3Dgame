import {batch,seeded} from './street-kit.js';
import {car,paintUV} from './vehicles.js';

// A visual traffic sample only. Mapped ground roads give an orientation,
// not an inferred junction, legal direction, lane count or traffic volume.
function grid(){
  const cells=new Map(),empty=[],at=t=>Math.floor(t/12),key=(i,j)=>4096*i+j;
  function add(x,z,X,Z,item){
    for(let i=at(x);i<=at(X);i++)for(let j=at(z);j<=at(Z);j++){
      const k=key(i,j);
      if(!cells.has(k))cells.set(k,[]);
      cells.get(k).push(item);
    }
  }
  return {add,get:(x,z)=>cells.get(key(at(x),at(z)))??empty};
}

function clearance(data){
  const road=grid(),avoid=grid(),other=grid();
  for(const {kind,support,solid,positions:p} of data.chunks){
    const drive=kind==='road'&&support;
    if(!drive&&!solid&&!support&&!['crosswalk','trafficPaint','water','vent','openRoof','trackBed'].includes(kind))continue;
    for(let i=0;i<p.length;i+=9){
      if(drive?(p[i+1]!==0||p[i+4]!==0||p[i+7]!==0):Math.min(p[i+1],p[i+4],p[i+7])>2.3)continue;
      const x=p[i],z=p[i+2],a=p[i+3],b=p[i+5],u=p[i+6],v=p[i+8];
      const A=a-x,B=b-z,C=u-x,D=v-z,det=A*D-B*C;
      if(Math.abs(det)<1e-8)continue;
      (drive?road:avoid).add(Math.min(x,a,u),Math.min(z,b,v),Math.max(x,a,u),Math.max(z,b,v),(X,Z)=>{
        const r=((X-x)*D-(Z-z)*C)/det,s=((Z-z)*A-(X-x)*B)/det;
        return r>=-1e-9&&s>=-1e-9&&r+s<=1+1e-9;
      });
    }
  }
  function barrier(x,z,X,Z,r){
    const u=X-x,v=Z-z,den=u*u+v*v||1;
    avoid.add(Math.min(x,X)-r,Math.min(z,Z)-r,Math.max(x,X)+r,Math.max(z,Z)+r,(a,b)=>{
      const t=Math.max(0,Math.min(1,((a-x)*u+(b-z)*v)/den));
      return (a-x-t*u)**2+(b-z-t*v)**2<r*r;
    });
  }
  const ring=data.boundary;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++)barrier(...ring[j],...ring[i],1);
  function inside(x,z){
    let hit=false;
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const [a,b]=ring[i],[u,v]=ring[j];
      if((b>z)!==(v>z)&&x<a+(z-b)*(u-a)/(v-b))hit=!hit;
    }
    return hit;
  }
  for(const f of data.features){
    if(!['crosswalk','trafficPaint','planting','steps','openRoof','vent','rail'].includes(f.kind))continue;
    for(const r of f.rings??[])for(let i=1;i<r.length;i++)barrier(...r[i-1],...r[i],f.kind==='crosswalk'?2:.4);
  }
  for(const {points:p} of data.guideEdges)
    for(let i=1;i<p.length;i++){
      if(Math.min(p[i-1][1],p[i][1])>2.8)continue; // Raised overpass, outside the vehicle envelope.
      barrier(p[i-1][0],p[i-1][2],p[i][0],p[i][2],1.2);
    }
  for(const {position:[x,,z]} of data.nodes??[])barrier(x,z,x,z,2.6);
  for(const {x,z} of data.transitStops?.points??[])barrier(x,z,x,z,1);
  for(const [x,z] of data.detailBays??[])barrier(x,z,x,z,3.2);
  const hits=(grid,x,z)=>grid.get(x,z).some(f=>f(x,z));
  function fits(x,z,u,v){
    if((Math.abs(x)<79&&Math.abs(z)<86)||!inside(x,z))return false;
    if(other.get(x,z).some(p=>(p.x-x)**2+(p.z-z)**2<2.81**2))return false;
    for(const d of [0,-1.31,1.31,-.65,.65]){
      const a=x-d*v,b=z+d*u;
      if(!hits(road,a,b)||hits(avoid,a,b))return false;
    }
    return true;
  }
  return {fits,reserve:p=>other.add(p.x-3,p.z-3,p.x+3,p.z+3,p)};
}

// Sample at half-metre spacing. Look three metres ahead and behind to
// smooth bends, rejecting sharp corners and any missing support.
const step=.5;
function spine(points){
  const line=[];
  let t=0;
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],a=points[i][0]-x,b=points[i][1]-z,h=Math.hypot(a,b);
    for(;t<h;t+=step)line.push({x:x+a*t/h,z:z+b*t/h});
    t-=h;
  }
  return line;
}

export function trafficLanes(data){
  if(!data?.guideEdges?.length||!data.boundary?.length||!data.chunks?.length||!data.features||!data.paths)return [];
  const priority=['primary','secondary','tertiary'];
  const paths=data.paths.filter(p=>p.kind==='road'&&priority.includes(p.tags?.highway)&&
    !p.tags.tunnel&&!p.tags.bridge&&!Number(p.tags.layer)&&p.points?.length>1);
  // Join only exactly coincident directed ends of the same primary road.
  // Every joined segment still passes the same footprint and guide tests.
  const ways=paths.map(p=>({...p,sources:[p.id]}));
  for(const p of ways){
    if(p.tags.highway!=='primary'||!p.name||p.joined)continue;
    for(;;){
      const [x,z]=p.points.at(-1);
      const next=ways.filter(q=>q!==p&&!q.joined&&q.tags.highway==='primary'&&q.name===p.name&&
        q.points[0][0]===x&&q.points[0][1]===z);
      if(next.length!==1)break;
      const q=next[0];
      p.points=p.points.concat(q.points.slice(1));
      p.sources.push(...q.sources);
      q.joined=true;
    }
  }
  const {fits,reserve}=clearance(data),lanes=[];
  ways.sort((p,q)=>priority.indexOf(p.tags.highway)-priority.indexOf(q.tags.highway));
  for(const way of ways){
    if(way.joined)continue;
    const line=spine(way.points);
    // Divided primary roads have two oppositely digitized centre lines.
    // Everywhere else keep to the right of one common centre line, in
    // the game's east/south frame. These offsets are estimates.
    const divided=way.tags.highway==='primary'||way.tags.oneway==='yes'||paired(way,ways);
    for(const side of [1,-1]){
      const forward=divided||side===1;
      let points=[];
      function flush(){
        if(points.length>=56){
          if(!forward)points.reverse();
          for(const p of points)reserve(p);
          // Remove the nose and tail margins, including the soft shadow.
          const samples=points.slice(7,-7);
          lanes.push({id:way.id,sources:way.sources,side,divided,points:samples,length:(samples.length-1)*step});
        }
        points=[];
      }
      for(let i=6;i<line.length-6;i++){
        const a=line[i-6],b=line[i+6],h=Math.hypot(b.x-a.x,b.z-a.z);
        if(h<5.96){flush();continue;}
        const u=(b.x-a.x)/h,v=(b.z-a.z)/h;
        const x=(a.x+b.x+2*line[i].x)/4-side*1.6*v,z=(a.z+b.z+2*line[i].z)/4+side*1.6*u;
        if(!fits(x,z,u,v)){flush();continue;}
        const last=points.at(-1);
        if(last&&Math.abs(last.u*v-last.v*u)>.025)flush();
        points.push({x,z,u:forward?u:-u,v:forward?v:-v});
      }
      flush();
    }
  }
  return lanes;
}

// Some secondary roads also have separate polylines for each direction.
// Check the nearby opposite carriageway, not a named-road exception.
function paired(way,ways){
  if(!way.name||way.tags.highway!=='secondary')return false;
  const line=spine(way.points);
  const alternatives=ways.filter(p=>p!==way&&p.name===way.name).map(p=>spine(p.points));
  let checks=0,hits=0;
  for(let i=8;i<line.length-8;i+=16){
    const x=line[i].x,z=line[i].z,a=line[i+8].x-x,b=line[i+8].z-z;
    checks++;
    if(alternatives.some(other=>{
      for(let j=0;j<other.length-8;j+=6){
        const X=other[j].x,Z=other[j].z,u=other[j+8].x-X,v=other[j+8].z-Z;
        if((x-X)**2+(z-Z)**2<16**2&&a*u+b*v< -15&&a*(Z-z)-b*(X-x)< -12)return true;
      }
      return false;
    }))hits++;
  }
  return hits>checks*.55;
}

export function trafficPose(lane,d){
  const i=Math.min(lane.points.length-2,Math.floor(d/step)),f=d/step-i;
  const a=lane.points[i],b=lane.points[i+1];
  const u=a.u+(b.u-a.u)*f,v=a.v+(b.v-a.v)*f;
  // vehicles.js places the nose at local -X.
  return {x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,yaw:Math.atan2(v,-u)};
}

const palette=[
  ['sedan',0xeff2ef],['sedan',0x303741],['sedan',0x85919a],
  ['crossover',0xd1d2ce],['crossover',0x324a51],['suv',0xe4e7e7],['suv',0x423d40],
];
const distance=(p,q)=>(p.x-q.x)**2+(p.z-q.z)**2;

// A lane ends before every protected crossing. Never loop at a visible
// endpoint: brake and queue there until both ends are distant again.
export function trafficFlow(data){
  const random=seeded(62873);
  const lanes=trafficLanes(data);
  for(const lane of lanes){
    const count=Math.max(1,Math.floor(lane.length/(lane.divided?32:46)+.47));
    const gap=lane.length/count;
    lane.speed=(lane.divided?9:5.4)+random()*2.8;
    lane.cars=Array.from({length:count},(_,i)=>({
      at:lane.length-gap*(i+.14+random()*.63),speed:lane.speed,
      paint:Math.floor(random()*palette.length),
    }));
  }
  return lanes;
}

export function advanceTraffic(lane,dt,eye,forward){
  const {points,length,cars}=lane;
  const start=points[0],end=points.at(-1);
  // If a route is split by a protected crossing, its endpoint may be
  // beside the camera for minutes. A point well behind the camera can
  // recycle without a visible jump. Keep a full vehicle + turning margin.
  const hidden=p=>distance(p,eye)>104**2||(forward&&distance(p,eye)>9**2&&
    (p.x-eye.x)*forward.x+(p.z-eye.z)*forward.z < -7-Math.abs(forward.y)*Math.abs(eye.y));
  const enter=hidden(start),exit=hidden(end);
  let limit=exit?length+28:length;
  const first=cars[0];
  for(const vehicle of cars){
    const p=trafficPose(lane,vehicle.at);
    let space=limit-vehicle.at;
    const dx=eye.x-p.x,dz=eye.z-p.z;
    const u=-Math.cos(p.yaw),v=Math.sin(p.yaw);
    const forward=dx*u+dz*v,across=dx*v-dz*u;
    if(eye.y<4&&forward>-1&&Math.abs(across)<2.05)space=Math.min(space,forward-4.7);
    const target=Math.min(lane.speed,Math.sqrt(6*Math.max(0,space)));
    vehicle.speed=Math.max(0,Math.min(target,vehicle.speed+dt*2.7));
    vehicle.at=Math.min(length,vehicle.at+Math.min(Math.max(space,0),vehicle.speed*dt));
    limit=vehicle.at-7.5-(vehicle.paint??0)*.51;
  }
  if(first&&first.at>=length&&exit&&(cars.length===1||cars.at(-1).at>23)){
    cars.shift();
    if(enter){
      first.at=0;
      cars.push(first);
    }else lane.waiting=(lane.waiting??[]).concat(first);
  }
  if(enter&&lane.waiting?.length&&(!cars.length||cars.at(-1).at>26)){
    const vehicle=lane.waiting.pop();
    vehicle.at=0;
    cars.push(vehicle);
  }
}

export function createTraffic(B,scene,data,material,shadow){
  if(!material||!shadow)return null;
  const lanes=trafficFlow(data);
  if(!lanes.length)return null;
  function source(kit,material){
    const mesh=kit.finish({material,receive:false});
    mesh.isVisible=false;
    mesh.metadata={mapKind:'traffic',ground:false,illustrative:true};
    return mesh;
  }
  const pool=palette.map(([model,color],i)=>{
    const kit=batch(B,scene,'traffic-body/'+i,paintUV);
    car(kit,null,null,[0,0,0,color,model,0],true);
    return {body:source(kit,material),slots:[],used:0};
  });
  const kit=batch(B,scene,'traffic-shadow');
  kit.quad([-2.88,.022,-1.39],[-2.88,.022,1.39],[2.88,.022,1.39],[2.88,.022,-1.39],0xffffff);
  const contact=source(kit,shadow);
  function instance(body){
    const mesh=body.createInstance(body.name+'/instance');
    mesh.isPickable=false;mesh.checkCollisions=false;
    mesh.metadata=body.metadata;
    return mesh;
  }
  return (dt,eye)=>{
    const range=scene.metadata?.streetQuality==='low'?114:146;
    const forward=scene.activeCamera?.getForwardRay().direction;
    for(const group of pool)group.used=0;
    for(const lane of lanes){
      const mid=lane.points[lane.points.length>>1];
      if(distance(mid,eye)>(range+lane.length*.58+6)**2)continue;
      advanceTraffic(lane,Math.min(.1,dt),eye,forward);
      for(const vehicle of lane.cars){
        const p=trafficPose(lane,vehicle.at);
        if(distance(p,eye)>range*range)continue;
        const group=pool[vehicle.paint];
        const slot=group.slots[group.used++]??={body:instance(group.body),shadow:instance(contact)};
        // If a free walker deliberately cuts through a stopped queue,
        // blend out only the encroached car. No invisible collision wall.
        const x=eye.x-p.x,z=eye.z-p.z,c=Math.cos(p.yaw),s=Math.sin(p.yaw);
        const margin=Math.max(Math.abs(x*c-z*s)-2.54,Math.abs(x*s+z*c)-1.03,eye.y-2.1);
        const fade=Math.max(0,Math.min(1,(margin-.34)/.97));
        if(fade<1&&!slot.close){
          slot.close=group.body.clone('traffic-near');
          slot.close.unfreezeWorldMatrix();slot.close.isPickable=false;
        }
        slot.body.isVisible=fade===1;
        slot.shadow.isVisible=fade>.45;
        if(slot.close){
          slot.close.isVisible=fade>0&&fade<1;
          slot.close.visibility=fade;
        }
        const mesh=fade===1?slot.body:slot.close;
        mesh.position.set(p.x,0,p.z);
        mesh.rotation.y=p.yaw;
        slot.shadow.position.copyFrom(mesh.position);
        slot.shadow.rotation.y=p.yaw;
      }
    }
    for(const group of pool){
      for(let i=group.used;i<group.slots.length;i++){
        const slot=group.slots[i];
        slot.body.isVisible=slot.shadow.isVisible=false;
        if(slot.close)slot.close.isVisible=false;
      }
    }
  };
}
