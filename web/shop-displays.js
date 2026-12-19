import {batch,paint} from './street-kit.js';
import {SHOP} from './experience.js';
import {windowBox} from './window-cut.js';
import {buildInteriors} from './shop-interiors.js';
import {drawStorefront} from './shop-signs.js';

// Only the existing shop glazing is replaced.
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
  const half=width/2, steel=0x849295,light=0xd9d8cd,seal=0x243138;
  // Keep the glazing just outside the old surface trim. All hardware is
  // decorative and shares the street batch. The walk mesh stays authoritative.
  const [a,,b]=at(-half,0,.091),[A,,B]=at(half,0,.091);
  panel([a,b,A,B,sill,top,3]);
  bar(0,sill+.017,.085,width,.034,.205,steel);
  bar(0,top-.026,.065,width+.065,.052,.16,steel);
  bar(0,top-.063,.139,width+.045,.022,.024,seal);
  bar(0,head,.088,width,.074,.124,seal);
  bar(0,head,.127,width,.055,.065,steel);
  bar(0,head+.019,.162,width,.009,.009,light);
  const middle=(sill+head)/2;
  bar(0,middle,.105,.067,head-sill,.04,seal);
  for(const side of [-1,1]){
    const outer=side*half;
    bar(outer,(sill+top)/2,.069,.066,top-sill,.17,steel);
    bar(outer-side*.024,(sill+top)/2,.157,.011,top-sill,.01,light);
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

// Endpoints of the five west and two south awning bays in shinyeong.glb.
// Dimensions of stitching, extrusions and reveals are visual estimates.
// Positive depth points out to the sidewalk on either frontage.
const canopyBays=[
  [-19.475,-8.135,-19.472,-5.824,0xa64038],
  [-19.471,-5.646,-19.468,-3.424,0x384f70],
  [-19.466,-1.380,-19.462,1.554,0x933a36],
  [-19.462,1.731,-19.458,4.754,0x304f70],
  [-19.457,4.931,-19.454,7.776,0x91413b],
  [-12.556,6.602,-9.078,5.705,0xc59d43],
  [-6.196,4.961,-2.220,3.936,0x9d5244]
];
function frontage(trim,[x,z,X,Z]){
  const width=Math.hypot(X-x,Z-z),cos=(X-x)/width,sin=(Z-z)/width;
  const angle=Math.atan2(sin,cos);
  const point=(u,y,d)=>[x+cos*u-sin*d,y,z+sin*u+cos*d];
  const bar=(u,y,d,w,h,t,color)=>trim.box(...point(u,y,d),w,h,t,color,angle);
  const face=(u,U,y,Y,d,color,light)=>trim.quad(point(u,y,d),point(U,y,d),
    point(U,Y,d),point(u,Y,d),color,undefined,light);
  return {width,point,bar,face};
}
function canopy(trim,bay){
  const {width:w,bar,point,face}=frontage(trim,bay),cloth=bay[4],edge=0x394145;
  // Box sign returns, rolled lower lip and an aluminium mounting rail.
  for(const u of [0,w])bar(u,3.45,-.042,.024,.947,.119,edge);
  for(const y of [2.981,3.92])bar(w/2,y,-.038,w,.029,.112,edge);
  face(0,w,2.977,2.989,.024,0xc8c1ad);
  bar(w/2,2.687,-.061,w-.025,.083,.132,0x343a3c);
  // A shallow pitched underside, dark against the wall, lit at the open edge.
  trim.quad(point(0,2.754,-.122),point(w,2.754,-.122),
    point(w,2.618,.84),point(0,2.618,.84),cloth,undefined,[.33,.33,.83,.83]);
  for(const u of [.117,w-.117]){
    trim.rod(point(u,2.708,-.107),point(u,2.589,.819),.016,0x888982,.016,6);
    trim.rod(point(u,2.393,-.105),point(u,2.633,.414),.012,0x646d71,.012,6);
    bar(u,2.53,-.113,.048,.332,.047,edge);
  }
  const n=Math.round(w/.67);
  for(let j=0;j<n;j++){
    const u=w*j/n,U=w*(j+1)/n;
    face(u,U,2.54,2.82,.915,cloth,[.78,.9,1.04,.94]);
    if(j)face(u-.005,u+.005,2.565,2.813,.919,cloth,.69);
  }
  for(const end of [-.004,w+.004]){
    const [a,b]=end<0?[.86,.915]:[.915,.86];
    trim.quad(point(end,2.54,a),point(end,2.54,b),point(end,2.825,b),point(end,2.825,a),
      cloth,undefined,[.65,.65,.94,.94]);
  }
  trim.quad(point(0,2.825,.915),point(w,2.825,.915),point(w,2.825,.863),point(0,2.825,.863),cloth);
  bar(w/2,2.536,.868,w,.023,.112,cloth);
  face(0,w,2.548,2.564,.921,0xe6d7b7,.9);
  face(0,w,2.814,2.826,.919,cloth,1.22);
}
function reveal(trim,pane){
  const {width:w,bar,face}=frontage(trim,pane);
  const [,,,,y,Y]=pane,centre=(Y+y)/2,seal=0x243038,metal=0x788588;
  const divisions=Math.ceil(w/1.33);
  // One stepped frame per original glass interval. Keep the seals clear
  // of the glazing and expose a bright return where it catches the sky.
  for(let j=0;j<=divisions;j++){
    const u=w*j/divisions,half=(j===0||j===divisions) ? .027 : .019;
    bar(u,centre,.007,half*2+.013,Y-y,.074,seal);
    bar(u,centre,.048,half*2,Y-y,.031,metal);
    face(u-half,u-half+.008,y,Y,.066,0xdde1d8,[.6,.6,1,1]);
    face(u+half-.009,u+half,y,Y,.066,0x465358);
  }
  bar(w/2,Y-.027,.018,w,.076,.106,seal);
  bar(w/2,Y-.015,.063,w,.036,.047,metal);
  bar(w/2,y+.018,.03,w,.066,.104,metal);
  face(0,w,y+.028,y+.049,.085,0xcbd1cb);
  if(y>.32){
    bar(w/2,y-.048,.038,w,.07,.134,0x465053);
    bar(w/2,y-.018,.077,w+.018,.032,.104,0x959b97);
  }
}

// Existing west ceramic piers between doors. Keep the pharmacy blade sign
// and the two estate signs unobscured. No new opening or threshold here.
function pierFinish(trim){
  const light=[.64,.85,.93,.99,1,.96,.82,.64,.45];
  for(const [x,z,Z] of [[-19.506,-8.104,-7.989],[-19.504,-5.971,-5.855],
    [-19.503,-5.615,-5.5],[-19.5,-3.571,-3.455],[-19.494,1.763,1.878],
    [-19.49,4.607,4.723],[-19.489,4.963,5.078]]){
    const {width:w,face,bar}=frontage(trim,[x,z,x,Z]);
    bar(w/2,.222,-.005,w,.2,.046,0x525454);
    bar(w/2,.329,.01,w,.023,.037,0x8b8b81);
    face(0,w,.34,2.806,0,0x968d79);
    for(let i=0;i<8;i++){
      const y=.344+i*.307;
      face(.001,w-.001,y,y+.302,.004,0xd9cfb7,[.92*light[i],light[i],light[i+1],.92*light[i+1]]);
    }
    face(0,.012,.34,2.806,.007,0xefe4cf,[.6,.63,.63,.55]);
  }
}

// The west apron is at +.122 m. Soft contact is confined to that known
// plane, never draped over the lower lanes or used as a collision surface.
function shopContact(B,scene){
  const shade=batch(B,scene,'shop-contact');
  const soft=paint(B,scene,'shop-contact-falloff',128,64,c=>{
    const g=c.createLinearGradient(0,0,0,64);
    for(const [v,a] of [[0,0],[.5,.07],[.83,.22],[1,.58]])g.addColorStop(v,'rgba(20,26,32,'+a+')');
    c.fillStyle=g;c.fillRect(0,0,128,64);
    c.globalCompositeOperation='destination-in';
    const ends=c.createLinearGradient(0,0,128,0);
    for(const [t,v] of [[0,'transparent'],[.07,'black'],[.93,'black'],[1,'transparent']])ends.addColorStop(t,v);
    c.fillStyle=ends;c.fillRect(0,0,128,64);
  });
  function skirt(x,z,Z,depth){
    shade.quad([x,.128,Z],[x,.128,z],[x-depth,.128,z],[x-depth,.128,Z],0xffffff);
  }
  skirt(-19.214,-8.33,7.772,1.46);
  skirt(-18.89,-3.21,-1.59,.49);
  skirt(-20.263,-6.63,-5.697,.67);
  soft.hasAlpha=true;soft.wrapU=soft.wrapV=B.Texture.CLAMP_ADDRESSMODE;
  const mat=shade.finish({texture:soft,receive:false}).material;
  mat.disableLighting=true;
  mat.emissiveColor.set(.032,.044,.053);
  mat.useAlphaFromDiffuseTexture=true;
  mat.transparencyMode=B.Material.MATERIAL_ALPHABLEND;
}

function lobby(c) {
  const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h);};
  const type=(t,x,y,size,col)=>{c.font='bold '+size+'px "Malgun Gothic",sans-serif';c.fillStyle=col;c.textAlign='center';c.fillText(t,x,y);};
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
  for(const [t,color] of [[0,'#0a1b22ed'],[.27,'#6a889459'],[.59,'#25444d4c'],[1,'#0a19249c']])glass.addColorStop(t,color);
  rect(0,0,512,512,glass);
  const side=c.createLinearGradient(0,0,512,0);
  for(const [t,color] of [[0,'#091f2b70'],[.16,'#091f2b00'],[.76,'#091f2b00'],[1,'#091f2b70']])side.addColorStop(t,color);
  rect(0,0,512,512,side);
  for(let i=0;i<6;i++){
    const y=91+(i*29)%92,x=i*97-43;
    rect(x,y,91,314-y,'#bdd4da16');
    for(let j=0;j<4;j++)for(let k=y+8;k<277;k+=25)rect(x+7+j*21,k,14,13,'#344c5835');
  }
  rect(0,313,512,5,'#d7cbc219');
  for(const x of [198,274]){rect(x,242,40,21,'#182d30');type('당기세요',x+20,256,9,'#f3e8bd');}
}

// These atlas cells are small printed objects and window film. None of the
// product shelves, people, counters or furniture are painted onto the glass.
function print(c,i){
  const fill=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h);};
  const text=(t,x,y,size,col,max=470)=>{
    c.fillStyle=col;c.textAlign='center';c.font='900 '+size+'px "Malgun Gothic",sans-serif';
    c.fillText(t,x,y,max);
  };
  if(i===0||i===1)return drawStorefront(c,i===0?'ice':'stationery');
  if(i===7){
    fill(0,0,512,512,'#2575cb');
    c.save();c.scale(5.4,1);
    [...'아이스크림'].forEach((ch,n)=>text(ch,47,96+n*84,69,'#fff5db'));
    c.restore();return;
  }
  if(i===2){
    fill(0,0,512,512,'#183941');fill(0,0,512,94,'#228777');
    text('셀프 계산',256,68,55,'#f7fff2');
    for(let n=0;n<31;n++)fill(94+n*10,163,3+n%4,120,'#fff8df');
    text('바코드를 찍어주세요',256,372,40,'#fff8df');
    fill(52,412,408,75,'#56cebc');text('결제하기',256,464,44,'#093634');return;
  }
  if(i===4){
    fill(0,0,512,512,'#466e90');
    for(let j=0;j<18;j++){
      const x=j*31,y=330-(j*97%203);
      fill(x,y,29,512-y,'#accfd652');
      for(let k=y+8;k<490;k+=20)for(let w=4;w<28;w+=9)fill(x+w,k,5,10,'#bcd7dd50');
    }
    fill(0,0,512,90,'#a13538');
    c.save();c.scale(1,2);text('부동산',128,33,32,'#fff9ec');text('매매 · 임대',384,33,30,'#fff9ec');c.restore();
    for(const y of [96,105,483])fill(0,y,512,4,'#acc8da');return;
  }
  if(i===5){
    fill(0,0,512,512,'#3c2720');fill(12,12,488,488,'#ffebc4');
    fill(12,12,488,152,'#ad1937');text('Isaac   TOAST & COFFEE',256,114,40,'#fff6d8');
    c.save();c.scale(1,1.5);
    SHOP.menu.forEach(({name,price},j)=>{
      text(name,159,181+86*j,35,'#52221c',272);text(price.toLocaleString('ko-KR'),393,181+86*j,41,'#8e3e24');
    });
    c.restore();return;
  }
  fill(0,0,512,512,'#176c65');fill(36,219,112,72,'#fff9df');fill(75,145,36,220,'#fff9df');
  c.save();c.scale(1,2.1);text('처방 조제',322,162,80,'#fff9df',296);c.restore();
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
    ['#af1937','#fff4ec','Isaac','TOAST  &  COFFEE'],
    ['#fcf7e2','#186f5e','약','PHARMACY'],
    ['#253638','#e9cd94','신영상가','구일로4길  30'],
    ['#194da0','#fff7ec','블루클럽','BLUE CLUB'],
    ['#183d3b','#fce6b4','포장 가능','TAKE OUT'],
    ['#ffdd24','#ac2229','신라부동산','공인중개사']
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
// Observed storefront order. Interior layouts and opening depths are
// illustrations, not surveyed floor plans. Public lobbies are excluded.
const layout=[
  // kind, first and last pane, room depth (m), visible staff
  ['toast',0,1,3.35,true], ['pharmacy',2,3,3.65,true], ['estate',5,5,3.15],
  ['barber',6,7,3.7], ['agent',8,8,2.85],
  ['ice',9,9,3.9], ['snack',11,11,3.55,true], ['dining',12,12,3.5],
  ['stationery',13,13,4.2], ['salon',14,14,3.25,true]
];

export function shopLayout(data) {
  const local=layout.map(([kind,first,last,depth,staffed=false])=>{
    const a=panes[first],b=panes[last];
    const bounds=[a[0],a[1],b[2],b[3],Math.min(a[4],b[4]),Math.max(a[5],b[5])];
    const room=windowBox(bounds,depth),floor=first<9?.122:.112;
    // Retain the outside sill and lintel but clear the room behind them.
    const recess=windowBox([...bounds.slice(0,4),floor,floor+2.65],depth,.27);
    return {...room,kind,staffed,selfService:kind==='ice'||kind==='stationery',
      floor,recess,panes:panes.slice(first,last+1)};
  });
  const fronts=nearbyFronts(data);
  const district=fronts.map(({x,z,X,Z,nx,nz,index,len})=>{
    // The neighbouring façades run in the opposite direction. Leave the
    // corners recessed, so the two display cases never share an interior.
    const end=fronts.some(f=>Math.hypot(f.x-X,f.z-Z)<.01&&Math.abs(nx*f.nx+nz*f.nz)<.25);
    const start=fronts.some(f=>Math.hypot(f.X-x,f.Z-z)<.01&&Math.abs(nx*f.nx+nz*f.nz)<.25);
    const inset=end||start?1.04:.055;
    const edge=t=>[x+(X-x)*t+nx*.07,z+(Z-z)*t+nz*.07];
    const pane=[...edge(1-(end?inset:.055)/len),...edge((start?inset:.055)/len),.285,2.35];
    return {...windowBox(pane,end||start?.91:1.42),kind:'display',floor:.2,variant:index%4,panes:[pane]};
  });
  return {local,district,fronts};
}

function shops(trim,atlasPanel,fronts) {
  const cloth=[0x8a3d35,0x415956,0xb67a45,0x375377,0xad5246,0x2f4848];
  for(const {x,z,X,Z,nx,nz,len,index,top,address} of fronts){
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
export function addDisplays(B,scene,trim,layout) {
  const glass=batch(B,scene,'shop-displays');
  const texture=paint(B,scene,'window-atlas',2048,2048,c=>{
    for(let i=0;i<16;i++){
      c.save();c.translate(i%4*512,Math.floor(i/4)*512);
      c.beginPath();c.rect(0,0,512,512);c.clip();
      if(i===3)lobby(c);else if(i<8)print(c,i);else labels(c,i-8);
      c.restore();
    }
  });
  function panel([x,z,X,Z,y,Y,i]) {
    const u=i%4/4+.002,v=1-Math.floor(i/4)/4-.248,w=.246;
    glass.quad([x,y,z],[X,y,Z],[X,Y,Z],[x,Y,z],0xffffff,[u,v,u+w,v,u+w,v+w,u,v+w]);
  }
  shops(trim,panel,layout.fronts);
  for(const bay of canopyBays)canopy(trim,bay);
  pierFinish(trim);
  shopContact(B,scene);
  officeHardware(trim);
  for(const frame of entranceFrames())entrance(trim,panel,frame);
  for(const pane of panes)if(pane[6]!==3)reveal(trim,pane);
  for(const [z,w,y,h,i] of [[-6.32,.32,2.24,.36,8],[-3.42,.33,1.02,.78,9],[-2.405,1.86,3.165,.76,10],[2.31,.46,.89,.44,11],[5.48,.42,1.55,.4,13]]){
    const x=i===10?-19.2:i===9?-19.54:-19.39;
    panel([x,z-w/2,x,z+w/2,y-h/2,y+h/2,i]);
  }
  // Pharmacy blade sign, entrance nameplate and adjacent shop pulls.
  trim.box(-19.49,1.02,-3.42,.08,.8,.35,0x287463);
  trim.box(-19.156,3.165,-2.405,.074,.79,1.9,0x81755e);
  for(const y of [2.778,3.552])trim.box(-19.195,y,-2.405,.038,.025,1.917,0xa99c7c);
  for(const z of [-3.354,-1.456])trim.box(-19.195,3.165,z,.038,.79,.022,0xb4a17a);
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
  trim.box(-20.53,1.34,-6.15,.466,.073,.667,0x714630);
  for(const z of [-6.45,-5.85])trim.box(-20.53,.268,z,.46,.05,.046,0x583e32);
  panel([-20.765,-6.42,-20.765,-5.88,.23,1.27,8]);
  panel([-20.29,-5.88,-20.29,-6.42,.23,1.27,12]);
  const update=buildInteriors(B,scene,layout,panel);
  glass.finish({texture,luminous:.76,receive:false});
  return update;
}
