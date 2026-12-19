import { createLookFilter } from './follow-camera.js';

// Pointer capture belongs to the current play session, never to a menu or shop.
export function createViewMode({canvas, camera, doc=document, dragOnly=false, onChange=()=>{}, onError=()=>{}, onUnlock=()=>{}}) {
  const look = createLookFilter(camera);
  let enabled=false, mode='cursor', wanted=false, generation=0;
  function apply(next, locked=false) {
    // Both the request promise and pointerlockchange can report the same capture.
    if(next==='screen' && mode===next)return;
    mode=next;
    camera.detachControl();camera.cameraDirection.setAll(0);look.reset();
    if(enabled && next==='screen') camera.attachControl(canvas,true);
    onChange({mode,locked});
  }
  function cursor() {
    generation++;wanted=false;apply('cursor');
    if(doc.pointerLockElement===canvas) doc.exitPointerLock?.();
  }
  async function lockMouse(request) {
    try {
      await canvas.requestPointerLock({unadjustedMovement:true});
    } catch (error) {
      // Only retry when raw mouse input is unsupported, never after denial.
      if(error?.name!=='NotSupportedError') throw error;
      if(request===generation && enabled && wanted) await canvas.requestPointerLock();
    }
  }
  async function screen() {
    if(!enabled)return;
    const request=++generation;wanted=true;
    if(dragOnly || !canvas.requestPointerLock) {apply('screen');return;}
    try {
      await lockMouse(request);
      if(request!==generation || !enabled || !wanted) {
        if((!enabled || !wanted) && doc.pointerLockElement===canvas)doc.exitPointerLock?.();return;
      }
      if(doc.pointerLockElement===canvas)apply('screen',true);
    } catch {
      if(request!==generation)return;
      wanted=false;apply('cursor');onError('마우스 고정을 시작하지 못했습니다. C 또는 화면 모드 버튼으로 다시 시도해 주세요.');
    }
  }
  function changed() {
    if(doc.pointerLockElement===canvas) {
      if(enabled && wanted)apply('screen',true);
      else doc.exitPointerLock?.();
    } else {
      // Browsers can consume Escape themselves when they release pointer lock.
      const nativeUnlock=enabled && wanted && mode==='screen';
      generation++;wanted=false;apply('cursor');
      if(nativeUnlock)onUnlock();
    }
  }
  doc.addEventListener('pointerlockchange',changed);
  return { get mode(){return mode;},
    updateLook:look.update, resetLook:look.reset,
    setEnabled(value){enabled=value;cursor();},screen,cursor,
    toggle(){return mode==='screen'?cursor():screen();},
    dispose(){enabled=false;cursor();doc.removeEventListener('pointerlockchange',changed);}
  };
}
