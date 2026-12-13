// Only frozen, level surfaces use this shortcut. Project each triangle
// once and share the coefficients across all five foot probes and walkers.
// Vertical faces, slopes and moving meshes keep the normal ray test.
const planes=new WeakMap();
function flatSupport(B,mesh,min,max){
  if(!mesh.isWorldMatrixFrozen || max.y!==min.y || mesh.skeleton)return null;
  if(planes.has(mesh))return planes.get(mesh);
  const vertices=mesh.getVerticesData(B.VertexBuffer.PositionKind), ids=mesh.getIndices();
  if(!vertices||!ids?.length)return null;
  const world=mesh.getWorldMatrix();
  const points=[];
  for(let i=0;i<vertices.length;i+=3)points.push(B.Vector3.TransformCoordinates(B.Vector3.FromArray(vertices,i),world));
  const triangles=[];
  for(let i=0;i<ids.length;i+=3){
    const a=points[ids[i]], b=points[ids[i+1]], c=points[ids[i+2]];
    const bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z;
    const det=bx*cz-bz*cx;
    if(Math.abs(det)<1e-10)continue;
    triangles.push({x:a.x,z:a.z,u:cz/det,v:-cx/det,r:-bz/det,s:bx/det});
  }
  const contains=(x,z)=>{
    for(let i=0;i<triangles.length;i++){
      const t=triangles[i],px=x-t.x,pz=z-t.z;
      const b=px*t.u+pz*t.v;
      if(b< -1e-7||b>1.0000001)continue;
      const c=px*t.r+pz*t.s;
      if(c>= -1e-7&&b+c<=1.0000001)return true;
    }
    return false;
  };
  planes.set(mesh,contains);
  return contains;
}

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
  const candidates = [...new Set(surfaces)].map(mesh => {
    mesh.checkCollisions = true;
    mesh.computeWorldMatrix(true);
    const { minimumWorld:min, maximumWorld:max } = mesh.getBoundingInfo().boundingBox;
    return { mesh,min,max,contains:flatSupport(B,mesh,min,max) };
  });
  // Street geometry is frozen on load. Keep the complete collision set (also
  // poles and parked cars), but narrow the current 10 cm substep to nearby boxes.
  const blockers=scene.meshes.filter(m=>m.checkCollisions && m.isWorldMatrixFrozen);
  const staticWorld=scene.meshes.every(m=>!m.checkCollisions||m.isWorldMatrixFrozen);
  const nearby=[], localGround=[];
  let lastX=Infinity,lastZ=Infinity;
  function refreshLocal(x,z){
    if(Math.abs(x-lastX)<1&&Math.abs(z-lastZ)<1)return;
    lastX=x;lastZ=z;
    const pad=1.25+radius;
    localGround.length=0;
    for(const entry of candidates){
      const {min,max}=entry;
      if(x>=min.x-pad&&x<=max.x+pad&&z>=min.z-pad&&z<=max.z+pad)localGround.push(entry);
    }
    if(!staticWorld)return;
    nearby.length=0;
    for(const mesh of blockers){
      const {minimumWorld:min,maximumWorld:max}=mesh.getBoundingInfo().boundingBox;
      if(x>=min.x-pad&&x<=max.x+pad&&z>=min.z-pad&&z<=max.z+pad)nearby.push(mesh);
    }
    body.surroundingMeshes=nearby;
  }
  const groundRay = new B.Ray(new B.Vector3(), new B.Vector3(0,-1,0));
  const previous = new B.Vector3(), displacement = new B.Vector3();
  const footOffsets = [[radius*.7,0],[-radius*.7,0],[0,radius*.7],[0,-radius*.7]];

  function support(x, z, previousHeight) {
    const high = previousHeight + stepHeight + .02;
    const low = high - (stepHeight * 2 + .05);
    groundRay.origin.set(x,high,z);
    groundRay.length = high - low;
    let hit = null, height = -Infinity;
    for (const {mesh,min,max,contains} of localGround) {
      if (x < min.x || x > max.x || z < min.z || z > max.z || high < min.y || low > max.y) continue;
      if(max.y<=height)continue;
      if(contains){
        if(contains(x,z)){
          height=min.y;
          groundRay.length=high-height;
          hit=null;
        }
        continue;
      }
      const candidate = groundRay.intersectsMesh(mesh, false);
      if (!candidate.hit || !candidate.pickedPoint || candidate.distance > groundRay.length) continue;
      if (hit && candidate.distance >= hit.distance) continue;
      hit = candidate;
      height=hit.pickedPoint.y;
      groundRay.length = candidate.distance;
    }
    if (!hit) return Math.abs(height-previousHeight)<=stepHeight+.001 ? height : null;
    const normal = hit.getNormal(true);
    if (!normal || normal.y < .7 || Math.abs(hit.pickedPoint.y - previousHeight) > stepHeight + .001) return null;
    return hit.pickedPoint.y;
  }

  function move(dx, dz) {
    const distance = Math.hypot(dx, dz);
    if (!Number.isFinite(distance) || distance === 0) return 0;
    const count = Math.max(1, Math.ceil(distance / 0.1));
    displacement.set(dx/count,0,dz/count);
    let travelled = 0;
    for (let i = 0; i < count; i++) {
      previous.copyFrom(body.position);
      refreshLocal(previous.x,previous.z);
      body.computeWorldMatrix(true);
      body.moveWithCollisions(displacement);
      const height = support(body.position.x,body.position.z,previous.y);
      if (height === null) { body.position.copyFrom(previous); break; }
      // A supporting center and four foot probes keep the capsule off unsupported edges.
      const safe = footOffsets.every(([x,z]) => support(body.position.x+x,body.position.z+z,height) !== null);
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
