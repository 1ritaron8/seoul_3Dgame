// Only frozen, level surfaces use this shortcut. Project each triangle
// once and share the coefficients across all five foot probes and walkers.
// Vertical faces, slopes and moving meshes keep the normal ray test.
const planes=new WeakMap();
// District chunks can span entire blocks. Cache conservative horizontal
// bounds for their frozen triangles, including invisible walls and slopes.
// A nearby triangle still uses the original mesh and collision solver.
const footprints=new WeakMap();
function nearChunk(B,mesh,x,z,pad){
  if(!mesh.metadata?.mapKind||!mesh.isWorldMatrixFrozen||mesh.skeleton)return true;
  let boxes=footprints.get(mesh);
  if(!boxes){
    const pos=mesh.getVerticesData(B.VertexBuffer.PositionKind),ids=mesh.getIndices();
    if(!pos||!ids?.length)return true;
    const matrix=mesh.getWorldMatrix();
    const point=i=>B.Vector3.TransformCoordinates(B.Vector3.FromArray(pos,ids[i]*3),matrix);
    boxes=[];
    for(let i=0;i<ids.length;i+=3){
      const a=point(i),b=point(i+1),c=point(i+2);
      boxes.push(Math.min(a.x,b.x,c.x),Math.max(a.x,b.x,c.x),
        Math.min(a.z,b.z,c.z),Math.max(a.z,b.z,c.z));
    }
    footprints.set(mesh,boxes);
  }
  for(let i=0;i<boxes.length;i+=4){
    if(boxes[i]<=x+pad&&boxes[i+1]>=x-pad&&boxes[i+2]<=z+pad&&boxes[i+3]>=z-pad)return true;
  }
  return false;
}
// Gameplay tuning in metres and seconds. Peak 1.215 m after 0.30 s,
// with a slightly faster descent for a crisp landing.
const JUMP_SPEED = 8.1, RISE_GRAVITY = 27, FALL_GRAVITY = 30;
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
export const PLAYER_RADIUS = .28, CITIZEN_RADIUS = .23;
export function footProbes(radius) {
  const d=radius*.7;
  return [[d,0],[-d,0],[0,d],[0,-d]];
}
export function createWalker(B, scene, surfaces, start, { radius = PLAYER_RADIUS, eyeHeight = 1.65, stepHeight = 0.3 } = {}) {
  const body = B.MeshBuilder.CreateBox('walker-collider', { size: 0.1 }, scene);
  body.isVisible = false;
  body.isPickable = false;
  body.ellipsoid = new B.Vector3(radius, (1.92 - stepHeight) / 2, radius);
  body.ellipsoidOffset = new B.Vector3(0, stepHeight + body.ellipsoid.y, 0);
  body.position.copyFromFloats(...start);
  scene.collisionsEnabled = true;
  // The surveyed district supplies its own service lane. Never use the
  // underlying GLB placeholder to bridge two unrelated mapped polygons.
  const restricted=surfaces.find(m=>m.metadata?.restricted)?.metadata.restricted;
  const candidates = [...new Set(surfaces)].filter(m=>m.metadata?.ground!==false &&
    !(restricted && m.name.includes('UnknownGround'))).map(mesh => {
    mesh.checkCollisions = true;
    mesh.computeWorldMatrix(true);
    const { minimumWorld:min, maximumWorld:max } = mesh.getBoundingInfo().boundingBox;
    return { mesh,min,max,contains:flatSupport(B,mesh,min,max) };
  });
  // Street geometry is frozen on load. Keep the complete collision set (also
  // poles and parked cars). Include 1 m of reuse, the body and sweep margin.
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
      if(x>=min.x-pad&&x<=max.x+pad&&z>=min.z-pad&&z<=max.z+pad&&
        nearChunk(B,entry.mesh,x,z,pad))localGround.push(entry);
    }
    if(!staticWorld)return;
    nearby.length=0;
    for(const mesh of blockers){
      const {minimumWorld:min,maximumWorld:max}=mesh.getBoundingInfo().boundingBox;
      if(x>=min.x-pad&&x<=max.x+pad&&z>=min.z-pad&&z<=max.z+pad&&
        nearChunk(B,mesh,x,z,pad))nearby.push(mesh);
    }
    body.surroundingMeshes=nearby;
  }
  const groundRay = new B.Ray(new B.Vector3(), new B.Vector3(0,-1,0));
  const previous = new B.Vector3(), displacement = new B.Vector3();
  const vertical = new B.Vector3(), airborneStep = new B.Vector3();
  let groundY = body.position.y, velocityY = null;
  const footOffsets = footProbes(radius);

  function support(x, z, previousHeight) {
    const blocked=restricted?.(x,z);
    const high = previousHeight + stepHeight + .02;
    const low = high - (stepHeight * 2 + .05);
    groundRay.origin.set(x,high,z);
    groundRay.length = high - low;
    let hit = null, height = -Infinity;
    for (const {mesh,min,max,contains} of localGround) {
      if (x < min.x || x > max.x || z < min.z || z > max.z || high < min.y || low > max.y) continue;
      if(max.y<=height)continue;
      // The only site paving under a mapped rail corridor is the
      // separate riverside path under the railway viaduct.
      if(blocked && mesh.metadata?.mapKind!=='footbridge' &&
          !(blocked==='corridor' && mesh.metadata?.mapKind==='siteWalk'))continue;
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

  function supportedHeight(x,z,previousHeight){
    refreshLocal(x,z);
    const y=support(x,z,previousHeight);
    if(y===null)return null;
    return footOffsets.every(([u,v])=>support(x+u,z+v,y)!==null)?y:null;
  }

  function jump() {
    if (velocityY !== null) return false;
    velocityY = JUMP_SPEED;
    return true;
  }
  function updateJump(dt) {
    if (velocityY === null) return;
    const foot = body.position;
    const gravity = velocityY > 0 ? RISE_GRAVITY : FALL_GRAVITY;
    const dy = (velocityY - gravity * dt / 2) * dt;
    velocityY -= gravity * dt;
    if (dy > 0) {
      refreshLocal(foot.x, foot.z);
      previous.copyFrom(foot);
      body.computeWorldMatrix(true);
      body.moveWithCollisions(vertical.set(0, dy, 0));
      // A sloping ceiling must not push the player off the supported path.
      foot.x = previous.x;
      foot.z = previous.z;
      if (foot.y < previous.y + dy - .001) velocityY = 0;
    } else {
      foot.y += dy;
    }
    if (foot.y <= groundY && velocityY <= 0) {
      foot.y = groundY;
      velocityY = null;
    }
    body.computeWorldMatrix(true);
  }

  function move(dx, dz) {
    const distance = Math.hypot(dx, dz);
    if (!Number.isFinite(distance) || distance === 0) return 0;
    // Scale the sweep to the body. Large steps pushed a small ellipsoid
    // sideways along a nearly head-on wall into the stair parapet at 15 Hz.
    const count = Math.max(1, Math.ceil(distance / Math.min(.1,radius/8)));
    displacement.set(dx/count,0,dz/count);
    let travelled = 0;
    for (let i = 0; i < count; i++) {
      previous.copyFrom(body.position);
      refreshLocal(previous.x,previous.z);
      // Check head clearance in the air, then keep the usual street-level
      // sweep so a jump cannot bypass a barrier or land inside one.
      let step = displacement;
      if (previous.y > groundY) {
        body.computeWorldMatrix(true);
        body.moveWithCollisions(displacement);
        step = airborneStep.set(body.position.x - previous.x, 0, body.position.z - previous.z);
        body.position.set(previous.x, groundY, previous.z);
      }
      body.computeWorldMatrix(true);
      body.moveWithCollisions(step);
      const height = supportedHeight(body.position.x,body.position.z,groundY);
      if (height === null) { body.position.copyFrom(previous); break; }
      groundY = height;
      body.position.y = velocityY === null ? height : Math.max(height, previous.y);
      travelled += Math.hypot(body.position.x - previous.x, body.position.z - previous.z);
    }
    body.computeWorldMatrix(true);
    return travelled;
  }
  return { body, eyeHeight, move, jump, updateJump, supportedHeight, dispose: () => body.dispose(),
    get airborne() { return velocityY !== null; },
    place(position) {
      velocityY = null;
      groundY = position[1];
      body.position.copyFromFloats(...position);
      body.computeWorldMatrix(true);
    },
    eye() { return body.position.add(new B.Vector3(0, eyeHeight, 0)); } };
}
