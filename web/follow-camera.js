const MIN_PITCH = -1.34, MAX_PITCH = 1.39;
const STALL_SECONDS = .1, MAX_STALLED_TURN = .26;
export const DEFAULT_SENSITIVITY = 50;

// Fixed vertical angle in radians, independent of aspect ratio and quality.
export const WALKING_FOV = 1.15;

export function setSensitivity(camera, value) {
  const level = Number.isInteger(value) && value >= 1 && value <= 100 ? value : DEFAULT_SENSITIVITY;
  camera.angularSensibility = 1800 * DEFAULT_SENSITIVITY / level;
  return level;
}

// Babylon already accumulates mouse and drag angles for one render. Consume
// that angle directly. Nothing should keep turning after the mouse stops.
export function createLookFilter(camera) {
  setSensitivity(camera, DEFAULT_SENSITIVITY);
  camera.inertia = 0;
  function reset() {
    camera.cameraRotation.setAll(0);
  }
  function update(dt) {
    const input = camera.cameraRotation;
    if (!Number.isFinite(dt) || dt <= 0 || !Number.isFinite(input.x) || !Number.isFinite(input.y)) {
      reset();
      return;
    }
    if (!input.x && !input.y) return;
    input.x = Math.max(MIN_PITCH - camera.rotation.x, Math.min(MAX_PITCH - camera.rotation.x, input.x));
    // Discard excess input from a frozen frame instead of replaying it later.
    if (dt > STALL_SECONDS) {
      const distance = Math.hypot(input.x, input.y);
      if (distance > MAX_STALLED_TURN) {
        const scale = MAX_STALLED_TURN / distance;
        input.set(input.x * scale, input.y * scale);
      }
    }
  }
  return { update, reset };
}

// Ease small kerb steps without delaying horizontal movement.
export function followWalker(camera,walker,dt){
  const foot=walker.body.position;
  const y=foot.y+walker.eyeHeight;
  const delta=y-camera.position.y;
  camera.position.set(foot.x,walker.airborne || Math.abs(delta)>.31?y:y-delta*Math.exp(-21*dt),foot.z);
  camera.rotation.x=Math.max(MIN_PITCH,Math.min(MAX_PITCH,camera.rotation.x));
}
