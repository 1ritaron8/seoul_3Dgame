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
  for(const [x,z] of [[-26.37,-4.7],[-29.7,8],[-35.5,-7.4],[22.1,4.4]]){
    const y=x>0?-.116:.007;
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
  [21.95,-2.66,0,0x536371],[22.1,.18,0,0xc4c6c4],
  [22.08,3.09,0,0x38495d],[4.7,6.5,-.18,0xe7e5db],[11.5,4.85,-.18,0x60747c],
  [-4,9,-.18,0x404b57],[-11,-10.55,0,0xb6bcbf],[26,-14.5,0,0x505764],
  [2,20.2,0,0xcaccc9],[7,20.2,0,0x465165],[14,20.2,0,0x81878a],
];

function car(kit,solid,shade,[x,z,t,col]) {
  const cos=Math.cos(t),sin=Math.sin(t);
  const y=x<-24?0:-.12;
  const pos=(u,h,v)=>[x+cos*u-sin*v,h+y,z+sin*u+cos*v];
  const box=(a,h,b,w,H,d,c)=>kit.box(...pos(a,h,b),w,H,d,c,t);
  box(0,.54,0,4.36,.49,1.78,col);box(-.03,.79,0,4.09,.19,1.76,col);
  box(-.12,.9,0,3.62,.08,1.64,col);box(.26,1.47,0,2.1,.09,1.42,col);
  const glass=0x405567;
  for(const h of [.42,.47,.52,.57])box(-2.22,h,0,.03,.031,1.51,0x151f29);
  box(2.181,.785,0,.03,.035,1.58,0x6e2425);
  box(1.36,1.485,0,.16,.054,1.46,col);
  box(1.44,1.458,0,.05,.035,.7,0xa63434);
  for(const s of [-1,1]){
    box(s*2.19,.43,0,.06,.12,1.7,0x30363d);
    box(s*2.205,.62,0,.044,.17,.51,0xe4e3d7);
    const a=pos(-1.52,.91,s*.839),b=pos(1.82,.91,s*.839),c=pos(1.34,1.46,s*.698),d=pos(-.82,1.46,s*.698);
    kit.quad(...(s===1?[a,b,c,d]:[b,a,d,c]),glass);
    kit.rod(a,d,.043,col);kit.rod(b,c,.059,col);
    kit.rod(pos(.15,.9,s*.845),pos(.18,1.46,s*.705),.051,0x212932);
    box(.06,.923,s*.858,3.4,.027,.033,0xb1bac0);
    box(0,.35,s*.892,2.09,.06,.045,0x27313b);
    box(-.87,1.045,s*.956,.21,.136,.18,col);
    for(const p of [-1,1]){
      box(s*2.175,.68,p*.619,.091,.14,.458,s<0?0xffefd0:0xc42a24);
      box(p*.62+.23,.774,s*.892,.2,.037,.038,0xafb3b1);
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
      disc(.339,0,0x181e26);disc(.21,.01,0x929aa0);disc(.1,.02,0x42464a);
    }
  }
  kit.quad(pos(-1.52,.91,-.84),pos(-1.52,.91,.84),pos(-.82,1.46,.697),pos(-.82,1.46,-.697),glass);
  kit.quad(pos(1.82,.91,.84),pos(1.82,.91,-.84),pos(1.34,1.46,-.697),pos(1.34,1.46,.697),glass);
  shade.quad(pos(-2.8,.021,-1.5),pos(-2.8,.021,1.5),pos(2.8,.021,1.5),pos(2.8,.021,-1.5),0xffffff);
  solid(x,z,4.36,1.82,y,t,1.5);
}


// Local visual seam between the model plinth and the survey pavement.
// Reuse the paving texture without changing the source heights or walker support mesh.
function aprons(B,scene,surfaces){
  const mat=surfaces.find(m=>m.material.name==='M_Walkway_Draft')?.material;
  if(!mat)return;
  const tile=batch(B,scene,'paved-shop-aprons');
  function strip(a,b,c,d,y) {
    const p=[a,b,c,d].map(([x,z])=>[x,y,z]);
    const uv=p.flatMap(([x,,z])=>[x/2.4,-z/2.4]);
    tile.quad(...p,0xffffff,uv);
  }
  strip([-22.4,-14],[-22.4,7.78],[-19.05,7.78],[-19.05,-14],-.114);
  strip([-18.95,7.6],[-18.95,10.12],[18.78,.42],[18.78,-1.97],-.105);
  strip([-18.88,-13.56],[-18.88,-9.00],[-.82,-9.0],[-.82,-13.56],-.105);
  const m=tile.finish();m.material=mat;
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

function parking(kit) {
  // Painted bay lines stop short of the door and mechanical parking enclosure.
  for(const z of [-4,-1.27,1.55,4.46])kit.box(22.12,-.106,z,4.86,.009,.078,0xaaa697);
  for(const z of [-2.66,.18,3.09])kit.box(19.91,-.058,z,.16,.114,1.43,0xd7a137);
  for(let i=0;i<19;i++){
    const x=-17.57+i*1.9, z=10.39-i*.49;
    kit.box(x,-.092,z,1.882,.073,.16,0xb6afa4,-.252);
  }
  for(let j=0;j<5;j++){
    const x=-17.2+j*4.08,z=14.75-j*1.05;
    kit.box(x,-.105,z,3.34,.01,.075,0xcbc3b4,-.252);
  }
}
export function addStreetDetails(B,scene,surfaces,shadows,data) {
  const trim=batch(B,scene,'street-trim'),colliders=[];
  function solid(x,z,width,depth,y,angle=0,height=3) {
    const mesh=B.MeshBuilder.CreateBox('street-collision',{width,depth,height},scene);
    mesh.position.set(x,y+height/2,z);mesh.rotation.y=-angle;
    mesh.isVisible=false;mesh.isPickable=false;mesh.checkCollisions=true;
    mesh.computeWorldMatrix(true);mesh.freezeWorldMatrix();colliders.push(mesh);
  }
  streets(trim,solid);utilities(trim,solid);parking(trim);aprons(B,scene,surfaces);
  for(const [x,z,color] of [[-24.88,-8.72,0x367b76],[-37.52,4.25,0xb15332]]) {
    bicycle(trim,x,z,color);solid(x,z,.44,1.73,.12,0,1.12);
  }
  addDisplays(B,scene,trim,data);
  addGreenery(B,scene,shadows,trim,solid);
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
  solid(-20.53,-6.15,.49,.68,-.12,0,1.37);
  trim.finish({shadows});
  return colliders;
}
