import {parked, addRearParking} from './rear-parking.js';
import {batch,paint} from './street-kit.js';
import {addDisplays} from './shop-displays.js';
import {addGreenery} from './street-green.js';

// Street dressing is an interpretation of the local references, not an additional survey.
// Curbs follow the two straight surveyed edges. Do not imply a crosswalk at the spawn.
function streets(kit,solid) {
  const {box,rod}=kit,angle=-.051;
  for(const side of [-1,1]){
    const x=side<0?-37.11:-25.095;
    const last=side<0?26:12;
    for(let z=-26;z<last;z++){
      box(x+side*.11+.051*(z+.5),.059,z+.5,.23,.135,.989,0xb1aea2,angle);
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
  // A low rail behind the lane, outside the route to the back entrance.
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

// Parked cars have a tapered cabin, separate glazing, tyres and lights. No simulation per frame.
export const cars=[
  [-35.63,-10.8,1.52,0xdedfd8],[-27.48,7.35,1.52,0x577175],
  ...parked,[4.7,6.5,-.18,0xe7e5db],[11.5,4.85,-.18,0x60747c],
  [-4,9,-.18,0x404b57],[-11,-10.55,0,0xb6bcbf],
  [2,20.2,0,0xcaccc9],[7,20.2,0,0x465165],[14,20.2,0,0x81878a],
];

function car(kit,solid,shade,[x,z,t,col]) {
  const cos=Math.cos(t),sin=Math.sin(t);
  const y=x<-24?0:-.12;
  const pos=(u,h,v)=>[x+cos*u-sin*v,h+y,z+sin*u+cos*v];
  const box=(a,h,b,w,H,d,c)=>kit.box(...pos(a,h,b),w,H,d,c,t);
  // Bevel the body in local metres. Successive sections share the same
  // corners. The original parking footprint and collision box stay fixed.
  function profile(h,front,back,w,r){
    return [[front+r,-w],[front+.27*r,-w+.27*r],[front,-w+r],
      [front,w-r],[front+.27*r,w-.27*r],[front+r,w],
      [back-r,w],[back-.27*r,w-.27*r],[back,w-r],
      [back,-w+r],[back-.27*r,-w+.27*r],[back-r,-w]].map(([u,v])=>pos(u,h,v));
  }
  function strip(lo,hi,color){
    for(let i=0;i<lo.length;i++){
      const j=(i+1)%lo.length;
      kit.quad(lo[i],lo[j],hi[j],hi[i],color);
    }
    return hi;
  }
  function lid(ring,height){
    const center=pos(.2,height,0);
    for(let j=0;j<ring.length;j++)kit.quad(center,ring[j],ring[(j+1)%ring.length],center,col);
  }
  const lower=profile(.25,-2.06,2.03,.803,.23);
  const bumper=strip(lower,profile(.35,-2.16,2.14,.874,.215),0x252e35);
  const waist=strip(bumper,profile(.54,-2.18,2.18,.893,.16),col);
  const lip=strip(waist,profile(.747,-2.14,2.128,.882,.147),col);
  const belt=strip(lip,profile(.868,-2.02,2.02,.854,.207),col);
  const deck=strip(belt,profile(.918,-1.59,1.848,.828,.14),col);
  lid(deck,.934);

  const glass=0x354b5a;
  const cabin=profile(.915,-1.526,1.837,.822,.097);
  const rail=strip(cabin,profile(1.426,-.782,1.307,.673,.11),glass);
  const roof=strip(rail,profile(1.47,-.747,1.242,.653,.17),col);
  lid(strip(roof,profile(1.508,-.64,1.139,.525,.18),col),1.529);
  box(1.316,1.43,0,.11,.044,1.18,col);
  box(1.376,1.425,0,.02,.026,.61,0xab342d);
  // Inset lights, dark surrounds and a recessed registration panel.
  box(0,.228,0,3.79,.096,1.385,0x161b22);
  for(const s of [-1,1]){
    box(s*2.167,.55,0,.046,.174,.53,0x222b32);
    box(s*2.196,.551,0,.015,.116,.464,0xd2d4cd);
    box(s*2.206,.551,-.201,.008,.11,.038,0x41536a);
    box(s*2.157,.709,0,.023,.058,1.45,0x2c353c);
    box(s*2.172,.695,0,.02,.023,1.408,s<0?0x9ca5aa:0x773838);
    box(s*2.193,.756,0,.025,.05,.095,0xb5bec0);
    box(s*2.155,.382,0,.032,.059,1.426,0x293339);
    if(s<0)for(const h of [.427,.471,.515])box(-2.183,h,0,.028,.029,1.28,0x212932);
    for(const p of [-1,1]){
      const lamp=s<0?0xeadfbe:0xaf443b;
      box(s*2.149,.687,p*.564,.062,.129,.384,0x242a32);
      box(s*2.184,.699,p*.561,.022,.068,.346,lamp);
      box(s*2.197,.722,p*.56,.008,.012,.331,s<0?0xfff5e5:0xfc8461);
      box(s*2.192,.66,p*.478,.014,.023,.164,0xc0bab0);
      box(s*2.175,.439,p*.591,.018,.028,.21,lamp);
    }
    // A/B/C pillars, window rubber, lower brightwork and door pulls.
    kit.rod(pos(-1.46,.915,s*.827),pos(-.723,1.44,s*.68),.036,col);
    kit.rod(pos(1.736,.915,s*.83),pos(1.206,1.447,s*.68),.054,col);
    kit.rod(pos(.143,.915,s*.824),pos(.173,1.421,s*.675),.042,0x202933);
    kit.rod(pos(1.109,.915,s*.824),pos(.924,1.421,s*.675),.018,0x212c33);
    box(.129,.915,s*.832,3.2,.027,.03,0xaeb7bd);
    box(.032,.369,s*.88,2.18,.04,.031,0x364045);
    kit.rod(pos(-1.182,.959,s*.8),pos(-1.082,.989,s*.945),.025,0x1e2a31);
    box(-1.037,1.007,s*.973,.197,.082,.145,col);
    box(-.938,1.006,s*.973,.009,.062,.118,glass);
    for(const u of [-.93,.144,.957]){
      kit.rod(pos(u,.375,s*.879),pos(u,.705,s*.889),.006,0x505d61);
      kit.rod(pos(u,.705,s*.889),pos(u,.91,s*.835),.006,0x505d61);
    }
    for (const u of [-.067,.76]){
      box(u,.761,s*.879,.183,.04,.024,0x333c41);
      box(u,.776,s*.89,.17,.023,.027,0xb8bcb6);
    }
    for(const p of [-1,1]){
      const disc=(r,off,color)=>{
        const X=p*1.43, z=s*(.935+off);
        kit.rod(pos(X,.33,z-s*.12),pos(X,.33,z),r,color,r,12);
        for(let j=0;j<12;j++){
          const a=j*Math.PI/6,b=a+Math.PI/6;
          const point=angle=>pos(X+r*Math.cos(angle),.33+r*Math.sin(angle),z);
          const centre=pos(X,.33,z);
          kit.quad(centre,point(s*a),point(s*b),centre,color);
        }
      };
      disc(.331,0,0x1d242b);disc(.213,.01,0x778088);disc(.178,.016,0x2f363d);
      for(let k=0;k<5;k++){
        const q=k*2*Math.PI/5;
        const spoke=(r,a)=>pos(p*1.43+r*Math.cos(q+a),.33+r*Math.sin(q+a),s*.96);
        kit.quad(spoke(.035,-s*.45),spoke(.185,-s*.128),
          spoke(.185,s*.128),spoke(.035,s*.45),0xb2b8b9);
      }
      box(p*1.43,.33,s*.967,.082,.082,.018,0x818789);
    }
  }
  shade.quad(pos(-2.8,.021,-1.5),pos(-2.8,.021,1.5),pos(2.8,.021,1.5),pos(2.8,.021,-1.5),0xffffff);
  solid(x,z,4.36,1.82,y,t,1.5);
}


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

function southLane(kit) {
  for(let i=0;i<19;i++){
    const x=-17.57+i*1.9, z=10.39-i*.49;
    kit.box(x,-.092,z,1.882,.073,.16,0xb6afa4,-.252);
  }
  for(let j=0;j<5;j++){
    const x=-17.2+j*4.08,z=14.75-j*1.05;
    kit.box(x,-.105,z,3.34,.01,.075,0xcbc3b4,-.252);
  }
}
export function addStreetDetails(B,scene,surfaces,shadows,data,plants) {
  const trim=batch(B,scene,'street-trim'),colliders=[];
  function solid(x,z,width,depth,y,angle=0,height=3) {
    const mesh=B.MeshBuilder.CreateBox('street-collision',{width,depth,height},scene);
    mesh.position.set(x,y+height/2,z);mesh.rotation.y=-angle;
    mesh.isVisible=false;mesh.isPickable=false;mesh.checkCollisions=true;
    mesh.computeWorldMatrix(true);mesh.freezeWorldMatrix();colliders.push(mesh);
  }
  streets(trim,solid);utilities(trim,solid);southLane(trim);
  const apron=aprons(B,scene,surfaces);
  addRearParking(B,scene,trim,solid);
  for(const [x,z,color] of [[-24.88,-8.72,0x367b76],[-37.52,4.25,0xb15332]]) {
    bicycle(trim,x,z,color);solid(x,z,.44,1.73,.12,0,1.12);
  }
  addDisplays(B,scene,trim,data);
  addGreenery(B,scene,shadows,trim,solid,plants,forecourtHeight);
  const shade=batch(B,scene,'contact-shade');
  for(const spec of cars)car(trim,solid,shade,spec);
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
  trim.finish({shadows});
  return {colliders,apron};
}
