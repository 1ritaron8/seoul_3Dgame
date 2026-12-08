// Metres, right-handed Y-up. The lower 30cm are reserved for small curb steps.
// Ground support is tested independently, so unsupported edges cannot be crossed.
export function createWalker(B, scene, surfaces, start, { radius = 0.42, eyeHeight = 1.65, stepHeight = 0.3 } = {}) {
  const body = B.MeshBuilder.CreateBox('walker-collider', { size: 0.1 }, scene);
  body.isVisible = false;
  body.isPickable = false;
  body.ellipsoid = new B.Vector3(radius, (1.92 - stepHeight) / 2, radius);
  body.ellipsoidOffset = new B.Vector3(0, stepHeight + body.ellipsoid.y, 0);
  body.position.copyFromFloats(...start);
  scene.collisionsEnabled = true;
  const candidates = new Set(surfaces);
  for (const mesh of surfaces) { mesh.checkCollisions = true; mesh.computeWorldMatrix(true); }

  function support(position, previousHeight) {
    const origin = new B.Vector3(position.x, previousHeight + stepHeight + 0.02, position.z);
    const ray = new B.Ray(origin, new B.Vector3(0, -1, 0), stepHeight * 2 + 0.05);
    const hit = scene.pickWithRay(ray, mesh => candidates.has(mesh));
    if (!hit?.hit || !hit.pickedPoint) return null;
    const normal = hit.getNormal(true);
    if (!normal || normal.y < 0.7 || Math.abs(hit.pickedPoint.y - previousHeight) > stepHeight + 0.001) return null;
    return hit.pickedPoint.y;
  }

  function move(dx, dz) {
    const distance = Math.hypot(dx, dz);
    if (!Number.isFinite(distance) || distance === 0) return 0;
    const count = Math.max(1, Math.ceil(distance / 0.1));
    let travelled = 0;
    for (let i = 0; i < count; i++) {
      const previous = body.position.clone();
      body.computeWorldMatrix(true);
      body.moveWithCollisions(new B.Vector3(dx / count, 0, dz / count));
      const height = support(body.position, previous.y);
      if (height === null) { body.position.copyFrom(previous); break; }
      // A supporting center and four foot probes keep the capsule off unsupported edges.
      const offsets = [[radius * .7, 0], [-radius * .7, 0], [0, radius * .7], [0, -radius * .7]];
      const safe = offsets.every(([x, z]) => support(new B.Vector3(body.position.x + x, height, body.position.z + z), height) !== null);
      if (!safe) { body.position.copyFrom(previous); break; }
      body.position.y = height;
      travelled += Math.hypot(body.position.x - previous.x, body.position.z - previous.z);
    }
    body.computeWorldMatrix(true);
    return travelled;
  }
  return { body, eyeHeight, move, dispose: () => body.dispose(),
    place(position) { body.position.copyFromFloats(...position); body.computeWorldMatrix(true); },
    eye() { return body.position.add(new B.Vector3(0, eyeHeight, 0)); } };
}
