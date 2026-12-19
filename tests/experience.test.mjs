import test from 'node:test';
import assert from 'node:assert/strict';
import B from 'babylonjs';
import { SHOP, createVisit, canEnterShop } from '../web/experience.js';
import { createCitizens } from '../web/citizens.js';
const front = { x: SHOP.approach[0], y: SHOP.approach[1], z: SHOP.approach[2] };
test('shop cannot be entered remotely, from upstairs, behind wall, or while already open', () => {
  const visit = createVisit();
  for (const p of [{x:-38,y:.12,z:-7.55},{...front,y:4},{x:-18,y:.12,z:-7.55}]) {
    assert.equal(canEnterShop(p), false); assert.equal(visit.enter(p), false);
  }
  assert.equal(visit.buy('toast'), false);
  assert.equal(visit.enter(front), true); assert.equal(visit.enter(front), false);
});
test('purchase changes time, money and inventory once; return and insufficient funds remain valid', () => {
  const visit = createVisit();
  visit.enter(front); assert.equal(visit.buy('unknown'), false);
  assert.equal(visit.buy('toast'), true); assert.equal(visit.buy('toast'), false);
  assert.equal(visit.state.money, 6500); assert.equal(visit.state.minutes, 545);
  assert.deepEqual(visit.state.inventory, ['따뜻한 토스트']);
  const snapshot = visit.state; snapshot.inventory.push('tamper'); assert.equal(visit.state.inventory.length, 1);
  assert.equal(visit.leave(), true); assert.equal(visit.leave(), false);
  visit.enter(front); assert.equal(visit.buy('set'), true); visit.leave(); visit.enter(front);
  const before = visit.state; assert.equal(visit.buy('toast'), false); assert.deepEqual(visit.state, before);
  assert.equal(visit.state.money, 1500); assert.equal(visit.state.minutes, 552);
});
test('three citizens stay grounded, animate, turn around and yield to player with bounded mesh cost', () => {
  const engine = new B.NullEngine();
  try {
    const scene = new B.Scene(engine); scene.useRightHandedSystem = true;
    const ground = B.MeshBuilder.CreateGround('sidewalk', {width:6,height:24},scene);
    ground.position.set(-23,.12,0); ground.computeWorldMatrix(true);
    const crowd = createCitizens(B,scene,[ground]);
    assert.equal(crowd.citizens.length,3);
    assert(scene.meshes.filter(m=>m.isVisible).length <= 25);
    const first = crowd.citizens[0], start = first.walker.body.position.clone();
    const bounds=first.root.getChildMeshes().filter(m=>m.name!=='citizen-shadow').map(m=>{
      m.computeWorldMatrix(true);
      return m.getBoundingInfo().boundingBox;
    });
    const span=axis=>Math.max(...bounds.map(b=>b.maximumWorld[axis]))-Math.min(...bounds.map(b=>b.minimumWorld[axis]));
    assert(Math.abs(span('y')-1.784)<.005);
    assert(Math.abs(span('x')-.596)<.005);
    assert.equal(first.walker.body.ellipsoid.x,.23);
    for(let i=0;i<120;i++) crowd.update(1/60,{x:start.x,z:start.z+.5});
    assert(first.walker.body.position.equalsWithEpsilon(start,.01));
    assert.equal(crowd.blocks({x:start.x,y:.12,z:start.z-1},0,.6),true);
    // Reproduce the front-door crossing where both walkers previously waited forever.
    assert(!crowd.blocks({x:start.x-.49,z:start.z+.45},.1,0));
    const player={x:start.x-.49,z:start.z+.30};
    assert(crowd.blocks(player,.1,0));
    for(let i=0;i<60;i++)crowd.update(1/60,player,true);
    assert(!crowd.blocks(player,.1,0));
    assert(first.walker.body.position.z<start.z);
    for(let i=0;i<3600;i++) crowd.update(1/60,{x:-40,z:0});
    for(const c of crowd.citizens) {
      const pos=c.walker.body.position;
      assert(c.walked>20, 'citizen must actually travel and reverse');
      assert(Math.abs(pos.y-.12)<.005); assert(Math.abs(pos.x-c.x)<.01);
      assert(pos.z>=c.minZ-.1 && pos.z<=c.maxZ+.1);
    }
  } finally { engine.dispose(); }
});
