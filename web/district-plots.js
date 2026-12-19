import {batch,paint,seeded} from './street-kit.js';
import {schoolGrounds} from './district-schools.js';

// Visual estimates at the backs of mapped walks and along existing plots.
// The anchor identifies an edge, never a gate, an amenity or a route.
function point(p,u,v){
  return [p.x+u*p.c-v*p.s,p.z+u*p.s+v*p.c];
}
function rect(p){
  return [point(p,-p.w,-p.d),point(p,p.w,-p.d),point(p,p.w,p.d),point(p,-p.w,p.d)];
}
function inside(r,x,z){
  let inRing=false;
  for(let j=r.length-1,i=0;i<r.length;j=i++){
    const a=r[j][0],b=r[j][1],u=r[i][0],v=r[i][1];
    if((b>z)!==(v>z)&&x<a+(u-a)*(z-b)/(v-b))inRing=!inRing;
  }
  return inRing;
}
// Test all projected edges (including concave notches), not just the
// candidate's centre. In local coordinates the separating axes are the
// two box axes and the perpendicular to each edge.
function cuts(p,r,pad){
  const w=p.w+pad,d=p.d+pad;
  let a=0,b=0;
  for(let i=r.closed?-1:0;i<r.line.length;i++){
    const q=r.line[i<0?r.line.length-1:i],x=q[0],z=q[1];
    const u=(x-p.x)*p.c+(z-p.z)*p.s,v=(z-p.z)*p.c-(x-p.x)*p.s;
    if((i>0||i===0&&r.closed)&&Math.min(a,u)<=w&&Math.max(a,u)>=-w&&
       Math.min(b,v)<=d&&Math.max(b,v)>=-d&&
       Math.abs(a*v-b*u)<=w*Math.abs(b-v)+d*Math.abs(a-u)+1e-8)return true;
    a=u;b=v;
  }
  return false;
}

export function plotLayout(data,planCommons){
  if(!data?.guideEdges?.length||!data.boundary?.length||!data.chunks?.length||
     !data.features?.length||!data.paths||!data.gardenPlants||!data.detailBays)return [];
  const cells=new Map(),anchors=[],placed=[],reservations=[];
  const cell=x=>Math.floor(x/24),key=(a,b)=>4096*a+b;
  // All half diagonals below 5 m. Each proposal checks just its own cell.
  function add(line,pad=0,closed=true,kind='block',id,road=false){
    const X=line.map(v=>v[0]),Z=line.map(v=>v[1]);
    const a=Math.min(...X)-pad,b=Math.max(...X)+pad,l=Math.min(...Z)-pad,h=Math.max(...Z)+pad;
    // Long paths and road outlines sweep across the whole district.
    // The actual solid road triangles cover their interiors.
    if(line.length>12&&kind==='block'&&(!closed||road)){
      for(let i=1;i<line.length;i++)add([line[i-1],line[i]],pad,false);
      if(closed)add([line.at(-1),line[0]],pad,false);
      return;
    }
    const r={line,pad,closed,kind,id,a,b,l,h};
    for(let i=cell(a-5);i<=cell(b+5);i++)for(let j=cell(l-5);j<=cell(h+5);j++){
      const k=key(i,j);
      if(!cells.has(k))cells.set(k,[]);
      cells.get(k).push(r);
    }
    return r;
  }
  add([[-78,-77],[77,-77],[77,84],[-78,84]]);
  const edge={line:data.boundary,closed:true};
  for(const f of data.features){
    const [ring,...holes]=f.rings??[];
    if(ring){
      const site=!f.walkable&&(f.kind==='land'||f.kind==='school'||
        f.kind==='paving'&&f.surfaceKind==='school_courtyard');
      const building=['apartment','building','commercial'].includes(f.kind);
      add(ring,site?.1:building?1.12:f.kind==='crosswalk'?3.3:.53,true,site?f.kind:'block',
        f.id,f.kind==='road');
      for(const r of holes)add(r,.3);
      if(site||building||f.kind==='walkway'||f.kind==='road')
        anchors.push({id:f.id,ring,kind:f.kind,inward:site,order:site?0:f.kind==='walkway'?1:building?2:3});
    }
    for(const line of f.lines??[])add(line,3,false);
  }
  for(const q of schoolGrounds(data))add(rect(q),1.5);
  for(const {a,b} of data.borderRuns??[])add([a,b],.36,false);
  for(const {kind,positions:a,support,solid} of data.chunks){
    const floor=['land','school','paving'].includes(kind)&&!support&&!solid;
    if(!floor&&!support&&!solid)continue;
    for(let i=0;i<a.length;i+=9){
      const level=floor&&a[i+1]===-.025&&a[i+4]===-.025&&a[i+7]===-.025;
      if(!level&&floor)continue;
      add([[a[i],a[i+2]],[a[i+3],a[i+5]],[a[i+6],a[i+8]]],level?0:.17,true,
        level?'surface':'block',kind);
    }
  }
  for(const p of data.paths)add(p.points,Math.max(p.kind==='path'?1.6:p.tags?.highway==='service'?3.9:4.1,
    Number(p.tags?.width)/2||0),false);
  for(const p of data.guideEdges)add(p.points.map(([x,,z])=>[x,z]),2.1,false);
  for(const [x,z] of data.detailBays)add([[x,z]],3.25);
  for(const {position:[x,,z]} of data.nodes??[])add([[x,z]],3.4);
  for(const {x,z} of data.transitStops?.points??[])add([[x,z]],4);
  for(const {x,z,h,r} of data.gardenPlants)add([[x,z]],h>=2?1.06:Math.max(.6,r??0)+.15);
  for(const p of data.roadFurniture??[])if(['lamp','rail','parkLight'].includes(p.kind))
    add([[p.x,p.z]],p.length/2+.25);

  function clear(p,anchor){
    const near=cells.get(key(cell(p.x),cell(p.z)));
    if(!near)return false;
    const r=Math.hypot(p.w,p.d);
    let base;
    for(const s of near){
      if(p.x<s.a-r||p.x>s.b+r||p.z<s.l-r||p.z>s.h+r||s.kind==='surface')continue;
      if(cuts(p,s,s.pad))return false;
      if(s.closed&&inside(s.line,p.x,p.z)){
        if(s.kind==='block')return false;
        if(!base||s.kind==='paving')base=s;
      }
    }
    if(!inside(data.boundary,p.x,p.z)||cuts(p,edge,.3))return false;
    if(anchor.inward&&base?.id!==anchor.id)return false;
    const corners=rect(p);
    corners.push([p.x,p.z]);
    for(const [x,z] of corners){
      const face=near.some(f=>f.kind==='surface'&&(!base||f.id===base.kind)&&inside(f.line,x,z));
      if(face!==!!base)return false;
    }
    // The flat -0.19 m backdrop is only used next to known street or
    // building edges. Do not infer a plot in the middle of an unknown lot.
    if(!base&&anchor.kind==='road')return false;
    p.ground=base?.kind??'background';
    p.y=base?-.025:-.19;
    return true;
  }

  for(const anchor of anchors.sort((a,b)=>a.order-b.order)){
    const {id,ring,inward}=anchor;
    const random=seeded([...id].reduce((s,c)=>Math.imul(31,s)+c.charCodeAt(0),712));
    const area=ring.slice(1).reduce((a,[x,z],i)=>a+x*ring[i][1]-z*ring[i][0],0);
    const sign=(inward?-1:1)*Math.sign(area);
    if(!sign)continue;
    const style=Math.floor(random()*4);
    for(let i=1;i<ring.length;i++){
      const [x,z]=ring[i-1],[u,v]=ring[i],length=Math.hypot(u-x,v-z);
      if(length<5.5)continue;
      const c=(u-x)/length,s=(v-z)/length;
      for(let t=2.6+2.8*random();t<length-1.6;t+=inward?6+random()*3:7+random()*6){
        const n=random(),wide=n<.55&&inward;
        const item=wide?'wall':n<.66?'hedge':n<.83?'bench':n<.91?'cycle':'flowers';
        const w=item==='wall'?Math.min(3.8,t-.6,length-t-.5):item==='hedge'?2.23:1.38;
        const d=item==='wall'?.46:item==='cycle'?.77:.66;
        for(const offset of (inward?[1.1,2.1]:anchor.order===2?[2.5,3.7]:[1.8,3.5])){
          const p={id,item,w,d,style,x:x+t*c-offset*s*sign,z:z+t*s+offset*c*sign,c,s};
          if(!clear(p,anchor))continue;
          placed.push(p);reservations.push(add(rect(p),2.6));break;
        }
      }
    }
  }
  // Test the interiors of larger residential parcels separately. A wall
  // against the kerb can still leave a broad gap well behind it. Keep each
  // little planting group aligned with the longest parcel edge and only
  // admit it on a contiguous site with a clear radius around all sides.
  for(const anchor of anchors){
    if(anchor.kind!=='land')continue;
    const {ring,id}=anchor;
    const xs=ring.map(q=>q[0]),zs=ring.map(q=>q[1]);
    const east=Math.max(...xs),south=Math.max(...zs);
    let c=0,s=0,longest=0;
    for(let i=1;i<ring.length;i++){
      const dx=xs[i]-xs[i-1],dz=zs[i]-zs[i-1],len=Math.hypot(dx,dz);
      if(len>longest){c=dx/len;s=dz/len;longest=len;}
    }
    if(longest<9)continue;
    const rand=seeded(Math.floor(longest*581));
    for(let x=Math.min(...xs)+6;x<east-4;x+=7.8)for(let z=Math.min(...zs)+6;z<south-4;z+=7.8){
      if(!inside(ring,x,z))continue;
      const p={id,item:'garden',x,z,c,s,w:2.85,d:1.77,style:Math.floor(4*rand())};
      if(!clear(p,anchor))continue;
      placed.push(p);reservations.push(add(rect(p),9));
    }
  }
  // Reuse the indexed geometry after the small props have been fixed.
  // Their original gaps control repetition. For the second pass preserve
  // the same footprints and a separate minimum buffer around each one.
  if(planCommons){
    for(const r of reservations)r.pad=1.45;
    for(const {x,z,h,r} of data.gardenPlants)if(h>2)add([[x,z]],Math.min(3,r??2));
    // Check small obstacles first, before testing the entire site outline.
    for(const cell of cells.values())cell.reverse();
    const courts=[];
    planCommons({anchors,clear,inside,openings:[],plants:data.gardenPlants,
      reserve(p,gap){courts.push(add(rect(p),gap));},
      // Large courts are already fixed. Keep all their envelopes, releasing
      // only the extra spacing that separated identical garden furniture.
      prepareBeds(){
        for(const r of reservations)r.pad=.85;
        for(const r of courts)r.pad=1.25;
        return (p,gap)=>add(rect(p),gap);
      },
    });
  }
  return placed;
}

// Illustrative planting on the unused margins of existing compounds. Never
// treat a blank background as a parcel, or follow a path as if it were a bed.
export function gapLayout(context){
  if(!context?.prepareBeds)return [];
  const {anchors,clear,openings,plants}=context,reserve=context.prepareBeds(),groups=new Map(),beds=[];
  function fit(p,anchor,rand){
    const {x,z,d}=p;
    const key=Math.floor(x/130)+','+Math.floor(z/130);
    const count=groups.get(key)??0;
    if(count>=9||!clear(p,anchor))return false;
    if(p.ground==='background'&&(d>1||anchor.kind==='building'))return false;
    p.tree=d>=1.56&&p.ground==='land'&&anchor.kind!=='commercial'&&rand()<.64?
      (d>2?4.5:3.5)+rand()*.95:0;
    // The existing trees' canopy can be wider than their ground reservation.
    if(p.tree&&plants.some(q=>q.h>=2&&
      (x-q.x)**2+(z-q.z)**2<Math.max(6.2,d+(q.r??0),d+.54*q.h*(q.spread??1))**2))p.tree=0;
    p.seed=Math.floor(rand()*0xffffffff);
    beds.push(p);
    groups.set(key,count+1);
    reserve(p,4+rand()*4);
    return true;
  }
  const rand=seeded(4948);
  for(const {p,anchor} of openings){
    if(p.item)continue;
    fit({...p},anchor,rand);
  }
  for(const anchor of anchors){
    const {kind,id,ring,inward}=anchor;
    if(kind==='road')continue;
    const area=ring.slice(1).reduce((n,[x,z],i)=>n+x*ring[i][1]-z*ring[i][0],0);
    const sign=(inward?-1:1)*Math.sign(area);
    if(!sign)continue;
    const rand=seeded([...id].reduce((a,b)=>Math.imul(33,a)^b.charCodeAt(0),981));
    const building=anchor.order===2;
    for(let i=1;i<ring.length;i++){
      const [a,b]=ring[i-1],[X,Z]=ring[i],length=Math.hypot(X-a,Z-b);
      if(length<4)continue;
      const c=(X-a)/length,s=(Z-b)/length;
      const n=Math.ceil(length/7);
      for(let j=0;j<n;j++){
        const t=(j+.5)*length/n;
        // Each shape fits the index's 5 m half diagonal. Keep low planting
        // by storefronts and clear at least 2.4 m beyond the wall itself.
        const at=(w,d,back)=>{
          const offset=d+back;
          const x=a+t*c-offset*s*sign,z=b+t*s+offset*c*sign;
          // Back-of-walk alcoves can turn across several short segments.
          // Use a consistent plot axis for small deviations from the grid.
          if(kind==='walkway'&&Math.abs(c)<.2)return {x,z,c:0,s:Math.sign(s),w,d,id};
          if(kind==='walkway'&&Math.abs(s)<.2)return {x,z,c:Math.sign(c),s:0,w,d,id};
          return {x,z,c,s,w,d,id};
        };
        const edge=inward?.4:building?2.45:1.85;
        const p=at(1.95,.68,edge);
        if(clear(p,anchor)){
          if(!fit(at(2.4,.88,edge),anchor,rand))fit(p,anchor,rand);
        }
      }
    }
  }
  return beds;
}


// Shared atlas of speckled granite and leaf clusters. A plain white corner
// takes untextured metal and timber, including all bicycle components.
const white=Array(4).fill([.98,.98]).flat();
function atlas(B,scene){
  if(!scene.getEngine().getRenderingCanvas())return;
  return paint(B,scene,'plot-finishes',512,512,c=>{
    const rand=seeded(614);
    c.fillStyle='white';c.fillRect(0,0,512,512);
    c.fillStyle='#ebebe6';c.fillRect(0,0,460,512);
    for(let i=0;i<6400;i++){
      c.fillStyle=i%3?'#58575437':'#ffffffb4';
      c.fillRect(rand()*460,rand()*165,1+rand()*4,1+rand()*3);
    }
    c.fillStyle='#464d42';c.fillRect(0,171,460,341);
    for(let i=0;i<8600;i++){
      const x=rand()*451,y=171+rand()*341,r=2+rand()*6;
      c.fillStyle=['#9ca68c','#757961','#ececd9','#b5b796','#666e57','#c8c8aa'][i%6];
      c.beginPath();c.ellipse(x,y,r,r*.58,rand()*Math.PI,0,2*Math.PI);c.fill();
    }
    // The right half of the leaf patch is reserved for flowering tips.
    for(let i=0;i<135;i++){
      const x=241+rand()*193,y=185+rand()*310;
      c.fillStyle=i%2?'#f8e7c0':'#efada3';
      for(let j=0;j<7;j++){
        c.beginPath();c.arc(x+rand()*15,y+rand()*14,1.2+rand()*2,0,2*Math.PI);c.fill();
      }
    }
  });
}
const rock=[.02,.7,.86,.7,.86,.98,.02,.98];
const leaves=[.04,.06,.42,.06,.42,.46,.04,.46];
const blooms=[.47,.028,.86,.028,.86,.62,.47,.62];

// Long, weathered edges with uneven shrub drifts. The plinth and crowns
// stay inside the same verified envelope. Trunks share street-green's LOD.
function plantBed(kit,p){
  const {w,d,c,s,x,z,y,tree}=p,rand=seeded(p.seed);
  const pt=(u,h,v)=>[x+c*u-s*v,y+h,z+s*u+c*v];
  const wild=p.ground==='land'&&d>1;
  const h=wild?.09:.19,side=p.seed%2?1:-1;
  const color=[0x577b4d,0x6e893d,0x729554,0x779574][p.seed%4];
  const rim=wild?0x697345:0xbcb3a4;
  const outline=p.seed%3===0?
    [[-.88,-.93],[-1,-.65],[-1,.68],[-.88,.93],[.88,.93],[1,.68],[1,-.65],[.88,-.93]]:
    [[-.86,-.71],[-1,-.21],[-.89,.81],[-.35,.98],[.70,.84],[1,.4],[.91,-.76],[.23,-.98]];
  const skirt=outline.map(([u,v])=>pt(u*w,-.009,v*d));
  const cap=outline.map(([u,v])=>pt(u*(w-.09),h,v*(d-.08)));
  for(let j=0;j<8;j++){
    const k=(j+1)%8;
    kit.quad(skirt[j],skirt[k],cap[k],cap[j],rim,rock,[.56,.6,.97,1]);
  }
  for(let i=1;i<7;i+=2)
    kit.quad(cap[0],cap[i],cap[i+1],cap[i+2],wild&&p.seed%3?0x839355:0x886d54,rock);
  function drift(a,b,offset,depth,height,count,tone,uv=leaves){
    let prev;
    for(let j=0;j<=count;j++){
      const t=j/count,u=(a+(b-a)*t)*w;
      const radius=depth*d*(j===0||j===count?.28:.84+rand()*.16);
      const v=(offset+(rand()-.5)*.1)*d*side;
      const top=h+height*(j===0||j===count?.28:.65+rand()*.35);
      const row=[pt(u,h-.018,v+radius),pt(u,top*.88,v+radius*.72),
        pt(u,top,v-radius*.32),pt(u,h-.018,v-radius)];
      if(prev)for(let k=0;k<3;k++){
        const lights=[[.36,.38,.9,1],[.92,1.08,1.09,.95],[.94,1,.36,.39]];
        kit.quad(prev[k],row[k],row[k+1],prev[k+1],tone,uv,lights[k]);
      }
      if(j===0||j===count)kit.quad(...(j?row.slice().reverse():row),tone,uv,.7);
      prev=row;
    }
  }
  drift(-.81,.76,.17,.46,.42+rand()*(wild?.68:.28),7,color);
  drift(-.73,.46+rand()*.32,-.38,.29,.19+rand()*.21,5,0xa5b06f,p.seed%3?blooms:leaves);
  if(d>1)drift(.26,.83,-.28,.34,.48+rand()*.33,4,tree?0x759258:0x739244);
}
function furnish(kit,p){
  const {w,c,s,item,style}=p,angle=Math.atan2(s,c);
  const random=seeded(Math.floor(p.x*2457+p.z*3));
  const pos=(u,y,v)=>[p.x+c*u-s*v,p.y+y,p.z+s*u+c*v];
  const metal=[0x394950,0x535752,0x40504d,0x465052][style];
  const stone=[0xb7aca1,0x9d9386,0xa39a90,0xaaa7a4][style];
  const wood=[0xa3693e,0x774630,0x8d6346,0x93633f][style];
  const box=(x,y,z,a,b,d,color)=>kit.box(...pos(x,y,z),a,b,d,color,angle);
  function slab(x,y,z,a,h,b,color,uv=rock){
    const corners=t=>[pos(x-a,t,z-b),pos(x-a,t,z+b),pos(x+a,t,z+b),pos(x+a,t,z-b)];
    const bot=corners(y),top=corners(y+h);
    kit.quad(...top,color,uv);
    if(!h)return;
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      kit.quad(bot[i],bot[j],top[j],top[i],color,uv,[.62,.62,1,1]);
    }
  }
  if(item==='garden'){
    slab(0,.006,0,w,.045,1.77,stone);
    const place=(item,u,v,w,d)=>{
      const [x,z]=point(p,u,v);
      furnish(kit,{...p,item,x,z,y:p.y+.051,w,d});
    };
    place('hedge',0,.91,2.23,.66);
    const side=style%2?1:-1;
    place('bench',1.42*side,-.57,1.38,.66);
    place('flowers',-1.42*side,-.57,1.38,.66);
    return;
  }
  const plant=item==='flowers'||item==='hedge';
  slab(0,.007,0,w,0,p.d,plant?0x585440:0x726d62);
  if(plant){
    const h=item==='flowers'?.42:.24;
    slab(0,.012,0,w-.09,h-.08,.51,stone);
    slab(0,h-.068,0,w-.045,.068,.55,0xd3c8b4);
    slab(0,h+.009,0,w-.15,0,.44,0x4d3e31);
    const crown=item==='hedge'?[0x78945a,0x749456,0x617c43,0x60865c][style]:
      [0xeaadb3,0xe0cf72,0xd89494,0xf0d4c1][style];
    if(item==='hedge'&&random()<.6){
      // Five connected faces across the trimmed row. The rounded shoulder
      // and slight variations in growth break up long runs in silhouette.
      let prev;
      const ht=.48+.38*random();
      for(let i=0;i<=5;i++){
        const x=(i/2.5-1)*(w-.16),r=.43+.05*random(),y=h+ht+.085*random();
        const row=[pos(x,h,.38),pos(x,y-.16,r),pos(x,y,.31),
          pos(x,y,-.31),pos(x,y-.16,-r),pos(x,h,-.38)];
        if(i===0||i===5){
          const cap=i?row.slice().reverse():row;
          kit.quad(cap[0],cap[1],cap[2],cap[3],crown,leaves);
          kit.quad(cap[0],cap[3],cap[4],cap[5],crown,leaves);
        }
        if(prev)for(let j=0;j<5;j++){
          const light=j===0?[.45,.45,.92,.92]:j===4?[.92,.92,.45,.45]:1;
          kit.quad(prev[j],row[j],row[j+1],prev[j+1],crown,leaves,light);
        }
        prev=row;
      }
      return;
    }
    const count=item==='flowers'?3:4;
    const step=(w-.16)*2/count;
    for(let j=0;j<count;j++){
      const t=(j+.5-count/2)*step,r=.44+.14*random(),height=h+r*(item==='flowers'?.7:1.2);
      const pt=(i,k,y)=>pos(t+k*step*.59*Math.cos(i*Math.PI/3),y,k*r*Math.sin(i*Math.PI/3));
      for(let i=0;i<6;i++){
        const A=pt(i,1,height-.19),B=pt(i+1,1,height-.19);
        kit.quad(pt(i,.74,h),A,B,pt(i+1,.74,h),0x617c49,leaves,[.36,.96,1,.37]);
        kit.quad(A,pt(i,.42,height),pt(i+1,.42,height),B,crown,leaves,[.84,1,1,.84]);
      }
      for(const i of [0,2])kit.quad(...[0,i+3,i+2,i+1].map(k=>pt(k,.42,height)),crown,leaves);
    }
  }else if(item==='wall'){
    const h=.71+.055*style;
    slab(0,.009,0,w-.08,.24,.22,stone);
    for(const i of [-1,0,1]){
      const x=i*(w-.29);
      slab(x,.25,0,.18,h,.18,style%2?0x986450:stone);
      slab(x,.25+h,0,.23,.089,.235,0xd3c8b4);
    }
    for(const y of [.38,.25+h*.57,.25+h*.91])box(0,y,0,2*w-.58,.053,.058,metal);
  }else if(item==='bench'){
    slab(0,.014,0,1.24,.059,.53,stone);
    for(const x of [-.77,.77]){
      box(x,.24,0,.125,.34,.42,metal);
      box(x,.59,.23,.078,.66,.066,metal);
    }
    for(const z of [-.18,0,.18])box(0,.439,z,1.99,.067,.162,wood);
    for(const h of [.68,.846])box(0,h,.179,1.99,.147,.065,wood);
  }else{
    // A parked, unbranded city bicycle. No rentals, signs or interaction.
    slab(0,.013,0,1.13,.035,.61,stone);
    for(const x of [-.87,.83]){
      box(x,.425,.275,.045,.8,.045,metal);
      box(x,.825,.275,.045,.045,.373,metal);
    }
    box(-.02,.825,.275,1.74,.045,.045,metal);
    for(const x of [-.54,.54]){
      const rim=(i,r)=>pos(x+r*Math.cos(i*Math.PI/6),.38+r*Math.sin(i*Math.PI/6),-.16);
      for(let i=0;i<12;i++){
        kit.quad(rim(i,.334),rim(i+1,.334),rim(i+1,.287),rim(i,.287),0x242b31);
        if(!(i%2))kit.quad(rim(i,.294),rim(i+.08,.294),rim(i+6,.294),rim(i+6.08,.294),0xb1b9bb);
      }
    }
    const tube=(a,h,b,H,d=.024,col=metal)=>kit.rod(pos(a,h,-.16),pos(b,H,-.16),d,col,d,4);
    const enamel=[0xb04739,0x527486,0xe3bd5e,0x4e7d6b][style];
    tube(-.54,.38,-.25,.78);tube(-.54,.38,-.11,.34);tube(-.11,.34,-.3,.93,.03,enamel);
    tube(-.11,.34,.39,.74,.033,enamel);tube(-.25,.78,.39,.74,.029,enamel);
    tube(.54,.38,.37,1.04);box(.37,1.04,-.16,.058,.045,.59,metal);
    box(-.3,.95,-.16,.23,.069,.17,0x36312c);
  }
}
export function dressPlots(B,scene,data){
  const plots=data?.plotDecor??plotLayout(data);
  if(!plots.length&&!data?.gapPlanting?.length)return [];
  const groups=new Map();
  function kitFor(p){
    const id=Math.floor(p.x/130)+','+Math.floor(p.z/130);
    if(!groups.has(id))groups.set(id,batch(B,scene,'plot-details/'+id,white));
    return groups.get(id);
  }
  for(const p of plots)furnish(kitFor(p),p);
  for(const p of data.gapPlanting??[])plantBed(kitFor(p),p);
  const material=new B.StandardMaterial('plot-material',scene);
  material.backFaceCulling=false;
  material.specularColor.set(.05,.05,.04);
  material.diffuseTexture=atlas(B,scene)??null;
  return [...groups.values()].map(kit=>{
    const mesh=kit.finish({material,receive:false});
    mesh.metadata={mapKind:'districtPlot',ground:false,illustrative:true};
    return mesh;
  });
}
