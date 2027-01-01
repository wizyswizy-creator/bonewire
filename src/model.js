// Project data and every change that can be made to it. No screen code here.
// Projects are never changed in place: each function returns a new project that
// shares the unchanged parts. That keeps undo simple and cheap.
(function () {
const m = globalThis.Bonewire;
const DEFAULT_PALETTE = [
  ["Line", "#1b1b1b"], ["Skin", "#f2c29b"], ["Red", "#d64545"], ["Orange", "#ee9a3a"],
  ["Yellow", "#f4d35e"], ["Green", "#4c9f70"], ["Blue", "#3a7bd5"], ["White", "#ffffff"],
];
// Every number that can be animated, with its normal value.
const LAYER_VALUES = {
  x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1,
  blur: 0, glow: 0, shadow: 0, brightness: 1, saturation: 1, hue: 0,
};
const CAMERA_VALUES = { x: 0, y: 0, rotation: 0, zoom: 1 };
const PICTURE = /^data:image\/(png|jpeg|webp|gif);base64,/;
const BLENDS = ["source-over", "multiply", "screen", "lighter", "overlay"];
const EASES = {
  smooth: [0.42, 0, 0.58, 1], steady: [0, 0, 1, 1], slowStart: [0.6, 0, 1, 1], slowEnd: [0, 0, 0.4, 1], overshoot: [0.34, 1.56, 0.64, 1],
};
const FOCAL = 1000; // A layer at distance 0 appears at its normal size.
const MISSING_COLOR = "#ff00ff"; // Shows clearly when a palette color was deleted.

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

const WHITE = { type: "color", color: "#ffffff" };
const MAX_FRAMES = 5000;
function createProject({ width = 960, height = 540, fps = 12, frameCount = 1, name, description = "", background = WHITE, exposure = 1, layers = 1 } = {}) {
  return {
    version: 4, id: newId(), width, height, fps, frameCount, ...(name && { name }), description,
    background, // Behind everything: { type: "color", color }, { type: "none" } or { type: "image", data }.
    exposure, // How many frames a new drawing holds.
    notes: [], bookmarks: [],
    palette: DEFAULT_PALETTE.map(([name, color]) => ({ id: newId(), name, color })),
    layers: Array.from({ length: layers }, (_, i) => createLayer("Layer " + (i + 1))), // First layer is at the back.
    camera: { values: { ...CAMERA_VALUES }, keys: {} },
    audio: null,
    drawings: {},
  };
}

function createLayer(name) {
  return {
    id: newId(), name, visible: true, locked: false, exposures: [],
    parent: null, pivot: null, z: 0, blend: "source-over", masked: false, // A null pivot means the middle.
    values: { ...LAYER_VALUES }, keys: {}, emitter: null,
    colors: null, // The palette colors that belong to this character, or null for no rule.
  };
}

// ---------- reading ----------
function getLayer(project, layerId) {
  return project.layers.find((l) => l.id === layerId);
}

// Index of the exposure showing at a frame, or -1.
function exposureIndexAt(layer, frame) {
  let i = -1;
  while (i + 1 < layer.exposures.length && layer.exposures[i + 1].start <= frame) i++;
  return i;
}

function drawingAt(layer, frame) {
  const i = exposureIndexAt(layer, frame);
  return i === -1 ? null : layer.exposures[i].drawingId;
}

// The drawings before and after this one, nearest first. Steps by drawing, not by frame.
function onionDrawings(layer, frame, before, after) {
  const i = exposureIndexAt(layer, frame);
  const shown = drawingAt(layer, frame);
  const ids = (list, count) => list.map((e) => e.drawingId).filter((id) => id && id !== shown).slice(0, count);
  return {
    previous: ids(layer.exposures.slice(0, Math.max(0, i)).reverse(), before),
    next: ids(layer.exposures.slice(i + 1), after),
  };
}

function exposureEnd(project, layer, index) {
  const next = layer.exposures[index + 1];
  return next ? next.start : project.frameCount;
}

function lastStart(project, exceptLayerId) {
  let last = 0;
  for (const l of project.layers) {
    if (l.id === exceptLayerId) continue;
    for (const e of l.exposures) last = Math.max(last, e.start);
  }
  return last;
}

function frameAtTime(seconds, fps, frameCount) {
  return Math.floor(seconds * fps) % frameCount;
}

function colorOf(project, swatchId) {
  const s = project.palette.find((x) => x.id === swatchId);
  return s ? s.color : MISSING_COLOR;
}

// ---------- movement, effects and camera ----------
// Puts a value back to normal and removes its keyframes.
function resetValue(project, target, name) {
  const thing = track(project, target), { [name]: _, ...keys } = thing.keys;
  const normal = (target === "camera" ? CAMERA_VALUES : LAYER_VALUES)[name];
  return updateTrack(project, target, { keys, values: { ...thing.values, [name]: normal } });
}
// A target is a layer id, or "camera".
const track = (project, target) => (target === "camera" ? project.camera : getLayer(project, target));
function updateTrack(project, target, changes) {
  return target === "camera" ? { ...project, camera: { ...project.camera, ...changes } } : updateLayer(project, target, changes);
}
function readValue(thing, name, frame) {
  const keys = thing.keys[name];
  return keys && keys.length ? m.valueAt(keys, frame) : thing.values[name];
}
const keyAt = (thing, name, frame) => (thing.keys[name] || []).find((k) => k.frame === frame);
function keyFrames(thing) {
  return [...new Set(Object.values(thing.keys).flatMap((list) => list.map((k) => k.frame)))].sort((a, b) => a - b);
}
function putKey(list, frame, value) {
  const old = list.find((k) => k.frame === frame);
  const before = list.filter((k) => k.frame < frame).pop();
  const key = old ? { ...old, value } : { frame, value, ease: before ? before.ease : EASES.smooth, hold: before ? before.hold : false };
  return [...list.filter((k) => k.frame !== frame), key].sort((a, b) => a.frame - b.frame);
}
// Changes values. A value that already has keyframes gets one here. With animate on,
// the first change also keeps the old value on frame 1, so the movement has a start.
function setValues(project, target, frame, changes, animate = false) {
  const thing = track(project, target), values = { ...thing.values }, keys = { ...thing.keys };
  for (const [name, value] of Object.entries(changes)) {
    const list = keys[name] || [];
    if (list.length) keys[name] = putKey(list, frame, value);
    else if (animate) keys[name] = putKey(frame > 0 ? putKey([], 0, values[name]) : [], frame, value);
    else values[name] = value;
  }
  return updateTrack(project, target, { values, keys });
}
function toggleKey(project, target, name, frame) {
  const thing = track(project, target), value = readValue(thing, name, frame), keys = { ...thing.keys };
  if (!keyAt(thing, name, frame)) keys[name] = putKey(keys[name] || [], frame, value);
  else {
    keys[name] = keys[name].filter((k) => k.frame !== frame);
    if (!keys[name].length) { delete keys[name]; return updateTrack(project, target, { keys, values: { ...thing.values, [name]: value } }); }
  }
  return updateTrack(project, target, { keys });
}
function editKeysAt(project, target, frame, change) {
  const thing = track(project, target), keys = {};
  for (const [name, list] of Object.entries(thing.keys)) {
    keys[name] = list.map((k) => (k.frame === frame ? { ...k, ...change } : k));
  }
  return updateTrack(project, target, { keys });
}
const setEase = (project, target, frame, name) =>
  editKeysAt(project, target, frame, name === "hold" ? { hold: true } : { hold: false, ease: EASES[name] });
// A custom speed curve: two handles, [x1, y1, x2, y2], as the cubic bezier uses them.
const setEaseCurve = (project, target, frame, curve) =>
  editKeysAt(project, target, frame, { hold: false, ease: curve.map((v) => Math.round(v * 1000) / 1000) });

// ---------- particles ----------
// A particle layer throws copies of its drawing. Each copy is worked out from the
// frame number alone, so a jump to any frame matches what playing up to it shows.
const EMITTER = { perFrame: 2, life: 24, speed: 40, spread: Math.PI / 4, angle: -Math.PI / 2, gravity: 1, seed: 1 };
const MAX_PARTICLES = 3000;
const num = (v, lo, hi, fallback) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback);
// Pass null to turn particles off. Missing or bad numbers keep their old value.
function setEmitter(project, layerId, fields) {
  if (!fields) return updateLayer(project, layerId, { emitter: null });
  const layer = getLayer(project, layerId), old = layer.emitter || { ...EMITTER, seed: Math.floor(Math.random() * 1e6) };
  const e = { ...old, ...fields };
  return updateLayer(project, layerId, {
    emitter: {
      perFrame: Math.round(num(e.perFrame, 1, 6, old.perFrame)),
      life: Math.round(num(e.life, 1, 120, old.life)),
      speed: num(e.speed, 0, 200, old.speed),
      spread: num(e.spread, 0, Math.PI * 2, old.spread),
      angle: num(e.angle, -Math.PI * 2, Math.PI * 2, old.angle),
      gravity: num(e.gravity, -5, 5, old.gravity),
      seed: Math.floor(num(e.seed, 0, 1e9, old.seed)),
      wind: num(e.wind, 0, 60, old.wind || 0), vary: num(e.vary, 0, 1, old.vary || 0), spin: num(e.spin, 0, 45, old.spin || 0),
    },
  });
}
// Where each live particle is, relative to the layer, with its opacity.
function particlesAt(emitter, frame) {
  if (!emitter) return [];
  const last = Math.floor(frame * emitter.perFrame), first = Math.max(0, Math.ceil((frame - emitter.life) * emitter.perFrame));
  const out = [];
  for (let i = first; i <= last && out.length < MAX_PARTICLES; i++) {
    const age = frame - i / emitter.perFrame;
    if (age < 0 || age >= emitter.life) continue; // Gone once its life is over.
    const angle = emitter.angle + (m.random(emitter.seed + i * 2) - 0.5) * emitter.spread;
    const speed = emitter.speed * (0.5 + m.random(emitter.seed + i * 2 + 1));
    const r = (n) => m.random(emitter.seed + i * 2 + n * 7919) * 2 - 1, blow = emitter.wind ? Math.sin(age * 0.25 + r(1) * 3) * emitter.wind * Math.min(1, age / 6) : 0;
    out.push({
      x: Math.cos(angle) * speed * age + blow,
      y: Math.sin(angle) * speed * age + 0.5 * emitter.gravity * age * age,
      opacity: 1 - age / emitter.life,
      ...(emitter.vary && { size: 1 + r(2) * emitter.vary * 0.8 }), ...(emitter.spin && { turn: r(3) * 180 + r(4) * emitter.spin * age }),
    });
  }
  return out;
}

// Makes a layer look the same size at its current distance, by scaling it up by the
// same amount the camera shrinks it. Scale keyframes are scaled too.
function keepSize(project, layerId) {
  const layer = getLayer(project, layerId), f = (FOCAL + layer.z) / FOCAL;
  if (!(f > 0) || f === 1) return project;
  const values = { ...layer.values, scaleX: layer.values.scaleX * f, scaleY: layer.values.scaleY * f };
  const keys = { ...layer.keys };
  for (const name of ["scaleX", "scaleY"]) {
    if (keys[name]) keys[name] = keys[name].map((k) => ({ ...k, value: k.value * f }));
  }
  return updateLayer(project, layerId, { values, keys });
}
function moveKeys(project, target, from, to) {
  if (from === to) return project;
  const thing = track(project, target), keys = {};
  for (const [name, list] of Object.entries(thing.keys)) {
    const moving = list.find((k) => k.frame === from);
    keys[name] = moving ? [...list.filter((k) => k !== moving && k.frame !== to), { ...moving, frame: to }].sort((a, b) => a.frame - b.frame) : list;
  }
  return updateTrack(project, target, { keys });
}

const pivotOf = (project, layer) => layer.pivot || { x: project.width / 2, y: project.height / 2 };
function localMatrix(project, layer, frame) {
  const v = (n) => readValue(layer, n, frame), p = pivotOf(project, layer);
  const safe = (n) => (Math.abs(n) < 0.001 ? 0.001 : n); // Zero size could never be undone by dragging.
  const [low, high] = layer.limits || [-Infinity, Infinity]; // How far this joint may turn.
  return m.around(p.x, p.y, Math.min(high, Math.max(low, v("rotation"))), safe(v("scaleX")), safe(v("scaleY")), v("x"), v("y"));
}
// Moves the point a layer turns around, without moving the picture on this frame.
function movePivot(project, layerId, frame, to) {
  const layer = getLayer(project, layerId), old = pivotOf(project, layer), l = localMatrix(project, layer, frame);
  const shiftBy = (d, a, b) => old[d] - to[d] - (a * (old.x - to.x) + b * (old.y - to.y));
  const by = { x: shiftBy("x", l[0], l[2]), y: shiftBy("y", l[1], l[3]) }, values = { ...layer.values }, keys = { ...layer.keys };
  for (const n of ["x", "y"]) {
    values[n] += by[n];
    if (keys[n]) keys[n] = keys[n].map((k) => ({ ...k, value: k.value + by[n] }));
  }
  return updateLayer(project, layerId, { pivot: { x: to.x, y: to.y }, values, keys });
}
// A layer's own movement combined with its parent's, and its parent's parent's.
function worldMatrix(project, layer, frame) {
  const own = localMatrix(project, layer, frame), parent = layer.parent && getLayer(project, layer.parent);
  return parent ? m.multiply(worldMatrix(project, parent, frame), own) : own;
}
// Far layers look smaller and move less when the camera moves.
function cameraMatrix(project, layer, frame) {
  const v = (n) => readValue(project.camera, n, frame), cx = project.width / 2, cy = project.height / 2;
  const s = (Math.max(0.01, v("zoom")) * FOCAL) / Math.max(50, FOCAL + layer.z);
  const shake = project.camera.shake && m.shakeAt(project.camera.shake, frame), q = shake || { x: 0, y: 0, turn: 0 };
  return m.multiply(m.around(cx, cy, -v("rotation") - q.turn, s, s), [1, 0, 0, 1, -v("x") - q.x, -v("y") - q.y]);
}
const viewMatrix = (project, layer, frame) => m.multiply(cameraMatrix(project, layer, frame), worldMatrix(project, layer, frame));

function canParent(project, layerId, parentId) {
  for (let id = parentId; id; id = getLayer(project, id).parent) if (id === layerId) return false;
  return true;
}
function setParent(project, layerId, parentId) {
  return canParent(project, layerId, parentId) ? updateLayer(project, layerId, { parent: parentId || null }) : project;
}

// ---------- layers ----------
function updateLayer(project, layerId, changes) {
  return { ...project, layers: project.layers.map((l) => (l.id === layerId ? { ...l, ...changes } : l)) };
}

function addLayer(project, aboveId) {
  const names = new Set(project.layers.map((l) => l.name));
  let n = project.layers.length + 1;
  while (names.has("Layer " + n)) n++;
  const layer = { ...createLayer("Layer " + n), tint: Math.max(...project.layers.map((l, i) => l.tint ?? i)) + 1 };
  const layers = project.layers.slice();
  layers.splice(project.layers.findIndex((l) => l.id === aboveId) + 1 || layers.length, 0, layer);
  return { project: { ...project, layers }, layerId: layer.id };
}

function deleteLayer(project, layerId) {
  if (project.layers.length <= 1) return project;
  const layers = project.layers.filter((l) => l.id !== layerId).map((l) => (l.parent === layerId ? { ...l, parent: null } : l));
  return pruneDrawings({ ...project, layers });
}

function moveLayer(project, layerId, step) {
  const from = project.layers.findIndex((l) => l.id === layerId);
  const to = from + step;
  if (from < 0 || to < 0 || to >= project.layers.length) return project;
  const layers = project.layers.slice();
  layers.splice(to, 0, layers.splice(from, 1)[0]);
  return { ...project, layers };
}

// ---------- drawings and timing ----------
function pruneDrawings(project) {
  const used = new Set();
  for (const l of project.layers) for (const e of l.exposures) if (e.drawingId) used.add(e.drawingId);
  const drawings = {};
  for (const id of Object.keys(project.drawings)) if (used.has(id)) drawings[id] = project.drawings[id];
  return { ...project, drawings };
}

function shift(exposures, fromIndex, amount) {
  return exposures.map((e, i) => (i >= fromIndex ? { ...e, start: e.start + amount } : e));
}

// Makes the scene longer if a drawing now starts past its end.
function fitFrames(project) {
  return { ...project, frameCount: Math.max(project.frameCount, lastStart(project) + 1) };
}

function setItems(project, drawingId, items) {
  return { ...project, drawings: { ...project.drawings, [drawingId]: { ...project.drawings[drawingId], id: drawingId, items } } };
}

// Adds a stroke or fill to the drawing on screen. Makes a drawing if the frame is empty.
function addItem(project, layerId, frame, item) {
  const layer = getLayer(project, layerId);
  const shown = drawingAt(layer, frame);
  if (shown) return setItems(project, shown, [...project.drawings[shown].items, item]);
  const id = newId();
  const exposures = layer.exposures.filter((e) => e.start !== frame);
  exposures.push({ start: frame, drawingId: id });
  exposures.sort((a, b) => a.start - b.start);
  return setItems(updateLayer(project, layerId, { exposures }), id, [item]);
}

// Adds a drawing at this frame, or on the next frame if one already starts here.
function newDrawing(project, layerId, frame, { copy = false } = {}) {
  const layer = getLayer(project, layerId);
  const source = drawingAt(layer, frame);
  const startsHere = layer.exposures.some((e) => e.start === frame && e.drawingId), hold = project.exposure || 1;
  const later = layer.exposures.find((e) => e.start > frame);
  const at = startsHere ? Math.min(frame + hold, later ? later.start : Infinity) : frame;
  let exposures = layer.exposures.filter((e) => !(e.start === at && !e.drawingId));
  const clash = exposures.findIndex((e) => e.start === at);
  if (clash !== -1) exposures = shift(exposures, clash, hold);
  const id = newId(), atEnd = !exposures.some((e) => e.start > at);
  exposures = [...exposures, { start: at, drawingId: id }].sort((a, b) => a.start - b.start);
  const items = copy && source ? project.drawings[source].items : [];
  const next = setItems(updateLayer(project, layerId, { exposures }), id, items);
  const fitted = fitFrames(next);
  // The last drawing of a layer that moved keeps its hold too.
  const list = layer.exposures, last = list[list.length - 1], kept = clash === -1 ? 0 : last.start + hold + Math.min(hold, project.frameCount - last.start);
  return { project: { ...fitted, frameCount: Math.max(fitted.frameCount, atEnd ? at + hold : 0, kept) }, frame: at };
}

function setBlank(project, layerId, frame) {
  const layer = getLayer(project, layerId);
  if (!drawingAt(layer, frame)) return project;
  const exposures = layer.exposures.filter((e) => e.start !== frame);
  exposures.push({ start: frame, drawingId: null });
  exposures.sort((a, b) => a.start - b.start);
  return pruneDrawings(updateLayer(project, layerId, { exposures }));
}

// Holds the drawing one frame longer (+1) or shorter (-1) and moves later drawings.
function changeHold(project, layerId, frame, amount) {
  const layer = getLayer(project, layerId);
  const i = exposureIndexAt(layer, frame);
  if (i === -1) return project;
  const length = exposureEnd(project, layer, i) - layer.exposures[i].start;
  if (length + amount < 1) return project;
  if (i === layer.exposures.length - 1) {
    const frameCount = project.frameCount + amount;
    return frameCount <= lastStart(project) ? project : { ...project, frameCount };
  }
  const next = updateLayer(project, layerId, { exposures: shift(layer.exposures, i + 1, amount) });
  return keepLastHold(trimAfter(fitFrames(next), project, layerId, amount), project, layerId);
}
// When later drawings move back, the last one keeps up to its normal hold instead of being squeezed.
function keepLastHold(next, before, layerId) {
  const a = getLayer(before, layerId).exposures, b = getLayer(next, layerId).exposures, old = a[a.length - 1], last = b[b.length - 1];
  if (!last || !last.drawingId || !old || last.start <= old.start) return next;
  const end = last.start + Math.min(before.exposure || 1, before.frameCount - old.start);
  return end > next.frameCount ? { ...next, frameCount: end } : next;
}

// When a layer gets shorter, shorten the scene too, unless another layer uses the end.
function trimAfter(next, before, layerId, amount) {
  if (amount >= 0) return next;
  const wanted = before.frameCount + amount;
  if (lastStart(before, layerId) >= wanted) return next;
  return { ...next, frameCount: Math.max(1, wanted, lastStart(next) + 1) };
}

function deleteDrawing(project, layerId, frame) {
  const layer = getLayer(project, layerId);
  const i = exposureIndexAt(layer, frame);
  if (i === -1) return project;
  const length = exposureEnd(project, layer, i) - layer.exposures[i].start;
  const exposures = shift(layer.exposures.filter((_, n) => n !== i), i, -length);
  const next = pruneDrawings(updateLayer(project, layerId, { exposures }));
  return trimAfter(next, project, layerId, -length);
}

// Shows another of the layer's drawings from this frame until the next change.
function substitute(project, layerId, frame, drawingId) {
  const layer = getLayer(project, layerId);
  if (drawingAt(layer, frame) === drawingId) return project;
  const exposures = [...layer.exposures.filter((e) => e.start !== frame), { start: frame, drawingId }].sort((a, b) => a.start - b.start);
  return pruneDrawings(updateLayer(project, layerId, { exposures }));
}

// Moves where a drawing starts. It can't pass the drawings next to it.
function moveExposure(project, layerId, from, to) {
  const layer = getLayer(project, layerId);
  const i = layer.exposures.findIndex((e) => e.start === from);
  if (i === -1) return project;
  const low = i > 0 ? layer.exposures[i - 1].start + 1 : 0;
  const high = i < layer.exposures.length - 1 ? layer.exposures[i + 1].start - 1 : project.frameCount - 1;
  const start = Math.min(high, Math.max(low, to));
  if (start === from) return project;
  return updateLayer(project, layerId, {
    exposures: layer.exposures.map((e, n) => (n === i ? { ...e, start } : e)),
  });
}

function setFrameCount(project, count) {
  const wanted = Math.min(MAX_FRAMES, Math.max(1, Math.round(count) || 1));
  return { ...project, frameCount: Math.max(wanted, lastStart(project) + 1) };
}

// ---------- palette ----------
function addSwatch(project, name, color) {
  const swatch = { id: newId(), name, color };
  return { project: { ...project, palette: [...project.palette, swatch] }, swatchId: swatch.id };
}
function updateSwatch(project, swatchId, changes) {
  return { ...project, palette: project.palette.map((s) => (s.id === swatchId ? { ...s, ...changes } : s)) };
}
function deleteSwatch(project, swatchId) {
  if (project.palette.length <= 1) return project;
  return { ...project, palette: project.palette.filter((s) => s.id !== swatchId) };
}

// ---------- undo ----------
class History {
  constructor(limit = 200) { this.limit = limit; this.done = []; this.undone = []; }
  run(command) {
    command.do();
    this.done.push(command);
    if (this.done.length > this.limit) this.done.shift();
    this.undone = [];
  }
  undo() {
    const c = this.done.pop();
    if (c) { c.undo(); this.undone.push(c); }
  }
  redo() {
    const c = this.undone.pop();
    if (c) { c.do(); this.done.push(c); }
  }
  clear() { this.done = []; this.undone = []; }
}

// ---------- files ----------
function serialize(project) { return JSON.stringify(project); }

function deserialize(text) { return checkProject(upgrade(JSON.parse(text))); }

// Turns files from earlier versions of the app into the current format.
function upgrade(data) {
  const next = upgradeOld(data);
  if (!next || next.version !== 3) return next;
  return {
    ...next, version: 4, id: next.id || newId(), description: "", background: WHITE, exposure: 1, notes: [], bookmarks: [],
    layers: Array.isArray(next.layers) ? next.layers.map((l) => ({ colors: null, emitter: null, ...l })) : next.layers,
  };
}
function upgradeOld(data) {
  if (data && data.version === 2 && Array.isArray(data.layers)) {
    const layers = data.layers.map(({ opacity, ...l }) => {
      const base = createLayer("");
      return { ...base, ...l, values: { ...base.values, opacity } };
    });
    return { ...data, version: 3, layers, camera: { values: { ...CAMERA_VALUES }, keys: {} }, audio: null };
  }
  if (!data || !Array.isArray(data.frames) || data.version > 1) return data;
  const project = createProject({ width: data.width, height: data.height, fps: data.fps, frameCount: data.frames.length || 1 });
  const swatches = new Map(project.palette.map((s) => [s.color, s.id]));
  const exposures = data.frames.map((frame, start) => {
    const id = newId();
    const items = (frame.strokes || []).map((s) => {
      const color = String(s.color).toLowerCase();
      if (!swatches.has(color)) {
        const swatch = { id: newId(), name: "Color " + (project.palette.length + 1), color };
        project.palette.push(swatch);
        swatches.set(color, swatch.id);
      }
      return { type: "stroke", swatchId: swatches.get(color), size: s.size, points: s.points };
    });
    project.drawings[id] = { id, items };
    return { start, drawingId: id };
  });
  project.layers[0].exposures = exposures;
  return project;
}

function loopFree(project, layer) {
  const seen = new Set();
  for (let l = layer; l; l = l.parent && getLayer(project, l.parent)) {
    if (seen.has(l.id)) return false;
    seen.add(l.id);
  }
  return true;
}
function checkProject(p) {
  const need = (ok, what) => { if (!ok) throw new Error("This is not a valid Bonewire project (" + what + ")"); };
  const num = Number.isFinite;
  need(p && typeof p === "object" && p.version === 4, "unknown version");
  need(p.width >= 1 && p.width <= 8192 && p.height >= 1 && p.height <= 8192, "picture size");
  need(p.name === undefined || typeof p.name === "string", "name");
  need(p.fps >= 1 && p.fps <= 120, "frame rate");
  need(Number.isInteger(p.frameCount) && p.frameCount >= 1 && p.frameCount <= MAX_FRAMES, "frame count");
  need(typeof p.id === "string" && p.id.length < 60 && typeof p.description === "string", "details");
  const b = p.background;
  need(b && (b.type === "none" || (b.type === "color" && /^#[0-9a-f]{6}$/i.test(b.color)) || (b.type === "image" && PICTURE.test(b.data))), "background");
  need(Number.isInteger(p.exposure) && p.exposure >= 1 && p.exposure <= 240, "drawing hold");
  for (const list of [p.notes, p.bookmarks]) {
    need(Array.isArray(list), "notes");
    for (const n of list) need(typeof n.id === "string" && typeof n.text === "string" && Number.isInteger(n.frame) && n.frame >= 0 && n.frame < p.frameCount, "notes");
  }
  need(Array.isArray(p.palette) && p.palette.length > 0, "palette");
  for (const s of p.palette) need(typeof s.id === "string" && /^#[0-9a-f]{6}$/i.test(s.color), "color");
  need(p.drawings && typeof p.drawings === "object", "drawings");
  for (const d of Object.values(p.drawings)) {
    need(Array.isArray(d.items), "drawing");
    for (const it of d.items) {
      if (it.type === "stroke") {
        need(num(it.size) && Array.isArray(it.points) && it.points.length > 0, "line");
        for (const q of it.points) need(num(q.x) && num(q.y) && num(q.pressure), "point");
        need(!it.brush || (typeof it.brush === "string" && num(it.seed)), "brush");
        need(it.brush !== "custom" || (it.tip && ["softness", "texture", "spacing", "scatter", "pressure"].every((k) => num(it.tip[k])) && (!it.tip.mask || /^[0-9a-f]{256}$/.test(it.tip.mask))), "brush");
      } else if (it.type === "image") {
        need(PICTURE.test(it.data) && it.w > 0 && it.h > 0, "picture");
        need(Array.isArray(it.matrix) && it.matrix.length === 6 && it.matrix.every(num), "picture");
      } else {
        need(it.type === "fill" && Array.isArray(it.runs) && it.runs.length % 3 === 0 && it.runs.every(num), "fill");
      }
    }
  }
  need(Array.isArray(p.layers) && p.layers.length > 0, "layers");
  need(p.audio === null || (typeof p.audio.name === "string" && String(p.audio.data).startsWith("data:")), "sound");
  const checkTrack = (thing, normal) => {
    need(thing && thing.values && thing.keys, "movement");
    for (const name of Object.keys(normal)) need(num(thing.values[name]), "movement");
    for (const [name, list] of Object.entries(thing.keys)) {
      need(Object.hasOwn(normal, name) && Array.isArray(list) && list.length > 0, "keyframes");
      list.forEach((k, i) => need(Number.isInteger(k.frame) && k.frame >= 0 && num(k.value) && (i === 0 || k.frame > list[i - 1].frame) &&
        Array.isArray(k.ease) && k.ease.length === 4 && k.ease.every(num), "keyframes"));
    }
  };
  checkTrack(p.camera, CAMERA_VALUES);
  const { shake, focus } = p.camera;
  need(!shake || (num(shake.drift) && Array.isArray(shake.hits) && shake.hits.every((h) => num(h.frame) && num(h.power) && h.length >= 1)), "camera shake");
  need(!focus || (num(focus.distance) && num(focus.amount)), "camera focus");
  need(!p.moods || (Array.isArray(p.moods) && p.moods.every((d) => typeof d.id === "string" && typeof d.name === "string" && d.colors && Object.values(d.colors).every((c) => /^#[0-9a-f]{6}$/i.test(c)))), "moods");
  need(!p.guides || (typeof p.guides.kind === "string" && Array.isArray(p.guides.points) && p.guides.points.every((q) => num(q.x) && num(q.y))), "guides");
  for (const l of p.layers) {
    need(typeof l.id === "string" && num(l.z) && BLENDS.includes(l.blend) && Array.isArray(l.exposures), "layer");
    need(!l.emitter || (num(l.emitter.perFrame) && num(l.emitter.life) && num(l.emitter.speed) && num(l.emitter.gravity)), "particles");
    checkTrack(l, LAYER_VALUES);
    const some = (o, names, what) => need(!o || names.every((n) => num(o[n])), what);
    some(l.trail, ["count", "gap", "strength"], "trail"); some(l.ground, ["y", "length", "lean", "dark", "soft"], "ground shadow"); some(l.emitter, ["wind", "vary", "spin"].filter((n) => l.emitter && l.emitter[n] !== undefined), "particles");
    need(!l.trail || (l.trail.count >= 1 && l.trail.count <= 12), "trail");
    need(!l.wash || (/^#[0-9a-f]{6}$/i.test(l.wash.color) && num(l.wash.amount)), "light color");
    need(!l.limits || (l.limits.length === 2 && l.limits.every(num)), "joint limit"); need(l.maskSoft === undefined || num(l.maskSoft), "clipping");
    need(l.colors === null || l.colors === undefined || (Array.isArray(l.colors) && l.colors.every((c) => typeof c === "string")), "character colors");
    need(l.tint === undefined || Number.isInteger(l.tint), "layer color");
    need(l.pivot === null || (num(l.pivot.x) && num(l.pivot.y)), "pivot");
    need(l.parent === null || (getLayer(p, l.parent) && loopFree(p, l)), "parent layers");
    let last = -1;
    for (const e of l.exposures) {
      need(Number.isInteger(e.start) && e.start > last && e.start < p.frameCount, "timing");
      need(e.drawingId === null || Object.hasOwn(p.drawings, e.drawingId), "missing drawing");
      last = e.start;
    }
  }
  return p;
}

Object.assign(m, {
  LAYER_VALUES, CAMERA_VALUES, BLENDS, EASES, track, readValue, keyAt, keyFrames, setValues, resetValue, toggleKey, setEase, moveKeys,
  movePivot, pivotOf, worldMatrix, cameraMatrix, viewMatrix, canParent, setParent, substitute,
  createProject, getLayer, exposureIndexAt, drawingAt, onionDrawings, exposureEnd, frameAtTime, colorOf,
  updateLayer, addLayer, deleteLayer, moveLayer, setItems, addItem, newDrawing, setBlank, changeHold,
  deleteDrawing, moveExposure, setFrameCount, addSwatch, updateSwatch, deleteSwatch,
  setEaseCurve, setEmitter, particlesAt, keepSize, EMITTER,
  newId, pruneDrawings, keepLastHold, lastStart, MAX_FRAMES,
  History, serialize, deserialize, upgrade, checkProject,
});
})();
