// Local metres (X east, Z south). The rear doorway and lift are in shinyeong.glb.
// The fence and rows follow the saved 2024/2025 street views. Extents, bay counts
// and occupancy are illustrative. This surface must never become a routing edge.
import {batch,paint,seeded} from './street-kit.js';

export const court = {west:18.75,east:39.8,north:-11.1,south:6.65};
const {west,east,north,south}=court;
export function inRearParking({x,z}){
  return x>=west && x<=east && z>=north && z<=south;
}
export const rails = [
  [west,north,east,north],
  [east,north,east,south],
  [east,south,28.2,south],
];

// Slot centres in each row share the same origin, heading, markings and stops.
// Positive local X runs from the nose to the boot. Empty bays stay visible.
const rows=[
  [22.13,-2.62,0,2.8,[0x536371,0xc4c6c4,0x38495d]],
  [29.8,north+2.89,-Math.PI/2,2.69,[0xe1dfda,null,0x505764,0x808890]],
  [37.87,south-2.89,Math.PI/2,2.69,[0x373f50,0xb4bbc2,null,0xeeeae3]],
];
export const bays=rows.flatMap(([x,z,angle,width,colors])=>
  colors.map((color,i)=>({
    x:x-i*width*Math.sin(angle),z:z+i*width*Math.cos(angle),
    angle,width,depth:4.92,color,first:i===0,
  })));
export const parked=bays.filter(b=>b.color!=null).map(b=>[b.x,b.z,b.angle,b.color]);

function rail(kit,solid,[x,z,X,Z]){
  const length=Math.hypot(X-x,Z-z),angle=Math.atan2(Z-z,X-x);
  const part=(at,y,w,h,d,color)=>kit.box(x+(X-x)*at/length,y,z+(Z-z)*at/length,w,h,d,color,angle);
  solid((x+X)/2,(z+Z)/2,length,.24,-.12,angle,1.35);
  part(length/2,.011,length,.26,.23,0xa49b90);
  part(length/2,.15,length,.054,.26,0xc2b9a9);
  for(const y of [.29,1.02,1.155])part(length/2,y,length,.047,.054,0x354442);
  const n=Math.ceil(length/2);
  for(let i=0;i<=n;i++){
    part(i*length/n,.678,.082,1.07,.082,0x34403e);
    part(i*length/n,1.214,.103,.045,.103,0x56605a);
    if(i<n)for(let j=1;j<10;j++)part((i+j/10)*length/n,.704,.027,.895,.027,0x43504c);
  }
}

export function addRearParking(B,scene,kit,solid){
  const pavement=batch(B,scene,'rear-parking-pavement');
  const point=(x,z)=>[x,-.114,z];
  pavement.quad(point(west,north),point(west,south),point(east,south),point(east,north),
    0xffffff,[0,0,0,5,6,5,6,0]);
  // Reuse the existing asphalt grain on the warmer, patched forecourt.
  const material=pavement.finish({texture:scene.getTextureByName('aggregate')}).material;
  material.diffuseColor=new B.Color3(1.19,1.11,.98);
  const random=seeded(218);
  for(const {x,z,angle,width,depth,first} of bays){
    const block=(u,v,w,d,y,h,color)=>kit.box(
      x+Math.cos(angle)*u-Math.sin(angle)*v,y,z+Math.sin(angle)*u+Math.cos(angle)*v,w,h,d,color,angle);
    const paint=random()<.5?0xd9d4c6:0xd2cfc2;
    for(const v of first?[-width/2,width/2]:[width/2]){
      block(0,v,depth,.087,-.107,.006,paint);
      block(2.42,v,.08,.34,-.107,.006,paint);
      block(-2.42,v,.08,.34,-.107,.006,paint);
    }
    // The three wall-facing cars enter nose first. The other rows back up to the curb.
    const stop=angle===0?-1.88:1.88;
    for(const v of [-.71,.71]){
      block(stop,v,.17,.57,-.053,.12,0x323636);
      for(const side of [-1,1])block(stop,v+side*.16,.174,.092,-.046,.116,0xe6af3a);
    }
  }
  for(const line of rails)rail(kit,solid,line);
  // Notice fixed to the fence beside the lift, facing the apron. No lane arrows.
  const sign=batch(B,scene,'keep-lift-clear');
  const texture=paint(B,scene,'lift-clear-notice',512,128,c=>{
    c.fillStyle='#f9eed0';c.fillRect(0,0,512,128);
    c.strokeStyle=c.fillStyle='#ba332a';c.lineWidth=6;c.strokeRect(5,5,502,118);
    c.textAlign='center';c.textBaseline='middle';c.font='900 85px sans-serif';
    c.fillText('주 차 금 지',256,68,464);
  });
  const z=north+.063;
  sign.quad([24.42,.56,z],[26.78,.56,z],[26.78,1.15,z],[24.42,1.15,z],0xffffff);
  sign.finish({texture});
}
