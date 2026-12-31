// Small maths used by the rig, the camera and the selection tools.
// A matrix is six numbers in the order Canvas setTransform() uses.
(function () {
const multiply = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const apply = (m, p) => ({ ...p, x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] });
function invert([a, b, c, d, e, f]) {
  const k = a * d - b * c || 1e-9;
  return [d / k, -b / k, -c / k, a / k, (c * f - d * e) / k, (b * e - a * f) / k];
}
const scaleOf = (m) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
// Turn (degrees) and scale around a point, then move.
function around(px, py, degrees, sx, sy, x = 0, y = 0) {
  const r = (degrees * Math.PI) / 180, cos = Math.cos(r), sin = Math.sin(r);
  const a = cos * sx, b = sin * sx, c = -sin * sy, d = cos * sy;
  return [a, b, c, d, x + px - (a * px + c * py), y + py - (b * px + d * py)];
}

// Speed curves between two keyframes: 0,0,1,1 is a steady speed.
function ease(t, [x1, y1, x2, y2]) {
  const curve = (a, b, u) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3;
  let low = 0, high = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (low + high) / 2;
    if (curve(x1, x2, mid) < t) low = mid; else high = mid;
  }
  return curve(y1, y2, (low + high) / 2);
}
function valueAt(keys, frame) {
  if (frame <= keys[0].frame) return keys[0].value;
  const i = keys.findIndex((k) => k.frame > frame);
  if (i === -1) return keys[keys.length - 1].value;
  const a = keys[i - 1], b = keys[i];
  if (a.hold) return a.value;
  return a.value + (b.value - a.value) * ease((frame - a.frame) / (b.frame - a.frame), a.ease);
}

// The same seed always gives the same number, so textures never flicker.
function random(seed) {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
globalThis.Bonewire = { multiply, apply, invert, scaleOf, around, ease, valueAt, random };
})();
