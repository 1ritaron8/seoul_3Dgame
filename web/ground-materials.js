import {paint, seeded} from './street-kit.js';

// These repeat lengths and finishes are visual estimates in metres. Geometry
// and walkable extents still come exclusively from the source meshes.
// Broad, weak highlights on polished aggregate, shorter glints on individual
// stone bevels, near-matte cement. The GLB and district share the colour maps.
const asphalt = {name:'aggregate', repeat:3.84, size:512, tint:[104,105,106],
  roughness:.81,specular:[.036,.04,.048],power:11};
const blocks = {name:'pavers', repeat:2.4, size:512, tint:[166,161,153],
  roughness:.75,specular:[.024,.025,.028],power:24};
const concrete = {name:'cast-concrete', repeat:1.6, size:256, tint:[172,170,164],
  roughness:.92,specular:[.012,.013,.014],power:14};
const ground = new Map([
  ['road',asphalt], ['sharedDrive',asphalt], ['serviceLane',asphalt],
  ['walkway',blocks], ['siteWalk',blocks], ['ramp',blocks],
  ['entryPad',concrete], ['steps',concrete], ['riser',concrete], ['footbridge',concrete]
]);

// Broad variations live in the existing world-space contact atlas. Keep marks
// soft and low-contrast: these are wear estimates, never lines or kerbs.
export function paintGroundWear(ctx,features,west,north,span){
  const random=seeded(6492);
  function stain(x,z,angle,length,width,alpha){
    ctx.save();
    ctx.translate(x,z);ctx.rotate(angle);ctx.scale(length,width);
    const g=ctx.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,'rgba(72,62,52,'+alpha+')');
    g.addColorStop(.58,'rgba(78,67,64,'+alpha*.52+')');
    g.addColorStop(1,'rgba(78,67,64,0)');
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  ctx.save();
  // A single non-repeating dust layer over the shop approach and court.
  for(let i=0;i<210;i++){
    const length=1.2+random()*4.8;
    stain(west+6+random()*(span-12),north+6+random()*(span-12),
      random()*Math.PI,length,length*(.22+random()*.64),.05+random()*.105);
  }
  // Traces of dirt collect just inside existing paving edges. Avoid internal
  // splits of the road network and never draw over unverified polygons.
  const kinds=new Set(['sharedDrive','serviceLane','siteWalk','entryPad','ramp']);
  for(const {kind,rings,centerline} of features){
    if(!kinds.has(kind)||!rings?.[0]?.length)continue;
    const ring=rings[0];
    if(!ring.some(([x,z])=>x>west&&x<west+span&&z>north&&z<north+span))continue;
    ctx.save();ctx.beginPath();
    for(const points of rings){
      if(points.length<3)continue;
      ctx.moveTo(...points[0]);
      for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);
      ctx.closePath();
    }
    ctx.clip('evenodd');
    for(const [width,alpha] of [[.72,.045],[.34,.055],[.14,.095]]){
      ctx.strokeStyle='rgba(83,70,55,'+alpha+')';
      ctx.lineWidth=width;ctx.stroke();
    }
    // Broken deposits along the perimeter soften the continuous clean rim.
    // Use the ring's own tangents so dust turns with the paving at a corner.
    for(let i=1;i<ring.length;i++){
      const [x,z]=ring[i-1],[u,v]=ring[i];
      const dx=u-x,dz=v-z,len=Math.hypot(dx,dz);
      for(let k=random()*.9;k<len;k+=.48+random()*1.1){
        stain(x+dx*k/len,z+dz*k/len,Math.atan2(dz,dx),
          .22+random()*.85,.08+random()*.32,.09+random()*.18);
      }
    }
    if(kind==='sharedDrive'||kind==='serviceLane'){
      for(let i=1;i<(centerline?.length??0);i++){
        const [x,z]=centerline[i-1],[u,v]=centerline[i];
        const dx=u-x,dz=v-z,angle=Math.atan2(dz,dx),length=Math.hypot(dx,dz);
        // Faded tyre wear follows existing lane axes. Avoid a solid stripe or
        // an implied lane division. Skip coincident and very short segments.
        for(let s=.6;s<length;s+=.94+random()*1.13){
          const drift=(random()-.5)*.35;
          for(const offset of [drift-.78,drift+.78]){
            const a=x+(dx*s-dz*offset)/length,b=z+(dz*s+dx*offset)/length;
            stain(a,b,angle,1.7+random()*1.8,.3+random()*.45,.055+random()*.064);
            if(random()<.68)stain(a,b,angle,.4+random()*1.13,.15+random()*.1,.085+random()*.11);
          }
        }
      }
    }
    ctx.restore();
  }
  ctx.restore();
}

export function groundUV(kind, positions) {
  const finish=ground.get(kind);
  if(!finish)return;
  const uv=[];
  // District triangles carry absolute metre coordinates. Using one projection
  // for the GLB and the chunks also aligns the 2.4 m paving on the shop aprons.
  for(let i=0;i<positions.length;i+=9) {
    let axis=0,top=0;
    if(kind==='riser'){
      const span=k=>Math.max(Math.abs(positions[i+k]-positions[i+3+k]),Math.abs(positions[i+k]-positions[i+6+k]));
      if(span(2)>span(0))axis=2;
      // Place the narrow concrete reveal just under the actual nosing.
      top=Math.max(positions[i+1],positions[i+4],positions[i+7]);
    }
    for(let j=i;j<Math.min(i+9,positions.length);j+=3){
      const v=kind==='riser'?positions[j+1]-top:-positions[j+2];
      uv.push(positions[j+axis]/finish.repeat,v/finish.repeat);
    }
  }
  return uv;
}

// Periodic value noise. Interpolate each coarse sample over many texels so
// the seams wrap and a distant road retains subtle variations after mipmapping.
function noise(size, cells, random) {
  const grid=new Float32Array(cells*cells);
  for(let i=0;i<grid.length;i++)grid[i]=random()*2-1;
  const first=new Uint16Array(size), next=new Uint16Array(size), t=new Float32Array(size);
  for(let i=0;i<size;i++){
    const u=i*cells/size;
    first[i]=Math.floor(u);
    next[i]=(first[i]+1)%cells;
    const v=u-first[i];
    t[i]=v*v*(3-2*v);
  }
  const image=new Float32Array(size*size);
  for(let y=0;y<size;y++){
    const a=first[y]*cells,b=next[y]*cells;
    for(let x=0;x<size;x++){
      const left=grid[a+first[x]]*(1-t[y])+grid[b+first[x]]*t[y];
      const right=grid[a+next[x]]*(1-t[y])+grid[b+next[x]]*t[y];
      image[y*size+x]=left+(right-left)*t[x];
    }
  }
  return image;
}

const clamp=x=>Math.max(0,Math.min(1,x));

function surface(ctx,finish,heights) {
  const {size,tint}=finish,random=seeded(379);
  const pixels=ctx.createImageData(size,size), color=pixels.data;
  const wear=noise(size,5,random),patch=noise(size,23,random);
  const chips=noise(size,73,random),stone=noise(size,Math.floor(size/3),random);
  // Nominal stretcher-bond blocks. Use a small family of stone colours and
  // shallow chamfers instead of a dark, uniform wire grid at walking height.
  const cols=10,rows=20;
  const tones=Float32Array.from({length:cols*rows},()=>random()*16-8);
  const ochre=Float32Array.from({length:cols*rows},()=>random()*10-5);
  for(let y=0,i=0;y<size;y++){
    const sy=(y+.5)/size*rows,row=Math.floor(sy);
    for(let x=0;x<size;x++,i++){
      const grit=random()+random()-1;
      const mineral=stone[i]*.83+chips[i]*.17;
      // Intermittent exposed stones and small pockets in the binder. These
      // couple colour to relief rather than overlaying uniform pixel noise.
      const fleck=clamp((mineral+grit*.22-.42)*3);
      const pit=clamp((-mineral-grit*.15-.47)*3);
      let tone=patch[i]*4+chips[i]*4+stone[i]*4+grit*6;
      let warm=0;
      if(finish===asphalt){
        // Keep the 3.84 m texture quiet at a distance. Large-scale wear is
        // non-repeating in the district and street contact maps.
        const binder=clamp((-patch[i]*.68-chips[i]*.32-wear[i]*.12-.18)*3.5);
        const quartz=fleck*(1-binder*.63);
        warm=wear[i]*1.8+chips[i]*2+quartz*4;
        tone+=wear[i]*2.4+quartz*20-pit*10-binder*5;
        heights[i]=stone[i]*.074+grit*.03+quartz*.081-pit*.068-binder*.032;
      }else if(finish===blocks){
        const sx=(x+.5)/size*cols+(row%2)*.5,col=Math.floor(sx);
        const index=row*cols+(col%cols);
        const dx=Math.abs(sx-col-.5)*2,dy=Math.abs(sy-row-.5);
        const edge=Math.min(1-dx,.5-dy)-Math.max(0,dx+dy-1.39)*.42;
        const chip=clamp((.18-edge)*7)*clamp((-chips[i]-patch[i]*.49-.31)*3);
        const bevel=clamp((edge-.006+patch[i]*.009+stone[i]*.012-chip*.044)*15);
        const lip=clamp(1-Math.abs(edge-.09)*21)*bevel;
        warm=ochre[index]+wear[i]*3+fleck*2.5;
        tone+=tones[index]+wear[i]*7+fleck*9-pit*6+lip*5-(1-bevel)*(41+chips[i]*7);
        heights[i]=bevel*.35+stone[i]*.038+grit*.021+lip*.03-pit*.045;
      }else{
        // Fine pores, a worn concrete joint and its narrow light-catching lip.
        const edge=Math.min(x,y,size-1-x,size-1-y)+patch[i]*.4;
        const seam=clamp(1-edge/1.3),lip=clamp(1-Math.abs(edge-1.7)/1.4);
        warm=patch[i]*2;
        tone+=wear[i]*6+fleck*7-pit*10+(grit<-.78?-14:0)-seam*21+lip*6;
      }
      color[i*4]=tint[0]+tone+warm;
      color[i*4+1]=tint[1]+tone;
      color[i*4+2]=tint[2]+tone-warm;
      color[i*4+3]=255;
    }
  }
  ctx.putImageData(pixels,0,0);
}

function normals(ctx,size,heights){
  const pixels=ctx.createImageData(size,size),color=pixels.data;
  for(let y=0,i=0;y<size;y++){
    const top=((y+size-1)%size)*size,bottom=((y+1)%size)*size;
    for(let x=0;x<size;x++,i++){
      const dx=heights[y*size+(x+size-1)%size]-heights[y*size+(x+1)%size];
      const dy=heights[top+x]-heights[bottom+x];
      const scale=127.5/Math.sqrt(1+dx*dx+dy*dy);
      color[i*4]=127.5+dx*scale;
      color[i*4+1]=127.5+dy*scale;
      color[i*4+2]=127.5+scale;
      color[i*4+3]=255;
    }
  }
  ctx.putImageData(pixels,0,0);
}

// Only two shared normal maps. No ground decals, additional mesh or render pass.
export function groundFinish(B,scene,kind){
  const finish=ground.get(kind);
  if(!finish)return;
  const {name,size}=finish;
  let color=scene.getTextureByName(name), normal=scene.getTextureByName(name+'-normal');
  if(!color){
    const heights=finish===concrete?null:new Float32Array(size*size);
    color=paint(B,scene,name,size,size,ctx=>surface(ctx,finish,heights));
    if(heights){
      normal=paint(B,scene,name+'-normal',size,size,ctx=>normals(ctx,size,heights));
      normal.gammaSpace=false;
    }
  }
  return {color,normal,roughness:finish.roughness,specular:finish.specular,power:finish.power};
}
