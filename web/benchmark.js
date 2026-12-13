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
    button.disabled = true; output.textContent = '준비 2초 + 측정 5초… 화면을 유지해 주세요.';
  });
  const percentile = (values, p) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * p))];
  scene.onAfterRenderObservable.add(() => {
    if (!measurement) return;
    if (document.hidden) { cancel(); return; }
    const elapsed = performance.now() - measurement.start;
    if (elapsed > 2000) {
      measurement.frames.push(engine.getDeltaTime());
      measurement.cpu.push(instrumentation.frameTimeCounter.current);
      measurement.draws.push(instrumentation.drawCallsCounter.current);
    }
    if (elapsed < 7000) return;
    const result = { viewport: [innerWidth, innerHeight], render: [engine.getRenderWidth(), engine.getRenderHeight()],
      quality: document.querySelector('#quality').value, samples: measurement.frames.length,
      medianFrameMs: percentile(measurement.frames, .5), p95FrameMs: percentile(measurement.frames, .95),
      medianRenderCpuMs: percentile(measurement.cpu, .5), medianDrawCalls: percentile(measurement.draws, .5) };
    output.textContent = JSON.stringify(result);
    measurement = null; instrumentation.captureFrameTime = false; button.disabled = false;
  });
}
