import test from 'node:test';
import assert from 'node:assert/strict';
import {createViewMode} from '../web/view-mode.js';
function fixture(onUnlock) {
 const doc=new EventTarget();doc.pointerLockElement=null;
 doc.exitPointerLock=()=>{doc.pointerLockElement=null;doc.dispatchEvent(new Event('pointerlockchange'));};
 const canvas={requestPointerLock:async()=>{doc.pointerLockElement=canvas;doc.dispatchEvent(new Event('pointerlockchange'));}};
 const camera={attached:false,cameraDirection:{setAll(){}},cameraRotation:{setAll(){}},attachControl(){this.attached=true;},detachControl(){this.attached=false;}};
 const errors=[];const modes=[];
 const control=createViewMode({canvas,camera,doc,onUnlock,onChange:s=>modes.push(s),onError:e=>errors.push(e)});
 return {doc,canvas,camera,control,errors,modes};
}
test('screen mode requests unaccelerated input and retries only when unsupported',async()=>{
 const f=fixture();
 const lock=f.canvas.requestPointerLock;
 const calls=[];
 f.control.setEnabled(true);
 f.canvas.requestPointerLock=async options=>{
   calls.push(options);
   if (options) throw new DOMException('unavailable','NotSupportedError');
   return lock();
 };
 await f.control.screen();
 assert.deepEqual(calls,[{unadjustedMovement:true},undefined]);
 assert.equal(f.control.mode,'screen');
 assert.equal(f.errors.length,0);
 f.control.cursor();
 f.canvas.requestPointerLock=async options=>{
   calls.push(options);
   throw new DOMException('denied','NotAllowedError');
 };
 await f.control.screen();
 assert.deepEqual(calls.slice(2),[{unadjustedMovement:true}]);
 assert.equal(f.control.mode,'cursor');
 assert.equal(f.errors.length,1);
 f.control.dispose();
});
test('an unsupported raw input request cannot retry after opening a menu',async()=>{
 const f=fixture();
 let reject,requests=0;
 f.canvas.requestPointerLock=()=>{
   if (++requests===1) return new Promise((_,fail)=>{reject=fail;});
 };
 f.control.setEnabled(true);
 const capture=f.control.screen();
 f.control.setEnabled(false);
 reject(new DOMException('unavailable','NotSupportedError'));
 await capture;
 assert.equal(requests,1);
 assert.equal(f.errors.length,0);
 assert(!f.camera.attached);
 f.control.dispose();
});
test('only native pointer unlock requests a pause, never C or a modal',async()=>{
 let pauses=0;
 const f=fixture(()=>pauses++);
 f.control.setEnabled(true);
 await f.control.screen();
 f.doc.exitPointerLock();
 assert.equal(pauses,1);
 assert.equal(f.control.mode,'cursor');
 await f.control.screen();
 f.control.toggle();
 await f.control.screen();
 f.control.setEnabled(false);
 assert.equal(pauses,1);
 f.control.dispose();
});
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
