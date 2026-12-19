import { followWalker } from './follow-camera.js';

// Follow the shortest arc across the -pi/pi seam. Walking still tracks the
// authored segment, so easing the view never cuts a corner through a building.
function face(camera, x, y, z, dt) {
  const rotation = camera.rotation;
  const difference = Math.atan2(-x, -z) - rotation.y;
  const yaw = Math.atan2(Math.sin(difference), Math.cos(difference));
  const pitch = Math.atan2(y, Math.hypot(x, z)) - rotation.x;
  const weight = Math.min(1 - Math.exp(-12 * dt), 5 * dt / (Math.abs(yaw) || 1));
  rotation.y += yaw * weight;
  rotation.x += pitch * weight;
  return Math.abs(yaw) < .005 && Math.abs(pitch) < .005;
}

export function createPlayerMotion({ camera, walker, citizens, route, keys, onTour, bounds = [-65,-55,55,55] }) {
  let index = 0, blocked = 0, walked = 0, lastLabel = -1;
  let jumpPressed = false, vx = 0, vz = 0;
  let stops, endTarget, arrival;
  const position = walker.body.position;
  const [minX,minZ,maxX,maxZ] = bounds;
  let walkRotation = null;
  function clearInput() {
    keys.clear();
    jumpPressed = false;
    vx = vz = 0;
  }
  function setFlying(enabled) {
    if (enabled === Boolean(walkRotation)) return;
    stop();
    clearInput();
    // Only the camera leaves the street. Exiting never needs a landing surface.
    camera.position.copyFrom(walker.eye());
    if (enabled) {
      walkRotation = camera.rotation.clone();
      camera.position.y += 12;
      camera.rotation.x = -.55;
    } else {
      camera.rotation.copyFrom(walkRotation);
      walkRotation = null;
    }
  }
  function stop(message) {
    if (index || message) onTour(false, message);
    index = 0;
  }
  function start(leg) {
    stops = leg ? [position.asArray(), ...leg.points] : route.waypoints.map(p => p.position_m);
    endTarget = leg ? leg.lookAt : route.door_targets_m.rear;
    arrival = leg ? leg.arrival : '뒷문 앞 도착';
    index = 1;
    walked = blocked = 0;
    lastLabel = -1;
    onTour(true);
  }
  function move(dx, dz) {
    if (citizens.blocks(position, dx, dz)) return 0;
    return walker.move(dx, dz);
  }
  function movePlayer(dt) {
    const f = Number(keys.has('forward')) - Number(keys.has('back'));
    const s = Number(keys.has('right')) - Number(keys.has('left'));
    const fast = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('sprint');
    const fx = -Math.sin(camera.rotation.y), fz = -Math.cos(camera.rotation.y);
    if (walkRotation) {
      // Horizontal movement stays level even when looking straight down.
      const up = Number(keys.has('Space')) - Number(keys.has('KeyQ'));
      const step = (fast ? 42 : 12) * dt / (Math.hypot(f, s, up) || 1);
      const eye = camera.position;
      eye.x = Math.max(minX, Math.min(maxX, eye.x + (fx * f - fz * s) * step));
      eye.z = Math.max(minZ, Math.min(maxZ, eye.z + (fz * f + fx * s) * step));
      eye.y = Math.max(.5, Math.min(150, eye.y + up * step));
      return;
    }
    const moving = f || s;
    if (!moving && !walker.airborne) {
      vx = vz = 0;
      return;
    }
    const speed = fast ? 6 : 3.8;
    const scale = moving ? speed / Math.hypot(f, s) : 0;
    // Carry takeoff momentum. Steering in the air changes velocity gradually.
    const response = walker.airborne ? 1 - Math.exp(-(moving ? 5 : 2.5) * dt) : 1;
    vx += ((fx * f - fz * s) * scale - vx) * response;
    vz += ((fz * f + fx * s) * scale - vz) * response;
    const x = position.x, z = position.z;
    move(vx * dt, vz * dt);
    // A wall or pedestrian absorbs the blocked component of momentum.
    vx = (position.x - x) / dt;
    vz = (position.z - z) / dt;
  }
  function tour(dt) {
    while (index < stops.length) {
      const [x,,z] = stops[index];
      const dx = x - position.x, dz = z - position.z;
      const distance = Math.hypot(dx, dz);
      if (distance < .12) { index++; lastLabel = -1; continue; }
      face(camera, dx, 0, dz, dt);
      const scale = Math.min(3 * dt, distance) / distance;
      const travelled = move(dx * scale, dz * scale);
      walked += travelled;
      blocked = travelled < .001 ? blocked + dt : 0;
      if (blocked > 2) return stop('앞에 장애물이 있어 멈췄습니다. 직접 이동하거나 산책 지점을 선택해 주세요.');
      const label = Math.round(walked * 10);
      if (lastLabel !== label) {
        lastLabel = label;
        onTour(true, `동선 ${index}/${stops.length - 1} · ${walked.toFixed(1)}m`);
      }
      return;
    }
    if (!endTarget || face(camera, endTarget[0]-position.x, endTarget[1]-camera.position.y, endTarget[2]-position.z, dt)) {
      stop(`${arrival} · 실제 이동 ${walked.toFixed(1)}m`);
    }
  }
  return {
    start, stop, clearInput, setFlying,
    get flying() { return Boolean(walkRotation); },
    get viewPosition() { return walkRotation ? camera.position : position; },
    pressJump() {
      stop();
      keys.add('Space');
      jumpPressed = !walkRotation; // Preserve a tap shorter than one simulation tick.
    },
    get touring() { return index !== 0; },
    update(dt) {
      if (dt > 0) {
        if (index) tour(dt);
        else {
          movePlayer(dt);
          if (!walkRotation && (jumpPressed || keys.has('Space'))) walker.jump();
        }
        jumpPressed = false;
        walker.updateJump(dt);
      }
      if (!walkRotation) followWalker(camera, walker, dt);
    },
  };
}
