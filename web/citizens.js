import { createWalker } from './walker.js';

// Original procedural characters: no third-party models or paid runtime services.
// One shared vertex-colour material; rigid parts merged before animation.
function createCharacter(B, scene, name, skin = '#d9a782', coat = '#526c7d') {
  const material = new B.StandardMaterial(`${name}-matte`, scene);
  material.diffuseColor = B.Color3.White(); material.specularColor = B.Color3.Black();
  function shape(kind, options, xyz, color, scale) {
    const mesh = B.MeshBuilder[kind]('citizen-part', options, scene);
    mesh.position.set(...xyz); if (scale) mesh.scaling.set(...scale);
    const c = B.Color3.FromHexString(color), colors = [];
    for (let i = 0; i < mesh.getTotalVertices(); i++) colors.push(c.r, c.g, c.b, 1);
    mesh.setVerticesData(B.VertexBuffer.ColorKind, colors);
    mesh.material = material; mesh.isPickable = false;
    return mesh;
  }
  function ball(xyz, color, scale) { return shape('CreateSphere', { diameter: 1, segments: 10 }, xyz, color, scale); }
  function group(parts, name, parent, xyz = [0, 0, 0]) {
    const mesh = B.Mesh.MergeMeshes(parts, true, true, undefined, false, false);
    mesh.name = name; mesh.parent = parent; mesh.position.set(...xyz);
    mesh.material = material; mesh.isPickable = false; mesh.receiveShadows = true;
    return mesh;
  }
  // Each section gives height, half-width, depth and fore/aft offset.
  // Contiguous rings let trousers, cuffs and shoulders meet at the animation pivots.
  function form(sections,color,x=0,n=12) {
    const positions=[],indices=[],colors=[],c=B.Color3.FromHexString(color);
    sections.forEach(([y,w,d,z=0],j)=>{
      for(let k=0;k<n;k++){
        const a=k*Math.PI*2/n,i=j*n+k,v=j*n+(k+1)%n;
        positions.push(x+w*Math.cos(a),y,z+d*Math.sin(a));
        colors.push(c.r,c.g,c.b,1);
        if(j) indices.push(i-n,v-n,i,i,v-n,v);
        if(k>0 && k<n-1){
          if(!j)indices.push(0,v,i);
          if(j===sections.length-1)indices.push(j*n,i,v);
        }
      }
    });
    const mesh=new B.Mesh('tailored-piece',scene), data=new B.VertexData();
    data.positions=positions;data.indices=indices;data.colors=colors;data.normals=[];
    data.uvs=new Float32Array(positions.length/3*2); // same attributes as the merged sphere parts
    B.VertexData.ComputeNormals(positions,indices,data.normals);
    data.applyToMesh(mesh);mesh.material=material;mesh.isPickable=false;
    return mesh;
  }
  const pony=name==='citizen-2',cap=name==='citizen-1';
  const ink='#302b2c',pants=pony?'#4b413e':'#354457',sole='#e9e4d9';
  const jacket=coat, hair=pony?'#4a332f':'#292529';
  const root = new B.TransformNode(name, scene);
  const parts=[
    form([[.79,.16,.1],[.87,.186,.128],[.98,.17,.115]],pants),
    form([[.89,.18,.124],[.915,.204,.145],[1.02,.191,.132],[1.23,.211,.151],[1.32,.229,.13],[1.37,.175,.116],[1.407,.086,.095]],jacket),
    form([[1.35,.065,.074],[1.5,.064,.065,.01]],skin),
    form([[1.428,.049,.052,.052],[1.45,.084,.092,.034],[1.515,.119,.12,.018],[1.60,.125,.134],[1.68,.115,.11],[1.719,.08,.08]],skin,0,18),
    form([[1.48,.079,.062,-.065],[1.55,.128,.095,-.052],[1.67,.142,.121,-.032],[1.73,.112,.101,-.019],[1.758,.061,.057,-.02]],hair),
    ball([0,1.69,.01],hair,[.287,.167,.278]),
    ball([-.061,1.666,.091],hair,[.149,.115,.111]),
    ball([.029,1.686,.107],hair,[.17,.085,.096]),
    ball([0,1.546,.14],skin,[.03,.032,.027]),
    ball([0,1.499,.138],'#934c40',[.043,.006,.008]),
    form([[1.35,.106,.108],[1.383,.138,.115,-.023],[1.406,.092,.102,-.023]],jacket)
  ];
  for(const sign of [-1,1]){
    parts.push(
      ball([sign*.121,1.545,-.002],skin,[.043,.063,.037]),
      ball([sign*.049,1.57,.129],ink,[.022,.031,.013]),
      ball([sign*.049,1.598,.126],hair,[.049,.011,.012]),
      ball([sign*.045,1.576,.135],sole,[.007,.008,.004])
    );
  }
  if(pony)parts.push(ball([0,1.61,-.158],hair,[.145,.149,.125]),ball([0,1.481,-.167],hair,[.14,.265,.108]));
  if(cap)parts.push(ball([0,1.705,0],'#274a48',[.307,.168,.305]),ball([0,1.664,.117],'#2d5655',[.305,.032,.23]));
  if(pony) {
    const pack='#9f6f4e';
    for(const x of [-.13,.13])parts.push(form([[1.02,.024,.023,.102],[1.26,.023,.024,.129],[1.37,.025,.12],[1.385,.022,.059]],pack,x,8));
    parts.push(
      form([[.893,.118,.069,-.177],[.942,.169,.111,-.183],[1.229,.155,.097,-.172],[1.283,.117,.077,-.169],[1.299,.07,.051,-.161]],pack),
      form([[.94,.097,.017,-.282],[.97,.141,.049,-.274],[1.084,.143,.043,-.274],[1.106,.121,.021,-.273]],'#bc8f64'),
      form([[1.066,.129,.024,-.294],[1.075,.124,.022,-.295]],'#151a21'),
      ball([0,1.18,-.27],'#b58755',[.073,.039,.015])
    );
  }
  const body=group(parts,'citizen-body',root);
  const arms=[-1,1].map(sign=>group([
    form([[-.369,.064,.063,.003],[-.28,.064,.07],[-.184,.066,.071],[-.04,.08,.081],[.023,.069,.078],[.066,.039,.045]],jacket),
    form([[-.525,.042,.047,.045],[-.439,.056,.058,.022],[-.297,.065,.064]],skin),
    ball([0,-.562,.064],skin,[.088,.143,.102])
  ],'citizen-arm',root,[sign*.218,1.307,0]));
  const legs=[-1,1].map(sign=>{
    const thigh=group([
      form([[-.422,.069,.074],[-.36,.079,.08,.01],[-.166,.088,.09],[.022,.094,.112],[.065,.086,.084]],pants)
    ],'citizen-thigh',root,[sign*.093,.85,0]);
    const shin=group([
      form([[-.372,.062,.068],[-.339,.067,.071],[-.31,.061,.064],[-.156,.076,.073,-.01],[-.023,.072,.077],[.026,.068,.07]],pants),
      form([[-.465,.081,.141,.051],[-.431,.082,.141,.05],[-.425,.08,.133,.05]],sole),
      form([[-.431,.078,.136,.051],[-.39,.073,.132,.047],[-.366,.061,.099,.011],[-.34,.056,.07]],'#bec4c4')
    ],'citizen-shin',thigh,[0,-.38,0]);
    return {thigh,shin};
  });

  return { root, body, arms, legs };
}

// Authored in +Z. The single skinned mesh shares the same route, collision
// capsule and yielding logic as the other pedestrians.
export async function loadResident(B,scene){
  const asset=await B.SceneLoader.ImportMeshAsync('','./assets/','green-jacket.glb',scene);
  const walk=asset.animationGroups.find(group=>group.name==='GuilWalk');
  const body=asset.meshes.find(mesh=>mesh.skeleton);
  const lashes=asset.transformNodes.find(n=>n.name==='Lashes');
  if(!body || !walk || !lashes)throw Error('Incomplete pedestrian rig');
  const root=new B.TransformNode('green-jacket',scene);
  asset.meshes[0].parent=root;
  body.receiveShadows=true;
  body.isPickable=false;
  body.checkCollisions=false;
  const stride=1.12;
  const identity=B.Quaternion.Identity();
  const pelvis=asset.transformNodes.find(n=>n.name==='Pelvis');
  const rotators=walk.targetedAnimations.filter(t=>t.animation.targetProperty==='rotationQuaternion').map(t=>t.target);
  // The animation clock advances with ground travel, not wall time.
  walk.stop();walk.start(true);walk.pause();
  let phase=.125,weight=0,time=0;
  function animate(distance,dt){
    time+=dt;
    weight=B.Scalar.Clamp(weight+dt*(distance>.00001?6:-5),0,1);
    phase=(phase+distance/stride)%1;
    walk.goToFrame(walk.from+phase*(walk.to-walk.from));
    if(weight<1){
      for(const node of rotators){
        const q=node.rotationQuaternion;
        B.Quaternion.SlerpToRef(identity,q,weight,q);
      }
      pelvis.position.x*=weight;
      pelvis.position.y=.86+weight*(pelvis.position.y-.86);
    }
    lashes.scaling.y=Math.min(1,.08+Math.abs(time%3.71-2.12)*15);
  }
  return {root,body,animate};
}

export function createCitizens(B, scene, surfaces, resident=null) {
  const shadowMaterial = new B.StandardMaterial('citizen-contact-shadow', scene);
  shadowMaterial.diffuseColor = new B.Color3(.16, .22, .19);
  shadowMaterial.alpha = .34; shadowMaterial.disableLighting = true; shadowMaterial.backFaceCulling = false;
  shadowMaterial.emissiveColor = shadowMaterial.diffuseColor;
  // One shared falloff for all pedestrians, with no per-frame texture updates.
  if (scene.getEngine().getRenderingCanvas()) {
    const texture = new B.DynamicTexture('foot-shadow', 64, scene, false);
    const context = texture.getContext();
    const fade = context.createRadialGradient(32,32,0,32,32,32);
    fade.addColorStop(0, '#fffffffa');
    fade.addColorStop(.42, '#ffffffa0');
    fade.addColorStop(1, '#ffffff00');
    context.fillStyle = fade;
    context.fillRect(0,0,64,64);
    texture.hasAlpha = true;
    texture.update();
    shadowMaterial.diffuseTexture = texture;
    shadowMaterial.useAlphaFromDiffuseTexture = true;
    shadowMaterial.alpha = .55;
    shadowMaterial.transparencyMode = B.Material.MATERIAL_ALPHABLEND;
  }
  const citizens = [];
  const skins = ['#d9a782', '#b77d61', '#edc3a1'];
  const coats = ['#5d837a', '#b77758', '#627e9c'];
  function addContactShadow(root) {
    const shadow = B.MeshBuilder.CreateDisc('citizen-shadow', { radius: .43, tessellation: 16 }, scene);
    shadow.rotation.x = Math.PI / 2; shadow.material = shadowMaterial;
    shadow.isPickable = false; shadow.parent = root; shadow.position.y = .014; shadow.scaling.y = root === resident?.root ? 1.25 : .92;
  }
  for (let i = 0; i < 3; i++) {
    const actor=i===1 && resident ? resident : createCharacter(B, scene, `citizen-${i + 1}`, skins[i], coats[i]);
    const {root,body,arms,legs,animate}=actor;
    addContactShadow(root);
    const x = [-23.25, -24.35, -22.3][i];
    const minZ = [-8.1, -7, -8.5][i], maxZ = [9, 7.8, 5.6][i];
    const start = [-5, 2, 5.6][i];
    const walker = createWalker(B, scene, surfaces, [x, .12, start], { radius: .23 });
    root.position.copyFrom(walker.body.position);
    root.rotation.y=i===1?Math.PI:0;
    citizens.push({ root, body, arms, legs, animate, walker, x, minZ, maxZ,
      direction: i === 1 ? -1 : 1, speed: animate ? 1.12 : .75 + i * .08, phase: i * 2, pause: i === 2 ? 2 : 0, walked: 0 });
  }
  function update(dt, player, onTour=false) {
    if(dt<=0)return;
    // All three paths are on this one block.
    const nearby=Math.abs(player.x+23)<145 && Math.abs(player.z)<145;
    for (const person of citizens) {
      if(person.root.isEnabled()!==nearby)person.root.setEnabled(nearby);
      if(!nearby)continue;
      const pos = person.walker.body.position;
      const aheadZ = pos.z + person.direction * .6;
      const nearPlayer = Math.hypot(player.x - pos.x, player.z - aheadZ) < .9;
      // At a crossing the guided walker cannot steer around a waiting pedestrian.
      // Let the citizen walk away along their own path, keeping both collision checks.
      const yieldToTour = onTour && nearPlayer && Math.hypot(player.x-pos.x,player.z-pos.z)<.84;
      if (yieldToTour && (player.z-pos.z)*person.direction>0) person.direction*=-1;
      let distance = 0;
      if (person.pause > 0) person.pause -= dt;
      else if (!nearPlayer || yieldToTour) {
        const end = person.direction > 0 ? person.maxZ : person.minZ;
        const step = person.direction * Math.min(Math.abs(end - pos.z), dt * person.speed);
        distance = person.walker.move(0, step);
        if (Math.abs(pos.z - end) < .06 || (Math.abs(step)>.0001 && distance < .0001)) { person.direction *= -1; person.pause = 1.6; }
      }
      person.walked += distance;
      person.root.position.copyFrom(pos);
      if(person.animate){
        const target=person.direction>0?0:Math.PI;
        const turn=B.Scalar.Clamp(target-person.root.rotation.y,-dt*3.4,dt*3.4);
        person.root.rotation.y+=turn;
        person.animate(distance,dt);
        continue;
      }
      person.phase += distance * 8;
      const stride = distance > .0001 ? Math.sin(person.phase) * .38 : 0;
      person.arms[0].rotation.x = -stride * .8; person.arms[1].rotation.x = stride * .8;
      person.legs.forEach(({ thigh, shin }, index) => {
        thigh.rotation.x = index === 0 ? stride : -stride;
        shin.rotation.x = Math.max(0, (index === 0 ? -stride : stride)) * 1.15;
      });
      person.root.rotation.y = person.direction > 0 ? 0 : Math.PI;
      person.body.position.y = distance > .0001 ? Math.abs(Math.sin(person.phase)) * .012 : 0;
    }
  }
  function blocks(position, dx, dz) {
    return citizens.some(({ walker }) => {
      const p = walker.body.position;
      const before = Math.hypot(position.x - p.x, position.z - p.z);
      const after = Math.hypot(position.x + dx - p.x, position.z + dz - p.z);
      return after < .64 && after < before;
    });
  }
  return { citizens, update, blocks };
}
