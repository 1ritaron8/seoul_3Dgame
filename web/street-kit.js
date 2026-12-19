// Small static batches in the same right-handed, metre-based frame as the landmark.
// Each face owns its normals and UVs, so a trim or a shelf is not a draw call.
export function seeded(seed) {
  return () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
}

export function paint(B, scene, name, width, height, draw) {
  const tex = new B.DynamicTexture(name, {width, height}, scene, true, B.Texture.TRILINEAR_SAMPLINGMODE);
  draw(tex.getContext(), width, height);
  tex.update();
  tex.wrapU = tex.wrapV = B.Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = Math.min(8, scene.getEngine().getCaps().maxAnisotropy || 1);
  return tex;
}

const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = a => { const d=Math.hypot(...a); return a.map(v=>v/d); };
const full = [0,0, 1,0, 1,1, 0,1];

export function batch(B, scene, name, defaultUV=full) {
  const positions=[], indices=[], colors=[], uvs=[];
  // Optional unit normals let neighbouring curved panels share a highlight
  // across a UV or paint seam. Flat batches keep the engine's face normals.
  let smooth;
  function quad(a,b,c,d,color,uv=defaultUV,light=1,normals) {
    const i=positions.length/3;
    if(normals)(smooth??=[]).push([positions.length,normals]);
    positions.push(...a,...b,...c,...d);
    // Babylon custom meshes use clockwise faces. Keep outward normals for lighting.
    indices.push(i,i+2,i+1,i,i+3,i+2);
    uvs.push(...uv);
    const r=(color>>16)/255, g=((color>>8)&255)/255, bl=(color&255)/255;
    for(let j=0;j<4;j++) {
      const k=Array.isArray(light)?light[j]:light;
      colors.push(r*k,g*k,bl*k,1);
    }
  }
  function box(x,y,z,w,h,d,color,angle=0) {
    const a=Math.cos(angle)*w/2, b=Math.sin(angle)*w/2, c=-Math.sin(angle)*d/2, e=Math.cos(angle)*d/2;
    const lo=y-h/2, hi=y+h/2;
    const p=[x-a-c,lo,z-b-e],q=[x+a-c,lo,z+b-e],r=[x+a+c,lo,z+b+e],s=[x-a+c,lo,z-b+e];
    const top=([x,,z])=>[x,hi,z];
    const P=top(p),Q=top(q),R=top(r),S=top(s);
    quad(q,p,P,Q,color);quad(s,r,R,S,color);quad(p,s,S,P,color);quad(r,q,Q,R,color);
    quad(P,S,R,Q,color);quad(p,q,r,s,color);
  }
  function rod(a,b,radius,color,end=radius,n=7) {
    const axis=unit(b.map((v,i)=>v-a[i]));
    const u=unit(cross(axis,Math.abs(axis[1])<.9?[0,1,0]:[1,0,0])),v=cross(axis,u);
    let oldA,oldB;
    for(let i=0;i<=n;i++){
      const t=i*2*Math.PI/n;
      const radial=u.map((s,k)=>s*Math.cos(t)+v[k]*Math.sin(t));
      const A=a.map((s,k)=>s+radial[k]*radius), D=b.map((s,k)=>s+radial[k]*end);
      if(i)quad(oldA,A,D,oldB,color);
      oldA=A;oldB=D;
    }
  }
  function finish({texture, cutout=false, luminous=0, shadows, receive=true, material}={}) {
    if(!positions.length)return;
    const mesh=new B.Mesh(name,scene), data=new B.VertexData();
    data.positions=positions;data.indices=indices;data.colors=colors;data.uvs=uvs;
    data.normals=[];
    B.VertexData.ComputeNormals(positions,indices,data.normals,{useRightHandedSystem:false});
    if(smooth)for(const [i,row] of smooth){
      for(let j=0;j<4;j++)for(let k=0;k<3;k++)data.normals[i+3*j+k]=row[j][k];
    }
    data.applyToMesh(mesh);
    const mat=material ?? new B.StandardMaterial(name,scene);
    if(!material)mat.specularColor=B.Color3.Black();
    if(texture)mat.diffuseTexture=texture;
    if(cutout) {
      texture.hasAlpha=true;texture.anisotropicFilteringLevel=1;
      mat.backFaceCulling=false;mat.useAlphaFromDiffuseTexture=true;
      mat.transparencyMode=B.Material.MATERIAL_ALPHATEST;
      mat.alphaCutOff=.43;
    }
    if(luminous) {
      // Emissive texture keeps the interiors readable under the awnings.
      mat.emissiveTexture=texture;
      mat.emissiveColor=new B.Color3(luminous,luminous,luminous);
      mat.diffuseColor=new B.Color3(.32,.32,.32);
    }
    mesh.isPickable=false;mesh.material=mat;mesh.receiveShadows=receive;
    mesh.computeWorldMatrix(true);mesh.freezeWorldMatrix();
    if(shadows)shadows.addShadowCaster(mesh,false);
    return mesh;
  }
  return {box,rod,quad,finish};
}
