// Pointer capture belongs to the current play session, never to a menu or shop.
export function createViewMode({canvas, camera, doc=document, dragOnly=false, onChange=()=>{}, onError=()=>{}}) {
  let enabled=false, mode='cursor', wanted=false, generation=0, releasedAt=-Infinity;
  function apply(next, locked=false) {
    mode=next;
    camera.detachControl();camera.cameraDirection.setAll(0);camera.cameraRotation.setAll(0);
    if(enabled && next==='screen') camera.attachControl(canvas,true);
    onChange({mode,locked});
  }
  function cursor() {
    generation++;wanted=false;apply('cursor');
    if(doc.pointerLockElement===canvas) doc.exitPointerLock?.();
  }
  async function screen() {
    if(!enabled)return;
    const request=++generation;wanted=true;
    if(dragOnly || !canvas.requestPointerLock) {apply('screen');return;}
    try {
      await canvas.requestPointerLock();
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
      if(mode==='screen')releasedAt=Date.now();
      generation++;wanted=false;apply('cursor');
    }
  }
  doc.addEventListener('pointerlockchange',changed);
  return { get mode(){return mode;}, get justReleased(){return Date.now()-releasedAt<200;},
    setEnabled(value){enabled=value;cursor();},screen,cursor,
    toggle(){return mode==='screen'?cursor():screen();},
    dispose(){enabled=false;cursor();doc.removeEventListener('pointerlockchange',changed);}
  };
}
