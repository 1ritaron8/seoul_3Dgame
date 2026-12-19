import {batch,paint,seeded} from './street-kit.js';

// Local plan observations, not survey dimensions. south/elementary-layout
// identifies an open central school ground, without a traced sports polygon.
// Only the two north/* polygons have separate sports_ground source outlines.
const sites=new Map([['north/middle-pitch','pitch'],['north/high-ground','track'],['way/250489312','yard']]);

function contains(ring,x,z){
  let hit=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[j],[u,v]=ring[i];
    if((b>z)!==(v>z)&&x<a+(z-b)*(u-a)/(v-b))hit=!hit;
  }
  return hit;
}

export function schoolGrounds(data){
  if(!data?.features||!data.chunks||!data.guideEdges?.length)return [];
  const result=[];
  for(const f of data.features){
    const kind=sites.get(f.id),yard=kind==='yard';
    if(!kind||f.walkable||!f.rings?.length)continue;
    if(yard?f.kind!=='school':f.kind!=='paving'||f.surfaceKind!=='sports_ground')continue;
    const ring=f.rings[0],xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
    const x0=(Math.min(...xs)+Math.max(...xs))/2,z0=(Math.min(...zs)+Math.max(...zs))/2;
    let dx=0,dz=0;
    for(let i=1;i<ring.length;i++){
      const x=ring[i][0]-ring[i-1][0],z=ring[i][1]-ring[i-1][1];
      if(Math.abs(x)>Math.abs(dx)){dx=x;dz=z;}
    }
    if(!dx)continue;
    const angle=Math.atan(dz/dx),c=Math.cos(angle),s=Math.sin(angle);
    const local=([x,z])=>[(x-x0)*c+(z-z0)*s,(z-z0)*c-(x-x0)*s];
    const a=yard?27:Math.abs(dx)*.47,b=yard?17:(Math.max(...zs)-Math.min(...zs))*.423;
    const blocks=[],points=[];
    function add(line,pad,closed=false){
      const p=line.map(local);
      if(p.every(q=>q[0]<-62-pad)||p.every(q=>q[0]>62+pad)||
        p.every(q=>q[1]<-62-pad)||p.every(q=>q[1]>62+pad))return;
      blocks.push({p,pad,closed});
    }
    add(ring,1);
    if(data.boundary)add(data.boundary,1);
    for(const other of data.features){
      if(other!==f&&other.kind!=='school'&&other.kind!=='land'&&other.rings)add(other.rings[0],1.5,true);
      for(const line of other.lines??[])add(line,3);
    }
    for(const path of data.paths??[])add(path.points,path.kind==='path'?2:4);
    for(const route of data.guideEdges)add(route.points.map(([x,,z])=>[x,z]),2.2);
    for(const {x,z,r} of data.gardenPlants??[]){
      if(Math.abs(x-x0)<65&&Math.abs(z-z0)<65)points.push([...local([x,z]),(r??1)+.45]);
    }
    for(const p of data.detailBays??[])points.push([...local(p),3.4]);
    const base=[];
    for(const chunk of data.chunks){
      if(chunk.kind!==f.kind||chunk.solid||chunk.support)continue;
      const p=chunk.positions;
      for(let i=0;i<p.length;i+=9){
        if(p[i+1]!==-.025||p[i+4]!==-.025||p[i+7]!==-.025)continue;
        base.push([local([p[i],p[i+2]]),local([p[i+3],p[i+5]]),local([p[i+6],p[i+8]])]);
      }
    }
    // Conservative test against each real edge, including re-entrant
    // building corners, so a clear centre alone cannot admit an overlap.
    const boundary=ring.map(local);
    function clear(x,z,w,d){
      if(!contains(boundary,x,z)||!base.some(t=>contains(t,x,z)))return false;
      if(data.boundary&&!contains(data.boundary,x0+c*x-s*z,z0+s*x+c*z))return false;
      for(const u of [-w,w])for(const v of [-d,d]){
        if(!base.some(t=>contains(t,x+u,z+v)))return false;
      }
      for(const [u,v,r] of points)if(Math.abs(u-x)<w+r&&Math.abs(v-z)<d+r)return false;
      for(const {p,pad,closed} of blocks){
        if(closed&&contains(p,x,z))return false;
        for(let i=1;i<p.length;i++){
          const [u,v]=p[i-1],[U,V]=p[i];
          if(Math.max(u,U)>=x-w-pad&&Math.min(u,U)<=x+w+pad&&Math.max(v,V)>=z-d-pad&&Math.min(v,V)<=z+d+pad)
            return false;
        }
      }
      return true;
    }
    let best;
    for(const scale of [1,.93,.84,.74,.64]){
      for(const x of yard?[0,3,-3,6]:[0]){
        for(const z of yard?[-13,-10,-16,-7,-19]:[0]){
          const w=a*scale,d=b*scale;
          if(w<14||d<10||!clear(x,z,w,d))continue;
          best={id:f.id,kind,x:x0+x*c-z*s,z:z0+x*s+z*c,w,d,c,s};
          break;
        }
        if(best)break;
      }
      if(best)break;
    }
    if(best)result.push(best);
  }
  return result;
}

// Grain, line wear, sport dimensions, goals and colours are illustrative.
function surface(B,scene,{kind,w,d}){
  const pitch=kind==='pitch',track=kind==='track';
  return paint(B,scene,'school-'+kind+'-ground',1024,768,c=>{
    const rand=seeded(721),tau=Math.PI*2;
    c.fillStyle=track?'#c49a71':pitch?'#bb9b6f':'#cfb38b';
    c.fillRect(0,0,1024,768);
    c.save();c.translate(512,384);c.scale(512/w,384/d);
    c.strokeStyle='#fff6ded4';c.lineWidth=.16;
    function line(x,z,X,Z){
      c.beginPath();c.moveTo(x,z);c.lineTo(X,Z);c.stroke();
    }
    function circle(x,z,r){
      c.beginPath();c.arc(x,z,r,0,tau);c.stroke();
    }
    if(track){
      const straight=w-d;
      function oval(r){
        c.beginPath();
        c.arc(straight,0,r,-Math.PI/2,Math.PI/2);
        c.arc(-straight,0,r,Math.PI/2,Math.PI*1.5);
        c.closePath();
      }
      c.fillStyle='#ae6244';oval(d-1);c.fill();
      c.fillStyle='#c79e70';oval(d-5.2);c.fill();
      for(let i=0;i<5;i++){oval(d-1.1-i);c.stroke();}
      for(let i=-1;i<=1;i+=2)line(i*straight,-d+1.1,i*straight,-d+5.1);
    }else if(pitch){
      const a=w*.81,b=d*.62,z=-d*.19;
      c.fillStyle='#92a169';c.fillRect(-a-1,z-b-1,2*a+2,2*b+2);
      for(let i=0;i<10;i+=2){
        c.fillStyle='#435f452d';c.fillRect(-a+i*a/5,z-b,a/5,2*b);
      }
      c.strokeRect(-a,z-b,2*a,2*b);circle(0,z,4.8);line(0,z-b,0,z+b);
      for(const sign of [-1,1]){
        c.strokeRect(sign*a,z-b*.46,-sign*6,b*.92);
        c.strokeRect(sign*a,z-4.1,-sign*2.4,8.2);
        c.fillStyle='#4c403947';c.fillRect(sign*a,z-2.7,sign*1.4,5.4);
      }
      const mid=d*.71,h=d*.20;
      c.fillStyle='#8f5944';c.fillRect(-10,mid-h,20,h*2);
      c.strokeRect(-10,mid-h,20,h*2);line(0,mid-h,0,mid+h);circle(0,mid,1.55);
      for(const sign of [-1,1])c.strokeRect(sign*10,mid-1.6,-sign*3.7,3.2);
    }else{
      c.strokeStyle='#ffefd47a';
      for(let i=0;i<4;i++)line(-w+3,d-3-i*1.1,w-3,d-3-i*1.1);
      for(const sign of [-1,1])line(sign*(w-3),d-3,sign*(w-3),d-6.3);
    }
    c.restore();
    for(let i=0;i<24000;i++){
      c.fillStyle=i%2?'#59452925':'#ffebbe30';
      c.fillRect(1024*rand(),768*rand(),1+rand()*4,1+rand()*2.7);
    }
    for(let i=0;i<350;i++){
      c.fillStyle=i%2?'#5c422408':'#fff5cc0c';
      c.fillRect(1024*rand(),768*rand(),20+rand()*153,2+rand()*23);
    }
  });
}

function equipment(kit,at,{w,d,c,s}){
  const white=0xf1efe3,angle=Math.atan2(s,c);
  for(const sign of [-1,1]){
    const x=sign*w*.81,z=-d*.19,end=x+sign*1.35;
    const bar=(a,b,r=.064,color=white)=>kit.rod(a,b,r,color,r,6);
    for(const side of [-1,1]){
      const t=z+side*2.6;
      bar(at(x,t),at(x,t,2.08));
      bar(at(x,t,2.08),at(end,t,.04),.036);
    }
    bar(at(x,z-2.6,2.08),at(x,z+2.6,2.08));
    bar(at(end,z-2.6,.04),at(end,z+2.6,.04),.044);
    for(let i=1;i<18;i++){
      const v=z-2.6+i*5.2/18;
      bar(at(x,v,2.08),at(end,v,.04),.011,0xa6aca0);
    }
    for(let i=1;i<8;i++){
      const a=x+(end-x)*i/8,h=2.08-2.04*i/8;
      bar(at(a,z-2.6,h),at(a,z+2.6,h),.011,0xa6aca0);
    }
    const v=d*.71;
    bar(at(sign*11,v),at(sign*11,v,3.36),.085,0x335867);
    bar(at(sign*11,v,3.31),at(sign*9.5,v,3.31),.072,0x335867);
    kit.box(...at(sign*9.5,v,3.3),.085,1.08,1.72,white,angle);
    const rim=i=>at(sign*(9.19+.23*Math.cos(i)),v+.23*Math.sin(i),3.03);
    for(let i=0;i<12;i++)bar(rim(i*Math.PI/6),rim((i+1)*Math.PI/6),.022,0xc34422);
  }
}

export function dressSchools(B,scene,data){
  const meshes=[];
  for(const plan of schoolGrounds(data)){
    const {x,z,w,d,c,s,kind,id}=plan;
    const at=(u,v,y=0)=>[x+u*c-v*s,y-.011,z+u*s+v*c];
    const floor=batch(B,scene,'school-'+kind);
    floor.quad(at(-w,-d),at(-w,d),at(w,d),at(w,-d),0xffffff,[0,1,0,0,1,0,1,1]);
    const ground=floor.finish({texture:surface(B,scene,plan),receive:false});
    ground.material.zOffsetUnits=-2;
    const shadow=scene.getTextureByName?.('district-contact');
    if(shadow&&data.bounds){
      const [a,b,u,v]=data.bounds,p=ground.getVerticesData(B.VertexBuffer.PositionKind),uv=[];
      for(let i=0;i<p.length;i+=3)uv.push((p[i]-a)/(u-a),1-(p[i+2]-b)/(v-b));
      ground.setVerticesData(B.VertexBuffer.UV2Kind,uv);
      ground.material.ambientTexture=shadow;
    }
    const local=[ground];
    if(kind==='pitch'){
      const kit=batch(B,scene,'school-sport-equipment');
      equipment(kit,at,plan);
      local.push(kit.finish({receive:false}));
    }
    for(const mesh of local){
      mesh.isPickable=false;mesh.checkCollisions=false;
      mesh.metadata={school:id,illustrative:true,ground:false};
      meshes.push(mesh);
    }
  }
  return meshes;
}
