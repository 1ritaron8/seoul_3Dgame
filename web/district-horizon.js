import {batch,paint,seeded} from './street-kit.js';

// Only a distant backdrop. No address, survey height, entrance, walkable
// parcel, land use or building record is inferred outside the district.
// Distances and exclusions use the same projection as the local map.
function shape(points,line=false,pad=0){
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
  return {points,line,x:Math.min(...xs)-pad,z:Math.min(...zs)-pad,
    X:Math.max(...xs)+pad,Z:Math.max(...zs)+pad,pad};
}
function clearance(s,x,z,r){
  if(x<s.x-r||x>s.X+r||z<s.z-r||z>s.Z+r)return true;
  const pts=s.points,rr=(r+s.pad)**2;
  let inside=false;
  for(let i=s.line?1:0,j=s.line?0:pts.length-1;i<pts.length;j=i++){
    const [a,b]=pts[j],[u,v]=pts[i],dx=u-a,dz=v-b;
    if(!s.line&&(b>z)!==(v>z)&&x<a+(z-b)*dx/dz)inside=!inside;
    const t=Math.min(1,Math.max(0,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
    if((x-a-t*dx)**2+(z-b-t*dz)**2<rr)return false;
  }
  return !inside;
}

export function horizonLayout(data){
  if(data?.bounds?.length!==4||!data.boundary?.length||!data.features?.length)return [];
  const [left,top,right,bottom]=data.bounds;
  const district=shape(data.boundary),keep=[],parks=[],sites=[],random=seeded(4338);
  for(const f of data.features){
    // Use only the two riverside parks already identified by street-green.
    // A green polygon alone can also represent a pool or a retention basin.
    const park=f.kind==='green'&&!f.walkable&&['way/748894928','way/778429279'].includes(f.id);
    if(f.rings?.[0])(park?parks:keep).push(shape(f.rings[0],false,f.kind==='road'?8:3));
    for(const hole of f.rings?.slice(1)??[])keep.push(shape(hole));
    for(const l of f.lines??[])keep.push(shape(l,true,7));
  }
  for(const p of data.paths??[])keep.push(shape(p.points,true,p.kind==='road'?14:4));
  const usable=(x,z,r)=>clearance(district,x,z,r)&&!clearance(district,x,z,205)&&
    keep.every(s=>clearance(s,x,z,r))&&sites.every(p=>(x-p.x)**2+(z-p.z)**2>(p.r+r)**2);
  // Similar massing and orientation in contiguous blocks. A circular
  // envelope includes all roof and balcony overhangs at any rotation.
  for(let i=left-180;i<right+200;i+=47)for(let j=top-180;j<bottom+200;j+=42){
    if(random()<.13)continue;
    const x=i+random()*11,z=j+random()*12;
    const block=seeded(3103+Math.floor(i/160)*241+Math.floor(j/170)*19);
    const angle=(block()-.5)*.79+(block()>.64?Math.PI/2:0);
    const high=block()>.39;
    const w=19+random()*17,d=11+random()*7,r=Math.hypot(w,d)/2+2;
    if(!usable(x,z,r+13)||!parks.every(s=>clearance(s,x,z,r+13)))continue;
    const floors=high?12+Math.floor(block()*10+random()*5):3+Math.floor(random()*6);
    sites.push({kind:'mass',x,z,w,d,r,angle,floors,tone:Math.floor(block()*5)});
  }
  for(let i=left-95;i<right+115;i+=14)for(let j=top-95;j<bottom+115;j+=13){
    const x=i+random()*11,z=j+random()*10,r=3.6+random()*3;
    if(random()<.46||clearance(district,x,z,112)||!usable(x,z,r+2))continue;
    sites.push({kind:'copse',x,z,r,h:r*(1.37+random()*.87)});
  }
  return sites;
}

// Babylon follows the eye on all three axes for infiniteDistance. Keep
// horizontal tracking, but anchor the foot of the painted skyline at
// walking height to meet the ground even from bridges and aerial views.
// The original sky radius (300 m) encloses the full 0.5–150 m flight range.
export function anchorHorizon(scene,dome){
  if(!dome?.infiniteDistance)return;
  const update=()=>{
    const y=scene.activeCamera?.position.y??0;
    dome.position.y=-Math.max(0,Math.min(y,150)-1.8);
  };
  update();
  const handle=scene.onBeforeRenderObservable.add(update);
  dome.onDisposeObservable.addOnce(()=>scene.onBeforeRenderObservable.remove(handle));
}

// Wrap the azimuth exactly. In the existing UV convention +Y points up
// the sky when drawing into this canvas.
function skyline(B,scene){
  const dome=scene.getMeshByName('clear-sky'),sky=dome?.material;
  if(!sky||sky.emissiveTexture?.name!=='clear-day-sky')return;
  // Paint the skyline onto the original sky, without keeping two large
  // canvases and two mip chains resident throughout the walk.
  const texture=sky.emissiveTexture,c=texture.getContext(),n=c.canvas.width;
  c.save();
  try{
    c.translate(0,n/4);
    const tau=2*Math.PI/n;
    for(let j=0;j<3;j++){
      const r=seeded(550+j);
      c.beginPath();c.moveTo(0,-6);
      for(let i=0;i<=n;i++){
        const a=i*tau;
        let y=33-8*j+Math.sin(a*2.0+1.2)*6.5;
        for(let k=0;k<7;k++)y+=Math.sin(a*((3+j)<<k)+4.72*j+2*k)*9/(1.71**k);
        c.lineTo(i,Math.max(4,y)+r()*.68);
      }
      c.lineTo(n,-6);c.closePath();
      const ridge=c.createLinearGradient(0,0,0,44);
      ridge.addColorStop(0,'#b3c8d2');
      ridge.addColorStop(1,['#96adc1','#829eaf','#7794a1'][j]);
      c.fillStyle=ridge;c.fill();
    }
    for(let j=0;j<3;j++){
      const r=seeded(571+j);
      // Draw across both ends of the panorama with the same seed.
      for(let x=0;x<n;){
        const h=Math.floor(4+r()*10+(7+5*j)*(.6+.5*Math.sin(x*tau*11+j))*(r()<.35?1:.16));
        const w=Math.round(3+r()*(5+2*j)),cap=r()<.6;
        const tint=119+Math.round(r()*40)+(2-j)*10;
        for(const u of [x,x-n]){
          c.fillStyle='rgb('+tint+','+(tint+13)+','+(tint+23)+')';
          c.fillRect(u,-4,w,h+4);
          if(cap)c.fillRect(u+1,h,Math.ceil(w*.44),1.5);
          c.fillStyle='#435b6c78';c.fillRect(u+w*.71,0,w*.29,h);
          c.fillStyle='#344b5d50';
          for(let y=2;y<h-1;y+=2.2)c.fillRect(u+.6,y,w*.59,.84);
        }
        x+=w+Math.floor(r()*7);
      }
    }
    c.fillStyle='#738f8e';
    for(let x=0;x<n;x++)c.fillRect(x,-5,1,7+3*Math.sin(x*tau*43)**2+2*Math.cos(x*tau*231));
    const g=c.createLinearGradient(0,-7,0,31);
    g.addColorStop(0,'#aec3d2');g.addColorStop(.24,'#aec3d268');g.addColorStop(1,'#aec3d200');
    c.fillStyle=g;c.fillRect(0,-7,n,38);
    c.fillStyle='#aec3d2';c.fillRect(0,-n/4,n,n/4-7);
  }finally{c.restore();}
  texture.update();
  texture.name='district-haze';
  anchorHorizon(scene,dome);
}

function apartment(kit,p){
  const {x,z,w,d,angle,floors,tone}=p,h=floors*3.06;
  const c=Math.cos(angle),s=Math.sin(angle);
  const pt=(u,v,y)=>[x+c*u-s*v,y,z+s*u+c*v];
  const color=[0xdacdb7,0xc4cccf,0xd7d6cb,0xcbbdb5,0xb7bfc1][tone];
  const base=[pt(-w/2,-d/2,-.32),pt(w/2,-d/2,-.32),pt(w/2,d/2,-.32),pt(-w/2,d/2,-.32)];
  for(let i=0;i<4;i++){
    const a=base[i],b=base[(i+1)%4],u=Math.round((i%2?d:w)/4);
    const light=[.99,.76,.65,.88][i];
    kit.quad(a,b,[b[0],h,b[2]],[a[0],h,a[2]],color,[0,0,u,0,u,floors,0,floors],
      [.54*light,.54*light,light,light]);
  }
  kit.box(x,h,z,w+.48,.62,d+.48,0xc6c9c1,angle);
  kit.box(x,h+1.36,z,w*.41,2.65,d*.54,0xaaaeb1,angle);
}
function copse(kit,p,random){
  const {x,z,r,h}=p;
  for(let i=0;i<3;i++){
    const a=i*2.094+random()*.44,u=x+Math.cos(a)*r*.42,v=z+Math.sin(a)*r*.42;
    const b=r*.57,H=h*(.65+random()*.35);
    kit.box(u,H*.21-.2,v,.33,H*.46+.4,.33,0x554d49);
    const color=[0x4a6a50,0x667750,0x536756,0x748156][Math.floor(random()*4)];
    const point=(t,scale,y)=>[u+b*scale*Math.cos(t),H*y,v+b*scale*Math.sin(t)];
    for(let k=0;k<6;k++){
      const t=k*Math.PI/3,T=(k+1)*Math.PI/3;
      kit.quad(point(t,.46,.24),point(T,.46,.24),point(T,1,.57),point(t,1,.57),color,undefined,[.47,.51,.91,.9]);
      kit.quad(point(t,1,.57),point(T,1,.57),point(T,.7,.86),point(t,.7,.86),color,undefined,[.9,.91,1.09,1.09]);
      kit.quad(point(t,.7,.86),point(T,.7,.86),point(T,0,1),point(t,0,1),color,undefined,[1.09,1.09,1.2,1.2]);
    }
  }
}

export function dressHorizon(B,scene,data){
  const sites=horizonLayout(data);
  if(!sites.length)return [];
  const solid=[.1,.1,.1,.1,.1,.1,.1,.1];
  const groups=new Map(),random=seeded(92);
  function group(x,z){
    const key=Math.floor(x/420)+'/'+Math.floor(z/420);
    if(!groups.has(key))groups.set(key,batch(B,scene,'district-horizon/'+key,solid));
    return groups.get(key);
  }
  for(const p of sites){
    const kit=group(p.x,p.z);
    if(p.kind==='mass')apartment(kit,p);else copse(kit,p,random);
  }
  // Extend only below the existing rectangular backdrop, outside the
  // playable bounds. Avoid a floating road at the camera's far limit.
  const [x,z,X,Z]=data.bounds;
  for(const [u,v,U,V] of [[x-300,z-300,X+300,z],[x-300,Z,X+300,Z+300],[x-300,z,x,Z],[X,z,X+300,Z]]){
    const kit=group((u+U)/2,(v+V)/2);
    kit.quad([u,-.25,v],[u,-.25,V],[U,-.25,V],[U,-.25,v],0x89897c);
  }
  const material=new B.StandardMaterial('horizon-matte',scene);
  material.specularColor=B.Color3.Black();material.backFaceCulling=false;
  // Match the painted skyline behind these distant shapes. The street
  // fog otherwise makes them solid white cutouts against the darker hills.
  material.fogEnabled=false;
  material.useEmissiveAsIllumination=true;
  material.diffuseColor.set(.38,.371,.356);
  material.emissiveColor.set(.386,.467,.518);
  if(scene.getEngine().getRenderingCanvas()){
    skyline(B,scene);
    material.diffuseTexture=paint(B,scene,'horizon-window',64,64,c=>{
      c.fillStyle='#ffffff';c.fillRect(0,0,64,64);
      c.fillStyle='#bdc3c2';c.fillRect(0,0,64,4);
      c.fillStyle='#636d78';c.fillRect(5,12,54,35);
      c.fillStyle='#91a3b5';c.fillRect(6,17,52,19);
      c.fillStyle='#bfc6cc';
      for(let k=0;k<3;k++)c.fillRect(16+k*14,12,2,34);
      c.fillRect(5,35,54,2);c.fillStyle='#dddcd5';c.fillRect(0,50,64,3);
    });
  }
  return Array.from(groups.values(),kit=>{
    const mesh=kit.finish({material,receive:false});
    mesh.metadata={mapKind:'horizon',ground:false,illustrative:true};
    return mesh;
  });
}
