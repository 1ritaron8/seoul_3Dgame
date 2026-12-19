import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRenderPipeline, renderScale } from '../web/miniature.js';
import { attachBenchmark, frameStats } from '../web/benchmark.js';
import { coordinateOrigin, coordinateText, mapPoint } from '../web/hud.js';
test('benchmark includes the long tail and computes FPS from elapsed time',()=>{
  const frames=[200,100,...Array(198).fill(10)];
  const stats=frameStats(frames);
  assert.equal(stats.samples,200);
  assert.equal(stats.averageFps,200000/2280);
  assert.equal(stats.low1Fps,2000/300);
  assert.equal(stats.stalls100Ms,2);
  assert.equal(stats.maxFrameMs,200);
  assert.equal(stats.p99FrameMs,10);
  assert.equal(frameStats([1000,...frames]).p99FrameMs,100);
  assert.equal(frameStats([1000,...frames]).low1Fps,3000/1300);
  assert.equal(frameStats([10]).medianFrameMs,10);
  assert.equal(frames[0],200);
  for(const invalid of [[],[0],[NaN],[Infinity],[-1]])assert.throws(()=>frameStats(invalid),RangeError);
});
test('local measurement discards warmup, cancels incomplete samples and retains long pauses',t=>{
  const button=new EventTarget(),output={},quality=new EventTarget(),doc=new EventTarget();
  doc.querySelector=s=>({'#quality':quality,'#benchmark':output,'#measure':button}[s]);
  const win=new EventTarget();
  const saved={document:globalThis.document,window:globalThis.window,innerWidth:globalThis.innerWidth,innerHeight:globalThis.innerHeight};
  Object.assign(globalThis,{document:doc,window:win,innerWidth:1536,innerHeight:730});
  t.after(()=>Object.assign(globalThis,saved));
  let now=0,before,after;
  t.mock.method(performance,'now',()=>now);
  const scene={onBeforeRenderObservable:{add:f=>before=f},onAfterRenderObservable:{add:f=>after=f}};
  const engine={getRenderWidth:()=>1920,getRenderHeight:()=>912};
  class SceneInstrumentation {
    frameTimeCounter={current:4};
    drawCallsCounter={current:105};
  }
  const frame=time=>{now=time;before();after();};
  attachBenchmark({SceneInstrumentation},scene,engine);
  button.dispatchEvent(new Event('click'));
  frame(2999);frame(3000);frame(3100);
  win.dispatchEvent(new Event('resize'));
  assert.equal(button.disabled,false);
  button.dispatchEvent(new Event('click'));
  frame(6100);
  for(let i=1;i<=2900;i++)frame(6100+i*10);
  assert.equal(button.disabled,true);
  frame(36100);
  const result=JSON.parse(output.textContent);
  assert.deepEqual(result.viewport,[1536,730]);
  assert.equal(result.samples,2901);
  assert.equal(result.durationMs,30000);
  assert.equal(result.averageFps,96.7);
  assert.equal(result.medianDrawCalls,105);
  assert.equal(result.stalls100Ms,1);
  assert.equal(result.maxFrameMs,1000);
  assert.equal(button.disabled,false);
});
test('F3 uses the centre of the boundary extent, preserves elevation and leaves world positions intact',()=>{
  const origin=coordinateOrigin([[-100,-30],[-100,70],[20,10],[-100,-30]]);
  assert.deepEqual(origin,{x:-40,z:20});
  const point=Object.freeze({x:-40,y:0,z:20});
  assert.equal(coordinateText(point,origin),'X 0.00   Y 0.00   Z 0.00 m');
  assert.equal(coordinateText({x:-40.004,y:5.126,z:18},origin),'X 0.00   Y 5.13   Z -2.00 m');
  assert.equal(coordinateText(point,coordinateOrigin()),'X -40.00   Y 0.00   Z 20.00 m');
  assert.deepEqual(coordinateOrigin([]),{x:0,z:0});
});
test('preserves gameplay source across Git line endings and exact scene and route bytes',async()=>{
  const hashes={
    'assets/shinyeong.glb':'528de7daebdea94e5b6fc61431413ffdff45372f26a455507fd832ca36ad9752',
    'experience.js':'8589010f6cf30c1df431449b4ecdf9410452ea4d2d4b00b1f1be63210a5e28d8',
    'assets/walk.json':'970de6b72537585492e988a816efb945644f80e1dfc2cddaa310e6b3ddf63c16',
  };
  for(const [name,hash] of Object.entries(hashes)) {
    const bytes=await readFile(new URL(`../web/${name}`,import.meta.url));
    // Git may check out JS with CRLF on Windows. Keep binary and JSON checks byte-exact.
    const content=name.endsWith('.js') ? bytes.toString('utf8').replace(/\r\n/g,'\n') : bytes;
    assert.equal(createHash('sha256').update(content).digest('hex'),hash,name);
  }
});
test('standard resolution honours DPR with a two-times cap, light mode never undersamples CSS pixels',()=>{
  for(const [dpr,expected] of [[.8,1.25],[1,1],[1.5,2/3],[2,.5],[3,.5],[0,1]]) assert.equal(renderScale('standard',dpr),expected);
  for(const dpr of [1,1.5,2,3]) assert.equal(renderScale('low',dpr),1);
});
test('one buffer resize per size or DPR change preserves the projection and quality filters',t=>{
  const saved={window:globalThis.window,innerWidth:globalThis.innerWidth,innerHeight:globalThis.innerHeight};
  t.after(()=>Object.assign(globalThis,saved));
  Object.assign(globalThis,{window:{devicePixelRatio:1.25},innerWidth:1536,innerHeight:730});
  const scales=[],filters=[];
  const camera={fov:1.15,attachPostProcess:()=>filters.push('on'),detachPostProcess:()=>filters.push('off')};
  const engine={setHardwareScalingLevel:scale=>scales.push(scale)};
  const pipeline=createRenderPipeline({FxaaPostProcess:class{},ImageProcessingConfiguration:{}},
    {imageProcessingConfiguration:{}},engine,camera);
  pipeline.quality('standard');pipeline.quality('low');pipeline.quality('low');
  globalThis.innerHeight=704;
  pipeline.quality('low');
  globalThis.window.devicePixelRatio=2;
  pipeline.quality('standard');
  assert.deepEqual(scales,[.8,1,1,.5]);
  assert.deepEqual(filters,['off','on']);
  assert.equal(camera.fov,1.15);
});
test('radar projects east to right and north to top with the same metre scale',()=>{
  const origin=mapPoint(0,0,320),east=mapPoint(10,0,320),north=mapPoint(0,-10,320);
  assert(east[0]>origin[0]);assert(north[1]<origin[1]);
  assert(Math.abs(east[0]-origin[0]-(origin[1]-north[1]))<1e-8);
});
