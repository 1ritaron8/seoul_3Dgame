// Eye position follows the colliding body. Ease small kerb steps over a
// fraction of a second, but keep horizontal movement and mouse aim immediate.
export function followWalker(camera,walker,dt){
  const foot=walker.body.position;
  const y=foot.y+walker.eyeHeight;
  const delta=y-camera.position.y;
  camera.position.set(foot.x,Math.abs(delta)>.31?y:y-delta*Math.exp(-21*dt),foot.z);
  camera.rotation.x=Math.max(-1.34,Math.min(1.39,camera.rotation.x));
}
