import {car,vehicleFinish,paintUV} from './vehicles.js';
import {parked, rearLayout, addRearParking, addApartmentParking} from './rear-parking.js';
import {batch,paint} from './street-kit.js';
import {addDisplays} from './shop-displays.js';
import {addGreenery} from './street-green.js';
import {dressLots} from './district-lots.js';
import {dressCourts} from './district-courts.js';
import {createTraffic} from './district-traffic.js';
import {bakeDaylight,streetReflection} from './daylight.js';

// Street dressing is an interpretation of the local references, not an additional survey.
// Curbs follow the two straight surveyed edges. Do not imply a crosswalk at the spawn.
function streets(kit,solid,rearFence) {
  const {box,rod}=kit,angle=-.051;
  for(const side of [-1,1]){
    const x=side<0?-37.11:-25.095;
    const last=side<0?26:12;
    for(let z=-26;z<last;z++){
      const granite=[0xb1aea2,0xb9b7ae,0xa7a69f,0xb3b1ab,0xbdb9af][(z*13+side+351)%5];
      box(x+side*.11+.051*(z+.5),.059,z+.5,.23,.135,.989,granite,angle);
      box(x-side*.14+.051*(z+.5),.006,z+.5,.28,.009,.997,0x515355,angle);
    }
    for(let z=-26;z<last-1;z+=3)box(x-side*.35+.051*(z+1),.009,z+1,.09,.008,2,0xe7e0bd,angle);
    for(let z=-21;z<=last;z+=8){
      const xx=x+.051*z-side*.16;
      box(xx,.014,z,.27,.015,.64,0x282927,angle);
      for(let j=-5;j<=5;j++)box(xx+.0028*j,.027,z+j*.055,.264,.012,.026,0x655f53,angle);
    }
  }
  box(-31.43,.008,-6,.105,.009,43,0xe3a83d,angle);
  for(let i=0;i<19;i++){
    const x=-35.7+i*.56;
    kit.quad([x-.28,.012,15.97],[x+.37,.012,19.3],[x+.93,.012,19.3],[x+.28,.012,15.97],i%2?0xc29c48:0xbfbcb4);
  }
  for(const [x,z] of [[-26.37,-4.7],[-29.7,8],[-35.5,-7.4],[25.96,1.84]]){
    const y=x>0?-.107:.007;
    for(const [i,r] of [.345,.315,.294].entries()){
      const col=[0x3b3636,0x6e6157,0x4d4441][i];
      for(let k=0;k<24;k++){
        const a=k*Math.PI/12,b=a+Math.PI/12,Y=y+i*.002;
        kit.quad([x,Y,z],[x+r*Math.cos(b),Y,z+r*Math.sin(b)],
          [x+r*Math.cos(a),Y,z+r*Math.sin(a)],[x,Y,z],col);
      }
    }
    for(let j=-3;j<=3;j++)box(x,y+.007,z+j*.065,.37,.006,.018,0x766e62);
  }
  for(const [x,z] of [[-24.8,-13],[-24.75,-11.5],[-24.18,10],[-24.07,11.6],[-36.87,16],[-36.98,14]]){
    solid(x,z,.17,.17,.12,0,.88);
    rod([x,.1,z],[x,.98,z],.082,0x30363a,.064,10);
    for(const y of [.71,.82])rod([x,y,z],[x,y+.055,z],.08,0xf7b637,.08,10);
    box(x,.99,z,.126,.04,.126,0x737876);
  }
  // In the district the fence runs behind the shelter, independent of
  // the roof outline. Keep the legacy rail for the standalone GLB.
  if(rearFence){
    for(let i=1;i<rearFence.length;i++){
      const [x,z]=rearFence[i-1],[X,Z]=rearFence[i];
      const len=Math.hypot(X-x,Z-z),angle=Math.atan2(Z-z,X-x);
      solid((x+X)/2,(z+Z)/2,len,.1,-.12,angle,1.12);
      for(const y of [.16,.91])box((x+X)/2,y,(z+Z)/2,len,.045,.045,0x173f37,angle);
      const count=Math.ceil(len/.23);
      for(let j=0;j<=count;j++){
        const t=j/count,w=j%7===0?.054:.026;
        box(x+t*(X-x),.42,z+t*(Z-z),w,1.08,w,0x173f37,angle);
      }
    }
    return;
  }
  solid(1.595,13.44,35.2,.1,-.12,-.029,.95);
  for(let i=0;i<51;i++){
    const x=-16+i*.69,z=13.95-.02*i;
    rod([x,-.12,z],[x,.82,z],.029,0x41413a);
    for(const y of [.18,.75])rod([x,y,z],[x+.69,y,z-.02],.023,0x3c423f);
    for(let j=1;j<3;j++)rod([x+.23*j,.18,z-.0067*j],[x+.23*j,.75,z-.0067*j],.011,0x373d39,.011,4);
  }
}

function utilities({rod,box},solid){
  const poles=[[-26.16,-32],[-24.95,-12],[-24,12.1]];
  for(const [x,z] of poles) {
    rod([x,.1,z],[x,10.35,z],.17,0x968775,.104,10);
    for(const y of [1.05,1.25,1.45])rod([x,y,z],[x,y+.10,z],.18,0x25272b,.18,9);
    for(const y of [1.15,1.35])rod([x,y,z],[x,y+.10,z],.18,0xedac34,.18,9);
    for(const y of [6.15,9.55]){
      box(x,y,z,2.3,.082,.11,0x4e5257);
      for(const dx of [-1,0,1])rod([x+dx,y,z],[x+dx,y+.28,z],.075,0x46464c,.061);
    }
    box(x-.25,6.84,z,.36,.75,.47,0x6d757a);
    rod([x,5.08,z],[x-1.5,6.37,z],.049,0x747d81);
    rod([x-1.5,6.37,z],[x-2.25,6.38,z],.052,0x747d81);
    box(x-2.53,6.36,z,.78,.14,.36,0x475059);
    box(x-2.53,6.276,z,.67,.036,.32,0xfff4cf);
    solid(x,z,.34,.34,.12);
  }
  function span([x,z],[a,b],h,slack,radius) {
    let prev=[x,h,z];
    for(let i=1;i<=12;i++){
      const t=i/12, pt=[x+(a-x)*t,h-4*slack*t*(1-t),z+(b-z)*t];
      rod(prev,pt,radius,0x272931,radius,4);prev=pt;
    }
  }
  for(let i=0;i<2;i++){
    for(const dx of [-1,0,1]){
      const ends=poles.slice(i,i+2).map(([x,z])=>[x+dx,z]);
      span(...ends,9.8,.52,.017);
      if(dx<1)span(...ends,6.38,.77+.21*dx,.029);
    }
  }
  span(poles[1],[-19.2,-8.2],6.4,.75,.035);
  span(poles[1],[-44.8,-14.5],6.4,.82,.026);
}

// X, Z, heading, colour, body type, actual pavement elevation in metres.
export const cars=[
  [-35.63,-10.8,1.52,0xdedfd8,'sedan',0],[-27.48,7.35,1.52,0x577175,'suv',0],
  ...parked,
  [4.7,6.5,-.18,0xe7e5db,'sedan',-.12],[11.5,4.85,-.18,0x60747c,'crossover',-.12],
  [-4,9,-.18,0x404b57,'crossover',-.12],[-11,-10.55,0,0xb6bcbf,'sedan',-.105],
  [2,20.2,0,0xcaccc9,'crossover',-.12],[7,20.2,0,0x465165,'suv',-.12],[14,20.2,0,0x81878a,'sedan',-.12],
];

// Local visual seam between the model plinth and the survey pavement.
// Reuse the paving texture without changing the source heights or walker support mesh.
export const forecourtHeight=.122;
export function aprons(B,scene,surfaces){
  const mat=surfaces.find(m=>m.material.name==='M_Walkway_Draft')?.material;
  if(!mat)return;
  const tile=batch(B,scene,'paved-shop-aprons');
  const front=batch(B,scene,'front-paving');
  function strip(a,b,c,d,y,group=tile) {
    const p=[a,b,c,d].map(([x,z])=>[x,y,z]);
    const uv=p.flatMap(([x,,z])=>[x/2.4,-z/2.4]);
    group.quad(...p,0xffffff,uv);
  }
  // Continue the +12 cm sidewalk all the way to the recessed west doors.
  // Keep the two lower service lanes out of this walkable plane.
  strip([-22.4,-14],[-22.4,7.78],[-19.05,7.78],[-19.05,-14],forecourtHeight,front);
  strip([-19.05,-3.24],[-19.05,-1.57],[-18.85,-1.57],[-18.85,-3.24],forecourtHeight,front);
  strip([-18.95,7.6],[-18.95,10.12],[18.78,.42],[18.78,-1.97],-.105);
  strip([-18.88,-13.56],[-18.88,-9.00],[-.82,-9.0],[-.82,-13.56],-.105);
  tile.finish({material:mat});
  const paving=front.finish({material:mat});
  return paving;
}

function bicycle(kit,x,z,tint) {
  const {rod,box}=kit;
  function wheel(at){
    const center=[x,.458,at];
    for(let i=0;i<20;i++){
      const pt=j=>[x,.458+.313*Math.cos(j*Math.PI/10),at+.313*Math.sin(j*Math.PI/10)];
      rod(pt(i),pt(i+1),.021,0x25292b,.021,5);
      if(i%2===0)rod(center,pt(i),.004,0x9b9da1,.004,3);
    }
    rod([x-.05,.458,at],[x+.05,.458,at],.045,0x3d4847);
  }
  wheel(z-.54);wheel(z+.54);
  const a=[x,.458,z-.54],b=[x,.41,z-.085],c=[x,.88,z-.15],d=[x,.88,z+.37];
  for(const [s,e] of [[a,b],[a,c],[c,b],[b,d],[c,d],[d,[x,.458,z+.54]]])rod(s,e,.021,tint,.021,6);
  rod(c,[x,1,z-.17],.022,0x373b3f);
  box(x,1,z-.17,.15,.063,.24,0x412e25);
  rod(d,[x,1.15,z+.33],.023,0x999a9d);
  rod([x-.25,1.15,z+.33],[x+.25,1.15,z+.33],.022,0x39383b);
  rod(b,[x-.18,.14,z-.15],.012,0x363b3c);
}

// 316/B0010000/148 supplies the four roof corners. The 2025-02 views
// ULndicx3rngFDkghUgkOog and uJmB4uG7JLoUGwThaU5Ljw show the green shed,
// two blue-lidded food waste units, hedge and bay. Heights and offsets
// from the canopy are visual estimates. Keep everything in the trim batch.
function shelter114(kit,solid,shelter,baseY,rearFence) {
  const [ne,se,sw,nw]=shelter.rings[0];
  const angle=Math.atan2(se[1]-sw[1],se[0]-sw[0]);
  const c=Math.cos(angle),s=Math.sin(angle);
  const width=Math.hypot(se[0]-sw[0],se[1]-sw[1]);
  const [x,z]=[0,1].map(i=>(sw[i]+se[i]+nw[i]+ne[i])/4);
  const at=([u,y,v])=>[x+c*u-s*v,y,z+s*u+c*v];
  const box=(u,y,v,w,h,d,color)=>kit.box(...at([u,y,v]),w,h,d,color,angle);
  const rod=(a,b,...args)=>kit.rod(at(a),at(b),...args);
  const half=width/2, green=0x236451, steel=0xb0b9b1, dark=0x173f37;
  const roof=shelter.height;
  box(0,-.025,.29,width+.12,.19,2.46,0xa49e91);
  box(0,roof/2,-.86,width,roof,.09,dark);
  for(const side of [-1,1])box(side*half,1.04,0,.08,2.13,1.8,green);
  box(0,roof,0,width+.24,.11,2.07,green);
  for(const v of [-1,1])box(0,roof-.08,v,width+.27,.14,.072,0x357c63);
  for(let i=0;i<=24;i++)box(width*(i/24-.5),roof+.064,0,.036,.035,2.02,0x508e77);
  for(let i=0;i<=4;i++){
    const u=width*(i/4-.5);
    box(u,1.12,.85,.072,2.22,.072,steel);
    rod([u,1.74,.85],[u,roof-.06,.38],.033,steel);
  }
  for(let i=0;i<10;i++){
    const u=-3.88+i*.82;
    for(const dx of [-.085,.085])rod([u+dx,.1,-.75],[u+dx,.5,-.51],.017,steel);
    rod([u-.085,.5,-.51],[u+.085,.5,-.51],.017,steel);
  }
  for(const [u,color] of [[-3.9,0xc0c8c0],[-3.07,0x974e33],[-2.23,0x435566],
    [-.64,0x417882],[.2,0xb83b32],[1.04,0x32455b]]){
    bicycle({box,rod},u,.1,color);
  }
  solid(x,z,width,1.83,-.12,angle,roof+.19);
  // End the existing railing against each side of the shelter. The rear
  // service lane remains on its north side, away from the apartment drive.
  if(!rearFence)for(const [[a,b],[A,D]] of [[[19.19,12.93],nw],[ne,[29.6,6.65]]]){
    const len=Math.hypot(A-a,D-b);
    solid((a+A)/2,(b+D)/2,len,.12,-.12,Math.atan2(D-b,A-a),1.12);
    for(const y of [.16,.91])kit.rod([a,y,b],[A,y,D],.035,dark);
    const count=Math.ceil(len/.2);
    for(let i=0;i<=count;i++){
      const X=a+(A-a)*i/count,Z=b+(D-b)*i/count;
      kit.rod([X,-.12,Z],[X,.95,Z],.024,dark);
    }
  }
  // Both simulated centres lie on the drive side of /31.
  for(const Z of [13.11,13.93]){
    const X=32.21;
    const unit=(u,y,...args)=>kit.box(X+u,baseY+.12+y,Z,...args);
    unit(0,-.06,.74,.12,.75,0x384757);
    unit(0,.45,.72,.91,.74,0x768696);
    unit(.365,.44,.025,.84,.69,0xd8e2df);
    unit(.385,.75,.028,.109,.4,0x263041);
    kit.box(X+.386,baseY+.66,Z+.13,.029,.11,.094,0x3c937c);
    unit(0,.938,.77,.092,.78,0x3279b5);
    unit(.03,.994,.43,.026,.44,0x233e56);
    unit(-.26,1.14,.165,.38,.73,0x22548b);
    unit(-.166,1.16,.033,.169,.235,0x152b43);
    unit(-.07,1.36,.63,.07,.796,0x337ec2);
    unit(.25,1.36,.032,.063,.78,0xb1d7eb);
    solid(X,Z,.77,.77,baseY,0,1.53);
  }
}

// Both facades use the same reference as the actual tread meshes. The
// interior stays closed. The parapets stop at the end of each stair.
function entries114(B,scene,kit,solid,entries){
  const signs=batch(B,scene,'114-entries');
  const panes=batch(B,scene,'114-door-glass');
  // A continuous sloping coping, with matching footprint for the walker.
  function wall([x,z],[X,Z],h,H,w=.13,base=0) {
    const len=Math.hypot(X-x,Z-z),a=Math.atan2(Z-z,X-x);
    const u=-Math.sin(a)*w/2,v=Math.cos(a)*w/2;
    const p=[x+u,h,z+v],q=[X+u,H,Z+v],r=[X-u,H,Z-v],s=[x-u,h,z-v];
    const down=([x,,z])=>[x,base,z];
    kit.quad(p,q,r,s,0xe0e0da);
    for(const [l,k] of [[p,q],[q,r],[r,s],[s,p]])kit.quad(k,l,down(l),down(k),0xbdbfbb,undefined,[.93,.93,.59,.59]);
    kit.box((x+X)/2,base+.071,(z+Z)/2,len,.14,w+.01,0x858681,a);
    if(Math.min(h,H)>.3)solid((x+X)/2,(z+Z)/2,len,w,base,a,Math.max(h,H)-base);
  }
  for(const [side,entry] of Object.entries(entries)){
    const {wall:[x,z],width,slope,topY:y,baseY,foot}=entry;
    const north=side==='north',sign=north?-1:1,angle=Math.atan(slope);
    const pt=(u,h,d)=>[x+u,h,z+slope*u+sign*d];
    const panel=(u,h,d,w,t,l,color)=>kit.box(...pt(u,y+h,d),w,t,l,color,angle);
    const inset=north&&entry.sideWall,offset=inset?1.31:0;
    const doorWidth=inset?1.97:width-.2;
    // Fit the existing opening. Finishes are illustrative, the wall remains solid.
    const span=inset?5.31:3.62;
    const face=(target,mid,w,low,high,depth,col,shading)=>{
      const l=mid-sign*w/2,r=mid+sign*w/2;
      target.quad(pt(l,y+low,depth),pt(r,y+low,depth),pt(r,y+high,depth),pt(l,y+high,depth),col,undefined,shading);
    };
    panel(offset,1.17,.078,span,2.4,.12,0xcdc9be);
    face(kit,offset,span,.01,2.3,.143,0xd0cfc5,[.7,.7,.9,.9]);
    face(kit,offset,span,1.69,2.27,.145,0xd0cfc5,[.9,.9,.48,.48]);
    for(const side of [-1,1]){
      const x=side*(doorWidth/2+.09);
      panel(x,1.11,.19,.122,2.22,.145,0xb6b6ac);
      panel(x,.115,.192,.131,.23,.159,0x72787b);
      for(const h of [.55,1.1,1.65])panel(x,h,.264,.12,.009,.006,0x6e6e69);
      const end=offset+side*(span*.5-.062);
      panel(end,1.12,.167,.137,2.24,.124,0xb1b0a8);
      const inner=side*(doorWidth/2+.152);
      for(const h of [.23,.77,1.3,1.84])
        panel((end+inner)/2,h,.149,Math.abs(end-inner),.011,.008,0x797974);
      panel((end+inner)/2,.116,.154,Math.abs(end-inner),.226,.018,0x82837e);
    }
    panel(0,1.09,.155,doorWidth,2.19,.05,0x243436);
    for(const a of [-1,1]){
      const center=a*doorWidth*.25;
      face(panes,center,doorWidth*.5-.047,.16,2.08,.19,0x385360,[.45,.49,1,.92]);
      panel(center,.115,.206,doorWidth*.5-.06,.108,.033,0x8e979a);
      panel(center,.94,.204,doorWidth*.5-.06,.032,.024,0x829096);
      for(const h of [.804,1.26])panel(a*.15,h,.233,.04,.035,.087,0x788584);
    }
    panel(0,2.16,.208,doorWidth+.1,.126,.081,0x8b9394);
    panel(0,2.079,.194,doorWidth,.025,.031,0x263741);
    for(const u of [-doorWidth/2,0,doorWidth/2])panel(u,1.1,.2,.055,2.2,.06,0xc4c9cb);
    if(north){
      // The return walk ends right in front of this meeting rail. Show the
      // seals and the edge of the extrusion without changing the opening.
      for(const s of [-1,1]){
        face(kit,s*.031,.008,.14,2.08,.198,0x1b252b);
        face(kit,s*.024,.006,.14,2.08,.231,s<0?0x838f95:0xf0f0ea);
        face(kit,s*.005,.004,.14,2.08,.231,0x838f95);
        // An illustrative glass marking, reusing the verified block number.
        // Both panes share the last row of the entrance sign texture.
        const mid=s*doorWidth*.25,w=doorWidth*.25-.036;
        signs.quad(pt(mid+w,y+1.385,.193),pt(mid-w,y+1.385,.193),
          pt(mid-w,y+1.529,.193),pt(mid+w,y+1.529,.193),0xffffff,[0,0, .6,0, .6,1/3, 0,1/3]);
        for(const h of [1.367,1.547])face(kit,mid,w*2,h,h+.006,.193,0xb3c7ce);
      }
      face(kit,0,.006,.14,2.08,.232,0x263137);
    }
    for(const u of [-.15,.15])panel(u,1.03,.25,.04,.49,.047,0xd7d8d4);
    panel(offset,2.51,.64,inset?5.68:4.15,.53,1.25,0x3a516c);
    panel(offset,2.795,.65,inset?5.75:4.21,.045,1.32,0x74818b);
    panel(offset,2.248,1.26,inset?5.7:4.17,.043,.08,0x253445);
    for(const d of [.32,.62,.92,1.2])panel(offset,2.238,d,span,.026,.036,0x263848);
    for(const u of [-.63,.63])panel(u,2.225,.81,.24,.03,.22,0xfff0c9);
    if(inset){
      panel(1.79,1.37,.17,1.10,1.24,.06,0xe9e3d6);
      for(const u of [1.55,2.04])face(panes,u,.432,.815,1.925,.23,0x50626b,[.57,.57,.88,1]);
      panel(1.79,.72,.23,1.18,.06,.22,0xb7b2a6);
      panel(0,.045,.25,doorWidth,.09,.18,0xa5a5a0);
      const [l,m,n]=entry.sideWall;
      wall(l,m,y+.51,y+.51);
      wall(m,n,y+.51,baseY+.36);
      const [f,e,back]=entry.innerWall.slice().reverse();
      if(back)wall(back,e,y+.38,y+.38,.09);
      wall(e,f,y+.38,baseY+.23,.09);
      for(let i=0;i<entry.count;i++){
        const d=entry.landing+i*entry.run-.045;
        panel(0,.004-i*.15,d,width-.035,.006,.045,0x62635c);
        panel(0,.004-i*.15,d-.043,width-.035,.005,.016,0xc9ccc8);
      }
    }
    for(const s of [-1,1]){
      const u=s*(width/2+.067), landing=entry.landing??(foot-(entry.count-1)*entry.run);
      const edge=d=>{const [X,,Z]=pt(u,0,d);return [X,Z];};
      if(!inset||s<0)wall(edge(.04),edge(landing),y+.52,y+.52);
      wall(edge(landing),edge(foot),y+.52,baseY+.45);
      if(inset&&s>0)wall(edge(foot),entry.sideWall[0],baseY+.45,baseY+.45);
    }
    const a=north?1:-1;
    const half=inset?2.64:1.76,uv=inset?[0,2/3,1,2/3,1,1,0,1]:[0,1/3,1,1/3,1,2/3,0,2/3];
    signs.quad(pt(offset+a*half,y+2.27,1.28),pt(offset-a*half,y+2.27,1.28),
      pt(offset-a*half,y+2.75,1.28),pt(offset+a*half,y+2.75,1.28),0xffffff,uv);
  }
  const texture=paint(B,scene,'114-number',1536,432,ctx=>{
    ctx.fillStyle='#344e6b';ctx.fillRect(0,0,1536,288);
    ctx.fillStyle='#fff';ctx.textAlign='center';ctx.font='bold 86px Arial';
    ctx.fillText('1–6     114     7–12',768,107);
    ctx.fillText('114',768,251);
    const satin=ctx.createLinearGradient(0,288,0,432);
    satin.addColorStop(0,'#d4dee0');satin.addColorStop(.6,'#c0cfd3');satin.addColorStop(1,'#adbec5');
    ctx.fillStyle=satin;ctx.fillRect(0,288,1536,144);
    ctx.fillStyle='#586d79';ctx.font='bold 78px Arial';ctx.fillText('114',460,389);
    ctx.fillStyle='#81969e';ctx.fillRect(0,358,334,3);ctx.fillRect(586,358,950,3);
  });
  signs.finish({texture});
  const glass=panes.finish()?.material;
  if(glass){
    streetReflection(B,scene,glass);
    glass.specularColor.set(.16,.17,.18);
    glass.specularPower=60;
  }
}

function southLane(kit,rearFence) {
  for(let i=0;i<19;i++){
    const x=-17.57+i*1.9, z=10.39-i*.49;
    kit.box(x,-.092,z,1.882,.073,.16,0xb6afa4,-.252);
  }
  // The legacy dashes led into the old planter. The mapped entrance
  // has no verified lane divider.
  if(rearFence)return;
  for(let j=0;j<5;j++){
    const x=-17.2+j*4.08,z=14.75-j*1.05;
    kit.box(x,-.105,z,3.34,.01,.075,0xcbc3b4,-.252);
  }
}
export function addStreetDetails(B,scene,surfaces,shadows,layout,plants,mapData) {
  const trim=batch(B,scene,'street-trim'),colliders=[];
  function solid(x,z,width,depth,y,angle=0,height=3) {
    const mesh=B.MeshBuilder.CreateBox('street-collision',{width,depth,height},scene);
    mesh.position.set(x,y+height/2,z);mesh.rotation.y=-angle;
    mesh.isVisible=false;mesh.isPickable=false;mesh.checkCollisions=true;
    mesh.computeWorldMatrix(true);mesh.freezeWorldMatrix();colliders.push(mesh);
  }
  const rearFence=mapData?.features.find(f=>f.id==='shinyeong/service-lane')?.railing;
  streets(trim,solid,rearFence);utilities(trim,solid);southLane(trim,rearFence);
  const apron=aprons(B,scene,surfaces);
  const rear=rearLayout(mapData);
  addRearParking(B,scene,trim,solid,rear);
  for(const [x,z,color] of [[-24.88,-8.72,0x367b76],[-37.52,4.25,0xb15332]]) {
    bicycle(trim,x,z,color);solid(x,z,.44,1.73,.12,0,1.12);
  }
  const updateShops=addDisplays(B,scene,trim,layout);
  const shelter=mapData?.features.find(f=>f.kind==='bicycleShelter');
  const drive=mapData?.features.find(f=>f.id==='114/shared-drive'&&f.parking);
  const entries=mapData?.features.find(f=>f.entrances)?.entrances;
  if(shelter)shelter114(trim,solid,shelter,drive?.height??-.12,rearFence);
  if(entries)entries114(B,scene,trim,solid,entries);
  const curb=mapData?.features.find(f=>f.id==='114/north-apron')?.curb??[];
  for(let i=1;i<curb.length;i++){
    const [u,v]=curb[i-1],[x,z]=curb[i];
    trim.box((u+x)/2,.063,(v+z)/2,Math.hypot(x-u,z-v)+.012,.126,.11,0xaaa9a4,Math.atan2(z-v,x-u));
  }
  const parkedHere=drive?addApartmentParking(B,scene,trim,solid,drive):[];
  const treeBases=addGreenery(B,scene,shadows,trim,solid,plants,forecourtHeight,shelter,
    mapData?.features.filter(f=>f.kind==='planting')??[],rear,mapData);
  bakeDaylight(B,scene,shadows,mapData?.features??[],treeBases);
  const shade=batch(B,scene,'contact-shade');
  const fleet=drive?[...cars.filter(c=>c[1]!==20.2&&!parked.includes(c)),...rear.parked,...parkedHere]:cars;
  // Keep complete cars together so their bounds exclude out-of-view rows.
  const cells=new Map();
  for(const spec of fleet){
    const key=Math.floor(spec[0]/20)+','+Math.floor(spec[1]/15);
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push(spec);
  }
  trim.finish({shadows});
  const material=vehicleFinish(B,scene);
  for(const [key,specs] of cells){
    const near=batch(B,scene,'parked/'+key,paintUV),far=batch(B,scene,'parked-far/'+key,paintUV);
    for(const spec of specs){
      car(near,solid,shade,spec);
      car(far,null,null,spec,true);
    }
    const mesh=near.finish({material,shadows});
    // Beyond 24 m the door seams project to well under one pixel.
    // Test against the nearest edge so an entire row changes together.
    mesh.addLODLevel(24+mesh.getBoundingInfo().boundingSphere.radiusWorld,far.finish({material}));
  }
  const texture=paint(B,scene,'under-car',128,128,c=>{
    const g=c.createRadialGradient(64,64,12,64,64,67);
    g.addColorStop(0,'#101620f0');g.addColorStop(.62,'#151e28c8');g.addColorStop(1,'#19232d00');
    c.fillStyle=g;c.fillRect(0,0,128,128);
  });
  texture.hasAlpha=true;
  const shadow=shade.finish({texture,receive:false}).material;
  shadow.useAlphaFromDiffuseTexture=true;shadow.transparencyMode=B.Material.MATERIAL_ALPHABLEND;
  shadow.disableLighting=true;shadow.emissiveColor=new B.Color3(.04,.055,.075);
  solid(-20.53,-6.15,.49,.68,forecourtHeight,0,1.37);
  const lots=scene.getEngine().getRenderingCanvas()?dressLots(B,scene,mapData,material,shadow):[];
  if(mapData?.courtRows)lots.push(...dressCourts(B,scene,mapData,material));
  const traffic=mapData?.guideEdges&&scene.getEngine().getRenderingCanvas()
    ?createTraffic(B,scene,mapData,material,shadow):null;
  return {colliders,apron,updateShops,fleet,lots,traffic};
}
