import { createWalker } from './walker.js';

const canvas = document.querySelector('#world');
const loading = document.querySelector('#loading');
const welcome = document.querySelector('#welcome');
const status = document.querySelector('#route-status');
const diagnostics = document.querySelector('#diagnostics');
const startButton = document.querySelector('#start');
const tourButton = document.querySelector('#tour');
const keys = new Set();
let engine, scene, camera, walker, route, ready = false, tourIndex = null, blockedTime = 0, walked = 0;
const keyNames = { KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
const B = window.BABYLON;

function stopTour(message) {
  tourIndex = null; blockedTime = 0;
  tourButton.textContent = '동선 따라 걷기';
  if (message) status.textContent = message;
}
function openWalk() {
  welcome.hidden = true;
  canvas.focus();
}
function place(id) {
  const stop = route.waypoints.find(p => p.id === id);
  walker.place(stop.position_m);
  camera.position.copyFrom(walker.eye());
  camera.cameraDirection.setAll(0); camera.cameraRotation.setAll(0);
  camera.setTarget(B.Vector3.FromArray(route.door_targets_m[id === 'rear_door_view' ? 'rear' : 'front']));
}
function clearInput() { keys.clear(); }
window.addEventListener('blur', () => { clearInput(); stopTour('산책 일시정지'); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { clearInput(); stopTour('산책 일시정지'); } });
window.addEventListener('keydown', event => {
  if (!ready || !welcome.hidden || /^(SELECT|INPUT|TEXTAREA|BUTTON)$/.test(document.activeElement?.tagName)) return;
  const move = keyNames[event.code];
  if (move) { event.preventDefault(); stopTour(); keys.add(move); }
});
window.addEventListener('keyup', event => { keys.delete(keyNames[event.code]); });
document.querySelectorAll('[data-move]').forEach(button => {
  button.addEventListener('pointerdown', event => {
    if (!ready || !welcome.hidden) return;
    event.preventDefault(); button.setPointerCapture(event.pointerId); stopTour(); keys.add(button.dataset.move);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, () => keys.delete(button.dataset.move));
});
startButton.addEventListener('click', openWalk);
document.querySelector('#help').addEventListener('click', () => {
  clearInput(); stopTour(); document.exitPointerLock?.(); welcome.hidden = false;
  startButton.textContent = ready ? '산책 계속하기' : '산책 시작';
});
document.querySelectorAll('[data-stop]').forEach(button => button.addEventListener('click', () => {
  clearInput(); stopTour(button.textContent); place(button.dataset.stop); openWalk();
}));
tourButton.addEventListener('click', () => {
  if (tourIndex !== null) { stopTour('동선 따라 걷기를 멈췄습니다.'); return; }
  clearInput(); place('opposite_sidewalk'); openWalk(); tourIndex = 1; walked = 0; blockedTime = 0;
  tourButton.textContent = '따라 걷기 멈추기';
});
canvas.addEventListener('dblclick', async () => {
  if (!ready || !welcome.hidden) return;
  try { await canvas.requestPointerLock?.(); } catch { status.textContent = '화면을 누른 채 드래그하면 둘러볼 수 있습니다.'; }
});
canvas.addEventListener('pointerdown', () => { if (ready && welcome.hidden) canvas.focus(); });
document.querySelector('#quality').addEventListener('change', event => {
  if (engine) { engine.setHardwareScalingLevel(event.target.value === 'low' ? 1.5 : 1); engine.resize(); }
});
window.addEventListener('resize', () => engine?.resize());
canvas.addEventListener('webglcontextlost', () => {
  ready = false; clearInput(); stopTour(); welcome.hidden = false; startButton.disabled = true;
  loading.textContent = '그래픽 연결이 끊겼습니다. 페이지를 새로고침해 주세요.';
});

async function boot() {
  if (!B || !B.Engine.isSupported) throw new Error('WebGL을 사용할 수 없습니다. 그래픽 가속을 지원하는 브라우저에서 다시 열어주세요.');
  engine = new B.Engine(canvas, true, { stencil: false, preserveDrawingBuffer: false }, false);
  engine.setHardwareScalingLevel(1.5);
  scene = new B.Scene(engine);
  scene.useRightHandedSystem = true;
  scene.clearColor = new B.Color4(.79, .87, .85, 1);
  scene.fogMode = B.Scene.FOGMODE_LINEAR; scene.fogStart = 75; scene.fogEnd = 145;
  scene.fogColor = new B.Color3(.79, .87, .85);
  const sky = new B.HemisphericLight('daylight', new B.Vector3(0, 1, 0), scene);
  sky.intensity = 1.25; sky.groundColor = new B.Color3(.48, .53, .44);
  const sun = new B.DirectionalLight('sun', new B.Vector3(.7, -1.8, -.5), scene);
  sun.intensity = 1.8;
  camera = new B.UniversalCamera('first-person', new B.Vector3(-38.5, 1.77, -2.4), scene);
  camera.minZ = .08; camera.maxZ = 200; camera.fov = 1.15;
  camera.inputs.clear(); camera.inputs.addMouse(); camera.attachControl(canvas, true);
  camera.angularSensibility = 2300; camera.inertia = 0;
  scene.activeCamera = camera;
  const response = await fetch('./assets/walk.json');
  if (!response.ok) throw new Error('동선 자료를 불러오지 못했습니다.');
  route = await response.json();
  if (route.coordinate_system !== 'GLTF_METERS_X_EAST_Y_UP_Z_SOUTH_RIGHT_HANDED') throw new Error('동선의 좌표계가 맞지 않습니다.');
  const result = await B.SceneLoader.ImportMeshAsync('', './assets/', 'shinyeong.glb', scene);
  const surfaces = result.meshes.filter(mesh => mesh.getTotalVertices() > 0);
  for (const mesh of surfaces) { mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix(); }
  walker = createWalker(B, scene, surfaces, route.waypoints[0].position_m, { eyeHeight: route.eye_height_m });
  place('opposite_sidewalk');
  ready = true;
  document.querySelectorAll('button[disabled]').forEach(button => { button.disabled = false; });
  loading.textContent = '준비되었습니다. 설치 없이 브라우저에서 산책하세요.';
  let lastLabel = 0;
  engine.runRenderLoop(() => {
    const dt = Math.min(engine.getDeltaTime() / 1000, .05);
    if (ready && welcome.hidden && !document.hidden) {
      let dx = 0, dz = 0;
      if (tourIndex !== null) {
        const target = B.Vector3.FromArray(route.waypoints[tourIndex].position_m);
        const delta = target.subtract(walker.body.position); delta.y = 0;
        const distance = delta.length();
        if (distance < .12) {
          tourIndex++;
          if (tourIndex >= route.waypoints.length) {
            camera.setTarget(B.Vector3.FromArray(route.door_targets_m.rear));
            stopTour(`뒷문 앞 도착 · 실제 이동 ${walked.toFixed(1)}m`);
          }
        } else {
          const movement = delta.scale(Math.min(3 * dt, distance) / distance);
          dx = movement.x; dz = movement.z;
          camera.setTarget(new B.Vector3(target.x, walker.eye().y, target.z));
          status.textContent = `동선 ${tourIndex}/${route.waypoints.length - 1} · ${walked.toFixed(1)}m`;
        }
      } else {
        const forward = camera.getForwardRay().direction; forward.y = 0; forward.normalize();
        const right = new B.Vector3(-forward.z, 0, forward.x);
        const f = Number(keys.has('forward')) - Number(keys.has('back'));
        const s = Number(keys.has('right')) - Number(keys.has('left'));
        const length = Math.hypot(f, s) || 1;
        dx = (forward.x * f + right.x * s) * 3 * dt / length;
        dz = (forward.z * f + right.z * s) * 3 * dt / length;
      }
      const travelled = walker.move(dx, dz); walked += travelled;
      if (tourIndex !== null && Math.hypot(dx, dz) > .001) {
        blockedTime = travelled < .001 ? blockedTime + dt : 0;
        if (blockedTime > 2) stopTour('앞에 장애물이 있어 멈췄습니다. 직접 이동하거나 산책 지점을 선택해 주세요.');
      }
      camera.position.copyFrom(walker.eye());
    }
    scene.render();
    if (performance.now() - lastLabel > 500) {
      const p = walker.body.position;
      diagnostics.textContent = `WebGL · ${Math.round(engine.getFps())} FPS · 발 위치 ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}m · ${surfaces.length}개 메시`;
      lastLabel = performance.now();
    }
  });
}

boot().catch(error => {
  console.error(error); loading.textContent = `불러오기 실패: ${error.message}`;
  welcome.hidden = false; startButton.disabled = true;
});
