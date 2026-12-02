// SPDX-License-Identifier: Apache-2.0
/** Private native-command limits. The Controller owns their generation/lifetime;
 * legacy record/snapshot bounds keep their original six-field wire contract. */
export const SURFACE_BOUNDS_LIMITS_API_VERSION = '1.0.0';
export const SURFACE_BOUNDS_LIMITS_SCHEMA = 'xtend.surface.bounds-limits.v1';
export function constrainSurfaceBounds(bounds, input = {}, retained) {
  if (retained && retained.schema !== SURFACE_BOUNDS_LIMITS_SCHEMA) throw new TypeError('Surface bounds limits require v1.');
  const limits = {schema: SURFACE_BOUNDS_LIMITS_SCHEMA};
  for (const name of ['maxWidth', 'maxHeight']) {
    const descriptor = Object.getOwnPropertyDescriptor(input, name);
    const value = descriptor ? descriptor.value : retained?.[name];
    if (descriptor && !Object.hasOwn(descriptor, 'value')) throw new TypeError('Surface maxima must be own numeric data.');
    if (value !== undefined) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new TypeError('Surface maxima must be finite nonnegative numbers.');
      const minimum = name === 'maxWidth' ? bounds.minWidth : bounds.minHeight;
      if (value < minimum) throw new RangeError('Surface maximum cannot be smaller than its minimum.');
      limits[name] = value;
    }
  }
  return {bounds: {...bounds,
    width: Math.min(bounds.width, limits.maxWidth ?? Infinity),
    height: Math.min(bounds.height, limits.maxHeight ?? Infinity)}, limits: Object.freeze(limits)};
}
