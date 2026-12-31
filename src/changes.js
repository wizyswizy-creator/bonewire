// Bigger changes to a project: holds, frame rate, canvas size, length, notes and
// character colors. Like model.js, nothing is changed in place and no screen code is here.
(function () {
const m = globalThis.Bonewire;

const framesFor = (fps, seconds) => Math.max(1, Math.round(fps * seconds));

// Holds each drawing that starts at one of these frames for exactly count frames.
// Later drawings move over, so none are covered or deleted. The last one is followed
// by empty frames if the scene goes on.
function setHold(project, layerId, starts, count) {
  const n = Math.max(1, Math.round(count));
  let next = project;
  for (const start of [...starts].sort((a, b) => b - a)) {
    const layer = m.getLayer(next, layerId), i = layer.exposures.findIndex((e) => e.start === start && e.drawingId);
    if (i === -1) continue;
    const amount = n - (m.exposureEnd(next, layer, i) - start);
    if (!amount) continue;
    let exposures, frameCount = next.frameCount;
    if (i === layer.exposures.length - 1) {
      exposures = amount < 0 ? [...layer.exposures, { start: start + n, drawingId: null }] : layer.exposures;
      frameCount = Math.max(frameCount, start + n);
    } else {
      exposures = layer.exposures.map((e, k) => (k > i ? { ...e, start: e.start + amount } : e));
      frameCount = Math.max(frameCount, exposures[exposures.length - 1].start + 1);
      // A blank pushed to the very end has nothing left to show.
      const last = exposures[exposures.length - 1];
      if (!last.drawingId && last.start === frameCount - 1 && last.start >= next.frameCount) { exposures = exposures.slice(0, -1); frameCount--; }
    }
    next = m.keepLastHold({ ...m.updateLayer(next, layerId, { exposures }), frameCount }, next, layerId);
    if (next.frameCount > m.MAX_FRAMES) return project;
  }
  return next;
}

// Moves frames to new places, in order, so two never land on the same one.
function spread(list, field, at) {
  let last = -1, pushed = 0;
  const out = list.map((e) => {
    const wanted = at(e[field]), f = Math.max(wanted, last + 1);
    if (f !== wanted) pushed++;
    last = f;
    return { ...e, [field]: f };
  });
  return { out, pushed };
}
// keepTiming moves drawings and keyframes so everything takes as long as before.
// Without it the frames stay as they are and the animation gets faster or slower.
function changeFps(project, fps, keepTiming) {
  if (!keepTiming || fps === project.fps) return { project: { ...project, fps }, pushed: 0 };
  const r = fps / project.fps, at = (f) => Math.round(f * r);
  let pushed = 0, end = Math.max(1, at(project.frameCount));
  const move = (list, field) => { const s = spread(list, field, at); pushed += s.pushed; if (s.out.length) end = Math.max(end, s.out[s.out.length - 1][field] + 1); return s.out; };
  const track = (t) => ({ ...t, keys: Object.fromEntries(Object.entries(t.keys).map(([k, list]) => [k, move(list, "frame")])) });
  const layers = project.layers.map((l) => ({
    ...track(l), exposures: move(l.exposures, "start"),
    emitter: l.emitter && { ...l.emitter, life: Math.max(1, Math.round(l.emitter.life * r)), speed: l.emitter.speed / r, gravity: l.emitter.gravity / (r * r) },
  }));
  const camera = track(project.camera), marks = (list) => list.map((n) => ({ ...n, frame: Math.min(end - 1, at(n.frame)) }));
  return { project: { ...project, fps, frameCount: Math.min(m.MAX_FRAMES, end), layers, camera, notes: marks(project.notes), bookmarks: marks(project.bookmarks), exposure: Math.max(1, Math.round(project.exposure * r)) }, pushed, tooLong: end > m.MAX_FRAMES };
}

// how: "keep" leaves artwork where it is, "center" keeps its size in the middle, "scale" fits it.
function resizeCanvas(project, width, height, how) {
  const { width: w, height: h } = project;
  if (w === width && h === height) return project;
  if (how === "keep") {
    // Things that turned around the old middle keep doing so.
    const layers = project.layers.map((l) => ({ ...l, pivot: l.pivot || { x: w / 2, y: h / 2 } }));
    return { ...project, width, height, layers };
  }
  const s = how === "scale" ? Math.min(width / w, height / h) : 1;
  const t = [s, 0, 0, s, Math.round((width - w * s) / 2), Math.round((height - h * s) / 2)];
  const sized = ["x", "y", "blur", "glow", "shadow"];
  const track = (o) => ({
    ...o, values: Object.fromEntries(Object.entries(o.values).map(([k, v]) => [k, sized.includes(k) ? v * s : v])),
    keys: Object.fromEntries(Object.entries(o.keys).map(([k, list]) => [k, sized.includes(k) ? list.map((e) => ({ ...e, value: e.value * s })) : list])),
  });
  const drawings = Object.fromEntries(Object.entries(project.drawings).map(([id, d]) => [id, { ...d, items: d.items.map((it) => m.transformItem(it, t)) }]));
  const layers = project.layers.map((l) => ({ ...track(l), pivot: l.pivot && m.apply(t, l.pivot), emitter: l.emitter && { ...l.emitter, speed: l.emitter.speed * s, gravity: l.emitter.gravity * s } }));
  return { ...project, width, height, drawings, layers, camera: track(project.camera) };
}

// What a shorter scene would cut off, so the user can be asked first.
function cutBy(project, count) {
  const keys = (t) => Object.values(t.keys).flat().filter((k) => k.frame >= count).length;
  return {
    drawings: project.layers.reduce((n, l) => n + l.exposures.filter((e) => e.drawingId && e.start >= count).length, 0),
    keys: project.layers.reduce((n, l) => n + keys(l), keys(project.camera)),
    marks: [...project.notes, ...project.bookmarks].filter((n) => n.frame >= count).length,
  };
}
function shortenTo(project, count) {
  const track = (t) => ({ ...t, keys: Object.fromEntries(Object.entries(t.keys).map(([k, list]) => [k, list.filter((e) => e.frame < count)]).filter(([, list]) => list.length)) });
  const early = (n) => n.frame < count;
  return m.pruneDrawings({
    ...project, frameCount: count, camera: track(project.camera), notes: project.notes.filter(early), bookmarks: project.bookmarks.filter(early),
    layers: project.layers.map((l) => ({ ...track(l), exposures: l.exposures.filter((e) => e.start < count) })),
  });
}

// ---------- notes and bookmarks ----------
// list is "notes" or "bookmarks". They are kept in the order of their frames.
function addMark(project, list, frame, text) {
  const mark = { id: m.newId(), frame, text: String(text).trim().slice(0, 300), ...(list === "notes" && { done: false }) };
  return mark.text ? { ...project, [list]: [...project[list], mark].sort((a, b) => a.frame - b.frame) } : project;
}
const changeMark = (project, list, id, changes) => ({ ...project, [list]: project[list].map((n) => (n.id === id ? { ...n, ...changes } : n)) });
const deleteMark = (project, list, id) => ({ ...project, [list]: project[list].filter((n) => n.id !== id) });

// ---------- character colors ----------
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
// How different two colors look, from 0 (the same) to about 765.
function colorDistance(a, b) {
  const [r1, g1, b1] = rgb(a), [r2, g2, b2] = rgb(b), mid = (r1 + r2) / 2;
  return Math.sqrt((2 + mid / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - mid) / 256) * (b1 - b2) ** 2);
}
// Null when the color is fine for this layer, or the closest color that belongs to it.
function offModel(project, layer, swatchId) {
  if (!layer.colors || layer.colors.includes(swatchId)) return null;
  const mine = project.palette.filter((s) => layer.colors.includes(s.id));
  if (!mine.length) return null;
  const color = m.colorOf(project, swatchId);
  return mine.reduce((best, s) => (colorDistance(s.color, color) < colorDistance(best.color, color) ? s : best));
}

// ---------- the dope sheet ----------
// The number of each drawing on a layer, counted in the order they first appear.
function drawingNumbers(layer) {
  const numbers = new Map();
  for (const e of layer.exposures) if (e.drawingId && !numbers.has(e.drawingId)) numbers.set(e.drawingId, numbers.size + 1);
  return numbers;
}
// How far the layer's turning point travels to reach this frame, in picture pixels.
function travelAt(project, layer, frame) {
  if (frame === 0) return 0;
  const p = m.pivotOf(project, layer), a = m.apply(m.worldMatrix(project, layer, frame - 1), p), b = m.apply(m.worldMatrix(project, layer, frame), p);
  return Math.hypot(b.x - a.x, b.y - a.y);
}
const markKey = (project, id, key) => ({ ...project, drawings: { ...project.drawings, [id]: { ...project.drawings[id], key } } });

// ---------- things copied between projects ----------
// Items from another project, with their colors matched to this palette or added to it.
function bringItems(project, items, colors) {
  let next = project;
  const ids = new Map();
  const items2 = items.map((it) => {
    if (it.type === "image") return it;
    if (!ids.has(it.swatchId)) {
      const from = colors[it.swatchId] || { name: "Color", color: "#1b1b1b" };
      let to = next.palette.find((s) => s.color.toLowerCase() === from.color.toLowerCase());
      if (!to) { const r = m.addSwatch(next, from.name, from.color); next = r.project; to = { id: r.swatchId }; }
      ids.set(it.swatchId, to.id);
    }
    return { ...it, swatchId: ids.get(it.swatchId) };
  });
  return { project: next, items: items2 };
}
const colorsOf = (project, items) => Object.fromEntries(project.palette.filter((s) => items.some((it) => it.swatchId === s.id)).map((s) => [s.id, { name: s.name, color: s.color }]));

// ---------- the finish line ----------
// Things that may still need work. Each has the frame and layer to go to.
function leftToDo(project) {
  const out = [], add = (text, frame = null, layerId = null) => out.push({ text, frame, layerId }), many = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
  const colors = new Set(project.palette.map((s) => s.id)), open = project.notes.filter((n) => !n.done);
  if (open.length) add(`${many(open.length, "note")} still open. First: "${open[0].text}"`, open[0].frame);
  for (const l of project.layers) {
    if (!l.exposures.some((e) => e.drawingId)) { add(`"${l.name}" has no drawings`, 0, l.id); continue; }
    const empty = l.exposures.filter((e) => e.drawingId && !project.drawings[e.drawingId].items.length);
    if (empty.length) add(`${many(empty.length, "empty drawing")} on "${l.name}"`, empty[0].start, l.id);
    const lines = l.exposures.filter((e) => e.drawingId && project.drawings[e.drawingId].items.length && !project.drawings[e.drawingId].items.some((it) => it.type !== "stroke"));
    const painted = l.exposures.some((e) => e.drawingId && project.drawings[e.drawingId].items.some((it) => it.type === "fill"));
    if (painted && lines.length) add(`${many(lines.length, "drawing")} on "${l.name}" ${lines.length === 1 ? "has" : "have"} lines but no color`, lines[0].start, l.id);
    const lost = l.exposures.find((e) => e.drawingId && project.drawings[e.drawingId].items.some((it) => it.swatchId && !colors.has(it.swatchId)));
    if (lost) add(`"${l.name}" uses a color that was deleted. It shows bright pink`, lost.start, l.id);
    if (!l.visible) add(`"${l.name}" is hidden, so it won't be exported`, 0, l.id);
  }
  const nothing = Array.from({ length: project.frameCount }, (_, f) => f).filter((f) => !project.layers.some((l) => l.visible && m.drawingAt(l, f)));
  if (nothing.length && nothing.length < project.frameCount) add(`${many(nothing.length, "frame")} ${nothing.length === 1 ? "shows" : "show"} nothing`, nothing[0]);
  if (!project.audio) add("There is no sound yet");
  return out;
}

// Marks past the end move to the last frame, so a shorter scene never loses one.
function keepMarks(project) {
  const end = project.frameCount - 1, late = (n) => n.frame > end, fix = (list) => (list.some(late) ? list.map((n) => (late(n) ? { ...n, frame: end } : n)) : list);
  const notes = fix(project.notes), bookmarks = fix(project.bookmarks);
  return notes === project.notes && bookmarks === project.bookmarks ? project : { ...project, notes, bookmarks };
}

Object.assign(m, { keepMarks, framesFor, setHold, changeFps, resizeCanvas, cutBy, shortenTo, addMark, changeMark, deleteMark, colorDistance, offModel, drawingNumbers, travelAt, markKey, bringItems, colorsOf, leftToDo });
})();
