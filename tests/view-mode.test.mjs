import test from 'node:test';
import assert from 'node:assert/strict';
import {createViewMode} from '../web/view-mode.js';
function fixture() {
 const doc=new EventTarget();doc.pointerLockElement=null;
 doc.exitPointerLock=()=>{doc.pointerLockElement=null;doc.dispatchEvent(new Event('pointerlockchange'));};
 const canvas={requestPointerLock:async()=>{doc.pointerLockElement=canvas;doc.dispatchEvent(new Event('pointerlockchange'));}};
 const camera={attached:false,cameraDirection:{setAll(){}},cameraRotation:{setAll(){}},attachControl(){this.attached=true;},detachControl(){this.attached=false;}};
 const errors=[];const modes=[];
 const control=createViewMode({canvas,camera,doc,onChange:s=>modes.push(s),onError:e=>errors.push(e)});
 return {doc,canvas,camera,control,errors,modes};
}
test('cursor mode frees pointer and disables camera, screen mode captures and menus always release',async()=>{
 const f=fixture();f.control.setEnabled(true);assert.equal(f.control.mode,'cursor');assert(!f.camera.attached);
 await f.control.screen();assert.equal(f.doc.pointerLockElement,f.canvas);assert(f.camera.attached);
 f.control.cursor();assert.equal(f.doc.pointerLockElement,null);assert.equal(f.control.mode,'cursor');assert(!f.camera.attached);
 await f.control.screen();f.control.setEnabled(false);assert.equal(f.doc.pointerLockElement,null);assert(!f.camera.attached);
 await f.control.screen();assert.equal(f.doc.pointerLockElement,null);
 f.control.dispose();
});
test('rejected pointer lock remains usable and delayed capture cannot capture an open modal',async()=>{
 const f=fixture();f.control.setEnabled(true);
 f.canvas.requestPointerLock=async()=>{throw new Error('denied');};await f.control.screen();
 assert.equal(f.control.mode,'cursor');assert.equal(f.errors.length,1);assert(!f.camera.attached);
 let release;f.canvas.requestPointerLock=()=>new Promise(resolve=>{release=()=>{f.doc.pointerLockElement=f.canvas;f.doc.dispatchEvent(new Event('pointerlockchange'));resolve();};});
 const pending=f.control.screen();f.control.setEnabled(false);release();await pending;
 assert.equal(f.doc.pointerLockElement,null);assert(!f.camera.attached);assert.equal(f.control.mode,'cursor');f.control.dispose();
});
