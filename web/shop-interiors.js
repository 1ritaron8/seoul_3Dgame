import {batch,paint,seeded} from './street-kit.js';
import {streetReflection} from './daylight.js';
import {createCharacter} from './citizens.js';

const ink=0x222f35, cream=0xf1e4cb, oak=0xb57e4d, walnut=0x624134;
const sweets=[0xec926b,0xf4c85c,0x6fa5ab,0xa76d83,0xe1b983,0xa6b88d];
const medicine=[0xf3f1de,0xbadacf,0xa5c4d0,0xfdf1d9,0xffe8bd,0xe4ece6];
const colors={
  toast:[0x9c3828,0xf3dfac],pharmacy:[0x246d63,0xe1e8dc],
  estate:[0x354f64,0xebdcc5],agent:[0x68553f,0xe7d3ac],
  barber:[0x263e52,0xc4ab95],salon:[0x665042,0xf0d2b4],
  ice:[0x298a94,0xc1e8e5],stationery:[0xe79b33,0xf3e7c7],
  snack:[0xb6442f,0xe4c6a3],dining:[0x704138,0xeaceaa],
  display:[0x4d6768,0xd5c6b0]
};

// Local u runs along the shop from left to right, d goes into the store.
// Everything here is solid geometry behind a thin transparent pane. Only
// small printed faces (menus, payment screens, decals) use the shared atlas.
function fitOut(room,kit,glass,panel,random,scanner) {
  const {point,w,depth:D,floor,angle,kind,panes}=room;
  const [accent,wall]=colors[kind];
  const at=(u,h,d)=>point(u,h+floor,d);
  const box=(u,h,d,a,b,c,col)=>kit.box(...at(u,h,d),a,b,c,col,angle);
  const face=(u,h,d,a,b,col)=>kit.quad(at(u-a/2,h-b/2,d),at(u+a/2,h-b/2,d),
    at(u+a/2,h+b/2,d),at(u-a/2,h+b/2,d),col);
  function print(u,h,d,width,height,cell){
    const [x,,z]=at(u-width/2,h,d),[X,,Z]=at(u+width/2,h,d);
    panel([x,z,X,Z,h+floor-height/2,h+floor+height/2,cell]);
  }
  function round(u,h,d,r,H,col,end=r,cap=col){
    kit.rod(at(u,h,d),at(u,h+H,d),r,col,end,10);
    const center=at(u,h+H,d);
    const edge=t=>at(u+end*Math.cos(t),h+H,d+end*Math.sin(t));
    for(let i=0;i<10;i++)kit.quad(center,edge(i*Math.PI/5),edge((i+1)*Math.PI/5),center,cap);
  }
  const generic=kind==='display',half=w/2;
  // Corner returns and reveals prevent grazing views through the old shell.
  const H=2.63;
  for(const [x,z,X,Z,y,Y] of panes){
    const [sx,,sz]=point(0,0,-.008),dx=sx-point(0,0,0)[0],dz=sz-point(0,0,0)[2];
    glass.quad([x+dx,y,z+dz],[X+dx,y,Z+dz],[X+dx,Y,Z+dz],[x+dx,Y,z+dz],0xffffff,
      undefined,[.76,.76,.58,.58]);
    // The landmark uses exterior stepped frames in shop-displays. Keep
    // the slimmer frames for the surrounding district storefronts.
    if(!generic)continue;
    const skirt=0x778186;
    const span=Math.hypot(X-x,Z-z);
    const [u,,v]=point(0,0,0);
    const center=Math.hypot((X+x)/2-u,(Z+z)/2-v);
    for(const end of [center-span/2,center+span/2]){
      box(end,(y+Y)/2-floor,-.012,.035,Y-y,.07,ink);
      box(end-.005,(y+Y)/2-floor,-.05,.009,Y-y,.009,skirt);
    }
    box(center,Y-floor-.048,-.026,span,.03,.093,skirt);
    box(center,y-floor+.026,-.032,span,.049,.09,skirt);
  }
  if(panes.length>1){
    const [, ,X,Z]=panes[0], [x,z]=panes[1];
    box(Math.hypot(X-point(0,0,0)[0],Z-point(0,0,0)[2])+Math.hypot(X-x,Z-z)/2,
      (room.high+room.low)/2-floor,0,Math.hypot(X-x,Z-z)+.02,room.high-room.low,.054,ink);
  }
  if(kind==='toast')box(1.311,.38,.001,1.212,.741,.08,0x872f28);
  box(half,H/2,D,w+.035,H,.055,wall);
  box(half,H, D/2,w,.06,D+.03,0xab9d88);
  box(half,0,D/2,w,.038,D+.025,0x958172);
  box(half,.49,D-.04,w,.95,.043,accent);
  box(half,1,D-.067,w,.056,.096,oak);
  for(const u of [.008,w-.008]){
    box(u,H/2,D/2,.036,H,D+.035,wall);
    box(u,.097,D/2,.06,.16,D,walnut);
    box(u,2.54,D/2,.085,.085,D,accent);
  }
  if(generic)for(const h of [room.low-floor,room.high-floor])box(half,h,.015,w,.055,.107,ink);
  const strip=(u,d,length)=>{
    box(u,2.542,d,length+.036,.073,.132,ink);
    box(u,2.501,d,length,.026,.108,0xfff5ce);
  };
  if(generic){
    strip(half,.52,w*.63);
    if(room.variant%2===0){
      stock(half,D-.08,w-.22,3,sweets,6,.75);
      box(half,.54,.31,w*.56,1.02,.41,room.variant?0x76544a:0x386064);
      box(half,1.06,.31,w*.58,.06,.46,cream);
      for(let n=0;n<4;n++)box(half+(n-1.5)*.185,1.2,.27,.14,.25,.14,sweets[n]);
    }else{
      for(let i=0;i<3;i++){
        const u=(i+.5)*w/3;
        box(u,1.48,D-.12,w*.22,1.23,.07,walnut);
        face(u,1.48,D-.16,w*.2,1.17,room.variant===1?0x73858a:0xbd805e);
        box(u,.97,.49,w*.24,.08,.36,oak);
        box(u,.76,.36,.46,.39,.27,accent);
      }
    }
    return;
  }

  // Darker corners and timber (or powder coated steel) wall rails are
  // baked in the vertex colours. No separate light is needed per window.
  const retail=room.selfService||kind==='pharmacy';
  for(const s of [-1,1]){
    const x=half+s*(half-.027);
    function band(a,b,lo,hi,col,light){
      const u=x-s*.002;
      const [d,e]=s<0?[a,b]:[b,a];
      kit.quad(at(u,lo,d),at(u,lo,e),at(u,hi,e),at(u,hi,d),col,undefined,light);
    }
    band(.013,D-.03,.045,.931,retail?accent:oak,[.38,.38,.74,.74]);
    band(.013,D-.03,.932,2.55,wall,s<0?[.73,.62,.91,1.07]:[.62,.73,1.07,.91]);
    box(x,.953,D/2,.078,.083,D-.03,retail?cream:walnut);
    if(kind==='salon'||kind==='barber'||kind==='pharmacy'&&s<0){
      for(const h of [1.26,1.78]){
        box(x-s*.102,h,D*.524,.202,.051,D*.52,kind==='pharmacy'?cream:walnut);
        for(let j=0;j<8;j++){
          const d=D*(.307+.062*j);
          if(kind==='pharmacy')box(x-s*.102,h+.139,d,.13,.227,.148,medicine[j%6]);
          else{
            round(x-s*.102,h+.027,d,.054,.18,sweets[j%6],.048);
            round(x-s*.102,h+.207,d,.03,.058,ink);
          }
        }
      }
      continue;
    }
    if(kind==='dining'||kind==='toast'&&s<0){
      // Vertical timber slats and a wall sconce instead of poster rows.
      const count=Math.floor((D-.32)/.129);
      for(let i=0;i<count;i++)box(x-s*.017,1.762,.176+i*.129,.038,1.49,.054,oak);
      for(const d of [D*.355,D*.746]){
        box(x-s*.123,1.907,d,.165,.288,.246,0xffde96);
        for(const h of [1.753,2.061])box(x-s*.123,h,d,.192,.039,.27,walnut);
      }
      continue;
    }
    const count=kind==='agent'?1:kind==='estate'||kind==='snack'?2:3;
    for(let i=0;i<count;i++){
      const d=.38+(i+.5)*(D-.78)/count;
      const frame=retail?cream:walnut;
      box(x-s*.014,1.661,d,.034,.695,.518,frame);
      box(x-s*.034,1.66,d,.015,.627,.45,retail?sweets[(i+(s<0?0:3))%6]:cream);
      box(x-s*.046,1.755,d,.012,.248,.27,retail?cream:accent);
      for(let j=0;j<3;j++)box(x-s*.049,1.552-j*.055,d,.012,.022,.296-.041*j,retail?ink:walnut);
    }
  }
  // Alternating boards and recessed seams give a visible perspective cue.
  const tiles=Math.ceil(w/.43);
  for(let n=0;n<tiles;n++){
    box((n+.5)*w/tiles,.023,D/2,w/tiles-.009,.012,D-.03,n%2?0xcbb594:0xd2c3ac);
  }
  for(let i=0;i<2;i++)strip(half,D*(.46+i*.38),w*.72);
  if(kind==='ice'||kind==='toast'){
    // The service glass has a short handle next to the existing mullion.
    const u=kind==='ice'?w/3-.103:.546;
    for(const h of [.872,1.184])kit.rod(at(u,h,-.012),at(u,h,-.1),.014,ink);
    kit.rod(at(u,.848,-.099),at(u,1.208,-.099),.019,0xc4c8c2,.019,10);
  }
  function pendant(u,d,r=.16){
    const h=2.055+random()*.085;
    round(u,h+.075,d,.009,H-h-.08,ink);
    round(u,h,d,r,.155,accent,r*.34);
    round(u,h-.027,d,r*.89,.023,0xffda80);
    round(u,h-.079,d,.048,.066,0xfff2b6);
  }
  function plant(u,h,d){
    round(u,h,d,.068,.156,0xb96b49,.095,walnut);
    for(let i=0;i<7;i++){
      const a=i*2.399;
      kit.rod(at(u,h+.144,d),at(u+.125*Math.sin(a),h+.29+random()*.145,d+.096*Math.cos(a)),.032,
        [0x58815a,0x38634e,0x81984a][i%3],.003,5);
    }
  }
  // Actual shelves: each product has depth, a different height and a printed band.
  function stock(u,d,W,rows,palette,cols,y0=.35){
    const step=generic?.403:.325;
    box(u,y0+rows*step/2,d,W,rows*step+.08,.094,0x433d37);
    for(const side of [-1,1])box(u+side*(W/2-.018),y0+rows*step/2,d-.105,.037,rows*step+.08,.264,cream);
    for(let j=0;j<rows;j++){
      const y=y0+j*step;
      box(u,y,d-.111,W,.044,.265,cream);
      // Shelf shadow and a narrow illuminated edge on the original stock.
      face(u,y-.022,d-.245,W,.023,0x574d43);
      const slot=(W-.08)/cols;
      for(let k=0;k<cols;k++){
        const p=u+(k+.5-cols/2)*slot,H=.148+random()*.11,A=slot*(.62+random()*.29);
        const color=palette[(j*5+Math.floor(k/2))%palette.length];
        box(p,y+.023+H/2,d-.131,A,H,.132,color);
        if(!generic){
          face(p,y+.023+H*.58,d-.2,A*.96,H*.234,kind==='pharmacy'?[accent,0x4386a8,0xca6650][(k+j)%3]:cream);
          if(k%2===0)face(p+.03,y-.003,d-.247,.083,.032,0xf2cf72);
        }
      }
    }
  }
  function counter(u,d,W){
    box(u,.485,d,W,.89,.55,accent);
    for(let i=0;i<W/.095-1;i++){
      const tone=[oak,0xbd8654,0xb07c4d,0xb98354,0xc18c5e][i%5];
      box(u-W/2+.06+i*.095,.51,d-.278,.074,.734,.018,tone);
    }
    box(u,.923,d,W+.04,.046,.581,0xffc879);
    box(u,.987,d,W+.119,.084,.66,cream);
    box(u,.082,d-.28,W,.078,.038,ink);
  }
  function register(u,h,d){
    box(u,h+.115,d,.09,.23,.082,ink);
    box(u,h+.247,d,.321,.209,.051,ink);
    face(u,h+.247,d-.028,.294,.175,0x83c3b1);
    face(u,h+.27,d-.031,.205,.023,cream);
    face(u,h+.22,d-.031,.154,.017,cream);
  }
  function kiosk(u,d){
    box(u,.108,d,.558,.154,.488,ink);
    box(u,.554,d,.465,.811,.405,accent);
    box(u,.96,d,.59,.065,.62,cream);
    box(u,1.16,d,.297,.37,.111,ink);
    box(u,1.494,d,.496,.568,.122,ink);
    print(u,1.49,d-.063,.445,.506,2);
    scanner(room,at(u,1.52,d-.067));
    box(u+.18,1.042,d-.21,.141,.082,.177,ink);
    box(u-.061,1.014,d-.21,.195,.035,.144,0x273339);
    box(u-.061,1.034,d-.21,.137,.009,.015,0xff7157);
  }

  if(kind==='toast'||kind==='snack'){
    const red=kind==='toast';
    const u=red?w*.661:w*.53,d=red?1.02:1.18;
    counter(u,d,red?w*.605:w*.85);
    for(const x of [w*.21,w*.784])pendant(x,.63);
    box(half,1.38,D-.06,w*.88,.69,.054,0xd9c9a3);
    for(let i=0;i<3;i++){
      const x=w*(.2+.3*i);
      box(x,1.51,D-.118,w*.273,.18,.087,0xaba790);
      box(x,1.465,D-.168,w*.232,.054,.022,ink);
    }
    box(half,.56,D-.287,w-.12,1.013,.562,0x716f63);
    box(half,1.09,D-.29,w-.058,.068,.603,cream);
    for(let i=0;i<6;i++){
      const x=.25+i*(w-.46)/6;
      round(x,1.13,D-.36,.057,.185,sweets[i]);
      round(x,1.31,D-.36,.043,.062,cream,.01);
    }
    if(red){
      box(half,2.065,D-.134,w*.883,.748,.09,walnut);
      print(half,2.065,D-.183,w*.85,.71,5);
    }else{
      for(let i=0;i<5;i++){
        const x=.42+i*(w-.84)/4;
        box(x,2.072,D-.19,.435,.631,.077,i%2?accent:cream);
        for(let k=0;k<4;k++)face(x,2.25-.118*k,D-.23,.29-.03*k,.042,i%2?cream:walnut);
      }
    }
    register(u+(red?.35:1.08),1.03,d);
    const hot=red?u-.155:u-.64;
    box(hot,1.061,d,.575,.056,.406,ink);
    if(red){
      for(const dx of [-.115,.115]){
        box(hot+dx,1.112,d,.18,.044,.174,0xe29240);
        box(hot+dx,1.146,d,.164,.027,.171,0xffd678);
      }
      for(let i=0;i<5;i++)round(u+.166,1.03+.03*i,d-.14,.044,.133,i%2?cream:accent,.063);
    }else{
      for(const dx of [-.13,.13]){
        round(hot+dx,1.089,d,.111,.105,0x959994,.125,0xd14e28);
        for(let i=0;i<4;i++)box(hot+dx+.05*Math.cos(i*1.7),1.201,d+.057*Math.sin(i*1.7),.071,.021,.028,0xffc988);
      }
      for(let i=0;i<6;i++)kit.rod(at(u+.365+i*.051,1.13,d),at(u+.341+i*.077,1.48+(i%2)*.078,d),.009,oak);
    }
    return;
  }
  if(kind==='pharmacy'){
    stock(half,D-.13,w-.13,5,medicine,10,.45);
    print(half,2.279,D-.235,1.28,.363,6);
    counter(half,1.286,w*.91);
    register(w-.343,1.03,1.31);
    for(let j=0;j<4;j++){
      box(.18+j*.115,1.141,1.18,.109,.208,.113,medicine[j]);
      face(.18+j*.115,1.137,1.121,.106,.042,accent);
    }
    for(const side of [-1,1]) {
      const u=half+side*(half-.153);
      box(u,.381,2.86,.236,.68,.883,accent);
      for(let j=0;j<4;j++){
        box(u,.73+j*.315,2.86,.263,.05,.87,cream);
        for(let i=0;i<6;i++)box(u,.85+j*.315,2.51+.141*i,.14,.194,.114,medicine[(i+j)%6]);
      }
    }
    return;
  }
  if(kind==='ice'){
    // Clear aisle, dual sliding chest lids and a cold cabinet at the back.
    for(const [x,z] of [[.481,1.233],[.481,2.777],[w-.476,2.743]]){
      box(x,.477,z,.765,.88,1.473,0xe7f3ec);
      box(x,.873,z,.79,.14,1.49,accent);
      for(const s of [-1,1]){
        box(x,.961,z+s*.361,.749,.049,.699,cream);
        box(x,.992,z+s*.361,.675,.019,.631,0x8eb5c0);
        box(x,1.014,z+s*.127,.235,.04,.057,ink);
      }
      face(x,.5,z-.739,.756,.158,accent);
      for(let j=0;j<4;j++){
        const u=x-.267+j*.172;
        box(u,.603,z-.752,.126,.204,.021,sweets[j]);
        face(u,.451,z-.757,.031,.109,oak);
      }
    }
    for(let i=0;i<3;i++){
      const x=w*(i+.5)/3;
      stock(x,D-.118,w/3-.089,5,sweets,5,.451);
      box(x,2.177,D-.193,w/3-.085,.24,.242,accent);
      box(x,2.053,D-.298,w/3-.101,.036,.038,0xe7ffff);
      box(x+w/6-.126,1.135,D-.395,.028,.6,.025,ink);
    }
    kiosk(w-.45,.825);
    print(half,3.45-floor,-.144,3.608,.945,0);
    print(w+.329,1.5-floor,-.176,.397,2.566,7);
    return;
  }
  if(kind==='stationery'){
    stock(half,D-.089,w-.21,6,sweets,28,.25);
    for(let i=0;i<3;i++){
      const x=1.68+i*1.72;
      stock(x,1.505,1.074,3,sweets,6,.434);
      box(x,.247,1.366,1.076,.408,.466,accent);
      for(let j=0;j<4;j++){
        const u=x-.36+j*.24;
        round(u,1.393,1.337,.078,.143,sweets[(j+i)%6]);
        for(let k=-2;k<=2;k++)kit.rod(at(u,1.492,1.33),at(u+k*.038,1.657+.048*Math.sin(k),1.316),.014,
          [0xe4b042,0x3c9192,0xb44e39,0x6a5dab,0xf4b3a3][k+2],.01,5);
      }
    }
    for(let j=0;j<8;j++){
      const x=.43+j*.759;
      round(x,1.967,.65,.005,.65,walnut);
      box(x,1.978,.65,.321,.25,.038,sweets[j%6]);
      face(x,1.986,.628,.23,.043,cream);
    }
    kiosk(.584,.754);
    print(half,3.45-floor,-.135,6.632,.945,1);
    return;
  }
  if(kind==='estate'||kind==='agent'){
    box(half,1.648,D-.112,w-.259,1.351,.084,walnut);
    face(half,1.648,D-.157,w-.344,1.261,0xb3d2c3);
    for(let j=0;j<6;j++){
      const u=.32+j*(w-.63)/5;
      face(u,1.68,D-.162,.194,1.157,j===2?0x88b0c0:0xe7dfbd);
      for(let k=0;k<4;k++)face(u,1.21+k*.283,D-.17,.107,.15,k===j?accent:0xb9ae94);
    }
    for(const u of [.273,w-.283]){
      box(u,1.26,1.99,.349,.603,.086,accent);
      box(u,.918,1.7,.352,.073,.641,ink);
    }
    box(half,.56,1.41,w-.271,.92,.667,oak);
    box(half,1.036,1.41,w-.213,.069,.715,walnut);
    plant(.31,1.07,1.33);
    box(w*.643,1.356,1.392,.62,.398,.058,ink);
    box(w*.643,1.174,1.4,.1,.19,.068,ink);
    for(let i=0;i<3;i++)box(w*.356,1.094+.056*i,1.266,.285,.05,.218,i===2?accent:cream);
    // Keep privacy vinyl opaque but leave a sightline between the listings.
    if(kind==='estate')print(half,.751-floor,-.014,w-.035,1.149,4);
    for(let i=0;i<2;i++)for(let s=0;s<2;s++){
      const u=s?w-.235:.235,y=1.544+.323*i;
      face(u,y,.036,.349,.286,cream);
      face(u,y+.109,.033,.321,.051,accent);
      for(let j=0;j<4;j++)face(u,y+.037-.041*j,.031,.246,.013,walnut);
    }
    return;
  }
  if(kind==='dining'){
    for(const d of [1.04,2.657])for(const u of [.76,w-.76]){
      round(u,.047,d,.073,.77,ink);
      round(u,.82,d,.508,.08,oak);
      for(const s of [-1,1]){
        box(u+s*.55,.48,d,.34,.066,.45,walnut);
        for(const z of [d-.17,d+.17])box(u+s*.55,.241,z,.29,.421,.05,walnut);
        box(u+s*.7,.701,d,.058,.61,.431,accent);
        round(u+s*.26,.904,d,.12,.043,cream);
      }
      round(u,.91,d,.081,.194,accent);
    }
    for(const u of [.75,half,w-.75]){
      pendant(u,1,.206);
      box(u,1.8,D-.123,.696,.873,.054,walnut);
      face(u,1.8,D-.153,.615,.8,cream);
      for(let i=0;i<3;i++)face(u,1.63+.097*i,D-.161,.347,.025,walnut);
      face(u,1.975,D-.164,.241,.224,accent);
    }
    return;
  }
  // Salon workstations, warm bulbs and chairs with metal foot rails.
  const leather=kind==='barber'?0x784832:0x906e58;
  for(const u of [w*.252,w*.748]){
    box(u,1.556,D-.151,w*.371,1.731,.142,walnut);
    face(u,1.556,D-.226,w*.32,1.564,0x7d999e);
    face(u,1.682,D-.23,w*.266,.927,0x93aaa8);
    for(const s of [-1,1])box(u+s*w*.151,1.622,D-.244,.045,1.373,.045,0xffefb4);
    box(u,.954,D-.33,w*.405,.091,.556,oak);
    for(let j=0;j<4;j++){
      const x=u-.378+j*.097;
      round(x,1,D-.446,.04,.148+.02*j,sweets[j]);
      round(x,1.14+.02*j,D-.446,.022,.061,ink);
    }
    const d=D-1.411;
    round(u,.042,d,.291,.059,ink);
    round(u,.091,d,.066,.498,0xb0b5ae);
    box(u,.631,d,.589,.147,.527,leather);
    box(u,.893,d-.267,.595,.535,.143,leather);
    box(u,1.213,d-.294,.242,.131,.106,leather);
    for(const s of [-1,1]){
      box(u+s*.313,.779,d,.048,.235,.068,0xc5bcae);
      box(u+s*.313,.9,d,.084,.073,.434,ink);
    }
  }
  box(half,.955,D-.33,.483,.091,.556,oak);
  plant(half,1.006,D-.44);
}

// Staff can reach and turn at their stations without adding actors to
// the pedestrian collision or navigation system. Unattended rooms have none.
export function createCounterWorker(B,scene,room,index){
  const {point,w,floor,angle,kind}=room;
  const rx=kind==='pharmacy',toast=kind==='toast';
  const apron=rx?'#e4eded':toast?'#b14b32':'#36565a';
  const person=createCharacter(B,scene,'counter-'+kind,'#e7b58d',apron);
  const {root,arms,body}=person;
  const hair=kind==='salon';
  const seat=w*.252,chair=room.depth-1.411;
  const center=toast?w*.603:rx?w*.37:hair?seat+.577:w*.47;
  const dist=toast?1.646:rx?1.97:hair?chair-.25:1.846;
  const [x,,z]=point(center,0,dist);
  root.position.set(x,floor+.03,z);
  root.rotation.y=-angle;
  const client=hair?createCharacter(B,scene,'salon-guest','#d39f78','#b6886d'):null;
  if(client){
    client.root.position.set(...point(seat,floor-.054,chair));
    client.root.rotation.y=Math.PI-angle;
    for(const {thigh,shin} of client.legs){
      thigh.rotation.x=-Math.PI/2;
      shin.rotation.x=Math.PI/2;
    }
    for(const arm of client.arms)arm.rotation.x=-.38;
  }
  for(const actor of client?[person,client]:[person]){
    for(const mesh of actor.root.getChildMeshes())mesh.receiveShadows=false;
    actor.body.material.diffuseColor.set(.43,.39,.38);
    actor.body.material.emissiveColor.set(.6,.535,.49);
  }
  const sin=Math.sin(angle),cos=Math.cos(angle);
  // Project the sight line onto the actual panes. A glance must not
  // follow passers-by through a neighbouring storefront or a mullion.
  const openings=room.panes.map(([x0,z0,x1,z1,low,high])=>({
    left:(x0-x)*cos+(z0-z)*sin,right:(x1-x)*cos+(z1-z)*sin,low,high
  }));
  const faceY=floor+1.66;
  let elapsed=index*2.2,active=true,close=false;
  let dwell=0,away=0,attention=0,bearing=0;
  return (dt,eye)=>{
    const dx=eye.x-x,dz=eye.z-z;
    const range=dx*dx+dz*dz,front=-dx*sin+dz*cos;
    const visible=range<26*26 && front>dist-.18;
    if(visible!==active){
      active=visible;root.setEnabled(active);client?.root.setEnabled(active);
      if(!active)dwell=away=attention=0;
    }
    if(!active)return;
    elapsed+=dt;
    const t=elapsed*(rx?.81:toast?1.16:1);
    const turn=Math.sin(t*.96),reach=.5+.5*Math.sin(t*2.31);
    const dy=eye.y-faceY,d2=range+dy*dy;
    const near=d2<100 && (!scene.frustumPlanes || body.isInFrustum(scene.frustumPlanes));
    if(close&&!near){
      person.express(elapsed,Infinity);
      client?.express(elapsed,Infinity);
    }
    close=near;
    if(client){
      root.rotation.y=-angle-1.98+.115*turn;
      arms[0].rotation.x=-2.11+.133*Math.cos(t*3.46);
      arms[1].rotation.x=-1.89-.25*reach;
      arms[0].rotation.z=-.251;arms[1].rotation.z=.225;
      client.body.rotation.y=.123*turn;
      // Keep the stylist looking at the seated guest during a cut.
      if(near){
        person.express(elapsed,d2,0,-.18*turn,.23+.29*reach);
        client.express(elapsed,d2,0,.2*turn,.1);
      }
      return;
    }
    let visitor=false;
    if(near && front>=dist && front<dist+2.25 && Math.abs(dy)<.75){
      const side=dx*cos+dz*sin,ratio=dist/front;
      const u=side*ratio,y=faceY+dy*ratio;
      for(const pane of openings){
        if(u>pane.left && u<pane.right && y>pane.low && y<pane.high){
          visitor=true;
          // Sample the direction once, without tracking a moving player.
          if(dwell<.2 && dwell+dt>=.2)bearing=Math.max(-.54,Math.min(.54,Math.atan2(side,front)));
          break;
        }
      }
    }
    // Briefly acknowledge a visitor, then resume work even if they stay.
    // Allow a little time away before rearming at the edge of a pane.
    if(visitor){away=0;dwell+=dt;}
    else if(dwell<.2 || (away+=dt)>.85)dwell=0;
    else dwell+=dt;
    const greeting=visitor && dwell>=.2 && dwell<.95;
    attention=Math.max(0,Math.min(1,attention+dt*(greeting?3.6:-2.35)));
    const glance=attention*attention*(3-2*attention);
    const working=turn*(rx?.64:.43);
    root.rotation.y=-angle+working*(1-glance)+.64*bearing*glance;
    body.rotation.x=(.016+.039*reach)*(1-.72*glance);
    if(near){
      const look=.22*turn*(1-glance)+bearing*1.75*glance;
      const nod=(.24+.48*reach)*(1-glance)+.38*glance*Math.max(0,1-Math.abs(dwell-.68)*5);
      person.express(elapsed,d2,.84*glance,look,nod);
    }
    arms[0].rotation.x=-1.04-.28*reach;
    arms[1].rotation.x=-1.136-.116*Math.sin(t*1.65);
    arms[0].rotation.z=.173+.127*turn;
    arms[1].rotation.z=-.145+.08*turn;
  };
}

export function buildInteriors(B,scene,layout,panel) {
  const glass=batch(B,scene,'street-glass'),random=seeded(95);
  const actors=[];
  function scanner(room,[x,y,z]){
    const bar=B.MeshBuilder.CreateBox('checkout-'+room.kind,{width:.34,height:.009,depth:.004},scene);
    bar.isPickable=false;
    bar.material=new B.StandardMaterial(bar.name,scene);
    bar.material.disableLighting=true;
    bar.material.emissiveColor.set(1,.41,.17);
    bar.position.set(x,y,z);bar.rotation.y=-room.angle;
    let phase=room.angle;
    actors.push((dt,eye)=>{
      const dx=eye.x-x,dz=eye.z-z;
      const near=dx*dx+dz*dz<14*14;
      if(near!==bar.isVisible)bar.isVisible=near;
      if(near)bar.position.y=y+.058*Math.sin(phase+=dt*3.2);
    });
  }
  for(const group of [layout.local,layout.district]){
    if(!group.length)continue;
    const kit=batch(B,scene,group===layout.local?'shop-fittings':'nearby-fittings');
    for(const room of group){
      fitOut(room,kit,glass,panel,random,scanner);
      if(room.staffed&&!room.selfService)actors.push(createCounterWorker(B,scene,room,actors.length));
    }
    const interior=kit.finish({receive:false});
    // Warm indirect illumination without a per-store light or shadow pass.
    interior.material.diffuseColor.set(.38,.367,.351);
    interior.material.emissiveColor.set(.5,.448,.401);
    // Bake a gradient onto the actual shop furniture. Brighten upward
    // facing display surfaces and darken the skirting and shelf undersides.
    const p=interior.getVerticesData(B.VertexBuffer.PositionKind);
    const rgb=interior.getVerticesData(B.VertexBuffer.ColorKind);
    const normals=interior.getVerticesData(B.VertexBuffer.NormalKind);
    for(let j=0;j<p.length/3;j++){
      const h=Math.max(0,p[j*3+1]-.13);
      const falloff=.44+.56*Math.min(1,h/1.12);
      const light=falloff*(1+.21*normals[3*j+1])*(1-.26*Math.max(0,h-2.15));
      for(let k=0;k<3;k++)rgb[j*4+k]*=light;
    }
    interior.setVerticesData(B.VertexBuffer.ColorKind,rgb);
  }
  const film=paint(B,scene,'daylight-on-glass',256,256,c=>{
    const g=c.createLinearGradient(0,0,0,256);
    // The reflection follows the camera through streetReflection. Avoid
    // fixed bright diagonal streaks repeated on every module of glass.
    for(const [t,color] of [[0,'#0e1e27d8'],[.12,'#23394168'],[.36,'#58798a38'],
        [.74,'#3e60692c'],[1,'#1d354796']])g.addColorStop(t,color);
    c.fillStyle=g;c.fillRect(0,0,256,256);
    const edge=c.createLinearGradient(0,0,256,0);
    for(const [t,color] of [[0,'#07182697'],[.095,'#07182600'],[.905,'#07182600'],[1,'#07182697']])edge.addColorStop(t,color);
    c.fillStyle=edge;c.fillRect(0,0,256,256);
  });
  film.hasAlpha=true;
  film.wrapU=film.wrapV=B.Texture.CLAMP_ADDRESSMODE;
  const mat=glass.finish({texture:film,receive:false}).material;
  streetReflection(B,scene,mat);
  mat.diffuseColor.set(.17,.19,.205);
  mat.emissiveColor.set(.22,.254,.273);
  mat.alpha=.48;
  mat.useAlphaFromDiffuseTexture=true;
  mat.transparencyMode=B.Material.MATERIAL_ALPHABLEND;
  const fresnel=new B.FresnelParameters();
  fresnel.leftColor.set(.51,.51,.51);
  fresnel.rightColor.set(.105,.105,.105);
  fresnel.power=2.5;
  mat.opacityFresnelParameters=fresnel;
  return (dt,eye)=>{for(const tick of actors)tick(dt,eye);};
}
