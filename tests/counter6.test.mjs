import test from 'node:test';
import assert from 'node:assert/strict';
import B from 'babylonjs';
import {shopLayout} from '../web/shop-displays.js';
import {createCounterWorker} from '../web/shop-interiors.js';

function station(t,kind,hz=120){
  const engine=new B.NullEngine();
  t.after(()=>engine.dispose());
  const scene=new B.Scene(engine);
  scene.useRightHandedSystem=true;
  const room=shopLayout({features:[]}).local.find(r=>r.kind===kind);
  const update=createCounterWorker(B,scene,room,0);
  const root=scene.getTransformNodeByName('counter-'+kind);
  const eye=(u,d=.68,y=1.72)=>B.Vector3.FromArray(room.point(u,y,-d));
  function advance(seconds,where){
    for(let n=0;n<Math.round(seconds*hz);n++)update(1/hz,where);
    return root.rotation.y+room.angle;
  }
  return {room,root,scene,eye,advance};
}

test('a brief glance faces the visitor on either side, then work resumes without staring',t=>{
  for(const hz of [60,144]){
    const {room,root,scene,eye,advance}=station(t,'snack',hz);
    const position=root.position.clone(),center=room.w*.47;
    const left=eye(center-.93),right=eye(center+.93);
    assert.ok(advance(.58,left)<-.18);
    // A passer-by changing direction does not drag the head with them.
    assert.ok(advance(.18,right)<-.18);
    advance(1,right);
    for(let i=0;i<8;i++){
      const yaw=advance(.5,right);
      const elapsed=(Math.round(.58*hz)+Math.round(.18*hz))/hz+1+.5*(i+1);
      assert.ok(Math.abs(yaw-.43*Math.sin(.96*elapsed))<1e-10);
    }
    advance(1,eye(center,5));
    assert.ok(advance(.6,right)>.18);
    assert.ok(root.position.equals(position));
    assert.equal(scene.meshes.length,7);
    assert.equal(scene.materials.filter(m=>m.name.startsWith('counter-')).length,1);
    assert.ok(scene.meshes.every(m=>!m.checkCollisions&&!m.isPickable));
  }
});

test('the gaze respects the actual pharmacy window gap, height, distance and disabled side',t=>{
  const {room,root,eye,advance}=station(t,'pharmacy');
  const center=room.w*.37;
  const gap=1.045; // midpoint of the 11 cm divider, measured along the frontage
  const atGap=center+(gap-center)*(1.97+.68)/1.97;
  let time=0;
  for(const place of [eye(atGap),eye(-1),eye(center,4),eye(center,.68,4)]){
    time+=.6;
    assert.ok(Math.abs(advance(.6,place)-.64*Math.sin(.96*.81*time))<1e-10);
  }
  const yaw=root.rotation.y;
  advance(.6,eye(center,-.4));
  assert.equal(root.isEnabled(),false);
  assert.equal(root.rotation.y,yaw);
  assert.ok(Math.abs(advance(.6,eye(center)))<1e-8);
  assert.equal(root.isEnabled(),true);
});

test('the salon pair stays at the chair and retains the original work and sitting poses',t=>{
  const {root,scene,room,eye,advance}=station(t,'salon');
  const guest=scene.getTransformNodeByName('salon-guest');
  const chair=guest.position.clone(),standing=root.position.clone();
  const yaw=advance(.6,eye(room.w*.5));
  assert.ok(Math.abs(yaw+1.98-.115*Math.sin(.96*.6))<1e-10);
  assert.ok(guest.position.equals(chair)&&root.position.equals(standing));
  assert.equal(scene.meshes.length,14);
  assert.equal(guest.getChildMeshes().filter(m=>m.name==='citizen-thigh'&&m.rotation.x===-Math.PI/2).length,2);
  advance(.1,eye(room.w*.5,30));
  assert.ok(!guest.isEnabled()&&!root.isEnabled());
});

test('nearby faces move, then return to rest outside the camera frustum or beyond ten metres',t=>{
  const {root,room,scene,eye,advance}=station(t,'toast');
  const body=root.getChildMeshes().find(m=>m.name==='citizen-body');
  const rest=Float32Array.from(body.getVerticesData('position'));
  const moved=()=>body.getVerticesData('position').some((v,i)=>Math.abs(rest[i]-v)>1e-5);
  const center=room.w*.603,here=eye(center);
  const camera=new B.FreeCamera('counter-view',here,scene);
  camera.setTarget(root.position.add(new B.Vector3(0,1.58,0)));
  scene.render();
  advance(.55,here);
  assert.ok(moved());
  camera.rotation.y+=Math.PI;
  scene.render();
  advance(.55,here);
  assert.ok(!moved());
  camera.rotation.y-=Math.PI;
  scene.render();
  advance(.55,here);
  assert.ok(moved());
  advance(.55,eye(center,12));
  assert.ok(!moved()&&root.isEnabled());
});
