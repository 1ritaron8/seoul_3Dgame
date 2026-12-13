import { batch, paint, seeded } from './street-kit.js';

// The shallow displays below are original scenery, not claims about stock, tenants or interiors.
// Intervals follow the actual glass, infills and handles in shinyeong.glb, in local metres.
// Left and right edges in pedestrian view order. The south wall runs diagonally.
export const panes = [
  // x0, z0, x1, z1, bottom, top, display
  [-19.35,-8.01, -19.35,-7.38, .2,2.56,6],
  [-19.35,-7.30, -19.35,-6.1, .805,2.56,0],
  [-19.33,-5.58, -19.33,-4.59, .275,2.51,1],
  [-19.33,-4.48, -19.33,-3.49, .275,2.51,2],
  [-18.85,-3.18, -18.85,-1.63, .18,2.68,3],
  [-19.34,-1.10, -19.34,1.27, 1.8,2.53,4],
  [-19.32,1.94, -19.32,3.79, .57,2.5,5],
  [-19.33,3.82, -19.33,4.6, .57,2.5,5],
  [-19.34,5.08, -19.34,7.2, 1.22,2.5,4],
  [-12.23,6.4, -9.48,5.69, .38,2.38,5],
  [-8.69,4.993, -6.69,4.48, .24,2.48,3],
  [-6.03,4.82, -2.45,3.89, 1.19,2.23,6],
  [-1.86,3.68, 1.38,2.84, 1.4,2.48,6],
  [2.13,2.7, 8.1,1.16, 1.09,2.38,7],
  [13.94,-.35, 17.12,-1.17, 1.11,2.55,5],
  [18.754,-5.26,18.754,-5.85,.08,2.31,3],
  [18.754,-5.93,18.754,-6.53,.08,2.31,3],
];

function display(c,kind,random) {
  const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h);};
  const type=(t,x,y,size,col)=>{c.font='bold '+size+'px "Malgun Gothic",sans-serif';c.fillStyle=col;c.textAlign='center';c.fillText(t,x,y);};
  const cool=kind===1||kind===2||kind===5;
  const lamp=cool?'#fff7d8':'#ffd578';
  const shade=c.createLinearGradient(0,0,0,512);
  shade.addColorStop(0,'#16232b');shade.addColorStop(.5,cool?'#567476':'#78482e');shade.addColorStop(1,'#161e24');
  rect(0,0,512,512,shade);
  for(let x=20;x<512;x+=72)rect(x,90,4,285,'#191e2599');
  rect(0,76,512,8,'#141d24');
  if(kind===3){
    // Recessed common lobby. Keep both leaves clear of posters.
    for(let i=0;i<4;i++){
      const x=i*49;
      rect(x,38+i*29,512-2*x,420-i*58,'#1e303b');
      rect(x+6,50+i*29,500-2*x,395-i*58,'#344955');
      rect(179+i*14,66+i*29,149-i*28,7,'#fff6da');
      rect(x,458-i*28,512-2*x,2,'#dbd1b955');
    }
    rect(194,198,124,154,'#17212b');
    rect(255,0,5,512,'#0d161b');
  }else{
    if(kind===0||kind===6) {
      // Toast counter, pendant lamps and illuminated menu.
      rect(18,118,475,109,'#181f22');
      for(let j=0;j<3;j++){
        const x=30+j*158;
        rect(x,127,140,90,'#ffebbd');
        rect(x+5,133,130,18,'#af372d');
        for(let k=0;k<4;k++)rect(x+9,161+k*13,75+random()*40,5,'#613d31');
      }
      for(let j=0;j<9;j++) {
        const x=14+j*57,y=271+random()*6;
        rect(x,y,35,42,j%2?'#eacdaa':'#c46133');rect(x+6,y-6,20,5,'#f9dfab');
      }
      rect(0,313,512,108,'#8b4830');
      for(let x=0;x<512;x+=22)rect(x,320,3,100,'#522c20');
      rect(0,310,512,8,'#f8cd95');
      rect(0,326,512,6,'#ffc462');
      for(const x of [110,402]){
        rect(x,0,4,80,'#0c1112');rect(x-36,64,76,28,'#b66331');
        c.shadowColor='#ffb454';c.shadowBlur=28;rect(x-32,92,68,8,'#ffebad');c.shadowBlur=0;
      }
    } else if(kind===4) {
      for(let i=0;i<4;i++){
        rect(i*128+7,125,116,260,'#f6e9cc');rect(i*128+7,125,116,46,i%2?'#313e51':'#993434');
        for(let j=0;j<6;j++)rect(i*128+18,190+j*30,90,10,'#594940');
      }
    } else if(kind===5) {
      for(let x=36;x<512;x+=173){
        rect(x,107,120,212,'#a4895c');rect(x+6,112,108,201,'#263947');
        rect(x+14,123,5,140,'#f6e8bd');rect(x+100,123,5,140,'#f6e8bd');
        rect(x-10,310,141,15,'#d5ba94');rect(x+22,267,78,112,'#13191c');
        rect(x+34,241,54,20,'#191922');rect(x+56,379,8,44,'#ccc4aa');
      }
    } else {
      const colors=['#dbdfd3','#c3995d','#e1bc99','#50878f','#c5604a','#8ca688','#eae4b8'];
      for(let y=120;y<436;y+=58){
        rect(0,y,512,53,'#26343b');
        for(let x=3;x<506;){
          const w=14+random()*28,h=24+random()*25;
          rect(x,y+51-h,w,h,colors[Math.floor(random()*colors.length)]);
          rect(x+1,y+56-h,w-2,5,'#edecca');x+=w+3;
        }
        rect(0,y+51,512,5,'#eee4c4');
      }
      if(kind===2){rect(22,143,169,82,'#095d51');type('처방 조제',106,197,32,'#f6ffeb');}
    }
    c.shadowColor=lamp;c.shadowBlur=16;
    for(let i=0;i<3;i++)rect(i*188+8,34,117,7,lamp);
    c.shadowBlur=0;
  }
  // Cool skyline in the glass, with narrow streaks of sky.
  const ref=c.createLinearGradient(0,0,0,512);
  ref.addColorStop(0,'#23364bb5');ref.addColorStop(.43,'#87bec34a');ref.addColorStop(.65,'#19283244');ref.addColorStop(1,'#11212cb0');
  rect(0,0,512,512,ref);
  for(let i=0;i<6;i++){
    const x=i*92,y=116+random()*120;
    rect(x,y,91,290-y,'#19283345');
    for(let j=y+10;j<278;j+=16)for(let k=x+5;k<x+90;k+=15)rect(k,j,9,7,'#cadbe234');
  }
  c.save();c.transform(1,0,-.44,1,0,0);rect(225,0,62,513,'#e6f4ff13');rect(305,0,12,513,'#ffffff15');c.restore();
  rect(0,0,512,7,'#141c24');rect(0,501,512,11,'#141c24');
}

function labels(c,i) {
  c.textAlign='center';
  const text=(t,y,size,col)=>{c.font='bold '+size+'px "Malgun Gothic", sans-serif';c.fillStyle=col;c.fillText(t,256,y,465);};
  if(i>=6) {
    c.fillStyle=i===6?'#624834':'#164044';c.fillRect(0,0,512,512);
    c.save();c.scale(1,6);text(i===6?'구일쇼핑    |    구일로4길 33':'구일로4길  29',57,39,'#fff1cc');c.restore();
    return;
  }
  const [background,ink,title,sub]=[
    ['#ba392b','#fff4db','토스트','TOAST  •  COFFEE'],
    ['#fcf7e2','#186f5e','약','PHARMACY'],
    ['#1d3e50','#fff7de','신영상가','구일로4길  30'],
    ['#274663','#fff0d6','미용실','HAIR  STUDIO'],
    ['#183d3b','#fce6b4','포장 가능','TAKE OUT'],
    ['#faf4dd','#943329','부동산','매매  ·  전월세']
  ][i];
  c.fillStyle=background;c.fillRect(0,0,512,512);
  c.strokeStyle=ink;c.lineWidth=4;c.strokeRect(16,16,480,480);
  if(i===0) {
    for(const [color,y] of [['#fcda87',190],['#7c962e',167],['#ffcf40',141],['#fff5bb',111]]){
      c.fillStyle=color;c.beginPath();c.moveTo(99,y);c.lineTo(370,y-34);c.lineTo(422,y+15);c.lineTo(148,y+50);c.fill();
    }
  }
  if(i===1){c.fillStyle=ink;c.fillRect(222,60,68,152);c.fillRect(180,102,152,68);}
  if(i===2) {c.save();c.scale(1,3.6);text(title,108,101,ink);c.restore();return;}
  text(title,i<2?368:285,i===1?160:117,ink);text(sub,i<2?440:389,42,ink);
}


// Dress only the four adjacent NGII shells, preserving the map rings and empty tenant data.
// Edges are read from the same geometry used for collision. No portals are created here.
export function nearbyFronts(data) {
  const facades=[];
  for(const feature of data.features){
    if(feature.kind!=='commercial'||!feature.id.startsWith('ngii/376120316/N1A_B0010000/'))continue;
    const id=feature.id.split('/').at(-1);
    if(!['40','42','52','54'].includes(id))continue;
    const ring=feature.rings[0];
    for(let i=1;i<ring.length;i++){
      const [x,z]=ring[i-1],[X,Z]=ring[i],dx=X-x,dz=Z-z,len=Math.hypot(dx,dz);
      if(len<4)continue;
      // The road is west of 40/54 and east of 42/52.
      const nx=dz/len,nz=-dx/len;
      if(nx*(id==='40'||id==='54'?-1:1)<.7 && !((id==='40'||id==='42') && nz>.8))continue;
      if(Math.max(z,Z)<-28)continue;
      const count=Math.max(1,Math.round(len/4));
      for(let k=0;k<count;k++){
        const a=k/count,b=(k+1)/count;
        const midZ=z+dz*(a+b)*.5;
        if(midZ<-35)continue;
        facades.push({x:x+dx*a,z:z+dz*a,X:x+dx*b,Z:z+dz*b,nx,nz,len:len/count,index:k,
          address:feature.address,first:k===0,top:feature.height});
      }
    }
  }
  return facades;
}
function shops(trim,atlasPanel,data) {
  const cloth=[0x8a3d35,0x415956,0xb67a45,0x375377,0xad5246,0x2f4848];
  for(const {x,z,X,Z,nx,nz,len,index,top,address} of nearbyFronts(data)){
    const rad=Math.atan2(Z-z,X-x);
    function pos(t,m,h){return [x+(X-x)*t+m*nx,h,z+(Z-z)*t+m*nz];}
    function beam(h,m,w,height,depth,color,t=.5){
      trim.box(...pos(t,m,h),w,height,depth,color,rad);
    }
    const color=cloth[index%cloth.length];
    beam(2.72,.125,len-.048,.58,.125,color);
    beam(2.39,.41,len-.08,.11,.82,color);
    beam(2.308,.807,len-.08,.105,.06,color);
    beam(2.269,.842,len-.084,.024,.025,0xf3ebd6);
    beam(3.07,.17,len,.073,.21,0xe4dfd2);
    beam(top,.065,len,.16,.17,0x857f77);
    for(const t of [.01,.5,.99])beam(1.175,.098,.065,2.43,.09,0x48505a,t);
    // The row may face in any direction. The front-facing atlas goes end to start.
    const [a,,b]=pos(.988,.07,0),[c,,d]=pos(.012,.07,0);
    atlasPanel([a,b,c,d,.28,2.35,[6,7,5,4,1][index%5]]);
    if(index===0 && ['구일로4길 33','구일로4길 29'].includes(address)){
      const [u,,v]=pos(.99,.2,0),[U,,V]=pos(.01,.2,0);
      atlasPanel([u,v,U,V,2.449,2.985,address==='구일로4길 33'?14:15]);
    }
    if(top>4){
      beam(3.99,.065,len-.02,.115,.17,0xc9beaa);
      beam(5.69,.071,len,.08,.19,0xb4afa4);
    }
  }
}
export function addDisplays(B,scene,trim,data) {
  const glass=batch(B,scene,'shop-displays'),random=seeded(512);
  const texture=paint(B,scene,'window-atlas',2048,2048,c=>{
    for(let i=0;i<16;i++){
      c.save();c.translate(i%4*512,Math.floor(i/4)*512);
      c.beginPath();c.rect(0,0,512,512);c.clip();
      if(i<8)display(c,i,random);else labels(c,i-8);
      c.restore();
    }
  });
  function panel([x,z,X,Z,y,Y,i]) {
    const u=i%4/4+.002,v=1-Math.floor(i/4)/4-.248,w=.246;
    glass.quad([x,y,z],[X,y,Z],[X,Y,Z],[x,Y,z],0xffffff,[u,v,u+w,v,u+w,v+w,u,v+w]);
  }
  shops(trim,panel,data);
  for(const pane of panes) {
    panel(pane);
    const [x,z,X,Z,y,Y]=pane,dx=X-x,dz=Z-z,length=Math.hypot(dx,dz),angle=Math.atan2(dz,dx);
    const count=Math.ceil(length/1.33);
    for(let i=0;i<=count;i++)trim.box(x+dx*i/count,(y+Y)/2,z+dz*i/count,.035,Y-y,.06,0x34424a,angle);
    for(const h of [y,Y])trim.box((x+X)/2,h,(z+Z)/2,length,.035,.06,0x45545b,angle);
  }
  for(const [z,w,y,h,i] of [[-6.55,.45,1.73,.55,8],[-3.42,.33,1.02,.78,9],[-2.4,1.86,3.28,.46,10],[2.75,.55,1.41,.58,11],[6,.47,1.85,.54,13]]){
    const x=i===10?-19.2:i===9?-19.54:-19.39;
    panel([x,z-w/2,x,z+w/2,y-h/2,y+h/2,i]);
  }
  // Solid backing, trim and brass pulls for the narrow entrance.
  trim.box(-19.49,1.02,-3.42,.08,.8,.35,0x287463);
  trim.box(-19.156,3.28,-2.4,.074,.51,1.93,0x967b44);
  for(const z of [-2.51,-2.29,-4.45,-4.63,-7.26])trim.box(z<-4?-19.407:-18.92,1.24,z,.045,.44,.04,0xd5c398);
  for(let i=0;i<2;i++) {
    const x=-20.33-i*.4;
    trim.box(x, .72,-6.15,.055,1.2,.65,0x855134);
    for(const z of [-6.45,-5.85])trim.box(x,.69,z,.065,1.38,.07,0x945735);
  }
  panel([-20.765,-6.42,-20.765,-5.88,.23,1.27,8]);
  panel([-20.29,-5.88,-20.29,-6.42,.23,1.27,12]);
  glass.finish({texture,luminous:.76,receive:false});
}
