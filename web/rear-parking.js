// Local metres (X east, Z south). The rear doorway and lift are in shinyeong.glb.
// The fence and rows follow the saved 2024/2025 street views. Extents, bay counts
// and occupancy are illustrative. This surface must never become a routing edge.
import {vehicles,wheelRadius} from './vehicles.js';
import {batch,paint,seeded} from './street-kit.js';

export const court = {west:18.75,east:39.8,north:-11.1,south:6.65};
const {west,east,north,south}=court;
export function inRearParking({x,z},layout){
  return x>=west && x<=east && z>=north && z<=(layout?.edge(x)??south);
}
export const rails = [
  [west,north,east,north],
  [east,north,east,south],
  [east,south,28.2,south],
];

// Slot centres in each row share the same origin, heading, markings and stops.
// Positive local X runs from the nose to the boot. Empty bays stay visible.
const rows=[
  [22.13,-2.62,0,2.8,[0x536371,0xc4c6c4,0x38495d],['suv','sedan','crossover']],
  [29.8,north+2.89,-Math.PI/2,2.69,[0xe1dfda,null,0x505764,0x808890],['sedan',null,'suv','crossover']],
  [37.87,south-2.89,Math.PI/2,2.69,[0x373f50,0xb4bbc2,null,0xeeeae3],['suv','crossover',null,'sedan']],
];
export const bays=rows.flatMap(([x,z,angle,width,colors,models])=>
  colors.map((color,i)=>({
    x:x-i*width*Math.sin(angle),z:z+i*width*Math.cos(angle),
    angle,width,depth:4.92,model:models[i],color,first:i===0,
  })));
export const parked=bays.filter(b=>b.color!=null).map(b=>[b.x,b.z,b.angle,b.color,b.model,-.114]);

// Only a district with a mapped cut has a tapered court. Keep the authored
// standalone model. Use the tighter of both bay corners along the fence.
export function rearLayout(data){
  const ring=data?.features.find(f=>f.id==='shinyeong/rear-court')?.rings[0];
  if(ring?.length!==6)return {rails,bays,parked,edge:()=>south};
  const [[a,b],[c,d],[u,v],[x,z]]=ring;
  const edge=X=>X<=x?z:z+(v-z)*(X-x)/(u-x);
  const spaces=bays.map(bay=>{
    if(bay.angle!==Math.PI/2)return bay;
    const limit=Math.min(edge(bay.x-bay.width/2),edge(bay.x+bay.width/2));
    return {...bay,z:bay.z+limit-south};
  });
  return {ring,edge,bays:spaces,rails:[[a,b,c,d],[c,d,u,v],[u,v,x,z]],
    parked:spaces.filter(b=>b.color!=null).map(b=>[b.x,b.z,b.angle,b.color,b.model,-.114])};
}

// The base point, heading and dimensions feed paint, vehicles, collision
// and the radar. Slot codes describe one repeatable illustrative occupancy.
export function parkingBays(drive){
  const specs={S:'sedan',U:'suv',C:'crossover'};
  const finishes=[0xedece6,0x485059,0xa4a7aa,0xe3e0db,0x354054,0x7c8b96];
  return (drive?.parking?.rows??[]).flatMap((row,k)=>{
    const {start:[x,z],end:[X,Z],slots,width,depth,type,orientation}=row;
    const along=row.heading??Math.atan2(Z-z,X-x);
    const reverse=row.facing?row.facing==='south':row.id==='bins';
    const angle=along+(orientation==='parallel'?0:reverse?-Math.PI/2:Math.PI/2);
    return [...slots].map((code,i)=>{
      const t=slots.length===1 ? .5 : i/(slots.length-1);
      const model=specs[code];
      const transfer=type==='accessible'?(row.transferWidth??.82):0;
      const stop=row.stopOffsets?.[i]??0;
      if(model && (vehicles[model].length+2*Math.abs(stop)>depth||vehicles[model].width>width-transfer))throw Error('주차면 크기 확인 필요');
      return {id:row.id+'-'+i,x:x+(X-x)*t,z:z+(Z-z)*t,y:drive.height,angle,width,depth,type,
        transfer,stop,signAt:transfer&&i===0?(row.sharedSign?Math.hypot(X-x,Z-z)/2:1.8):null,
        model,color:model?finishes[(k+i*5)%finishes.length]:null};
    });
  });
}

// The bay includes the aisle-side transfer strip. Centre even a simulated
// full-occupancy car on the remaining pavement, never on that strip.
export function parkingPose({x,z,angle,transfer=0,stop=0}){
  return {x:x+Math.sin(angle)*transfer/2+Math.cos(angle)*stop,
    z:z-Math.cos(angle)*transfer/2+Math.sin(angle)*stop,angle};
}

export function transferStrip({x,z,angle,width,depth,transfer}){
  const v=(width-transfer)/2;
  return {x:x-Math.sin(angle)*v,z:z+Math.cos(angle)*v,angle,width:transfer,depth};
}

export function bayOutline({x,z,angle,width,depth}){
  const c=Math.cos(angle),s=Math.sin(angle);
  return [[-1,-1],[-1,1],[1,1],[1,-1]].map(([u,v])=>
    [x+(c*u*depth-s*v*width)/2,z+(s*u*depth+c*v*width)/2]);
}

export function addApartmentParking(B,scene,kit,solid,drive){
  const cars=[];
  if(drive.parking.marker){
    const [x,z]=drive.parking.marker,y=drive.height;
    const red=0xc33d2d;
    kit.rod([x,y,z],[x,y+.075,z],.19,red,.17,12);
    kit.rod([x,y+.075,z],[x,y+.6,z],.13,red,.046);
    kit.rod([x,y+.67,z-.038],[x,y+.67,z+.038],.195,red,.195,14);
    kit.box(x,y+.67,z,.31,.09,.086,0xf2eee1);
    solid(x,z,.36,.36,y,0,.87);
    // The second longitudinal stripe is outside the perpendicular bays.
    for(const row of drive.parking.rows.filter(r=>r.orientation==='perpendicular')){
      const {start:[a,b],end:[u,v],heading:h,width,depth}=row;
      const offset=(row.facing==='north'?1:-1)*(depth/2+.30);
      kit.box((a+u)/2+Math.sin(h)*offset,y+.012,(b+v)/2-Math.cos(h)*offset,
        Math.hypot(u-a,v-b)+width,.004,.085,0xd9d7c9,h);
    }
  }
  for(const bay of parkingBays(drive)){
    const {x,z,y,angle,width,depth,type,model,color,transfer,signAt}=bay;
    const c=Math.cos(angle),s=Math.sin(angle);
    const part=(u,v,w,d,h,t,col)=>kit.box(x+c*u-s*v,y+h,z+s*u+c*v,w,t,d,col,angle);
    const white=0xece9db;
    for(const sign of [-1,1]){
      part(0,sign*width/2,depth,.065,.012,.004,white);
      part(sign*depth/2,0,.062,width,.012,.004,white);
    }
    if(model){
      const pose=parkingPose(bay);
      cars.push([pose.x,pose.z,angle,color,model,y]);
    }
    if(type!=='accessible')continue;
    part(0,0,depth,width,.005,.008,0x26549a);
    // Leave a free transfer strip along the aisle. Its size and the
    // longitudinal stop position are estimates from the February view.
    part(0,width/2-transfer,depth,.065,.013,.004,white);
    for(let j=-3;j<=3;j++)part(j*depth/8,(width-transfer)/2,.075,transfer-.11,.015,.006,white);
    const local=(a,b,h)=>[x+c*a-s*b,y+h,z+s*a+c*b];
    const stroke=(a,b,u,v,r=.048)=>kit.rod(local(a,b-.36,.027),local(u,v-.36,.027),r,white,r,6);
    for(let i=0;i<17;i++){
      const a=.15+i*.32,b=a+.32;
      stroke(-.25+.58*Math.cos(a),.16+.58*Math.sin(a),-.25+.58*Math.cos(b),.16+.58*Math.sin(b));
    }
    stroke(-.38,-.58,-.24,.03);stroke(-.24,.03,.4,.03);stroke(.4,.03,.71,.6);
    stroke(.71,.6,.95,.52);stroke(-.44,-.89,-.43,-.86,.13);
    const back=-width/2-.36;
    part(0,back,depth,.17,.07,.14,0xb4aea2);
    if(signAt===null)continue;
    const [sx,,sz]=local(signAt,back,0);
    part(signAt,back,.064,.064,.92,1.84,0x797d7b);
    solid(sx,sz,.09,.09,y,angle,2);
    const sign=batch(B,scene,'accessible-parking-sign');
    const texture=paint(B,scene,'accessible-notice',512,384,ctx=>{
      ctx.fillStyle='#2058a0';ctx.fillRect(0,0,512,384);
      ctx.textAlign='center';ctx.fillStyle='#fff';
      ctx.font='bold 46px Malgun Gothic';ctx.fillText('장애인 전용 주차구역',256,72,472);
      ctx.font='bold 185px Malgun Gothic';ctx.fillText('P ♿',256,292);
    });
    const pt=(a,b)=>local(signAt+a,back+.043,b);
    sign.quad(pt(-.42,1.37),pt(.42,1.37),pt(.42,2),pt(-.42,2),0xffffff);
    sign.finish({texture});
  }
  return cars;
}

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

export function addRearParking(B,scene,kit,solid,layout=rearLayout()){
  // The district serviceLane supplies both visible paving and support.
  if(!layout.ring){
  const pavement=batch(B,scene,'rear-parking-pavement');
  const point=(x,z)=>[x,-.114,z];
  pavement.quad(point(west,north),point(west,south),point(east,south),point(east,north),
    0xffffff,[0,0,0,5,6,5,6,0]);
  // Reuse the existing asphalt grain on the warmer, patched forecourt.
  const material=pavement.finish({texture:scene.getTextureByName('aggregate')}).material;
  material.diffuseColor=new B.Color3(1.19,1.11,.98);
  }
  const random=seeded(218);
  for(const {x,z,angle,width,depth,first,model} of layout.bays){
    const block=(u,v,w,d,y,h,color)=>kit.box(
      x+Math.cos(angle)*u-Math.sin(angle)*v,y,z+Math.sin(angle)*u+Math.cos(angle)*v,w,h,d,color,angle);
    const paint=random()<.5?0xd9d4c6:0xd2cfc2;
    for(const v of first||layout.ring&&angle===Math.PI/2?[-width/2,width/2]:[width/2]){
      block(0,v,depth,.087,-.107,.006,paint);
      block(2.42,v,.08,.34,-.107,.006,paint);
      block(-2.42,v,.08,.34,-.107,.006,paint);
    }
    // The three wall-facing cars enter nose first. The other rows back up to the curb.
    const spec=vehicles[model??'crossover'];
    const rise=.121;
    const reach=Math.sqrt(2*wheelRadius(spec)*rise-rise*rise);
    const stop=(angle===0?-1:1)*(spec.axle/2+reach+.1);
    const halfTrack=spec.track[angle===0?0:1]/2;
    for(const v of [-halfTrack,halfTrack]){
      block(stop,v,.17,.57,-.053,.12,0x323636);
      for(const side of [-1,1])block(stop,v+side*.16,.174,.092,-.046,.116,0xe6af3a);
    }
  }
  for(const line of layout.rails)rail(kit,solid,line);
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
