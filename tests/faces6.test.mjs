import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import B from 'babylonjs';
import 'babylonjs-loaders';
import {createCharacter,createCitizens,loadResident} from '../web/citizens.js';

function street(t){
  const engine=new B.NullEngine();
  t.after(()=>engine.dispose());
  const scene=new B.Scene(engine);
  scene.useRightHandedSystem=true;
  return scene;
}

function nearest(p,x,y,z){
  let index=-1,best=.002;
  for(let i=0;i<p.length;i+=3){
    const d=Math.hypot(p[i]-x,p[i+1]-y,p[i+2]-z);
    if(d<best){best=d;index=i;}
  }
  assert.ok(index>=0,'missing facial landmark');
  return index;
}

test('both eyelids close together, reopen and follow individual gaze and lip cues',t=>{
  const scene=street(t);
  const a=createCharacter(B,scene,'citizen-1');
  const rest=a.body.getVerticesData('position');
  const lids=[-1,1].map(s=>[nearest(rest,s*.031,1.6154,.0974),nearest(rest,s*.031,1.6234,.0973)]);
  const lips=[nearest(rest,-.0235,1.5555,.0985),nearest(rest,.0235,1.5555,.0985)];
  const span=([i,j])=>{
    const p=a.body.getVerticesData('position');
    return Math.hypot(p[i]-p[j],p[i+1]-p[j+1],p[i+2]-p[j+2]);
  };
  const closed=a.express(2.24,1);
  assert.ok(closed.blink>.99&&lids.every(pair=>span(pair)<.0005));
  const open=a.express(2.5,1);
  assert.ok(open.blink===0&&lids.every(pair=>span(pair)>.007));
  const glance=a.express(8.89,1);
  assert.ok(Math.abs(glance.yaw)>.08&&Math.abs(glance.gaze)>.001);
  const smile=a.express(16.49,1);
  assert.ok(smile.smile>.3&&span(lips)>.048);
  assert.ok(Math.abs(smile.yaw)<.021);
  const other=createCharacter(B,scene,'citizen-3');
  assert.ok(other.express(2.24,1).blink<.95);
});

test('facial motion only streams nearby head data, with no drift or changes to walking anchors',t=>{
  const scene=street(t),engine=scene.getEngine();
  const a=createCharacter(B,scene,'citizen-2',undefined,undefined,4);
  const rest=Float32Array.from(a.body.getVerticesData('position'));
  const anchor=a.root.position.clone(),arms=a.arms.map(m=>m.position.clone());
  const writes=[],write=engine.updateDynamicVertexBuffer.bind(engine);
  engine.updateDynamicVertexBuffer=(buffer,view,offset)=>{
    writes.push({bytes:view.byteLength,offset});
    write(buffer,view,offset);
  };
  assert.equal(a.express(.1,121),undefined);
  assert.equal(writes.length,0);
  a.express(.2,1);
  const pose=a.body.getVerticesData('position').slice();
  assert.notDeepEqual(pose,rest);
  assert.equal(writes.length,2);
  for(const {bytes,offset} of writes){
    assert.ok(offset>0&&offset+bytes===rest.byteLength);
    assert.deepEqual(pose.subarray(0,offset/4),rest.subarray(0,offset/4));
  }
  assert.equal(a.express(.21,1),undefined);
  assert.equal(a.express(.24,36),undefined);
  assert.equal(writes.length,2);
  for(let i=1;i<=120;i++)a.express(i*.05,1);
  a.express(.2,1);
  assert.deepEqual(a.body.getVerticesData('position'),pose);
  assert.ok(a.body.getVerticesData('normal').every(Number.isFinite));
  a.express(.3,100);
  assert.deepEqual(a.body.getVerticesData('position'),rest);
  const count=writes.length;
  a.express(.4,121);
  assert.equal(writes.length,count);
  assert.ok(a.root.position.equals(anchor));
  assert.ok(a.arms.every((arm,i)=>arm.position.equals(arms[i])));
});

test('a pedestrian waiting for the player still looks around without moving the walker',t=>{
  const scene=street(t);
  const ground=B.MeshBuilder.CreateGround('ground',{width:90,height:90},scene);
  ground.position.y=.12;
  const crowd=createCitizens(B,scene,[ground]);
  const actor=crowd.citizens[0],start=actor.walker.body.position.clone();
  const eye=start.add(new B.Vector3(0,1.65,.6));
  crowd.update(1/60,eye);
  const p=actor.body.getVerticesData('position').slice();
  for(let i=0;i<60;i++)crowd.update(1/60,eye);
  assert.ok(actor.walker.body.position.equals(start));
  assert.notDeepEqual(actor.body.getVerticesData('position'),p);
});

test('the existing GLB head follows its walk without accumulating turns while paused',async t=>{
  const scene=street(t);
  const bytes=await readFile(new URL('../web/assets/green-jacket.glb',import.meta.url));
  const source='data:;base64,'+bytes.toString('base64');
  const loader={...B,SceneLoader:{
    ImportMeshAsync:()=>B.SceneLoader.ImportMeshAsync('','',source,scene,null,'.glb')
  }};
  const resident=await loadResident(loader,scene);
  const head=scene.getTransformNodeByName('Head'),lashes=scene.getTransformNodeByName('Lashes');
  let closed=false,turned=false;
  for(let i=0;i<540;i++){
    const waiting=i%180>100;
    resident.animate(waiting?0:.016,1/60,1);
    const rotation=head.rotationQuaternion.toEulerAngles();
    assert.ok(rotation.length()<.3);
    if(waiting&&Math.abs(rotation.y)>.02)turned=true;
    if(lashes.scaling.y<.1)closed=true;
  }
  assert.ok(turned&&closed);
  resident.animate(0,1/60,121);
  assert.equal(lashes.scaling.y,1);
  assert.ok(head.rotationQuaternion.toEulerAngles().length()<.0001);
});
