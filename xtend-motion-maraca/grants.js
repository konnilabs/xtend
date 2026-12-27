const channels = new Map([
  ['rotate', 'rotate'], ['scale', 'scale'], ['opacity', 'opacity'],
  ['translateX', 'translate'], ['translateY', 'translate']
]);

function invalid(path, message) {
  throw Object.assign(new TypeError(message), { path });
}

export function motionChannel(property, transitions, path) {
  const channel = channels.get(property);
  if (!channel || (transitions && channel === 'opacity')) {
    invalid(path, 'Unsupported or reserved Motion property: ' + property);
  }
  return channel;
}

// Read only own data fields. Never forward a mutable grant, getter or DOM handle.
function record(value, fields, path) {
  if (!value || typeof value !== 'object' ||
      ![null, Object.prototype].includes(Object.getPrototypeOf(value))) {
    invalid(path, 'Expected a Motion target record');
  }
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string') invalid(path, 'Expected a string field');
    if (!fields.has(key)) {
      invalid(path + '/' + key.replaceAll('~', '~0').replaceAll('/', '~1'), 'Unknown Motion field: ' + key);
    }
  }
  const copy = Object.create(null);
  for (const key of fields) {
    const field = Object.getOwnPropertyDescriptor(value, key);
    if (!field?.enumerable || !Object.hasOwn(field, 'value')) {
      invalid(path + '/' + key, 'Expected an explicit Motion field: ' + key);
    }
    copy[key] = field.value;
  }
  return copy;
}

const grantFields = new Set(['surfaceId', 'property']);

// At build time the manifest supplies the scope. At runtime the host validates
// the same channels and resolves surfaces against the committed app after boot.
export function validateMotionGrants(scene, targets, scope) {
  const inputs = record(targets, new Set(scene.targets), '/targets');
  const grants = Object.create(null), claims = new Set();
  const properties = new Map(scene.tracks.map(track => [track.target, track.property]));
  for (const name of scene.targets) {
    const path = '/targets/' + name;
    const { surfaceId, property } = record(inputs[name], grantFields, path);
    if (typeof surfaceId !== 'string' || !/^[A-Za-z_][\w-]*(?:\.[A-Za-z_][\w-]*)*$/.test(surfaceId) ||
        ['__proto__', 'prototype', 'constructor'].includes(surfaceId)) {
      invalid(path + '/surfaceId', 'Expected a local Motion surface id');
    }
    if (scope && !scope.surfaces.has(surfaceId)) invalid(path + '/surfaceId', 'Undeclared Motion surface: ' + surfaceId);
    if (property !== properties.get(name)) invalid(path + '/property', 'Motion property does not match track: ' + name);
    const channel = motionChannel(property, scope?.transitions, path + '/property');
    const slot = JSON.stringify([surfaceId, channel]);
    if (claims.has(slot)) invalid(path + '/property', 'Motion property already reserved');
    claims.add(slot);
    grants[name] = Object.freeze({ surfaceId, property });
  }
  return Object.freeze(grants);
}
