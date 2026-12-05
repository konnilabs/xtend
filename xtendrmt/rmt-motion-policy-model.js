/** Host-free decision model. All timestamps are supplied by the host port. */
export function createRmtMotionPolicyModel(options = {}) {
  const modes = ['full', 'auto', 'reduced'];
  const validMode = value => {
    if (!modes.includes(value)) throw new TypeError('Motion mode must be full, auto or reduced.');
    return value;
  };
  let mode = validMode(options.mode ?? 'full');
  let visible = true, systemReduced = false, autoAvailable = false, disposed = false;
  let pressure = false, pressureReason = 'load', changedAt = 0;
  let lastTime = null, lastFrame = null, windowStart = null, quietSince = null;
  let reducedVisibleMs = 0, badWindows = 0, frameCount = 0;
  let samples = [];
  const history = [];
  const reduced = () => systemReduced || mode === 'reduced' || mode === 'auto' && autoAvailable && pressure;
  const reason = () => systemReduced ? 'system' : mode === 'reduced' ? 'user' : mode === 'auto' && autoAvailable && pressure ? pressureReason : mode === 'auto' && !autoAvailable ? 'unavailable' : 'none';
  const key = () => [mode, reduced(), reason(), visible, autoAvailable, disposed].join(':');
  function resetWindow() { lastFrame = null; windowStart = null; quietSince = null; badWindows = 0; samples = []; }
  function constrain(why) {
    if (!pressure) reducedVisibleMs = 0;
    pressure = true; pressureReason = why; quietSince = null;
  }
  function apply(event) {
    if (disposed) return false;
    const before = key();
    const now = Math.max(lastTime ?? 0, Number(event.now) || 0);
    if (lastTime !== null && visible && !systemReduced && mode === 'auto' && autoAvailable && pressure) reducedVisibleMs += now - lastTime;
    lastTime = now;
    if (event.type === 'mode') {
      mode = validMode(event.mode); pressure = false; reducedVisibleMs = 0; resetWindow();
    } else if (event.type === 'environment') {
      visible = event.visible; systemReduced = event.systemReduced; autoAvailable = event.autoAvailable;
      resetWindow();
    } else if (event.type === 'dispose') {
      disposed = true; resetWindow();
    } else if (mode === 'auto' && visible && !systemReduced && autoAvailable) {
      if (event.type === 'signal' && event.durationMs >= 80) constrain('critical-frame-pressure');
      if (event.type === 'frame') {
        frameCount++;
        if (lastFrame !== null) {
          const gap = now - lastFrame;
          samples.push(gap);
          if (samples.length > 256) samples.shift();
          if (gap >= 80) constrain('critical-frame-pressure');
        }
        lastFrame = now;
        if (windowStart === null) windowStart = now;
        if (now - windowStart >= 250 && samples.length >= 4) {
          const sorted = samples.toSorted((a, b) => a - b);
          const p90 = sorted[Math.floor((sorted.length - 1) * .9)];
          badWindows = p90 > 32 ? badWindows + 1 : 0;
          if (p90 > 24) quietSince = null;
          else if (quietSince === null) quietSince = windowStart;
          if (badWindows >= 2) constrain('sustained-frame-pressure');
          if (pressure && reducedVisibleMs >= 5000 && quietSince !== null && now - quietSince >= 2000) {
            pressure = false; reducedVisibleMs = 0; quietSince = null;
          }
          samples = []; windowStart = now;
        }
      }
    }
    if (before === key()) return false;
    changedAt = now;
    history.push({ at: now, mode, effectiveMotion: reduced() ? 'reduced' : 'full', reason: reason() });
    if (history.length > 50) history.shift();
    return true;
  }
  function getSnapshot() {
    return Object.freeze({
      schema: 'xtend.rmt.motion-policy-snapshot.v1', mode,
      effectiveMotion: reduced() ? 'reduced' : 'full', reduced: reduced(), reason: reason(),
      changedAt, visible, systemReduced, disposed,
      capabilities: Object.freeze({ autoAvailable }),
      frameCount, history: history.map(entry => ({ ...entry }))
    });
  }
  return Object.freeze({ apply, getSnapshot, shouldMonitor: () => !disposed && mode === 'auto' && visible && !systemReduced && autoAvailable });
}
