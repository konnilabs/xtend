function browserPolicy(document, view) {
  let media;
  try { media = view.matchMedia?.('(prefers-reduced-motion: reduce)'); }
  catch { /* The embedding browser may restrict media queries. */ }
  function getSnapshot() {
    const reduced = media?.matches === true;
    return { reduced, visible: document.visibilityState !== 'hidden', reason: reduced ? 'system' : 'none' };
  }
  function subscribe(listener) {
    if (typeof listener !== 'function') throw new TypeError('Expected a policy listener.');
    let active = true;
    const update = () => { if (active) listener(getSnapshot()); };
    document.addEventListener('visibilitychange', update);
    try {
      if (media?.addEventListener) media.addEventListener('change', update);
      else media?.addListener?.(update);
    } catch (error) {
      document.removeEventListener('visibilitychange', update);
      throw error;
    }
    return () => {
      if (!active) return;
      active = false;
      document.removeEventListener('visibilitychange', update);
      if (media?.removeEventListener) media.removeEventListener('change', update);
      else media?.removeListener?.(update);
    };
  }
  return Object.freeze({ getSnapshot, subscribe });
}

/** Measure the stable scene wrapper, never the sticky or transformed child. */
export function createScrollSource({ container, root = container?.ownerDocument, frame } = {}) {
  const document = container?.ownerDocument;
  const view = document?.defaultView;
  const page = root === document;
  if (!view || typeof container.getBoundingClientRect !== 'function' ||
      (!page && (root === container || root?.ownerDocument !== document || !root.contains(container)))) {
    throw new TypeError('Expected a scene container and its document or a containing scroll element.');
  }
  const viewport = page ? document.documentElement : root;
  const clock = frame ?? {
    requestFrame: callback => view.requestAnimationFrame(callback),
    cancelFrame: handle => view.cancelAnimationFrame(handle)
  };
  if (typeof clock.requestFrame !== 'function' || typeof clock.cancelFrame !== 'function') {
    throw new TypeError('Expected a frame port with requestFrame and cancelFrame.');
  }

  function read() {
    if (container.isConnected === false || container.ownerDocument !== document || (!page && !root.contains(container))) return null;
    const height = viewport.clientHeight;
    const scroller = page ? document.scrollingElement ?? viewport : root;
    const extent = scroller.scrollHeight;
    if (!Number.isFinite(height) || height <= 0 || !Number.isFinite(extent) || extent <= height) return null;
    const top = page ? 0 : root.getBoundingClientRect().top + root.clientTop;
    const rect = container.getBoundingClientRect();
    const distance = rect.height - height;
    if (!Number.isFinite(distance) || distance <= 0) return null;
    const progress = (top - rect.top) / distance;
    return Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : null;
  }

  const subscribers = new Set();
  let stop;
  function start() {
    // Each subscription cycle owns its callbacks, including queued observer deliveries.
    let active = true, pending = null, observer;
    const detach = [];
    function invalidate() {
      if (!active || pending) return;
      const ticket = {};
      pending = ticket;
      try {
        ticket.handle = clock.requestFrame(() => {
          if (!active || pending !== ticket) return;
          pending = null;
          const errors = [];
          for (const notify of [...subscribers]) {
            if (!subscribers.has(notify)) continue;
            try { notify(); } catch (error) { errors.push(error); }
          }
          if (errors.length) throw new AggregateError(errors, 'Motion listener failed');
        });
      } catch (error) {
        if (pending === ticket) pending = null;
        throw error;
      }
    }
    function listen(target, event) {
      target.addEventListener(event, invalidate, { passive: true });
      detach.push(() => target.removeEventListener(event, invalidate));
    }
    function cleanup() {
      active = false;
      for (const remove of detach) remove();
      observer?.disconnect();
      if (pending) clock.cancelFrame(pending.handle);
    }
    try {
      listen(root, 'scroll');
      listen(view, 'resize');
      listen(view, 'pageshow');
      listen(document, 'resume');
      if (view.ResizeObserver) {
        observer = new view.ResizeObserver(invalidate);
        observer.observe(container);
        observer.observe(viewport);
        if (page && document.body && document.body !== container) observer.observe(document.body);
      }
    } catch (error) {
      cleanup();
      throw error;
    }
    return cleanup;
  }
  function subscribe(notify) {
    if (typeof notify !== 'function') throw new TypeError('Expected a progress listener.');
    if (subscribers.size === 0) stop = start();
    const entry = () => notify();
    subscribers.add(entry);
    return () => {
      if (subscribers.delete(entry) && subscribers.size === 0) {
        const cleanup = stop;
        stop = undefined;
        cleanup();
      }
    };
  }
  return Object.freeze({ read, subscribe, motionPolicy: browserPolicy(document, view) });
}
