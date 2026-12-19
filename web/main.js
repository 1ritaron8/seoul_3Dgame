import {shopLayout} from './shop-displays.js';
import {planCourts} from './district-courts.js';
import {plotLayout,gapLayout} from './district-plots.js';
import {commonsLayout} from './district-commons.js';
import {planGardens} from './street-green.js';
import {roadsideLayout} from './district-roadside.js';
import {ambientWalkers} from './district-pedestrians.js';
import {openWindows} from './window-cut.js';
import { createViewMode } from './view-mode.js';
import { apartmentWalk, createErrand, createNeighborhood, createReviewPosts, districtTour, loadNeighborhoodData, reviewPosts } from './neighborhood.js';
import { DEFAULT_SENSITIVITY, setSensitivity, WALKING_FOV } from './follow-camera.js';
import { createPlayerMotion } from './player-motion.js';
import { createStreetRuntime, freezeStreetMaterials, limitRenderCandidates } from './street-runtime.js';
import { createClock } from './simulation-clock.js';
import { areaLabel, coordinateOrigin, coordinateText, createRadar } from './hud.js';
import { loadGreenery } from './street-green.js';
import { addStreetDetails } from './street-details.js';
import { createCitizens, loadResident } from './citizens.js';
import { SHOP, createVisit, canEnterShop, clockText } from './experience.js';
import { createWalker } from './walker.js';
import { attachBenchmark } from './benchmark.js';
import { rearLayout } from './rear-parking.js';
import { createMiniatureLight, finishMiniature, createRenderPipeline } from './miniature.js';

const canvas = document.querySelector('#world');
const loading = document.querySelector('#loading');
const arrival = document.querySelector('#arrival');
const progress = document.querySelector('#arrival-progress');
const stepLabel = document.querySelector('#arrival-step');
const retry = document.querySelector('#arrival-retry');

// Count resolved tasks, not bytes. Optional models can resolve with a fallback.
function arrivalStep(step, message) {
  if (arrival.classList.contains('failed')) return;
  progress.value = step;
  stepLabel.textContent = String(step).padStart(2, '0');
  loading.textContent = message;
}
function arrivalError(message) {
  ready = false;
  startButton.disabled = true;
  arrival.classList.remove('done');
  arrival.classList.add('failed');
  loading.textContent = message;
  retry.hidden = false;
}
const welcome = document.querySelector('#welcome');
const status = document.querySelector('#route-status');
let tourSummary = status.textContent;
const diagnostics = document.querySelector('#diagnostics');
const startButton = document.querySelector('#start');
const tourButton = document.querySelector('#tour');
const errandStart = document.querySelector('#errand-start');
const errandFollow = document.querySelector('#errand-follow');
const objective = document.querySelector('#objective');
let path114, errand, posts, showPosts;
let districtWalk, walkOptions;
const keys = new Set();
let viewMode, neighborhood;
let engine, scene, camera, walker, route, motion, radar, rendering, ready = false;
const keyNames = { KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
const B = window.BABYLON;
const pauseMenu = document.querySelector('#pause-menu');
const menuBack = document.querySelector('#menu-back');
const resumeButton = document.querySelector('#resume');
const flightButton = document.querySelector('#flight-toggle');
const coordinates = document.querySelector('#coordinates');
const coordinateReference = document.querySelector('#coordinate-reference');
const coordinateValues = document.querySelector('#coordinate-values');
const slider = document.querySelector('#sensitivity');
const sensitivityKey = 'guil.mouseSensitivity';
function applySensitivity(value) {
  const level = setSensitivity(camera, value);
  slider.value = String(level);
  document.querySelector('#sensitivity-value').value = String(level);
}
function saveSensitivity() {
  try { localStorage.setItem(sensitivityKey, slider.value); }
  catch { /* The current session still works when storage is blocked. */ }
}
slider.addEventListener('input', () => applySensitivity(slider.valueAsNumber));
slider.addEventListener('change', saveSensitivity);
document.querySelector('#sensitivity-reset').addEventListener('click', () => {
  applySensitivity(DEFAULT_SENSITIVITY);
  saveSensitivity();
});
let uiState = 'title';
let resetFrameTime = true;
let resumeScreen = false, unlockedAt = -Infinity;
function setUI(state) {
  resetFrameTime = true;
  uiState = state;
  document.body.dataset.state = state;
  viewMode?.setEnabled(state === 'play');
  window.dispatchEvent(new Event('guil-mode-change'));
}
function showMenuPage(page) {
  const previous = pauseMenu.dataset.page;
  pauseMenu.dataset.page = page;
  for (const panel of pauseMenu.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== page;
  const home = page === 'home';
  const link = name => pauseMenu.querySelector(`[data-page-link="${name}"]`);
  document.querySelector('#menu-title').textContent = home ? '일시정지' : link(page).textContent;
  menuBack.hidden = home;
  if (!pauseMenu.open) pauseMenu.showModal();
  const focus = home ? link(previous) ?? resumeButton : page === 'settings' ? slider : menuBack;
  focus.focus({preventScroll:true});
  pauseMenu.scrollTop = 0;
  if (page === 'map') {
    if (path114) showErrandOptions();
    walkOptions?.refresh();
    const route=districtWalk??(errand&&!errand.done?errand:walkOptions?.selected());
    radar.update(motion.viewPosition, {x:-Math.sin(camera.rotation.y), z:-Math.cos(camera.rotation.y)}, route);
  }
}
function pauseWalk(page = 'home', restore = viewMode.mode === 'screen') {
  if (!ready || uiState !== 'play') return;
  resumeScreen = restore;
  setUI('menu'); clearInput();
  showMenuPage(page);
}
function resumeWalk(restore = false) {
  if (pauseMenu.open) pauseMenu.close();
  setUI('play'); clearInput(); canvas.focus();
  if (restore) viewMode.screen();
  resumeScreen = false;
}
function backFromMenu() {
  if (pauseMenu.dataset.page === 'home') resumeWalk(resumeScreen);
  else showMenuPage('home');
}
pauseMenu.addEventListener('cancel', event => {
  event.preventDefault();
  if (performance.now() - unlockedAt > 150) backFromMenu();
});
for (const button of pauseMenu.querySelectorAll('[data-page-link]')) {
  button.addEventListener('click', () => showMenuPage(button.dataset.pageLink));
}
menuBack.addEventListener('click', backFromMenu);
resumeButton.addEventListener('click', () => resumeWalk(resumeScreen));
function setFlight(enabled) {
  if (motion.flying === enabled) return;
  motion.setFlying(enabled);
  resetFrameTime = true;
  viewMode.resetLook();
  document.body.classList.toggle('flying', enabled);
  flightButton.setAttribute('aria-pressed', String(enabled));
  flightButton.querySelector('span').textContent = enabled ? '비행 종료 · 출발 위치로 복귀' : '개발자 모드 · 자유 비행';
  resumeButton.querySelector('span').textContent = enabled ? '비행 계속하기' : '산책 계속하기';
  toast.hidden = true;
  window.dispatchEvent(new Event('guil-mode-change'));
}
flightButton.addEventListener('click', () => {
  setFlight(!motion.flying);
  resumeWalk(resumeScreen);
});
document.querySelector('#map-button').addEventListener('click', () => pauseWalk('map'));
document.querySelector('#measure').addEventListener('click', () => resumeWalk());
document.querySelector('#view-mode').addEventListener('click', () => {
  if (uiState !== 'play') return;
  clearInput(); viewMode.toggle(); canvas.focus();
});

const clock = createClock();
const visit = createVisit(clock);
const clockLabel = document.querySelector('#game-clock');
let shownMinute;
function updateClock() {
  if (shownMinute === clock.minutes) return;
  shownMinute = clock.minutes;
  clockLabel.textContent = clockText(shownMinute);
}
const shopDialog = document.querySelector('#shop-dialog');
const interact = document.querySelector('#interact');
const toast = document.querySelector('#visit-toast');
let toastUntil = 0;
function updateVisitUI() {
  const state = visit.state;
  const balance = `${clockText(state.minutes)} · 체험 지갑 ${state.money.toLocaleString('ko-KR')}원`;
  updateClock();
  document.querySelector('#game-money').textContent = `₩${state.money.toLocaleString('ko-KR')}`;
  document.querySelector('#inventory-count').textContent = state.inventory.length ? `소지품 ${state.inventory.length}개` : '';
  if (!errand) objective.textContent = state.inventory.length ? '모퉁이를 지나 뒷문까지 산책하기' : SHOP.name+' 들르기';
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
  if (!ready || uiState !== 'play' || motion.flying || walker.airborne || !visit.enter(walker.body.position)) return;
  setUI('shop'); clearInput(); stopTour(); document.exitPointerLock?.();
  camera.detachControl(); camera.cameraDirection.setAll(0); camera.cameraRotation.setAll(0);
  interact.hidden = true; toast.hidden = true; updateVisitUI(); shopDialog.showModal();
  document.querySelector('[data-product]:not(:disabled)')?.focus();
}
function leaveShop() {
  if (!visit.leave()) return;
  shopDialog.close(); resumeWalk();
  const state = visit.state;
  toast.textContent = state.receipt ? (errand ? '주문 완료 · 민트색 길을 따라 114동으로 돌아가세요.' : '주문한 메뉴를 소지품에 담았습니다. 모퉁이를 지나 뒷문까지 산책해 보세요.') : '같은 출입구 앞으로 돌아왔습니다.';
  toast.hidden = false; toastUntil = performance.now() + 6500;
  updateVisitUI();
}
interact.addEventListener('click', enterShop);
document.querySelector('#leave-shop').addEventListener('click', leaveShop);
document.querySelector('#return-street').addEventListener('click', leaveShop);
shopDialog.addEventListener('cancel', event => { event.preventDefault(); leaveShop(); });
document.querySelectorAll('[data-product]').forEach(button => button.addEventListener('click', () => {
  if (visit.buy(button.dataset.product)) {
    errand?.bought();
    updateVisitUI();
    document.querySelector('#return-street').focus();
  }
}));
document.querySelector('#shop-stop').addEventListener('click', () => {
  if (!ready || visit.state.mode !== 'street') return;
  setFlight(false);
  cancelErrand();
  clearInput(); stopTour(SHOP.name+' 앞 · E로 가게 이용'); walker.place(SHOP.approach);
  camera.position.copyFrom(walker.eye()); camera.cameraDirection.setAll(0); camera.cameraRotation.setAll(0);
  camera.setTarget(new B.Vector3(SHOP.entrance[0], 1.65, SHOP.entrance[2])); openWalk();
});

function stopTour(message) {
  motion?.stop(message);
}
function openWalk() {
  welcome.hidden = true; welcome.inert = true;
  resumeWalk(resumeScreen);
}
function cancelErrand() {
  if (!errand) return;
  errand = null;
  showPosts(false);
  toast.hidden = true;
  updateVisitUI();
}
function pathLength(points) {
  return points.slice(1).reduce((sum,[x,,z],i)=>{
    const [a,,b]=points[i];
    return sum+Math.hypot(x-a,z-b);
  },0);
}

function setupDistrictWalk(network){
  const box=document.querySelector('#area-walk');
  const start=box.querySelector('#walk-from'),end=box.querySelector('#walk-to');
  const go=box.querySelector('#walk-go'),reverse=box.querySelector('#walk-reverse');
  const length=box.querySelector('#walk-length');
  const toggle=box.querySelector('#walk-preview');
  let overview=true;
  for(const {name,id} of network.stops){
    start.add(new Option(name,id));end.add(new Option(name,id));
  }
  start.value='home';end.value='toast';box.hidden=false;
  const selected=()=>overview?null:network.plan(start.value,end.value);
  const refresh=()=>{
    box.hidden=Boolean(errand&&!errand.done);
    const plan=districtWalk??network.plan(start.value,end.value);
    start.disabled=end.disabled=reverse.disabled=Boolean(districtWalk);
    go.disabled=!plan;
    go.textContent=districtWalk?'구간 걷기 종료':'출발점으로 이동해 걷기';
    const seconds=Math.round((plan?.length??0)/3);
    const duration=(seconds>=60?Math.floor(seconds/60)+'분 ':'')+(seconds%60?seconds%60+'초':'');
    length.textContent=plan?'약 '+Math.round(plan.length)+'m · 게임 속도로 약 '+duration:'다른 목적지를 선택하세요.';
    toggle.hidden=Boolean(districtWalk)||!plan;
    toggle.textContent=overview?'경로 보기':'전체 보기';
  };
  const preview=()=>{
    refresh();
    radar.update(motion.viewPosition,{x:-Math.sin(camera.rotation.y),z:-Math.cos(camera.rotation.y)},selected());
  };
  toggle.onclick=()=>{overview=!overview;preview();};
  start.onchange=end.onchange=()=>{overview=false;preview();};
  reverse.onclick=()=>{const id=start.value;start.value=end.value;end.value=id;overview=false;preview();};
  go.onclick=()=>{
    if(districtWalk){stopTour('구간 걷기 종료');refresh();openWalk();return;}
    const path=network.plan(start.value,end.value);
    if(!path)return;
    setFlight(false);clearInput();stopTour();cancelErrand();
    overview=false;districtWalk=path;
    const [a,b]=path.points;
    walker.place(a);camera.position.copyFrom(walker.eye());
    camera.cameraDirection.setAll(0);camera.cameraRotation.setAll(0);
    camera.setTarget(new B.Vector3(b[0],camera.position.y,b[2]));
    objective.textContent=path.name+' 방면 · 게임 경로';
    motion.start({points:path.points.slice(1),arrival:path.arrival});
    openWalk();
  };
  refresh();
  return {refresh,selected};
}

function showErrandOptions() {
  const active = Boolean(errand && !errand.done);
  const canBuy = visit.state.money >= Math.min(...SHOP.menu.map(item => item.price));
  const legend=document.querySelector('#errand-posts');
  const stops=posts.map(({number,label,color})=>{
    const item=document.createElement('span');
    item.style.color=color;
    item.textContent=number+'번 '+label;
    return item;
  });
  stops.push(SHOP.name);
  if (active && errand.returning) stops.reverse();
  legend.replaceChildren(stops[0],' → ',stops[1],' → ',stops[2]);
  const directions=document.querySelector('#errand-directions');
  directions.hidden=active && errand.returning;
  directions.replaceChildren(...posts.map(({number,color,lines})=>{
    const line=document.createElement('li');
    const badge=document.createElement('b');
    badge.style.backgroundColor=color;
    badge.textContent=number;
    line.append(badge,lines.join(' '));
    return line;
  }));
  tourButton.hidden = active;
  status.hidden = active || Boolean(errand?.done);
  errandStart.dataset.action = active ? 'cancel' : 'start';
  errandStart.textContent = active ? '안내 종료' : '114동에서 출발';
  errandStart.disabled = !active && !canBuy;
  errandFollow.hidden = !active;
  errandFollow.textContent = motion.touring ? '따라 걷기 멈추기' : (errand?.returning ? '114동까지 따라 걷기' : '가게까지 따라 걷기');
  document.querySelector('#errand-note').textContent = active
    ? '민트색 점선을 따라 걸으세요. 다른 지점으로 이동하면 안내가 끝납니다.'
    : canBuy ? `편도 약 ${Math.round(pathLength(path114))}m · 게임용 임시 경로입니다. 실제 횡단 위치는 미확인입니다.`
      : '토스트를 살 잔액이 부족합니다.';
}
errandStart.addEventListener('click', () => {
  setFlight(false);
  clearInput(); stopTour(tourSummary);
  if (errand && !errand.done) {
    cancelErrand();
  } else {
    errand = createErrand(path114,posts);
    showPosts(true);
    toast.hidden = true;
    walker.place(path114[0]);
    camera.position.copyFrom(walker.eye());
    camera.setTarget(new B.Vector3(path114[1][0],camera.position.y,path114[1][2]));
    toast.textContent='주차 통로를 지나 이삭토스트로 갑니다. M에서 따라 걷기를 켤 수 있습니다.';
    toast.hidden=false; toastUntil=performance.now()+5200;
  }
  openWalk();
});
errandFollow.addEventListener('click', () => {
  if (!errand || errand.done) return;
  setFlight(false);
  if (motion.touring) stopTour();
  else motion.start(errand.leg(walker.body.position));
  openWalk();
});
function place(id) {
  setFlight(false);
  cancelErrand();
  const stop = route.waypoints.find(p => p.id === id);
  walker.place(stop.position_m);
  camera.position.copyFrom(walker.eye());
  camera.cameraDirection.setAll(0); camera.cameraRotation.setAll(0);
  camera.setTarget(B.Vector3.FromArray(route.door_targets_m[id === 'rear_door_view' ? 'rear' : 'front']));
}
function clearInput() { motion?.clearInput(); viewMode?.resetLook(); }
window.addEventListener('blur', () => { clearInput(); stopTour('산책 일시정지'); });
document.addEventListener('visibilitychange', () => {
  resetFrameTime = true;
  if (document.hidden) { clearInput(); stopTour('산책 일시정지'); }
});
window.addEventListener('keydown', event => {
  if (!ready || event.repeat && ['Escape','KeyM'].includes(event.code)) return;
  if (event.code === 'F3' && uiState === 'play' && !event.ctrlKey && !event.altKey && !event.metaKey) {
    event.preventDefault();
    if (!event.repeat) coordinates.hidden = !coordinates.hidden;
    return;
  }
  if (event.code === 'F2' && uiState === 'play') {
    event.preventDefault();
    if (!event.repeat) setFlight(!motion.flying);
    return;
  }
  if (event.code === 'KeyM' && uiState === 'menu') {
    event.preventDefault();
    if (pauseMenu.dataset.page === 'map') resumeWalk(resumeScreen);
    else showMenuPage('map');
    return;
  }
  if (uiState === 'play' && event.code === 'KeyC' && !event.repeat) { event.preventDefault(); clearInput(); viewMode.toggle(); canvas.focus(); return; }
  if (uiState === 'play' && ['Escape','KeyM'].includes(event.code)) { event.preventDefault(); pauseWalk(event.code === 'KeyM' ? 'map' : 'home'); return; }
  if (uiState !== 'play' || /^(SELECT|INPUT|TEXTAREA|BUTTON)$/.test(document.activeElement?.tagName)) return;
  if (motion.flying && event.code === 'KeyQ') {
    event.preventDefault();
    if (!event.repeat) keys.add(event.code);
    return;
  }
  if (event.code === 'Space') {
    event.preventDefault();
    if (!event.repeat) motion.pressJump();
    return;
  }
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
document.querySelector('#help').addEventListener('click', () => pauseWalk());

document.querySelectorAll('[data-stop]').forEach(button => button.addEventListener('click', () => {
  clearInput(); stopTour(button.textContent); place(button.dataset.stop); openWalk();
}));
tourButton.addEventListener('click', () => {
  if (motion.touring) { stopTour('동선 따라 걷기를 멈췄습니다.'); return; }
  clearInput(); place('opposite_sidewalk'); openWalk(); motion.start();
});
canvas.addEventListener('dblclick', () => { if (ready && uiState === 'play') { clearInput(); viewMode.screen(); } });
canvas.addEventListener('pointerdown', () => { if (ready && uiState === 'play') canvas.focus(); });
document.querySelector('#quality').addEventListener('change', event => {
  rendering?.quality(event.target.value);
});
window.addEventListener('resize', () => rendering?.quality(document.querySelector('#quality').value));
canvas.addEventListener('webglcontextlost', () => {
  clearInput(); stopTour();
  if (pauseMenu.open) pauseMenu.close();
  if (shopDialog.open) shopDialog.close();
  setUI('title');
  arrivalError('그래픽 연결이 끊겼습니다. 다시 시도해 주세요.');
});

async function boot() {
  if (!B || !B.Engine.isSupported) throw new Error('WebGL을 사용할 수 없습니다. 그래픽 가속을 지원하는 브라우저에서 다시 열어주세요.');
  // createRenderPipeline owns DPR, including when moving between displays.
  engine = new B.Engine(canvas, false, { alpha: false, stencil: false, preserveDrawingBuffer: false }, false);

  scene = new B.Scene(engine);
  scene.useRightHandedSystem = true;
  // Proximity drives interactions. Rotating the view needs no mesh hit test.
  scene.skipPointerMovePicking = true;
  const sun = createMiniatureLight(B, scene);
  camera = new B.UniversalCamera('first-person', new B.Vector3(-38.5, 1.77, -2.4), scene);
  camera.minZ = .08; camera.maxZ = 600; camera.fov = WALKING_FOV;
  camera.inputs.clear(); camera.inputs.addMouse();
  viewMode = createViewMode({canvas, camera, dragOnly:window.matchMedia('(pointer:coarse)').matches,
    onUnlock() {
      unlockedAt = performance.now();
      pauseWalk('home', true);
    },
    onChange({mode,locked}) {
      document.body.dataset.viewMode = mode; document.body.dataset.mouseLocked = String(locked);
      const button = document.querySelector('#view-mode');
      button.innerHTML = `<kbd>C</kbd> ${mode === 'screen' ? '화면 모드' : '커서 모드'}`;
      button.setAttribute('aria-pressed',String(mode === 'screen'));
      button.title = mode === 'screen' ? '마우스로 둘러보기 · C로 커서 해제 · Esc로 메뉴' : '커서로 UI 선택 · C로 화면 조작';
    },
    onError(message) { toast.textContent=message;toast.hidden=false;toastUntil=performance.now()+5000; }
  });
  let savedSensitivity;
  try { savedSensitivity = Number(localStorage.getItem(sensitivityKey)); }
  catch { /* Use the default when browser storage is unavailable. */ }
  applySensitivity(savedSensitivity);
  scene.activeCamera = camera;
  rendering = createRenderPipeline(B, scene, engine, camera);
  attachBenchmark(B, scene, engine);
  arrivalStep(1, '산책 경로를 확인하는 중…');
  const response = await fetch('./assets/walk.json');
  if (!response.ok) throw new Error('동선 자료를 불러오지 못했습니다.');
  route = await response.json();
  if (route.coordinate_system !== 'GLTF_METERS_X_EAST_Y_UP_Z_SOUTH_RIGHT_HANDED') throw new Error('동선의 좌표계가 맞지 않습니다.');
  arrivalStep(2, '지도와 건물을 불러오는 중…');
  let loaded = 0;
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
  ].map(task => task.then(value => {
    loaded++;
    arrivalStep(2 + loaded, loaded === 4 ? '거리와 산책길을 연결하는 중…' : '동네를 불러오는 중…');
    return value;
  })));
  const surfaces = result.meshes.filter(mesh => mesh.getTotalVertices() > 0);
  const storefronts = shopLayout(mapData ?? {features:[]});
  if (mapData) {
    const open = mapData.edition === 'open';
    const title = open ? '구로1동 · 기본 지도' : '구로1동 · 정밀 지도';
    document.querySelector('#welcome-title small').textContent = title;
    document.title = 'GUIL 2026 — '+title;
    if (open) {
      document.querySelector('.reference-note').textContent =
        '기본 지도 · M에서 동네 지점을 선택할 수 있습니다. 도로 폭과 통행 구간은 게임용 추정이며 실제 보행 가능 여부와 다를 수 있습니다.';
      document.querySelector('.sources p').textContent =
        '구로1동 기본 지도는 OpenStreetMap 기여자의 2026년 9월 30일 자료와 자체 모델링을 바탕으로 제작했습니다. 지형, 건물 높이, 길의 폭과 주차 배치는 추정입니다. 신영상가 모델은 국토지리정보원 2025년 수치지도의 도로·보도 구간과 외관 관찰을 반영했습니다.';
    }
  }
  path114 = apartmentWalk(mapData);
  let network;
  if(mapData&&path114){
    const {districtNetwork}=await import('./district-routes.js');
    network=districtNetwork(mapData,path114);
    mapData.guideEdges=network?.edges;
    planCourts(mapData);
    if(plants)planGardens(mapData);
    mapData.roadFurniture=roadsideLayout(mapData);
    mapData.plotDecor=plotLayout(mapData,context=>{
      mapData.commons=commonsLayout(context);
      mapData.gapPlanting=gapLayout(context);
    });
  }
  neighborhood = mapData ? createNeighborhood(B, scene, mapData, storefronts.district) : null;
  const counts = mapData?.report.counts;
  const mapLabel = counts ? `지도 ${counts.apartment + counts.building + counts.commercial}개 건물` : '신영상가 구간';
  const destinations = document.querySelector('#neighborhood-stops');
  if (!mapData) {
    destinations.hidden = true;
    document.querySelector('.reference-note').textContent = '신영상가 산책 구간 · 맞은편 보도부터 뒷문까지';
  }
  const openings = storefronts.local.flatMap(room => [room,room.recess]);
  const visible = surfaces.map(mesh => {
    if(!mesh.name.startsWith('Shinyeong'))return mesh;
    mesh.computeWorldMatrix(true);mesh.freezeWorldMatrix();
    return openWindows(B,mesh,openings);
  }).filter(Boolean);
  const shadows = finishMiniature(B, scene, sun, visible,Boolean(mapData));
  const {apron,updateShops,lots,traffic} = addStreetDetails(B, scene, surfaces, shadows, storefronts, plants, mapData);
  neighborhood?.addDetails(lots,112);
  const walking = apron ? [...surfaces, apron] : surfaces;
  const movementSurfaces = neighborhood ? [...walking, ...neighborhood.collision] : walking;
  const tour = districtTour(mapData,route);
  if (tour !== route) {
    const distance=pathLength(tour.waypoints.map(p=>p.position_m));
    tourSummary = status.textContent = `약 ${Math.round(distance)}m · 북쪽 횡단보도 경유`;
  }
  walker = createWalker(B, scene, movementSurfaces, route.waypoints[0].position_m,
    { eyeHeight: route.eye_height_m, radius: route.capsule_radius_m });
  const citizens = createCitizens(B, scene, movementSurfaces, resident);
  const neighbors=mapData&&ambientWalkers(B,scene,mapData);
  motion = createPlayerMotion({camera, walker, citizens, route:tour, keys, bounds:mapData?.bounds,
    onTour(active, message) {
      if (!active&&districtWalk) {
        const finished=message?.startsWith(districtWalk.arrival);
        districtWalk=null;updateVisitUI();
        if(finished)objective.textContent=message;
        if(message){toast.textContent=message;toast.hidden=false;toastUntil=performance.now()+4400;}
        walkOptions?.refresh();
      }
      if (errand && !errand.done && !active && message) {
        toast.textContent=message;
        toast.hidden=false; toastUntil=performance.now()+4000;
      }
      const label = active ? '따라 걷기 멈추기' : '동선 따라 걷기';
      if (tourButton.textContent !== label) tourButton.textContent = label;
      if (message) status.textContent = message;
    }
  });
  document.querySelector('#errand').hidden = !path114;
  if (path114) {
    posts = reviewPosts(path114);
    showPosts = createReviewPosts(B,scene,posts);
    showPosts(false);
  }
  radar = createRadar(B, mapData ? walking : surfaces, mapData);
  if(network)walkOptions=setupDistrictWalk(network);
  for (const node of mapData?.nodes ?? []) {
    const button = document.createElement('button');
    button.textContent = path114 && node.id==='apartment114' ? '단지 남쪽 보도' : node.name;
    button.addEventListener('click', () => {
      setFlight(false);
      cancelErrand();
      clearInput(); stopTour(`${button.textContent} · 동네 지도`); walker.place(node.position);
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
  freezeStreetMaterials(scene);
  arrivalStep(7, '첫 풍경을 준비하는 중…');
  await scene.whenReadyAsync();
  if (arrival.classList.contains('failed')) return;
  limitRenderCandidates(scene);
  scene.render();
  ready = true;
  document.querySelectorAll('button[disabled]').forEach(button => { button.disabled = false; });
  arrivalStep(8, '산책 준비 완료');
  arrival.classList.add('done');
  updateVisitUI();
  const areaName=document.querySelector('#area-name');
  const toward=new B.Vector3();
  const prepareFrame = createStreetRuntime({camera, walker, viewMode, motion, citizens, neighborhood, clock,
    updateShops(dt,eye){updateShops(dt,eye);neighbors?.(dt,eye);traffic?.(dt,eye);}
  });
  const origin = coordinateOrigin(mapData?.boundary);
  const rear = rearLayout(mapData);
  const reference = mapData ? '구로1동 중앙' : '신영상가 중앙';
  let lastLabel = 0, lastMap = 0, mapX, mapY, mapZ, mapYaw, mapLeg, mapFlight;
  let coordX, coordY, coordZ, coordFlight;
  engine.runRenderLoop(() => {
    if (document.hidden) return;
    prepareFrame(uiState, resetFrameTime ? 0 : engine.getDeltaTime() / 1000);
    resetFrameTime = false;
    scene.render();
    updateClock();
    const now=performance.now();
    const hidePrompt=uiState!=='play'||motion.flying||walker.airborne||!canEnterShop(walker.body.position);
    if(interact.hidden!==hidePrompt)interact.hidden=hidePrompt;
    if (!toast.hidden && performance.now() > toastUntil) toast.hidden = true;
    const position = motion.viewPosition;
    const trip = motion.flying ? null : errand;
    if (!coordinates.hidden && uiState==='play' &&
        (coordX!==position.x || coordY!==position.y || coordZ!==position.z || coordFlight!==motion.flying)) {
      coordX=position.x; coordY=position.y; coordZ=position.z; coordFlight=motion.flying;
      const label = (motion.flying ? '카메라' : '발 위치')+' · '+reference+' 기준';
      const value = coordinateText(position,origin);
      if (coordinateReference.textContent!==label) coordinateReference.textContent=label;
      if (coordinateValues.textContent!==value) coordinateValues.textContent=value;
    }
    const moved = position.x !== mapX || position.y !== mapY || position.z !== mapZ;
    const currentRoute=districtWalk??trip;
    const changedLeg = mapLeg !== currentRoute?.points || mapFlight !== motion.flying;
    const updateMap = uiState === 'play' && (changedLeg || now - lastMap > 100 && (moved || camera.rotation.y !== mapYaw));
    if (updateMap) {
      mapFlight = motion.flying;
      mapLeg = currentRoute?.points;
      if (trip) {
        if (!walker.airborne && trip.update(position)) showPosts(false);
        const goal = trip.done ? '114동 왕복 완료' : trip.returning ? '1번 114동 북측으로 돌아가기' : SHOP.name+'에서 주문하기';
        if (objective.textContent !== goal) objective.textContent = goal;
      }
      mapYaw = camera.rotation.y;
      toward.set(-Math.sin(mapYaw),0,-Math.cos(mapYaw));
      radar.update(position, toward, currentRoute);
      lastMap=now;
    }
    if (updateMap && (moved || changedLeg)) {
      mapX = position.x;
      mapY = position.y;
      mapZ = position.z;
      const nextName = trip && !trip.done ? (trip.returning ? '114동으로 · 임시 동선' : SHOP.name+'로 · 임시 동선') : areaLabel(position, mapData?.nodes, path114,rear);
      if(areaName.textContent!==nextName)areaName.textContent=nextName;
    }
    if (pauseMenu.open && now - lastLabel > 500) {
      diagnostics.textContent = `WebGL · ${Math.round(engine.getFps())} FPS · ${mapLabel} · ${surfaces.length + (neighborhood?.meshes.length ?? 0)}개 배경 메시 · ${engine.getRenderWidth()}×${engine.getRenderHeight()} · DPR ${window.devicePixelRatio} · ${rendering.antialias} · 시민 이동 ${citizens.citizens.map(c => c.walked.toFixed(1)).join(" / ")}m · 태양 그림자 ${shadows.getShadowMap().renderList.length}개`;
      lastLabel = now;
    }
  });
}

boot().catch(error => {
  console.error(error);
  arrivalError(`거리를 불러오지 못했습니다. ${error.message}`);
});
