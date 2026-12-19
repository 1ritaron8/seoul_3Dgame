// Work in the common, untransformed GLB/district metre frame. Build the
// visible triangles once. The original solid stays intact for walking, ray
// tests and the radar, including closed doors and low window sills.
export function windowBox([x,z,X,Z,low,high],depth,front=-.105) {
  const w=Math.hypot(X-x,Z-z), c=(X-x)/w, s=(Z-z)/w;
  const point=(u,y,d)=>[x+c*u+s*d,y,z+s*u-c*d];
  const corners=[point(0,0,front),point(w,0,front),point(0,0,depth),point(w,0,depth)];
  const xs=corners.map(p=>p[0]),zs=corners.map(p=>p[2]);
  return {
    w,low,high,depth,angle:Math.atan2(s,c),point,
    minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs),
    // Signed distance is positive inside the window volume.
    planes:[p=>p[1]-low,p=>high-p[1],
      p=>(p[0]-x)*c+(p[2]-z)*s,p=>w-(p[0]-x)*c-(p[2]-z)*s,
      p=>(p[0]-x)*s-(p[2]-z)*c-front,p=>depth-(p[0]-x)*s+(p[2]-z)*c]
  };
}

// Split a convex polygon at each plane. Emit its outside pieces immediately,
// carrying only the inside on to the next plane. Interpolate UVs and baked
// colours as well as positions, so the adjacent tiles and lettering line up.
function subtract(poly,planes,out) {
  for(const dist of planes) {
    if(poly.every(p=>dist(p)<=0)) {out.push(poly);return;}
  }
  for(const dist of planes) {
    if(poly.every(p=>dist(p)>=0))continue;
    const inside=[],outside=[];
    let a=poly.at(-1),da=dist(a);
    for(const b of poly){
      const db=dist(b);
      if(da*db<0){
        const t=da/(da-db);
        const cut=a.map((v,i)=>v+(b[i]-v)*t);
        inside.push(cut);outside.push(cut);
      }
      if(db<=0)outside.push(b);
      if(db>=0)inside.push(b);
      a=b;da=db;
    }
    if(outside.length>=3)out.push(outside);
    if(inside.length<3)return;
    poly=inside;
  }
}

export function openWindows(B,mesh,windows) {
  if(!windows.length)return mesh;
  const {minimumWorld:min,maximumWorld:max}=mesh.getBoundingInfo().boundingBox;
  const cuts=windows.filter(b=>b.low<max.y&&b.high>min.y&&b.minX<max.x&&b.maxX>min.x&&b.minZ<max.z&&b.maxZ>min.z);
  if(!cuts.length)return mesh;
  const vertices=mesh.getVerticesData('position'),indices=mesh.getIndices();
  const channels=[['positions',vertices,3],['normals',mesh.getVerticesData('normal'),3],
    ['uvs',mesh.getVerticesData('uv'),2],['colors',mesh.getVerticesData('color'),4]].filter(([,data])=>data);
  const data=new B.VertexData();
  for(const [key] of channels)data[key]=[];
  data.indices=[];
  const points=new Array(vertices.length/3),index=new Map();
  function read(i) {
    if(points[i])return points[i];
    const p=[];
    for(const [,values,n] of channels)for(let k=0;k<n;k++)p.push(values[n*i+k]);
    points[i]=p;
    return p;
  }
  function write(p) {
    if(index.has(p))return index.get(p);
    const i=index.size;
    index.set(p,i);
    let at=0;
    for(const [key,,n] of channels)for(let j=0;j<n;j++)data[key].push(p[at++]);
    return i;
  }
  let changed=false;
  for(let i=0;i<indices.length;i+=3){
    const a=read(indices[i]),b=read(indices[i+1]),c=read(indices[i+2]);
    const triangle=[a,b,c];
    let parts=[triangle];
    for(const cut of cuts) {
      if(Math.min(a[1],b[1],c[1])>=cut.high||Math.max(a[1],b[1],c[1])<=cut.low||
         Math.min(a[0],b[0],c[0])>=cut.maxX||Math.max(a[0],b[0],c[0])<=cut.minX||
         Math.min(a[2],b[2],c[2])>=cut.maxZ||Math.max(a[2],b[2],c[2])<=cut.minZ)continue;
      const next=[];
      for(const part of parts)subtract(part,cut.planes,next);
      parts=next;
      if(!parts.length)break;
    }
    if(parts.length!==1||parts[0]!==triangle)changed=true;
    for(const poly of parts){
      const first=write(poly[0]);
      for(let k=2;k<poly.length;k++)data.indices.push(first,write(poly[k-1]),write(poly[k]));
    }
  }
  if(!changed)return mesh;
  mesh.isVisible=false;
  if(data.indices.length===0)return null;
  const visual=new B.Mesh(mesh.name+'-glazed',mesh.getScene());
  data.applyToMesh(visual);
  visual.material=mesh.material;
  visual.metadata=mesh.metadata;
  visual.isPickable=false;
  visual.receiveShadows=mesh.receiveShadows;
  visual.computeWorldMatrix(true);visual.freezeWorldMatrix();
  return visual;
}
