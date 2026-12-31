// Project data and every change that can be made to it. No screen code here.
// Projects are never changed in place: each function returns a new project that
// shares the unchanged parts. That keeps undo simple and cheap.
(function () {
const DEFAULT_PALETTE = [
  ["Line", "#1b1b1b"], ["Skin", "#f2c29b"], ["Red", "#d64545"], ["Orange", "#ee9a3a"],
  ["Yellow", "#f4d35e"], ["Green", "#4c9f70"], ["Blue", "#3a7bd5"], ["White", "#ffffff"],
];
const MISSING_COLOR = "#ff00ff"; // Shows clearly when a palette color was deleted.

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function createProject({ width = 960, height = 540, fps = 12, frameCount = 1 } = {}) {
  return {
    version: 2, width, height, fps, frameCount,
    palette: DEFAULT_PALETTE.map(([name, color]) => ({ id: newId(), name, color })),
    layers: [createLayer("Layer 1")], // First layer is at the back.
    drawings: {},
  };
}

function createLayer(name) {
  return { id: newId(), name, visible: true, locked: false, opacity: 1, exposures: [] };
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

// ---------- layers ----------
function updateLayer(project, layerId, changes) {
  return { ...project, layers: project.layers.map((l) => (l.id === layerId ? { ...l, ...changes } : l)) };
}

function addLayer(project, aboveId) {
  const names = new Set(project.layers.map((l) => l.name));
  let n = project.layers.length + 1;
  while (names.has("Layer " + n)) n++;
  const layer = createLayer("Layer " + n);
  const layers = project.layers.slice();
  layers.splice(project.layers.findIndex((l) => l.id === aboveId) + 1 || layers.length, 0, layer);
  return { project: { ...project, layers }, layerId: layer.id };
}

function deleteLayer(project, layerId) {
  if (project.layers.length <= 1) return project;
  return pruneDrawings({ ...project, layers: project.layers.filter((l) => l.id !== layerId) });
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
  return { ...project, drawings: { ...project.drawings, [drawingId]: { id: drawingId, items } } };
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
  const startsHere = layer.exposures.some((e) => e.start === frame && e.drawingId);
  const at = startsHere ? frame + 1 : frame;
  let exposures = layer.exposures.filter((e) => !(e.start === at && !e.drawingId));
  const clash = exposures.findIndex((e) => e.start === at);
  if (clash !== -1) exposures = shift(exposures, clash, 1);
  const id = newId();
  exposures = [...exposures, { start: at, drawingId: id }].sort((a, b) => a.start - b.start);
  const items = copy && source ? project.drawings[source].items : [];
  const next = setItems(updateLayer(project, layerId, { exposures }), id, items);
  return { project: fitFrames(next), frame: at };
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
  return trimAfter(fitFrames(next), project, layerId, amount);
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
  const wanted = Math.min(5000, Math.max(1, Math.round(count) || 1));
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

// Turns files from the first version of the app into the current format.
function upgrade(data) {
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

function checkProject(p) {
  const need = (ok, what) => { if (!ok) throw new Error("This is not a valid Bonewire project (" + what + ")"); };
  const num = Number.isFinite;
  need(p && typeof p === "object" && p.version === 2, "unknown version");
  need(p.width >= 1 && p.width <= 8192 && p.height >= 1 && p.height <= 8192, "picture size");
  need(p.fps >= 1 && p.fps <= 120, "frame rate");
  need(Number.isInteger(p.frameCount) && p.frameCount >= 1 && p.frameCount <= 5000, "frame count");
  need(Array.isArray(p.palette) && p.palette.length > 0, "palette");
  for (const s of p.palette) need(typeof s.id === "string" && /^#[0-9a-f]{6}$/i.test(s.color), "color");
  need(p.drawings && typeof p.drawings === "object", "drawings");
  for (const d of Object.values(p.drawings)) {
    need(Array.isArray(d.items), "drawing");
    for (const it of d.items) {
      if (it.type === "stroke") {
        need(num(it.size) && Array.isArray(it.points) && it.points.length > 0, "line");
        for (const q of it.points) need(num(q.x) && num(q.y) && num(q.pressure), "point");
      } else {
        need(it.type === "fill" && Array.isArray(it.runs) && it.runs.length % 3 === 0 && it.runs.every(num), "fill");
      }
    }
  }
  need(Array.isArray(p.layers) && p.layers.length > 0, "layers");
  for (const l of p.layers) {
    need(typeof l.id === "string" && num(l.opacity) && Array.isArray(l.exposures), "layer");
    let last = -1;
    for (const e of l.exposures) {
      need(Number.isInteger(e.start) && e.start > last && e.start < p.frameCount, "timing");
      need(e.drawingId === null || Object.hasOwn(p.drawings, e.drawingId), "missing drawing");
      last = e.start;
    }
  }
  return p;
}

globalThis.Bonewire = {
  createProject, getLayer, exposureIndexAt, drawingAt, onionDrawings, exposureEnd, frameAtTime, colorOf,
  updateLayer, addLayer, deleteLayer, moveLayer, setItems, addItem, newDrawing, setBlank, changeHold,
  deleteDrawing, moveExposure, setFrameCount, addSwatch, updateSwatch, deleteSwatch,
  History, serialize, deserialize, checkProject,
};
})();
