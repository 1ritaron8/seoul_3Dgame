import {paint,seeded} from './street-kit.js';
import {paintGroundWear} from './ground-materials.js';

// Voxelise only the visible landmark at load, after cutting the storefront
// openings. The shared local frame is in metres. The temporary 16 cm grid
// estimates how much surrounding trim blocks skylight at each vertex.
// It is discarded once the indirect shadow is folded into the vertex tint.
export function shadeLandmark(B,surfaces) {
  const solid=[],V=B.VertexBuffer;
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  for(const m of surfaces){
    if(!m.isVisible||!m.name.startsWith('Shinyeong')||m.material?.alpha!==1)continue;
    const p=m.getVerticesData(V.PositionKind),idx=m.getIndices();
    if(!p||!idx)continue;
    for(let j=0;j<p.length;j+=3){
      x0=Math.min(x0,p[j]);x1=Math.max(x1,p[j]);
      y0=Math.min(y0,p[j+1]);y1=Math.max(y1,p[j+1]);
      z0=Math.min(z0,p[j+2]);z1=Math.max(z1,p[j+2]);
    }
    solid.push({m,p,idx});
  }
  const cells=n=>Math.ceil(n/.16)+1;
  const w=cells(x1-x0),h=cells(y1-y0),d=cells(z1-z0);
  if(!solid.length||!(w*h*d<=9e6))return;
  const occupied=new Uint8Array(w*h*d);
  const index=(x,y,z)=>{
    const u=Math.floor((x-x0)/.16),v=Math.floor((y-y0)/.16),k=Math.floor((z-z0)/.16);
    return u<0||u>=w||v<0||v>=h||k<0||k>=d?-1:u+w*(v+h*k);
  };
  for(const {p,idx} of solid){
    for(let j=0;j<idx.length;j+=3){
      const a=idx[j]*3,b=idx[j+1]*3,c=idx[j+2]*3;
      const x=p[a],y=p[a+1],z=p[a+2];
      const u=p[b]-x,v=p[b+1]-y,k=p[b+2]-z;
      const U=p[c]-x,V=p[c+1]-y,K=p[c+2]-z;
      const rows=Math.ceil(Math.max(Math.hypot(u,v,k),Math.hypot(U,V,K))/.12)||1;
      const width=Math.hypot(u-U,v-V,k-K)/.12;
      for(let row=0;row<=rows;row++){
        const f=row/rows,steps=Math.ceil(f*width)||1;
        for(let q=0;q<=steps;q++){
          const t=f*q/steps,s=f-t;
          occupied[index(x+s*u+t*U,y+s*v+t*V,z+s*k+t*K)]=1;
        }
      }
    }
  }
  // Upward and lateral probes start outside the receiver voxel, so a flat
  // wall cannot shade itself. A blocker contributes only once per direction.
  const probes=[[0,1,0],[.81,.58,0],[-.81,.58,0],[0,.58,.81],[0,.58,-.81],[0,-1,0]];
  for(const {m,p} of solid){
    if(!['Miniature_ceramic_shell','Miniature_matte_vertex_color'].includes(m.material.name))continue;
    const normals=m.getVerticesData(V.NormalKind),rgb=m.getVerticesData(V.ColorKind)?.slice();
    if(!normals||rgb?.length!==p.length*4/3)continue;
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      const a=normals[i],b=normals[i+1],c=normals[i+2];
      const x=p[i]+.29*a,y=p[i+1]+.29*b,z=p[i+2]+.29*c;
      let shade=0,weight=0;
      for(const [u,v,k] of probes){
        if(a*u+b*v+c*k<-.12)continue;
        const power=v>0?1:.45;
        weight+=power;
        for(const r of [.13,.28,.46,.68,.92,1.21,1.56]){
          if(!occupied[index(x+u*r,y+v*r,z+k*r)])continue;
          shade+=power/(1+r*1.35);break;
        }
      }
      const dim=.14*Math.max(0,1-p[i+1]/2.7)+.61*shade/Math.max(.1,weight);
      rgb[j]*=1-dim;rgb[j+1]*=1-dim*.932;rgb[j+2]*=1-dim*.785;
    }
    m.setVerticesData(V.ColorKind,rgb);
  }
}

// A local, fixed contact-light atlas for the shop and the 114 approach.
// White padding and clamped UVs keep outlying streets neutral. These gradients
// are estimates of lost skylight, never used as geometry or walkable ground.
const size=1024, span=128, west=-56, north=-60;
const buildings=new Set(['commercial','building','apartment']);
// A building casts a shadow up to this height along a ray through (x,z).
// Facade panels and trees sample the same projected roof geometry at load.
export function roofShadowHeight(features){
  const dx=.49/.79,dz=.39/.79,k=1/(dx*dx+dz*dz),bins=new Map();
  const side=(x,z)=>z*dx-x*dz,along=(x,z)=>(x*dx+z*dz)*k;
  const bin=u=>Math.floor(u/8);
  for(const b of features){
    if(!(b.height>2.5)||!buildings.has(b.kind)||!b.rings?.length)continue;
    for(const ring of b.rings){
      for(let i=1;i<ring.length;i++){
        const [x,z]=ring[i-1],[X,Z]=ring[i];
        const u=side(x,z),v=side(X,Z);
        if(Math.abs(u-v)<1e-6)continue;
        const a=along(x,z),s=(along(X,Z)-a)/(v-u);
        const e={id:b.id,h:b.height,u,lo:Math.min(u,v),hi:Math.max(u,v),a,s};
        for(let j=bin(e.lo);j<=bin(e.hi);j++){
          if(!bins.has(j))bins.set(j,[]);
          bins.get(j).push(e);
        }
      }
    }
  }
  return (x,z,ignore=null)=>{
    const t=side(x,z),d=along(x,z);
    let roof=0;
    for(const e of bins.get(bin(t))??[]){
      if(e.id===ignore||t<e.lo||t>=e.hi)continue;
      const gap=d-e.a-(t-e.u)*e.s;
      if(gap>0&&gap<e.h)roof=Math.max(roof,e.h-gap);
    }
    return roof;
  };
}

const receivers=new Set(['road','sharedDrive','serviceLane','siteWalk','walkway','ramp','steps','entryPad','planting']);
const paving=new Set(['M_Walkway_Draft','M_RoadCorridor_Draft','service-court','unverified-ground']);

export function lightCoordinates(positions,world) {
  const uv=new Float32Array(positions.length/3*2);
  for(let p=0,j=0;p<positions.length;p+=3) {
    const x=positions[p],y=positions[p+1],z=positions[p+2];
    const east=x*world[0]+y*world[4]+z*world[8]+world[12];
    const south=x*world[2]+y*world[6]+z*world[10]+world[14];
    uv[j++]=(east-west)/span;
    uv[j++]=1-(south-north)/span;
  }
  return uv;
}

function shadePlan(ctx,features,trees) {
  ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);
  ctx.save();
  ctx.scale(size/span,size/span);ctx.translate(-west,-north);
  paintGroundWear(ctx,features,west,north,span);
  ctx.lineJoin='round';ctx.lineCap='round';
  const shade=(ring,width,value)=>{
    if(!ring.length)return;
    ctx.beginPath();ctx.moveTo(...ring[0]);
    for(let i=1;i<ring.length;i++)ctx.lineTo(...ring[i]);
    for(const [factor,alpha] of [[1,.04],[.55,.055],[.24,.075],[.11,.1],[.055,.13]]){
      ctx.strokeStyle='rgba(29,35,43,'+alpha*value+')';ctx.lineWidth=width*factor;ctx.stroke();
    }
  };
  for(const {kind,rings} of features){
    const large=buildings.has(kind);
    if(!large&&kind!=='planting'&&kind!=='bicycleShelter')continue;
    const ring=rings[0];
    if(!ring.some(([x,z])=>x>=west-6&&x<=west+span+6&&z>=north-6&&z<=north+span+6))continue;
    shade(ring,large?6:2.8,large?1:1.2);
  }
  // The landmark is intentionally excluded from generated district buildings.
  shade([[-19.3,-13.56],[-19.3,7.85]],5.6,1.34);
  shade([[-18.98,7.96],[17.6,-1.51]],4,1.2);
  // Subtle skirt along the timber planters and the west shop thresholds.
  for(const [a,b] of [[-8.01,-6.1],[-5.58,-3.49],[-1.09,1.28],[1.94,4.60],[5.08,7.2]])
    shade([[-19.4,a],[-19.4,b]],1.45,1.18);
  // A tree filters the hemisphere over a broad area under its canopy.
  // The separate one-shot depth map supplies the sharp direct shadow.
  for(const [x,z,h=6] of trees){
    const radius=Math.min(3.65,Math.max(1.25,h*.39));
    const reach=ctx.createRadialGradient(x,z,.24,x,z,radius);
    reach.addColorStop(0,'#24354332');reach.addColorStop(.55,'#37454b20');reach.addColorStop(1,'#47514400');
    ctx.fillStyle=reach;ctx.fillRect(x-radius,z-radius,2*radius,2*radius);
    const g=ctx.createRadialGradient(x,z,.1,x,z,2.2);
    g.addColorStop(0,'#242932a0');g.addColorStop(.22,'#272b3344');g.addColorStop(1,'#30343b00');
    ctx.fillStyle=g;ctx.fillRect(x-2.2,z-2.2,4.4,4.4);
  }
  ctx.restore();
  for(const [x,y,u,v] of [[0,0,48,0],[0,0,0,48],[size,0,size-48,0],[0,size,0,size-48]]){
    const g=ctx.createLinearGradient(x,y,u,v);
    g.addColorStop(0,'white');g.addColorStop(1,'#ffffff00');
    ctx.fillStyle=g;ctx.fillRect(0,0,size,size);
  }
}

// One shared, view-dependent approximation of sky, foliage and neighbouring
// walls in glass. No extra cameras, live reflections or network requests.
export function streetReflection(B,scene,mat){
  let sky=scene.getTextureByName('street-reflection');
  if(!sky){
    sky=paint(B,scene,'street-reflection',1024,512,c=>{
      const rand=seeded(67),g=c.createLinearGradient(0,0,0,512);
      for(const [t,col] of [[0,'#396c9f'],[.38,'#bfd9ec'],[.50,'#e9ebdf'],[.53,'#404956'],[.66,'#56636a'],[1,'#181e25']])g.addColorStop(t,col);
      c.fillStyle=g;c.fillRect(0,0,1024,512);
      // Reflect the actual sky and its warm side. In this right-handed scene
      // the reflection runs in reverse longitude and starts a half turn away.
      const skyMap=scene.getMeshByName('clear-sky')?.material?.emissiveTexture;
      if(skyMap){
        const source=skyMap.getContext().canvas;
        c.save();c.beginPath();c.rect(0,0,1024,256);c.clip();
        c.translate(512,512);c.scale(-1,-1);
        for(const x of [-1024,0])c.drawImage(source,x,0,1024,512);
        c.restore();
      }
      for(let x=0;x<1024;x+=48){
        const y=167+rand()*72;
        const bright=rand()<.4;
        c.fillStyle=bright?'#929791':'#566674';c.fillRect(x,y,46,257-y);
        c.fillStyle=bright?'#43505a':'#364452';c.fillRect(x+35,y,11,257-y);
        c.fillStyle='#3e4c57';c.fillRect(x+6,y-4,15,4);
        for(let u=x+3;u<x+44;u+=7)for(let v=y+4;v<254;v+=8){
          c.fillStyle=rand()<.18?'#b0c7ca9c':'#1e2f4091';c.fillRect(u,v,4,5);
        }
      }
      for(let i=0;i<30;i++){
        const x=1024*rand(),y=224+rand()*21;
        c.fillStyle='#2b373c';c.fillRect(x-1,y,2,264-y);
        for(let j=0;j<36;j++){
          c.fillStyle=j%3?'#243e3ddd':'#56694fa8';
          c.beginPath();c.arc(x+rand()*33-16,y+rand()*23-14,1+rand()*7,0,Math.PI*2);c.fill();
        }
      }
    });
    sky.coordinatesMode=B.Texture.EQUIRECTANGULAR_MODE;
    sky.wrapV=B.Texture.CLAMP_ADDRESSMODE;
    sky.level=.435;
  }
  mat.reflectionTexture=sky;
  const fresnel=new B.FresnelParameters();
  fresnel.leftColor.set(.96,.99,1);
  fresnel.rightColor.set(.28,.31,.34);
  fresnel.power=1.78;
  mat.reflectionFresnelParameters=fresnel;
}

export function bakeDaylight(B,scene,shadows,features,treeBases){
  if(!scene.getEngine().getRenderingCanvas())return;
  const mask=paint(B,scene,'street-occlusion',size,size,c=>shadePlan(c,features,treeBases));
  mask.coordinatesIndex=1;
  mask.wrapU=mask.wrapV=B.Texture.CLAMP_ADDRESSMODE;
  mask.anisotropicFilteringLevel=1;
  mask.gammaSpace=false;
  for(const mesh of scene.meshes){
    const kind=mesh.metadata?.mapKind;
    const mat=mesh.material;
    if(buildings.has(kind)){
      // The one-shot sun map includes the near apartment silhouette.
      if(mesh.receiveShadows&&mesh.isVisible){
        shadows.addShadowCaster(mesh,false);
        // Less open sky at the foot of a wall. Keep textures, signs and
        // the separate collision surfaces intact, including cut openings.
        if(!mesh.isVerticesDataPresent(B.VertexBuffer.ColorKind)){
          const pos=mesh.getVerticesData(B.VertexBuffer.PositionKind);
          const colors=new Float32Array(pos.length/3*4);
          for(let i=1,j=0;i<pos.length;i+=3){
            const tone=.77+.23*Math.min(1,Math.max(0,pos[i])/12);
            colors[j++]=tone;colors[j++]=tone;colors[j++]=tone;colors[j++]=1;
          }
          mesh.setVerticesData(B.VertexBuffer.ColorKind,colors);
        }
      }
      continue;
    }
    if(!mat||mat.ambientTexture?.name==='district-contact'||(!receivers.has(kind)&&!paving.has(mat.name)))continue;
    const p=mesh.getVerticesData(B.VertexBuffer.PositionKind);
    if(!p)continue;
    const m=mesh.computeWorldMatrix(true).m;
    mesh.setVerticesData(B.VertexBuffer.UV2Kind,lightCoordinates(p,m));
    mat.ambientTexture=mask;
  }
}
