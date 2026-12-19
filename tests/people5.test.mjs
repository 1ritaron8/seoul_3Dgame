import test from 'node:test';
import assert from 'node:assert/strict';
import B from 'babylonjs';
import {createCharacter,stridePose} from '../web/citizens.js';

test('street outfits change geometry while keeping the previous seven rigid pieces and one matte draw material',()=>{
  const engine=new B.NullEngine();
  try{
    const scene=new B.Scene(engine),shapes=new Set();
    for(const [i,n] of [3,2,1,2,3,1].entries()){
      const actor=createCharacter(B,scene,'citizen-'+n,undefined,undefined,i+1);
      const pieces=actor.root.getChildMeshes();
      assert.equal(pieces.length,7);
      assert.ok(pieces.every(m=>m.material===actor.body.material&&!m.checkCollisions&&!m.isPickable));
      assert.ok(pieces.reduce((sum,m)=>sum+m.getTotalIndices()/3,0)<=7500);
      for(const mesh of pieces){
        const p=mesh.getVerticesData('position'),c=mesh.getVerticesData('color');
        assert.equal(p.length*4,c.length*3);
        assert.ok(p.every(Number.isFinite)&&c.every(Number.isFinite));
        assert.ok(mesh.getVerticesData('normal').every(Number.isFinite));
      }
      const body=actor.body.getVerticesData('position');
      shapes.add(JSON.stringify(body));
      // Adult face within a roughly 24 cm head, including the hair or cap.
      const skull=[];
      for(let j=1;j<body.length;j+=3)if(body[j]>1.51)skull.push(body[j]);
      assert.ok(Math.max(...skull)>1.74&&Math.max(...skull)<1.79);
    }
    assert.equal(shapes.size,6);
  }finally{engine.dispose();}
});

test('shoe vertices stay grounded through a full stride, braking and rest without moving the route anchor',()=>{
  const engine=new B.NullEngine();
  try{
    const scene=new B.Scene(engine);scene.useRightHandedSystem=true;
    const actor=createCharacter(B,scene,'citizen-1');
    actor.root.position.set(-23.25,.12,4.1);
    actor.root.rotation.y=1.216;
    const start=actor.root.position.clone();
    function sole(mesh){
      const m=mesh.computeWorldMatrix(true).m,p=mesh.getVerticesData('position');
      let y=Infinity;
      for(let j=0;j<p.length;j+=3)y=Math.min(y,m[1]*p[j]+m[5]*p[j+1]+m[9]*p[j+2]+m[13]);
      return y-.12;
    }
    for(const weight of [1,.65,.21,0]){
      for(let i=0;i<96;i++){
        stridePose(actor,Math.PI*2*i/96,weight);
        const floor=Math.min(...actor.legs.map(l=>sole(l.shin)));
        assert.ok(floor>=0&&floor<=.0051,'sole clearance '+floor);
        assert.ok(actor.root.position.equals(start));
        assert.equal(actor.root.rotation.y,1.216);
      }
    }
    assert.equal(actor.legs[0].thigh.rotation.x+0,0);
    assert.equal(actor.legs[1].shin.rotation.x+0,0);
  }finally{engine.dispose();}
});
