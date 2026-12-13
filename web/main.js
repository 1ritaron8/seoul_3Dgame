import { createViewMode } from './view-mode.js';
import { createNeighborhood, loadNeighborhoodData } from './neighborhood.js';
import { followWalker } from './follow-camera.js';
import { createRadar } from './hud.js';
import { inRearParking } from './rear-parking.js';
import { loadGreenery } from './street-green.js';
import { addStreetDetails } from './street-details.js';
import { createCitizens, loadResident } from './citizens.js';
import { SHOP, createVisit, canEnterShop, clockText } from './experience.js';
import { createWalker } from './walker.js';
import { attachBenchmark } from './benchmark.js';
import { createMiniatureLight, finishMiniature, createRenderPipeline } from './miniature.js';

const canvas = document.querySelector('#world');
const loading = document.querySelector('#loading');
const welcome = document.querySelector('#welcome');
const status = document.querySelector('#route-status');
const diagnostics = document.querySelector('#diagnostics');
const startButton = document.querySelector('#start');
const tourButton = document.querySelector('#tour');
const keys = new Set();
let viewMode, neighborhood;
let engine, scene, camera, walker, route, citizens, radar, rendering, ready = false, tourIndex = null, blockedTime = 0, walked = 0;
const keyNames = { KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
const B = window.BABYLON;
const pauseMenu = document.querySelector('#pause-menu');
let uiState = 'title';
function setUI(state) { uiState = state; document.body.dataset.state = state; viewMode?.setEnabled(state === 'play'); window.dispatchEvent(new Event('guil-mode-change')); }
function pauseWalk() {
  if (!ready || uiState !== 'play') return;
  setUI('menu'); clearInput(); camera.detachControl();
  camera.cameraDirection.setAll(0); camera.cameraRotation.setAll(0);
  document.exitPointerLock?.(); pauseMenu.showModal(); document.querySelector('#resume').focus();
}
function resumeWalk() {
  if (pauseMenu.open) pauseMenu.close();
  setUI('play'); clearInput(); canvas.focus();
}
pauseMenu.addEventListener('cancel', event => { event.preventDefault(); resumeWalk(); });
document.querySelector('#resume').addEventListener('click', resumeWalk);
document.querySelector('#map-button').addEventListener('click', pauseWalk);
document.querySelector('#measure').addEventListener('click', resumeWalk);
document.querySelector('#view-mode').addEventListener('click', () => {
  if (uiState !== 'play') return;
  clearInput(); viewMode.toggle(); canvas.focus();
});

const visit = createVisit();
const shopDialog = document.querySelector('#shop-dialog');
const interact = document.querySelector('#interact');
const toast = document.querySelector('#visit-toast');
let toastUntil = 0;
function updateVisitUI() {
  const state = visit.state;
  const balance = `${clockText(state.minutes)} · 체험 지갑 ${state.money.toLocaleString('ko-KR')}원`;
  document.querySelector('#game-clock').textContent = clockText(state.minutes);
  document.querySelector('#game-money').textContent = `₩${state.money.toLocaleString('ko-KR')}`;
  document.querySelector('#inventory-count').textContent = state.inventory.length ? `소지품 ${state.inventory.length}개` : '';
  document.querySelector('#objective').textContent = state.inventory.length ? '모퉁이를 지나 뒷문까지 산책하기' : '토스트 가게 들르기';
  document.querySelector('#shop-wallet').textContent = balance;
  document.querySelector('#shop-menu').hidden = !!state.receipt;
  document.querySelector('#receipt').hidden = !state.receipt;
  document.querySelectorAll('[data-product]').forEach(button => {
    const item = SHOP.menu.find(item => item.id === button.dataset.product);
    button.disabled = state.money < item.price || !!state.receipt;
  });
  if (state.receipt) document.querySelector('#receipt-detail').textContent = `${state.receipt.name} · ${state.receipt.price.toLocaleString('ko-KR')}원 사용 · ${state.receipt.minutes}분 경과`;
}
function enterShop() {
  if (!ready || uiState !== 'play' || !visit.enter(walker.body.position)) return;
  setUI('shop'); clearInput(); stopTour(); document.exitPointerLock?.();
  camera.detachControl(); camera.cameraDirection.setAll(0); camera.cameraRotation.setAll(0);
  interact.hidden = true; toast.hidden = true; updateVisitUI(); shopDialog.showModal();
  document.querySelector('[data-product]:not(:disabled)')?.focus();
}
function leaveShop() {
  if (!visit.leave()) return;
  shopDialog.close(); resumeWalk();
  const state = visit.state;
  toast.textContent = state.receipt ? `주문한 메뉴를 소지품에 담았습니다. 모퉁이를 지나 뒷문까지 산책해 보세요.` : '같은 출입구 앞으로 돌아왔습니다.';
  toast.hidden = false; toastUntil = performance.now() + 6500;
  updateVisitUI();
}
interact.addEventListener('click', enterShop);
document.querySelector('#leave-shop').addEventListener('click', leaveShop);
document.querySelector('#return-street').addEventListener('click', leaveShop);
shopDialog.addEventListener('cancel', event => { event.preventDefault(); leaveShop(); });
document.querySelectorAll('[data-product]').forEach(button => button.addEventListener('click', () => {
  if (visit.buy(button.dataset.product)) { updateVisitUI(); document.querySelector('#return-street').focus(); }
}));
document.querySelector('#shop-stop').addEventListener('click', () => {
  if (!ready || visit.state.mode !== 'street') return;
  clearInput(); stopTour('토스트 가게 앞 · E로 가게 이용'); walker.place(SHOP.approach);
  camera.position.copyFrom(walker.eye()); camera.cameraDirection.setAll(0); camera.cameraRotation.setAll(0);
  camera.setTarget(new B.Vector3(SHOP.entrance[0], 1.65, SHOP.entrance[2])); openWalk();
});

function stopTour(message) {
  tourIndex = null; blockedTime = 0;
  tourButton.textContent = '동선 따라 걷기';
  if (message) status.textContent = message;
}
function openWalk() {
  welcome.hidden = true; welcome.inert = true;
  resumeWalk();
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
  if (!ready || event.repeat && ['Escape','KeyM'].includes(event.code)) return;
  if (event.code === 'KeyM' && uiState === 'menu') { event.preventDefault(); resumeWalk(); return; }
  if (uiState === 'play' && event.code === 'Escape' && (viewMode.mode === 'screen' || viewMode.justReleased)) { event.preventDefault(); clearInput(); viewMode.cursor(); return; }
  if (uiState === 'play' && event.code === 'KeyC' && !event.repeat) { event.preventDefault(); clearInput(); viewMode.toggle(); canvas.focus(); return; }
  if (uiState === 'play' && ['Escape','KeyM'].includes(event.code)) { event.preventDefault(); pauseWalk(); return; }
  if (uiState !== 'play' || /^(SELECT|INPUT|TEXTAREA|BUTTON)$/.test(document.activeElement?.tagName)) return;
  if (event.code === 'KeyE' && !event.repeat) { event.preventDefault(); enterShop(); return; }
  if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') { keys.add(event.code); return; }
  const move = keyNames[event.code];
  if (move) { event.preventDefault(); stopTour(); keys.add(move); }
});
window.addEventListener('keyup', event => { keys.delete(keyNames[event.code]); keys.delete(event.code); });
document.querySelectorAll('[data-move]').forEach(button => {
  button.addEventListener('pointerdown', event => {
    if (!ready || uiState !== 'play') return;
    event.preventDefault(); button.setPointerCapture(event.pointerId); stopTour(); keys.add(button.dataset.move);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, () => keys.delete(button.dataset.move));
});
startButton.addEventListener('click', () => { place('opposite_sidewalk'); camera.setTarget(new B.Vector3(-18.8, 5.85, -2.4)); openWalk(); viewMode.screen(); });
document.querySelector('#help').addEventListener('click', pauseWalk);

document.querySelectorAll('[data-stop]').forEach(button => button.addEventListener('click', () => {
  clearInput(); stopTour(button.textContent); place(button.dataset.stop); openWalk();
}));
tourButton.addEventListener('click', () => {
  if (tourIndex !== null) { stopTour('동선 따라 걷기를 멈췄습니다.'); return; }
  clearInput(); place('opposite_sidewalk'); openWalk(); tourIndex = 1; walked = 0; blockedTime = 0;
  tourButton.textContent = '따라 걷기 멈추기';
});
canvas.addEventListener('dblclick', () => { if (ready && uiState === 'play') { clearInput(); viewMode.screen(); } });
canvas.addEventListener('pointerdown', () => { if (ready && uiState === 'play') canvas.focus(); });
document.querySelector('#quality').addEventListener('change', event => {
  rendering?.quality(event.target.value);
});
window.addEventListener('resize', () => rendering?.quality(document.querySelector('#quality').value));
canvas.addEventListener('webglcontextlost', () => {
  ready = false; clearInput(); stopTour(); if (pauseMenu.open) pauseMenu.close(); if (shopDialog.open) shopDialog.close(); setUI('title'); welcome.hidden = false; startButton.disabled = true;
  loading.textContent = '그래픽 연결이 끊겼습니다. 페이지를 새로고침해 주세요.';
});

async function boot() {
  if (!B || !B.Engine.isSupported) throw new Error('WebGL을 사용할 수 없습니다. 그래픽 가속을 지원하는 브라우저에서 다시 열어주세요.');
  engine = new B.Engine(canvas, false, { alpha: false, stencil: false, preserveDrawingBuffer: false }, true);

  scene = new B.Scene(engine);
  scene.useRightHandedSystem = true;
  // Proximity drives interactions. Rotating the view needs no mesh hit test.
  scene.skipPointerMovePicking = true;
  const sun = createMiniatureLight(B, scene);
  camera = new B.UniversalCamera('first-person', new B.Vector3(-38.5, 1.77, -2.4), scene);
  camera.minZ = .08; camera.maxZ = 600; camera.fov = 1.15;
  camera.inputs.clear(); camera.inputs.addMouse();
  camera.angularSensibility = 2300; camera.inertia = 0;
  viewMode = createViewMode({canvas, camera, dragOnly:window.matchMedia('(pointer:coarse)').matches,
    onChange({mode,locked}) {
      document.body.dataset.viewMode = mode; document.body.dataset.mouseLocked = String(locked);
      const button = document.querySelector('#view-mode');
      button.innerHTML = `<kbd>C</kbd> ${mode === 'screen' ? '화면 모드' : '커서 모드'}`;
      button.setAttribute('aria-pressed',String(mode === 'screen'));
      button.title = mode === 'screen' ? '마우스로 둘러보기 · C/ESC로 커서 해제' : '커서로 UI 선택 · C로 화면 조작';
    },
    onError(message) { toast.textContent=message;toast.hidden=false;toastUntil=performance.now()+5000; }
  });
  scene.activeCamera = camera;
  rendering = createRenderPipeline(B, scene, engine, camera);
  attachBenchmark(B, scene, engine);
  const response = await fetch('./assets/walk.json');
  if (!response.ok) throw new Error('동선 자료를 불러오지 못했습니다.');
  route = await response.json();
  if (route.coordinate_system !== 'GLTF_METERS_X_EAST_Y_UP_Z_SOUTH_RIGHT_HANDED') throw new Error('동선의 좌표계가 맞지 않습니다.');
  const [mapData,result,resident,plants] = await Promise.all([
    loadNeighborhoodData(),
    B.SceneLoader.ImportMeshAsync('', './assets/', 'shinyeong.glb', scene),
    loadResident(B,scene).catch(error => {
      console.warn('주민 모델을 불러오지 못해 기본 보행자를 사용합니다.', error);
      return null;
    }),
    loadGreenery(B,scene).catch(error => {
      console.warn('가로수와 화단 모델을 불러오지 못했습니다.', error);
      return null;
    })
  ]);
  const surfaces = result.meshes.filter(mesh => mesh.getTotalVertices() > 0);
  neighborhood = mapData ? createNeighborhood(B, scene, mapData) : null;
  const counts = mapData?.report.counts;
  const mapLabel = counts ? `지도 ${counts.apartment + counts.building + counts.commercial}개 건물` : '신영상가 구간';
  const destinations = document.querySelector('#neighborhood-stops');
  if (!mapData) {
    destinations.hidden = true;
    document.querySelector('.reference-note').textContent = '신영상가 산책 구간 · 맞은편 보도부터 뒷문까지';
  }
  const shadows = finishMiniature(B, scene, sun, surfaces);
  const {apron} = addStreetDetails(B, scene, surfaces, shadows, mapData ?? {features:[]}, plants);
  const walking = apron ? [...surfaces, apron] : surfaces;
  const movementSurfaces = neighborhood ? [...walking, ...neighborhood.collision] : walking;
  walker = createWalker(B, scene, movementSurfaces, route.waypoints[0].position_m, { eyeHeight: route.eye_height_m });
  citizens = createCitizens(B, scene, walking, resident);
  radar = createRadar(B, surfaces, mapData);
  for (const node of mapData?.nodes ?? []) {
    const button = document.createElement('button'); button.textContent = node.name;
    button.addEventListener('click', () => {
      clearInput(); stopTour(`${node.name} · 기본 외형 지도`); walker.place(node.position);
      camera.position.copyFrom(walker.eye()); camera.cameraDirection.setAll(0);camera.cameraRotation.setAll(0);
      if (node.lookAt) camera.setTarget(B.Vector3.FromArray(node.lookAt));
      else camera.rotation.set(.12,0,0);
      openWalk();
    });
    destinations.append(button);
  }
  place('opposite_sidewalk');
  // Title composition only; the walker's actual spawn and eye height are unchanged.
  camera.position.set(-36.8, 2.05, 18.5);
  camera.setTarget(new B.Vector3(-19, 6.8, -4));
  await scene.whenReadyAsync();
  scene.render();
  ready = true;
  document.querySelectorAll('button[disabled]').forEach(button => { button.disabled = false; });
  loading.textContent = '';
  updateVisitUI();
  const areaName=document.querySelector('#area-name');
  const toward=new B.Vector3();
  let dt = 0;
  function stepPlayer() {
    let dx = 0, dz = 0;
    if (tourIndex !== null) {
      const target = B.Vector3.FromArray(route.waypoints[tourIndex].position_m);
      const delta = target.subtract(walker.body.position); delta.y = 0;
      const distance = delta.length();
      if (distance < .12) {
        tourIndex++;
        if (tourIndex >= route.waypoints.length) {
          camera.position.copyFrom(walker.eye());
          camera.setTarget(B.Vector3.FromArray(route.door_targets_m.rear));
          stopTour(`뒷문 앞 도착 · 실제 이동 ${walked.toFixed(1)}m`);
        }
      } else {
        const movement = delta.scale(Math.min(3 * dt, distance) / distance);
        dx = movement.x; dz = movement.z;
        camera.rotation.set(0, Math.atan2(-delta.x, -delta.z), 0);
        status.textContent = `동선 ${tourIndex}/${route.waypoints.length - 1} · ${walked.toFixed(1)}m`;
      }
    } else {
      const f = Number(keys.has('forward')) - Number(keys.has('back'));
      const s = Number(keys.has('right')) - Number(keys.has('left'));
      if (f || s) {
        const forwardX = -Math.sin(camera.rotation.y), forwardZ = -Math.cos(camera.rotation.y);
        const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('sprint') ? 6 : 3.8;
        const step = speed * dt / Math.hypot(f, s);
        dx = (forwardX * f - forwardZ * s) * step;
        dz = (forwardZ * f + forwardX * s) * step;
      }
    }
    if ((dx || dz) && citizens.blocks(walker.body.position, dx, dz)) { dx = 0; dz = 0; }
    const travelled = walker.move(dx, dz); walked += travelled;
    if (tourIndex !== null && Math.hypot(dx, dz) > .001) {
      blockedTime = travelled < .001 ? blockedTime + dt : 0;
      if (blockedTime > 2) stopTour('앞에 장애물이 있어 멈췄습니다. 직접 이동하거나 산책 지점을 선택해 주세요.');
    }
  }
  camera.onAfterCheckInputsObservable.add(() => {
    if (uiState !== 'play') return;
    stepPlayer();
    followWalker(camera,walker,dt);
  });
  let lastLabel = 0, lastMap = 0;
  engine.runRenderLoop(() => {
    if (document.hidden) return;
    dt = Math.min(engine.getDeltaTime() / 1000, .05);
    if (uiState === 'play' || uiState === 'title') citizens.update(dt, walker.body.position, tourIndex !== null);
    const now=performance.now();
    const hidePrompt=uiState!=='play'||!canEnterShop(walker.body.position);
    if(interact.hidden!==hidePrompt)interact.hidden=hidePrompt;
    if (!toast.hidden && performance.now() > toastUntil) toast.hidden = true;
    if ((uiState==='play'||uiState==='menu') && now-lastMap>100) {
      toward.set(-Math.sin(camera.rotation.y),0,-Math.cos(camera.rotation.y));
      radar.update(walker.body.position, toward);
      const nearby = mapData?.nodes.length && mapData.nodes.reduce((a,b) => Math.hypot(b.position[0]-walker.body.position.x,b.position[2]-walker.body.position.z)<Math.hypot(a.position[0]-walker.body.position.x,a.position[2]-walker.body.position.z)?b:a);
      const nextName = inRearParking(walker.body.position) ? '신영상가 · 뒷문 주차장'
        : !nearby || Math.hypot(walker.body.position.x,walker.body.position.z)<100 ? '구로1동 · 신영상가 앞' : `구로1동 · ${nearby.name}`;
      if(areaName.textContent!==nextName)areaName.textContent=nextName;
      lastMap=now;
    }
    neighborhood?.updateVisibility(walker.body.position);
    scene.render();
    if (performance.now() - lastLabel > 500) {
      const p = walker.body.position;
      diagnostics.textContent = `WebGL · ${Math.round(engine.getFps())} FPS · 발 위치 ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}m · ${mapLabel} · ${surfaces.length + (neighborhood?.meshes.length ?? 0)}개 배경 메시 · ${engine.getRenderWidth()}×${engine.getRenderHeight()} · DPR ${window.devicePixelRatio} · ${rendering.antialias} · 시민 이동 ${citizens.citizens.map(c => c.walked.toFixed(1)).join(" / ")}m · 태양 그림자 ${shadows.getShadowMap().renderList.length}개`;
      lastLabel = performance.now();
    }
  });
}

boot().catch(error => {
  console.error(error); loading.textContent = `불러오기 실패: ${error.message}`;
  welcome.hidden = false; startButton.disabled = true;
});
