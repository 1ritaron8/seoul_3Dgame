import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import B from 'babylonjs';
import { followWalker } from '../web/follow-camera.js';
import { createWalker } from '../web/walker.js';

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
    assert(walker.body.position.x>11.5 && walker.body.position.x<11.75);
    walker.place([100,0,2]);
    walker.move(3,0);
    assert(walker.body.position.x>101.3 && walker.body.position.x<101.5);
    walker.move(0,4);
    assert(walker.body.position.z>4 && walker.body.position.z<4.3);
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
