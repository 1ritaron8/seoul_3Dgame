// Original Guil resident. Run node tools/build-resident.mjs to regenerate the
// skinned, vertex-painted GLB. Model space is millimetres, Y up, facing +Z.
import {writeFile} from 'node:fs/promises';

const tau=Math.PI*2, {sin,cos,sqrt,abs,max,min}=Math;
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const unit=a=>a.map(v=>v/(Math.hypot(...a)||1));
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const clamp=t=>max(0,min(1,t));
const bytes=c=>typeof c==='number'?[c>>16,c>>8&255,c&255]:c;
const joints=[],bones={};
function joint(name,parent,x,y,z=0){
  const pivot=[x,y,z];
  const offset=parent?sub(pivot,joints[bones[parent]].pivot):pivot;
  bones[name]=joints.length;
  joints.push({name,pivot,parent,translation:offset.map(v=>v*.001)});
}
joint('Pelvis',null,0,860);
joint('Chest','Pelvis',0,984);
joint('Head','Chest',0,1345);
joint('Ponytail','Head',0,1584,-139);
joint('Fringe','Ponytail',0,1455,-225);
joint('Lashes','Head',0,1474,115);
joint('Satchel','Chest',-141,957,108);
for(const s of [-1,1]){
  joint('Hip'+s,'Pelvis',s*91,860);
  joint('Knee'+s,'Hip'+s,s*91,475);
  joint('Ankle'+s,'Knee'+s,s*91,90);
  joint('Shoulder'+s,'Chest',s*181,1244);
  joint('Elbow'+s,'Shoulder'+s,s*232,993);
  joint('Wrist'+s,'Elbow'+s,s*253,792,59);
}
const pos=[],normal=[],tint=[],ids=[],weights=[],tris=[];
function vertex(p,color,rig){
  const [a,b=a,t=0]=typeof rig==='string'?[rig]:rig;
  const index=pos.length;
  pos.push(p.map(v=>v*.001));normal.push([0,0,0]);
  // glTF vertex colors are linear. Leave enough precision for dark fabrics.
  tint.push(...bytes(color).map(k=>Math.round(65535*Math.pow(clamp(k/255),2.2))),65535);
  ids.push(bones[a],bones[b],0,0);weights.push(1-t,t,0,0);
  return index;
}
function face(a,b,c){
  const n=unit(cross(sub(pos[b],pos[a]),sub(pos[c],pos[a])));
  for(const i of [a,b,c])for(let j=0;j<3;j++)normal[i][j]+=n[j];
  tris.push(a,b,c);
}
function grid(rings,loop=true,flip=false){
  const f=flip?(a,b,c)=>face(c,b,a):face;
  for(let k=1;k<rings.length;k++){
    const lo=rings[k-1],hi=rings[k];
    for(let j=0;j<lo.length-(loop?0:1);j++){
      const i=(j+1)%lo.length;
      f(lo[j],lo[i],hi[i]);f(lo[j],hi[i],hi[j]);
    }
  }
}
// Tailored cross-sections, each row is [height, half-width, half-depth, z, x].
function loft(rows,col,rig,n=16,power=1,ripple=0,shape=null){
  const pow=x=>Math.sign(x)*Math.pow(abs(x),power);
  const rings=rows.map(([y,w,d,z=0,x=0],k)=>Array.from({length:n},(_,i)=>{
    const a=i*tau/n,scale=1+ripple*(.68*cos(6*a+.3*k)+.32*sin(a*9));
    const p=[x+w*pow(sin(a))*scale,y,z+d*pow(cos(a))*scale];
    if(shape)shape(p);
    return vertex(p,typeof col==='function'?col(...p,a):col,typeof rig==='function'?rig(y):rig);
  }));
  grid(rings);
  for(const idx of [0,rings.length-1]){
    const ring=rings[idx];
    for(let i=2;i<n;i++)if(idx)face(ring[0],ring[i-1],ring[i]);else face(ring[0],ring[i],ring[i-1]);
  }
}
function oval([x,y,z],[a,b,c],col,rig,n=12,k=8) {
  loft(Array.from({length:k+1},(_,i)=>{
    const t=3.10*(i/k-.5);
    return [y+sin(t)*b,a*cos(t),c*cos(t),z,x];
  }),col,rig,n);
}
// Swept strips with an explicit major axis. Used for hair, seams and straps.
function sweep(points,col,rig,axis=[1,0,0],n=8,round=false) {
  const path=[];
  for(let i=0;i<points.length-1;i++){
    const p=points[max(0,i-1)],a=points[i],b=points[i+1],q=points[min(points.length-1,i+2)];
    path.push(a);
    if(round){
      // Additional curve samples around the part avoid a faceted crown.
      for(const t of (n>=10?[.25,.5,.75]:[.5])){
        path.push(a.map((v,j)=>v+.5*t*((b[j]-p[j])+t*((2*p[j]-5*v+4*b[j]-q[j])+t*(3*v-3*b[j]+q[j]-p[j])))));
      }
    }
  }
  path.push(points.at(-1));
  const rings=path.map((p,k)=>{
    const t=unit(sub(path[min(k+1,path.length-1)],path[max(k-1,0)]));
    const side=unit(cross(axis,t)),wide=unit(cross(t,side));
    return Array.from({length:n},(_,i)=>{
      const a=i*tau/n;
      const q=side.map((s,j)=>p[j]+wide[j]*sin(a)*p[3]+s*cos(a)*(p[4]??p[3]));
      return vertex(q,col,typeof rig==='function'?rig(p[1]):rig);
    });
  });
  grid(rings);
  for(const idx of [0,rings.length-1])for(let i=2;i<n;i++){
    const r=rings[idx];if(idx)face(r[0],r[i-1],r[i]);else face(r[0],r[i],r[i-1]);
  }
}

const skin=0xffbf96, skinShadow=0xd78465, hair=0x523336, shine=0x784237;
const dark=0x322128, pants=0x32354f, hem=0x282c42, cream=0xffeed2;
const sage=0x859965,leaf=0x697c51,cuff=0xb6bb8d,tan=0xb57847,gold=0xf5b95c;
const H='Head',C='Chest',P='Pelvis',S='Satchel';
const head=[
 [1349,10,17,61],[1357,42,50,48],[1378,78,87,30],[1404,107,110,15],
 [1418,120,121,10],[1426,125,123,9],[1431,127,125,8],[1437,128,126,8],[1448,131,129,6],[1465,134,132,4],[1493,134,133,3],[1526,132,133,1],
 [1560,129,126,0],[1595,113,115,-2],[1632,78,88,-3],[1650,34,42,-4]
];
function faceZ(x,y){
  const j=head.findIndex(row=>row[0]>y), a=head[j-1],b=head[j];
  const [,r,d,z]=mix(a,b,(y-a[0])/(b[0]-a[0]));
  return z+d*sqrt(max(0,1-(x/r)**2));
}
loft(head,(x,y,z)=>{
  const blush=z>48?Math.exp(-(((abs(x)-73)/37)**2+((y-1438)/23)**2)):0;
  return mix(mix(bytes(skin),[250,129,115],blush*.58),[191,103,71],.57*clamp((y-1518)/62));
},H,64,1,0,p=>{
  if(p[2]>120)p[2]+=13*Math.exp(-((p[0]/13)**2+((p[1]-1433)/11)**2));
});
loft([[1245,49,50],[1293,42,45],[1370,40,44],[1395,48,48]],(x,y)=>mix(bytes(skin),bytes(skinShadow),clamp((y-1282)/77)),y=>[C,H,clamp((y-1304)/55)]);
// Curved face details follow the cheek rather than sticking out like buttons.
function mark(points,col,thick=.85,pad=2,bone=H){
  sweep(points.map(([x,y,r])=>[x,y,faceZ(x,y)+pad,r,thick]),col,bone,[0,1,0],7,true);
}
function disk(cx,cy,w,h,col,pad,rig){
  const index=vertex([cx,cy,faceZ(cx,cy)+pad],col,rig);
  const ring=[];
  for(let j=0;j<22;j++){
    const x=cx+w*cos(tau*j/22),y=cy+h*sin(tau*j/22);
    ring.push(vertex([x,y,faceZ(x,y)+pad],col,rig));
  }
  for(let j=0;j<22;j++)face(index,ring[j],ring[(j+1)%22]);
}
for(const s of [-1,1]){
  oval([s*131,1440,-3],[23,33,18],skin,H);
  oval([s*139,1442,8],[12,20,9],skinShadow,H);
  oval([s*144,1417,5],[6,7,6],gold,H,8,5);
  const brow=[[23,1505,1],[37,1513,4.4],[58,1519,5.6],[78,1517,3.6],[94,1510,.5]];
  const line=(p,col,z)=>mark(p.map(([x,y,r])=>[s*x,y,r]),col,1,z,'Lashes');
  mark(brow.map(([x,y,r])=>[s*x,y,r]),hair,1,3);
  disk(s*57,1473,28,17,0xfff7eb,2.4,'Lashes');
  disk(s*54,1473,16.8,17.5,0x452524,4.2,'Lashes');
  disk(s*54,1470,13.2,13.3,0x9a5130,5.4,'Lashes');
  disk(s*54,1476,11.4,13.4,0x211821,6.3,'Lashes');
  disk(s*54-5,1481,4.65,4.65,0xfffef7,7.3,'Lashes');
  disk(s*54+6,1464,2.3,2.3,0xffcf7e,7,'Lashes');
  line([[28,1469,.45],[36,1483,1.5],[55,1491,3.2],[75,1488,3.6],[84,1481,3],[93,1486,.2]],dark,7.8);
  line([[76,1486,.75],[85,1486,2],[91,1492,.25]],dark,7.9);
  line([[67,1457,.35],[78,1461,1],[84,1470,1.5],[84,1481,2.5]],0x673736,5.3);
}
mark([[-28,1408,.4],[-17,1403,2],[0,1401,3],[18,1404,2],[29,1410,.4]],0xc0574e,1,2);
mark([[-27,1408,.3],[-15,1405,1.3],[4,1404,1.55],[19,1406,1],[29,1410,.4]],0x8f413b,1,3.1);
mark([[-8,1399,.3],[0,1398,1],[9,1400,.3]],0xffc5a7,1,2.5);

// Bun base, swept side part, long sculpted sections and loose temple curls.
loft([[1378,58,46,-73],[1412,112,80,-75],[1463,140,105,-59],
  [1520,151,128,-37],[1564,153,155,-12],[1610,141,149,-8],
  [1651,102,113,-10],[1674,57,64,-8],[1681,10,15,-9]],hair,H,25);
for(const s of [-1,1]){
  for(let i=0;i<4;i++){
    const t=i/3, y=1550+t*61;
    const path=[[-20+12*t,y+21+t*22,119-t*57,15,17],
       [s*42,y+37,139-t*52,34,26],[s*108,y+7,109-t*38,39,31],
       [s*(137-13*t),y-38,54-t*22,37,30],[s*(133-25*t),y-50,-16,37,27],
       [s*(99-34*t),y-25,-95,30,27],[s*15,1578,-157,17,21]];
    sweep(path,[0x5b332e,0x603731,0x492927,0x57302d][i],H,[0,1,0],12,true);
    if(i<3)sweep(path.slice(1,5).map(([x,y,z],j)=>[x+s*(9+j*8),y+14,z+26-j*4,j===0||j===3?.6:2]),shine,H,[0,1,0],6,true);
  }
  sweep([[s*101,1558,92,14,11],[s*127,1510,71,18,13],[s*126,1464,58,12,10],
    [s*107,1420,82,9,7],[s*114,1386,83,5,4],[s*126,1362,61,.8,.7]],0x56302d,H,[1,0,0],10,true);
}
sweep([[-7,1549,134,1],[-20,1595,137,12],[-12,1654,79,12],[6,1684,0,4],[14,1663,-47,1]],0x462627,H,[1,0,0],8,true);
oval([0,1584,-159],[63,63,43],gold,'Ponytail',16);
const tail=y=>['Ponytail','Fringe',clamp((1495-y)/82)];
for(let j=-2;j<=2;j++){
  const x=j*25;
  sweep([[0,1589,-175,27,23],[x*.71,1592,-220,44,40],[x,1545,-252,50,48],
    [x,1470+j*5,-244+j*12,42,41],[x+20,1394,-223+j*12,42,41],
    [x+16,1329+j*8,-266+j*12,38,38],[x-6,1289+j*11,-260+j*15,19,21],
    [x-17,1268+j*10,-225+j*12,1,1]],j%2?0x59302c:0x49272a,tail,[1,0,0],10,true);
}

// Jacket opening, collar, cream undershirt, cropped hem and rolled sleeves.
const spine=y=>[P,C,clamp((y-930)/120)];
loft([[911,124,94],[964,127,91],[1010,129,91],[1090,138,106,9],[1155,154,119,9],[1226,158,96],[1264,100,67],[1277,57,52]],cream,spine,18,1,.012);
loft([[1264,65,63],[1277,58,53],[1281,49,48]],0xf2d9b9,C);
const pattern=[
  [945,183,129,10,.38],[959,183,129,10,.38],[973,170,121,9,.38],
  [991,179,130,6,.37],[1045,169,126,6,.425],[1118,184,138,9,.46],
  [1183,191,130,6,.44],[1236,198,114,0,.62],[1264,181,99,-4,.73],[1295,72,64,-2,.78]
];
const panels=pattern.map(([y,x,z,off,gap])=>Array.from({length:33},(_,k)=>{
  const a=gap+(tau-2*gap)*k/32;
  return [x*sin(a),y,z*cos(a)+off];
}));
grid(panels.map((row,k)=>row.map(p=>vertex(p,k<2?leaf:sage,spine(p[1])))),false);
for(const s of [-1,1]){
  const edge=panels.map(row=>row[s>0?0:32]);
  sweep(edge.map(([x,y,z])=>[x,y,z,5,6]),leaf,spine);
  sweep(edge.slice(1,-2).map(([x,y,z])=>[x+s*3,y,z+6,1.5]),gold,spine);
  const collar=[[s*46,1304,37,14,7],[s*60,1284,69,28,10],[s*91,1247,100,33,10],[s*116,1220,112,2,2]];
  sweep(collar,0x9fa976,C,[1,0,0],10);
  sweep([[s*136,990,94,3],[s*166,1072,68,3],[s*165,1078,68,3]],leaf,spine,[1,0,0]);
  sweep([[s*143,990,93,1],[s*166,1072,72,1]],cuff,spine);
  oval([s*78,1053,126],[3.1,5,4.5],gold,C,7,5);
  const A='Shoulder'+s,E='Elbow'+s,W='Wrist'+s;
  const arm=y=>[A,E,clamp((1048-y)/105)];
  loft([[901,58,61,25,s*241],[943,66,66,15,s*239],[970,74,76,5,s*239],
    [991,67,71,1,s*232],[1013,67,74,-4,s*226],[1036,73,78,-1,s*226],
    [1128,64,76,1,s*209],[1210,69,78,0,s*187],[1241,64,70,0,s*181],
    [1269,48,59,0,s*169],[1280,22,34,0,s*162]],sage,arm,14,1,.038);
  loft([[866,56,60,37,s*242],[875,65,65,34,s*243],[940,72,74,16,s*240],[946,62,65,14,s*239]],cuff,E,14);
  loft([[866,58,62,37,s*242],[872,63,66,35,s*243]],0x969969,E);
  loft([[770,23,25,65,s*255],[810,25,25,53,s*252],[870,33,36,38,s*243],[932,38,43,17,s*239]],
    (x,y)=>y>850?0xe49a73:skin,E);
  loft([[716,16,26,75,s*257],[745,24,38,72,s*260],[773,20,33,66,s*255],[808,20,22,51,s*253]],skin,W,12);
  sweep([[s*275,763,82,13],[s*278,744,103,12],[s*269,714,110,8],[s*268,708,108,3]],skin,W,[1,0,0],7);
  for(let j=0;j<4;j++)sweep([[s*(259+j),740,96-j*15,9],[s*260,707,94-j*14,8],
    [s*252,673+abs(j-1)*7,101-j*15,6.8],[s*249,667+abs(j-1)*7,102-j*15,2]],skin,W,[1,0,0],7);
}
// Soft pleats and dark trouser cuffs; knee weights blend across the cloth.
loft([[792,144,96],[831,170,131],[898,161,118],[954,141,95],[978,130,92]],pants,P,22);
loft([[949,144,100],[969,140,99],[977,132,94]],hem,P,22);
oval([0,964,99],[8,8,4],tan,P,8,5);
for(const s of [-1,1]){
  const hip='Hip'+s,knee='Knee'+s,ankle='Ankle'+s,x=s*91;
  const leg=y=>y>794?[hip,P,clamp((y-800)/104)]:[knee,hip,clamp((y-405)/142)];
  loft([[94,92,102,5,x],[112,95,104,6,x],[154,96,106,9,x],[279,91,99,0,x],
    [424,85,95,6,x],[461,83,92,10,x],[497,88,99,7,x],[537,84,99,0,x],
    [702,84,112,-4,x],[797,87,121,-2,x*.93],[851,87,126,0,x*.87],[909,74,109,0,x*.84]],
    pants,leg,18,.94,.034);
  loft([[111,94,105,5,x],[116,95,105,6,x]],hem,knee,18,.94,.032);
  const shoe=(rows,col)=>loft(rows.map(([y,w,d,z])=>[y,w,d,z,x]),col,ankle,16,.76);
  shoe([[1,51,117,45],[6,57,123,45],[25,58,125,45],[32,57,124,45]],0xf2e7cb);
  shoe([[25,58,125,45],[30,58,125,45]],0xc2a78c);
  shoe([[28,56,123,45],[52,55,120,45],[64,53,113,43],[76,50,95,28],[99,49,70,-7],[126,43,53,-12]],cream);
  for(let j=0;j<4;j++){
    const y=75+7*j,z=116-17*j;
    sweep([[x-29,y-2,z,3],[x,y+6,z,4],[x+29,y-2,z,3]],0xffffff,ankle,[0,1,0],6);
  }
}
// Crossbody bag, leather piping, buckle and enamel daisy.
sweep([[124,1250,-87,14,4],[123,1287,-23,15,5],[120,1281,70,15,6],
 [69,1194,137,16,6],[9,1105,144,17,6],[-66,1002,145,17,5],[-147,891,160,15,6]],
  0x563b31,y=>[C,S,clamp((1100-y)/180)],[1,0,0],8,true);
sweep([[125,1250,-86,17,5],[58,1161,-131,16,5],[-54,1037,-130,16,5],[-160,939,-69,17,5],[-185,905,53,13,4],[-181,893,132,12,4]],
  0x5d4033,y=>y>930?spine(y):[P,S,clamp((930-y)/37)],[1,0,0],8);
loft([[721,71,37,125,-141],[739,97,48,127,-141],[862,106,52,130,-141],[902,92,42,125,-141]],tan,S,16,.49);
loft([[807,88,43,148,-141],[822,103,47,146,-141],[887,104,52,137,-141],[909,94,44,124,-141]],0xc68c58,S,16,.49);
sweep([[-236,819,168,3],[-193,808,191,3],[-95,808,191,3],[-45,819,168,3]],0x916347,S,[0,1,0]);
oval([-142,831,196],[7,7,4],gold,S,9,5);
for(const y of [945,967]){
  const x=-66+(y-1002)*.73;
  sweep([[x-15,y+11,159,3],[x+15,y-11,159,3]],gold,S,[0,1,0],7);
}
sweep([[-73,903,163,2],[-65,838,208,2]],gold,S);
for(let i=0;i<5;i++)oval([-66+sin(i*tau/5)*14,821+cos(i*tau/5)*14,205],[10,11,5],cream,S,8,5);
oval([-66,821,210],[9,9,6],gold,S,8,5);

// Author one cycle in place. During stance the foot moves back at ground
// speed. The ankle pitch follows the sole through toe-off and heel strike.
const stride=1.12;
function quaternion(x=0,y=0,z=0){
  const a=x/2,b=y/2,c=z/2;
  return [sin(a)*cos(b)*cos(c)+cos(a)*sin(b)*sin(c),
    cos(a)*sin(b)*cos(c)-sin(a)*cos(b)*sin(c),
    cos(a)*cos(b)*sin(c)+sin(a)*sin(b)*cos(c),
    cos(a)*cos(b)*cos(c)-sin(a)*sin(b)*sin(c)];
}
function pose(t){
  const p=t*tau;
  const h=.841-.018*cos(2*p-.07);
  const pose={Pelvis:{translation:[.017*sin(p),h,0]},
    Chest:{rotation:quaternion(.043,-.112*cos(p),-.028*sin(p))},
    Head:{rotation:quaternion(-.045+.025*cos(2*p),.10*cos(p),.019*sin(p))},
    Ponytail:{rotation:quaternion(.113*cos(2*p-.85),.105*sin(p-.8),.075*sin(p))},
    Fringe:{rotation:quaternion(.17*cos(2*p-1.46),.19*sin(p-1.34),.085*cos(p))}};
  for(const s of [-1,1]){
    const f=(t+(s===1?0:.5))%1, travel=f*tau;
    let z,pitch,lift;
    if(f<.5){
      z=stride*(.25-f);
      pitch=-.19*max(0,1-f/.095)+.275*max(0,(f-.395)/.105);
      lift=0;
    }else{
      const u=2*f-1;
      z=-stride*.25*cos(Math.PI*u)-.05*sin(tau*u);
      pitch=.275*(1-u)-.19*u+.36*sin(tau*u);
      lift=.079*sin(Math.PI*u)**2;
    }
    const ankle=.09*cos(pitch)+max(.158*sin(pitch),-.069*sin(pitch))+lift;
    const down=h-ankle, bend=2*Math.acos(min(1,Math.hypot(down,z)/.77));
    const hip=-Math.atan2(z,down)-bend*.5;
    // The pouch rests on the thigh as it swings forward.
    if(s===-1)pose.Satchel={rotation:quaternion(-.22+.05*sin(2*p-.4)+.68*min(0,hip),-.04,.09*sin(p-.8))};
    pose['Hip'+s]={rotation:quaternion(hip,0,-.018*sin(p))};
    pose['Knee'+s]={rotation:quaternion(bend)};
    pose['Ankle'+s]={rotation:quaternion(pitch-hip-bend,0,.018*sin(p))};
    pose['Shoulder'+s]={rotation:quaternion(.381*cos(travel-.12)+.073,0,s*(s<0?.094:.048))};
    pose['Elbow'+s]={rotation:quaternion(-.146+.095*cos(travel+.32))};
    pose['Wrist'+s]={rotation:quaternion(-.125+.081*sin(travel))};
  }
  return pose;
}

// Compact glTF 2.0 writer. All parts share one skinned primitive.
const data=[], views=[], accessors=[];
let length=0;
function add(typed,type,extra={}){
  const buf=Buffer.from(typed.buffer,typed.byteOffset,typed.byteLength);
  const index=views.length;
  views.push({buffer:0,byteOffset:length,byteLength:buf.length});
  const gap=(4-buf.length%4)%4;
  data.push(buf,Buffer.alloc(gap));length+=buf.length+gap;
  accessors.push({bufferView:index,componentType:typed instanceof Float32Array?5126:typed instanceof Uint16Array?5123:5121,
    count:typed.length/({SCALAR:1,VEC3:3,VEC4:4,MAT4:16}[type]),type,...extra});
  return index;
}
const floats=(values,type,extra)=>add(new Float32Array(values.flat()),type,extra);
const bounds=fn=>[0,1,2].map(i=>Math.fround(fn(...pos.map(v=>v[i]))));
if(pos.length>=65535||pos.flat().some(v=>!Number.isFinite(v))||ids.includes(undefined))throw Error('Invalid resident mesh');
const attributes={
  POSITION:floats(pos,'VEC3',{min:bounds(min),max:bounds(max)}),
  NORMAL:floats(normal.map(unit),'VEC3'),
  COLOR_0:add(new Uint16Array(tint),'VEC4',{normalized:true}),
  JOINTS_0:add(new Uint8Array(ids),'VEC4'),
  WEIGHTS_0:floats(weights,'VEC4')
};
const indices=add(new Uint16Array(tris),'SCALAR');
const nodes=joints.map(({name,translation})=>({name,translation,rotation:[0,0,0,1]}));
joints.forEach(({parent},i)=>{if(parent)(nodes[bones[parent]].children??=[]).push(i)});
nodes.push({name:'GreenJacket',mesh:0,skin:0});
const inverseBindMatrices=floats(joints.map(({pivot})=>[1,0,0,0,0,1,0,0,0,0,1,0,...pivot.map(v=>-v*.001),1]),'MAT4');
const frames=Array.from({length:41},(_,i)=>i/40);
const input=floats(frames,'SCALAR',{min:[0],max:[1]});
const walk={name:'GuilWalk',channels:[],samplers:[]};
const cycle=frames.map(pose);
for(const [name,attr] of Object.entries(cycle[0])){
  const path=Object.keys(attr)[0];
  const output=floats(cycle.map(p=>p[name][path]),path==='rotation'?'VEC4':'VEC3');
  walk.channels.push({sampler:walk.samplers.length,target:{node:bones[name],path}});
  walk.samplers.push({input,output,interpolation:'LINEAR'});
}
const gltf={asset:{version:'2.0',generator:'Guil original resident'},scene:0,
  scenes:[{nodes:[0,joints.length]}],nodes,
  meshes:[{name:'GreenJacket',primitives:[{attributes,indices,material:0}]}],
  materials:[{name:'Cotton',doubleSided:true,pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.96}}],
  skins:[{inverseBindMatrices,joints:joints.map((_,i)=>i),skeleton:0}],
  animations:[walk],extras:{strideMeters:stride},buffers:[{byteLength:length}],bufferViews:views,accessors};
const json=Buffer.from(JSON.stringify(gltf));
const jsonSize=(json.length+3)&~3;
const words=(...values)=>Buffer.from(Uint32Array.from(values).buffer);
const glb=Buffer.concat([words(0x46546c67,2,28+jsonSize+length,jsonSize,0x4e4f534a),json,
  Buffer.alloc(jsonSize-json.length,32),words(length,0x004e4942),...data]);
await writeFile(new URL('../web/assets/green-jacket.glb',import.meta.url),glb);
console.log({vertices:pos.length,triangles:tris.length/3,bytes:glb.length,joints:joints.length});
