import {seeded} from './street-kit.js';
import {court} from './rear-parking.js';

// street-plants.glb is local, unit-height and shared. CC0 sources:
// Quaternius Leafy Trees https://kitpile.com/en/assets/leafy-trees-42
// Kenney Nature Kit 2.1 https://kenney.nl/assets/nature-kit
// Three tree silhouettes retain the leaf mask. Bark, shrubs, grass and
// flowers use vertex colours instead of the source normal and bark maps.
const {north,south,east}=court;
export const trees=[
  [-40,-11,.12,6],[-38.88,10,.12,6.8],
  [-39.08,-20,.12,7.8],[-39.55,-32,.12,7.2],[-36.95,23,.12,7.1],
  [-24.05,-10.1,.12,6.8],[-23.84,8.2,.12,6.5],
  [-25.36,-24,.12,7],[-26,-35,.12,7.2],
  [-15.8,14.7,-.12,7.3],[-6,14.8,-.12,8.2],[3.5,14,-.12,8.7],
  [13,13.65,-.12,7.2],[21,10.1,-.12,7.9],
  [30.1,south+1,-.12,8.2],[37.1,south+1,-.12,7.2],
  [east+1,3,-.12,8.6],[east+1,-3.5,-.12,7.4],[east+1,-9,-.12,8.9],
  [31,north-1,-.12,7],[38,north-1,-.12,8.3],
  [29,-19,-.12,8],[19,-19,-.12,7.5],[9,-20,-.12,8],
  [-1,-21,-.12,7],[-17,22,-.12,7.3],[1,24,-.12,8],[9,24,-.12,8],
  [25,23,-.12,8],[33,23,-.12,9],[41,22,-.12,7.6],
];

export async function loadGreenery(B,scene){
  if(!scene.getEngine().getCaps().instancedArrays)return null;
  const result=await B.SceneLoader.ImportMeshAsync('', './assets/', 'street-plants.glb', scene);
  return result.meshes.filter(mesh=>mesh.getTotalVertices()>0);
}

// Very old WebGL contexts and a failed model request still need a visible
// canopy for every solid trunk. Share the same static street batch.
function simpleTree(wood,x,y,z,h){
  const crown=y+h*.52;
  wood.rod([x,y,z],[x,crown,z],.17,0x705746,.092);
  for(let i=0;i<4;i++){
    const a=i*2.4, r=i===3?0:h*.117;
    const X=x+r*Math.cos(a), Z=z+r*Math.sin(a);
    const center=crown+h*(i===3?.266:.12),width=h*.173;
    const color=[0x53735b,0x678561,0x59775e,0x758b62][i];
    wood.rod([x,crown-.32,z],[X,center,Z],.07,0x705746,.025,5);
    wood.rod([X,center-width,Z],[X,center,Z],.06,color,width);
    wood.rod([X,center,Z],[X,center+width,Z],width,color,.02);
  }
}

// Planting is decorative, not part of the building or road survey. Tree roots
// stay on the existing walk levels. The hedges sit beyond the parking fence.
export function addGreenery(B,scene,shadows,wood,solid,models,frontY){
  const random=seeded(141), groups=new Map();
  function plant(name,x,y,z,h,spread=1){
    const m=B.Matrix.Compose(new B.Vector3(h*spread,h,h*spread),
      B.Quaternion.RotationYawPitchRoll(random()*Math.PI*2,0,0),new B.Vector3(x,y,z));
    if(!groups.has(name))groups.set(name,[]);
    groups.get(name).push(...m.m);
  }
  function border(x,z,X,Z,width){
    const length=Math.hypot(X-x,Z-z),angle=Math.atan2(Z-z,X-x);
    const dx=(X-x)/length,dz=(Z-z)/length;
    const strip=(offset,w,h,y,color)=>wood.box((x+X)/2-dz*offset,y,(z+Z)/2+dx*offset,length,h,w,color,angle);
    strip(0,width,.10,-.07,0x524b33);
    for(const s of [-1,1])strip(width*.5*s,.092,.14,-.05,0xada99b);
    for(const end of [[x,z],[X,Z]]) wood.box(end[0],-.05,end[1],.092,.14,width,0xada99b,angle);
    for(let at=.22;at<length-.16;at+=.46+random()*.4){
      const shift=(random()-.5)*width*.39;
      const u=x+at*dx-dz*shift,v=z+at*dz+dx*shift;
      if(random()>.16)plant('shrub',u,-.06,v,.42+random()*.33,.81);
      const edge=(random()<.5?-.35:.35)*width;
      plant('grass',x+at*dx-dz*edge,-.03,z+at*dz+dx*edge,.18+random()*.23,.87);
      if(random()<.11)plant('flowers',u,-.03,v,.28+random()*.15);
    }
  }
  border(-16.6,14.98,18.9,13.56,1.16);
  border(-2,-20.1,29.8,-19.5,1.26);
  border(22.3,north-1,east+1,north-1,1.5);
  border(east+1,north-.25,east+1,south+.25,1.5);
  border(28.25,south+1,east+1,south+1,1.5);

  const types=['round','slender','oval'];
  trees.forEach(([x,z,y,h],i)=>{
    const type=types[(i+Math.floor(i/4))%3];
    plant(type,x,y,z,h,1.03+random()*.22);
    solid(x,z,.35,.35,y);
    if(y>0){
      wood.box(x,y+.015,z,1.16,.04,1.16,0x4a4135);
      for(let j=-5;j<=5;j++)wood.box(x+j*.103,y+.04,z,.043,.03,1.15,0x393e3b);
      for(let j=0;j<6;j++){
        const a=6.28*random();
        plant('grass',x+.33*Math.cos(a),y+.042,z+.33*Math.sin(a),.11+random()*.13);
      }
    }
    if(!models)simpleTree(wood,x,y,z,h);
  });
  for(const [x,z,y] of [[-19.96,-8.52,frontY],[-19.93,-5.69,frontY],[-19.89,4.88,frontY],[19.12,-1.2,-.12]]){
    // Use a thin stoneware lip and a solid top instead of an open cylinder.
    wood.rod([x,y,z],[x,y+.039,z],.176,0x534336,.179,16);
    wood.rod([x,y+.035,z],[x,y+.35,z],.173,0x9b6d58,.235,16);
    wood.rod([x,y+.324,z],[x,y+.37,z],.245,0xb38467,.245,16);
    const pt=(r,a)=>[x+r*Math.cos(a),y+.37,z+r*Math.sin(a)];
    for(let k=0;k<16;k++){
      const a=k*Math.PI/8,b=a+Math.PI/8;
      wood.quad(pt(.211,a),pt(.211,b),pt(.245,b),pt(.245,a),0xd0a383);
      wood.quad(pt(0,0),pt(.211,b),pt(.211,a),pt(0,0),0x493a30);
    }
    plant('flowers',x,y+.352,z,.375);
    plant('grass',x,y+.356,z,.245,.75);
  }
  if(!models)return;

  const tones={round:'#587d5c',slender:'#436c55',oval:'#718657'};
  for(const mesh of models){
    const [,name,part]=mesh.name.split('-');
    const matrices=groups.get(name);
    const tree=!!part,crown=part==='crown';
    const material=new B.StandardMaterial(mesh.name,scene);
    material.specularColor=B.Color3.Black();
    material.backFaceCulling=false;material.twoSidedLighting=true;
    if(crown){
      // Use the source alpha as a cutout. StandardMaterial tints the leaves
      // directly, avoiding a second sRGB conversion of the GLB's dark green.
      material.opacityTexture=mesh.material.albedoTexture;
      material.twoSidedLighting=false;
      material.transparencyMode=B.Material.MATERIAL_ALPHATEST;
      material.alphaCutOff=.43;
      material.diffuseColor=B.Color3.FromHexString(tones[name]);
      material.emissiveColor=new B.Color3(.076,.10,.072);
    }else if(!tree){
      material.diffuseColor=new B.Color3(.73,.80,.91);
      material.emissiveColor=new B.Color3(.053,.069,.065);
    }
    mesh.material=material;mesh.isPickable=false;mesh.receiveShadows=!crown;
    mesh.thinInstanceSetBuffer('matrix',new Float32Array(matrices),16,true);
    mesh.computeWorldMatrix(true);mesh.freezeWorldMatrix();
    mesh.addLODLevel(tree?205:112,null);
    if(tree||name==='shrub')shadows.addShadowCaster(mesh,false);
  }
}
