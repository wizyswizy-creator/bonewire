// Animation helpers that work on the project alone: arms that reach, poses between keys,
// saved movements, changing many drawings, mouths from sound, moods, camera shake,
// cutting and joining lines, mirrors and guides. No screen code here.
(function () {
const m = globalThis.Bonewire;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ---------- characters ----------
const rootOf = (project, layer) => { let l = layer; while (l.parent && m.getLayer(project, l.parent)) l = m.getLayer(project, l.parent); return l; };
// The layer with everything attached to the same top layer, in drawing order.
function familyOf(project, layerId) {
  const root = rootOf(project, m.getLayer(project, layerId)).id;
  return project.layers.filter((l) => rootOf(project, l).id === root);
}
// Turns an upper arm and a forearm so the hand gets to a point. The hand is this layer, the
// forearm is what it is attached to, and the upper arm is what that is attached to.
const canReach = (project, layer) => { const p = layer.parent && m.getLayer(project, layer.parent); return !!(p && p.parent && m.getLayer(project, p.parent)); };
function reach(project, handId, frame, to, animate = false) {
  const hand = m.getLayer(project, handId), fore = m.getLayer(project, hand.parent), upper = m.getLayer(project, fore.parent);
  const at = (l) => m.apply(m.worldMatrix(project, l, frame), m.pivotOf(project, l)), S = at(upper), E = at(fore), H = at(hand);
  const a = Math.hypot(E.x - S.x, E.y - S.y), b = Math.hypot(H.x - E.x, H.y - E.y);
  if (a < 1 || b < 1) return project; // The joints are in the same place, so there is no arm to bend.
  const d = clamp(Math.hypot(to.x - S.x, to.y - S.y), Math.abs(a - b) + 0.01, a + b - 0.01), aim = Math.atan2(to.y - S.y, to.x - S.x);
  const bend = Math.sign((E.x - S.x) * (H.y - E.y) - (E.y - S.y) * (H.x - E.x)) || 1; // Keeps the elbow on its side.
  const first = aim - bend * Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  const elbow = { x: S.x + Math.cos(first) * a, y: S.y + Math.sin(first) * a }, end = { x: S.x + Math.cos(aim) * d, y: S.y + Math.sin(aim) * d };
  const small = (r) => Math.atan2(Math.sin(r), Math.cos(r)) * (180 / Math.PI);
  const one = small(first - Math.atan2(E.y - S.y, E.x - S.x)), whole = small(Math.atan2(end.y - elbow.y, end.x - elbow.x) - Math.atan2(H.y - E.y, H.x - E.x));
  // A mirrored parent turns the other way.
  const way = (l) => { const p = l.parent && m.getLayer(project, l.parent), w = p ? m.worldMatrix(project, p, frame) : [1, 0, 0, 1]; return w[0] * w[3] - w[1] * w[2] < 0 ? -1 : 1; };
  const turn = (p, l, by) => m.setValues(p, l.id, frame, { rotation: m.readValue(l, "rotation", frame) + by }, animate);
  return turn(turn(project, upper, one * way(upper)), fore, small(((whole - one) * Math.PI) / 180) * way(fore));
}

// ---------- between two poses ----------
// The keyframes just before and after a frame, over these layers. Null when it isn't between two.
function keysAround(project, ids, frame) {
  let before = -1, after = Infinity;
  for (const id of ids) for (const f of m.keyFrames(m.track(project, id))) { if (f < frame) before = Math.max(before, f); if (f > frame) after = Math.min(after, f); }
  return before < 0 || after === Infinity ? null : { before, after };
}
// Makes a pose at this frame that is t of the way from the one before to the one after.
// 0.5 is the middle, and more than 1 goes past the second pose.
function breakdown(project, ids, frame, t) {
  const around = keysAround(project, ids, frame);
  if (!around) return project;
  let next = project;
  for (const id of ids) {
    const thing = m.track(project, id), changes = {};
    for (const name of Object.keys(thing.keys)) {
      const a = m.readValue(thing, name, around.before), b = m.readValue(thing, name, around.after);
      if (a !== b) changes[name] = a + (b - a) * t;
    }
    if (Object.keys(changes).length) next = m.setValues(next, id, frame, changes);
  }
  return next;
}

// ---------- saved movements ----------
const PLACE = ["x", "y"]; // These are kept as distances, so a movement starts wherever the character is.
function takeClip(project, ids, from, to, name) {
  const parts = ids.map((id) => {
    const l = m.getLayer(project, id), keys = {};
    for (const n of Object.keys(l.keys)) {
      const list = l.keys[n].filter((k) => k.frame >= from && k.frame <= to), base = PLACE.includes(n) ? m.readValue(l, n, from) : 0;
      if (!list.length) continue;
      const whole = list.map((k) => ({ ...k, frame: k.frame - from, value: k.value - base })), at = (f) => ({ frame: f - from, value: m.readValue(l, n, f) - base, ease: [0, 0, 1, 1], hold: false });
      if (whole[0].frame > 0) whole.unshift(at(from));
      if (whole[whole.length - 1].frame < to - from) whole.push(at(to));
      keys[n] = whole;
    }
    return { name: l.name, keys };
  }).filter((p) => Object.keys(p.keys).length);
  return parts.length ? { id: m.newId(), name, length: to - from, parts } : null;
}
// Puts a saved movement on these layers, starting at a frame. Parts go to the layer with the
// same name, or to the layer in the same place in the order. speed 2 is twice as fast.
function useClip(project, ids, clip, frame, { times = 1, speed = 1 } = {}) {
  const layers = ids.map((id) => m.getLayer(project, id)), used = new Set(), length = Math.max(1, Math.round(clip.length / speed));
  let next = project;
  clip.parts.forEach((part, i) => {
    const l = layers.find((x) => x.name === part.name && !used.has(x.id)) || (clip.parts.length === 1 || layers[i] ? layers.filter((x) => !used.has(x.id))[0] : null);
    if (!l) return;
    used.add(l.id);
    const keys = { ...l.keys }, end = frame + length * times;
    for (const [n, list] of Object.entries(part.keys)) {
      const base = PLACE.includes(n) ? m.readValue(l, n, frame) : 0, last = list[list.length - 1], add = new Map();
      for (let t = 0; t < times; t++) for (const k of list) {
        const travelled = PLACE.includes(n) ? (last.value - list[0].value) * t : 0; // A walk keeps going forward.
        const f = frame + t * length + Math.round(k.frame / speed);
        if (f < m.MAX_FRAMES) add.set(f, { ...k, frame: f, value: base + travelled + k.value });
      }
      keys[n] = [...(keys[n] || []).filter((k) => k.frame < frame || k.frame > end), ...add.values()].sort((a, b) => a.frame - b.frame);
    }
    next = { ...m.updateLayer(next, l.id, { keys }), frameCount: Math.min(m.MAX_FRAMES, Math.max(next.frameCount, end + 1)) };
  });
  return next;
}

// ---------- many drawings at once ----------
// x, y in pixels, size where 1 is the same, and from and to are colors to swap.
function editMany(project, drawingIds, { x = 0, y = 0, size = 1, from = null, to = null }) {
  const cx = project.width / 2, cy = project.height / 2, t = [size, 0, 0, size, cx - cx * size + x, cy - cy * size + y], still = !x && !y && size === 1;
  const drawings = { ...project.drawings };
  for (const id of new Set(drawingIds)) {
    const d = drawings[id];
    if (d) drawings[id] = { ...d, items: d.items.map((it) => { const moved = still ? it : m.transformItem(it, t); return from && to && it.swatchId === from ? { ...moved, swatchId: to } : moved; }) };
  }
  return { ...project, drawings };
}

// ---------- mouths from sound ----------
// 0 closed, 1 a little open, 2 wide open, for each frame. wave has perFrame loudness values a frame.
function mouthShapes(wave, perFrame, frames) {
  const loud = Array.from({ length: frames }, (_, f) => { let s = 0; for (let i = 0; i < perFrame; i++) s += wave[f * perFrame + i] || 0; return s / perFrame; });
  const sorted = loud.filter((v) => v > 0.02).sort((a, b) => a - b), high = sorted[Math.floor(sorted.length * 0.9)] || 1;
  const out = loud.map((v) => (v < Math.max(0.03, high * 0.14) ? 0 : v < high * 0.55 ? 1 : 2));
  // A mouth that changes for one frame only looks like a flicker.
  for (let i = 1; i < out.length - 1; i++) if (out[i] !== out[i - 1] && out[i] !== out[i + 1]) out[i] = out[i - 1];
  return out;
}
// Shows the chosen drawing for each shape. mouths is [closed, a little open, wide].
function useMouths(project, layerId, shapes, mouths, from = 0) {
  const layer = m.getLayer(project, layerId), end = from + shapes.length, after = layer.exposures[m.exposureIndexAt(layer, end)];
  const made = [];
  shapes.forEach((s, i) => { if (i === 0 || mouths[s] !== mouths[shapes[i - 1]]) made.push({ start: from + i, drawingId: mouths[s] }); });
  const tail = end < project.frameCount && after && !layer.exposures.some((e) => e.start === end) ? [{ start: end, drawingId: after.drawingId }] : [];
  // The drawings themselves stay, even when a mouth isn't used, so nothing drawn is lost.
  const exposures = [...layer.exposures.filter((e) => e.start < from), ...made, ...tail, ...layer.exposures.filter((e) => e.start >= end)];
  return m.updateLayer(project, layerId, { exposures });
}

// ---------- moods: other colors for the same drawings ----------
const colorsNow = (project) => Object.fromEntries(project.palette.map((s) => [s.id, s.color]));
const keepMood = (project) => (project.moods || []).map((d) => (d.id === project.mood ? { ...d, colors: colorsNow(project) } : d));
function addMood(project, name) {
  const first = project.moods && project.moods.length ? keepMood(project) : [{ id: m.newId(), name: "Normal", colors: colorsNow(project) }], made = { id: m.newId(), name, colors: colorsNow(project) };
  return { ...project, moods: [...first, made], mood: made.id };
}
function useMood(project, id) {
  const moods = keepMood(project), mood = moods.find((d) => d.id === id);
  return mood ? { ...project, moods, mood: id, palette: project.palette.map((s) => ({ ...s, color: mood.colors[s.id] || s.color })) } : project;
}
function deleteMood(project, id) {
  const rest = project.moods.filter((d) => d.id !== id);
  if (rest.length < 2) { const p = useMood(project, rest[0].id); return { ...p, moods: [], mood: null }; }
  return { ...(project.mood === id ? useMood(project, rest[0].id) : project), moods: (project.mood === id ? keepMood(useMood(project, rest[0].id)) : project.moods).filter((d) => d.id !== id) };
}

// ---------- the camera in someone's hands ----------
// Smooth random movement from -1 to 1. The same frame always gives the same place.
function sway(seed, t) {
  const i = Math.floor(t), f = t - i, s = f * f * (3 - 2 * f), at = (n) => m.random(seed + n) * 2 - 1;
  return at(i) * (1 - s) + at(i + 1) * s;
}
// shake: { drift, hits: [{ frame, power, length }] }. Returns x, y and turn for one frame.
function shakeAt(shake, frame) {
  if (!shake) return null;
  let x = sway(11, frame * 0.09) * shake.drift, y = sway(507, frame * 0.11) * shake.drift, turn = sway(913, frame * 0.07) * shake.drift * 0.03;
  for (const h of shake.hits) {
    const t = (frame - h.frame) / h.length;
    if (t < 0 || t >= 1) continue;
    const p = h.power * (1 - t) ** 2;
    x += (m.random(h.frame * 7 + frame * 3) * 2 - 1) * p; y += (m.random(h.frame * 7 + frame * 3 + 1) * 2 - 1) * p; turn += (m.random(h.frame * 7 + frame * 3 + 2) * 2 - 1) * p * 0.04;
  }
  return { x, y, turn };
}

// ---------- cutting and joining lines ----------
// Where two short lines cross: how far along the first one, or null.
function crossing(a, b, c, d) {
  const rx = b.x - a.x, ry = b.y - a.y, sx = d.x - c.x, sy = d.y - c.y, k = rx * sy - ry * sx;
  if (Math.abs(k) < 1e-9) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / k, u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / k;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}
// Removes the part of the line under p, up to where it crosses other lines. Null when no line is there.
function trimAt(items, p, near) {
  const i = items.findLastIndex((it) => it.type === "stroke" && it.points.length > 1 && m.touches(it, p, near));
  if (i === -1) return null;
  const line = items[i], pts = line.points;
  let here = 0, best = Infinity;
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1], dx = b.x - a.x, dy = b.y - a.y, t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
    if (d < best) { best = d; here = k + t; }
  }
  const cuts = [];
  for (let k = 0; k < pts.length - 1; k++) items.forEach((other, n) => {
    if (other.type !== "stroke") return;
    for (let q = 0; q < other.points.length - 1; q++) {
      if (n === i && Math.abs(q - k) < 2) continue; // A line always touches itself next door.
      const t = crossing(pts[k], pts[k + 1], other.points[q], other.points[q + 1]);
      if (t !== null) cuts.push(k + t);
    }
  });
  const from = Math.max(...cuts.filter((c) => c < here - 1e-6), -1), to = Math.min(...cuts.filter((c) => c > here + 1e-6), Infinity);
  const at = (c) => { const k = Math.min(pts.length - 2, Math.floor(c)), t = c - k, a = pts[k], b = pts[k + 1]; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, pressure: a.pressure + (b.pressure - a.pressure) * t }; };
  const parts = [];
  if (from >= 0) parts.push([...pts.slice(0, Math.floor(from) + 1), at(from)]);
  if (to !== Infinity) parts.push([at(to), ...pts.slice(Math.floor(to) + 1)]);
  const keep = parts.filter((list) => list.length > 1 && list.some((q) => Math.hypot(q.x - list[0].x, q.y - list[0].y) > 0.5)).map((points) => ({ ...line, points }));
  return [...items.slice(0, i), ...keep, ...items.slice(i + 1)];
}
// Joins the chosen lines into one, always taking the closest end next.
function joinLines(items, chosen) {
  const lines = chosen.filter((i) => items[i] && items[i].type === "stroke");
  if (lines.length < 2) return null;
  const rest = lines.slice(1).map((i) => items[i].points);
  let points = items[lines[0]].points;
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  while (rest.length) {
    let best = null;
    rest.forEach((q, n) => { for (const [front, back] of [[false, false], [false, true], [true, false], [true, true]]) { const d = gap(front ? points[0] : points[points.length - 1], back ? q[q.length - 1] : q[0]); if (!best || d < best.d) best = { d, n, front, back }; } });
    let q = rest.splice(best.n, 1)[0];
    if (best.front) { if (!best.back) q = q.slice().reverse(); points = [...q, ...points]; } else { if (best.back) q = q.slice().reverse(); points = [...points, ...q]; }
  }
  const at = lines[0];
  return { items: items.map((it, i) => (i === at ? { ...it, points } : it)).filter((_, i) => i === at || !lines.includes(i)), at: at - lines.filter((i) => i < at).length };
}
// Thin ends: start and end are how much of the line gets thinner, from 0 to 1.
function taper(points, start, end) {
  const total = points.reduce((n, p, i) => n + (i ? Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) : 0), 0);
  if (!total || (!start && !end)) return points;
  let gone = 0;
  return points.map((p, i) => {
    if (i) gone += Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y);
    const t = gone / total, a = start ? Math.min(1, t / start) : 1, b = end ? Math.min(1, (1 - t) / end) : 1;
    return { ...p, pressure: p.pressure * Math.sin((Math.min(a, b) * Math.PI) / 2) };
  });
}

// ---------- mirrors and guides ----------
// The matrices for the extra copies. kind: "side", "updown", "both", or a number of turns.
function mirrors(kind, w, h) {
  const side = [-1, 0, 0, 1, w, 0], up = [1, 0, 0, -1, 0, h];
  if (kind === "side") return [side];
  if (kind === "updown") return [up];
  if (kind === "both") return [side, up, [-1, 0, 0, -1, w, h]];
  const n = Number(kind);
  return n > 1 ? Array.from({ length: n - 1 }, (_, i) => m.around(w / 2, h / 2, ((i + 1) * 360) / n, 1, 1)) : [];
}
const guidePoints = (kind, w, h) => ({ one: [{ x: w / 2, y: h * 0.45 }], two: [{ x: -w * 0.1, y: h * 0.45 }, { x: w * 1.1, y: h * 0.45 }], three: [{ x: -w * 0.1, y: h * 0.4 }, { x: w * 1.1, y: h * 0.4 }, { x: w / 2, y: h * 1.8 }] }[kind] || []);
// Keeps a line on the guide it started along. from is where it began and dir is where it first went.
function guideLine(guides, from, dir) {
  const ways = guides.points.map((v) => ({ x: v.x - from.x, y: v.y - from.y }));
  if (guides.kind === "grid" || guides.kind === "one" || guides.kind === "two") ways.push({ x: 0, y: 1 });
  if (guides.kind === "grid" || guides.kind === "one") ways.push({ x: 1, y: 0 });
  let best = null, score = -1;
  for (const v of ways) { const l = Math.hypot(v.x, v.y); if (l < 1) continue; const s = Math.abs((v.x * dir.x + v.y * dir.y) / l); if (s > score) { score = s; best = { x: v.x / l, y: v.y / l }; } }
  return best ? (p) => { const t = (p.x - from.x) * best.x + (p.y - from.y) * best.y; return { ...p, x: from.x + best.x * t, y: from.y + best.y * t }; } : (p) => p;
}

Object.assign(m, { rootOf, familyOf, canReach, reach, keysAround, breakdown, takeClip, useClip, editMany, mouthShapes, useMouths, addMood, useMood, deleteMood, sway, shakeAt, trimAt, joinLines, taper, mirrors, guidePoints, guideLine });
})();
