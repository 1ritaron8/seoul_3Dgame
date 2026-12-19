import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import B from 'babylonjs';
import { createLookFilter, followWalker, setSensitivity, WALKING_FOV } from '../web/follow-camera.js';
import { createWalker } from '../web/walker.js';

test('fixed vertical projection preserves the pre-2.5 view on wide and portrait screens',async()=>{
  const main=await readFile(new URL('../web/main.js',import.meta.url),'utf8');
  const pipeline=await readFile(new URL('../web/miniature.js',import.meta.url),'utf8');
  assert.match(main,/camera\.fov\s*=\s*WALKING_FOV/);
  assert.doesNotMatch(pipeline,/camera\.fov\s*=/);
  assert.equal(WALKING_FOV,1.15);
  for(const [w,h] of [[1920,1080],[3440,1440],[1536,674],[1280,1024],[390,844]]){
    const engine=new B.NullEngine({renderWidth:w,renderHeight:h});
    try{
      const scene=new B.Scene(engine);scene.useRightHandedSystem=true;
      const camera=new B.FreeCamera('eye',new B.Vector3(0,1.65,0),scene);
      camera.fov=WALKING_FOV;
      const matrix=camera.getProjectionMatrix(true);
      const right=B.Vector3.TransformCoordinates(new B.Vector3(.5,0,-10),matrix);
      assert(Math.abs(right.x*w-h/(20*Math.tan(1.15/2)))<.001);
      if(w/h>1.5)assert(2*Math.atan(1/matrix.m[0])*180/Math.PI>85);
    }finally{engine.dispose();}
  }
});

test('50 keeps the existing angular response and invalid settings safely revert to it', () => {
  const camera = {};
  for (const level of [1,25,50,75,100]) {
    assert.equal(setSensitivity(camera, level), level);
    assert.equal(camera.angularSensibility, 1800 * 50 / level);
  }
  for (const level of [NaN, undefined, -1, 0, 50.1, 101, Infinity]) {
    assert.equal(setSensitivity(camera, level), 50);
    assert.equal(camera.angularSensibility, 1800);
  }
});

test('a flick, immediate reversal and stop have no acceleration or residual rotation', () => {
  const camera = {rotation:new B.Vector3(), cameraRotation:new B.Vector2()};
  const look = createLookFilter(camera);
  const input = camera.cameraRotation;
  for (const [x,y,dt] of [[.3,.4,.05],[.3,.4,.05],[-.01,-.02,1/120],[0,0,1/60],[0,-1,1/60],[0,0,.05]]) {
    input.set(x,y);
    look.update(dt);
    assert.deepEqual(input.asArray(),[x,y]);
    camera.rotation.x += input.x;
    camera.rotation.y += input.y;
  }
});

test('a pointer jump after a frozen frame cannot queue a long automatic spin', () => {
  const camera = {rotation:new B.Vector3(), cameraRotation:new B.Vector2(0, 3)};
  const look = createLookFilter(camera);
  look.update(.25);
  assert(camera.cameraRotation.y > 0 && camera.cameraRotation.y <= .260001);
  camera.cameraRotation.setAll(0);
  look.update(1/60);
  assert.equal(camera.cameraRotation.y,0);
  for (const [x,y,dt] of [[0,.5,0],[.3,.2,NaN],[NaN,.5,.01],[0,Infinity,.01]]) {
    camera.cameraRotation.set(x,y);
    look.update(dt);
    assert.deepEqual(camera.cameraRotation.asArray(),[0,0]);
  }
});

test('a 100ms mouse sweep retains 0.60 radians whether reported once or across frames',()=>{
  for (const samples of [1,2,3,6,12]) {
    const camera = {rotation:new B.Vector3(),cameraRotation:new B.Vector2()};
    const filter=createLookFilter(camera);
    for(let i=0;i<samples;i++){
      camera.cameraRotation.set(0, .6/samples);
      filter.update(.1/samples);
      camera.rotation.y+=camera.cameraRotation.y;
      assert(Math.abs(camera.rotation.y-.6*(i+1)/samples)<1e-8);
    }
  }
});

test('the camera applies the full mouse angle once at 15–144 Hz and stays still on release', () => {
  const engine = new B.NullEngine();
  try {
    const scene = new B.Scene(engine);
    scene.useRightHandedSystem = true;
    const camera = new B.UniversalCamera('look', B.Vector3.Zero(), scene);
    camera.inputs.clear();
    camera.inputs.addMouse();
    const look = createLookFilter(camera);
    const sensitivity = camera.inputs.attached.mouse.angularSensibility;
    assert.equal(sensitivity, 1800);
    for (const fps of [15, 30, 60, 120, 144]) {
      camera.rotation.setAll(0);
      camera.cameraRotation.set(-90 / sensitivity, 360 / sensitivity);
      for (let i = 0; i < 5; i++) {
        look.update(1 / fps);
        camera.update();
        assert(Math.abs(camera.rotation.y - .2) < 1e-9);
        assert(Math.abs(camera.rotation.x + .05) < 1e-9);
      }
    }
  } finally { engine.dispose(); }
});

test('hitting the pitch stop and clearing input leave no unwanted rotation', () => {
  const camera = {rotation:new B.Vector3(1.39,0,0), cameraRotation:new B.Vector2()};
  const look = createLookFilter(camera);
  camera.cameraRotation.set(.1,.2);
  look.update(1/60);
  assert.deepEqual(camera.cameraRotation.asArray(),[0,.2]);
  camera.cameraRotation.set(-.001,0);
  look.update(1/60);
  assert.deepEqual(camera.cameraRotation.asArray(),[-.001,0]);
  look.reset();
  look.update(1/60);
  assert.deepEqual(camera.cameraRotation.asArray(),[0,0]);
});

test('first person tracks the eyes immediately in XZ, easing kerbs but never delaying a teleport', async () => {
  const camera={position:new B.Vector3(0,1.65,0),rotation:new B.Vector3(3,2.5,0)};
  const walker={body:{position:new B.Vector3(3,.12,-1)},eyeHeight:1.65};
  followWalker(camera,walker,1/60);
  assert.equal(camera.position.x,3);
  assert.equal(camera.position.z,-1);
  assert(camera.position.y>1.65 && camera.position.y<1.77);
  assert.deepEqual(camera.rotation.asArray(),[1.39,2.5,0]);
  const once=camera.position.y;
  camera.position.y=1.65;
  followWalker(camera,walker,1/120);
  followWalker(camera,walker,1/120);
  assert(Math.abs(camera.position.y-once)<1e-9);
  walker.body.position.set(36,1.5,7);
  camera.rotation.x=-5;
  followWalker(camera,walker,0);
  assert.deepEqual(camera.position.asArray(),[36,3.15,7]);
  assert.equal(camera.rotation.x,-1.34);
  for(const file of ['main.js','index.html']){
    const source=await readFile(new URL('../web/'+file, import.meta.url),'utf8');
    assert.doesNotMatch(source,/KeyV|thirdPerson|3인칭|createCameraProbe/);
  }
});

test('frozen support and nearby collision set preserve steps, walls, gaps and teleport', () => {
  const engine=new B.NullEngine();
  try{
    const scene=new B.Scene(engine);
    const ground=(x,y,width)=>{
      const mesh=B.MeshBuilder.CreateGround('floor',{width,height:5},scene);
      mesh.position.set(x,y,2);
      mesh.freezeWorldMatrix();
      return mesh;
    };
    const surfaces=[ground(8,0,8),ground(10,.18,2),ground(101,0,4)];
    const wall=B.MeshBuilder.CreateBox('prop',{width:.2,height:3,depth:3},scene);
    wall.position.set(102,1.5,2);
    wall.checkCollisions=true;
    wall.freezeWorldMatrix();
    const walker=createWalker(B,scene,surfaces,[6,0,2]);
    walker.move(4,0);
    assert(Math.abs(walker.body.position.y-.18)<1e-5);
    walker.move(8,0);
    assert.equal(walker.body.position.y,0);
    assert(Math.abs(walker.body.position.x-(12-walker.body.ellipsoid.x*.7))<.101 && walker.body.position.x<=12-walker.body.ellipsoid.x*.7);
    walker.place([100,0,2]);
    walker.move(3,0);
    assert(Math.abs(walker.body.position.x-101.9+walker.body.ellipsoid.x)<.01);
    walker.move(0,4);
    assert(Math.abs(walker.body.position.z-4.5+walker.body.ellipsoid.z*.7)<.101);
  } finally {engine.dispose();}
});

test('the resident GLB is one self-contained skinned draw with a seamless gait', async () => {
  const glb=await readFile(new URL('../web/assets/green-jacket.glb',import.meta.url));
  assert.equal(glb.readUInt32LE(0),0x46546c67);
  assert.equal(glb.readUInt32LE(8),glb.length);
  const end=20+glb.readUInt32LE(12);
  const model=JSON.parse(glb.subarray(20,end).toString('utf8'));
  assert.equal(model.buffers.length,1);
  assert.equal(model.buffers[0].uri,undefined);
  assert.equal(model.meshes.length,1);
  assert.equal(model.meshes[0].primitives.length,1);
  const {attributes}=model.meshes[0].primitives[0];
  function values(id){
    const a=model.accessors[id],v=model.bufferViews[a.bufferView];
    assert.equal(a.componentType,5126);
    return new Float32Array(glb.buffer,glb.byteOffset+end+8+v.byteOffset,v.byteLength/4);
  }
  const weights=values(attributes.WEIGHTS_0);
  assert.equal(weights.length,model.accessors[attributes.POSITION].count*4);
  for(let i=0;i<weights.length;i+=4)
    assert(Math.abs(weights[i]+weights[i+1]+weights[i+2]+weights[i+3]-1)<1e-5);
  const walk=model.animations.find(a=>a.name==='GuilWalk');
  const targets=new Set();
  for(const {target,sampler} of walk.channels){
    targets.add(model.nodes[target.node].name);
    const track=walk.samplers[sampler],data=values(track.output);
    const size=target.path==='translation'?3:4;
    assert(data.every(Number.isFinite));
    assert(data.some((n,i)=>Math.abs(n-data[i%size])>.001));
    for(let i=0;i<size;i++)assert(Math.abs(data[i]-data.at(i-size))<1e-5);
  }
  for(const part of ['Hip-1','Hip1','Knee1','Ankle-1','Shoulder1','Ponytail','Satchel'])
    assert(targets.has(part),part);
});
