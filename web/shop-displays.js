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
  [-19.438,-1.09, -19.438,1.28, .155,2.53,4],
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

// The door centres and angles come from the original glass edges. The two
// narrow rear panes belong to one doorway with one continuous reflection.
export function entranceFrames() {
  const [front,south,left,right]=panes.filter(p=>p[6]===3);
  return [
    [front, .12, 2.06], [south, .18, 2.07],
    [[...left.slice(0,2),...right.slice(2)], .055, 2.03]
  ].map(([[x,z,X,Z,,top],sill,height])=>({
    x:(x+X)/2, z:(z+Z)/2, angle:Math.atan2(Z-z,X-x), width:Math.hypot(X-x,Z-z),
    sill, top, head:sill+height
  }));
}

function entrance(trim,panel,{x,z,angle,width,sill,head,top}) {
  const dx=Math.cos(angle),dz=Math.sin(angle);
  const at=(u,y,depth)=>[x+u*dx-depth*dz,y,z+u*dz+depth*dx];
  const bar=(u,y,d,w,h,t,c)=>trim.box(...at(u,y,d),w,h,t,c,angle);
  const half=width/2, steel=0x96a4a4,light=0xd0d1c6,seal=0x243138;
  // Keep the glazing just outside the old surface trim. All hardware is
  // decorative and shares the street batch. The walk mesh stays authoritative.
  const [a,,b]=at(-half,0,.091),[A,,B]=at(half,0,.091);
  panel([a,b,A,B,sill,top,3]);
  bar(0,sill+.017,.085,width,.034,.205,steel);
  bar(0,top-.026,.065,width+.065,.052,.16,steel);
  bar(0,head,.088,width,.074,.124,seal);
  bar(0,head,.127,width,.055,.065,steel);
  bar(0,head+.019,.162,width,.009,.009,light);
  const middle=(sill+head)/2;
  bar(0,middle,.105,.067,head-sill,.04,seal);
  for(const side of [-1,1]){
    const outer=side*half;
    bar(outer,(sill+top)/2,.069,.066,top-sill,.17,steel);
    bar(outer-side*.035,(sill+top)/2,.116,.016,top-sill,.028,seal);
    bar(side*.022,middle,.126,.024,head-sill-.06,.025,steel);
    bar(outer/2,sill+.083,.111,half-.063,.097,.056,steel);
    bar(outer/2,sill+.13,.141,half-.064,.009,.008,light);
    // Matching horizontal pulls, with two stand-offs per leaf.
    const h=sill+1.015, from=.085,to=half*.68;
    for(const u of [from,to])trim.rod(at(side*u,h,.091),at(side*u,h,.188),.017,steel);
    trim.rod(at(side*from,h,.184),at(side*to,h,.184),.018,light,.018,10);
    for(const y of [sill+.27,head-.22])bar(outer-side*.072,y,.138,.046,.081,.027,light);
  }
}

// The blue privacy film belongs to the office beside the main entrance.
// Keep the central join clear. Printed cards are decorative, with no prices.
function office(c,rect,type) {
  const glass=c.createLinearGradient(0,0,0,512);
  for(const [p,col] of [[0,'#132833'],[.29,'#527076'],[.65,'#253739'],[1,'#162435']])glass.addColorStop(p,col);
  rect(0,0,512,512,glass);
  for(const x of [38,309]){
    c.shadowBlur=10;c.shadowColor='#fff0ae';rect(x,31,164,5,'#ffedbc');c.shadowBlur=0;
  }
  for(let k=0;k<10;k++){
    const x=k*52;
    rect(x,104,41,167,'#15222b50');
    for(let j=0;j<7;j++)rect(x+8,126+j*17,21,5,'#b7cec333');
  }
  for(let j=0;j<2;j++)for(let k=0;k<4;k++){
    const x=12+k*123+(k>=2?8:0),y=68+j*74;
    rect(x,y,111,66,'#ebdfc6');
    rect(x+4,y+4,103,14,(j+k)%2?'#41657b':'#ae5444');
    rect(x+6,y+25,32,28,'#cbb79c');
    for(let i=0;i<4;i++)rect(x+45,y+25+i*8,55-6*((k*i+j)%4),3,'#776d60');
  }
  rect(0,229,512,37,'#9e3538');
  type('부동산',128,255,22,'#f6f1e5');type('매매 · 임대',384,255,22,'#f6f1e5');
  const film=c.createLinearGradient(0,315,0,512);
  film.addColorStop(0,'#487597');film.addColorStop(1,'#264860');rect(0,315,512,197,film);
  for(let i=0;i<17;i++){
    const x=i*32,top=457-(i*23%76);
    rect(x,top,30,511-top,'#afc9d133');
    for(let y=top+9;y<487;y+=11)for(let j=0;j<3;j++)rect(x+4+j*8,y,4,5,'#bed3d43d');
  }
  for(const y of [314,321,486])rect(0,y,512,2,'#c5d8d9bb');
  c.save();c.transform(1,0,-.34,1,0,0);
  for(const x of [157,471]){
    rect(x,0,51,512,'#ecfbff13');rect(x+60,0,7,512,'#eceef81c');
  }
  c.restore();
}

function officeHardware(trim) {
  const mid=.095;
  for(const side of [-1,1]){
    const z=mid+side*.115;
    for(const y of [.963,1.279])trim.rod([-19.434,y,z],[-19.512,y,z],.014,0x8c9196);
    trim.rod([-19.51,.951,z],[-19.51,1.289,z],.019,0xcbc8b7,.019,10);
    trim.box(-19.454,.204,mid+side*.594,.037,.072,1.156,0x838c90);
    trim.box(-19.45,1.345,mid+side*.023,.046,2.32,.018,0xb0baba);
  }
  trim.box(-19.453,2.261,mid,.038,.037,2.367,0x748282);
}

function display(c,kind,random) {
  const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h);};
  const type=(t,x,y,size,col)=>{c.font='bold '+size+'px "Malgun Gothic",sans-serif';c.fillStyle=col;c.textAlign='center';c.fillText(t,x,y);};
  if(kind===4)return office(c,rect,type);
  const cool=kind===1||kind===2||kind===5;
  const lamp=cool?'#fff7d8':'#ffd578';
  const shade=c.createLinearGradient(0,0,0,512);
  shade.addColorStop(0,'#16232b');shade.addColorStop(.5,cool?'#567476':'#78482e');shade.addColorStop(1,'#161e24');
  rect(0,0,512,512,shade);
  for(let x=20;x<512;x+=72)rect(x,90,4,285,'#191e2599');
  rect(0,76,512,8,'#141d24');
  if(kind===3){
    // A single lobby behind the two leaves. Floor lines converge in the
    // distance, with ceiling lights, a directory and soft sky reflections.
    const fill=(color,...points)=>{
      c.fillStyle=color;c.beginPath();for(const [x,y] of points)c.lineTo(x,y);c.closePath();c.fill();
    };
    const light=c.createLinearGradient(0,0,0,512);
    for(const [t,color] of [[0,'#37535b'],[.22,'#142a32'],[.56,'#536564'],[1,'#233236']])light.addColorStop(t,color);
    rect(0,0,512,512,light);
    fill('#152c32',[0,88],[512,88],[360,179],[135,179]);
    fill('#394745',[0,98],[142,179],[142,347],[0,435]);
    fill('#756957',[512,85],[361,178],[361,348],[512,430]);
    rect(142,178,219,176,'#374446');
    rect(167,212,67,140,'#1a2a31');rect(243,207,99,16,'#8a8872');
    for(let i=0;i<6;i++)rect(246,234+16*i,86,10,i%2?'#69807f':'#65706a');
    fill('#948c76',[0,425],[144,343],[361,343],[512,421],[512,512],[0,512]);
    for(let i=-4;i<5;i++)fill('#4f4d473d',[258+i*39,343],[258+i*126,512],[261+i*126,512]);
    for(const y of [360,385,423,485])rect(0,y,512,2,'#262d3260');
    for(let i=0;i<3;i++){
      c.shadowBlur=24;c.shadowColor='#ffdc84';rect(190+i*15,110+i*25,135-i*36,6-i,'#ffedba');c.shadowBlur=0;
    }
    c.save();c.transform(1,-.16,0,1,0,0);
    rect(34,215,82,121,'#adb4a8');rect(37,218,76,115,'#263d45');
    for(let i=0;i<5;i++){
      rect(44,228+20*i,12,10,'#dbc592');rect(63,231+20*i,38,4,'#dee1cc');
    }
    c.restore();
    c.save();c.transform(1,.12,0,1,0,0);
    for(let i=0;i<3;i++)for(let j=0;j<5;j++){
      rect(377+i*41,155+j*23,39,21,'#a6a598');rect(382+i*41,160+j*23,25,3,'#48493f');
    }
    c.restore();
    const glass=c.createLinearGradient(0,0,0,512);
    for(const [t,color] of [[0,'#10242ad6'],[.25,'#577a8655'],[.59,'#25444d74'],[1,'#091f2bce']])glass.addColorStop(t,color);
    rect(0,0,512,512,glass);
    c.save();c.transform(1,0,-.35,1,0,0);
    for(const [x,w] of [[122,37],[168,7],[432,83],[536,13]])rect(x,0,w,512,'#d6f3f817');
    c.restore();
    for(const x of [198,274]){rect(x,242,40,21,'#182d30');type('당기세요',x+20,256,9,'#f3e8bd');}
    return;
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
    ['#253638','#e9cd94','신영상가','구일로4길  30'],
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
  if(i===2) {
    c.save();c.scale(1,2.45);
    c.shadowColor='#111b20';c.shadowOffsetY=4;text('신 영 상 가',115,80,ink);
    c.shadowOffsetY=0;text(sub,170,27,'#d8ddce');c.restore();return;
  }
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
    // A recessed base and a pair of door pulls on the central stile.
    beam(.265,.106,len-.07,.106,.075,0x576062);
    beam(2.122,.102,len-.081,.045,.056,0x697477);
    for(const side of [-1,1]){
      const u=.5+side*.104/len;
      beam(1.082,.183,.024,.338,.033,0xc4c5ba,u);
      for(const y of [.936,1.228])beam(y,.134,.022,.026,.085,0x9ba4a0,u);
    }
    // The row may face in any direction. The front-facing atlas goes end to start.
    const [a,,b]=pos(.988,.07,0),[c,,d]=pos(.012,.07,0);
    atlasPanel([a,b,c,d,.28,2.35,[6,7,5,0,1][index%5]]);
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
    // Only the upper glass is visible above the yellow office's film.
    const bottom=i===4&&y>1 ? v+w*.56 : v;
    glass.quad([x,y,z],[X,y,Z],[X,Y,Z],[x,Y,z],0xffffff,[u,bottom,u+w,bottom,u+w,v+w,u,v+w]);
  }
  shops(trim,panel,data);
  officeHardware(trim);
  for(const frame of entranceFrames())entrance(trim,panel,frame);
  for(const pane of panes) {
    if(pane[6]===3)continue;
    panel(pane);
    const [x,z,X,Z,y,Y]=pane,dx=X-x,dz=Z-z,length=Math.hypot(dx,dz),angle=Math.atan2(dz,dx);
    const count=Math.ceil(length/1.33);
    for(let i=0;i<=count;i++)trim.box(x+dx*i/count,(y+Y)/2,z+dz*i/count,.035,Y-y,.06,0x34424a,angle);
    for(const h of [y,Y])trim.box((x+X)/2,h,(z+Z)/2,length,.035,.06,0x45545b,angle);
  }
  for(const [z,w,y,h,i] of [[-6.55,.45,1.73,.55,8],[-3.42,.33,1.02,.78,9],[-2.405,1.86,3.165,.76,10],[2.75,.55,1.41,.58,11],[6,.47,1.85,.54,13]]){
    const x=i===10?-19.2:i===9?-19.54:-19.39;
    panel([x,z-w/2,x,z+w/2,y-h/2,y+h/2,i]);
  }
  // Pharmacy blade sign, entrance nameplate and adjacent shop pulls.
  trim.box(-19.49,1.02,-3.42,.08,.8,.35,0x287463);
  trim.box(-19.156,3.165,-2.405,.074,.79,1.9,0x81755e);
  for(const z of [-4.424,-4.636,-7.26]){
    for(const h of [.992,1.35])trim.rod([-19.33,h,z],[-19.452,h,z],.015,0x89938a);
    trim.rod([-19.452,.978,z],[-19.452,1.365,z],.018,0xc3c9b9,.018,10);
  }
  trim.box(-19.365,.207,-4.535,.072,.155,1.882,0x838986);
  trim.box(-19.375,2.261,-4.535,.075,.047,1.883,0x778385);
  for(let i=0;i<2;i++) {
    const x=-20.33-i*.4;
    trim.box(x, .72,-6.15,.055,1.2,.65,0x855134);
    for(const z of [-6.45,-5.85])trim.box(x,.69,z,.065,1.38,.07,0x945735);
  }
  panel([-20.765,-6.42,-20.765,-5.88,.23,1.27,8]);
  panel([-20.29,-5.88,-20.29,-6.42,.23,1.27,12]);
  glass.finish({texture,luminous:.76,receive:false});
}
