import { streetSurfaces } from './street-surfaces.js';
// Presentation only: no asset, geometry, collision or NPC data changes.
export function renderScale(quality, deviceRatio = 1) {
  return quality === 'low' ? 1 : 1 / Math.min(deviceRatio || 1, 2);
}
export function createMiniatureLight(B, scene) {
  scene.clearColor = new B.Color4(.64,.78,.87,1);
  scene.fogMode = B.Scene.FOGMODE_LINEAR; scene.fogStart = 42; scene.fogEnd = 255;
  scene.fogColor = new B.Color3(.77,.85,.89);
  const fill=new B.HemisphericLight('soft-sky',new B.Vector3(0,1,0),scene);
  fill.intensity=.86;fill.diffuse=new B.Color3(.72,.86,1);fill.groundColor=new B.Color3(.53,.51,.49);
  // 28 degree elevation, illumination from the southwest towards the facade.
  const sun=new B.DirectionalLight('afternoon-sun',new B.Vector3(.766,-.47,-.438),scene);
  sun.position=sun.direction.scale(-75);sun.diffuse=new B.Color3(1,.86,.67);sun.intensity=2.38;
  sun.shadowMinZ=1;sun.shadowMaxZ=180;sun.shadowFrustumSize=90;sun.autoUpdateExtends=false;
  const skyTexture=new B.DynamicTexture('clear-day-sky',{width:1024,height:512},scene,true);
  daylight(skyTexture.getContext(),1024,512);skyTexture.update();
  const skyMat=new B.StandardMaterial('sky-unlit',scene);skyMat.disableLighting=true;
  skyMat.emissiveTexture=skyTexture;skyMat.backFaceCulling=false;skyMat.fogEnabled=false;
  const sky=B.MeshBuilder.CreateSphere('clear-sky',{diameter:600,segments:16},scene);
  sky.material=skyMat;sky.infiniteDistance=true;sky.isPickable=false;
  return sun;
}
export function createRenderPipeline(B,scene,engine,camera) {
  // Keep tone mapping in the materials. A single LDR pass replaces the
  // full-resolution floating-point buffers, 4x MSAA and sharpening chain.
  const aa=new B.FxaaPostProcess('street-fxaa',1,camera);
  const image=scene.imageProcessingConfiguration;
  image.toneMappingEnabled=true;image.toneMappingType=B.ImageProcessingConfiguration.TONEMAPPING_ACES;
  image.contrast=1.1;image.exposure=1.05;
  let filtered=true;
  function quality(value) {
    engine.setHardwareScalingLevel(renderScale(value,window.devicePixelRatio));
    if(filtered !== (value!=='low')){
      filtered=!filtered;
      if(filtered)camera.attachPostProcess(aa);
      else camera.detachPostProcess(aa);
    }
    engine.resize();
  }
  quality('standard');return {quality,get antialias(){return filtered?'FXAA':'AA 꺼짐';}};
}
export function finishMiniature(B, scene, sun, surfaces) {
  streetSurfaces(B,scene,surfaces);
  for(const material of scene.materials) {
    if(material.name==='Miniature_matte_vertex_color') { material.roughness=.9;material.metallic=0; }
    if(material.name.startsWith('Miniature_sign_atlas')) { material.roughness=.82;material.metallic=0; }
    for(const texture of material.getActiveTextures()) {
      texture.anisotropicFilteringLevel=Math.min(scene.getEngine().getCaps().maxAnisotropy || 1,16);
      if(texture.updateSamplingMode) texture.updateSamplingMode(B.Texture.TRILINEAR_SAMPLINGMODE);
    }
  }
  const shadows=new B.ShadowGenerator(2048,sun);
  shadows.usePercentageCloserFiltering=true;shadows.filteringQuality=B.ShadowGenerator.QUALITY_LOW;
  shadows.bias=.0005;shadows.normalBias=.025;shadows.setDarkness(.055);
  for(const mesh of surfaces) {
    mesh.receiveShadows=true;
    if(mesh.name.startsWith('Shinyeong') && mesh.material?.alpha===1 && mesh.material.transparencyMode!==B.Material.MATERIAL_ALPHABLEND) shadows.addShadowCaster(mesh,false);
    mesh.computeWorldMatrix(true);mesh.freezeWorldMatrix();
  }
  shadows.getShadowMap().refreshRate=B.RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  return shadows;
}

// A small, seamless sky panorama. Five octaves of periodic value noise are
// evaluated only during load; there is no animated shader or per-frame canvas work.
function daylight(context,w,h) {
  let seed=1959;
  const values=Float32Array.from({length:256*256},()=>((seed=Math.imul(seed,16807)>>>0)/4294967296));
  function noise(u,v,n){
    const x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y);
    const a=x-i,b=y-j,t=a*a*(3-2*a),s=b*b*(3-2*b);
    const index=256*(j&255),next=256*((j+1)&255),p=i%n,q=(i+1)%n;
    return (1-s)*((1-t)*values[index+p]+t*values[index+q])+s*((1-t)*values[next+p]+t*values[next+q]);
  }
  const image=context.createImageData(w,h);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const v=Math.max(0,j/h-.5), u=i/w;
    const ramp=1-Math.exp(-v*7);
    let n=0;
    if(v>0&&v<.34)for(let k=0;k<5;k++)n+=noise(u,v*1.65,12<<k)*(.52/(1<<k));
    const cloud=Math.min(1,Math.max(0,(n-.49)*4))*Math.min(1,v*15,(.34-v)*10)*.78;
    const f=4*(j*w+i);
    for(let channel=0;channel<3;channel++){
      const base=[226,238,248][channel]-ramp*[176,128,53][channel];
      image.data[f+channel]=base+(252-base)*cloud;
    }
    image.data[f+3]=255;
  }
  context.putImageData(image,0,0);
}
