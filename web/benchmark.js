const percentile = (values,p) => values[Math.ceil(values.length*p)-1];
const sorted = values => [...values].sort((a,b)=>a-b);
const fps = intervals => 1000*intervals.length/intervals.reduce((sum,v)=>sum+v,0);

// Use complete start-to-start intervals, including stalls. Low FPS is
// the reciprocal of the mean duration of the slowest ceil(N/100) frames.
export function frameStats(intervals) {
  if (!intervals.length || intervals.some(ms=>!Number.isFinite(ms)||ms<=0)) throw new RangeError('Invalid frame interval');
  const frames=sorted(intervals);
  return {samples:frames.length,averageFps:fps(frames),low1Fps:fps(frames.slice(-Math.ceil(frames.length/100))),
    stalls100Ms:frames.filter(ms=>ms>=100).length,maxFrameMs:frames.at(-1),
    medianFrameMs:percentile(frames,.5),p95FrameMs:percentile(frames,.95),p99FrameMs:percentile(frames,.99)};
}

// Visible, opt-in local measurement. Never sends device information to a server.
export function attachBenchmark(B, scene, engine) {
  const button = document.querySelector('#measure');
  const output = document.querySelector('#benchmark');
  const instrumentation = new B.SceneInstrumentation(scene);
  let measurement = null;
  function cancel() {
    if (!measurement) return;
    measurement = null;
    instrumentation.captureFrameTime = false;
    button.disabled = false;
    output.textContent = '측정 조건이 바뀌어 취소했습니다. 같은 화면에서 다시 측정해 주세요.';
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
  window.addEventListener('resize', cancel);
  window.addEventListener('guil-mode-change', cancel);
  document.querySelector('#quality').addEventListener('change', cancel);
  button.addEventListener('click', () => {
    instrumentation.captureFrameTime = true;
    measurement = { start: performance.now(), frames: [], cpu: [], draws: [] };
    button.disabled = true; output.textContent = '준비 3초 + 측정 30초… 화면을 유지해 주세요.';
  });
  scene.onBeforeRenderObservable.add(() => {
    if (!measurement) return;
    if (document.hidden) { cancel(); return; }
    const now=performance.now();
    if (now-measurement.start<3000) return;
    if (measurement.last===undefined) {
      measurement.first=measurement.last=now;
      return;
    }
    if(now<=measurement.last)return;
    measurement.frames.push(now-measurement.last);
    measurement.last=now;
    const durationMs=now-measurement.first;
    if(durationMs<30000)return;
    const result = { viewport: [innerWidth, innerHeight], render: [engine.getRenderWidth(), engine.getRenderHeight()],
      quality: document.querySelector('#quality').value, durationMs, ...frameStats(measurement.frames),
      medianRenderCpuMs: percentile(sorted(measurement.cpu), .5), medianDrawCalls: percentile(sorted(measurement.draws), .5) };
    output.textContent = JSON.stringify(result,(_,v)=>typeof v==='number'?+v.toFixed(2):v);
    measurement = null; instrumentation.captureFrameTime = false; button.disabled = false;
  });
  scene.onAfterRenderObservable.add(() => {
    if(measurement?.last===undefined)return;
    measurement.cpu.push(instrumentation.frameTimeCounter.current);
    measurement.draws.push(instrumentation.drawCallsCounter.current);
  });
}
