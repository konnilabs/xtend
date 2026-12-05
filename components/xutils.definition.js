/**
 * XUtils - XTend Utility-Komponente
 * Vereinigt zentrale Hilfsfunktionen für UI-Komponenten nach XTend-Designrichtlinien.
 * Modular, erweiterbar, und für alle XTend-Komponenten nutzbar.
 */

const XUTILS_UTILITY_CONTRACT_SCHEMA = 'xtend.utility.module-contract.v1';
const XUTILS_IMPORT_POLICY_SCHEMA = 'xtend.utility.import-policy.v1';
const XUTILS_IMPORT_POLICY_RESULT_SCHEMA = 'xtend.utility.import-policy-result.v1';
const XUTILS_BOUNDARY_PROBE_SCHEMA = 'xtend.utility.boundary-probe.v1';
const XUTILS_UI_EFFECTS_SCHEMA = 'xtend.utility.ui-effects.v1';
const XUTILS_UI_TRANSITION_SCHEMA = 'xtend.utility.ui-transition.v1';
const XUTILS_UI_TRANSITION_RESULT_SCHEMA = 'xtend.utility.ui-transition-result.v1';
const XUTILS_UI_EFFECTS_EVENT = 'xutils:ui-effects-change';
const XUTILS_KERNEL_BOUNDARY = 'no-rmt-kernel-import-of-xtend-types';
const XUTILS_FORBIDDEN_IMPORT_PROTOCOLS = Object.freeze(['http:', 'https:', 'data:', 'javascript:']);
const XUTILS_FORBIDDEN_IMPORT_HOSTS = Object.freeze(['cdn.ccs-networks.de']);
const XUTILS_SUPPORTED_UI_EFFECTS = Object.freeze([
  'fade-in',
  'fade',
  'crossfade',
  'slide-left',
  'slide-right',
  'slide-up',
  'slide-down',
  'scale',
  'pop',
  'zoom',
  'flip',
  'rotate',
  'expand',
  'collapse',
  'fade-blur',
  'shared-element',
  'layout-flip',
  'none'
]);
const XUTILS_SAFE_UI_KEYFRAME_PROPERTIES = Object.freeze(['opacity', 'transform', 'offset', 'transformOrigin']);
const XUTILS_OPT_IN_UI_KEYFRAME_PROPERTIES = Object.freeze(['filter']);
const XUTILS_UI_EFFECTS_BODY_ATTR = 'xt-ui-effects';
const XUTILS_UI_EFFECTS_DATA_ATTR = 'data-xt-ui-effects';
const XUTILS_UI_EFFECTS_READY_ATTR = 'data-xt-ui-effects-ready';
const XUTILS_UI_EFFECTS_STATE_ATTR = 'data-xt-ui-effects-state';
const XUTILS_UI_EFFECTS_SOURCE_ATTR = 'data-xt-ui-effects-source';
const XUTILS_UI_EFFECTS_DEFAULT_DURATION_MS = 500;

function toArray(value) {
  if (Array.isArray(value)) return value;
  if (value === null || value === undefined) return [];
  return [value];
}

function normalizeImportSpecifier(specifier) {
  return String(specifier || '').trim();
}

function isProtocolRelativeSpecifier(specifier) {
  return normalizeImportSpecifier(specifier).startsWith('//');
}

function resolveImportPolicyResult(specifier) {
  const normalized = normalizeImportSpecifier(specifier);
  const lower = normalized.toLowerCase();
  const protocol = lower.match(/^([a-z][a-z0-9+.-]*:)/)?.[1] || '';
  const blockedProtocol = protocol ? XUTILS_FORBIDDEN_IMPORT_PROTOCOLS.includes(protocol) : false;
  const blockedHost = XUTILS_FORBIDDEN_IMPORT_HOSTS.some((host) => lower.includes(host));
  const blockedProtocolRelative = isProtocolRelativeSpecifier(normalized);
  const allowed = Boolean(normalized) && !blockedProtocol && !blockedHost && !blockedProtocolRelative;

  return {
    schema: XUTILS_IMPORT_POLICY_RESULT_SCHEMA,
    componentRef: 'x-utils',
    specifier: normalized,
    allowed,
    reason: allowed ? 'local-import' : 'external-import-blocked',
    policy: XUTILS_IMPORT_POLICY_SCHEMA,
    kernelBoundary: XUTILS_KERNEL_BOUNDARY
  };
}

function normalizeUiEffectToken(value) {
  const normalized = String(value || '').trim().toLowerCase();
  if (!normalized) return '';
  if (['fadein', 'page-fade-in', 'app-fade-in', 'shell-fade-in'].includes(normalized)) return 'fade-in';
  if (['none', 'off', 'false', '0', 'disabled', 'disable'].includes(normalized)) return 'none';
  return normalized;
}

function collectUiEffectTokens(value, tokens = []) {
  if (Array.isArray(value)) {
    value.forEach((entry) => collectUiEffectTokens(entry, tokens));
    return tokens;
  }

  if (value && typeof value === 'object') {
    collectUiEffectTokens(value.effects, tokens);
    collectUiEffectTokens(value.effect, tokens);
    collectUiEffectTokens(value.mode, tokens);
    collectUiEffectTokens(value.name, tokens);
    collectUiEffectTokens(value.type, tokens);
    return tokens;
  }

  String(value || '')
    .split(/[\s,;|]+/u)
    .map(normalizeUiEffectToken)
    .filter(Boolean)
    .forEach((token) => tokens.push(token));

  return tokens;
}

function uniqueSupportedUiEffects(tokens, disabled = false) {
  if (disabled) return [];
  return Array.from(new Set(tokens.filter((token) => token !== 'none' && XUTILS_SUPPORTED_UI_EFFECTS.includes(token))));
}

function hasSupportedUiEffect(tokens) {
  return tokens.some((token) => token !== 'none' && XUTILS_SUPPORTED_UI_EFFECTS.includes(token));
}

function normalizeUiTransitionEffect(value) {
  const effect = normalizeUiEffectToken(value || 'fade');
  if (effect === 'fade-in') return 'fade';
  if (XUTILS_SUPPORTED_UI_EFFECTS.includes(effect)) return effect;
  return 'fade';
}

function normalizeUiEffectDuration(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return XUTILS_UI_EFFECTS_DEFAULT_DURATION_MS;
  return Math.min(Math.round(parsed), 3000);
}

function readElementAttribute(element, names) {
  if (!element || typeof element.getAttribute !== 'function') return '';
  for (const name of names) {
    const value = element.getAttribute(name);
    if (value !== null && value !== undefined && String(value).trim()) return value;
  }
  return '';
}

function isUiEffectsRecord(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return false;
  const tag = normalizeUiEffectToken(record.tag || record.componentTag || record.element);
  const kind = normalizeUiEffectToken(record.kind || record.schema);
  return tag === 'ui-effects' ||
    kind === 'ui-effects' ||
    kind === 'ui_effects' ||
    kind === XUTILS_UI_EFFECTS_SCHEMA;
}

function collectUiEffectsFromRecord(record, tokens) {
  const before = tokens.length;
  collectUiEffectTokens(record.effects, tokens);
  collectUiEffectTokens(record.effect, tokens);
  collectUiEffectTokens(record.mode, tokens);
  collectUiEffectTokens(record.props, tokens);
  collectUiEffectTokens(record.attributes, tokens);
  collectUiEffectTokens(record.metadata, tokens);

  if (isUiEffectsRecord(record) && tokens.length === before) {
    tokens.push('fade-in');
  }
}

function scanRmtUiEffects(value, tokens, seen = new WeakSet()) {
  if (!value || typeof value !== 'object') return;
  if (seen.has(value)) return;
  seen.add(value);

  if (Array.isArray(value)) {
    value.forEach((entry) => scanRmtUiEffects(entry, tokens, seen));
    return;
  }

  if (isUiEffectsRecord(value)) {
    collectUiEffectsFromRecord(value, tokens);
  }

  if (value.uiEffects !== undefined) collectUiEffectTokens(value.uiEffects, tokens);
  if (value['ui-effects'] !== undefined) collectUiEffectTokens(value['ui-effects'], tokens);

  Object.values(value).forEach((entry) => scanRmtUiEffects(entry, tokens, seen));
}

function resolveUiEffectsTarget(input = {}) {
  if (input.target && typeof input.target.setAttribute === 'function') return input.target;
  if (input.element && typeof input.element.setAttribute === 'function') return input.element;
  if (typeof document !== 'undefined' && document.body) return document.body;
  return null;
}

function resolveUiEffectsInput(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { effects: input };
  }
  return input;
}

function dispatchUiEffectsEvent(phase, detail) {
  if (typeof window === 'undefined' || typeof CustomEvent !== 'function') return;
  window.dispatchEvent(new CustomEvent(XUTILS_UI_EFFECTS_EVENT, {
    detail: {
      ...detail,
      phase
    }
  }));
}

function prefersReducedMotion() {
  try {
    return typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (_) {
    return false;
  }
}

function sanitizeCustomTransitionKeyframes(keyframes, phase, allowFilter = false) {
  const frames = toArray(keyframes)
    .filter((entry) => {
      const entryPhase = String(entry && entry.phase || '').trim();
      return !entryPhase || entryPhase === phase;
    })
    .map((entry) => {
      const source = entry && entry.properties && typeof entry.properties === 'object'
        ? entry.properties
        : entry;
      const frame = {};
      Object.keys(source || {}).forEach((property) => {
        const safe = XUTILS_SAFE_UI_KEYFRAME_PROPERTIES.includes(property)
          || (allowFilter && XUTILS_OPT_IN_UI_KEYFRAME_PROPERTIES.includes(property));
        if (safe) frame[property] = source[property];
      });
      if (entry && entry.offset != null) frame.offset = entry.offset;
      return frame;
    })
    .filter((frame) => Object.keys(frame).length > 0);
  return frames.length >= 2 ? frames : null;
}

function transitionKeyframes(effect, phase, options = {}) {
  const enter = phase !== 'exit';
  const customKeyframes = sanitizeCustomTransitionKeyframes(options.keyframes, phase, options.allowFilter === true);
  if (customKeyframes) return customKeyframes;
  if (effect === 'none') return null;
  if (effect === 'scale') {
    return enter
      ? [{ opacity: 0, transform: 'scale(0.98)' }, { opacity: 1, transform: 'scale(1)' }]
      : [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.98)' }];
  }
  if (effect === 'pop') {
    return enter
      ? [{ opacity: 0, transform: 'scale(0.88)' }, { opacity: 1, transform: 'scale(1.03)', offset: 0.7 }, { opacity: 1, transform: 'scale(1)' }]
      : [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.94)' }];
  }
  if (effect === 'zoom') {
    return enter
      ? [{ opacity: 0, transform: 'scale(0.92)' }, { opacity: 1, transform: 'scale(1)' }]
      : [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.06)' }];
  }
  if (effect === 'flip') {
    return enter
      ? [{ opacity: 0, transform: 'perspective(800px) rotateY(-14deg)' }, { opacity: 1, transform: 'perspective(800px) rotateY(0deg)' }]
      : [{ opacity: 1, transform: 'perspective(800px) rotateY(0deg)' }, { opacity: 0, transform: 'perspective(800px) rotateY(14deg)' }];
  }
  if (effect === 'rotate') {
    return enter
      ? [{ opacity: 0, transform: 'rotate(-4deg) scale(0.98)' }, { opacity: 1, transform: 'rotate(0deg) scale(1)' }]
      : [{ opacity: 1, transform: 'rotate(0deg) scale(1)' }, { opacity: 0, transform: 'rotate(4deg) scale(0.98)' }];
  }
  if (effect === 'expand' || effect === 'collapse') {
    const collapsed = { opacity: 0, transform: 'scaleY(0.96)', transformOrigin: 'top center' };
    const expanded = { opacity: 1, transform: 'scaleY(1)', transformOrigin: 'top center' };
    const shouldExpand = effect === 'expand' ? enter : !enter;
    return shouldExpand ? [collapsed, expanded] : [expanded, collapsed];
  }
  if (effect === 'fade-blur' && options.allowFilter === true) {
    return enter
      ? [{ opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'blur(0px)' }]
      : [{ opacity: 1, filter: 'blur(0px)' }, { opacity: 0, filter: 'blur(6px)' }];
  }
  if (effect === 'shared-element' || effect === 'layout-flip') {
    return enter
      ? [{ opacity: 0, transform: 'translate(0, 8px) scale(0.98)' }, { opacity: 1, transform: 'translate(0, 0) scale(1)' }]
      : [{ opacity: 1, transform: 'translate(0, 0) scale(1)' }, { opacity: 0, transform: 'translate(0, -8px) scale(0.98)' }];
  }
  if (effect && effect.startsWith('slide-')) {
    const distance = '16px';
    const axis = effect === 'slide-up' || effect === 'slide-down' ? 'Y' : 'X';
    const sign = effect === 'slide-left' || effect === 'slide-up' ? '-' : '';
    const offset = `translate${axis}(${sign}${distance})`;
    return enter
      ? [{ opacity: 0, transform: offset }, { opacity: 1, transform: 'translate(0, 0)' }]
      : [{ opacity: 1, transform: 'translate(0, 0)' }, { opacity: 0, transform: offset }];
  }
  return enter
    ? [{ opacity: 0 }, { opacity: 1 }]
    : [{ opacity: 1 }, { opacity: 0 }];
}

const uiTransitionStyleOwners = new WeakMap();

function runTransitionWithTimeout(target, keyframes, options, onHandle) {
  if (!target || !keyframes) {
    return Promise.resolve({
      schema: XUTILS_UI_TRANSITION_RESULT_SCHEMA,
      status: 'instant'
    });
  }
  let resolveWork, settled = false, released = false, animation = null, timer = null, frameHandle = null;
  const native = typeof target.animate === 'function';
  const lease = {};
  const previous = Object.fromEntries(['transition', 'opacity', 'transform', 'filter', 'transformOrigin'].map(name => [name, target.style?.[name] || '']));
  const work = new Promise(resolve => { resolveWork = resolve; });
  const cancelFrame = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : clearTimeout;
  function stopScheduling() {
    if (timer !== null) clearTimeout(timer);
    if (frameHandle !== null) cancelFrame(frameHandle);
    timer = null; frameHandle = null;
  }
  function settle(status, timedOut = false) {
    if (settled) return;
    settled = true; stopScheduling();
    resolveWork({ schema: XUTILS_UI_TRANSITION_RESULT_SCHEMA, status, engine: native ? 'web-animations' : 'css-timeout', timedOut });
  }
  const handle = Object.freeze({
    finish() {
      if (settled || released) return;
      if (animation) animation.finish();
      settle('complete');
    },
    cancel() { if (released) return; settle('cancelled'); handle.release(); },
    release() {
      if (released) return;
      released = true; stopScheduling();
      if (animation) { animation.onfinish = null; animation.oncancel = null; animation.cancel(); }
      if (!native && uiTransitionStyleOwners.get(target) === lease) {
        uiTransitionStyleOwners.delete(target);
        if (target.style) Object.assign(target.style, previous);
      }
      settle('cancelled');
    }
  });
  if (native) {
    animation = target.animate(keyframes, options);
    animation.onfinish = () => settle('complete');
    animation.oncancel = () => settle('cancelled');
    timer = setTimeout(() => settle('complete', true), Math.max(0, Number(options.duration) || 0) + 80);
    try { onHandle?.(handle); } catch (error) { handle.cancel(); throw error; }
    return typeof onHandle === 'function' ? work : work.finally(handle.release);
  }
  const first = keyframes[0] || {};
  const last = keyframes[keyframes.length - 1] || {};
  uiTransitionStyleOwners.set(target, lease);
  if (target.style) {
    const transitionProperties = ['opacity', 'transform'];
    if (first.filter !== undefined || last.filter !== undefined) transitionProperties.push('filter');
    target.style.transition = transitionProperties.map((property) => `${property} ${options.duration}ms ${options.easing}`).join(', ');
    if (first.opacity !== undefined) target.style.opacity = String(first.opacity);
    if (first.transform !== undefined) target.style.transform = String(first.transform);
    if (first.filter !== undefined) target.style.filter = String(first.filter);
    if (first.transformOrigin !== undefined) target.style.transformOrigin = String(first.transformOrigin);
  }
  const frame = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (callback) => setTimeout(callback, 0);
  frameHandle = frame(() => {
      frameHandle = null;
      if (released || settled) return;
      if (target.style && uiTransitionStyleOwners.get(target) === lease) {
        if (last.opacity !== undefined) target.style.opacity = String(last.opacity);
        if (last.transform !== undefined) target.style.transform = String(last.transform);
        if (last.filter !== undefined) target.style.filter = String(last.filter);
        if (last.transformOrigin !== undefined) target.style.transformOrigin = String(last.transformOrigin);
      }
      timer = setTimeout(() => settle('complete'), options.duration);
    });
  try { onHandle?.(handle); } catch (error) { handle.cancel(); throw error; }
  return work.finally(handle.release);
}

export const XUtils = {
  xtendUtilityContract: {
    schema: XUTILS_UTILITY_CONTRACT_SCHEMA,
    componentRef: 'x-utils',
    moduleRef: 'xutils',
    customElement: false,
    categories: ['dom', 'events', 'animation', 'a11y', 'responsive', 'color', 'format', 'templates', 'ui-effects'],
    exports: ['XUtils'],
    globals: ['window.XUtils'],
    fixtureProbe: XUTILS_BOUNDARY_PROBE_SCHEMA,
    kernelBoundary: XUTILS_KERNEL_BOUNDARY
  },
  xtendImportPolicy: {
    schema: XUTILS_IMPORT_POLICY_SCHEMA,
    componentRef: 'x-utils',
    localOnly: true,
    forbiddenProtocols: XUTILS_FORBIDDEN_IMPORT_PROTOCOLS.slice(),
    forbiddenHosts: XUTILS_FORBIDDEN_IMPORT_HOSTS.slice(),
    cdnPolicy: 'forbidden',
    kernelBoundary: XUTILS_KERNEL_BOUNDARY
  },
  getUtilityContract() {
    return {
      ...this.xtendUtilityContract,
      methods: [
        'find',
        'findAll',
        'create',
        'on',
        'delegate',
        'fadeIn',
        'fadeOut',
        'resolveUiEffects',
        'resolveUiTransition',
        'runUiTransition',
        'prepareUiEffects',
        'releaseUiEffects',
        'setAria',
        'focusTrap',
        'isMobile',
        'hexToRgb',
        'contrastColor',
        'formatDate',
        'formatNumber',
        'uniqueId',
        'deepClone',
        'assertLocalImport',
        'snapshotUtilityContract'
      ]
    };
  },
  snapshotUtilityContract() {
    return {
      schema: XUTILS_BOUNDARY_PROBE_SCHEMA,
      componentRef: 'x-utils',
      utility: this.getUtilityContract(),
      importPolicy: this.xtendImportPolicy,
      customElement: false,
      globalReady: typeof window !== 'undefined' && window.XUtils === this
    };
  },
  assertLocalImport(specifier) {
    const result = resolveImportPolicyResult(specifier);
    if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('xutils:import-policy-check', { detail: result }));
    }
    return result;
  },
  // DOM-Helpers
  find(selector, root = document) {
    return root.querySelector(selector);
  },
  findAll(selector, root = document) {
    return Array.from(root.querySelectorAll(selector));
  },
  create(tag, props = {}) {
    const el = document.createElement(tag);
    Object.assign(el, props);
    return el;
  },
  // Event-Helpers
  on(el, type, handler, opts) {
    el.addEventListener(type, handler, opts);
    return () => el.removeEventListener(type, handler, opts);
  },
  delegate(root, selector, type, handler) {
    const listener = e => {
      if (e.target.closest(selector)) handler(e);
    };
    root.addEventListener(type, listener);
    return () => root.removeEventListener(type, listener);
  },
  // Animation-Helpers
  fadeIn(el, duration = 400) {
    el.style.opacity = 0;
    el.style.transition = `opacity ${duration}ms`;
    requestAnimationFrame(() => { el.style.opacity = 1; });
  },
  fadeOut(el, duration = 400) {
    el.style.opacity = 1;
    el.style.transition = `opacity ${duration}ms`;
    requestAnimationFrame(() => { el.style.opacity = 0; });
  },
  resolveUiEffects(input = {}) {
    const options = resolveUiEffectsInput(input);
    const target = resolveUiEffectsTarget(options);
    const body = options.body === false
      ? null
      : (options.body || (typeof document !== 'undefined' ? document.body : null));
    const script = options.script || null;
    const tokens = [];
    const hostTokens = [];
    const rmtTokens = [];
    const sources = [];

    const addTokens = (source, value) => {
      const before = tokens.length;
      const targetTokens = source === 'rmt' ? rmtTokens : hostTokens;
      const targetBefore = targetTokens.length;
      collectUiEffectTokens(value, tokens);
      collectUiEffectTokens(value, targetTokens);
      if (tokens.length > before || targetTokens.length > targetBefore) sources.push(source);
    };

    addTokens('explicit', options.effects || options.effect || options.mode);
    addTokens('body', readElementAttribute(body, [XUTILS_UI_EFFECTS_BODY_ATTR, XUTILS_UI_EFFECTS_DATA_ATTR]));
    addTokens('script', readElementAttribute(script, ['data-ui-effects', 'data-xt-ui-effects']));

    if (options.rmtDocument) {
      const before = tokens.length;
      const rmtBefore = rmtTokens.length;
      scanRmtUiEffects(options.rmtDocument, tokens);
      scanRmtUiEffects(options.rmtDocument, rmtTokens);
      if (tokens.length > before || rmtTokens.length > rmtBefore) sources.push('rmt');
    }

    const hostDisabled = hostTokens.some((token) => token === 'none');
    const rmtDisabled = rmtTokens.some((token) => token === 'none');
    const disabled = hostDisabled || (rmtDisabled && !hasSupportedUiEffect(hostTokens));
    const effects = uniqueSupportedUiEffects(tokens, disabled);
    const durationMs = normalizeUiEffectDuration(
      options.durationMs ||
      options.duration ||
      readElementAttribute(body, ['data-xt-ui-effects-duration']) ||
      readElementAttribute(script, ['data-ui-effects-duration', 'data-xt-ui-effects-duration'])
    );

    return {
      schema: XUTILS_UI_EFFECTS_SCHEMA,
      componentRef: 'x-utils',
      target,
      targetRef: target === body ? 'document.body' : 'custom-target',
      effects,
      active: effects.length > 0,
      disabled,
      source: sources.length ? Array.from(new Set(sources)).join('+') : 'none',
      bodyAttribute: XUTILS_UI_EFFECTS_BODY_ATTR,
      rmtTag: 'ui-effects',
      supportedEffects: XUTILS_SUPPORTED_UI_EFFECTS.slice(),
      durationMs,
      kernelBoundary: XUTILS_KERNEL_BOUNDARY
    };
  },
  prepareUiEffects(input = {}) {
    const resolved = input && input.schema === XUTILS_UI_EFFECTS_SCHEMA
      ? input
      : this.resolveUiEffects(input);
    const target = resolved.target;
    if (!target || !resolved.active) return resolved;

    target.setAttribute(XUTILS_UI_EFFECTS_DATA_ATTR, resolved.effects.join(' '));
    target.setAttribute(XUTILS_UI_EFFECTS_STATE_ATTR, 'preparing');
    target.setAttribute(XUTILS_UI_EFFECTS_SOURCE_ATTR, resolved.source);
    target.removeAttribute(XUTILS_UI_EFFECTS_READY_ATTR);

    if (resolved.effects.includes('fade-in')) {
      target.style.visibility = 'hidden';
      target.style.opacity = '0';
      if (!target.style.transition) {
        target.style.transition = `opacity ${resolved.durationMs}ms ease`;
      }
    }

    const prepared = {
      ...resolved,
      prepared: true,
      released: false
    };
    dispatchUiEffectsEvent('prepare', prepared);
    return prepared;
  },
  releaseUiEffects(input = {}) {
    const resolved = input && input.schema === XUTILS_UI_EFFECTS_SCHEMA
      ? input
      : this.resolveUiEffects(input);
    const target = resolved.target;
    if (!target || !resolved.active) return resolved;

    target.setAttribute(XUTILS_UI_EFFECTS_READY_ATTR, 'true');
    target.setAttribute(XUTILS_UI_EFFECTS_STATE_ATTR, 'ready');
    target.style.visibility = 'visible';

    const reveal = () => {
      target.style.opacity = '1';
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(reveal);
    } else {
      reveal();
    }

    const released = {
      ...resolved,
      prepared: Boolean(resolved.prepared),
      released: true
    };
    dispatchUiEffectsEvent('release', released);
    return released;
  },
  resolveUiTransition(input = {}) {
    const options = resolveUiEffectsInput(input);
    const resolvedEffects = this.resolveUiEffects({
      ...options,
      effects: options.effect || options.effects || 'fade'
    });
    const effect = normalizeUiTransitionEffect(options.effect || resolvedEffects.effects[0] || 'fade');
    const reducedMotion = prefersReducedMotion();
    const disabled = resolvedEffects.disabled || reducedMotion || effect === 'none';
    const explicitZero = options.durationMs === 0 || options.duration === 0;
    const durationMs = disabled || explicitZero ? 0 : normalizeUiEffectDuration(
      options.durationMs ||
      options.duration ||
      resolvedEffects.durationMs
    );
    return {
      schema: XUTILS_UI_TRANSITION_SCHEMA,
      componentRef: 'x-utils',
      target: options.target || options.element || resolvedEffects.target,
      effect,
      phase: options.phase === 'exit' ? 'exit' : 'enter',
      durationMs,
      easing: String(options.easing || 'ease'),
      transitionId: String(options.transitionId || ''),
      animationId: String(options.animationId || ''),
      layoutKey: String(options.layoutKey || ''),
      timeline: options.timeline || null,
      keyframes: toArray(options.keyframes),
      springSamples: toArray(options.springSamples),
      allowFilter: options.allowFilter === true || effect === 'fade-blur',
      active: !disabled && durationMs > 0,
      disabled,
      disabledBy: resolvedEffects.disabled ? 'xt-ui-effects' : (reducedMotion ? 'prefers-reduced-motion' : (effect === 'none' ? 'effect-none' : 'none')),
      policy: resolvedEffects,
      kernelBoundary: XUTILS_KERNEL_BOUNDARY
    };
  },
  async runUiTransition(input = {}) {
    const transition = input && input.schema === XUTILS_UI_TRANSITION_SCHEMA
      ? input
      : this.resolveUiTransition(input);
    const target = transition.target;
    if (!target || !transition.active) {
      const result = {
        schema: XUTILS_UI_TRANSITION_RESULT_SCHEMA,
        status: target && transition.durationMs === 0 && !transition.disabled ? 'instant' : 'fallback',
        instant: true,
        disabledBy: transition.disabledBy || 'no-target',
        transition
      };
      dispatchUiEffectsEvent('transition-fallback', result);
      return result;
    }
    const keyframes = transitionKeyframes(transition.effect, transition.phase, transition);
    const result = await runTransitionWithTimeout(target, keyframes, {
      duration: transition.durationMs,
      easing: transition.easing,
      fill: 'both'
    }, input.onHandle);
    const completed = {
      ...result,
      transition,
      effect: transition.effect,
      phase: transition.phase,
      durationMs: transition.durationMs
    };
    dispatchUiEffectsEvent('transition-complete', completed);
    return completed;
  },
  // Accessibility-Helpers
  setAria(el, attrs = {}) {
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(`aria-${k}`, v));
  },
  focusTrap(container) {
    const focusable = container.querySelectorAll('a,button,input,textarea,[tabindex]:not([tabindex="-1"])');
    if (focusable.length) focusable[0].focus();
  },
  // Responsive-Helpers
  isMobile() {
    return window.matchMedia('(max-width: 600px)').matches;
  },
  // Color-Helpers
  hexToRgb(hex) {
    hex = hex.replace('#','');
    if (hex.length === 3) hex = hex.split('').map(x=>x+x).join('');
    const num = parseInt(hex,16);
    return [num>>16&255, num>>8&255, num&255];
  },
  contrastColor(hex) {
    const [r,g,b] = XUtils.hexToRgb(hex);
    return (r*0.299+g*0.587+b*0.114)>186 ? '#000' : '#fff';
  },
  // Format-Helpers
  formatDate(date, locale = 'de-DE') {
    return new Date(date).toLocaleDateString(locale);
  },
  formatNumber(num, locale = 'de-DE') {
    return new Intl.NumberFormat(locale).format(num);
  },
  // Misc
  uniqueId(prefix = 'xutils-') {
    return prefix + Math.random().toString(36).slice(2,10);
  },
  deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  },
  // LowCode Recipes: XTemplate
  XTemplate: {
    /**
     * Erzeugt eine XTend Card-Komponente
     * @param {Object} opts - Optionen: {title, content, actions, style}
     * @returns {HTMLElement}
     */
    card(opts = {}) {
      const card = XUtils.create('div', { className: 'x-card', style: opts.style || '' });
      if (opts.title) {
        const title = XUtils.create('div', { className: 'x-card-title', textContent: opts.title });
        card.appendChild(title);
      }
      if (opts.content) {
        const content = XUtils.create('div', { className: 'x-card-content', textContent: opts.content });
        card.appendChild(content);
      }
      if (opts.actions && Array.isArray(opts.actions)) {
        const actions = XUtils.create('div', { className: 'x-card-actions' });
        opts.actions.forEach(act => {
          const btn = XUtils.create('button', { className: 'x-card-btn', textContent: act.label });
          if (act.onClick) XUtils.on(btn, 'click', act.onClick);
          actions.appendChild(btn);
        });
        card.appendChild(actions);
      }
      return card;
    },
    /**
     * Erzeugt eine XTend Button-Komponente
     * @param {Object} opts - Optionen: {label, style, onClick}
     * @returns {HTMLElement}
     */
    button(opts = {}) {
      const btn = XUtils.create('button', { className: 'x-btn', textContent: opts.label || 'Button', style: opts.style || '' });
      if (opts.onClick) XUtils.on(btn, 'click', opts.onClick);
      return btn;
    },
    /**
     * Erzeugt ein XTend Modal
     * @param {Object} opts - Optionen: {title, content, actions, style}
     * @returns {HTMLElement}
     */
    modal(opts = {}) {
      const modal = XUtils.create('div', { className: 'x-modal', style: opts.style || '' });
      if (opts.title) {
        const title = XUtils.create('div', { className: 'x-modal-title', textContent: opts.title });
        modal.appendChild(title);
      }
      if (opts.content) {
        const content = XUtils.create('div', { className: 'x-modal-content', textContent: opts.content });
        modal.appendChild(content);
      }
      if (opts.actions && Array.isArray(opts.actions)) {
        const actions = XUtils.create('div', { className: 'x-modal-actions' });
        opts.actions.forEach(act => {
          const btn = XUtils.create('button', { className: 'x-modal-btn', textContent: act.label });
          if (act.onClick) XUtils.on(btn, 'click', act.onClick);
          actions.appendChild(btn);
        });
        modal.appendChild(actions);
      }
      return modal;
    }
  }
};

export {
  XUTILS_BOUNDARY_PROBE_SCHEMA,
  XUTILS_IMPORT_POLICY_RESULT_SCHEMA,
  XUTILS_IMPORT_POLICY_SCHEMA,
  XUTILS_UI_EFFECTS_SCHEMA,
  XUTILS_UI_TRANSITION_RESULT_SCHEMA,
  XUTILS_UI_TRANSITION_SCHEMA,
  XUTILS_UTILITY_CONTRACT_SCHEMA
};
