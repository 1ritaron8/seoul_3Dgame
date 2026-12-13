import { districtFinishes, districtUV } from './street-surfaces.js';

// The single-block walk uses the landmark GLB for its streets and radar.
// Only a build that supplies the district asset should request the larger map.
export async function loadNeighborhoodData(request = fetch) {
  const info = await request('./build.json');
  if (!info.ok) throw new Error('빌드 정보를 불러오지 못했습니다.');
  if ((await info.json()).hasNeighborhood === false) return null;
  const response = await request('./assets/neighborhood.json');
  if (!response.ok) throw new Error('동네 지도를 불러오지 못했습니다.');
  return response.json();
}

// Data-driven base geometry, kept separate from the preserved landmark GLB.
export function createNeighborhood(B, scene, data) {
  if (data.coordinateSystem !== 'GLTF_METERS_X_EAST_Y_UP_Z_SOUTH_RIGHT_HANDED') throw new Error('동네 지도의 좌표계가 맞지 않습니다.');
  const palette = {commercial:'#d1bea0',shopfront:'#607b82',fascia:'#a08c69',road:'#3d4549',walkway:'#b4b6a9',apartment:'#d7d8cb',building:'#c9c1ad',windows:'#657e89',school:'#b6b69c',green:'#8ba383',water:'#75a5b2',land:'#a4ad90',rail:'#7f8880',paving:'#b5ae9d'};
  const materials = Object.fromEntries(Object.entries(palette).map(([kind,color])=>{
    const m=new B.StandardMaterial(`district-${kind}`,scene);
    m.diffuseColor=B.Color3.FromHexString(color);m.specularColor=B.Color3.Black();m.backFaceCulling=false;
    return [kind,m];
  }));
  if (scene.getEngine().getRenderingCanvas()) districtFinishes(B,scene,materials);
  const meshes=[],collision=[], renderBounds=[];
  for (const part of data.chunks) {
    const mesh=new B.Mesh(`district/${part.chunk.join(',')}/${part.kind}`,scene);
    const vertex=new B.VertexData();vertex.positions=part.positions;
    vertex.indices=Array.from({length:part.positions.length/3},(_,i)=>i);
    const normals=[];B.VertexData.ComputeNormals(vertex.positions,vertex.indices,normals,{useRightHandedSystem:true});vertex.normals=normals;
    const uv=districtUV(part.kind,part.positions);
    if(uv)vertex.uvs=uv;
    vertex.applyToMesh(mesh);mesh.material=materials[part.kind];mesh.metadata={mapKind:part.kind};
    mesh.computeWorldMatrix(true);mesh.freezeWorldMatrix();
    const {minimumWorld:min, maximumWorld:max}=mesh.getBoundingInfo().boundingBox;
    renderBounds.push({mesh,min,max});
    // This shadow map covers the landmark only; distant shapes still use sun lighting.
    mesh.receiveShadows=min.x<55 && max.x>-55 && min.z<55 && max.z>-55;
    const solid=['road','walkway','apartment','building','commercial'].includes(part.kind);
    mesh.isPickable=solid;mesh.checkCollisions=solid;
    if(solid)collision.push(mesh);
    meshes.push(mesh);
  }
  // Allow for camera offset and the 6 m between culling updates.
  const drawLimit = scene.fogMode===B.Scene.FOGMODE_LINEAR ? scene.fogEnd+15 : 340;
  const visibilityAnchor=new B.Vector3(Infinity,0,0);
  function updateVisibility(position) {
    if (B.Vector3.DistanceSquared(position,visibilityAnchor)<36) return;
    visibilityAnchor.copyFrom(position);
    // Meshes already hidden in the distant fog can skip the render pass.
    // Keep enabled/collision state independent from draw visibility.
    for (const {mesh,min,max} of renderBounds) {
      const x=Math.max(min.x-position.x,0,position.x-max.x);
      const z=Math.max(min.z-position.z,0,position.z-max.z);
      mesh.isVisible=x*x+z*z<drawLimit*drawLimit;
    }
  }
  return {data,meshes,collision,updateVisibility};
}
