import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import B from 'babylonjs';
import 'babylonjs-loaders';
import {createPlayerMotion} from '../web/player-motion.js';
import {createClock} from '../web/simulation-clock.js';
import {createLookFilter} from '../web/follow-camera.js';
import {createVisit,SHOP,clockText} from '../web/experience.js';
import {createStreetRuntime, freezeStreetMaterials, limitRenderCandidates} from '../web/street-runtime.js';
import {createWalker} from '../web/walker.js';
import {createCitizens} from '../web/citizens.js';
import {aprons} from '../web/street-details.js';

const asset = name => readFile(new URL('../web/assets/' + name, import.meta.url));

test('a stationary camera reuses frozen bounds but respects visibility and projection changes',()=>{
  const engine=new B.NullEngine();
  try{
    const scene=new B.Scene(engine);
    const camera=new B.FreeCamera('eye',B.Vector3.Zero(),scene);
    const box=B.MeshBuilder.CreateBox('edge',{size:.2},scene);
    box.position.set(3,0,5);box.freezeWorldMatrix();
    camera.fov=1.15;
    limitRenderCandidates(scene);
    let calls=0;
    const original=box.isInFrustum.bind(box);
    box.isInFrustum=planes=>{calls++;return original(planes);};
    const selected=()=>{
      const {data,length}=scene.getActiveMeshCandidates();
      return data.slice(0,length).includes(box);
    };
    scene.render();
    assert(selected());
    const first=calls;
    assert(selected());
    assert.equal(calls,first);
    const quality=[];
    box.metadata={selectPlants:(_,low)=>{quality.push(low);return true;}};
    assert(selected());assert(selected());
    scene.metadata={streetQuality:'low'};
    assert(selected());assert(selected());
    scene.metadata.streetQuality='standard';
    assert(selected());
    assert.deepEqual(quality,[false,true,false]);
    box.isVisible=false;assert(!selected());
    box.isVisible=true;assert(selected());
    camera.fov=.22;
    scene.render();
    assert(!selected());
    camera.fov=1.15;
    scene.render();
    assert(selected());
    camera.rotation.y=Math.PI;
    scene.render();
    assert(!selected());
    scene.skipFrustumClipping=true;
    assert(selected());
  }finally{engine.dispose();}
});

test('static material caching excludes anything shared with an animated mesh', () => {
  const engine = new B.NullEngine();
  try {
    const scene = new B.Scene(engine);
    const fixed = new B.StandardMaterial('wall',scene);
    const shared = new B.StandardMaterial('mixed',scene);
    for (const material of [fixed,shared]) {
      const box = B.MeshBuilder.CreateBox('wall',{},scene);
      box.material = material;
      box.freezeWorldMatrix();
    }
    B.MeshBuilder.CreateBox('actor',{},scene).material = shared;
    freezeStreetMaterials(scene);
    assert(fixed.isFrozen);
    assert(!shared.isFrozen);
  } finally { engine.dispose(); }
});

test('render candidates preserve all active meshes in a full turn and hidden blockers still collide', () => {
  const engine = new B.NullEngine();
  try {
    const scene = new B.Scene(engine);
    const camera = new B.FreeCamera('eye', new B.Vector3(0,1.65,0), scene);
    const floor = B.MeshBuilder.CreateGround('floor',{width:24,height:24},scene);
    floor.freezeWorldMatrix();
    for (let i=0; i<32; i++) {
      const box = B.MeshBuilder.CreateBox('building',{size:1},scene);
      box.position.set(8*Math.cos(i*Math.PI/16), 1, 8*Math.sin(i*Math.PI/16));
      box.freezeWorldMatrix();
    }
    const wall = B.MeshBuilder.CreateBox('collider',{width:.1,height:4,depth:6},scene);
    wall.position.x = 2;
    wall.isVisible = false;
    wall.checkCollisions = true;
    wall.freezeWorldMatrix();
    const walker = createWalker(B,scene,[floor],[0,0,0]);
    const original = scene.getActiveMeshCandidates;
    limitRenderCandidates(scene);
    const filtered = scene.getActiveMeshCandidates;
    const actor = B.MeshBuilder.CreateBox('moving',{},scene);
    const active = candidates => {
      scene.getActiveMeshCandidates = candidates;
      scene.render();
      const list = scene.getActiveMeshes();
      return list.data.slice(0,list.length).map(m=>m.uniqueId);
    };
    for (let i=0;i<72;i++) {
      camera.rotation.y = Math.PI*i/36;
      actor.position.z = i%2 ? 3 : -3;
      actor.setEnabled(i%3 !== 0);
      assert.deepEqual(active(filtered),active(original));
      assert(filtered().length < scene.meshes.length);
    }
    scene.getActiveMeshCandidates = filtered;
    walker.move(4,0);
    assert(Math.abs(walker.body.position.x-1.95+walker.body.ellipsoid.x)<.01);
  } finally { engine.dispose(); }
});

test('frame processing respects pause, shop, lag and current camera heading', () => {
  const engine = new B.NullEngine();
  try {
    const scene = new B.Scene(engine);
    const camera = new B.FreeCamera('eye', new B.Vector3(0,1.65,0), scene);
    camera.inertia = 0;
    const keys = new Set(['forward','right','sprint']);
    const walker = createWalker(B,scene,[B.MeshBuilder.CreateGround('ground',{width:10,height:10},scene)],[0,0,0]);
    const times = [];
    const citizens = {blocks:()=>false, update:dt=>times.push(dt)};
    const motion = createPlayerMotion({camera, walker, citizens, keys});
    const viewMode = {mode:'screen',updateLook(){camera.cameraRotation.y = Math.PI/4;}};
    const prepare = createStreetRuntime({camera,walker,viewMode,motion,citizens,updateShops:()=>{}});
    for (const state of ['menu','shop']) {
      prepare(state,2); camera.update();
      assert.equal(walker.body.position.length(),0);
      assert.equal(camera.rotation.y,0);
    }
    prepare('play',2);
    camera.update();
    assert.deepEqual(times,[1/60,1/60,1/60]);
    assert.equal(times.reduce((a,b)=>a+b),.05);
    assert(Math.abs(walker.body.position.x)<1e-6);
    assert(Math.abs(walker.body.position.z+.3)<1e-6);
    assert.equal(camera.position.z,walker.body.position.z);
  } finally { engine.dispose(); }
});

test('walking, citizen steps and sustained mouse input agree at 15–144 Hz and with uneven frames', () => {
  const engine = new B.NullEngine();
  try {
    const frames = [15,30,60,120,144].map(hz=>Array(hz).fill(1/hz));
    frames.push(Array(10).fill([.009,.025,.066]).flat());
    for (const intervals of frames) {
      const scene = new B.Scene(engine);
      scene.useRightHandedSystem=true;
      const camera = new B.FreeCamera('eye', new B.Vector3(0,1.65,0),scene);
      camera.rotation.setAll(0); // The authored forward direction is -Z.
      const walker = createWalker(B,scene,[B.MeshBuilder.CreateGround('ground',{width:20,height:20},scene)],[0,0,0]);
      let steps=0, sampled=0;
      const citizens = {blocks:()=>false,update(dt){assert.equal(dt,1/60);steps++;}};
      const keys = new Set(['forward']);
      const motion = createPlayerMotion({camera,walker,citizens,keys});
      const look = createLookFilter(camera);
      const viewMode = {mode:'screen',resetLook:look.reset,updateLook(dt){sampled++;look.update(dt);}};
      const prepare = createStreetRuntime({camera,walker,viewMode,motion,citizens,updateShops(){}});
      let last=0;
      for (const dt of intervals) {
        prepare('play',dt); camera.update();
        if (intervals.length === 120 && steps>1) {
          assert(Math.abs(camera.position.z-last+3.8/120)<1e-7);
        }
        last=camera.position.z;
      }
      assert.equal(steps,60);
      assert.equal(sampled,intervals.length);
      assert(Math.abs(walker.body.position.z+3.8)<1e-7);
      keys.clear();
      let expectedYaw=0;
      for (const dt of intervals) {
        camera.cameraRotation.y = Math.PI*dt;
        expectedYaw += Math.PI*dt;
        prepare('play',dt); camera.update();
        assert(Math.abs(camera.rotation.y-expectedYaw)<1e-6);
      }
      prepare('play',1/60); camera.update();
      assert(Math.abs(camera.rotation.y-Math.PI)<1e-6, `${intervals.length}: ${camera.rotation.y}`);
      scene.dispose();
    }
  } finally {engine.dispose();}
});

test('developer flight moves only the camera, pauses and returns to the original walk', () => {
  const engine = new B.NullEngine();
  try {
    for (const hz of [15,60,144]) {
      const scene = new B.Scene(engine);
      scene.useRightHandedSystem = true;
      const floor = B.MeshBuilder.CreateGround('floor',{width:8,height:8},scene);
      const wall = B.MeshBuilder.CreateBox('wall',{width:8,height:40,depth:.2},scene);
      wall.position.z = -2;
      wall.isVisible = false;
      const walker = createWalker(B,scene,[floor,wall],[0,0,0]);
      const camera = new B.FreeCamera('eye',walker.eye(),scene);
      camera.rotation.set(.1,0,0);
      const keys = new Set();
      const citizens = {blocks:()=>false,update(){}};
      const motion = createPlayerMotion({camera,walker,keys,citizens,onTour(){}});
      let ticks = 0, visibleFrom;
      const frame = createStreetRuntime({camera,walker,motion,citizens,viewMode:{mode:'cursor'},
        updateShops(){},clock:{tick(){ticks++;}},
        neighborhood:{updateVisibility(p){visibleFrom=p;}}});
      function advance(state='play',dt=1/hz) { frame(state,dt); camera.update(); }
      assert.equal(motion.flying,false);
      motion.start({points:[[0,0,-1]]});
      motion.setFlying(true);
      assert(!motion.touring);
      advance('play',0);
      const start = camera.position.clone();
      assert(start.y > walker.eye().y);
      assert.equal(motion.viewPosition,camera.position);
      keys.add('forward');
      motion.pressJump();
      for (let i=0;i<hz;i++) advance();
      assert.equal(visibleFrom,camera.position);
      assert(camera.position.z < -8);
      assert(Math.abs(B.Vector3.Distance(start,camera.position)-11.8)<1e-5); // one interpolated tick behind
      assert(!walker.airborne);
      assert.equal(walker.body.position.length(),0);
      assert.equal(ticks,0);
      const paused = camera.position.clone();
      advance('menu',5);
      assert(camera.position.equals(paused));
      motion.clearInput();
      keys.add('KeyQ'); keys.add('ShiftLeft');
      for (let i=0;i<hz;i++) advance();
      assert.equal(camera.position.y,.5);
      assert.equal(camera.position.z,paused.z);
      keys.delete('KeyQ'); keys.add('Space');
      camera.rotation.y = 1;
      motion.setFlying(false);
      advance('play',0);
      assert.equal(keys.size,0);
      assert.equal(motion.viewPosition,walker.body.position);
      assert(camera.position.equals(walker.eye()));
      assert.equal(camera.rotation.y,0);
      assert.equal(camera.rotation.x,.1);
      keys.add('forward');
      motion.pressJump();
      for (let i=0;i<hz;i++) advance();
      assert(Math.abs(walker.body.position.z+1.9-walker.body.ellipsoid.z)<.02);
      assert(walker.airborne);
      assert.equal(ticks,60);
      scene.dispose();
    }
  } finally {engine.dispose();}
});

test('a running jump pauses, ignores midair input and lands once at different frame rates', () => {
  const engine = new B.NullEngine();
  try {
    for (const hz of [15,60,144]) {
      const scene = new B.Scene(engine);
      scene.useRightHandedSystem = true;
      const floor = B.MeshBuilder.CreateGround('floor',{width:20,height:20},scene);
      const walker = createWalker(B,scene,[floor],[0,0,0]);
      const camera = new B.FreeCamera('eye',walker.eye(),scene);
      camera.rotation.setAll(0); // Face -Z in the right-handed scene.
      const citizens = {blocks:()=>false,update(){}};
      const keys = new Set(['forward','sprint']);
      const motion = createPlayerMotion({camera,walker,citizens,keys});
      const frame = createStreetRuntime({camera,walker,motion,citizens,viewMode:{mode:'cursor'},updateShops(){}});
      function advance(state,dt) { frame(state,dt); camera.update(); }
      motion.pressJump();
      keys.delete('Space'); // A short tap before the first simulation tick.
      for (let i=0; i<hz/3; i++) advance('play',1/hz);
      const peak = walker.body.position.clone();
      assert(peak.y > 1.19 && peak.y < 1.22);
      assert(camera.position.y > 2.83);
      assert(!walker.jump());
      advance('menu',10);
      assert(walker.body.position.equals(peak));
      for (let i=0; i<2*hz/3; i++) advance('play',1/hz);
      assert.equal(walker.airborne,false);
      assert.equal(walker.body.position.y,0);
      assert(Math.abs(walker.body.position.z+6)<1e-6);
      assert(Math.abs(camera.position.y-1.65)<.001);
      keys.clear();
      assert(walker.jump());
      advance('play',.05);
      assert(walker.body.position.y>0);
      walker.place([1,0,2]);
      advance('play',.05);
      assert(!walker.airborne);
      assert.deepEqual(walker.body.position.asArray(),[1,0,2]);
      scene.dispose();
    }
  } finally {engine.dispose();}
});

test('held Space repeats only on landing, release ends the chain and clearing input cancels a tap', () => {
  const engine = new B.NullEngine();
  try {
    const scene = new B.Scene(engine);
    const floor = B.MeshBuilder.CreateGround('floor',{width:30,height:30},scene);
    const walker = createWalker(B,scene,[floor],[0,0,0]);
    const camera = new B.FreeCamera('eye',walker.eye(),scene);
    const keys = new Set(['forward']);
    const motion = createPlayerMotion({camera,walker,keys,citizens:{blocks:()=>false}});
    const foot = walker.body.position;
    const tick = () => motion.update(1/60);
    motion.pressJump();
    const landings = [];
    let peak = 0;
    for (let i=1;i<=90;i++) {
      tick();
      peak = Math.max(peak,foot.y);
      if (!walker.airborne) {
        assert.equal(foot.y,0);
        assert(Math.abs(peak-1.215)<.001);
        peak = 0;
        landings.push(i);
      }
    }
    assert.deepEqual(landings,[36,72]);
    assert(walker.airborne);
    keys.delete('Space');
    keys.delete('forward');
    const z = foot.z;
    tick();
    assert(foot.z < z && foot.z > z - 3.8/60);
    for (let i=0;i<60;i++) tick();
    assert(!walker.airborne);
    assert.equal(foot.y,0);
    const landed = foot.clone();
    motion.pressJump();
    motion.clearInput();
    tick();
    assert(foot.equals(landed));
  } finally {engine.dispose();}
});

test('jump respects a low ceiling, hidden wall, changing pavement height and unsupported edge', () => {
  const engine = new B.NullEngine();
  try {
    const scene = new B.Scene(engine);
    const floor = B.MeshBuilder.CreateGround('floor',{width:12,height:12},scene);
    const roof = B.MeshBuilder.CreateBox('roof',{width:2,height:.1,depth:2},scene);
    roof.position.y = 2.2;
    const wall = B.MeshBuilder.CreateBox('wall',{width:.1,height:4,depth:10},scene);
    wall.position.x = 3;
    wall.isVisible = false;
    const curb = B.MeshBuilder.CreateBox('curb',{width:3,height:.24,depth:2},scene);
    curb.position.set(0,.12,3);
    const surfaces = [floor,roof,wall,curb];
    for (const mesh of surfaces) mesh.freezeWorldMatrix();
    const walker = createWalker(B,scene,surfaces,[0,0,0]);
    function leap(x,z,dx,dz) {
      walker.place([x,0,z]);
      assert(walker.jump());
      let peak = 0;
      for(let i=0;i<50;i++) {
        walker.move(dx,dz);
        walker.updateJump(1/60);
        peak = Math.max(peak,walker.body.position.y);
      }
      assert(!walker.airborne);
      return peak;
    }
    assert(leap(0,0,0,0) < .24);
    assert(leap(1.6,0,.08,0) > 1.2);
    assert(Math.abs(walker.body.position.x-2.95+walker.body.ellipsoid.x)<.02);
    leap(0,1.5,0,.03);
    assert(Math.abs(walker.body.position.y-.24)<1e-5);
    leap(-4,0,-.1,0);
    assert(walker.body.position.x >= -6+.7*walker.body.ellipsoid.x && walker.body.position.x < -6+.7*walker.body.ellipsoid.x+.1);
    assert.equal(walker.body.position.y,0);
  } finally {engine.dispose();}
});

test('one clock counts play ticks and purchases once, discarding pauses and stale frames', () => {
  const engine = new B.NullEngine();
  try {
    const scene=new B.Scene(engine);
    const camera=new B.FreeCamera('eye',B.Vector3.Zero(),scene);
    const clock=createClock(), visit=createVisit(clock);
    let ticks=0;
    const prepare=createStreetRuntime({camera,clock,walker:{body:{position:B.Vector3.Zero()}},
      viewMode:{mode:'cursor'},motion:{update(){ticks++;}},citizens:{update(){}},updateShops(){}});
    function frame(state,dt) {
      prepare(state,dt);
      camera.update();
      camera.update(); // Another camera check cannot consume this frame twice.
    }
    frame('title',.1);
    frame('play',1/120);
    frame('menu',120);
    frame('play',1/120);
    assert.equal(ticks,0);
    for (const dt of [0,NaN,-1,Infinity]) frame('play',dt);
    for (let i=0;i<899;i++) frame('play',1/15);
    assert.equal(ticks,3596);
    assert.equal(clockText(clock.minutes),'09:00');
    const [x,y,z]=SHOP.approach;
    assert(visit.enter({x,y,z}));
    for(let i=0;i<60;i++) frame('shop',1/15);
    assert(visit.buy('toast'));
    assert(!visit.buy('toast'));
    assert.equal(visit.state.minutes,545);
    assert(visit.leave());
    frame('play',0);
    frame('play',1/15);
    assert.equal(ticks,3600);
    assert.equal(clockText(clock.minutes),'09:06');
    assert.equal(visit.state.minutes,clock.minutes);
    clock.advanceMinutes(15*60);
    assert.equal(clockText(clock.minutes),'00:06');
    assert.throws(()=>clock.advanceMinutes(-1), RangeError);
  } finally {engine.dispose();}
});

test('authored walk reaches the rear door on the landmark GLB with pedestrians and bounded turns', async () => {
  const engine = new B.NullEngine();
  try {
    const scene = new B.Scene(engine);
    scene.useRightHandedSystem = true;
    const route = JSON.parse(await asset('walk.json'));
    const result = await B.SceneLoader.ImportMeshAsync('','',new Uint8Array(await asset('shinyeong.glb')),scene,undefined,'.glb');
    const surfaces = result.meshes.filter(m=>m.getTotalVertices()>0);
    for (const mesh of surfaces) mesh.freezeWorldMatrix();
    const ground = [...surfaces,aprons(B,scene,surfaces)];
    const walker = createWalker(B,scene,ground,route.waypoints[0].position_m);
    const camera = new B.FreeCamera('eye',walker.eye(),scene);
    camera.setTarget(B.Vector3.FromArray(route.door_targets_m.front));
    const citizens = createCitizens(B,scene,ground);
    let outcome;
    const motion = createPlayerMotion({camera,walker,citizens,route,keys:new Set(),
      onTour(active,message){if (!active) outcome = message;}});
    const spawn = walker.body.position.clone();
    assert(walker.jump());
    for (let i=0;i<20;i++) motion.update(1/60);
    assert(walker.body.position.y > spawn.y + 1.19);
    for (let i=0;i<30;i++) motion.update(1/60);
    assert(walker.body.position.equals(spawn));
    motion.start();
    for (let i=0; motion.touring && i<3000; i++) {
      citizens.update(1/60,walker.body.position,true);
      const previous = camera.rotation.y;
      motion.update(1/60);
      assert(Math.abs(camera.rotation.y-previous) <= 5/60 + 1e-7);
    }
    assert.match(outcome ?? '', /뒷문 앞 도착/);
    const last = B.Vector3.FromArray(route.waypoints.at(-1).position_m);
    assert(B.Vector3.Distance(last,walker.body.position) < .13);
  } finally { engine.dispose(); }
});
