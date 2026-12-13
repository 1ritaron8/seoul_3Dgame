import { paint, seeded } from './street-kit.js';

function grain(ctx, size, amount, random) {
  const image=ctx.getImageData(0,0,size,size);
  for(let i=0;i<image.data.length;i+=4){
    const n=(random()+random()-1)*amount;
    for(let k=0;k<3;k++) image.data[i+k]+=n;
  }
  ctx.putImageData(image,0,0);
}

function paving(B,scene,kind,cols,rows,colors) {
  const random=seeded(rows+19),size=512;
  return paint(B,scene,kind,size,size,ctx=>{
    const w=size/cols,h=size/rows;
    ctx.fillStyle=colors[0];ctx.fillRect(0,0,size,size);
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const x=w*(i-(kind==='tiles'?0:(j%2)*.5)),y=h*j;
      const tone=colors[1+Math.floor(random()*(colors.length-1))];
      for(const shift of x<0?[0,size]:[0]){
        ctx.fillStyle=tone;ctx.fillRect(x+shift+.75,y+.75,w-1.5,h-1.5);
        ctx.fillStyle='#fff6';ctx.fillRect(x+shift+1,y+1,w-2,1);
        ctx.fillStyle='#281d1426';ctx.fillRect(x+shift+1,y+h-2,w-2,1);
      }
    }
    grain(ctx,size,kind==='tiles'?7:22,random);
  });
}

export function streetSurfaces(B,scene,surfaces) {
  const tile=paving(B,scene,'tiles',6,3,['#ada799','#faf7ef','#f5f3ef','#fffdf9','#f8f4f1']);
  const sidewalk=paving(B,scene,'pavers',8,12,['#8f8378','#c4b6a5','#c3b3a1','#b9aea3','#cdbca9','#b6a493']);
  const asphalt=paint(B,scene,'aggregate',512,512,ctx=>{
    ctx.fillStyle='#777982';ctx.fillRect(0,0,512,512);
    const random=seeded(35);
    for(let j=0;j<300;j++){
      const x=random()*512,y=random()*512;
      ctx.fillStyle=j%2?'#1513220a':'#e1faf708';
      ctx.beginPath();ctx.ellipse(x,y,random()*34,random()*55,0,0,7);ctx.fill();
    }
    grain(ctx,512,23,random);
  });
  for(const mesh of surfaces){
    const mat=mesh.material;
    if(mat.name==='Miniature_ceramic_shell') {
      mat.albedoTexture=tile;mat.roughness=.8;mat.albedoColor=new B.Color3(1.32,1.35,1.38);
    }
    if(mat.name==='M_RoadCorridor_Draft') mat.albedoTexture=asphalt;
    if(mat.name==='M_Walkway_Draft') mat.albedoTexture=sidewalk;
    if(mesh.name.startsWith('GUIL_UnknownGround')) {
      const positions=mesh.getVerticesData(B.VertexBuffer.PositionKind),uv=[];
      for(let i=0;i<positions.length;i+=3)uv.push(positions[i]/3,positions[i+2]/3);
      mesh.setVerticesData(B.VertexBuffer.UVKind,uv);
      mesh.material=mat.clone('service-court');mesh.material.albedoTexture=asphalt;
      mesh.material.albedoColor=new B.Color3(1.25,1.25,1.25);
    }
  }
}

// Add depth cues to the existing background shells without adding meshes or changing footprints.
export function districtFinishes(B,scene,materials) {
  const panes=paint(B,scene,'residential-windows',256,256,c=>{
    const g=c.createLinearGradient(0,0,0,256);
    for(const [t,color] of [[0,'#374a5a'],[.18,'#7895aa'],[.57,'#5c7383'],[1,'#34404c']])g.addColorStop(t,color);
    c.fillStyle=g;c.fillRect(0,0,256,256);
    c.fillStyle='#d4cdbc70';c.fillRect(0,0,57,256);
    c.fillStyle='#202d3988';c.fillRect(0,0,256,14);c.fillRect(0,0,9,256);
    c.fillStyle='#e6e4df';
    for(const x of [2,86,170,250])c.fillRect(x,0,5,256);
    for(const y of [5,176,249])c.fillRect(0,y,256,6);
    for(let i=0;i<16;i++)c.fillRect(i*16,180,2,73);
  });
  const walls=paint(B,scene,'precast',512,512,c=>{
    c.fillStyle='#c1c3c0';c.fillRect(0,0,512,512);
    c.fillStyle='#96a3ab';c.fillRect(0,0,102,512);
    c.fillStyle='#576474';c.fillRect(100,0,3,512);
    c.fillStyle='#f1eeea';c.fillRect(104,0,4,512);
    for(let j=0;j<512;j+=128){
      c.fillStyle='#e2e2df';c.fillRect(0,j,512,6);
      c.fillStyle='#58636a88';c.fillRect(0,j+7,512,4);
    }
  });
  const row=paint(B,scene,'distant-retail',1024,256,c=>{
    const random=seeded(71);
    for(let i=0;i<4;i++){
      const x=i*256;
      const g=c.createLinearGradient(0,0,0,256);
      g.addColorStop(0,'#13232b');g.addColorStop(.4,'#506574');g.addColorStop(1,'#212d35');
      c.fillStyle=g;c.fillRect(x,0,256,256);
      for(let j=0;j<4;j++) {
        c.fillStyle='#efb16e'; c.fillRect(x+22+j*57,40,20,5);
        for(let k=0;k<8;k++){
          c.fillStyle=['#deb28077','#c6806477','#8caeaf88'][k%3];
          c.fillRect(x+10+k*28,95+j*32,12+random()*10,random()*18);
        }
      }
      c.fillStyle='#18252d';for(const s of [0,92,168,250])c.fillRect(x+s,0,6,256);
      c.fillStyle='#bbb9ae';c.fillRect(x,0,13,256);
      c.fillStyle=['#ad5346','#335561','#c09149','#345747'][i];c.fillRect(x,0,256,28);
      c.fillStyle='#ede5cc';c.fillRect(x,25,256,2);
    }
  });
  for(const [name,tex] of Object.entries({windows:panes,apartment:walls,shopfront:row})) {
    const m=materials[name];m.diffuseTexture=tex;m.diffuseColor=B.Color3.White();
    m.emissiveColor=new B.Color3(.025,.035,.05);
  }
}

export function districtUV(kind,positions) {
  if(!['windows','apartment','shopfront'].includes(kind))return;
  const uv=[];
  // Chunks may split the two triangles of a window, so parameterize each triangle independently.
  for(let i=0;i<positions.length;i+=9) {
    const p=positions;
    const axis=Math.abs(p[i]-p[i+3])+Math.abs(p[i]-p[i+6])>
      Math.abs(p[i+2]-p[i+5])+Math.abs(p[i+2]-p[i+8])?0:2;
    const a=i+axis;
    const left=Math.min(p[a],p[a+3],p[a+6]),right=Math.max(p[a],p[a+3],p[a+6]);
    const bottom=Math.min(p[i+1],p[i+4],p[i+7]),top=Math.max(p[i+1],p[i+4],p[i+7]);
    for(let j=i;j<i+9;j+=3) {
      const u=p[j+axis],v=p[j+1];
      if(kind==='windows')uv.push((u-left)/(right-left||1),(v-bottom)/(top-bottom||1));
      else if(kind==='shopfront')uv.push(u/15,(v-bottom)/(top-bottom||1));
      else uv.push(u/12,v/12);
    }
  }
  return uv;
}
