import {batch,paint,seeded} from './street-kit.js';

// 2025 NGII B002, C005 and F004 lines selected at local build time.
// Coordinates only. Wall heights, textures and gaps are rendering estimates.
const solid=Array(4).fill([.024,.977]).flat();

function wallFinish(B,scene){
  if(!scene.getEngine().getRenderingCanvas())return;
  return paint(B,scene,'verge-stonework',512,512,c=>{
    const rand=seeded(41);
    c.fillStyle='#fff';c.fillRect(0,0,512,512);
    for(const [top,dx,dy] of [[32,85,26],[192,42,147],[352,48,74]]){
      c.fillStyle='#605d52';c.fillRect(0,top,512,153);
      for(let y=0;y<150;y+=dy)for(let x=-((y/dy)%2)*dx/2;x<512;x+=dx){
        const col=Math.floor(148+rand()*42);
        c.fillStyle=top===192?'rgb('+col+','+(col-24)+','+(col-59)+')':'rgb('+col+','+col+','+(col-6)+')';
        c.fillRect(x,top+y,dx-1.8,dy-1.8);
        c.fillStyle='#ffffff38';c.fillRect(x,top+y,dx-1.8,1.5);
      }
      for(let i=0;i<4100;i++){
        c.fillStyle=i%2?'#614f4321':'#fff5e324';
        c.fillRect(rand()*512,top+rand()*143,.5+rand()*1.6,rand()*(top===192?10:2));
      }
    }
  });
}

export function dressBorders(B,scene,data){
  if(!data?.borderRuns?.length)return [];
  const cells=new Map();
  for(const {a:[x,z],b:[X,Z],kind} of data.borderRuns){
    const w=Math.hypot(X-x,Z-z);
    if(w<2||!Number.isFinite(w))continue;
    const key=Math.floor((x+X)/224)+','+Math.floor((z+Z)/224);
    if(!cells.has(key))cells.set(key,batch(B,scene,'lot-edge/'+key,solid));
    const kit=cells.get(key),angle=Math.atan2(Z-z,X-x),u=(X-x)/w,v=(Z-z)/w;
    const at=(t,d,h)=>[x+u*t-v*d,h,z+v*t+u*d];
    const beam=(y,h,d,color)=>kit.box(...at(w/2,0,y),w,h,d,color,angle);
    if(kind==='철책'||kind==='울타리'){
      const h=kind==='철책'?1.29:.94,post=kind==='철책'?0x435953:0x67716c;
      const spans=Math.ceil(w/2.66);
      beam(.066,.18,.18,0x898881);
      for(let i=0;i<=spans;i++){
        kit.box(...at(i*w/spans,0,h*.51),.074,h,.074,post,angle);
      }
      for(const y of [.277,h-.05])beam(y,.056,.058,post);
      const bars=Math.ceil(w/.199);
      for(let j=1;j<bars;j++){
        const t=j*w/bars;
        kit.quad(at(t-.018,0,.264),at(t+.018,0,.264),at(t+.018,0,h-.035),at(t-.018,0,h-.035),post);
      }
      continue;
    }
    const board=kind==='판자담',bank=kind==='제방',stone=kind==='석축';
    const h=bank?.34:stone?.5:board?1.21:.87,depth=bank?.29:.116;
    const band=board?192:bank?352:32,low=1-(band+143)/512,high=1-(band+3)/512;
    const uv=[0,low,w/3.7,low,w/3.7,high,0,high];
    for(const d of [-depth,depth]){
      kit.quad(at(0,d,-.044),at(w,d,-.044),at(w,d,h),at(0,d,h),0xeeeae0,uv,[.57,.56,1,.96]);
    }
    beam(h+.025,.088,depth*2+.045,board?0x635445:0xa29e95);
    for(const t of [0,w])kit.box(...at(t,0,h*.5),.17,h+.038,depth*2+.024,board?0x6f6251:0x918e86,angle);
  }
  if(!cells.size)return [];
  const material=new B.StandardMaterial('boundary-masonry',scene);
  material.specularColor=B.Color3.Black();material.backFaceCulling=false;
  material.diffuseTexture=wallFinish(B,scene)??null;
  return Array.from(cells.values(),kit=>{
    const m=kit.finish({material,receive:false});
    m.metadata={mapKind:'boundaryDetail',ground:false,illustrative:true};
    return m;
  });
}

function inside(r,x,z){
  let hit=false;
  for(let i=0,j=r.length-1;i<r.length;j=i++){
    const [a,b]=r[j],[u,v]=r[i];
    if((b>z)!==(v>z)&&x<a+(z-b)*(u-a)/(v-b))hit=!hit;
  }
  return hit;
}

// Reedy cover on the existing estimated ground only. No change in water
// level and no assumed paths, park, pitches or new visitor facilities.
// Context: Guro-gu, resident proposal 630, reply on the retention basin.
export function reedBeds(data){
  const ground=data?.features?.find(f=>f.surfaceKind==='retention_basin_ground'&&f.kind==='green'&&f.walkable===false);
  if(!ground?.rings?.length||!data.guideEdges?.length||!data.chunks?.length)return [];
  const outer=ground.rings[0],xs=outer.map(p=>p[0]),zs=outer.map(p=>p[1]);
  const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...zs),bottom=Math.max(...zs);
  const shapes=[];
  const add=(r,width,closed=false,green=false)=>{
    const x=r.map(q=>q[0]),z=r.map(q=>q[1]);
    const a=Math.min(...x)-width,b=Math.max(...x)+width,c=Math.min(...z)-width,e=Math.max(...z)+width;
    if(a<=right&&b>=left&&c<=bottom&&e>=top)shapes.push({a,b,c,e,r,width,closed,green});
  };
  for(const f of data.features){
    if(f===ground)continue;
    for(const ring of f.rings??[])add(ring,3.25,true);
    for(const line of f.lines??[])add(line,4);
  }
  for(const r of ground.rings.slice(1))add(r,3,true);
  for(const p of data.paths??[])add(p.points,p.kind==='road'?8:4);
  for(const p of data.guideEdges)add(p.points.map(([x,,z])=>[x,z]),5);
  for(const {a,b} of data.borderRuns??[])add([a,b],3.1);
  for(const {positions:p,kind,solid,support} of data.chunks){
    if(kind!=='green'&&!solid&&!support)continue;
    for(let i=0;i<p.length;i+=9){
      const r=[[p[i],p[i+2]],[p[i+3],p[i+5]],[p[i+6],p[i+8]]];
      const ok=kind==='green'&&!solid&&!support&&p[i+1]===-.025&&p[i+4]===-.025&&p[i+7]===-.025;
      add(r,ok?0:3.25,true,ok);
    }
  }
  const distance=(r,x,z)=>{
    let best=Infinity;
    for(let i=1;i<r.length;i++){
      const [a,b]=r[i-1],dx=r[i][0]-a,dz=r[i][1]-b;
      const t=Math.min(1,Math.max(0,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
      best=Math.min(best,(x-a-dx*t)**2+(z-b-dz*t)**2);
    }
    return Math.sqrt(best);
  };
  const beds=[],rand=seeded(925);
  for(let z=top;z<bottom;z+=3.65)for(let x=left;x<right;x+=4.3){
    const u=x+rand()*3.7,v=z+rand()*3.23;
    if(!inside(outer,u,v))continue;
    const d=distance(outer,u,v);
    if(d<3.15)continue;
    // Irregular bands of grass with clearings between them, not uniform rows.
    const density=.37*Math.sin(u*.047+v*.117)+.42*Math.sin(u*.141-v*.039)+
      .3*Math.cos(v*.24+u*.104)+(d<12?.55:.04);
    if(density+rand()*.76<.48)continue;
    let good=false;
    for(const s of shapes){
      if(u<s.a||u>s.b||v<s.c||v>s.e)continue;
      if(s.green){if(inside(s.r,u,v))good=true;continue;}
      if((s.closed&&inside(s.r,u,v))||distance(s.r,u,v)<s.width){good=false;break;}
    }
    if(good)beds.push({x:u,z:v,r:1.34+rand()*1.52,h:.54+rand()*.69+Math.max(0,density)*.47,edge:d<11});
  }
  return beds;
}

function rushes(c){
  const rand=seeded(176);
  for(let i=0;i<3;i++){
    const base=i*120+10;
    for(let j=0;j<210;j++){
      const x=5+rand()*500,y=base+17+rand()*57+8*Math.cos(x*.06),dx=rand()*29-19;
      c.lineWidth=1+rand()*2.2;
      c.strokeStyle=['#b2ba71','#7d9655','#8d9d5b','#c8bf80','#a5b66a'][Math.floor(rand()*5)];
      c.beginPath();c.moveTo(x,base+116);c.quadraticCurveTo(x+dx*.11,y+15,x+dx,y);c.stroke();
      if(j%4===0){
        c.strokeStyle=i===2?'#dfcd96':'#c9bb86';c.lineWidth=2.4;
        c.beginPath();c.moveTo(x+dx,y);c.lineTo(x+dx-3,y-9);c.stroke();
      }
    }
  }
  for(let j=0;j<280;j++){
    const x=12+rand()*486,y=384+rand()*117;
    c.fillStyle=['#666f39','#748248','#999643','#888643'][j%4];
    c.beginPath();c.ellipse(x,y,4+rand()*10,3+rand()*5,0,0,2*Math.PI);c.fill();
  }
}

export function dressBasin(B,scene,data){
  const beds=reedBeds(data);
  if(!beds.length||!scene.getEngine().getRenderingCanvas())return [];
  const kit=batch(B,scene,'seasonal-grass'),sod=batch(B,scene,'rush-bases'),random=seeded(828);
  for(const {x,z,r,h,edge} of beds){
    const angle=random()*Math.PI;
    const shade=.5+.23*Math.sin(z*.106+x*.03)+.21*Math.cos(x*.1)+.14*(random()-.5);
    const tint=shade<.37?0xe1edca:shade>.69?0xffe5b5:0xfff7e1;
    // Give each clump a tapered grassy base, following the original floor.
    // The upper silhouette stays irregular from above as well as on foot.
    const foot=(a,f,y)=>[x+r*f*Math.cos(a),y,z+r*f*Math.sin(a)*.83];
    const height=h*(edge?.42:.24);
    const color=edge?0x899657:shade<.47?0x809452:0xa9a360;
    for(let k=0;k<7;k++){
      const a=angle+k*Math.PI*2/7,b=angle+(k+1)*Math.PI*2/7;
      sod.quad(foot(a,1,-.045),foot(a,.28,height),foot(b,.28,height),foot(b,1,-.045),
        color,undefined,[.74,1,.95,.76]);
    }
    for(let k=0;k<3;k++){
      const a=angle+k*Math.PI/3,dx=Math.cos(a)*r,dz=Math.sin(a)*r;
      const v=1-(120*k+10)/512;
      const H=h*(edge?1.39:1);
      kit.quad([x-dx,-.05,z-dz],[x+dx,-.05,z+dz],[x+dx,H,z+dz],[x-dx,H,z-dz],tint,
        [0,v-.225,1,v-.225,1,v,0,v], [.66,.71,1,1]);
    }
    // Irregular low leaves remain visible when looking down from the overpass.
    const q=r*.45;
    kit.quad([x-q,height,z-q],[x-q,height,z+q],[x+q,height,z+q],[x+q,height,z-q],tint,
      [0,.011,1,.011,1,.25,0,.25],.95);
  }
  const mesh=kit.finish({texture:paint(B,scene,'rushes',512,512,rushes),cutout:true,receive:false});
  const base=sod.finish({receive:false});
  mesh.material.emissiveTexture=mesh.material.diffuseTexture;
  mesh.material.emissiveColor.set(.17,.17,.15);
  base.material.backFaceCulling=false;
  base.metadata=mesh.metadata={mapKind:'wetlandCover',ground:false,illustrative:true};
  return [base,mesh];
}
