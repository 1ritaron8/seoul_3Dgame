import {batch,paint,seeded} from './street-kit.js';

// Seasonal dressing only. Locations leave the door approaches and pedestrian tracks open.
export const trees=[
  [-40,-11,.12,6],[-40,10,.12,6.8],
  [-38.55,-20,.12,7.8],[-38.4,-32,.12,7.2],[-36.95,23,.12,7.1],
  [-24.05,-10.1,.12,6.8],[-23.84,8.2,.12,6.5],
  [-26,-24,.12,7],[-26,-35,.12,7.2],
  [-15.8,14.7,-.12,7.3],[-6,14.8,-.12,8.2],[3.5,14,-.12,8.7],
  [13,13.65,-.12,7.2],[21,10.1,-.12,7.9],[31,7,-.12,8.2],
  [31,-7,-.12,7],[29,-19,-.12,8],[19,-19,-.12,7.5],[9,-20,-.12,8],
  [-1,-21,-.12,7],[-17,22,-.12,7.3],[1,24,-.12,8],[9,24,-.12,8],
  [25,23,-.12,8],[33,23,-.12,9],[41,22,-.12,7.6],
];

function branchTexture(B,scene){
  const random=seeded(814);
  return paint(B,scene,'summer-leaves',256,256,c=>{
    for(let n=0;n<44;n++){
      const t=random()*6.283, r=28+random()*81;
      const x=128+r*Math.cos(t), y=128+r*Math.sin(t);
      c.beginPath();c.moveTo(128,128);c.quadraticCurveTo(x,128,x,y);
      c.strokeStyle='#776b4a';c.lineWidth=1.6;c.stroke();
      for(let k=0;k<17;k++){
        const a=random()*6.28,dr=random()*24;
        const X=x+dr*Math.cos(a),Y=y+dr*Math.sin(a);
        if(Math.hypot(X-128,Y-128)>119)continue;
        const light=Math.floor(99+random()*124);
        c.fillStyle='rgb('+light+','+Math.floor(light*1.08)+','+Math.floor(light*.86)+')';
        c.beginPath();c.ellipse(X,Y,4+random()*6,2.2+random()*3.5,a,0,6.29);c.fill();
      }
    }
  });
}

export function addGreenery(B,scene,shadows,wood,solid) {
  const leaves=batch(B,scene,'street-canopies'),random=seeded(141);
  const tones=[0x628841,0x85a84d,0xb2c65d,0xd4d671,0x627f54,0x87b060];
  function cluster(x,y,z,size,tint){
    for(let j=0;j<2;j++){
      const angle=random()*Math.PI, tilt=(j===0?.52:1+random()*.5);
      const X=Math.cos(angle)*size,Z=Math.sin(angle)*size;
      const a=-Z*Math.cos(tilt),b=size*Math.sin(tilt),c=X*Math.cos(tilt);
      leaves.quad([x-X-a,y-b,z-Z-c],[x+X-a,y-b,z+Z-c],[x+X+a,y+b,z+Z+c],[x-X+a,y+b,z-Z+c],tint);
    }
  }
  for(const [x,z,y,h] of trees){
    const height=h*.45,lean=random()*.35-.17;
    const crown=[x+lean,y+height,z-.12];
    wood.rod([x,y,z],crown,h*.024,0x675748,h*.015,9);
    wood.rod(crown,[x,y+h*.92,z],.1,0x695646,.025);
    wood.box(x,y+.015,z,1.16,.04,1.16,0x4a4135);
    for(let j=-5;j<=5;j++)wood.box(x+j*.103,y+.04,z,.043,.03,1.15,0x393e3b);
    solid(x,z,.35,.35,y);
    for(let j=0;j<12;j++){
      const a=j*2.4+random()*.46,r=h*(.15+random()*.16)*(1-j*.036);
      const X=x+Math.cos(a)*r,Z=z+Math.sin(a)*r;
      const Y=y+h*(.53+.032*j+random()*.075);
      const base=[x+lean,y+height-.46+j*h*.021,z-.12];
      const fork=[x+(X-x)*.6,Y-h*.15,z+(Z-z)*.62];
      wood.rod(base,fork,.067,0x615241,.045,5);
      wood.rod(fork,[X,Y,Z],.046,0x675643,.017,5);
      for(let k=0;k<2;k++){
        const light=j>7?2+Math.floor(random()*2):Math.floor(random()*tones.length);
        cluster(X+random()-.5,Y+random()-.5,Z+random()-.5,h*(.118+random()*.061),tones[light]);
      }
    }
  }
  // Low planting in the setback on the apartment side, with a break for the rear approach.
  for(const [x,z,dx,dz,count] of [[-16,14.9,.55,-.024,66],[28,-20,-.6,0,49],[32,7,0,-.6,23]]){
    for(let i=0;i<count;i++)cluster(x+i*dx,random()*.5+.18,z+i*dz,.54+random()*.33,tones[i%6]);
  }
  for(const [x,z] of [[-19.96,-8.52],[-19.93,-5.69],[-19.89,4.88],[18.94,-1.2]]){
    wood.rod([x,-.115,z],[x,.42,z],.21,0x9d6141,.28,10);
    for(let j=0;j<5;j++)cluster(x+random()*.27-.13,.5+random()*.21,z+random()*.27-.13,.28,tones[j%5]);
  }
  const mesh=leaves.finish({texture:branchTexture(B,scene),cutout:true,shadows,receive:false});
  mesh.material.emissiveColor=new B.Color3(.06,.085,.022);
  mesh.material.twoSidedLighting=true;
}
