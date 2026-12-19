import test from 'node:test';
import assert from 'node:assert/strict';
import B from 'babylonjs';
import {createCharacter} from '../web/citizens.js';

function sample(mesh,x,y,z){
  const p=mesh.getVerticesData('position'),c=mesh.getVerticesData('color');
  let nearest=.006,at=-1;
  for(let i=0;i<p.length;i+=3){
    const d=Math.hypot(p[i]-x,p[i+1]-y,p[i+2]-z);
    if(d<nearest){nearest=d;at=i;}
  }
  assert.ok(at>=0,'missing head landmark');
  const j=at/3*4;
  return {red:c[j]/c[j+1],blue:c[j+2]/c[j+1],depth:p[at+2]};
}

test('facial colour follows anatomy across skin tones and stays attached through gaze, smiling and blinking',t=>{
  const engine=new B.NullEngine();
  t.after(()=>engine.dispose());
  const scene=new B.Scene(engine);
  scene.useRightHandedSystem=true;
  for(const [name,skin,variant] of [
    ['citizen-1','#d9a782',0],['citizen-2','#b77d61',4],['citizen-3','#edc3a1',5]
  ]){
    const {body,express}=createCharacter(B,scene,name,skin,undefined,variant);
    const forehead=sample(body,0,1.659,.103);
    const nose=sample(body,0,1.59,.122);
    for(const side of [-1,1]){
      const cheek=sample(body,side*.04,1.59,.093);
      const lowerLid=sample(body,side*.032,1.605,.096);
      const ear=sample(body,side*.085,1.595,.013);
      assert(cheek.red>forehead.red*1.04&&ear.red>forehead.red);
      assert(lowerLid.blue>forehead.blue*1.04);
      assert(nose.depth-cheek.depth>.021&&nose.depth-cheek.depth<.038);
    }
    const rest=body.getVerticesData('color').slice();
    for(const seconds of [2.24,8.89,16.49]){
      express(seconds,1);
      assert.deepEqual(body.getVerticesData('color'),rest);
    }
    express(17,144);
    assert.deepEqual(body.getVerticesData('color'),rest);
  }
});
