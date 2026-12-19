import { streetSurfaces } from './street-surfaces.js';
import { shadeLandmark } from './daylight.js';
import { applyShopSigns } from './shop-signs.js';
// Presentation only: no asset, geometry, collision or NPC data changes.
export function renderScale(quality, deviceRatio = 1) {
  return quality === 'low' ? 1 : 1 / Math.min(deviceRatio || 1, 2);
}
export function createMiniatureLight(B, scene) {
  // Keep the horizon and distance haze in the same cool daylight palette.
  scene.clearColor = new B.Color4(.681,.766,.822,1);
  scene.fogMode = B.Scene.FOGMODE_LINEAR; scene.fogStart = 60; scene.fogEnd = 262;
  scene.fogColor = new B.Color3(.681,.766,.822);
  const fill=new B.HemisphericLight('soft-sky',new B.Vector3(0,1,0),scene);
  // Neutral bounce keeps north-facing doors and the shaded side of cars legible.
  fill.intensity=.81;fill.diffuse=new B.Color3(.754,.892,1);
  fill.groundColor=new B.Color3(.695,.621,.581);
  fill.specular.set(.17,.214,.25);
  // Light rakes across the west shops and the approach, instead of flattening both walls.
  const sun=new B.DirectionalLight('afternoon-sun',new B.Vector3(.49,-.79,.39).normalize(),scene);
  sun.position=sun.direction.scale(-105).add(new B.Vector3(7,4,4));
  sun.diffuse=new B.Color3(1,.915,.793);sun.intensity=1.54;
  sun.specular.set(1,.943,.858);
  sun.shadowMinZ=1;sun.shadowMaxZ=210;sun.shadowFrustumSize=118;sun.autoUpdateExtends=false;
  const skyTexture=new B.DynamicTexture('clear-day-sky',{width:2048,height:1024},scene,true);
  paintDaySky(skyTexture.getContext(),2048,1024,sun.direction);
  skyTexture.wrapV=B.Texture.CLAMP_ADDRESSMODE;
  skyTexture.update();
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
  image.contrast=1.078;image.exposure=1.195;
  let filtered=true, lastWidth, lastHeight, lastScale;
  function quality(value) {
    scene.metadata ??= {};
    scene.metadata.streetQuality=value;
    const scale=renderScale(value,window.devicePixelRatio);
    // setHardwareScalingLevel already resizes the drawing buffer.
    if(scale!==lastScale || innerWidth!==lastWidth || innerHeight!==lastHeight){
      engine.setHardwareScalingLevel(scale);
      lastScale=scale;lastWidth=innerWidth;lastHeight=innerHeight;
    }
    if(filtered !== (value!=='low')){
      filtered=!filtered;
      if(filtered)camera.attachPostProcess(aa);
      else camera.detachPostProcess(aa);
    }
  }
  quality('standard');return {quality,get antialias(){return filtered?'FXAA':'AA 꺼짐';}};
}
export function finishMiniature(B, scene, sun, surfaces,district=false) {
  streetSurfaces(B,scene,surfaces,district);
  applyShopSigns(B,scene);
  shadeLandmark(B,surfaces);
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
  shadows.bias=.00032;shadows.normalBias=.021;shadows.setDarkness(.125);
  for(const mesh of surfaces) {
    mesh.receiveShadows=true;
    if(mesh.name.startsWith('Shinyeong') && mesh.material?.alpha===1 && mesh.material.transparencyMode!==B.Material.MATERIAL_ALPHABLEND) shadows.addShadowCaster(mesh,false);
    mesh.computeWorldMatrix(true);mesh.freezeWorldMatrix();
  }
  shadows.getShadowMap().refreshRate=B.RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  return shadows;
}

// The sphere uses +X at u=0, -Z at u=.25. Evaluate clouds on a horizontal
// layer in world direction, so they converge towards the horizon instead of
// stretching in long camera-facing bands. Draw once, without a sky shader.
export function paintDaySky(context,w,h,light) {
  let seed=1959;
  const values=Float32Array.from({length:256*256},()=>((seed=Math.imul(seed,16807)>>>0)/4294967296));
  function noise(x,y){
    const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j;
    const t=a*a*(3-2*a),s=b*b*(3-2*b);
    const p=i&255,q=(i+1)&255,r=(j&255)<<8,R=((j+1)&255)<<8;
    return (1-s)*(values[r+p]*(1-t)+values[r+q]*t)+s*(values[R+p]*(1-t)+values[R+q]*t);
  }
  const saturate=x=>Math.min(1,Math.max(0,x));
  const image=context.createImageData(w,h),pixels=image.data;
  const east=new Float32Array(w),south=new Float32Array(w);
  for(let i=0;i<w;i++){
    const a=2*Math.PI*i/w;
    east[i]=Math.cos(a);south[i]=-Math.sin(a);
  }
  for(let j=0;j<h;j++){
    const elev=Math.max(0,j/h-.5)*Math.PI;
    const y=Math.sin(elev),r=Math.cos(elev),layer=3.8*r/(.09+y);
    const blue=1-Math.exp(-y*3.18),visibility=saturate((y-.035)*6);
    for(let i=0;i<w;i++){
      const dx=east[i],dz=south[i],f=4*(j*w+i);
      const sun=Math.max(0,-(dx*light.x+dz*light.z)*r-light.y*y);
      const corona=Math.exp((sun-1)*14),aureole=Math.exp((sun-1)*125);
      const warmth=corona*.77+aureole*1.12+sun*sun*.17;
      let cloud=0,white=0;
      if(visibility>0){
        const x=layer*dx,z=layer*dz;
        const u=x+noise(x*.75,z*.75)*.65,v=z+noise(x*.71+23,z*.71)*.6;
        let a=u,b=v,amount=0,gain=.49;
        for(let k=0;k<6;k++){
          amount+=noise(a,b)*gain;
          const c=a*1.62-b*1.24;
          b=a*1.24+b*1.62;a=c;gain*=.52;
        }
        const coverage=saturate((amount-.504)*4.5);
        const litEdge=noise(u+.25*light.x,v+.25*light.z)-noise(u-.25*light.x,v-.25*light.z);
        cloud=coverage*(1.4-.42*coverage)*visibility*.83;
        white=251-coverage*44+litEdge*78+sun*sun*23;
      }
      const air=1-cloud;
      pixels[f]=(201-147*blue+warmth*152)*air+white*cloud;
      pixels[f+1]=(218-98*blue+warmth*110)*air+(white+4)*cloud;
      pixels[f+2]=(231-46*blue+warmth*54)*air+(white+9-sun*sun*8)*cloud;
      pixels[f+3]=255;
    }
  }
  context.putImageData(image,0,0);
}
