import { batch, paint, seeded } from './street-kit.js';
import {streetReflection,roofShadowHeight} from './daylight.js';
import {nearbyFronts} from './shop-displays.js';
import {districtFrontage} from './district-frontage.js';
import {districtShopfronts} from './district-shopfronts.js';

// The district generator places schematic glazing 35 mm off the wall.
// Only decorate matching opening triangles. Dimensions and finishes
// below are visual estimates, not surveyed openings or collision surfaces.
const OFFSET=.035, CELL=32, NEAR=24, FAR=27, LIMIT=144;
const cell=v=>Math.floor(v/CELL);
const key=(x,z)=>x+','+z;

export function residentialWindows(data) {
  return matchOpenings(data.features?.filter(b=>b.kind==='apartment')??[],data.chunks);
}

function matchOpenings(features,chunks,fronts) {
  const walls=new Map(), windows=[];
  for(const building of features) {
    const ring=building.rings[0];
    for(let j=1;j<ring.length;j++) {
      const [x,z]=ring[j-1],[X,Z]=ring[j];
      const width=Math.hypot(X-x,Z-z);
      if(width<2.99)continue;
      const front=fronts?.get(edge(coord(x,z),coord(X,Z)));
      const wall={building,x,z,width,c:(X-x)/width,s:(Z-z)/width,front};
      for(let i=cell(Math.min(x,X)-.05);i<=cell(Math.max(x,X)+.05);i++)
        for(let k=cell(Math.min(z,Z)-.05);k<=cell(Math.max(z,Z)+.05);k++) {
          const id=key(i,k);
          if(!walls.has(id))walls.set(id,[]);
          walls.get(id).push(wall);
        }
    }
  }
  if(!walls.size)return windows;
  for(const {kind,positions:p} of chunks) {
    if(kind!=='windows')continue;
    for(let i=0;i<p.length;i+=9) {
      // The two triangles can land in different chunks. Only the first
      // has a vertical leading edge and carries both jambs and the head.
      const x=p[i],y=p[i+1],z=p[i+2],h=p[i+4]-y;
      if(x!==p[i+3]||z!==p[i+5]||h<.6||p[i+4]!==p[i+7])continue;
      const dx=p[i+6]-x,dz=p[i+8]-z,w=Math.hypot(dx,dz);
      if(w<1||w>3.3)continue;
      const mx=x+dx*.5,mz=z+dz*.5;
      const candidates=walls.get(key(cell(mx),cell(mz)));
      if(!candidates)continue;
      const wall=candidates.find(a=>{
        const along=(mx-a.x)*a.c+(mz-a.z)*a.s;
        const depth=(mx-a.x)*a.s-(mz-a.z)*a.c;
        return along>=w/2 && along<=a.width-w/2 && y+h<=a.building.height &&
          Math.abs(dx*a.s-dz*a.c)<.001 && Math.abs(Math.abs(depth)-OFFSET)<.001;
      });
      if(!wall)continue;
      const {id,entrances}=wall.building;
      if(entrances && Object.values(entrances).some(e=>{
        const [u,v]=e.wallCenter??e.wall;
        return y<e.topY+2.8 && Math.hypot(mx-u,mz-v)<e.width/2+w/2+.5;
      }))continue;
      const opening={id,x,y,z,dx,dz,h,w,mx,mz,residential:wall.building.kind==='apartment'};
      windows.push(opening);
      const front=wall.front;
      if(front?.b===wall.building){
        if(!front.rows.has(y))front.rows.set(y,[]);
        front.rows.get(y).push(opening);
      }
    }
  }
  return windows;
}

// Two panes of sky tint and folded curtains, sharing the same small atlas.
// The central white gutter lets the opaque trim use plain vertex colours.
function glazing(B,scene) {
  if(!scene.getEngine().getRenderingCanvas())return;
  return paint(B,scene,'residential-glass',512,512,ctx=>{
    const rand=seeded(114);
    ctx.fillStyle='#fff';ctx.fillRect(0,0,512,512);
    for(const y of [0,272]) {
      const gradient=ctx.createLinearGradient(0,y,0,y+240);
      for(const [p,col] of [[0,'#283c4b'],[.12,'#83a1b9'],[.45,'#708a9c'],[.7,'#405461'],[1,'#243442']])
        gradient.addColorStop(p,col);
      ctx.fillStyle=gradient;ctx.fillRect(0,y,512,240);
      for(let x=0;x<512;x+=4) {
        if(x<(y?153:35)||x>(y?310:432)){
          ctx.fillStyle='rgba(227,222,201,'+((y?.33:.14)+.17*rand()+.13*Math.sin(x*.35))+')';
          ctx.fillRect(x,y,4,240);
        }
      }
      for(let x=0;x<512;x+=52) {
        ctx.fillStyle='#0a1d2a25';
        const h=50+rand()*65;
        ctx.fillRect(x,y+240-h,52,h);
      }
      paneChannels(ctx,512,240,y);
    }
  });
}

// Contact around the actual three panes. Overlapping sashes have slightly
// different coatings. The shared street environment still supplies the
// view-dependent reflection, including on the original 114 windows.
function paneChannels(ctx,w,h,y){
  const dx=w/3;
  for(let i=0;i<3;i++){
    const x=dx*i;
    const coating=ctx.createLinearGradient(0,y,0,y+h);
    coating.addColorStop(0,'#0b182950');
    coating.addColorStop(.23,['#a0c8d935','#a0c8d913','#f5e2ba15'][i]);
    coating.addColorStop(.74,'#20384a16');
    coating.addColorStop(1,'#131f3166');
    ctx.fillStyle=coating;ctx.fillRect(x,y,dx,h);
    const edge=ctx.createLinearGradient(x,0,x+dx,0);
    edge.addColorStop(0,'#142431a8');edge.addColorStop(.14,'#14243100');
    edge.addColorStop(.91,'#14243100');edge.addColorStop(1,'#14243169');
    ctx.fillStyle=edge;ctx.fillRect(x,y,dx,h);
  }
}

// Local X is two metres across; -Z points out of the wall. Each instance
// stretches to the source opening, keeping the depth in physical metres.
function frame(B,scene,atlas,variant) {
  const kit=batch(B,scene,'residential-sash-'+variant);
  const white=[.49,.49,.49,.51,.51,.51,.51,.49];
  const face=(a,b,c,d,color,light)=>kit.quad(a,b,c,d,color,white,light);
  const rect=(l,b,r,t,d)=>[[l,b,-d],[l,t,-d],[r,t,-d],[r,b,-d]];
  let outer=rect(-.085,-.112,2.085,1.43,-.024);
  function surround(inset,bottom,depth,color,tones) {
    const inner=rect(inset,bottom,2-inset,1.35-inset,depth);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      face(outer[i],outer[j],inner[j],inner[i],color,tones[i]);
    }
    outer=inner;
  }
  // Sloped concrete returns, painted aluminium rim, recessed reveal and gasket.
  surround(-.046,-.058,.066,0xc1c4c2,[.78,1,.86,.6]);
  surround(.017,.012,.066,0xe1e2dd,[.94,1,.91,.88]);
  surround(.029,.025,.017,0x9bacae,[.72,.46,.82,.93]);
  surround(.046,.047,.017,0x29373e,[.91,.73,.85,1]);
  // The generated high-rise glazing already carries reflections, curtains
  // and mullions. Only add a physical reveal, sill and guard at close range.
  const trimOnly=variant===3;
  if(!trimOnly){
    const v=variant===1 ? .015 : .545;
    kit.quad(...rect(.024,.023,1.976,1.326,.012),0xffffff,[.01,v,.01,v+.44,.99,v+.44,.99,v],
      variant?[.72,.89,.97,.8]:[.9,1,.93,.82]);
  }
  function strip(l,b,r,t,back,d,color,horizontal=false) {
    const [a,f,c,e]=rect(l,b,r,t,d);
    face(a,f,c,e,color,[.85,1,1,.85]);
    const [A,F,C,E]=rect(l,b,r,t,back);
    face(A,F,f,a,color,.65);face(e,c,C,E,color,.71);
    if(horizontal) {
      face(f,F,C,c,color);face(A,a,e,E,color,.56);
    }
  }
  strip(-.087,-.096,2.087,-.041,-.024,.128,0xb5b9b6,true);
  if(!trimOnly)for(const u of [.67,1.33])strip(u-.022,.041,u+.022,1.31,.011,.041,0xd3dad9);
  if(variant===2){
    // Smaller mullions and a transom on non-residential elevations.
    strip(.01,.948,1.99,.984,.011,.044,0x9da8ad,true);
  }else{
    // Model the low protective grille already drawn in residential-windows.
    for(let i=0;i<=14;i++) {
      const u=.05+i*1.9/14;
      strip(u-.009,-.041,u+.009,.407,.078,.099,0xa4afb0);
    }
    strip(-.006,.39,2.006,.432,.054,.117,0xd2d8d6,true);
  }
  const mesh=kit.finish({texture:atlas});
  if(trimOnly)mesh.material.diffuseColor.set(.71,.73,.72);
  else if(atlas)streetReflection(B,scene,mesh.material);
  mesh.metadata={mapKind:'residentialTrim',facadeStatus:'schematic_not_surveyed'};
  mesh.isVisible=false;
  return mesh;
}

// The existing 114 opening coordinates determine the position of each sash.
// Drapes, blinds, seams and contact shades are visual estimates. Nothing here
// changes the mapped footprint, the porch, the walkable steps or their bounds.
const HOME='way/252997596';

function curtainAtlas(B,scene) {
  if(!scene.getEngine().getRenderingCanvas())return;
  return paint(B,scene,'114-curtains',512,512,ctx=>{
    const random=seeded(114);
    // Eight groups of curtains, including open glass and a lowered blind.
    const widths=[[18,74],[5,24],[91,76],[153,87],[32,13],[49,6],[70,58],[0,0]];
    widths.forEach(([left,right],tile)=>{
      ctx.save();
      ctx.translate((tile%2)*256,(tile>>1)*128);
      const gradient=ctx.createLinearGradient(0,0,0,128);
      const sky=['#89aabb','#6e97ac','#99b3b6','#7499b0'][tile%4];
      for(const [y,col] of [[0,'#1f3444'],[.17,sky],[.5,'#516b7f'],[1,'#233240']])
        gradient.addColorStop(y,col);
      ctx.fillStyle=gradient;ctx.fillRect(0,0,256,128);
      for(let x=0;x<256;x++){
        if(x>=left && x<256-right)continue;
        const fold=Math.cos(x*.47+.5*Math.sin(x*.33));
        const alpha=.42+.14*fold+.07*random();
        ctx.fillStyle='rgba('+(tile%3?'207,202,183,':'183,199,206,')+alpha+')';
        ctx.fillRect(x,0,1,128);
      }
      if(tile===4||tile===6) {
        const drop=tile===4?39:84;
        ctx.fillStyle='#b3ad98b3';ctx.fillRect(0,0,256,drop);
        for(let j=4;j<drop;j+=5){
          ctx.fillStyle='#dddaca88';ctx.fillRect(0,j-1,256,1);
          ctx.fillStyle='#3235324a';ctx.fillRect(0,j,256,1);
        }
        ctx.fillStyle='#202c3377';ctx.fillRect(0,drop,256,3);
      }
      // Recesses and different curtain fabrics belong to the window
      // sheet, so the mapped 114 shell and its eight UV slots stay intact.
      if(tile===0||tile===3||tile===7){
        const u=tile===0?86:tile===3?0:171;
        const depth=ctx.createLinearGradient(u,0,u+84,0);
        depth.addColorStop(0,'#071115ea');depth.addColorStop(.25,'#1d292fd8');
        depth.addColorStop(.86,'#273134d4');depth.addColorStop(1,'#121e20db');
        ctx.fillStyle=depth;ctx.fillRect(u,0,84,128);
        ctx.fillStyle='#b1bbb9';ctx.fillRect(u+3,0,2,128);
        ctx.fillStyle='#e1d9b55e';ctx.fillRect(u+6,26,67,3);
      }
      if(tile===2||tile===5){
        const warm=tile===2,edge=warm?146:0;
        for(let x=0;x<110;x++){
          const fold=Math.sin(x*.31+Math.sin(x*.41)*.5);
          ctx.fillStyle='rgba('+(warm?'240,224,197,':'206,221,220,')+(.67+.19*fold)+')';
          ctx.fillRect(edge+x,0,1,128);
        }
      }
      if(tile===5||tile===7){
        // A few pots just behind the safety rail. Leave most windows clear.
        for(let j=0;j<4;j++){
          const x=tile===7?18+j*31:119+j*28;
          ctx.fillStyle=j%2?'#945f46':'#c0b39c';ctx.fillRect(x,113,20,15);
          ctx.fillStyle='#455443';ctx.fillRect(x+9,84,2,30);
          for(let i=0;i<14;i++){
            ctx.fillStyle=(j+i)%3?'#34483a':'#657d4b';
            ctx.fillRect(x+random()*22-3,90+random()*23-j*4,4+random()*5,6+random()*9);
          }
        }
      }
      if(tile===1||tile===7){
        ctx.fillStyle='#162529ad';ctx.fillRect(0,26,256,5);
        ctx.fillStyle='#dce0dc';ctx.fillRect(0,26,256,2);
      }
      // A soft shadow behind the upper channel and beneath moving sashes.
      const lip=ctx.createLinearGradient(0,0,0,21);
      lip.addColorStop(0,'#101b25d4');lip.addColorStop(1,'#101b2500');
      ctx.fillStyle=lip;ctx.fillRect(0,0,256,21);
      paneChannels(ctx,256,128,0);
      ctx.restore();
    });
  });
}

// Project records, docs/reference/guil_legacy_scene_v13.json,
// neighborhoodExteriors["way/252997596"], revisions 3–4. Draw the recorded
// building number, open landings, corridor backs and balcony sash groups
// on a single sheet. No photography or v13 future branding is embedded.
function homeAtlas(B,scene){
  if(!scene.getEngine().getRenderingCanvas())return;
  return paint(B,scene,'114-exterior',1024,1024,ctx=>{
    const rand=seeded(11406);
    const fill=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
    for(let tile=0;tile<16;tile++){
      ctx.save();ctx.translate(tile%4*256,Math.floor(tile/4)*256);
      ctx.beginPath();ctx.rect(0,0,256,256);ctx.clip();
      const sky=ctx.createLinearGradient(0,0,0,256);
      sky.addColorStop(0,'#253140');sky.addColorStop(.4,'#a0b8c2');
      sky.addColorStop(.72,'#65737a');sky.addColorStop(1,'#2c363e');
      if(tile===0){
        fill('#fff',0,0,256,256);
        for(let i=0;i<4600;i++)fill('#958b6e1a',rand()*256,rand()*256,1,1);
      }else if(tile<3){
        // The top 40 pixels are a repeating 13-rib strip. Mip filtering
        // keeps narrow grooves stable at grazing angles and at distance.
        fill(tile===1?'#65758b':'#e6e7e5',0,0,256,256);
        fill('#fafaf8',0,0,256,40);
        for(let i=0;i<13;i++){
          const x=3+250*(i+.5)/13;
          fill('#b4b9bb',x,0,1.64,40);fill('#fff',x+1.64,0,2,40);
        }
        fill('#cacac7',0,34,256,.7);
        ctx.fillStyle=tile===1?'#e8e9e5':'#303a45';ctx.textAlign='center';
        ctx.font='bold 138px Arial';ctx.fillText('114',128,189);
      }else if(tile===3){
        fill('#c1c6c7',0,0,256,256);
        fill('#384345',15,15,173,226);
        for(let i=0;i<32;i++)fill('#bfc7c6',15,16+i*7,173,2);
        fill('#7c8b8e',200,27,39,17);
        for(let i=0;i<5;i++)fill('#939da2',206+i*6,68,3,148);
      }else if(tile<8){
        // Deep reveals, service doors and a ceiling conduit behind the
        // parapet. One texture repeat per landing rather than per storey.
        fill('#4e5555',0,0,256,256);
        fill('#212a32',0,0,256,58);fill('#899193',0,54,256,4);
        fill('#272f34',0,62,256,5);
        if(tile<7){
          for(const u of tile===6?[4,191]:[tile===5?4:191]){
            fill('#252c32',u,84,61,173);
            fill(['#535f67','#4f585e','#6a706f'][tile-4],u+4,90,54,166);
            fill('#adb2a8',u+17,104,22,6);
            fill('#bbbdae',u+48,201,3,20);
            fill('#919991',u+66,162,7,25);
          }
          fill('#1a242b',0,242,256,14);
        }else{
          fill('#283340',0,0,256,256);
          fill('#1b232b',3,0,20,256);
          fill('#161f29',23,0,81,256);
          fill('#131d24',0,0,256,45);
          fill('#44545f',104,60,132,148);
          fill('#768286',0,184,256,6);
          fill('#1b252b',0,191,256,5);
        }
      }else{
        const count=tile<12?3:4,w=252/count;
        fill('#d4d6d2',0,0,256,256);
        for(let i=0;i<count;i++){
          const x=2+i*w;
          fill('#3a4349',x,4,w-2,246);
          fill(sky,x+2,8,w-6,237);
          const shade=rand(),curtain=rand()>.5?'#c4b8a9bc':'#cbd0c6d6';
          if(shade<.22)fill('#1f292ddd',x+3,11,w-7,227);
          else for(let j=0;j<(w-7)*shade;j+=2){
            fill(curtain,x+3+j,11,2,226);
            if(j%6===0)fill('#38424830',x+3+j,11,2,226);
          }
          fill('#ffffff76',x+2,9,1,232);
        }
        fill('#25303f70',0,0,256,21);
        fill('#2c38449c',0,156,256,100);
        for(let x=4;x<256;x+=7){
          fill('#23313a',x,154,2,102);fill('#b0bcbf',x,154,1,102);
        }
        fill('#222a30',0,154,256,6);fill('#c4cdcb',0,152,256,3);
      }
      ctx.restore();
    }
  });
}

function homeDetails(B,scene,home,openings) {
  const masonry=batch(B,scene,'114-wall-finishes');
  const panes=batch(B,scene,'114-inset-glazing');
  const ring=home.rings[0];
  const facing=ring.slice(1).reduce((a,[x,z],i)=>a+ring[i][0]*z-ring[i][1]*x,0);
  const homeWindows=openings.filter(o=>o.id===HOME);
  const outline=facing<0?[...ring].reverse():ring;
  const pitch=home.height/home.floorCount,top=home.height;
  const white=0xe6e7e5,blue=0x748599;
  function wall(x,z,c,s) {
    const pt=(u,y,d)=>[x+u*c+d*s,y,z+u*s-d*c];
    function panel(l,r,low,high,d,D,color=0xffffff,tones=1,tile=0,strip=false){
      // Inset atlas coordinates against mip bleeding at oblique angles.
      const u=tile%4*.25,v=1-Math.floor(tile/4)*.25;
      // Local U runs to the viewer's left on the right-handed map.
      const a=u+.247,b=u+.003;
      const bottom=strip?v-.035:v-.247,upper=!strip&&(tile===1||tile===2)?v-.047:v-.003;
      masonry.quad(pt(l,low,d),pt(l,high,D),pt(r,high,D),pt(r,low,d),
        color,[a,bottom,a,upper,b,upper,b,bottom],tones);
    }
    function cheek(u,y,Y,d,D,color){
      masonry.quad(pt(u,y,d),pt(u,Y,d),pt(u,Y,D),pt(u,y,D),
        color,[.02,.77,.02,.98,.23,.98,.23,.77],[.64,.94,.93,.65]);
    }
    return {pt,panel,cheek};
  }
  for(let i=1;i<outline.length;i++){
    const [x,z]=outline[i-1],[X,Z]=outline[i];
    const w=Math.hypot(X-x,Z-z);
    if(w<.1)continue;
    const c=(X-x)/w,s=(Z-z)/w;
    const {panel,cheek}=wall(x,z,c,s);
    const entry=Object.values(home.entrances).some(e=>{
      const [a,b]=e.wallCenter??e.wall;
      return Math.hypot((x+X)/2-a,(z+Z)/2-b)<.2;
    });
    if(entry){
      // Retain both mapped entrance walls and their original sash
      // locations. The canopy, window and door have their own meshes.
      for(const a of [0,w-.92]){
        panel(a,a+.92,3.92,top,.019,.019,c>0?white:0x737d81,[.71,.98,.98,.71]);
        panel(a+.095,a+.82,3.92,top,.16,.16,white,[.76,.98,.98,.76]);
        cheek(a+.095,3.92,top,.015,.16,white);
        cheek(a+.82,3.92,top,.16,.015,white);
      }
      for(let f=2;f<home.floorCount;f++){
        const y=pitch*f;
        panel(.82,w-.825,y-.115,y,.014,.087,0x999f9c);
        panel(.82,w-.825,y,y+.056,.087,.014,white);
      }
      continue;
    }
    const end=Math.abs(s)>.95&&w>8;
    const corridor=c>.97&&w>8,balcony=c<-.97&&w>6;
    // Keep all original source triangles. Only the entrance bays still
    // take the default protruding window frames. On a corridor the three
    // glass leaves remain visible on the back wall behind its parapet.
    if(end||corridor||balcony)for(const o of homeWindows){
      const u=(o.mx-x)*c+(o.mz-z)*s;
      if(u<0||u>w||Math.abs((o.mx-x)*s-(o.mz-z)*c-OFFSET)>.001)continue;
      o.covered=true;
      o.corridor=corridor;
    }
    if(end){
      // Opposite blank, ribbed gables have different paint and number
      // positions. 9 m is an estimated paint break, not a floor survey.
      const east=s>0,paint=east?white:0x65758b;
      const shade=y=>.71+.26*Math.min(1,y/12);
      for(let f=0;f<home.floorCount;f++){
        const y=pitch*f,Y=y+pitch;
        for(let j=0;j<4;j++){
          panel(j*w/4,(j+1)*w/4,y,Y,.081,.081,east&&y<9?0x999ea7:paint,
            [shade(y),shade(Y),shade(Y),shade(y)],1,true);
        }
      }
      if(east){
        for(const t of [.18,.82])panel(t*w-.09,t*w+.09,9,top,.101,.101,0x718090);
      }else panel(w-1.5,w,9,top,.101,.101,white);
      for(const y of east?[11.5,28.5]:[21.5,30.8]){
        const a=east?2:1.68;
        panel(w/2-a,w/2+a,y-1.31,y+1.31,.112,.112,0xffffff,
          [shade(y-1.31)*.96,shade(y+1.31)*.96,shade(y+1.31)*.96,shade(y-1.31)*.96],east?2:1);
      }
      continue;
    }
    if(corridor){
      const inner=w>10,n=inner?3:2;
      // Four real wall spans, outer / inner / inner / outer. The light
      // bands are staggered between them in the 2025 north observations.
      const light=inner?[3,5,6,8,9,11]:[3,4,6,7,9,10];
      for(let f=0;f<home.floorCount;f++){
        const y=f*pitch,cap=y+1.05,Y=y+pitch;
        const d=f?.32:.205,paint=light.includes(f)?0xe4e7e7:blue;
        for(let j=0;j<n;j++){
          panel(j*w/n,(j+1)*w/n,cap-.01,Y-.13,.044,.044,0xffffff,
            [.92,.63,.63,.92],j===0?4:j===n-1?5:6);
        }
        panel(0,w,y,cap-.06,d,d,paint,[.69,1,1,.69]);
        panel(0,w,cap-.06,cap,d+.012,d+.012,0xbfc4c2);
        panel(0,w,cap,cap,d+.012,.024,white);
        panel(0,w,Y-.13,Y-.13,.041,d,0x5d696d);
        panel(0,w,Y-.13,Y,d,d,white,[.69,.93,.93,.69]);
        for(let j=1;j<n;j++){
          const u=j*w/n;
          panel(u-.047,u+.047,cap,Y-.13,d-.067,d-.067,0xabafae,[.86,.45,.45,.86]);
        }
      }
      for(const u of [0,w])cheek(u,0,top,u?.32:.006,u?.006:.32,white);
      continue;
    }
    if(balcony){
      // Eight glazed stacks with 3 or 4 sashes, at the widths recorded
      // for each south wing. Keep the lower projection inside the player
      // radius. The central recessed stair and its landing are untouched.
      panel(0,w,0,top,.075,.075,white,[.65,1,1,.65]);
      const outer=w>10,west=(x+X)/2<home.entrances.north.wallCenter[0];
      const bays=!outer?[[.5,5.2]]:west?[[.15,3.8],[.49,3.8],[.81,5.5]]:[[.19,5.5],[.51,3.8],[.85,3.8]];
      for(const [j,[t,width]] of bays.entries()){
        const l=w*t-width/2,r=w*t+width/2;
        for(const u of [l,r])cheek(u,.25,top-.08,u===l?.072:.208,u===l?.208:.072,white);
        const fabric=seeded(114+i*7919+j*61);
        let variant=Math.floor(4*fabric());
        for(let f=0;f<home.floorCount;f++){
          const y=pitch*f,Y=y+pitch,d=f?.28:.215;
          variant=(variant+1+Math.floor(fabric()*3))%4;
          const tile=(width>4?12:8)+variant;
          panel(l,r,y+.25,Y-.19,.182,.182,0xffffff,[.78,.88,.88,.78],tile);
          panel(l,r,y+.035,y+.25,d,d,white,[.77,1,1,.77]);
          panel(l,r,y+.25,y+.25,d,.18,white);
          panel(l,r,Y-.19,Y-.19,.18,d,0x596367);
          panel(l,r,Y-.19,Y,d,d,white,[.61,.93,.93,.61]);
          panel(l,r,y+1.15,y+1.193,d,d,0xbfc8c8);
        }
        if(!outer){
          // Recorded security grilles flanking the lower south entrance.
          // Keep the grille behind the condensers, off the stair route.
          for(let k=0;k<=28;k++){
            const u=l+.05+k*(width-.1)/28;
            panel(u-.012,u+.012,.4,2.5,.216,.216,0xb2bab8);
          }
          for(const y of [.4,1.46,2.46])panel(l+.04,r-.04,y,y+.04,.22,.22,0xc3c8c4);
          for(const [u,y] of [[w*(west?.22:.78),.83],[w*.78,3.9]]){
            const d=y<2?.23:.41;
            panel(u-.4,u+.4,y-.285,y+.285,d,d,0xffffff,.95,3);
            panel(u-.4,u+.4,y+.285,y+.285,d,.18,white);
            cheek(u-.4,y-.285,y+.285,.18,d,0x999c9b);
            cheek(u+.4,y-.285,y+.285,d,.18,0x999c9b);
          }
        }
      }
      continue;
    }
    panel(0,w,0,top,.017,.017,white,[.71,1,1,.71]);
    if(c>.97&&w>1.8&&w<2.2){
      // East and west open landings flank the central glazed core.
      for(let f=1;f<home.floorCount;f++){
        const y=f*pitch+1;
        panel(.05,w-.05,y,y+1.45,.043,.043,0xffffff,1,7);
        panel(.05,w-.05,y-.105,y,.176,.176,white);
        panel(.05,w-.05,y,y,.176,.035,0xa8afad);
      }
    }
  }
  for(const o of homeWindows) {
    const {x,y,z,dx,dz,w,h}=o,c=dx/w,s=dz/w;
    const {pt,panel}=wall(x-OFFSET*s,z+OFFSET*c,c,s);
    if(!o.covered){
      panel(-.045*w,1.045*w,y-.238,y-.081,.012,.012,0xffffff,[.93,.39,.39,.93]);
    }
    const random=seeded((Math.round(x*100)*7919)^(Math.round(z*100)*181)^Math.round(y*100));
    const tile=Math.floor(random()*8),u=(tile%2)*.5,v=1-Math.floor(tile/2)*.25;
    // Inset sheets end inside the uprights and above the guard. The original
    // painted grill remains visible behind distant panes when 3D trim drops.
    // Tuned glass and screen colours are illustrative. Keep adjacent panes
    // related without making a whole storey appear to use identical glass.
    const tint=[0xc3d5df,0xf0f3f2,0xfff9ea,0xdde4dc,0xe8ebed,0xd8e4e7,0xfff8eb,0xe8eef0][tile];
    for(const [l,r] of [[.023,.331],[.34,.66],[.669,.977]]) {
      const bottom=y+.31*h,top=y+.965*h,depth=.055;
      const a=u+.01+l*.48,b=u+.01+r*.48,k=(.79+random()*.21)*(o.corridor?.55:1);
      panes.quad(pt(l*w,bottom,depth),pt(l*w,top,depth),pt(r*w,top,depth),pt(r*w,bottom,depth),
        tint,[a,v-.242,a,v-.008,b,v-.008,b,v-.242],[k*.87,k,k*.97,k*.84]);
    }
  }
  // The front face of the existing north stair cheek is 13 cm thick.
  // Keep all trim inside its existing vertical span, clear of the stair.
  const north=home.entrances.north;
  if(north?.sideWall) {
    const [[x,z],[X,Z]]=north.sideWall;
    const w=Math.hypot(X-x,Z-z),top=north.topY+.51;
    const {panel}=wall(x,z,(X-x)/w,(Z-z)/w);
    panel(0,w,.15,top-.08,.071,.071,0xd0ccc0,[.54,.95,.95,.54]);
    panel(0,w,top-.15,top-.074,.078,.078,0xbab9b1,[1,.55,.55,1]);
    panel(0,w,top-.074,top-.012,.082,.082,0xe4e2dc);
    panel(0,w,top-.012,top,.082,.066,0xffffff);
    for(let k=1;k<4;k++){
      const u=k*w/4;
      panel(u-.009,u+.009,.15,top-.15,.08,.08,0x81837e);
    }
  }
  const base=masonry.finish({texture:homeAtlas(B,scene)});
  const glass=panes.finish({texture:curtainAtlas(B,scene)});
  if(glass?.material.diffuseTexture)streetReflection(B,scene,glass.material);
  const meshes=[base,glass].filter(Boolean);
  for(const mesh of meshes){
    mesh.isVisible=false;
    mesh.metadata={mapKind:'residentialFinish',buildingId:HOME,range:62,
      facadeStatus:'schematic_not_surveyed',reference:'jugong2-114-exterior-v4'};
  }
  return meshes;
}

// Schematic material variations use the source outline and stable building
// ID. The survey provides the footprint and some floor counts, not finishes.
const shellKinds=new Set(['apartment','building','commercial']);
const tint={
  apartment:[0xfffef9,0xeaf0f0,0xf5efe2,0xecf3fa,0xfff7ed,0xf6f6f6],
  building:[0xc7bdb0,0xe5dfd3,0xd3d5d4,0xc1cacc,0xd8c2ac,0xe4dcd5],
  commercial:[0xd1c8bc,0xb3c0c5,0xe6ddc6,0xd0c4be,0xede8dd,0xc4bcc1],
};
const canopy=[0x36546a,0x846654,0x824846,0x475f53,0x5d6876,0x495f73,0x966642];
const coord=(x,z)=>key(Math.round(x*10000),Math.round(z*10000));
const edge=(a,b)=>a<b?a+'/'+b:b+'/'+a;

// Six school wings have only the generic building=yes tag. Use the school
// finish where every corner lies on the mapped campus. Do not change use
// or add a name to a feature, even when an outline is entirely contained.
function campusFinish(building,campuses){
  if(building.kind!=='building'||building.use!=='yes')return building;
  const inside=campuses.some(ring=>building.rings[0].every(([x,z])=>{
    let hit=false;
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const [a,b]=ring[j],[u,v]=ring[i];
      if((b>z)!==(v>z)&&x<a+(u-a)*(z-b)/(v-b))hit=!hit;
    }
    return hit;
  }));
  return inside?{...building,campusFinish:true}:building;
}

function style(building){
  let h=31;
  for(const ch of building.id)h=(Math.imul(h,16777619)^ch.charCodeAt(0))>>>0;
  return h;
}

function siding(B,scene){
  return paint(B,scene,'district-masonry',256,256,c=>{
    const random=seeded(508);
    c.fillStyle='#a3a19d';c.fillRect(0,0,256,256);
    for(let y=0;y<256;y+=32)for(let x=0;x<256;x+=64){
      const k=215+Math.floor(random()*19),warm=Math.floor(random()*8)-3;
      c.fillStyle='rgb('+(k+warm)+','+k+','+(k-2-warm)+')';c.fillRect(x+1,y+1,63,31);
      c.fillStyle='#fffcf5b4';c.fillRect(x+1,y+1,63,1);
      c.fillStyle='#fff7e56e';c.fillRect(x+1,y+1,1,30);
      c.fillStyle='#58564b22';c.fillRect(x+63,y+1,1,30);
      c.fillStyle='#63656051';c.fillRect(x+1,y+31,63,1);
      for(let i=0;i<4;i++){
        const h=1+random()*6;
        c.fillStyle='#685d4b19';c.fillRect(x+1+random()*59,y+31-h,1+random()*3,h);
      }
    }
    for(let i=0;i<6400;i++){
      c.fillStyle=i%2?'#57463526':'#fffef249';
      c.fillRect(random()*256,random()*256,1.45,.91);
    }
  });
}

// Decorate the existing draw calls, including roofs. A wall may have its
// triangles in different chunks. Use plan coordinates, never chunk order.
function finishShells(B,scene,buildings){
  const colors=new Map(),roofs=new Map();
  const roofTones=[0x93aaa1,0x9ab3ad,0xb5b9b0,0x809d98,0xb9b8aa];
  for(const b of buildings){
    const seed=style(b),pilot=b.id===HOME||b.entrances||nearbyFronts({features:[b]}).length;
    let color=b.id===HOME?0xffffff:tint[b.kind][seed%tint[b.kind].length];
    if(!pilot){
      if(b.use==='교육연구시설'||b.campusFinish)color=0xc08b78;
      if(b.use==='train_station')color=0x849da8;
    }
    const roof=pilot?0xb6bab3:roofTones[seed%roofTones.length];
    for(const [x,z] of b.rings[0]){
      const id=coord(x,z);
      // Shared corners use the same tint regardless of feature ordering.
      colors.set(id,Math.min(colors.get(id)??0xffffff,color));
      roofs.set(id,Math.min(roofs.get(id)??0xffffff,roof));
    }
  }
  const tile=scene.getEngine().getRenderingCanvas()&&buildings.some(b=>b.kind!=='apartment')?siding(B,scene):null;
  for(const mesh of scene.meshes){
    const kind=mesh.metadata?.mapKind;
    if(!shellKinds.has(kind)||!mesh.isVisible||mesh.material?.name!=='district-'+kind)continue;
    const xyz=mesh.getVerticesData(B.VertexBuffer.PositionKind);
    const normal=mesh.getVerticesData(B.VertexBuffer.NormalKind);
    if(!xyz||!normal)continue;
    const tones=new Float32Array(xyz.length/3*4);
    const uv=kind==='apartment'?null:new Float32Array(xyz.length/3*2);
    const repeat=kind==='commercial'?2.4:4.8;
    for(let i=0,j=0,u=0;i<xyz.length;i+=3){
      const x=xyz[i],y=xyz[i+1],z=xyz[i+2];
      const top=Math.abs(normal[i+1])>.9;
      const color=top?roofs.get(coord(x,z))??0xb6bab3:colors.get(coord(x,z))??0xffffff;
      const shade=top?.9:.77+.23*Math.min(1,Math.max(0,y)/12);
      tones[j++]=(color>>16)*shade/255;
      tones[j++]=((color>>8)&255)*shade/255;
      tones[j++]=(color&255)*shade/255;
      tones[j++]=1;
      if(uv){
        uv[u++]=(top||Math.abs(normal[i+2])>Math.abs(normal[i])?x:z)/repeat;
        uv[u++]=(top?-z:y)/repeat;
      }
    }
    mesh.setVerticesData(B.VertexBuffer.ColorKind,tones);
    if(uv&&tile){
      mesh.setVerticesData(B.VertexBuffer.UVKind,uv);
      mesh.material.diffuseTexture=tile;
      mesh.material.diffuseColor.set(1,1,1);
    }
  }
}

// Small, illustrative sheet-metal caps on the existing flat roofs. Reuse
// the trim batch for each block and leave measured wall heights untouched.
// The incircle is wholly inside the source roof triangle even on a concave
// building with a light well. A shared corner alone never identifies a roof.
export function roofDetails(fronts,chunks){
  const keys=new Map(),sites=new Map();
  for(const {b} of fronts){
    if(sites.has(b.id)||b.height<3||b.rings.length!==1)continue;
    sites.set(b.id,{b});
    for(const [x,z] of b.rings[0]){
      const k=b.kind+'/'+b.height+'/'+coord(x,z);
      keys.set(k,keys.has(k)&&keys.get(k)!==b.id?null:b.id);
    }
  }
  for(const {kind,positions:p} of chunks){
    if(!shellKinds.has(kind))continue;
    for(let i=0;i<p.length;i+=9){
      const y=p[i+1];
      if(y<3||y!==p[i+4]||y!==p[i+7])continue;
      const owner=j=>keys.get(kind+'/'+y+'/'+coord(p[i+j],p[i+j+2]));
      const id=owner(0);
      if(!id||owner(3)!==id||owner(6)!==id)continue;
      const x=p[i],z=p[i+2],u=p[i+3],v=p[i+5],a=p[i+6],b=p[i+8];
      const l=Math.hypot(a-u,b-v),m=Math.hypot(x-a,z-b),n=Math.hypot(u-x,v-z),sum=l+m+n;
      const r=Math.abs((u-x)*(b-z)-(v-z)*(a-x))/sum;
      const site=sites.get(id);
      if(!(r>2.28)||site.r>=r)continue;
      Object.assign(site,{r,x:(l*x+m*u+n*a)/sum,z:(l*z+m*v+n*b)/sum,y});
    }
  }
  const valid=[...sites.values()].filter(p=>p.r);
  for(const site of valid){
    // Align covers with the long eave, never with the diagonal chosen
    // by the triangulator. The incircle is safe for any rotation.
    const ring=site.b.rings[0];
    let span=0;
    for(let i=1;i<ring.length;i++){
      const dx=ring[i][0]-ring[i-1][0],dz=ring[i][1]-ring[i-1][1];
      const d=dx*dx+dz*dz;
      if(d>span){span=d;site.angle=Math.atan2(dz,dx);}
    }
  }
  return valid;
}

// Project the same estimated afternoon sun as district-landscape onto the
// outside of each tower. In this frame a ray moves one unit along for
// every metre of elevation. Only the crossed roof edges can shade a point.
// This is computed once on the CPU, not a visibility or sunshine study.
export function towerLight(buildings,localSun){
  const dx=.49/.79,dz=.39/.79,k=1/(dx*dx+dz*dz);
  const side=(x,z)=>z*dx-x*dz,along=(x,z)=>(x*dx+z*dz)*k;
  const half=localSun?.shadowFrustumSize*.5;
  // Project into the orthographic light's horizontal and vertical axes.
  // Its direction is (dx,-1,dz), so along(x,z)+y is constant along a ray.
  const lateralScale=Math.sqrt(k),heightScale=1/Math.sqrt(1+k);
  function beyondLocalMap(x,y,z){
    if(!(half>0))return 1;
    const origin=localSun.position;
    const a=x-origin.x,b=z-origin.z;
    const u=side(a,b)*lateralScale,v=(along(a,b)+y-origin.y)*heightScale;
    return Math.min(1,Math.max(0,(Math.max(Math.abs(u),Math.abs(v))-half+3)/6));
  }
  const shadowHeight=roofShadowHeight(buildings);
  return ({x,z,c,s,b})=>{
    // The material already shades walls facing away from the sun.
    const exposure=Math.max(0,Math.min(1,(dz*c-dx*s)*2));
    const skyline=new Map();
    function cutoff(u){
      if(!exposure)return 0;
      // Share one ray between a narrow trim and the glass directly behind it.
      const slot=Math.round(u*4);
      if(skyline.has(slot))return skyline.get(slot);
      const roof=shadowHeight(x+c*slot*.25,z+s*slot*.25,b.id);
      skyline.set(slot,roof);
      return roof;
    }
    return (u,y)=>{
      const shade=Math.max(0,Math.min(1,(cutoff(u)-y+1.1)/2.2));
      const sky=.80+.20*Math.min(1,y/Math.min(22,b.height));
      // Inside the real shadow map, avoid applying the same neighbouring
      // silhouette twice. Fade by world position, independent of camera LOD.
      if(!shade||!exposure)return sky;
      const strength=beyondLocalMap(x+c*u,y,z+s*u);
      return sky*(1-.37*strength*exposure*shade);
    };
  };
}

function roofCap(kit,{x,y,z,angle,b,r}){
  const code=style(b),profile=code%4,palette=(code>>>5)%3;
  const tall=b.kind==='apartment'&&b.height>=24&&r>2.8;
  const stone=[0xc4c5be,0xd1cabb,0xb3c2c5][palette];
  const rim=[0x697b85,0x866d60,0x516d6f][palette];
  const c=Math.cos(angle),s=Math.sin(angle);
  const at=(u,h,v)=>[x+c*u-s*v,y+h,z+s*u+c*v];
  // One enclosure per verified roof. Use a set-back upper stage or
  // staggered short and long sections instead of three intersecting boxes.
  // All corners including the contact shade fit inside .8r by .52r.
  const a=Math.min(r*.8,tall?5.6:2.5),d=a*(.46+palette*.095);
  const height=tall?1.65+palette*.16:.74+palette*.075;
  const pad=tall?.15:.085;
  kit.quad(at(-a,.018,-d),at(-a,.018,d),at(a,.018,d),at(a,.018,-d),
    0x576565,undefined,[.83,.95,1,.96]);
  function hood(l,right,depth,base,top,paint,grill){
    const inset=tall?.09:.055,lip=top-(tall?.17:.09);
    const loop=(h,p)=>[at(l+p,h,p-depth),at(l+p,h,depth-p),
      at(right-p,h,depth-p),at(right-p,h,p-depth)];
    const bottom=loop(base,inset),sill=loop(lip,inset),cap=loop(top,0);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      kit.quad(bottom[i],bottom[j],sill[j],sill[i],paint,undefined,[.54,.54,.98,.98]);
      kit.quad(sill[i],sill[j],cap[j],cap[i],rim,undefined,[.71,.71,1,1]);
    }
    kit.quad(...cap,0xd6d7cc);
    if(!grill)return;
    for(const sign of [-1,1]){
      const span=right-l,lo=base+(lip-base)*.23,hi=lip-(lip-base)*.13;
      const u=sign>0?l+span*.13:right-span*.13,v=u+span*sign*(tall?.42:.74);
      const band=(y0,y1,offset,color)=>{
        const z=sign*(depth-inset+offset);
        kit.quad(at(u,y0,z),at(v,y0,z),at(v,y1,z),at(u,y1,z),color);
      };
      band(lo,hi,.012,0x35464f);
      for(const f of [.25,.5,.75])band(lo+(hi-lo)*f,lo+(hi-lo)*f+.046,.034,0xa8b3b1);
    }
  }
  const end=a-pad,deep=d-pad;
  if(profile===0||profile===1){
    const split=profile===0?a*.32:-a*.17;
    hood(-end,split-.035,deep,0,height,stone,true);
    hood(split+.035,end,deep*(profile===0?.61:.85),0,height*(profile===0?.52:.72),0x9caaac,false);
  }else if(profile===2||tall){
    const level=height*(profile===2?.58:.72);
    hood(-end,end,deep,0,level,stone,true);
    hood(-end*.76,end*(profile===2?.73:.09),deep*.62,level,height,0xb2bdbb,false);
  }else{
    hood(-end,end,deep,0,height,stone,true);
  }
}

// Group several façades in one draw. The small projection on the shop
// canopy is above the eye and inside the collision radius. Keep the fascia
// blank. The exact matched walls are also used for the visible floor details.
function streetBands(B,scene,buildings,chunks,fronts){
  const blocks=new Map();
  // Attach relief only to a wall emitted by building_shell. Ignore roofs,
  // shared party walls, footprints lacking a shell and duplicate geometry.
  const walls=new Map(),displays=new Set();
  for(const {kind,positions:p} of chunks){
    if(!shellKinds.has(kind)&&kind!=='shopfront')continue;
    for(let i=0;i<p.length;i+=9){
      if(p[i]!==p[i+3]||p[i+2]!==p[i+5]||p[i+4]<=p[i+1]||p[i+4]!==p[i+7])continue;
      const id=edge(coord(p[i],p[i+2]),coord(p[i+6],p[i+8]));
      if(kind==='shopfront')displays.add(id);
      else walls.set(id,walls.has(id)?null:{kind,height:p[i+4]});
    }
  }
  for(const b of buildings){
    if(b.id===HOME||b.entrances)continue;
    const commercial=b.kind==='commercial';
    const fitted=commercial&&nearbyFronts({features:[b]}).length>0;
    const plan=b.rings[0],height=b.height;
    const area=plan.slice(1).reduce((sum,[x,z],i)=>sum+plan[i][0]*z-plan[i][1]*x,0);
    if(!area||height<1)continue;
    const ring=area>0?plan:[...plan].reverse(),h=style(b);
    for(let i=1;i<ring.length;i++){
      const [x,z]=ring[i-1],[X,Z]=ring[i],w=Math.hypot(X-x,Z-z);
      if(w<.35)continue;
      const wall=walls.get(edge(coord(x,z),coord(X,Z)));
      if(wall?.kind!==b.kind||Math.abs(wall.height-height)>.0001)continue;
      const name=key(Math.floor((x+X)/192),Math.floor((z+Z)/192));
      if(!blocks.has(name))blocks.set(name,batch(B,scene,'district-relief/'+name));
      const kit=blocks.get(name),c=(X-x)/w,s=(Z-z)/w;
      const pt=(u,y,d)=>[x+c*u+s*d,y,z+s*u-c*d];
      const panel=(l,r,y,Y,d,D,color,low=1,high=1)=>{
        kit.quad(pt(l,y,d),pt(l,Y,D),pt(r,Y,D),pt(r,y,d),color,undefined,[low,high,high,low]);
      };
      // Caps finish at the recorded roof height, including low outbuildings.
      panel(0,w,height-.24,height-.15,.009,.011,0x7a8082,1,.49);
      panel(0,w,height-.15,height,.075,.075,0xbec2bf,.83,1);
      if(fitted)continue;
      const front={b,x,z,w,c,s,h,i,pt,rows:new Map()};
      fronts.set(edge(coord(x,z),coord(X,Z)),front);
      const sill=commercial?.292:.69;
      const color=[0x959890,0xa69a91,0x889699,0xa7a7a2][h%4];
      panel(0,w,.006,sill-.053,.018,.018,color,.49,.95);
      panel(0,w,sill-.053,sill,.038,.038,0xc5c6bf,.67,1);
      if(!commercial||w<3||height<=3)continue;
      const dx=s*OFFSET,dz=-c*OFFSET;
      if(!displays.has(edge(coord(x+dx,z+dz),coord(X+dx,Z+dz))))continue;
      front.display=true;
      // Frame the existing display bays. A slim return and a projected
      // hem give the short cornice a readable silhouette at oblique angles.
      panel(.02,w-.02,2.48,2.56,.046,.049,0x3e4649);
      panel(.02,w-.02,2.54,2.91,.051,.051,0xb8b4a6,.66,.98);
      const bays=Math.max(1,Math.round(w/4));
      for(let j=0;j<bays;j++){
        const a=j*w/bays+.019,e=(j+1)*w/bays-.019;
        const cloth=canopy[(h+Math.floor(j/2)+i)%canopy.length];
        panel(a,e,.29,.367,.092,.092,0xa0a49e,.58,.93);
        panel(a,a+.068,.367,2.48,.076,.076,0x748284,.73,1);
        panel(e-.068,e,.367,2.48,.076,.076,0x8c999b,.73,1);
        panel(a,e,2.29,2.33,.078,.078,0x364248);
        panel(a,e,2.43,2.55,.046,.22,0x383b3f);
        panel(a,e,2.55,2.64,.22,.22,cloth,.68,.89);
        panel(a,e,2.64,2.91,.22,.054,cloth,.82,1);
        panel(a,e,2.91,2.938,.056,.056,0xb3b6af);
        for(const u of [a,e]){
          kit.quad(pt(u,2.43,.046),pt(u,2.55,.22),pt(u,2.64,.22),pt(u,2.91,.054),cloth,undefined,.75);
        }
      }
    }
  }
  if(!blocks.size)return [];
  for(const site of roofDetails(fronts.values(),chunks)){
    const kit=blocks.get(key(Math.floor(site.x/96),Math.floor(site.z/96)));
    if(kit)roofCap(kit,site);
  }
  const material=new B.StandardMaterial('district-relief',scene);
  material.backFaceCulling=false;
  material.specularColor.set(.04,.04,.04);
  return [...blocks.values()].map(kit=>{
    const mesh=kit.finish({material});
    mesh.metadata={mapKind:'districtTrim',facadeStatus:'schematic_not_surveyed'};
    mesh.isVisible=false;
    return mesh;
  });
}

export function createResidentialFacades(B,scene,data) {
  const empty={meshes:[],update(){}};
  const campuses=(data.features??[]).filter(f=>f.kind==='school'&&f.rings?.length===1).map(f=>f.rings[0]);
  const buildings=(data.features??[]).filter(b=>shellKinds.has(b.kind)&&b.id!==data.report?.preservedLandmark?.id)
    .map(b=>campusFinish(b,campuses));
  if(!buildings.length)return empty;
  finishShells(B,scene,buildings);
  // Legacy devices retain the shared finishes, without extra meshes.
  if(!scene.getEngine().getCaps().instancedArrays)return empty;
  const fronts=new Map();
  const bands=streetBands(B,scene,buildings,data.chunks,fronts);
  const openings=matchOpenings(buildings,data.chunks,fronts);
  const light=towerLight(buildings,scene.getLightByName('afternoon-sun'));
  for(const wall of fronts.values()){
    if(!wall.rows.size&&!wall.display)continue;
    const projected=light(wall);
    // Lower façades get a smaller correction: their base, awnings and
    // deeply set display bays already include some ambient occlusion.
    wall.lightAt=wall.b.height>=24?projected:(u,y)=>.35+.65*projected(u,y);
  }
  const elevations=[...districtFrontage(B,scene,fronts.values()),...districtShopfronts(B,scene,fronts.values())];
  const home=data.features.find(f=>f.id===HOME&&f.kind==='apartment'&&f.entrances?.north);
  const details=[...bands,...elevations,...(home?homeDetails(B,scene,home,openings):[])];
  const buckets=new Map();
  for(const o of openings) {
    if(o.covered)continue;
    const id=key(cell(o.mx),cell(o.mz));
    if(!buckets.has(id))buckets.set(id,[]);
    o.variant=o.frameScale?3:o.residential?Math.abs(Math.floor(o.mx*9+o.mz*7+o.y*1.11))%2:2;
    buckets.get(id).push(o);
  }
  const atlas=openings.length?glazing(B,scene):null;
  const meshes=openings.length?[0,1,2].map(n=>frame(B,scene,atlas,n)):[];
  if(openings.some(o=>o.variant===3))meshes.push(frame(B,scene,atlas,3));
  const buffers=meshes.map(()=>new Float32Array(16*LIMIT));
  const anchor=new B.Vector3(Infinity,0,0);
  let active=new Set();
  function update(p) {
    if(B.Vector3.DistanceSquared(p,anchor)<1)return;
    anchor.copyFrom(p);
    for(const mesh of details) {
      const {minimumWorld:min,maximumWorld:max}=mesh.getBoundingInfo().boundingBox;
      const x=Math.max(min.x-p.x,0,p.x-max.x),z=Math.max(min.z-p.z,0,p.z-max.z);
      const radius=mesh.metadata.range??(mesh.metadata.mapKind==='districtTrim'?74:44);
      mesh.isVisible=x*x+z*z<(mesh.isVisible?radius+4:radius)**2;
    }
    const rows=[];
    for(let i=cell(p.x)-1;i<=cell(p.x)+1;i++)for(let j=cell(p.z)-1;j<=cell(p.z)+1;j++){
      for(const o of buckets.get(key(i,j))??[]) {
        const a=p.x-o.mx,b=p.z-o.mz;
        if(a*o.dz-b*o.dx < -o.w)continue;
        o.d2=a*a+b*b+(p.y-o.y-o.h/2)**2;
        // With complete glazing in the atlas only the bevels and rail need
        // geometry. Drop these earlier than the landmark's glass inserts.
        const distance=(active.has(o)?FAR:NEAR)-(o.frameScale?7:0);
        if(o.d2<=distance*distance)rows.push(o);
      }
    }
    if(rows.length>LIMIT) {
      rows.sort((a,b)=>a.d2-b.d2);
      rows.length=LIMIT;
    }
    if(rows.length===active.size&&rows.every(o=>active.has(o)))return;
    active=new Set(rows);
    const counts=meshes.map(()=>0);
    for(const {x,y,z,dx,dz,w,h,variant,lift=0,frameScale=1} of rows){
      const change=(1-frameScale)/2;
      buffers[variant].set([dx*frameScale/2,0,dz*frameScale/2,0, 0,h/1.35,0,0, -dz/w,0,dx/w,0,
        x+dz/w*lift+dx*change,y,z-dx/w*lift+dz*change,1],16*counts[variant]++);
    }
    for(const [i,mesh] of meshes.entries()){
      mesh.isVisible=counts[i]>0;
      if(!mesh.isVisible)continue; // zero instances would draw a stray template
      if(!mesh.thinInstanceCount)mesh.thinInstanceSetBuffer('matrix',buffers[i],16,false);
      else mesh.thinInstanceBufferUpdated('matrix');
      mesh.thinInstanceCount=counts[i];
      mesh.thinInstanceRefreshBoundingInfo();
    }
  }
  return {meshes:[...meshes,...details],update};
}
