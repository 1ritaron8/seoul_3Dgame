import { TICKS_PER_SECOND } from './simulation-clock.js';

// Babylon checks mesh readiness and LOD before its usual visibility test.
// Reject only geometry that cannot draw. Keep the scene's collision list intact.
export function limitRenderCandidates(scene) {
  const source = scene.getActiveMeshCandidates;
  const candidates = { data: [], length: 0 };
  const previous=new Float64Array(24);
  const visible=new WeakMap();
  let generation=0, lastPlanes, lastLow;
  scene.getActiveMeshCandidates = () => {
    const all = source.call(scene);
    const planes = scene.skipFrustumClipping ? null : scene.frustumPlanes;
    // Babylon mutates the six planes in place. Reuse only geometric
    // decisions for frozen meshes, never visibility or enabled state.
    const low=scene.metadata?.streetQuality==='low';
    let changed=lastPlanes!==planes||low!==lastLow;
    lastLow=low;
    lastPlanes=planes;
    if(planes)for(let i=0;i<planes.length;i++){
      const {normal:{x,y,z},d}=planes[i],k=i*4;
      if(previous[k]!==x||previous[k+1]!==y||previous[k+2]!==z||previous[k+3]!==d){
        previous[k]=x;previous[k+1]=y;previous[k+2]=z;previous[k+3]=d;
        changed=true;
      }
    }
    if(changed)generation++;
    let count = 0;
    for (let i = 0; i < all.length; i++) {
      const mesh = all.data[i];
      if (!mesh.isVisible || !mesh.isEnabled()) continue;
      // Animated objects need their new world matrix before testing bounds.
      if (mesh.isWorldMatrixFrozen && !mesh.alwaysSelectAsActiveMesh) {
        let cache=visible.get(mesh);
        if(!cache){cache={};visible.set(mesh,cache);}
        const select=mesh.metadata?.selectPlants;
        if(cache.generation!==generation||cache.select!==select){
          cache.generation=generation;
          cache.select=select;
          cache.show=(!planes||mesh.isInFrustum(planes)) && (select?.(planes,low)??true);
        }
        if(!cache.show)continue;
      }
      candidates.data[count++] = mesh;
    }
    candidates.length = count;
    return candidates;
  };
}

const STEP = 1 / TICKS_PER_SECOND;
const MAX_STEPS = 6; // Up to 100 ms of normal play. Do not replay a suspended tab.

export function createStreetRuntime({camera, walker, viewMode, motion, citizens, updateShops, neighborhood, clock}) {
  let fraction = 0, steps = 0, pending = false, playing = false;
  let previousState, recovering = false;
  const eye = camera.position.clone();
  const previousEye = eye.clone();

  // Babylon has applied this frame's look exactly once. Use the current heading
  // for walking, even when multiple simulation ticks fit in a displayed frame.
  camera.onAfterCheckInputsObservable.add(() => {
    if (!pending) return;
    pending = false;
    if (playing) camera.position.copyFrom(eye);
    for (let i = 0; i < steps; i++) {
      citizens.update(STEP, walker.body.position, motion.touring);
      if (!playing) continue;
      previousEye.copyFrom(camera.position);
      motion.update(STEP);
      if (!motion.flying) clock?.tick();
    }
    if (playing) {
      eye.copyFrom(camera.position);
      // Interpolate the rendered eye only. Collision and interaction always use
      // the current walker. Mouse rotation never waits for the next tick.
      if (recovering) previousEye.copyFrom(eye);
      camera.position.set(
        previousEye.x + (eye.x - previousEye.x) * fraction,
        previousEye.y + (eye.y - previousEye.y) * fraction,
        previousEye.z + (eye.z - previousEye.z) * fraction);
    }
    citizens.present?.(recovering ? 1 : fraction);
    updateShops(steps * STEP, camera.position);
    neighborhood?.updateVisibility(playing && !motion.flying ? walker.body.position : camera.position);
  });

  return function prepareFrame(state, elapsed) {
    playing = state === 'play';
    pending = playing || state === 'title';
    const seconds = Number.isFinite(elapsed) && elapsed > 0 ? elapsed : 0;
    if (previousState !== state || !seconds) {
      fraction = 0;
      eye.copyFrom(camera.position);
      previousEye.copyFrom(eye);
    }
    previousState = state;
    if (!pending) return;
    recovering = seconds > .25;
    if (recovering) fraction = 0;
    const ticks = fraction + (recovering ? 3 : Math.min(seconds * TICKS_PER_SECOND, MAX_STEPS));
    steps = Math.floor(ticks + 1e-9);
    fraction = Math.max(0, ticks - steps);
    if (playing && viewMode.mode === 'screen') {
      if (motion.touring || !seconds) viewMode.resetLook();
      else viewMode.updateLook(seconds);
    }
  };
}

// All street textures, shadow settings and materials have been assigned at boot.
// Never freeze a material shared with a moving actor or a skinned mesh.
export function freezeStreetMaterials(scene) {
  const fixed = new Set(), moving = new Set();
  for (const mesh of scene.meshes) {
    if (!mesh.material) continue;
    const materials = mesh.isWorldMatrixFrozen && !mesh.skeleton ? fixed : moving;
    materials.add(mesh.material);
  }
  for (const material of fixed) {
    if (!moving.has(material)) material.freeze();
  }
}
