import {paint,seeded,batch} from './street-kit.js';

// Surface colours, shade lengths and metal finishes are illustrative. Never
// create a walk surface from a land use, decorative canopy or road marking.
const finishes={
  land:['court',9.6,.85,.84,.81],green:['grass',8,.61,.78,.52],
  rail:['gravel',5,.84,.82,.75],school:['campus',7.2,.94,.87,.78],
  paving:['gravel',6,.81,.79,.76],water:['ripples',12,.58,.82,.91],
  trackBed:['sleepers',2.84,.29,.28,.27],track:['steel',2,.69,.66,.61],
  depotPanel:['panels',4,.75,.83,.86],noiseBarrier:['panels',3,.78,.83,.78],
  depotWall:['panels',3,.78,.78,.74],vent:['grille',1,.68,.73,.73],
  openRoof:['roof',3,.54,.68,.76],bridgeSide:['panels',2,.58,.68,.71],
  footbridge:['deck',1.6,.85,.84,.79],background:['soil',12,.65,.65,.64]
};

// Relief in the finish only. The land layer has neither walk support nor
// access information. Do not infer sidewalks or paths from the pattern.
function hardscape(c,n,campus,r){
  const size=32;
  c.fillStyle=campus?'#999286':'#817f7c';c.fillRect(0,0,n,n);
  for(let j=0;j<16;j++){
    for(let i=-1;i<16;){
      const span=campus||i===-1?1:Math.min(16-i,1+Math.floor(r()*2));
      const x=i*size+(campus&&j%2?16:0),y=j*size;
      const band=campus&&(j===0||j===1&&i%4===1);
      // Weather individual stones. An accent across the whole repeat
      // reads as a painted line every few metres on a long apartment lot.
      const v=(campus?176:168)+Math.floor(r()*16)-7-(band?16:0);
      const warm=band?12:Math.floor(r()*7)-3;
      c.fillStyle='rgb('+(v+warm+3)+','+(band?v-8:v)+','+(v-warm-5)+')';
      c.fillRect(x+.84,y+.84,span*size-1.05,size-1.05);
      c.fillStyle='#f8f3e54a';c.fillRect(x+1,y+1,span*size-2,1.2);
      c.fillStyle='#423b321f';c.fillRect(x+1,y+size-2,span*size-2,1);
      i+=span;
    }
  }
  // Exposed aggregate and small chipped corners, with no painted lane lines.
  for(let i=0;i<3400;i++){
    c.fillStyle=i%3?'#483e3326':'#fff8e34d';
    c.fillRect(i%5?r()*n:Math.floor(r()*16)*size,r()*n,.45+1.5*r(),.45+2*r());
  }
}

// Unclassified ground stays neutral. The fractured aggregate has no regular
// joints, traffic paint, footway or parking markings. Branches end inside
// the repeat, and coarse patches wrap across the texture boundary.
function aggregate(c,n,r){
  for(let i=0;i<24;i++){
    let x=65+r()*(n-130),y=65+r()*(n-130),angle=r()*Math.PI*2;
    c.beginPath();c.moveTo(x,y);
    for(let j=0;j<10;j++){
      angle+=r()*1.7-.85;
      x+=5*Math.cos(angle);y+=5*Math.sin(angle);
      c.lineTo(x,y);
      if(r()<.19){
        c.lineTo(x+8*Math.sin(angle),y-8*Math.cos(angle));c.moveTo(x,y);
      }
    }
    c.strokeStyle='#413b3338';c.lineWidth=.5+r();c.stroke();
  }
  for(let i=0;i<72;i++){
    const x=r()*n,y=r()*n,w=9+r()*65,h=w*(.34+.46*r());
    const sides=Array.from({length:15},(_,s)=>{
      const t=s*Math.PI*2/15,a=.66+r()*.34;
      return [a*w*Math.cos(t),a*h*Math.sin(t)];
    });
    c.fillStyle=['#65594218','#4a535f14','#fef5e119'][i%3];
    for(const u of [x,x<n/2?x+n:x-n])for(const v of [y,y<n/2?y+n:y-n]){
      if(u+w<0||v+h<0||u-w>n||v-h>n)continue;
      c.beginPath();
      for(const [dx,dy] of sides)c.lineTo(u+dx,v+dy);
      c.fill();
    }
  }
}

function finish(B,scene,type){
  const name='district-'+type+'-tile';
  const prev=scene.getTextureByName(name);
  if(prev)return prev;
  const yard=type==='court'||type==='campus';
  const n=yard||type==='soil'?512:256,r=seeded(2591+type.length);
  return paint(B,scene,name,n,n,c=>{
    const water=type==='ripples',grass=type==='grass',soil=type==='soil';
    const gravel=type==='gravel'||type==='sleepers';
    c.fillStyle=water?'#729ba6':grass?'#9fae7f':soil?'#a19f98':gravel?'#97958d':'#c1c3be';
    c.fillRect(0,0,n,n);
    if(yard)hardscape(c,n,type==='campus',r);
    if(soil)aggregate(c,n,r);
    if(water||grass||soil||gravel||yard){
      for(let i=0;i<(yard?110:soil?280:172);i++){
        const x=r()*n,y=r()*n,radius=(5+r()*29)*n/256;
        for(const dx of [0,x<n/2?n:-n])for(const dy of [0,y<n/2?n:-n]){
          const u=x+dx,v=y+dy;
          if(u+radius<0||v+radius<0||u-radius>n||v-radius>n)continue;
          const g=c.createRadialGradient(u,v,0,u,v,radius);
          g.addColorStop(0,i%3?'#242a340c':'#fff5cc0e');g.addColorStop(1,'#313e4000');
          c.fillStyle=g;c.fillRect(u-radius,v-radius,2*radius,2*radius);
        }
      }
      for(let i=0;i<(yard?0:water?2300:soil?7500:4800);i++){
        c.fillStyle=i%3?'#33352419':'#fbf5db31';
        const x=r()*n,y=r()*n;
        if(grass){c.beginPath();c.moveTo(x,y);c.lineTo(x+2,y-3);c.lineTo(x+1,y);c.fill();}
        else c.fillRect(x,y,water?2+r()*17:1+r()*3,water?.5+r():1+r()*2);
      }
    }
    if(type==='sleepers'){
      for(let i=0;i<4;i++){
        c.fillStyle='#453f39';c.fillRect(17,i*64+15,222,33);
        c.fillStyle='#a7a193';c.fillRect(18,i*64+15,220,26);
        c.fillStyle='#e5e0d5';c.fillRect(18,i*64+15,220,3);
      }
    }
    if(type==='grille'||type==='panels'||type==='roof'||type==='deck'){
      const count={grille:16,panels:4,roof:8,deck:8}[type];
      for(let i=0;i<n;i+=n/count){
        c.fillStyle=type==='grille'?'#434b50':'#61676d';
        if(type==='roof')c.fillRect(i,0,5,n);
        else c.fillRect(0,i,n,type==='grille'?9:type==='deck'?2:4);
        c.fillStyle='#f3f1e7';
        if(type==='roof')c.fillRect(i+5,0,3,n);
        else c.fillRect(0,i-2,n,2);
      }
      if(type!=='roof'&&type!=='deck')for(let i=0;i<n;i+=128){
        c.fillStyle='#838882';c.fillRect(i,0,3,n);
        c.fillStyle='#eeece4';c.fillRect(i+3,0,2,n);
      }
    }
    const img=c.getImageData(0,0,n,n),pixels=img.data;
    for(let j=0;j<pixels.length;j+=4){
      const s=(r()+r()-1)*(gravel?40:grass?27:yard?23:soil?30:9);
      pixels[j]+=s;pixels[j+1]+=s;pixels[j+2]+=s;
    }
    c.putImageData(img,0,0);
  });
}

// All triangles keep the generator's original coordinates and winding.
// Sleepers run across each track. On ramps the grooves follow elevation
// contours, so neighbouring triangles agree along their common edge.
export function surfaceUV(kind,p){
  const spec=finishes[kind];
  if(!spec)return;
  const uv=new Float32Array(p.length/3*2),repeat=spec[1];
  for(let i=0,j=0;i<p.length;i+=9){
    const ax=p[i+3]-p[i],ay=p[i+4]-p[i+1],az=p[i+5]-p[i+2];
    const bx=p[i+6]-p[i],by=p[i+7]-p[i+1],bz=p[i+8]-p[i+2];
    const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
    const wall=Math.abs(ny)<1e-6, slope=kind==='footbridge'&&Math.hypot(nx,nz)>.001;
    // World-anchored on both axes so even tiny triangles split across
    // neighbouring chunks keep identical joints. No per-triangle rotation.
    let u=1,v=0;
    if(kind==='trackBed'&&!wall){
      const candidates=[[ax,az],[bx,bz],[ax-bx,az-bz]];
      const [x,z]=candidates.sort(([a,b],[c,d])=>Math.abs(Math.hypot(a,b)-repeat)-Math.abs(Math.hypot(c,d)-repeat))[0];
      const len=Math.hypot(x,z)||1;
      u=x/len;v=z/len;
    }
    for(let k=i;k<i+9&&k<p.length;k+=3){
      const x=p[k],y=p[k+1],z=p[k+2];
      uv[j++]=(wall?(Math.abs(nx)>Math.abs(nz)?z:x):u*x+v*z)/repeat;
      uv[j++]=(wall?y:slope?y*4:v*x-u*z)/repeat;
    }
  }
  return uv;
}

function inside(ring,x,z){
  let hit=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[j],[u,v]=ring[i];
    if((b>z)!==(v>z)&&x<a+(u-a)*(z-b)/(v-b))hit=!hit;
  }
  return hit;
}

// Use one basis per mapped lot, including fragments split across chunks.
// Only the boundary is from the map. The paving direction, slab size and
// colour are estimates, applied per vertex without splitting a draw batch.
export function courtFinish(kind,p,features){
  if(kind!=='land'&&kind!=='school')return;
  const plots=[];
  for(const f of features){
    if(f.kind!==kind||f.walkable||!f.rings?.[0]?.length)continue;
    let len=0,dx=0,dz=0;
    const ring=f.rings[0];
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const x=ring[i][0]-ring[j][0],z=ring[i][1]-ring[j][1],span=Math.hypot(x,z);
      if(span>len){len=span;dx=x;dz=z;}
    }
    if(!len)continue;
    const seed=[...String(f.id)].reduce((a,b)=>Math.imul(a,31)+b.charCodeAt(0),0)>>>0;
    const tone=[[1.04,1,.96],[.94,.97,1.03],[.97,1,.98],[1,.95,.92],[.94,.95,.94]][seed%5];
    const scale=len*finishes[kind][1]*(.86+((seed>>>3)%8)*.04);
    plots.push({rings:f.rings,u:dx/scale,v:dz/scale,tone});
  }
  if(!plots.length)return;
  const uv=surfaceUV(kind,p),colors=new Float32Array(p.length/3*4).fill(1);
  for(let i=0;i<p.length;i+=9){
    const x=(p[i]+p[i+3]+p[i+6])/3,z=(p[i+2]+p[i+5]+p[i+8])/3;
    const hits=plots.filter(o=>o.rings.reduce((hit,r)=>hit!==inside(r,x,z),false));
    if(hits.length!==1)continue;
    const {u,v,tone}=hits[0];
    for(let j=i;j<i+9;j+=3){
      const a=p[j],b=p[j+2],k=j/3;
      uv[k*2]=a*u+b*v;uv[k*2+1]=a*v-b*u;
      colors.set(tone,k*4);
    }
  }
  return {uv,colors};
}

// A little washed grit at the outside of surveyed kerbs. Use the inward
// vector from the supporting triangle so opposite edge windings agree.
function edgeDust(c,edges){
  const r=seeded(7391);
  c.beginPath();
  for(const {x,z,u,v,tx,tz} of edges){
    const dx=u-x,dz=v-z,len=Math.hypot(dx,dz);
    if(len<1.2)continue;
    const sign=dx*tz>dz*tx?1:-1;
    for(let t=r()*14;t<len;t+=8+r()*14){
      const h=.18+r()*.39,k=h*sign/len;
      const a=x+dx*t/len+dz*k,b=z+dz*t/len-dx*k;
      c.moveTo(a,b);
      c.ellipse(a,b,.4+Math.min(len*.32,r()*2.9),h,Math.atan2(dz,dx),0,2*Math.PI);
    }
  }
  c.fillStyle='#7963462d';c.fill();
}

function plantingShade(c,{x,z,w,d,c:cos,s}){
  c.save();c.translate(x,z);c.rotate(Math.atan2(s,cos));
  c.scale(w+.26,d+.26);
  const g=c.createRadialGradient(0,0,.32,0,0,1.18);
  g.addColorStop(0,'#141e26bb');g.addColorStop(.61,'#1b28387e');g.addColorStop(1,'#162d3900');
  c.fillStyle=g;c.fillRect(-1.2,-1.2,2.4,2.4);c.restore();
}

// The fixed sun in miniature.js travels east and south as it descends.
// Project in metres, before the atlas applies its different X and Z scales.
const sunX=.49/.79,sunZ=.39/.79,reach=Math.hypot(sunX,sunZ);
const alongX=sunX/reach,alongZ=sunZ/reach;
const solidBuildings=new Set(['commercial','apartment','building','vent']);

function outline(c,ring,dx=0,dz=0){
  c.moveTo(ring[0][0]+dx,ring[0][1]+dz);
  for(let i=1;i<ring.length;i++)c.lineTo(ring[i][0]+dx,ring[i][1]+dz);
  c.closePath();
}

// All outer roofs and front-facing wall sweeps wind positively. Courtyard
// holes wind negatively. One nonzero fill therefore takes the union even
// where neighbouring towers overlap, without stacking their optical density.
function projectRoof(c,{rings,height,kind},scale){
  const solid=solidBuildings.has(kind);
  if((!solid&&kind!=='openRoof'&&kind!=='footbridge')||!Number.isFinite(height)||height<=0)return;
  const dx=height*scale*sunX,dz=height*scale*sunZ;
  for(const [index,ring] of rings.entries()){
    const area=ring.reduce((a,p,i)=>{const q=ring[(i+1)%ring.length];return a+p[0]*q[1]-q[0]*p[1];},0);
    if(!area)continue;
    const r=(area>0)===(index===0)?ring:[...ring].reverse();
    outline(c,r,dx,dz);
    if(!solid)continue; // An elevated deck or canopy has no full-height walls.
    for(let i=0;i<r.length;i++){
      const a=r[i],b=r[(i+1)%r.length];
      if((b[0]-a[0])*dz-(b[1]-a[1])*dx<=0)continue;
      c.moveTo(...a);c.lineTo(...b);c.lineTo(b[0]+dx,b[1]+dz);c.lineTo(a[0]+dx,a[1]+dz);c.closePath();
    }
  }
}

// Approximate horizontal and vertical radii from the four crown meshes.
// A projected ellipsoid stretches along the solar vector. A few notches
// between overlapping clusters leave dappled light inside its outer edge.
const crowns={round:[.34,.33],slender:[.21,.36],oval:[.29,.31],vase:[.33,.32]};
const crownNames=Object.keys(crowns);
function canopyShade(c,{x,z,h,spread=1,name},core){
  if(h<2){
    if(core)return;
    const a=x+h*sunX*.56,b=z+h*sunZ*.56,r=h*spread*.67;
    c.moveTo(a+r,b);c.arc(a,b,r,0,2*Math.PI);
    return;
  }
  const [radius,depth]=crowns[name]??crowns.round;
  const u=x+h*(1-depth)*sunX,v=z+h*(1-depth)*sunZ;
  const width=h*spread*radius,length=Math.hypot(width,h*depth*reach);
  const random=seeded(Math.imul(Math.round(x*71),1607)^Math.round(z*119));
  const rays=16;
  for(let i=0;i<rays;i++){
    const a=(i+random()*.44)*2*Math.PI/rays;
    const shell=(i%2?.87:1.05)+.17*random(),gap=.16+.48*random();
    const t=core?shell-gap:shell;
    const l=length*t*Math.cos(a),w=width*t*Math.sin(a);
    const X=u+l*alongX-w*alongZ,Z=v+l*alongZ+w*alongX;
    if(i)c.lineTo(X,Z);else c.moveTo(X,Z);
  }
  c.closePath();
}

export function castDistrictSun(c,data){
  const trees=(data.gapPlanting??[]).filter(p=>p.tree).map(({x,z,tree,d,seed})=>({
    x,z,h:tree,spread:Math.min(.92,(d-.08)/(.54*tree)),name:crownNames[seed%4]
  }));
  const plants=data.gardenPlants??[];
  c.save();
  // The landmark already has a high-resolution shadow map. Fade in the
  // district approximation across its margins; keep local contact below.
  for(const core of [false,true]){
    const shade=c.createRadialGradient(7,4,43,7,4,62);
    shade.addColorStop(0,core?'#152d4e09':'#152d4e06');
    shade.addColorStop(1,core?'#152d4e60':'#152d4e42');
    c.beginPath();
    for(const f of data.features)projectRoof(c,f,core?.982:1.015);
    for(const p of plants)canopyShade(c,p,core);
    for(const p of trees)canopyShade(c,p,core);
    c.fillStyle=shade;c.fill();
  }
  c.lineCap='round';c.strokeStyle='#24304983';c.lineWidth=.24;
  c.beginPath();
  const stem=({x,z,h})=>{
    if(h<2)return;
    c.moveTo(x,z);c.lineTo(x+h*sunX*.61,z+h*sunZ*.61);
  };
  for(const p of plants)stem(p);
  for(const p of trees)stem(p);
  c.stroke();
  // Only solid footprints block skylight at grade. Group the strokes so a
  // shared wall or an adjacent building corner never receives a second coat.
  c.beginPath();
  for(const f of data.features){
    if(!solidBuildings.has(f.kind)||f.kind==='vent')continue;
    for(const r of f.rings)if(r.length>=3)outline(c,r);
  }
  const contact=(width,tint)=>{c.lineWidth=width;c.strokeStyle=tint;c.stroke();};
  contact(8.4,'#3b476112');contact(4.6,'#2939531c');
  // At less than a metre high, vents only receive the two tight bands.
  for(const f of data.features)if(f.kind==='vent')outline(c,f.rings[0]);
  contact(2.1,'#24304532');contact(.87,'#19283662');
  c.restore();
}

// Keep the projection alongside its scene. Kerbs are batched after the mask.
const contactMaps=new WeakMap();

// A single static world texture carries estimated afternoon contact shade
// across chunk boundaries. No extra cameras, shadow passes or collision.
function daylight(B,scene,data,edges){
  const [x,z,X,Z]=data.bounds;
  const tex=paint(B,scene,'district-contact',1536,2048,c=>{
    c.fillStyle='white';c.fillRect(0,0,1536,2048);
    c.scale(1536/(X-x),2048/(Z-z));c.translate(-x,-z);
    c.lineJoin='round';
    // Large variation at world scale breaks up the repeat of the small tiles.
    const random=seeded(7128);
    for(let i=0;i<3200;i++){
      const u=x+(X-x)*random(),v=z+(Z-z)*random(),r=7+31*random();
      const g=c.createRadialGradient(u,v,0,u,v,r);
      g.addColorStop(0,i%2?'#88724629':'#52635125');g.addColorStop(1,'#80857800');
      c.fillStyle=g;c.fillRect(u-r,v-r,r*2,r*2);
    }
    const path=ring=>outline(c,ring);
    // The retention basin is a separate, approximate land cover. No park
    // paths, furniture, standing water or surveyed level can be inferred.
    // Vary its ground cover in the contact atlas, without another mesh.
    for(const f of data.features){
      if(f.surfaceKind!=='retention_basin_ground'||f.kind!=='green'||f.walkable)continue;
      const ring=f.rings[0],xs=ring.map(q=>q[0]),zs=ring.map(q=>q[1]);
      const left=Math.min(...xs),top=Math.min(...zs),w=Math.max(...xs)-left,h=Math.max(...zs)-top;
      c.save();c.beginPath();path(ring);c.clip();
      // Leave every other mapped footprint and its holes untouched.
      for(const other of data.features){
        const outer=other.rings?.[0];
        if(other===f||!outer||outer.every(([a])=>a<left)||outer.every(([a])=>a>left+w)||
           outer.every(([,b])=>b<top)||outer.every(([,b])=>b>top+h))continue;
        c.beginPath();c.rect(x,z,X-x,Z-z);
        for(const r of other.rings)path(r);
        c.clip('evenodd');
      }
      c.beginPath();path(ring);
      for(const span of [17,8,3]){
        c.lineWidth=span;c.strokeStyle='#4751412b';c.stroke();
      }
      const cover=seeded(184);
      c.globalAlpha=.43;
      for(let i=0;i<380;i++){
        const a=left+cover()*w,b=top+cover()*h,r=3+cover()**2*34;
        c.save();c.translate(a,b);c.rotate(.12+.23*cover());c.scale(1,.29+.48*cover());
        const g=c.createRadialGradient(0,0,0,0,0,r);
        g.addColorStop(0,i%3?'#4b625099':'#92653189');g.addColorStop(1,'#56523900');
        c.fillStyle=g;c.fillRect(-r,-r,2*r,2*r);
        for(let j=0;j<30;j++){
          c.fillStyle=j%2?'#46412c49':'#383f385e';
          c.fillRect((cover()-.5)*r*1.38,(cover()-.5)*r*1.38,.46+cover()*2,.45+cover());
        }
        c.restore();
      }
      c.restore();
    }
    // The paved parking surfaces are distinct from the sandy school grounds
    // even though both come from the same 'paving' mesh. Tint only the
    // traced outlines, never invent a parking space or a service road.
    for(const f of data.features){
      if(f.kind!=='paving'||f.surfaceKind!=='parking_surface'||!f.rings?.length)continue;
      c.save();c.beginPath();
      for(const ring of f.rings)path(ring);
      c.clip('evenodd');c.fillStyle='#76859a46';c.fill('evenodd');
      c.lineWidth=3;c.strokeStyle='#23374c2e';c.stroke();
      c.restore();
    }
    // Join illustrative bays to their mapped service aisle on the existing
    // lot finish. No isolated dark slabs, no extra surface or path support.
    const rows=data.courtRows??[];
    if(rows.length){
      const lots=new Set(rows.map(p=>p.lot)),aisles=new Set(rows.map(p=>p.source));
      c.save();
      c.beginPath();c.rect(x,z,X-x,Z-z);c.rect(-74,-62,140,126);c.clip('evenodd');
      c.beginPath();
      for(const f of data.features)if(lots.has(f.id))path(f.rings[0]);
      c.clip();
      c.beginPath();c.rect(x,z,X-x,Z-z);
      for(const f of data.features){
        if(!['road','walkway','crosswalk','siteWalk'].includes(f.kind))continue;
        for(const r of f.rings)path(r);
      }
      c.clip('evenodd');
      c.lineCap='round';
      c.beginPath();
      for(const p of data.paths){
        if(!aisles.has(p.id))continue;
        c.moveTo(...p.points[0]);
        for(const q of p.points.slice(1))c.lineTo(...q);
      }
      c.strokeStyle='#7182989f';c.lineWidth=7.45;c.stroke();
      c.beginPath();
      for(const p of rows){
        c.save();c.translate(p.x,p.z);c.rotate(p.angle);
        c.rect(-1.305,-2.7,2.61,5.4);c.restore();
      }
      c.fillStyle='#7a889cb9';c.fill();
      c.restore();
    }
    castDistrictSun(c,data);
    // Bake the new edges and street furniture into the same contact atlas.
    // Shading is illustrative and never enters the authoritative floor.
    c.save();
    c.lineCap='round';
    // Contact at the foot of the existing kerb, including where mapped
    // pavement borders the lower non-playable background.
    c.beginPath();
    for(const e of edges){
      c.moveTo(e.x,e.z);c.lineTo(e.u,e.v);
    }
    c.strokeStyle='#3c414816';c.lineWidth=1.85;c.stroke();
    c.strokeStyle='#1f29343b';c.lineWidth=.67;c.stroke();
    edgeDust(c,edges);
    for(const p of data.gapPlanting??[])plantingShade(c,p);
    for(const {a,b,kind} of data.borderRuns??[]){
      const open=kind==='철책'||kind==='울타리';
      c.strokeStyle=open?'#202e393d':'#1b273c63';c.lineWidth=open?.58:.89;
      c.beginPath();c.moveTo(a[0]+.21,a[1]+.17);c.lineTo(b[0]+.21,b[1]+.17);c.stroke();
    }
    for(const p of data.plotDecor??[]){
      c.save();c.translate(p.x+.17,p.z+.14);c.rotate(Math.atan2(p.s,p.c));
      c.fillStyle='#1b233654';c.fillRect(-p.w,-p.d,p.w*2,p.d*2);
      c.fillStyle='#1c283646';c.fillRect(-p.w*.86,-p.d*.67,p.w*1.72,p.d*1.34);
      c.restore();
    }
    // Draw the open slats of a trellis with the same solar vector as
    // the buildings. Low massing gets a compact contact shadow instead.
    for(const {x,z,s,c:cos,w,d,item} of data.commons??[]){
      const angle=Math.atan2(s,cos);
      c.save();c.translate(x,z);c.rotate(angle);
      c.fillStyle='#1d29363d';c.fillRect(-w-.18,-d-.18,2*w+.36,2*d+.36);
      c.fillStyle='#17223268';c.fillRect(-w+.06,-d+.06,2*w-.12,2*d-.12);
      c.restore();
      const canopy=item==='arbour',h=canopy?2.72:item==='bower'?1.34:.79;
      c.save();c.translate(x+h*.49/.79,z+h*.39/.79);c.rotate(angle);
      c.fillStyle=canopy?'#1e2c4082':'#262e3d50';
      if(canopy){
        for(let j=-7;j<=7;j++)c.fillRect(j*.34-.055,-1.74,.11,3.48);
        for(const t of [-1.36,1.36])c.fillRect(-2.61,t-.07,5.22,.14);
      }else{
        c.beginPath();c.ellipse(0,0,w,d,0,0,Math.PI*2);c.fill();
      }
      c.restore();
    }
    c.restore();
    c.strokeStyle='#30384371';c.lineCap='round';
    for(const p of data.roadFurniture??[]){
      if(p.kind==='centre'||p.kind==='dash'){
        // Faint paired wheel wear, clipped by the same clear asphalt
        // width required by the mark. No invented lane or road surface.
        c.save();
        c.strokeStyle='#423a3424';c.lineWidth=.42;
        c.translate(p.x,p.z);c.rotate(Math.atan2(p.v,p.u));
        c.beginPath();
        for(const off of [-2.31,-.87,.87,2.31]){
          c.moveTo(-p.length*.5,off);c.lineTo(p.length*.5,off);
        }
        c.stroke();c.restore();
      }else if(p.kind==='rail'){
        c.lineWidth=.19;c.beginPath();
        c.moveTo(p.x-p.u*p.length*.5+.5,p.z-p.v*p.length*.5+.43);
        c.lineTo(p.x+p.u*p.length*.5+.5,p.z+p.v*p.length*.5+.43);c.stroke();
      }else if(p.kind==='lamp'||p.kind==='parkLight'){
        c.lineWidth=.29;const span=p.kind==='lamp'?4.33:2.3;
        c.beginPath();c.moveTo(p.x,p.z);c.lineTo(p.x+span,p.z+span*.8);c.stroke();
      }
    }
    for(const p of data.courtRows??[]){
      c.save();c.translate(p.x,p.z);c.rotate(p.angle);
      if(p.occupied){
        c.fillStyle='#16263949';c.fillRect(-1.02,-2.36,2.04,4.72);
        c.fillStyle='#11182062';c.fillRect(-.78,-2.06,1.56,4.12);
      }else{
        c.fillStyle='#302b221c';c.fillRect(-.96,-1.96,.34,4);c.fillRect(.64,-1.96,.34,4);
      }
      c.restore();
    }
    for(const f of data.features){
      if(f.kind!=='railTrack'||!f.bridge)continue;
      for(const line of f.lines){
        c.beginPath();
        for(const [u,v] of line)c.lineTo(u+3,v+2.4);
        c.strokeStyle='#30394742';c.lineWidth=3.4;c.stroke();
      }
    }
    // A few boundary roads run past the mapped land. Leave a neutral margin
    // so CLAMP cannot stretch a cut shadow across the rest of such a road.
    c.beginPath();c.rect(x,z,X-x,Z-z);
    for(const [w,color] of [[9,'#ffffff40'],[6,'#ffffff80'],[3,'#ffffff']]){
      c.strokeStyle=color;c.lineWidth=w;c.stroke();
    }
  });
  tex.coordinatesIndex=1;tex.wrapU=tex.wrapV=B.Texture.CLAMP_ADDRESSMODE;
  tex.gammaSpace=false;tex.anisotropicFilteringLevel=1;
  contactMaps.set(scene,{mask:tex,bounds:data.bounds});
  return tex;
}

function shadeUV(p,[x,z,X,Z]){
  const uv=new Float32Array(p.length/3*2);
  for(let i=0,j=0;i<p.length;i+=3){
    uv[j++]=(p[i]-x)/(X-x);uv[j++]=1-(p[i+2]-z)/(Z-z);
  }
  return uv;
}

// Cancel interior triangle seams across chunks before dressing the boundary.
// A vertical reveal only joins the existing sidewalk lip to the backdrop.
// The narrow top lies on the paved side of its originating triangle.
export function curbEdges(chunks){
  const edges=new Map();
  for(const {kind,positions:p} of chunks){
    if(kind!=='walkway')continue;
    for(let i=0;i<p.length;i+=9){
      for(let k=0;k<3;k++){
        const a=i+3*k,b=i+3*((k+1)%3),c=i+3*((k+2)%3);
        const x=p[a],y=p[a+1],z=p[a+2],u=p[b],v=p[b+2];
        const dx=u-x,dz=v-z,len=Math.hypot(dx,dz);
        if(len<.08||y!==p[b+1])continue;
        const key=dx>0||(!dx&&dz>0)?[x,z,u,v].join():[u,v,x,z].join();
        if(edges.has(key)){edges.set(key,null);continue;}
        const cx=p[c]-x,cz=p[c+2]-z;
        const cross=dx*cz-dz*cx;
        if(Math.abs(cross)<1e-7)continue;
        // Interpolate toward the opposite corner, staying strictly inside.
        const ratio=Math.min(.3,.13*len/Math.abs(cross),.34/(Math.hypot(cx,cz)||1));
        edges.set(key,{x,y,z,u,v,tx:cx*ratio,tz:cz*ratio,ratio});
      }
    }
  }
  return [...edges.values()].filter(Boolean);
}

export function curbMeshes(B,scene,chunks,edges=curbEdges(chunks)){
  const groups=new Map(),mat=new B.StandardMaterial('kerb-granite',scene);
  const light=contactMaps.get(scene);
  mat.backFaceCulling=false;mat.twoSidedLighting=true;mat.specularColor.set(.02,.02,.02);
  mat.diffuseColor.set(.71,.71,.71);
  mat.emissiveColor.set(.085,.09,.103);
  if(light)mat.ambientTexture=light.mask;
  if(edges.length&&scene.getEngine().getRenderingCanvas()){
    mat.diffuseTexture=paint(B,scene,'kerb-finish',128,64,c=>{
      const r=seeded(637);
      c.fillStyle='#efede7';c.fillRect(0,0,128,64);
      for(let i=0;i<1350;i++){
        c.fillStyle=i%2?'#50535a40':'#a48d783d';
        c.fillRect(128*r(),64*r(),r()*1.9,.78+r());
      }
      c.fillStyle='#6b6964';c.fillRect(0,0,1.6,64);
      c.fillStyle='#ffffff';c.fillRect(2,0,1.2,64);
    });
  }
  for(const {x,y,z,u,v,tx,tz,ratio} of edges){
    const key=Math.floor((x+u)/300)+','+Math.floor((z+v)/300);
    if(!groups.has(key))groups.set(key,batch(B,scene,'kerb/'+key));
    const kit=groups.get(key),top=y+.004;
    const color=[0xb7b6ae,0xc2c0bc,0xaba9a5][Math.abs(Math.trunc(10*(x+z)))%3];
    const blocks=Math.max(1,Math.round(Math.hypot(u-x,v-z)));
    kit.quad([x,-.19,z],[u,-.19,v],[u,top,v],[x,top,z],color,[0,0,blocks,0,blocks,1,0,1],[.68,.68,.97,.97]);
    kit.quad([x,top,z],[u,top,v],[u+tx-(u-x)*ratio,top,v+tz-(v-z)*ratio],
      [x+tx,top,z+tz],color,[0,1,blocks,1,blocks,.6,0,.6],[1,1,.88,.88]);
  }
  return Array.from(groups.values(),g=>{
    const mesh=g.finish({material:mat,receive:false});
    if(light){
      const p=mesh.getVerticesData(B.VertexBuffer.PositionKind);
      mesh.setVerticesData(B.VertexBuffer.UV2Kind,shadeUV(p,light.bounds));
    }
    return mesh;
  });
}

export function dressDistrict(B,scene,data,materials,meshes,edges){
  if(!scene.getEngine().getRenderingCanvas()||!data.bounds)return;
  const [x,z,X,Z]=data.bounds;
  // Only a backdrop for unmapped lots. Lower than the service lane, water,
  // sidewalks and street GLB, absent from all picking and support sets.
  const backdrop=batch(B,scene,'district-background');
  backdrop.quad([x,-.19,z],[x,-.19,Z],[X,-.19,Z],[X,-.19,z],0xffffff);
  const floor=backdrop.finish({receive:false});
  materials.background=floor.material;floor.metadata={mapKind:'background',ground:false};
  meshes.push(floor);
  const mask=daylight(B,scene,data,edges??curbEdges(data.chunks));
  const shaded=new Set(['background','green','rail','land','school','paving','water','walkway','road','crosswalk','trafficPaint','trackBed','allotment']);
  for(const [name,[type,,r,g,b]] of Object.entries(finishes)){
    const mat=materials[name];if(!mat)continue;
    mat.diffuseTexture=finish(B,scene,type);
    mat.diffuseColor.set(r,g,b);
    if(name==='water'){mat.specularColor.set(.22,.28,.29);mat.specularPower=44;}
    if(name==='track')mat.specularColor.set(.29,.28,.23);
  }
  // Avoid flicker where two cartographic layers are coplanar.
  for(const [name,bias] of Object.entries({land:4,green:3,school:2,rail:1,paving:0,trackBed:-1,track:-2}))
    materials[name].zOffsetUnits=bias;
  // Land and car park triangles share the exact -25 mm plane. A small
  // slope-dependent offset keeps long diagonals stable at oblique angles.
  // No change to the map vertices, ground level or depth of walkable faces.
  materials.land.zOffset=.18;
  materials.school.zOffset=.09;
  for(const mesh of meshes){
    const k=mesh.metadata?.mapKind;
    if(!finishes[k]&&!shaded.has(k))continue;
    const p=mesh.getVerticesData(B.VertexBuffer.PositionKind);
    const court=mesh.metadata.ground?null:courtFinish(k,p,data.features);
    const uv=court?.uv??surfaceUV(k,p);
    if(court)mesh.setVerticesData(B.VertexBuffer.ColorKind,court.colors);
    if(uv)mesh.setVerticesData(B.VertexBuffer.UVKind,uv);
    if(shaded.has(k)){
      mesh.setVerticesData(B.VertexBuffer.UV2Kind,shadeUV(p,data.bounds));
      mesh.material.ambientTexture=mask;
    }
  }
}
