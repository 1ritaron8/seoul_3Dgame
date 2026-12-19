import { paint, seeded } from './street-kit.js';
import { groundFinish, groundUV } from './ground-materials.js';
import { streetReflection } from './daylight.js';

function grain(ctx, size, amount, random) {
  const image=ctx.getImageData(0,0,size,size);
  for(let i=0;i<image.data.length;i+=4){
    const n=(random()+random()-1)*amount;
    for(let k=0;k<3;k++) image.data[i+k]+=n;
  }
  ctx.putImageData(image,0,0);
}

function ceramic(B,scene) {
  const random=seeded(22),size=512;
  return paint(B,scene,'tiles',size,size,ctx=>{
    const w=size/6,h=size/3;
    ctx.fillStyle='#ada89e';ctx.fillRect(0,0,size,size);
    for(let j=0;j<3;j++)for(let i=0;i<6;i++){
      const x=w*i,y=h*j;
      ctx.fillStyle=['#e6e4de','#eeece6','#e9e7e2','#edeae3'][Math.floor(random()*4)];
      ctx.fillRect(x+.75,y+.75,w-1.5,h-1.5);
      ctx.fillStyle='#fff7';ctx.fillRect(x+1,y+1,w-2,1);
      ctx.fillStyle='#281d1426';ctx.fillRect(x+1,y+h-2,w-2,1);
    }
    grain(ctx,size,7,random);
  });
}

// Only the existing neutral base of the landmark. No kerbs, paving joints,
// lane markings or support planes in gaps in the survey.
function neutralBase(B,scene) {
  const tex=scene.getTextureByName('neutral-base');
  if(tex)return tex;
  return paint(B,scene,'neutral-base',256,256,c=>{
    const random=seeded(445);
    c.fillStyle='#b4ae9e';c.fillRect(0,0,256,256);
    for(let i=0;i<130;i++){
      const x=random()*256,y=random()*256,r=5+random()*32;
      for(const dx of [-256,0,256])for(const dy of [-256,0,256]){
        const u=x+dx,v=y+dy;
        if(u+r<0||v+r<0||u-r>256||v-r>256)continue;
        const g=c.createRadialGradient(u,v,0,u,v,r);
        g.addColorStop(0,i%3?'#63574647':'#d4c9ae72');g.addColorStop(1,'#817c6900');
        c.fillStyle=g;c.fillRect(u-r,v-r,r*2,r*2);
      }
    }
    grain(c,256,23,random);
  });
}

export function streetSurfaces(B,scene,surfaces,district=false) {
  const tile=ceramic(B,scene);
  for(const mesh of surfaces){
    let mat=mesh.material;
    if(mat.name==='Miniature_ceramic_shell') {
      mat.albedoTexture=tile;mat.roughness=.69;mat.albedoColor=new B.Color3(1.22,1.23,1.24);
    }
    let kind=mat.name==='M_RoadCorridor_Draft'?'road':mat.name==='M_Walkway_Draft'?'walkway':null;
    if(mesh.name.startsWith('GUIL_UnknownGround')) {
      // Keep unsupported areas visually distinct from the mapped asphalt.
      if(district){
        mesh.material=mat.clone('unverified-ground');
        mesh.material.albedoTexture=neutralBase(B,scene);
        mesh.material.bumpTexture=null;
        mesh.material.albedoColor=new B.Color3(.79,.78,.71);
        mesh.material.roughness=.98;
        const p=mesh.getVerticesData(B.VertexBuffer.PositionKind);
        const uv=new Float32Array(p.length/3*2);
        for(let i=0,j=0;i<p.length;i+=3){
          uv[j++]=p[i]/4.5;uv[j++]=-p[i+2]/4.5;
        }
        mesh.setVerticesData(B.VertexBuffer.UVKind,uv);
        continue;
      }
      kind='serviceLane';
      mat=mesh.material=mat.clone('service-court');
      mat.albedoColor=new B.Color3(1.25,1.25,1.25);
    }
    if(kind){
      const {color,normal,roughness}=groundFinish(B,scene,kind);
      mat.albedoTexture=color;mat.bumpTexture=normal;
      mat.roughness=roughness;
      mesh.setVerticesData(B.VertexBuffer.UVKind,groundUV(kind,mesh.getVerticesData(B.VertexBuffer.PositionKind)));
    }
  }
}

// Add depth cues to the existing background shells without adding meshes or changing footprints.
export function districtFinishes(B,scene,materials) {
  for(const [kind,mat] of Object.entries(materials)){
    const finish=groundFinish(B,scene,kind);
    if(!finish)continue;
    mat.diffuseTexture=finish.color;
    // StandardMaterial clamps the lighting sum before multiplying by albedo.
    // Leave headroom so shaded patches remain distinct on textured pavement.
    mat.diffuseColor=kind==='riser'?new B.Color3(.81,.8,.77):new B.Color3(.67,.67,.67);
    mat.specularColor=new B.Color3(...finish.specular);
    mat.specularPower=finish.power;
    if(finish.normal)mat.bumpTexture=finish.normal;
  }
  // Preserve one UV rectangle per opening. Vary the light behind the glass
  // from the window's world coordinates, independent of the chunk order.
  const panes=paint(B,scene,'residential-windows',512,512,c=>{
    for(let i=0;i<4;i++){
      c.save();c.translate(i%2*256,Math.floor(i/2)*256);
      const g=c.createLinearGradient(0,0,0,256);
      for(const [t,color] of [[0,'#374a5a'],[.18,'#7895aa'],[.57,'#5c7383'],[1,'#34404c']])g.addColorStop(t,color);
      c.fillStyle=g;c.fillRect(0,0,256,256);
      const padding=[52,12,87,31][i];
      for(const edge of [0,256-padding]){
        for(let x=edge;x<edge+padding;x+=3){
          c.fillStyle='rgba(217,211,193,'+(.28+.14*Math.cos(x*.54)) +')';
          c.fillRect(x,0,Math.min(3,edge+padding-x),256);
        }
      }
      if(i===1)c.fillStyle='#142b3a55';
      else c.fillStyle='#d8d7cd28';
      c.fillRect(0,0,256,256);
      c.fillStyle='#202d3988';c.fillRect(0,0,256,14);c.fillRect(0,0,9,256);
      c.fillStyle='#e6e4df';
      for(const x of [2,86,170,250])c.fillRect(x,0,5,256);
      for(const y of [5,176,249])c.fillRect(0,y,256,6);
      for(let i=0;i<16;i++)c.fillRect(i*16,180,2,73);
      c.fillStyle='#17212374';c.fillRect(0,241,256,15);
      c.restore();
    }
  });
  const walls=paint(B,scene,'precast',512,512,c=>{
    const random=seeded(245);
    c.fillStyle='#d2d1c9';c.fillRect(0,0,512,512);
    c.fillStyle='#a4afb2';c.fillRect(0,0,102,512);
    c.fillStyle='#c5c7c2';c.fillRect(102,0,10,512);
    for(let x=0;x<512;x+=128){
      c.fillStyle='#4e555425';c.fillRect(x,0,1,512);
      c.fillStyle='#fffbed5a';c.fillRect(x+1,0,1,512);
    }
    for(let j=0;j<512;j+=128){
      const band=c.createLinearGradient(0,j,0,j+34);
      for(const [t,col] of [[0,'#fff8eb66'],[.07,'#fff8eb44'],[.1,'#3c4a5070'],[.18,'#3c4a5024'],[1,'#37454900']])
        band.addColorStop(t,col);
      c.fillStyle=band;c.fillRect(0,j,512,34);
      for(let i=0;i<110;i++){
        c.fillStyle=i%3?'#30363706':'#f6e8d209';
        c.fillRect(random()*512,j+4,random()*4,3+random()**3*84);
      }
    }
    grain(c,512,10,random);
  });
  // Anonymous shopfronts only. Keep surveyed openings and fitted interiors separate.
  const row=paint(B,scene,'distant-retail',1024,256,c=>{
    const random=seeded(71);
    const box=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h);};
    const goods=['#bea981','#926453','#8ba7a7','#cfbda2','#667f75','#6a7185'];
    for(let i=0;i<4;i++){
      const x=i*256;
      const g=c.createLinearGradient(0,0,0,256);
      for(const [t,col] of [[0,'#232832'],[.25,i%2?'#897760':'#59636a'],[.32,'#313b41'],[.82,'#171f26'],[1,'#746c61']])
        g.addColorStop(t,col);
      box(x,0,256,256,g);
      for(let j=0;j<3;j++){
        box(x+28+j*79,46,35,3,'#fff1c8');
        box(x+40+j*67,63,22,2,'#e8d6af');
      }
      if(i===1){
        // A partly lowered blind interrupts the repeating runs of shelving.
        for(let j=33;j<174;j+=4){
          box(x+6,j,243,3,'#938d7d');box(x+6,j,243,1,'#c1c0af');
        }
      }else{
        const left=i===2?x+82:x+15,span=i===0?226:154;
        box(left,84,span,126,'#1f2629');
        for(let y=109;y<211;y+=25){
          box(left,y,span,3,'#a59376');
          box(left,y+3,span,4,'#030b16');
          for(let u=left+4;u<left+span-11;){
            const w=4+random()*7,h=8+random()*10;
            const color=goods[Math.floor(random()*goods.length)];
            box(u,y-h,w,h,color);box(u,y-h,1,h,'#fff8de70');
            box(u,y-h*.64,w,h*.22,'#eee5cf86');
            u+=w+1+random()*2;
          }
        }
      }
      box(x,27,256,229,'#192e43a0');
      for(const s of [9,91,170,250]){
        box(x+s,27,5,222,'#152027');box(x+s+1,27,1,222,'#798489');
      }
      for(const y of [29,73,244]){
        box(x,y,256,5,'#151e25');box(x,y,256,1,'#889395');
      }
      box(x,0,256,28,['#8d493b','#2f495a','#976f3a','#294839'][i]);
      box(x,24,256,2,'#d7cbae');box(x,28,256,10,'#090f1666');
      box(x,28,9,220,'#a09c91');box(x,248,256,8,'#707376');
    }
  });
  streetReflection(B,scene,materials.shopfront);
  const soil=paint(B,scene,'planting-soil',256,256,c=>{
    const random=seeded(87);
    c.fillStyle='#67583f';c.fillRect(0,0,256,256);
    for(let i=0;i<3900;i++){
      const x=random()*256,y=random()*256;
      c.fillStyle=['#362d24','#5d482d','#958060','#796b42','#45472f'][i%5];
      c.fillRect(x,y,random()*4+1,random()*2+1);
    }
    grain(c,256,23,random);
  });
  materials.planting.diffuseTexture=soil;
  materials.planting.diffuseColor=new B.Color3(.58,.58,.58);
  for(const [name,tex] of Object.entries({windows:panes,apartment:walls,shopfront:row})) {
    const m=materials[name];m.diffuseTexture=tex;m.diffuseColor=B.Color3.White();
    m.emissiveColor=new B.Color3(.014,.019,.025);
  }
}

export function districtUV(kind,positions,windowAtlas=false) {
  if(kind==='planting'){
    const uv=[];
    for(let i=0;i<positions.length;i+=3)uv.push(positions[i]/1.6,-positions[i+2]/1.6);
    return uv;
  }
  if(!['windows','apartment','shopfront'].includes(kind))return groundUV(kind,positions);
  const uv=[];
  // Chunks may split the two triangles of a window, so parameterize each triangle independently.
  for(let i=0;i<positions.length;i+=9) {
    const p=positions;
    const axis=Math.abs(p[i]-p[i+3])+Math.abs(p[i]-p[i+6])>
      Math.abs(p[i+2]-p[i+5])+Math.abs(p[i+2]-p[i+8])?0:2;
    const a=i+axis;
    const left=Math.min(p[a],p[a+3],p[a+6]),right=Math.max(p[a],p[a+3],p[a+6]);
    const bottom=Math.min(p[i+1],p[i+4],p[i+7]),top=Math.max(p[i+1],p[i+4],p[i+7]);
    const tile=windowAtlas?Math.abs(Math.round(left*11+bottom*17+Math.min(p[i+2],p[i+5],p[i+8])*19))%4:0;
    for(let j=i;j<i+9;j+=3) {
      const u=p[j+axis],v=p[j+1];
      if(kind==='windows'){
        const s=(u-left)/(right-left||1),t=(v-bottom)/(top-bottom||1);
        if(windowAtlas)uv.push((tile%2+.01+s*.98)/2,((tile>>1)+.01+t*.98)/2);
        else uv.push(s,t);
      }
      else if(kind==='shopfront')uv.push(u/15,(v-bottom)/(top-bottom||1));
      else uv.push(u/12,v/12);
    }
  }
  return uv;
}
