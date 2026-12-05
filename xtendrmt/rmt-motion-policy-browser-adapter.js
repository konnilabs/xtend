/** One browser monitor per explicitly created policy. No import-time activity. */
export function createRmtMotionPolicyBrowserAdapter(options = {}) {
  const win = options.windowTarget ?? (typeof window !== 'undefined' ? window : null);
  const doc = options.documentTarget ?? win?.document;
  const now = () => win?.performance?.now?.() ?? Date.now();
  let media = null;
  try { media = win?.matchMedia?.('(prefers-reduced-motion: reduce)') || null; } catch (_) { /* Missing host capability. */ }
  return Object.freeze({
    now,
    requestFrame: callback => win.requestAnimationFrame(callback),
    cancelFrame: handle => win.cancelAnimationFrame(handle),
    readEnvironment: () => ({
      visible: !doc || doc.visibilityState !== 'hidden', systemReduced: media?.matches === true,
      autoAvailable: typeof win?.requestAnimationFrame === 'function' && typeof win?.cancelAnimationFrame === 'function'
    }),
    subscribeEnvironment(listener) {
      doc?.addEventListener?.('visibilitychange', listener);
      if (media?.addEventListener) media.addEventListener('change', listener);
      else media?.addListener?.(listener);
      return () => {
        doc?.removeEventListener?.('visibilitychange', listener);
        if (media?.removeEventListener) media.removeEventListener('change', listener);
        else media?.removeListener?.(listener);
      };
    },
    subscribeSignals(listener) {
      return options.performancePort?.subscribeBrowserSignals?.(sample => {
        if (!['longtask', 'long-animation-frame'].includes(sample.nativeEntryType)) return;
        const start = sample.metadata?.startTime;
        const durationMs = sample.durationMs;
        // Native entry startTime and performance.now use the same time origin.
        // sample.at may instead be an epoch timestamp; never compare those.
        const age = now() - (start + durationMs);
        if (!Number.isFinite(start) || !Number.isFinite(durationMs) || age < -1 || age > 1000) return;
        listener({ durationMs });
      }) || (() => {});
    }
  });
}
