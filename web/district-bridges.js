import {batch} from './street-kit.js';

// build_neighborhood.py uses a parapet 78 cm above and 32 cm below
// its deck. Its two triangles can belong to different render chunks.
// Levee-step cheeks also use bridgeSide, but do not have this profile.
const top=.78, depth=.32;
const pointKey=([x,y,z])=>[x,y,z].map(v=>Math.round(v*10000)).join(',');
const segmentKey=(a,b)=>pointKey(a)+'/'+pointKey(b);

function parapets(chunks){
  const deck=new Set(),starts=new Map(),ends=new Set();
  for(const {kind,positions:p} of chunks){
    if(kind==='footbridge'){
      for(let i=0;i<p.length;i+=3)deck.add(pointKey([p[i],p[i+1]+top,p[i+2]]));
      continue;
    }
    if(kind!=='bridgeSide')continue;
    for(let i=0;i+8<p.length;i+=9){
      const [x,y,z,u,v,w,X,Y,Z]=p.slice(i,i+9);
      if(x===u&&z===w&&Math.abs(v-y-top-depth)<.0001){
        const a=[x,v,z],b=[X,Y,Z];
        starts.set(segmentKey(a,b),{a,b});
      }else if(u===X&&w===Z&&Math.abs(v-Y-top-depth)<.0001){
        ends.add(segmentKey([x,y+top+depth,z],[u,v,w]));
      }
    }
  }
  const spans=[];
  for(const [id,{a,b}] of starts){
    if(!ends.has(id)||!deck.has(pointKey(a))||!deck.has(pointKey(b)))continue;
    const length=Math.hypot(b[0]-a[0],b[2]-a[2]);
    if(length>.01)spans.push({a,b,length});
  }
  return spans;
}

// A north-west ramp can be split at several heights inside one surveyed
// edge. Both ends must belong to that same edge, rather than just its box.
function onOutline(ring,a,b){
  for(let i=1;i<ring.length;i++){
    const [x,z]=ring[i-1],[X,Z]=ring[i],dx=X-x,dz=Z-z;
    const d2=dx*dx+dz*dz;
    if(!d2)continue;
    const near=([u,,w])=>{
      const t=Math.min(1,Math.max(0,((u-x)*dx+(w-z)*dz)/d2));
      return Math.hypot(x+t*dx-u,z+t*dz-w)<.001;
    };
    if(near(a)&&near(b))return true;
  }
  return false;
}

// The rail section, post spacing and brushed finish are estimates. Trace
// only existing side faces; do not join stair mouths or add piers below.
export function dressBridges(B,scene,data){
  const bridges=(data.features??[]).filter(f=>f.kind==='footbridge'&&f.rings?.[0]);
  if(!bridges.length)return [];
  const groups=new Map();
  for(const span of parapets(data.chunks??[])){
    const owner=bridges.find(f=>onOutline(f.rings[0],span.a,span.b));
    if(!owner)continue;
    if(!groups.has(owner.id))groups.set(owner.id,[]);
    groups.get(owner.id).push(span);
  }
  if(!groups.size)return [];
  const material=new B.StandardMaterial('bridge-brushed-steel',scene);
  material.specularColor.set(.34,.38,.40);
  material.specularPower=55;
  const meshes=[];
  for(const [id,segments] of groups){
    const kit=batch(B,scene,'bridge-handrails/'+id),posts=new Set();
    const lift=([x,y,z],offset)=>[x,y+offset,z];
    const degree=new Map();
    for(const {a,b} of segments)for(const end of [a,b]){
      const key=pointKey(end);
      degree.set(key,(degree.get(key)??0)+1);
    }
    for(const {a,b,length} of segments){
      const angle=Math.atan2(b[2]-a[2],b[0]-a[0]);
      // Rounded coping, intermediate tube and silver upper handrail.
      for(const [height,r,color,sides] of [[0,.052,0x677f88,8],[.165,.019,0x94a8ab,6],[.332,.041,0xcbd5d2,10]]){
        kit.rod(lift(a,height),lift(b,height),r,color,r,sides);
      }
      const n=Math.ceil(length/1.72);
      for(let i=0;i<=n;i++){
        const [x,y,z]=i===0?a:i===n?b:a.map((v,j)=>v+(b[j]-v)*i/n);
        const key=pointKey([x,y,z]);
        if(posts.has(key))continue;
        posts.add(key);
        kit.box(x,y+.143,z,.06,.394,.073,0x5e747d,angle);
        kit.box(x,y+.02,z,.102,.078,.119,0x93a6aa,angle);
        // End collars close the tubes at the open approaches.
        if(degree.get(key)===1){
          kit.box(x,y+.165,z,.066,.054,.077,0x94a8ab,angle);
          kit.box(x,y+.332,z,.095,.096,.098,0xb1c2c3,angle);
        }
      }
    }
    const mesh=kit.finish({material,receive:false});
    mesh.metadata={mapKind:'bridgeTrim',bridgeId:id,finishStatus:'schematic_not_surveyed',
      spans:segments.length,posts:posts.size};
    meshes.push(mesh);
  }
  return meshes;
}

// Stop records supply a point and bus category only. The painted steel post,
// icon, colours and orientation along the nearest walk edge are illustrative.
function lineDistance(points,x,z,closed=false){
  let distance=Infinity,angle=0,inside=false;
  for(let i=closed?0:1;i<points.length;i++){
    const a=points[i?i-1:points.length-1],b=points[i];
    const u=a[0],v=a[a.length-1],dx=b[0]-u,dz=b[b.length-1]-v;
    const t=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz||1)));
    const d2=(x-u-t*dx)**2+(z-v-t*dz)**2;
    if(d2<distance){distance=d2;angle=Math.atan2(dz,dx);}
    if(closed&&(v>z)!==(b[b.length-1]>z)&&x<u+(z-v)*dx/dz)inside=!inside;
  }
  return {distance:Math.sqrt(distance),angle,inside};
}

// A sidewalk outline alone may include clipped-out ground. Check also
// against the actual supporting triangles, including shared diagonal edges.
function sidewalkHeight(terrain,x,z){
  for(const {positions:p} of terrain){
    for(let i=0;i<p.length;i+=9){
      const y=p[i+1];
      if(!(y>0)||p[i+4]!==y||p[i+7]!==y)continue;
      const u=p[i+3]-p[i],v=p[i+5]-p[i+2],U=p[i+6]-p[i],V=p[i+8]-p[i+2];
      const det=u*V-U*v;
      if(Math.abs(det)<1e-9)continue;
      const a=((x-p[i])*V-(z-p[i+2])*U)/det,b=((z-p[i+2])*u-(x-p[i])*v)/det;
      if(a>=-1e-8&&b>=-1e-8&&a+b<=1+1e-8)return y;
    }
  }
}

function stopIcon(kit,x,y,z,angle,color){
  const u=Math.cos(angle),v=Math.sin(angle);
  const box=(a,b,d,w,h,t,c)=>kit.box(x+a*u-d*v,y+b,z+a*v+d*u,w,h,t,c,angle);
  kit.rod([x,y,z],[x,y+2.49,z],.039,0x9eaeb3,.039,8);
  kit.rod([x,y,z],[x,y+.14,z],.078,0x56656c,.064,8);
  kit.rod([x,y+1.14,z],[x,y+1.32,z],.043,color,.043,8);
  box(0,2.43,0,.55,.65,.082,0xd0d9d9);
  // Through-boxes give identical symbols from either direction.
  box(0,2.43,0,.51,.61,.092,color);
  box(0,2.435,0,.326,.362,.102,0xf4f6ee);
  box(0,2.471,0,.266,.137,.111,color);
  box(0,2.57,0,.135,.026,.111,color);
  for(const sign of [-1,1]){
    box(sign*.106,2.326,0,.044,.043,.111,color);
    box(sign*.106,2.235,0,.053,.043,.102,0xf4f6ee);
  }
}

export function dressStops(B,scene,data){
  const source=data?.transitStops;
  if(!source?.points?.length||!data.guideEdges?.length)return [];
  if(source.layer&&source.layer!=='N1P_A0140000')return [];
  if(source.originLocalEN&&!source.originLocalEN.every((v,i)=>v===data.originLocalEN?.[i]))return [];
  const terrain=(data.chunks??[]).filter(c=>c.kind==='walkway'&&c.solid&&c.support);
  if(!terrain.length)return [];
  const walks=[],avoid=[],lines=[];
  for(const f of data.features??[]){
    const [outer,...holes]=f.rings??[];
    if(outer){
      if(f.kind==='walkway'&&f.walkable)walks.push(outer);
      else if(!['road','land'].includes(f.kind))avoid.push(outer);
      if(f.kind==='walkway')avoid.push(...holes);
    }
    if(f.lines)lines.push(...f.lines);
  }
  if(data.report?.preservedLandmark?.rings)avoid.push(...data.report.preservedLandmark.rings);
  const meshes=[],placed=[],seen=new Set();
  let material;
  for(const {x,z,id,ufid,use} of source.points){
    const color=use==='버스(일반)'?0x2562a6:use==='버스(마을)'?0x18805d:null;
    if(!color||!id||!ufid||seen.has(ufid)||!Number.isFinite(x)||!Number.isFinite(z))continue;
    if(data.boundary&&!lineDistance(data.boundary,x,z,true).inside)continue;
    if(data.guideEdges.some(e=>lineDistance(e.points,x,z).distance<1.2))continue;
    if(data.nodes?.some(n=>Math.hypot(n.position[0]-x,n.position[2]-z)<1.2))continue;
    if(data.streetTrees?.points?.some(t=>Math.hypot(t.x-x,t.z-z)<1))continue;
    if(placed.some(t=>Math.hypot(t.x-x,t.z-z)<.8))continue;
    let walk;
    for(const ring of walks){
      const candidate=lineDistance(ring,x,z,true);
      if(candidate.inside&&candidate.distance>.09){walk=candidate;break;}
    }
    if(!walk||avoid.some(r=>{
      const {distance,inside}=lineDistance(r,x,z,true);
      return inside||distance<.4;
    })||lines.some(l=>lineDistance(l,x,z).distance<.4))continue;
    const y=sidewalkHeight(terrain,x,z);
    if(y===undefined)continue;
    if(!material){
      material=new B.StandardMaterial('stop-enamel',scene);
      material.specularColor.set(.16,.19,.2);material.specularPower=38;
    }
    const kit=batch(B,scene,'bus-stop/'+id);
    stopIcon(kit,x,y,z,walk.angle+Math.PI/2,color);
    const mesh=kit.finish({material,receive:false});
    mesh.metadata={mapKind:'busStop',sourceId:id,use,finishStatus:'schematic_not_surveyed'};
    meshes.push(mesh);placed.push({x,z});seen.add(ufid);
  }
  return meshes;
}
