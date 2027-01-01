// Connects the screen to the project: tools, panels, playback, saving and export.
(function () {
const m = globalThis.Bonewire;
const $ = (id) => document.getElementById(id);
const wrap = $("stageWrap"), stage = $("stage"), ctx = stage.getContext("2d"), overlay = $("overlay"), over = overlay.getContext("2d");

let project = m.createProject();
let frame = 0, layerId = project.layers[0].id, swatchId = project.palette[0].id;
let cameraPicked = false; // True when the camera row is chosen instead of a layer.
let tool = "brush", playing = false, busy = false;
let gesture = null; // The line, erase or drag in progress.
let selected = []; // Positions of the selected items in the current drawing.
let clipboard = [];
let brush = "ink", tip = null, sideTab = "colors", drawer = null, loop = true;
let sound = { data: null, buffer: null, wave: null, fps: 0 };
const view = { zoom: 1, x: 0, y: 0, flip: false, turn: 0 };
let chosen = []; // Where the drawings picked in the timeline start, for changing several at once.
let shadow = false, watching = false, speed = 1; // Shadow Puppet Mode, Preview Mode and its speed.
let step = 1; // In the preview, show every second or third frame only.
let beforeWatch = null; // The zoom and position to go back to.
const hooks = []; // Run after every refresh. The other files use these to stay up to date.
// ---------- settings ----------
// Kept in this browser only. Changing a setting never changes a drawing.
const SETTING_DEFAULTS = { autosave: true, showStrip: true, stripWidth: 90, brushSize: 6, gap: 6, smooth: 40, animateDefault: false, onionDefault: true, undoSteps: 200, askIpad: true,
  workspace: "professional", layout: "drawing", sideWidth: 300, footHeight: 200, film: true, safe: false, shadowAll: false, shadowBack: "paper", shadowColor: "#0b0b0b", showHome: true, theme: "original", themeOnion: false, sounds: "off", clicks: true, accent: "", surround: "gray", textSize: "normal", corners: "sharp",
  steady: "average", taperStart: 0, taperEnd: 0, emptyOnly: false, eraserCuts: false, showPath: true, armMode: false,
  onionBefore: 1, onionAfter: 1, onionOpacity: 35, onionPast: "#e0413a", onionNext: "#2f74e0",
};
const SETTING_LIMITS = { brushSize: [1, 80], gap: [0, 30], smooth: [0, 90], sideWidth: [240, 520], footHeight: [110, 640], undoSteps: [10, 500], stripWidth: [40, 200], taperStart: [0, 100], taperEnd: [0, 100], onionBefore: [0, 10], onionAfter: [0, 10], onionOpacity: [10, 100] };
function loadSettings() {
  try { return { ...SETTING_DEFAULTS, ...JSON.parse(localStorage.getItem("bonewire-settings") || "{}") }; }
  catch { return { ...SETTING_DEFAULTS }; }
}
const settings = loadSettings();
const history = new m.History(settings.undoSteps);
const layer = () => m.getLayer(project, layerId);
const target = () => (cameraPicked ? "camera" : layerId);
const drawingId = () => m.drawingAt(layer(), frame);
const itemsHere = () => (drawingId() ? project.drawings[drawingId()].items : []);

const timeline = m.createTimeline({
  scroll: $("gridScroll"), space: $("gridSpace"), canvas: $("grid"), layerList: $("layerList"),
  get: () => ({ project, frame, layerId, camera: cameraPicked, wave: sound.wave, chosen, marks: [project.bookmarks, project.notes] }),
  onSelect(f, id, e) {
    if (!ready()) return;
    if (playing) stop();
    const scrubbed = f !== frame, from = frame;
    frame = f;
    if (id && !(e && (e.shiftKey || e.ctrlKey) && id === layerId)) { pick(id); chosen = []; }
    else if (id) choose(from, f, e);
    selected = [];
    refresh();
    if (scrubbed && sound.buffer) m.playSound(sound.buffer, f / project.fps, Math.max(0.08, 1 / project.fps));
  },
  onMove(id, from, to) {
    const next = m.moveExposure(project, id, from, to);
    if (next !== project) commit(next, { frame: next.layers.find((l) => l.id === id).exposures.reduce((a, e) => (e.start <= to ? e.start : a), 0) });
  },
  onMoveKeys(id, from, to) { commit(m.moveKeys(project, id, from, to), { frame: to }); },
});
// Shift picks every drawing from the last one to here. Ctrl adds or removes one.
function choose(from, to, e) {
  const l = layer(), start = (f) => { const x = l.exposures[m.exposureIndexAt(l, f)]; return x && x.drawingId ? x.start : null; };
  if (e.ctrlKey) { const s = start(to), all = new Set(chosen.length ? chosen : [start(from)]); if (all.has(s) && all.size > 1) all.delete(s); else all.add(s); chosen = [...all].filter((x) => x !== null); }
  else { const lo = Math.min(from, to, ...chosen), hi = Math.max(from, to); chosen = l.exposures.filter((x) => x.drawingId && x.start <= hi && (x.start >= lo || x.start === start(lo))).map((x) => x.start); }
}
const chosenHere = () => { const l = layer(), all = chosen.filter((s) => l.exposures.some((e) => e.start === s && e.drawingId)); if (all.length) return all; const x = l.exposures[m.exposureIndexAt(l, frame)]; return x && x.drawingId ? [x.start] : []; };
function pick(id) {
  cameraPicked = id === "camera";
  if (cameraPicked) { setTool("move"); sideTab = "motion"; } // So dragging the picture moves the camera.
  else layerId = id;
}

// ---------- changing the project ----------
// Every change goes through commit(), so everything can be undone and is autosaved.
function commit(next, state = {}) {
  if (next === project) return;
  next = m.keepMarks(next);
  const before = { project, frame, layerId };
  const after = { project: next, frame, layerId, ...state };
  history.run({ do: () => show(after), undo: () => show(before) });
}
function show(state) {
  ({ project, frame, layerId } = state);
  selected = []; chosen = [];
  fixSelection();
  refresh();
  scheduleAutosave();
}
function fixSelection() {
  frame = Math.min(Math.max(0, frame), project.frameCount - 1);
  if (!layer()) layerId = project.layers[project.layers.length - 1].id;
  if (!project.palette.some((s) => s.id === swatchId)) swatchId = project.palette[0].id;
}
const ready = () => !busy && !gesture;
function edit(fn) {
  if (!ready()) return;
  if (playing) stop();
  if (layer().locked) return warn("This layer is locked");
  fn();
}
function undo() { if (ready()) { if (playing) stop(); history.undo(); } }
function redo() { if (ready()) { if (playing) stop(); history.redo(); } }
// Changes the project while dragging, then saves the whole drag as one undo step.
function preview() {
  const original = project;
  return {
    original,
    show(next) { project = next; drawStage(); },
    finish(cancelled) {
      const next = project;
      project = original;
      if (cancelled || next === original) refresh(); else commit(next);
    },
  };
}

// ---------- showing the project ----------
const onionOn = () => $("onion").checked && !playing && !watching;
// Paints the layers behind the current one, then the onion skin on top of them.
function drawBehind(c) {
  m.paintBackground(c, project);
  m.drawLayers(c, project, project.layers.slice(0, project.layers.indexOf(layer())), frame);
  if (onionOn()) m.drawOnion(c, project, layer(), frame, settings.onionBefore, settings.onionAfter, { past: m.onionColors()[0], next: m.onionColors()[1], opacity: settings.onionOpacity / 100 });
}
// The current layer with everything attached to it, directly or through others.
function family() {
  const root = (l) => { let r = l; while (r.parent && m.getLayer(project, r.parent)) r = m.getLayer(project, r.parent); return r.id; }, mine = root(layer());
  return project.layers.filter((l) => root(l) === mine);
}
function drawStage() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, project.width, project.height);
  if (shadow) {
    // In the preview the whole animation plays as shadows.
    if (settings.shadowBack === "scene") m.paintBackground(ctx, project, "#ffffff"); else { ctx.fillStyle = "#e9e7e1"; ctx.fillRect(0, 0, project.width, project.height); }
    m.drawShadow(ctx, project, settings.shadowAll || watching ? project.layers : family(), frame, settings.shadowColor);
    return drawOverlay();
  }
  drawBehind(ctx);
  m.drawLayers(ctx, project, project.layers.slice(project.layers.indexOf(layer())), frame);
  drawOverlay();
}
m.whenPictureLoads(() => { if (!gesture && !busy) refresh(); });

let warnTimer = 0;
function warn(text, time = 3000) {
  $("status").textContent = text;
  $("status").className = "warn";
  clearTimeout(warnTimer);
  warnTimer = setTimeout(showStatus, time);
}
function showStatus() {
  clearTimeout(warnTimer);
  $("status").className = "";
  $("status").textContent = `Frame ${frame + 1} of ${project.frameCount}`;
  const t = frame / project.fps, two = (n) => String(Math.floor(n)).padStart(2, "0");
  $("clock").value = `${two(t / 60)}:${two(t % 60)}.${Math.floor((t * 10) % 10)}  /  ${(project.frameCount / project.fps).toFixed(1)}s`;
}

function refresh() {
  if (stage.width !== project.width || stage.height !== project.height) {
    stage.width = project.width; stage.height = project.height;
    placeStage();
  }
  syncSound();
  drawStage();
  showLayers();
  showPalette();
  showMotion();
  showLibrary();
  const l = layer(), shown = m.exposureIndexAt(l, frame) !== -1;
  $("undo").disabled = !history.done.length;
  $("redo").disabled = !history.undone.length;
  $("deleteLayer").disabled = project.layers.length <= 1;
  $("deleteSwatch").disabled = project.palette.length <= 1;
  for (const id of ["holdLess", "holdMore", "deleteDrawing"]) $(id).disabled = !shown;
  $("blank").disabled = $("duplicate").disabled = !drawingId();
  showSelectionButtons();
  $("fps").value = project.fps;
  $("frameCount").value = project.frameCount;
  showTabs();
  drawBrushPreview();
  $("projectName").value = project.name || "Untitled animation";
  $("layerName").value = l.name;
  $("parent").replaceChildren(new Option("Nothing", ""), ...project.layers.filter((x) => m.canParent(project, l.id, x.id)).map((x) => new Option(x.name, x.id)));
  $("parent").value = l.parent || "";
  $("distance").value = l.z;
  const em = l.emitter;
  $("pOn").checked = !!em;
  $("particleFields").hidden = !em;
  if (em) {
    $("pRate").value = em.perFrame; $("pLife").value = em.life; $("pSpeed").value = em.speed;
    $("pSpread").value = Math.round((em.spread * 180) / Math.PI); $("pAngle").value = Math.round((em.angle * 180) / Math.PI);
    $("pGravity").value = em.gravity;
  }
  $("blend").value = l.blend;
  $("masked").checked = l.masked;
  stage.classList.toggle("clear", project.background.type === "none");
  chosen = chosen.filter((s) => l.exposures.some((e) => e.start === s && e.drawingId));
  m.setIcon($("play"), playing ? "pause" : "play");
  showStatus();
  timeline.reveal();
  timeline.draw();
  drawStrip();
  ipad.changed();
  for (const fn of hooks) fn();
}
function showSelectionButtons() {
  for (const id of ["copy", "flipX", "flipY", "recolor", "deleteSelection"]) $(id).disabled = !selected.length;
  $("paste").disabled = !clipboard.length;
}

function layerRow(icon, text, active, tint, onPick, note) {
  const row = document.createElement("div");
  row.className = "layer" + (active ? " active" : "");
  row.style.setProperty("--tint", tint);
  const name = document.createElement("span");
  name.textContent = text;
  if (note) { const em = document.createElement("em"); em.textContent = " " + note; name.append(em); }
  row.append(name);
  m.setIcon(row, icon);
  if (onPick) row.addEventListener("click", () => { if (ready()) { onPick(); selected = []; refresh(); } });
  return row;
}
function rowButton(icon, title, off, onClick) {
  const b = document.createElement("button");
  b.title = b.ariaLabel = title; b.className = off ? "off" : "";
  m.setIcon(b, icon);
  b.addEventListener("click", (e) => { e.stopPropagation(); if (ready()) onClick(); });
  return b;
}
function showLayers() {
  const rows = [layerRow("camera", "Camera", cameraPicked, "var(--text)", () => pick("camera"))];
  for (const l of project.layers.slice().reverse()) {
    const parent = l.parent && m.getLayer(project, l.parent);
    const row = layerRow("layer", l.name, !cameraPicked && l.id === layerId, m.tintOf(project, l), () => pick(l.id), parent ? "→ " + parent.name : l.masked ? "(inside)" : "");
    row.append(
      rowButton(l.visible ? "eye" : "eyeOff", l.visible ? "Hide this layer" : "Show this layer", !l.visible, () => commit(m.updateLayer(project, l.id, { visible: !l.visible }))),
      rowButton(l.locked ? "lock" : "unlock", l.locked ? "Allow changes" : "Prevent changes", l.locked, () => commit(m.updateLayer(project, l.id, { locked: !l.locked }))));
    rows.push(row);
  }
  if (project.audio) {
    const row = layerRow("note", project.audio.name, false, "#2fd18a", null);
    row.append(rowButton("close", "Remove the sound", false, () => commit({ ...project, audio: null })));
    rows.push(row);
  }
  $("layerList").replaceChildren(...rows);
}

function showPalette() {
  $("palette").replaceChildren(...project.palette.map((s) => {
    const b = document.createElement("button");
    const chip = document.createElement("i");
    chip.style.background = s.color;
    b.append(chip, s.name);
    b.className = s.id === swatchId ? "active" : "";
    b.addEventListener("click", () => { swatchId = s.id; showPalette(); drawBrushPreview(); });
    return b;
  }));
  const s = project.palette.find((x) => x.id === swatchId);
  $("swatchColor").value = s.color;
  $("swatchName").value = s.name;
}

// ---------- motion and effects panels ----------
// name, label, how many shown units make 1, step
const MOTION = [["x", "Move →", 1, 1], ["y", "Move ↓", 1, 1], ["rotation", "Turn °", 1, 1], ["scaleX", "Width %", 100, 1], ["scaleY", "Height %", 100, 1], ["opacity", "Opacity %", 100, 5]];
const CAMERA = [["x", "Move →", 1, 1], ["y", "Move ↓", 1, 1], ["rotation", "Turn °", 1, 1], ["zoom", "Zoom %", 100, 5]];
const EFFECTS = [["blur", "Blur", 1, 1], ["glow", "Glow", 1, 1], ["shadow", "Shadow", 1, 1], ["brightness", "Brightness %", 100, 5], ["saturation", "Color %", 100, 5], ["hue", "Hue °", 1, 5]];
const LOWEST = { opacity: 0, zoom: 0.05, blur: 0, glow: 0, shadow: 0, brightness: 0, saturation: 0 };

// The number box and keyframe button for one value.
function propControls([name, text, unit, step]) {
  const thing = m.track(project, target()), input = document.createElement("input"), key = document.createElement("button");
  input.type = "number"; input.step = step; input.id = "prop-" + name; input.ariaLabel = text;
  input.value = Math.round(m.readValue(thing, name, frame) * unit * 100) / 100;
  input.addEventListener("change", () => {
    let value = Number(input.value) / unit;
    if (!Number.isFinite(value) || input.value === "") return refresh();
    if (name in LOWEST) value = Math.max(LOWEST[name], value);
    if (name === "opacity") value = Math.min(1, value);
    changeValues({ [name]: value });
  });
  const here = m.keyAt(thing, name, frame);
  key.textContent = "◆"; key.id = "key-" + name;
  key.title = here ? "Remove this keyframe" : "Add a keyframe here";
  key.className = "diamond" + (thing.keys[name] ? " keyed" : "") + (here ? " here" : "");
  key.addEventListener("click", () => { if (canMove()) commit(m.toggleKey(project, target(), name, frame)); });
  return { input, key };
}
function propRow(prop) {
  const row = document.createElement("div"), label = document.createElement("label"), { input, key } = propControls(prop);
  row.className = "prop";
  label.htmlFor = input.id; label.textContent = prop[1];
  row.append(label, input, key);
  return row;
}

// Effects are cards with a switch and a knob. Each has a highest knob value and a first value when switched on.
const KNOBS = { blur: [60, 6], glow: [60, 10], shadow: [60, 10], brightness: [2, 1.3], saturation: [2, 1.5], hue: [360, 45] };
function effectCard(prop) {
  const [name, text, unit] = prop, [highest, sample] = KNOBS[name], l = layer(), normal = m.LAYER_VALUES[name];
  const card = document.createElement("div"), head = document.createElement("div"), toggle = document.createElement("input");
  const title = document.createElement("b"), knob = document.createElement("div"), foot = document.createElement("div"), { input, key } = propControls(prop);
  const value = m.readValue(l, name, frame), on = value !== normal || Boolean(l.keys[name]);
  card.className = "card" + (on ? "" : " off"); head.className = "card-top"; foot.className = "foot"; knob.className = "knob";
  toggle.type = "checkbox"; toggle.className = "switch"; toggle.checked = on; toggle.id = "switch-" + name; toggle.ariaLabel = text;
  toggle.addEventListener("change", () => {
    if (!canMove()) return refresh();
    commit(on ? m.resetValue(project, layerId, name) : m.setValues(project, layerId, frame, { [name]: sample }));
  });
  title.textContent = text.replace(/ [%°]$/, "");
  const turn = (v) => knob.style.setProperty("--v", Math.min(1, Math.max(0, v / highest)));
  turn(value);
  knob.title = "Drag up or down";
  knob.addEventListener("pointerdown", (e) => {
    if (e.button || !canMove()) return;
    knob.setPointerCapture(e.pointerId);
    const change = preview(), y = e.clientY;
    gesture = { pointerId: null }; // Nothing else can change the project during the drag.
    const move = (ev) => {
      const v = Math.min(highest, Math.max(0, value + ((y - ev.clientY) * highest) / 160)), neat = Math.round(v * unit) / unit;
      turn(neat);
      input.value = Math.round(neat * unit);
      change.show(m.setValues(change.original, layerId, frame, { [name]: neat }, animate()));
    };
    const end = (ev) => {
      knob.removeEventListener("pointermove", move);
      gesture = null;
      change.finish(ev.type === "pointercancel");
    };
    knob.addEventListener("pointermove", move);
    knob.addEventListener("pointerup", end, { once: true });
    knob.addEventListener("pointercancel", end, { once: true });
  });
  head.append(toggle, title); foot.append(input, key); card.append(head, knob, foot);
  return card;
}

// ---------- tabs ----------
function showTabs() {
  if (cameraPicked && (sideTab === "layer" || sideTab === "swap")) sideTab = "motion";
  if (cameraPicked && drawer === "effects") drawer = null;
  for (const [bar, open] of [["sideTabs", sideTab], ["drawerTabs", drawer]]) {
    for (const b of $(bar).children) {
      b.classList.toggle("active", b.dataset.tab === open);
      b.disabled = cameraPicked && ["layer", "swap", "effects"].includes(b.dataset.tab);
      document.querySelector(`[data-panel="${b.dataset.tab}"]`).hidden = b.dataset.tab !== open;
    }
  }
}
for (const b of $("sideTabs").children) b.addEventListener("click", () => { sideTab = b.dataset.tab; showTabs(); });
for (const b of $("drawerTabs").children) b.addEventListener("click", () => { drawer = drawer === b.dataset.tab ? null : b.dataset.tab; showTabs(); });

// ---------- brushes ----------
const PRESETS = [["Fine", "ink", 3], ["Ink", "ink", 6], ["Bold", "ink", 18], ["Pencil", "pencil", 8], ["Chalk", "pencil", 26], ["Glitter", "glitter", 14], ["Crayon", "crayon", 16], ["Spray", "spray", 30], ["Marker", "marker", 24]];
let presets = [];
// How a brush is saved with each line it draws.
const brushParts = (kind, own) => (kind === "ink" ? {} : { brush: kind, seed: Math.floor(Math.random() * 1e6), ...(kind === "custom" && { tip: own }) });
function sampleLine(canvas, kind, size, color, own) {
  const c = canvas.getContext("2d"), w = canvas.width, h = canvas.height;
  const points = Array.from({ length: 41 }, (_, i) => ({ x: w * (0.08 + 0.84 * (i / 40)), y: h * (0.5 - 0.24 * Math.sin((i / 40) * Math.PI * 2)), pressure: Math.sin((i / 40) * Math.PI) }));
  c.clearRect(0, 0, w, h);
  c.globalAlpha = m.seeThrough(kind);
  m.drawStroke(c, { ...brushParts(kind, own), seed: 1, size, points }, color);
  c.globalAlpha = 1;
}
function useBrush(kind, size, own = null) { brush = kind; tip = own; $("size").value = size; $("size").dispatchEvent(new Event("input")); }
function showPresets() {
  presets = [...PRESETS, ...m.ownBrushes().map((b) => [b.name, "custom", b.size, b.tip])];
  $("presets").replaceChildren(...presets.map(([name, kind, size, own]) => {
  const b = document.createElement("button"), small = m.makeCanvas(76, 40);
  sampleLine(small, kind, Math.min(22, size * 1.6), kind === "glitter" ? "#c2387a" : "#1b1b1b", own);
  b.append(small, name);
  b.title = name;
  b.addEventListener("click", () => useBrush(kind, size, own));
  return b;
  }));
}
function drawBrushPreview() {
  const size = Number($("size").value);
  sampleLine($("brushPreview"), brush, size * 2, m.colorOf(project, swatchId), tip);
  [...$("presets").children].forEach((b, i) => b.classList.toggle("active", presets[i][1] === brush && (brush === "custom" ? presets[i][3] === tip : presets[i][2] === size)));
}
const TOOL_NAMES = { select: "Select", move: "Rig", brush: "Brush", eraser: "Eraser", fill: "Paint bucket", line: "Line", rect: "Box", ellipse: "Circle", hand: "Hand", lasso: "Lasso", zoom: "Zoom", pick: "Pick a color" };

function canMove() {
  if (!ready()) return false;
  if (playing) stop();
  if (!cameraPicked && layer().locked) { warn("This layer is locked"); return false; }
  return true;
}
function changeValues(changes) {
  if (canMove()) commit(m.setValues(project, target(), frame, changes, $("animate").checked));
}
function showMotion() {
  const thing = m.track(project, target()), frames = m.keyFrames(thing);
  $("motionName").textContent = cameraPicked ? "Camera" : layer().name;
  $("motion").replaceChildren(...(cameraPicked ? CAMERA : MOTION).map(propRow));
  $("effects").replaceChildren(...(cameraPicked ? [] : EFFECTS.map(effectCard)));
  $("prevKey").disabled = !frames.some((f) => f < frame);
  $("nextKey").disabled = !frames.some((f) => f > frame);
  const key = Object.values(thing.keys).flat().find((k) => k.frame === frame);
  $("ease").disabled = !key;
  if (key) $("ease").value = key.hold ? "hold" : Object.keys(m.EASES).find((n) => String(m.EASES[n]) === String(key.ease)) || "custom";
  $("curve").hidden = !key || key.hold;
  if (key && !key.hold) drawCurve(key.ease);
}
$("ease").addEventListener("change", (e) => { if (canMove()) commit(m.setEase(project, target(), frame, e.target.value)); });

// ---------- speed curve ----------
// Shows the speed between this key and the next. The two dots are the bezier handles;
// dragging one changes the curve the same way the numbers in the project file do.
const curveCanvas = $("curve"), curveCtx = curveCanvas.getContext("2d");
const CURVE = 240, PAD = 22, PLOT = CURVE - PAD * 2;
const curveX = (x) => PAD + x * PLOT;
const curveY = (y) => PAD + ((1.5 - y) / 2) * PLOT; // Values from -0.5 to 1.5 fit the box.
function drawCurve(ease) {
  const c = curveCtx, [x1, y1, x2, y2] = ease;
  c.clearRect(0, 0, CURVE, CURVE);
  c.strokeStyle = "#2a2d31"; c.lineWidth = 1;
  c.beginPath();
  for (const v of [0, 0.5, 1]) { c.moveTo(curveX(v), PAD - 6); c.lineTo(curveX(v), CURVE - PAD + 6); }
  for (const v of [0, 1]) { c.moveTo(PAD - 6, curveY(v)); c.lineTo(CURVE - PAD + 6, curveY(v)); }
  c.stroke();
  c.strokeStyle = "#4a5058";
  c.beginPath(); c.moveTo(curveX(0), curveY(0)); c.lineTo(curveX(x1), curveY(y1));
  c.moveTo(curveX(1), curveY(1)); c.lineTo(curveX(x2), curveY(y2)); c.stroke();
  c.strokeStyle = "#22c3cf"; c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(curveX(0), curveY(0));
  c.bezierCurveTo(curveX(x1), curveY(y1), curveX(x2), curveY(y2), curveX(1), curveY(1)); c.stroke();
  c.fillStyle = "#ffc445";
  for (const [x, y] of [[x1, y1], [x2, y2]]) { c.beginPath(); c.arc(curveX(x), curveY(y), 6, 0, Math.PI * 2); c.fill(); }
}
const curveKey = () => Object.values(m.track(project, target()).keys).flat().find((k) => k.frame === frame);
// Which handle (0 or 1) is under a pointer, or -1.
function handleAt(e) {
  const r = curveCanvas.getBoundingClientRect(), px = (e.clientX - r.left) * CURVE / r.width, py = (e.clientY - r.top) * CURVE / r.height;
  const key = curveKey();
  if (!key) return -1;
  const near = (x, y) => Math.hypot(curveX(x) - px, curveY(y) - py) < 16;
  if (near(key.ease[0], key.ease[1])) return 0;
  if (near(key.ease[2], key.ease[3])) return 1;
  return -1;
}
curveCanvas.addEventListener("pointerdown", (e) => {
  const which = handleAt(e);
  if (e.button || which < 0 || !canMove()) return;
  curveCanvas.setPointerCapture(e.pointerId);
  const change = preview(), start = curveKey().ease.slice(), next = start.slice();
  gesture = { pointerId: null };
  const r = curveCanvas.getBoundingClientRect();
  const move = (ev) => {
    const px = (ev.clientX - r.left) * CURVE / r.width, py = (ev.clientY - r.top) * CURVE / r.height;
    next[which * 2] = Math.min(1, Math.max(0, (px - PAD) / PLOT));
    next[which * 2 + 1] = Math.min(1.5, Math.max(-0.5, 1.5 - ((py - PAD) / PLOT) * 2));
    drawCurve(next);
    change.show(m.setEaseCurve(change.original, target(), frame, next));
  };
  const end = (ev) => {
    curveCanvas.removeEventListener("pointermove", move);
    gesture = null;
    change.finish(ev.type === "pointercancel");
  };
  curveCanvas.addEventListener("pointermove", move);
  curveCanvas.addEventListener("pointerup", end, { once: true });
  curveCanvas.addEventListener("pointercancel", end, { once: true });
});
function jumpKey(direction) {
  const frames = m.keyFrames(m.track(project, target()));
  const f = direction > 0 ? frames.find((x) => x > frame) : frames.findLast((x) => x < frame);
  if (f !== undefined && f < project.frameCount) goTo(f);
}
$("prevKey").addEventListener("click", () => jumpKey(-1));
$("nextKey").addEventListener("click", () => jumpKey(1));

// ---------- drawing library ----------
let libraryKey = null;
function showLibrary() {
  const l = layer(), ids = [...new Set(l.exposures.map((e) => e.drawingId).filter(Boolean))], shown = drawingId();
  const now = [project.palette, shown, project.width, ...ids.map((id) => project.drawings[id])];
  if (libraryKey && now.length === libraryKey.length && now.every((v, i) => v === libraryKey[i])) return;
  libraryKey = now;
  $("library").replaceChildren(...ids.slice(0, 90).map((id, i) => {
    const b = document.createElement("button"), small = m.makeCanvas(96, (96 * project.height) / project.width), k = 96 / project.width;
    const image = project.drawings[id].items.length ? m.drawingImage(project, id) : null;
    if (image) m.place(small.getContext("2d"), image, [k, 0, 0, k, 0, 0]);
    b.append(small);
    b.title = b.ariaLabel = "Drawing " + (i + 1);
    b.className = id === shown ? "active" : "";
    b.addEventListener("click", () => edit(() => commit(m.substitute(project, layerId, frame, id))));
    return b;
  }));
}

// ---------- the view: zoom, pan and positions ----------
let shownScale = 1, left = 0, top = 0;
function placeStage() {
  const w = wrap.clientWidth, h = wrap.clientHeight, ratio = window.devicePixelRatio || 1;
  const fit = Math.max(0.02, Math.min((w - 24) / project.width, (h - 24) / project.height));
  shownScale = fit * view.zoom;
  left = (w - project.width * shownScale) / 2 + view.x;
  top = (h - project.height * shownScale) / 2 + view.y;
  stage.style.transform = `rotate(${view.turn}deg)${view.flip ? " scaleX(-1)" : ""}`;
  Object.assign(stage.style, { left: left + "px", top: top + "px", width: project.width * shownScale + "px", height: project.height * shownScale + "px" });
  overlay.width = w * ratio; overlay.height = h * ratio;
  overlay.style.width = w + "px"; overlay.style.height = h + "px";
  $("zoomFit").textContent = Math.round(view.zoom * 100) + "%";
  drawOverlay();
}
new ResizeObserver(placeStage).observe(wrap);
function zoomAt(factor, x = wrap.clientWidth / 2, y = wrap.clientHeight / 2) {
  const zoom = Math.min(16, Math.max(0.2, view.zoom * factor)), k = zoom / view.zoom;
  // Keeps the spot under the mouse still.
  view.x = x - wrap.clientWidth / 2 - (x - wrap.clientWidth / 2 - view.x) * k;
  view.y = y - wrap.clientHeight / 2 - (y - wrap.clientHeight / 2 - view.y) * k;
  view.zoom = zoom;
  placeStage();
}
function resetView() { Object.assign(view, { zoom: 1, x: 0, y: 0, turn: 0 }); placeStage(); }
wrap.addEventListener("wheel", (e) => {
  e.preventDefault();
  const r = wrap.getBoundingClientRect();
  if (!gesture) zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)), e.clientX - r.left, e.clientY - r.top);
}, { passive: false });
$("zoomIn").addEventListener("click", () => zoomAt(1.25));
$("zoomOut").addEventListener("click", () => zoomAt(0.8));
$("zoomFit").addEventListener("click", resetView);

// Positions come in three kinds: the window (screen), the picture (stage), and inside a moved layer.
const layerMatrix = () => m.viewMatrix(project, layer(), frame);
function toStage(e) {
  const r = wrap.getBoundingClientRect();
  return { ...toStage0({ x: e.clientX - r.left, y: e.clientY - r.top }), pressure: e.pointerType === "pen" ? e.pressure : 1 };
}
const mirrored = (x) => (view.flip ? project.width - x : x); // The view can be flipped to check a drawing.
// Turning the view turns everything around the middle of the picture.
function turned(p, degrees) {
  if (!degrees) return p;
  const cx = left + (project.width * shownScale) / 2, cy = top + (project.height * shownScale) / 2, r = (degrees * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return { x: cx + (p.x - cx) * c - (p.y - cy) * s, y: cy + (p.x - cx) * s + (p.y - cy) * c };
}
const toScreen = (p) => turned({ x: mirrored(p.x) * shownScale + left, y: p.y * shownScale + top }, view.turn);
const layerToScreen = (p, matrix = layerMatrix()) => toScreen(m.apply(matrix, p));

// ---------- handles drawn over the picture ----------
const RING = 62;
let marquee = null, liveTransform = null;
const cornersOf = (b) => [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(([x, y]) => ({ x, y }));
const selectedItems = () => selected.map((i) => itemsHere()[i]).filter(Boolean);
function selectionShape() {
  const box = m.itemBounds(selectedItems());
  if (!box) return null;
  const matrix = liveTransform ? m.multiply(layerMatrix(), liveTransform) : layerMatrix();
  const corners = cornersOf(box).map((p) => layerToScreen(p, matrix));
  const mid = { x: (corners[0].x + corners[1].x) / 2, y: (corners[0].y + corners[1].y) / 2 };
  const low = { x: (corners[2].x + corners[3].x) / 2, y: (corners[2].y + corners[3].y) / 2 };
  const length = Math.hypot(mid.x - low.x, mid.y - low.y) || 1;
  return { box, corners, turn: { x: mid.x + ((mid.x - low.x) / length) * 26, y: mid.y + ((mid.y - low.y) / length) * 26 }, mid };
}
function rigShape() {
  const p = layerToScreen(m.pivotOf(project, layer()));
  const w = layerMatrix(), a = Math.atan2(w[1], w[0]), at = (turn) => ({ x: p.x + Math.cos(a + turn) * RING, y: p.y + Math.sin(a + turn) * RING });
  return { pivot: p, turn: at(-Math.PI / 2), size: at(Math.PI / 4) };
}
// Where the layer's turning point goes, with a dot for each frame and a diamond for each key.
function motionPath() {
  const l = layer(), keys = [...new Set(["x", "y"].flatMap((n) => (l.keys[n] || []).map((k) => k.frame)))].sort((a, b) => a - b);
  if (!settings.showPath || keys.length < 2) return null;
  const at = (f) => ({ frame: f, ...layerToScreen(m.pivotOf(project, l), m.multiply(m.cameraMatrix(project, l, frame), m.worldMatrix(project, l, f))) });
  const from = keys[0], to = Math.min(keys[keys.length - 1], from + 600);
  return { dots: Array.from({ length: to - from + 1 }, (_, i) => at(from + i)), keys: keys.filter((k) => k <= to).map(at) };
}
// Perspective lines, the middle lines of a mirror, or a simple grid. They never show in an export.
function drawGuides() {
  const g = project.guides, { width: w, height: h } = project, line = (a, b) => { const p = toScreen(a), q = toScreen(b); over.beginPath(); over.moveTo(p.x, p.y); over.lineTo(q.x, q.y); over.stroke(); };
  const a = toScreen({ x: 0, y: 0 }), b = toScreen({ x: w, y: h });
  over.save();
  over.lineWidth = 1;
  if (g && g.kind !== "off") {
    over.save(); over.beginPath(); for (const q of [a, toScreen({ x: w, y: 0 }), b, toScreen({ x: 0, y: h })]) over.lineTo(q.x, q.y); over.closePath(); over.clip();
    over.strokeStyle = "#2f8fd666";
    if (g.kind === "grid") { const s = Math.max(w, h) / 24; for (let x = w / 2 % s; x < w; x += s) line({ x, y: 0 }, { x, y: h }); for (let y = h / 2 % s; y < h; y += s) line({ x: 0, y }, { x: w, y }); }
    for (const v of g.points) for (let i = 0; i < 36; i++) { const t = (i * Math.PI) / 18, far = (w + h) * 3; line(v, { x: v.x + Math.cos(t) * far, y: v.y + Math.sin(t) * far }); }
    if (g.points.length > 1) { over.strokeStyle = "#d6572f99"; line(g.points[0], g.points[1]); }
    over.restore();
    if (movingGuides) for (const v of g.points) { const p = toScreen(v); over.beginPath(); over.arc(p.x, p.y, 8, 0, 7); over.fillStyle = "#ff7a59"; over.fill(); over.strokeStyle = "#fff"; over.stroke(); }
  }
  if (mirror !== "off") {
    over.strokeStyle = "#c2387aaa"; over.setLineDash([6, 5]);
    if (mirror === "side" || mirror === "both") line({ x: w / 2, y: 0 }, { x: w / 2, y: h });
    if (mirror === "updown" || mirror === "both") line({ x: 0, y: h / 2 }, { x: w, y: h / 2 });
    const n = Number(mirror) || 0;
    for (let i = 0; i < n; i++) { const t = (i * 2 * Math.PI) / n - Math.PI / 2; line({ x: w / 2, y: h / 2 }, { x: w / 2 + Math.cos(t) * h, y: h / 2 + Math.sin(t) * h }); }
  }
  if (settings.safe) {
    // What always shows on a screen (5% in), and where words are safe (10% in).
    over.strokeStyle = "#ffffff99"; over.setLineDash([]);
    for (const k of [0.05, 0.1]) { over.beginPath(); for (const [x, y] of [[k, k], [1 - k, k], [1 - k, 1 - k], [k, 1 - k]]) { const q = toScreen({ x: x * w, y: y * h }); over.lineTo(q.x, q.y); } over.closePath(); over.lineWidth = 3; over.strokeStyle = "#0008"; over.stroke(); over.lineWidth = 1; over.strokeStyle = "#fff"; over.stroke(); }
  }
  over.restore();
}
let movingGuides = false;
function startGuide(p) {
  const points = project.guides.points, near = points.reduce((b, q, i) => (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(points[b].x - p.x, points[b].y - p.y) ? i : b), 0), change = preview();
  return { move(list) { const q = list[list.length - 1]; change.show({ ...change.original, guides: { ...change.original.guides, points: points.map((v, i) => (i === near ? { x: Math.round(q.x), y: Math.round(q.y) } : v)) } }); }, end: (c) => change.finish(c) };
}
function drawOverlay() {
  const ratio = window.devicePixelRatio || 1;
  over.setTransform(ratio, 0, 0, ratio, 0, 0);
  over.clearRect(0, 0, wrap.clientWidth, wrap.clientHeight);
  if (playing || watching) return;
  drawGuides();
  const dot = (p, r, fill) => { over.beginPath(); over.arc(p.x, p.y, r, 0, 7); over.fillStyle = fill; over.fill(); over.stroke(); };
  over.lineWidth = 1.5; over.strokeStyle = "#2f6fd6";
  if (marquee) {
    over.setLineDash([4, 3]);
    over.beginPath(); marquee.forEach((p, i) => (i ? over.lineTo(p.x, p.y) : over.moveTo(p.x, p.y))); over.closePath(); over.stroke();
    over.setLineDash([]);
  }
  const s = (tool === "select" || tool === "lasso") && selected.length ? selectionShape() : null;
  if (s) {
    over.beginPath(); s.corners.forEach((p, i) => (i ? over.lineTo(p.x, p.y) : over.moveTo(p.x, p.y))); over.closePath();
    over.moveTo(s.mid.x, s.mid.y); over.lineTo(s.turn.x, s.turn.y); over.stroke();
    for (const p of s.corners) { over.fillStyle = "#fff"; over.fillRect(p.x - 4, p.y - 4, 8, 8); over.strokeRect(p.x - 4, p.y - 4, 8, 8); }
    dot(s.turn, 5, "#fff");
  }
  if (tool === "move" && !cameraPicked) {
    const g = rigShape(), path = motionPath();
    if (path) {
      over.beginPath(); path.dots.forEach((p, i) => (i ? over.lineTo(p.x, p.y) : over.moveTo(p.x, p.y))); over.stroke();
      for (const p of path.dots) { over.beginPath(); over.arc(p.x, p.y, 2, 0, 7); over.fillStyle = "#fff"; over.fill(); over.stroke(); }
      for (const k of path.keys) { over.save(); over.translate(k.x, k.y); over.rotate(Math.PI / 4); over.fillStyle = k.frame === frame ? "#ffc445" : "#fff"; over.fillRect(-5, -5, 10, 10); over.strokeRect(-5, -5, 10, 10); over.restore(); }
    }
    over.beginPath(); over.arc(g.pivot.x, g.pivot.y, RING, 0, 7); over.stroke();
    dot(g.turn, 6, "#ffd479");
    over.fillStyle = "#fff"; over.fillRect(g.size.x - 5, g.size.y - 5, 10, 10); over.strokeRect(g.size.x - 5, g.size.y - 5, 10, 10);
    dot(g.pivot, 5, "#ff7a59");
  }
}

// ---------- mouse and pen ----------
wrap.addEventListener("pointerdown", (e) => {
  if (e.target.closest("#viewTools, #nudge, #board")) return;
  if (!ready()) return;
  if (e.button === 1 || (e.button === 0 && tool === "hand")) { e.preventDefault(); return begin(e, startPan(e)); }
  if (e.button !== 0) return;
  if (tool === "zoom") { const r = wrap.getBoundingClientRect(); return zoomAt(e.altKey ? 1 / 1.5 : 1.5, e.clientX - r.left, e.clientY - r.top); }
  if (playing) stop();
  const p = toStage(e);
  if (movingGuides && project.guides && project.guides.points.length) return begin(e, startGuide(p));
  if (tool === "move" && cameraPicked) return begin(e, startCamera(p));
  if (layer().locked) return warn("This layer is locked");
  if (!layer().visible) return warn("This layer is hidden");
  if (tool === "move") return begin(e, startRig(p));
  if (cameraPicked) { cameraPicked = false; refresh(); }
  const q = m.apply(m.invert(layerMatrix()), p);
  if (tool === "pick") return pickColor(p);
  if (tool === "fill") return fillAt(q);
  if (tool === "select") return begin(e, startSelect(q, e));
  if (tool === "lasso") return begin(e, startLasso(q));
  if (tool === "eraser") return begin(e, inLayer(settings.eraserCuts ? startCut(q) : startErase(q)));
  if (tool === "brush") return begin(e, inLayer(startStroke(q)));
  begin(e, inLayer(startShape(q)));
});
function begin(e, g) {
  if (!g) return;
  wrap.setPointerCapture(e.pointerId);
  gesture = g;
  gesture.pointerId = e.pointerId;
}
// Gives a drawing tool its positions inside the layer, even when the layer has been moved or turned.
function inLayer(g) {
  const back = m.invert(layerMatrix()), move = g.move;
  g.move = (points, e) => move(points.map((p) => m.apply(back, p)), e);
  return g;
}
wrap.addEventListener("pointermove", (e) => {
  if (!gesture || e.pointerId !== gesture.pointerId) return; // Ignores a resting palm.
  const all = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
  gesture.move((all.length ? all : [e]).map(toStage), e);
});
for (const type of ["pointerup", "pointercancel"]) {
  wrap.addEventListener(type, (e) => {
    if (!gesture || e.pointerId !== gesture.pointerId) return;
    const g = gesture;
    gesture = null;
    g.end(type === "pointercancel");
  });
}
function startPan(first) {
  const x = view.x - first.clientX, y = view.y - first.clientY;
  return { move(_, e) { view.x = x + e.clientX; view.y = y + e.clientY; placeStage(); }, end() {} };
}

// Prepares what is behind and in front once, so drawing stays quick with many layers.
function liveLayers() {
  const { width: w, height: h } = project, at = project.layers.indexOf(layer());
  const behind = m.makeCanvas(w, h), front = m.makeCanvas(w, h);
  drawBehind(behind.getContext("2d"));
  m.drawLayers(front.getContext("2d"), project, project.layers.slice(at + 1), frame);
  // image replaces the layer's picture. extra paints on top of it.
  return (image, extra) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(behind, 0, 0);
    m.drawLayer(ctx, project, layer(), frame, image);
    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(0, m.readValue(layer(), "opacity", frame)));
    extra(ctx);
    ctx.restore();
    ctx.drawImage(front, 0, 0);
  };
}
// Mirror drawing. Copies are placed in the picture, even when the layer is moved or turned.
let mirror = "off";
const copies = () => m.mirrors(mirror, project.width, project.height);
const drawCopies = (c, image) => { for (const t of copies()) { c.setTransform(...t); c.drawImage(image, 0, 0); } c.setTransform(1, 0, 0, 1, 0, 0); };
function addDrawn(item) {
  const l = layerMatrix(), back = m.invert(l);
  let next = m.addItem(project, layerId, frame, item);
  for (const t of copies()) { const copy = m.transformItem(item, m.multiply(back, m.multiply(t, l))); round(copy); next = m.addItem(next, layerId, frame, copy); }
  commit(next);
  nudge(1 + copies().length);
}
// With guides on, a line follows the direction it started in. Returns the matching function, or null.
function snapper(from, p, far) {
  const g = project.guides;
  if (!g || !g.snap || Math.hypot(p.x - from.x, p.y - from.y) < far) return null;
  const l = layerMatrix(), back = m.invert(l), a = m.apply(l, from), b = m.apply(l, p), fix = m.guideLine(g, a, { x: b.x - a.x, y: b.y - a.y });
  return (q) => m.apply(back, fix(m.apply(l, q)));
}
const round = (stroke) => { for (const p of stroke.points) for (const k of ["x", "y", "pressure"]) p[k] = Math.round(p[k] * 100) / 100; };
const newStroke = (points) => ({
  type: "stroke", swatchId, size: Number($("size").value), points,
  ...brushParts(brush, tip),
});

function startStroke(first) {
  const stroke = newStroke([first]), color = m.colorOf(project, swatchId), follow = 1 - Number($("smooth").value) / 100;
  const compose = liveLayers(), ink = m.makeCanvas(project.width, project.height), l = ink.getContext("2d");
  l.setTransform(...layerMatrix());
  const draw = () => compose(undefined, (c) => { c.globalAlpha *= m.seeThrough(brush); c.drawImage(ink, 0, 0); drawCopies(c, ink); });
  // Pull-string: the pen drags the line behind it like something on a short rope.
  const rope = settings.steady === "string" ? (Number($("smooth").value) / 90) * 60 / m.scaleOf(layerMatrix()) : 0;
  const guided = !!(project.guides && project.guides.snap);
  let along = null;
  m.drawStroke(l, stroke, color);
  draw();
  let last = first;
  // A spray can keeps adding paint while it stays in one place.
  const still = brush === "spray" ? setInterval(() => {
    if (stroke.points.length > 6000) return;
    stroke.points.push({ ...stroke.points[stroke.points.length - 1] });
    m.drawStroke(l, stroke, color, stroke.points.length - 1);
    draw();
  }, 40) : 0;
  const add = (p) => {
    const end = stroke.points[stroke.points.length - 1];
    if (Math.hypot(p.x - end.x, p.y - end.y) < 0.4) return;
    stroke.points.push(p);
    m.drawStroke(l, stroke, color, stroke.points.length - 1);
  };
  return {
    move(points) {
      for (const p of points) {
        const end = stroke.points[stroke.points.length - 1];
        if (guided) {
          along ||= snapper(first, p, 12 / m.scaleOf(layerMatrix()));
          last = p;
          if (along) add(along(p));
          continue;
        }
        if (rope) {
          const d = Math.hypot(p.x - end.x, p.y - end.y);
          if (d > rope) add({ x: p.x - ((p.x - end.x) / d) * rope, y: p.y - ((p.y - end.y) / d) * rope, pressure: p.pressure });
          last = p;
          continue;
        }
        add({ x: end.x + (p.x - end.x) * follow, y: end.y + (p.y - end.y) * follow, pressure: p.pressure });
        last = p;
      }
      draw();
    },
    end(cancelled) {
      clearInterval(still);
      if (cancelled) return refresh();
      const end = stroke.points[stroke.points.length - 1];
      if (!rope) add({ ...(along ? along(last) : last), pressure: last.pressure || end.pressure }); // Finish where the pen lifted.
      if (settings.taperStart || settings.taperEnd) stroke.points = m.taper(stroke.points, settings.taperStart / 100, settings.taperEnd / 100);
      round(stroke);
      addDrawn(stroke);
    },
  };
}
// Says so when a color isn't one of this character's, and offers the closest one that is.
function nudge(count = 1) {
  const l = layer(), close = m.offModel(project, l, swatchId);
  $("nudge").hidden = !close;
  if (!close) return;
  const used = project.palette.find((s) => s.id === swatchId), id = drawingId(), items = itemsHere(), last = items.length - count, wrong = swatchId;
  $("nudgeText").textContent = `${used.name} isn't one of the colors for "${l.name}".`;
  $("nudgeUse").textContent = "Use " + close.name;
  $("nudgeUse").onclick = () => { $("nudge").hidden = true; if (ready() && project.drawings[id] && project.drawings[id].items[last] === items[last]) { swatchId = close.id; commit(m.setItems(project, id, project.drawings[id].items.map((it, i) => (i >= last && i < last + count ? { ...it, swatchId: close.id } : it)))); } };
  $("nudgeAllow").onclick = () => { $("nudge").hidden = true; const now = m.getLayer(project, l.id); if (ready() && now && now.colors) commit(m.updateLayer(project, l.id, { colors: [...now.colors, wrong] })); };
}
$("nudgeClose").addEventListener("click", () => { $("nudge").hidden = true; });

function shapePoints(kind, a, b, straight) {
  let dx = b.x - a.x, dy = b.y - a.y;
  if (straight && kind === "line") {
    const angle = (Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * Math.PI) / 12, length = Math.hypot(dx, dy);
    dx = Math.cos(angle) * length; dy = Math.sin(angle) * length;
  } else if (straight) {
    const s = Math.max(Math.abs(dx), Math.abs(dy));
    dx = s * (dx < 0 ? -1 : 1); dy = s * (dy < 0 ? -1 : 1);
  }
  const p = (x, y) => ({ x, y, pressure: 1 });
  if (kind === "line") return [p(a.x, a.y), p(a.x + dx, a.y + dy)];
  if (kind === "rect") return [p(a.x, a.y), p(a.x + dx, a.y), p(a.x + dx, a.y + dy), p(a.x, a.y + dy), p(a.x, a.y)];
  return Array.from({ length: 73 }, (_, i) => {
    const t = (i / 72) * Math.PI * 2;
    return p(a.x + dx / 2 + (Math.cos(t) * dx) / 2, a.y + dy / 2 + (Math.sin(t) * dy) / 2);
  });
}
function startShape(first) {
  const kind = tool, stroke = newStroke([first]), color = m.colorOf(project, swatchId), compose = liveLayers(), matrix = layerMatrix();
  let moved = false;
  return {
    move(points, e) {
      let p = points[points.length - 1];
      if (kind === "line" && !e.shiftKey) p = (snapper(first, p, 4) || ((q) => q))(p);
      stroke.points = shapePoints(kind, first, p, e.shiftKey);
      moved = Math.hypot(p.x - first.x, p.y - first.y) > 2;
      compose(undefined, (c) => { for (const t of [[1, 0, 0, 1, 0, 0], ...copies()]) { c.setTransform(...m.multiply(t, matrix)); m.drawStroke(c, stroke, color); } });
    },
    end(cancelled) {
      if (cancelled || !moved) return refresh();
      round(stroke);
      addDrawn(stroke);
    },
  };
}

// Cuts only the piece of a line between two crossings, such as an end that sticks out.
function startCut(first) {
  const change = preview(), id = drawingId(), near = Math.max(4, Number($("size").value) / 2);
  let last = first;
  const cut = (p) => { const next = id && m.trimAt(project.drawings[id].items, p, near); if (next) change.show(m.setItems(project, id, next)); return !!next; };
  let done = cut(first);
  return {
    move(points) {
      for (const p of points) {
        if (Math.hypot(p.x - last.x, p.y - last.y) < near * 2) continue; // One place cuts one piece.
        last = p; done = cut(p) || done;
      }
    },
    end(cancelled) { change.finish(cancelled); if (!done && !cancelled) warn("Click the part of a line you want to remove"); },
  };
}

function startErase(first, size = Number($("size").value)) {
  const change = preview(), id = drawingId(), reach = size / 2;
  let last = first, moved = false;
  const setItems = (items) => change.show(m.setItems(project, id, items));
  const erase = (p) => {
    if (!id) return;
    const items = project.drawings[id].items;
    const keep = items.filter((it) => it.type !== "stroke" || !m.touches(it, p, reach));
    if (keep.length !== items.length) setItems(keep);
  };
  erase(first);
  return {
    move(points) {
      for (const p of points) {
        // Check along the way too, so a fast eraser doesn't jump over lines.
        const steps = Math.ceil(Math.hypot(p.x - last.x, p.y - last.y) / Math.max(2, reach));
        for (let i = 1; i <= steps; i++) erase({ x: last.x + ((p.x - last.x) * i) / steps, y: last.y + ((p.y - last.y) * i) / steps });
        if (Math.hypot(p.x - first.x, p.y - first.y) > 4) moved = true;
        last = p;
      }
    },
    end(cancelled) {
      // A click that hits no line removes the filled area or picture under it.
      if (!cancelled && id && project === change.original && !moved) {
        const items = project.drawings[id].items, i = m.itemAt(items, first, 0);
        if (i !== -1) setItems(items.filter((_, n) => n !== i));
      }
      change.finish(cancelled);
    },
  };
}

// Takes the color under the pointer. A color the palette doesn't have yet is added to it.
function pickColor(p) {
  const x = Math.floor(p.x), y = Math.floor(p.y), c = m.makeCanvas(project.width, project.height).getContext("2d");
  if (x < 0 || y < 0 || x >= project.width || y >= project.height) return;
  m.renderFrame(c, project, frame, "#ffffff");
  const hex = "#" + [...c.getImageData(x, y, 1, 1).data.slice(0, 3)].map((v) => v.toString(16).padStart(2, "0")).join("");
  const near = project.palette.find((s) => m.colorDistance(s.color, hex) < 6);
  if (near) { swatchId = near.id; refresh(); warn("Picked " + near.name); }
  else { const r = m.addSwatch(project, "Picked color", hex); swatchId = r.swatchId; commit(r.project); warn("Added the color to your palette"); }
  setTool("brush");
}
function fillAt(p, swatch = swatchId) {
  const id = drawingId(), items = itemsHere();
  if (settings.emptyOnly && m.itemAt(items, p, 0) !== -1) return warn("Only empty areas is on, so painted places stay as they are");
  const line = items.findLastIndex((it) => it.type === "stroke" && m.touches(it, p, 0));
  if (line !== -1) {
    if (items[line].swatchId === swatch) return;
    return commit(m.setItems(project, id, items.map((it, n) => (n === line ? { ...it, swatchId: swatch } : it))));
  }
  // Look at the whole picture area, plus any part of the drawing outside it.
  const b = m.itemBounds(items) || { x: 0, y: 0, w: 0, h: 0 }, far = 2;
  const x0 = Math.floor(Math.max(-project.width * far, Math.min(0, b.x))), y0 = Math.floor(Math.max(-project.height * far, Math.min(0, b.y)));
  const w = Math.ceil(Math.min(project.width * (far + 1), Math.max(project.width, b.x + b.w))) - x0;
  const h = Math.ceil(Math.min(project.height * (far + 1), Math.max(project.height, b.y + b.h))) - y0;
  const area = m.makeCanvas(w, h), c = area.getContext("2d", { willReadFrequently: true });
  c.translate(-x0, -y0);
  m.drawItems(c, project, items);
  const runs = m.fillRuns(c.getImageData(0, 0, w, h).data, w, h, p.x - x0, p.y - y0, Number($("gap").value));
  if (!runs || !runs.length) return;
  commit(m.addItem(project, layerId, frame, { type: "fill", swatchId: swatch, runs: runs.map((v, i) => v + (i % 3 === 0 ? y0 : x0)) }));
  if (swatch === swatchId) nudge();
}

// ---------- selecting parts of a drawing ----------
const closeTo = (a, b, r = 10) => Math.hypot(a.x - b.x, a.y - b.y) <= r;
function select(list) { selected = list; drawOverlay(); showSelectionButtons(); }
const idle = () => ({ move() {}, end() {} });

function startSelect(p, e) {
  const items = itemsHere(), screen = layerToScreen(p), s = selected.length ? selectionShape() : null;
  if (s) {
    if (closeTo(screen, s.turn)) return startTransform("turn", p);
    const corner = s.corners.findIndex((c) => closeTo(screen, c));
    if (corner !== -1) return startTransform("size", p, -1, corner);
  }
  const hit = m.itemAt(items, p, 5 / (shownScale * m.scaleOf(layerMatrix())));
  if (e.shiftKey && hit !== -1) {
    select(selected.includes(hit) ? selected.filter((i) => i !== hit) : [...selected, hit]);
    return idle();
  }
  const b = s && s.box;
  if (b && p.x >= b.x && p.y >= b.y && p.x <= b.x + b.w && p.y <= b.y + b.h) return startTransform("move", p, hit);
  if (hit !== -1) { select([hit]); return startTransform("move", p, hit); }
  select([]);
  return startMarquee(p);
}
// Selects everything that lies mostly inside a drawn loop, and goes on with the Select tool.
function startLasso(first) {
  const loop = [first], inv = layerMatrix(), back = m.invert(inv);
  const inside = (p) => { let on = false; for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) { const a = loop[i], b = loop[j]; if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) on = !on; } return on; };
  return {
    move(points) { for (const p of points) loop.push(m.apply(back, p)); marquee = loop.map((p) => layerToScreen(p)); drawOverlay(); },
    end(cancelled) {
      marquee = null;
      const hit = cancelled ? [] : itemsHere().flatMap((it, i) => {
        const b = m.itemBounds([it]), pts = it.type === "stroke" ? it.points : [[0, 0], [1, 0], [1, 1], [0, 1], [0.5, 0.5]].map(([x, y]) => ({ x: b.x + b.w * x, y: b.y + b.h * y }));
        return pts.filter(inside).length >= pts.length * 0.6 ? [i] : [];
      });
      setTool("select"); select(hit);
      if (!hit.length && !cancelled) warn("Nothing was inside the loop");
    },
  };
}
function startMarquee(first) {
  const back = m.invert(layerMatrix());
  let box = null;
  return {
    move(points) {
      const p = m.apply(back, points[points.length - 1]);
      box = { x: Math.min(first.x, p.x), y: Math.min(first.y, p.y), w: Math.abs(p.x - first.x), h: Math.abs(p.y - first.y) };
      marquee = cornersOf(box).map((q) => layerToScreen(q));
      drawOverlay();
    },
    end(cancelled) {
      marquee = null;
      select(cancelled || !box ? [] : itemsHere().flatMap((it, i) => (m.inBox(it, box) ? [i] : [])));
    },
  };
}
function startTransform(kind, first, hit = -1, corner = 0) {
  const items = itemsHere(), chosen = selected.slice(), matrix = layerMatrix(), back = m.invert(matrix);
  const box = m.itemBounds(selectedItems()), center = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  const rest = m.itemsImage(project, items.filter((_, i) => !chosen.includes(i))), part = m.itemsImage(project, chosen.map((i) => items[i]));
  const compose = liveLayers(), start = layerToScreen(first);
  let t = null;
  function transform(p, e) {
    if (kind === "move") return [1, 0, 0, 1, p.x - first.x, p.y - first.y];
    if (kind === "turn") {
      let degrees = ((Math.atan2(p.y - center.y, p.x - center.x) - Math.atan2(first.y - center.y, first.x - center.x)) * 180) / Math.PI;
      if (e.shiftKey) degrees = Math.round(degrees / 15) * 15;
      return m.around(center.x, center.y, degrees, 1, 1);
    }
    const from = cornersOf(box)[corner], anchor = cornersOf(box)[(corner + 2) % 4];
    const ratio = (a, b) => Math.max(0.02, Math.abs(b) < 1 ? 1 : a / b);
    let sx = ratio(p.x - anchor.x, from.x - anchor.x), sy = ratio(p.y - anchor.y, from.y - anchor.y);
    if (!e.shiftKey) sx = sy = Math.max(0.02, ((p.x - anchor.x) * (from.x - anchor.x) + (p.y - anchor.y) * (from.y - anchor.y)) / (Math.hypot(box.w, box.h) ** 2 || 1));
    return m.around(anchor.x, anchor.y, 0, sx, sy);
  }
  return {
    move(points, e) {
      const p = m.apply(back, points[points.length - 1]);
      if (!t && closeTo(layerToScreen(p), start, 3)) return; // A click, not a drag.
      t = liveTransform = transform(p, e);
      compose(rest, (c) => { if (part) m.place(c, part, m.multiply(matrix, t)); });
      drawOverlay();
    },
    end(cancelled) {
      liveTransform = null;
      if (cancelled || !t) { if (!cancelled && kind === "move" && hit !== -1) selected = [hit]; return refresh(); }
      transformSelected(t, chosen);
    },
  };
}
function transformSelected(t, chosen = selected.slice()) {
  commit(m.setItems(project, drawingId(), itemsHere().map((it, i) => (chosen.includes(i) ? m.transformItem(it, t) : it))));
  select(chosen);
}
const withSelection = (fn) => () => { if (selected.length) edit(fn); };
function flip(sx, sy) {
  const b = m.itemBounds(selectedItems());
  transformSelected(m.around(Math.round(b.x + b.w / 2), Math.round(b.y + b.h / 2), 0, sx, sy));
}
function copy() { if (selected.length) { clipboard = selectedItems(); showSelectionButtons(); warn("Copied"); } }
function paste() {
  if (!clipboard.length) return;
  edit(() => {
    const known = (it) => it.type === "image" || project.palette.some((s) => s.id === it.swatchId);
    let next = project;
    for (const it of clipboard) next = m.addItem(next, layerId, frame, known(it) ? it : { ...it, swatchId });
    commit(next);
    setTool("select");
    const count = itemsHere().length;
    select(clipboard.map((_, i) => count - clipboard.length + i));
  });
}
const removeSelected = withSelection(() => commit(m.setItems(project, drawingId(), itemsHere().filter((_, i) => !selected.includes(i)))));
$("copy").addEventListener("click", copy);
$("paste").addEventListener("click", paste);
$("flipX").addEventListener("click", withSelection(() => flip(-1, 1)));
$("flipY").addEventListener("click", withSelection(() => flip(1, -1)));
$("deleteSelection").addEventListener("click", removeSelected);
$("recolor").addEventListener("click", withSelection(() => {
  const chosen = selected.slice();
  commit(m.setItems(project, drawingId(), itemsHere().map((it, i) => (chosen.includes(i) && it.type !== "image" ? { ...it, swatchId } : it))));
  select(chosen);
}));

// ---------- moving whole layers and the camera ----------
const animate = () => $("animate").checked;
function startRig(p) {
  const change = preview(), id = layerId, g = rigShape(), screen = toScreen(p), l = layer();
  const read = (n) => m.readValue(l, n, frame), pivot = toStage0(g.pivot);
  const parent = l.parent && m.getLayer(project, l.parent), cam = m.cameraMatrix(project, l, frame);
  const outside = parent ? m.multiply(cam, m.worldMatrix(project, parent, frame)) : cam; // Everything that moves this layer from outside.
  const back = m.invert([outside[0], outside[1], outside[2], outside[3], 0, 0]);
  const set = (values) => change.show(m.setValues(change.original, id, frame, values, animate()));
  const last = (points) => points[points.length - 1];
  let move;
  const path = motionPath(), key = path && path.keys.find((k) => k.frame !== frame && closeTo(screen, k, 8));
  if (key) {
    // Drags one pose of the movement without leaving this frame.
    const f = key.frame, up = parent ? m.multiply(cam, m.worldMatrix(project, parent, f)) : cam, inside = m.invert([up[0], up[1], up[2], up[3], 0, 0]), x = m.readValue(l, "x", f), y = m.readValue(l, "y", f);
    move = (q) => { const d = m.apply(inside, { x: q.x - p.x, y: q.y - p.y }); change.show(m.setValues(change.original, id, f, { x: x + d.x, y: y + d.y }, true)); };
  } else if (closeTo(screen, g.turn)) {
    move = (q, e) => {
      let turn = ((Math.atan2(q.y - pivot.y, q.x - pivot.x) - Math.atan2(p.y - pivot.y, p.x - pivot.x)) * 180) / Math.PI;
      turn = ((turn + 540) % 360) - 180;
      if (outside[0] * outside[3] - outside[1] * outside[2] < 0) turn = -turn;
      const value = read("rotation") + turn;
      set({ rotation: e.shiftKey ? Math.round(value / 15) * 15 : value });
    };
  } else if (closeTo(screen, g.size)) {
    const k0 = Math.hypot(p.x - pivot.x, p.y - pivot.y) || 1;
    move = (q) => { const k = Math.max(0.02, Math.hypot(q.x - pivot.x, q.y - pivot.y) / k0); set({ scaleX: read("scaleX") * k, scaleY: read("scaleY") * k }); };
  } else if (closeTo(screen, g.pivot)) {
    const inside = m.invert(layerMatrix());
    move = (q) => change.show(m.movePivot(change.original, id, frame, m.apply(inside, { x: q.x, y: q.y })));
  } else if (settings.armMode && m.canReach(project, l)) {
    const out = m.invert(cam), grab = m.apply(out, pivot), from = m.apply(out, p);
    move = (q) => { const to = m.apply(out, { x: q.x, y: q.y }); change.show(m.reach(change.original, id, frame, { x: grab.x + to.x - from.x, y: grab.y + to.y - from.y }, animate())); };
  } else {
    move = (q) => { const d = m.apply(back, { x: q.x - p.x, y: q.y - p.y }); set({ x: read("x") + d.x, y: read("y") + d.y }); };
  }
  return { move: (points, e) => move(last(points), e), end: (cancelled) => change.finish(cancelled) };
}
function toStage0(screen) { const p = turned(screen, -view.turn); return { x: mirrored((p.x - left) / shownScale), y: (p.y - top) / shownScale }; }
function startCamera(p) {
  const change = preview(), read = (n) => m.readValue(change.original.camera, n, frame); // Always from where the drag began.
  const still = m.cameraMatrix(project, { z: 0 }, frame), back = m.invert([still[0], still[1], still[2], still[3], 0, 0]);
  return {
    move(points) {
      const q = points[points.length - 1], d = m.apply(back, { x: q.x - p.x, y: q.y - p.y });
      change.show(m.setValues(change.original, "camera", frame, { x: read("x") - d.x, y: read("y") - d.y }, animate()));
    },
    end: (cancelled) => change.finish(cancelled),
  };
}

// ---------- tools and settings ----------
function setTool(name) {
  if (gesture) return;
  tool = name;
  wrap.dataset.tool = name;
  if (name !== "select") selected = [];
  if (name === "zoom") wrap.style.cursor = "zoom-in"; else wrap.style.cursor = "";
  for (const b of document.querySelectorAll("button[data-tool]")) b.classList.toggle("active", b.dataset.tool === name);
  $("toolName").textContent = TOOL_NAMES[name];
  for (const el of document.querySelectorAll("[data-for]")) el.hidden = !el.dataset.for.split(" ").includes(name);
  if (name === "move" && sideTab !== "motion") { sideTab = "motion"; showTabs(); }
  showSelectionButtons();
  drawOverlay();
}
for (const b of document.querySelectorAll("button[data-tool]")) b.addEventListener("click", () => setTool(b.dataset.tool));
for (const id of ["size", "smooth", "gap"]) {
  const update = () => { $(id + "Out").value = $(id).value; };
  $(id).addEventListener("input", update);
  update();
}
$("size").addEventListener("input", drawBrushPreview);
$("volume").addEventListener("input", (e) => m.setVolume(Number(e.target.value) / 100));
$("projectName").addEventListener("change", (e) => { if (ready()) commit({ ...project, name: e.target.value.trim() || "Untitled animation" }); });
$("narrower").addEventListener("click", () => timeline.zoom(0.75));
$("wider").addEventListener("click", () => timeline.zoom(1.34));
$("onion").addEventListener("input", () => { if (ready()) drawStage(); });

$("swatchColor").addEventListener("change", (e) => { if (ready()) commit(m.updateSwatch(project, swatchId, { color: e.target.value })); });
$("swatchName").addEventListener("change", (e) => { if (ready()) commit(m.updateSwatch(project, swatchId, { name: e.target.value.trim() || "Color" })); });
$("addSwatch").addEventListener("click", () => {
  if (!ready()) return;
  const r = m.addSwatch(project, "Color " + (project.palette.length + 1), m.colorOf(project, swatchId));
  swatchId = r.swatchId;
  commit(r.project);
});
$("deleteSwatch").addEventListener("click", () => {
  if (!ready()) return;
  const used = Object.values(project.drawings).some((d) => d.items.some((it) => it.swatchId === swatchId));
  if (used && !confirm("This color is used in your drawings. Those parts will turn bright pink. Delete it?")) return;
  commit(m.deleteSwatch(project, swatchId));
});

// ---------- layers ----------
$("addLayer").addEventListener("click", () => {
  if (!ready()) return;
  const r = m.addLayer(project, layerId);
  cameraPicked = false;
  commit(r.project, { layerId: r.layerId });
});
$("deleteLayer").addEventListener("click", () => edit(() => commit(m.deleteLayer(project, layerId))));
$("layerUp").addEventListener("click", () => { if (ready()) commit(m.moveLayer(project, layerId, 1)); });
$("layerDown").addEventListener("click", () => { if (ready()) commit(m.moveLayer(project, layerId, -1)); });
const setLayer = (changes) => { if (ready()) commit(m.updateLayer(project, layerId, changes)); };
$("layerName").addEventListener("change", (e) => setLayer({ name: e.target.value.trim() || "Layer" }));
$("parent").addEventListener("change", (e) => { if (ready()) commit(m.setParent(project, layerId, e.target.value)); });
$("distance").addEventListener("change", (e) => setLayer({ z: Math.min(9000, Math.max(-900, Number(e.target.value) || 0)) }));
$("keepSize").addEventListener("click", () => { if (canMove()) commit(m.keepSize(project, layerId)); });

// Particles: the switch turns them on with the default settings; the boxes change them.
$("pOn").addEventListener("change", (e) => { if (ready()) commit(m.setEmitter(project, layerId, e.target.checked ? {} : null)); });
const emitterBox = (id, read) => $(id).addEventListener("change", (e) => {
  if (ready() && layer().emitter) commit(m.setEmitter(project, layerId, read(Number(e.target.value))));
  else refresh();
});
emitterBox("pRate", (v) => ({ perFrame: v }));
emitterBox("pLife", (v) => ({ life: v }));
emitterBox("pSpeed", (v) => ({ speed: v }));
emitterBox("pSpread", (v) => ({ spread: (v * Math.PI) / 180 }));
emitterBox("pAngle", (v) => ({ angle: (v * Math.PI) / 180 }));
emitterBox("pGravity", (v) => ({ gravity: v }));
$("blend").addEventListener("change", (e) => setLayer({ blend: e.target.value }));
$("masked").addEventListener("change", (e) => setLayer({ masked: e.target.checked }));

// ---------- pictures and sound ----------
const readFile = (file) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(r.error);
  r.readAsDataURL(file);
});
function chooseFile(button, input, megabytes, use) {
  $(button).addEventListener("click", () => { if (ready()) $(input).click(); });
  $(input).addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file || !ready()) return;
    if (file.size > megabytes * 1e6) return alert(`This file is too big. The limit is ${megabytes} MB.`);
    if (playing) stop();
    busy = true;
    let done = null;
    try { done = await use(file); } catch { alert("This file could not be opened. Try a different format."); }
    busy = false;
    if (done) done();
  });
}
chooseFile("addPicture", "pictureFile", 20, async (file) => {
  const data = await readFile(file), img = new Image();
  img.src = data;
  await img.decode();
  const w = img.naturalWidth, h = img.naturalHeight, s = Math.min(1, project.width / w, project.height / h);
  const item = { type: "image", data, w, h, matrix: [s, 0, 0, s, (project.width - w * s) / 2, (project.height - h * s) / 2] };
  return () => edit(() => {
    cameraPicked = false;
    commit(m.addItem(project, layerId, frame, item));
    setTool("select");
    select([itemsHere().length - 1]);
  });
});
chooseFile("addSound", "soundFile", 30, async (file) => {
  const data = await readFile(file), buffer = await m.decode(data);
  return () => {
    let next = { ...project, audio: { name: file.name, data } };
    const needed = Math.min(5000, Math.ceil(buffer.duration * project.fps));
    if (needed > project.frameCount && confirm(`This sound is ${buffer.duration.toFixed(1)} seconds long. Make the scene long enough for all of it?`)) next = m.setFrameCount(next, needed);
    sound = { data, buffer, wave: null, fps: 0 };
    commit(next);
  };
});
function syncSound() {
  const data = project.audio ? project.audio.data : null;
  if (sound.data !== data) {
    m.stopSound();
    sound = { data, buffer: null, wave: null, fps: 0 };
    if (data) m.decode(data).then((buffer) => { if (sound.data === data) { sound.buffer = buffer; syncSound(); timeline.draw(); } }).catch(() => warn("The sound could not be played"));
  }
  if (sound.buffer && sound.fps !== project.fps) { sound.fps = project.fps; sound.wave = m.measure(sound.buffer, project.fps); }
}

// ---------- drawings and frames ----------
const actions = {
  newDrawing: () => edit(() => { const r = m.newDrawing(project, layerId, frame); commit(r.project, { frame: r.frame }); }),
  duplicate: () => edit(() => {
    if (!drawingId()) return;
    // The copy goes after the whole hold, so the original keeps its timing.
    const l = layer(), i = m.exposureIndexAt(l, frame);
    const held = m.exposureEnd(project, l, i) - 1 > l.exposures[i].start && l.exposures[i].start === frame;
    if (held) return copyAfterHold(l, i);
    const r = m.newDrawing(project, layerId, frame, { copy: true });
    commit(r.project, { frame: r.frame });
  }),
  blank: () => edit(() => commit(m.setBlank(project, layerId, frame))),
  deleteDrawing: () => edit(() => commit(m.deleteDrawing(project, layerId, frame))),
  holdMore: () => edit(() => commit(m.changeHold(project, layerId, frame, 1))),
  holdLess: () => edit(() => commit(m.changeHold(project, layerId, frame, -1))),
  setHold: () => setHold(Number($("holdCount").value)),
  undo, redo,
  prev: () => goTo(frame - 1),
  next: () => goTo(frame + 1),
  play: () => (playing ? stop() : play()),
  toStart: () => goTo(0),
  loop: () => {
    loop = !loop;
    $("loop").classList.toggle("on", loop);
    $("loop").ariaPressed = String(loop);
  },
};
function setHold(count) {
  edit(() => {
    const starts = chosenHere();
    if (!starts.length) return warn("Go to a drawing first, or pick several in the timeline with Shift");
    if (!(count >= 1)) return warn("Type how many frames, such as 8");
    const next = m.setHold(project, layerId, starts, count);
    if (next === project) return warn(starts.length > 1 ? "Those drawings already hold that long" : "This drawing already holds that long, or the scene would be too long");
    const at = m.exposureIndexAt(layer(), frame), many = starts.length;
    commit(next);
    frame = layer().exposures[Math.max(0, Math.min(at, layer().exposures.length - 1))].start; // Stay on the same drawing.
    chosen = many > 1 ? layer().exposures.filter((e) => e.drawingId).map((e) => e.start).filter((s, k, all) => { const i = layer().exposures.findIndex((e) => e.start === s); return m.exposureEnd(project, layer(), i) - s === Math.round(count) && all.length; }) : [];
    refresh();
    warn(`Held for ${Math.round(count)} frames${many > 1 ? ", " + many + " drawings" : ""}`);
  });
}
function copyAfterHold(l, i) {
  const end = m.exposureEnd(project, l, i);
  const longer = m.changeHold(project, layerId, frame, 1); // Makes room for the copy.
  const r = m.newDrawing(longer, layerId, end, { copy: true });
  commit(r.project, { frame: r.frame });
}
for (const [id, fn] of Object.entries(actions)) $(id).addEventListener("click", () => fn());

function goTo(f) {
  if (!ready()) return;
  if (playing) stop();
  frame = (f + project.frameCount) % project.frameCount;
  selected = [];
  refresh();
}
$("fps").addEventListener("change", (e) => {
  if (ready()) commit({ ...project, fps: Math.min(60, Math.max(1, Math.round(Number(e.target.value)) || 12)) });
  refresh();
});
$("frameCount").addEventListener("change", (e) => {
  const next = m.setFrameCount(project, Number(e.target.value));
  if (ready() && next.frameCount !== project.frameCount) commit(next);
  refresh();
});

// ---------- playback ----------
let playTimer = 0;
async function play() {
  if (!ready() || playing) return;
  playing = true;
  if (!loop && frame === project.frameCount - 1) frame = 0; // Play again from the start.
  selected = [];
  refresh();
  if (sound.buffer) await m.startAudio().catch(() => {});
  if (!playing) return;
  // Worked out from the clock, so speed is the same on every screen. With sound, the picture follows the sound.
  const heard = speed === 1 ? sound.buffer : null, clock = heard ? m.soundClock : () => (performance.now() / 1000) * speed; // Slowed down, it plays without sound.
  const length = project.frameCount / project.fps;
  let begin = clock() - frame / project.fps, shown = -1;
  if (heard) m.playSound(heard, frame / project.fps, length - frame / project.fps);
  const tick = () => {
    if (!playing) return;
    let t = Math.max(0, clock() - begin);
    if (t >= length && !loop) { frame = project.frameCount - 1; return stop(); }
    if (t >= length) {
      begin += Math.floor(t / length) * length;
      t = Math.max(0, clock() - begin);
      if (heard) m.playSound(heard, t, length - t);
    }
    frame = m.frameAtTime(t, project.fps, project.frameCount);
    if (step > 1) frame -= frame % step;
    if (frame !== shown) { shown = frame; drawStage(); showStatus(); m.showWatch(); if (!watching) { timeline.reveal(); timeline.draw(); } }
    playTimer = requestAnimationFrame(tick);
  };
  playTimer = requestAnimationFrame(tick);
}
function stop() {
  playing = false;
  cancelAnimationFrame(playTimer);
  m.stopSound();
  refresh();
}

// ---------- keyboard ----------
window.addEventListener("keydown", (e) => {
  const menu = e.key === "Escape" && document.querySelector(".menu:popover-open");
  if (menu) { e.preventDefault(); return menu.hidePopover(); }
  if (document.querySelector("dialog[open]")) return; // Letters go to the settings box, not the tools.
  if (!loaded) return; // Still locked.
  const key = e.key.toLowerCase(), typing = e.target.matches('input[type="text"], input[type="number"], select');
  if (e.ctrlKey || e.metaKey) {
    const combos = {
      s: saveProject, z: () => (e.shiftKey ? redo() : undo()), y: redo, c: copy, v: paste,
      x: () => { if (selected.length) { copy(); removeSelected(); } },
      a: () => { if (ready() && !cameraPicked) { setTool("select"); select(itemsHere().map((_, i) => i)); } },
    };
    if (Object.hasOwn(combos, key) && (!typing || key === "s")) { e.preventDefault(); combos[key](); }
    return;
  }
  if (key === "enter" && e.target.form) return; // The form adds the note.
  if (typing && (key === "enter" || key === "escape")) return e.target.blur(); // Saves the box and gives the keys back.
  if (typing || e.altKey) return;
  if (watching) return m.watchKey(key, e);
  if (key.startsWith("arrow")) {
    if (e.target.matches('input[type="range"]')) return;
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1, [dx, dy] = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (selected.length) edit(() => transformSelected([1, 0, 0, 1, dx * step, dy * step]));
    else if (dx) goTo(frame + dx);
    return;
  }
  const keys = {
    q: () => setTool("lasso"), z: () => setTool("zoom"), p: () => $("pencilTool").click(), ">": () => m.turnView(15), "<": () => m.turnView(-15),
    "[": () => m.jumpMark(-1), "]": () => m.jumpMark(1), i: () => setTool("pick"), x: () => setView("flip"), k: () => setView("shadow"), f: () => m.watch(), t: () => m.toggleSheet(),
    v: () => setTool("select"), m: () => setTool("move"), b: () => setTool("brush"), e: () => setTool("eraser"), g: () => setTool("fill"),
    l: () => setTool("line"), r: () => setTool("rect"), c: () => setTool("ellipse"), h: () => setTool("hand"),
    " ": actions.play, ",": actions.prev, ".": actions.next, n: actions.newDrawing, d: actions.duplicate,
    "+": actions.holdMore, "=": actions.holdMore, "-": actions.holdLess, 0: resetView,
    home: actions.toStart, delete: removeSelected, backspace: removeSelected, escape: () => { if (ready()) select([]); },
    a: () => { $("animate").checked = !$("animate").checked; },
    o: () => { $("onion").checked = !$("onion").checked; if (ready()) drawStage(); },
  };
  if (Object.hasOwn(keys, key)) { e.preventDefault(); keys[key](); }
});
m.turnView = (by) => { if (ready()) { view.turn = by ? (view.turn + by + 540) % 360 - 180 : 0; placeStage(); } };
m.edits = { undo, redo, cut: () => { if (selected.length) { copy(); removeSelected(); } }, copy, paste, all: () => { if (ready() && !cameraPicked) { setTool("select"); select(itemsHere().map((_, i) => i)); } } };
// Buttons give the keyboard back after a mouse click, so Space always plays.
document.addEventListener("click", (e) => { if (e.detail && e.target.closest("button")) document.activeElement.blur(); });

function setView(what) {
  if (!ready()) return;
  if (what === "flip") { view.flip = !view.flip; placeStage(); }
  else { shadow = !shadow; drawStage(); }
  $("flipView").classList.toggle("on", view.flip); $("shadowView").classList.toggle("on", shadow);
  $("flipView").ariaPressed = view.flip; $("shadowView").ariaPressed = shadow;
}
$("flipView").addEventListener("click", () => setView("flip"));
$("shadowView").addEventListener("click", () => setView("shadow"));

// ---------- saving ----------
function download(name, blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function saveProject() {
  if (ready()) download(fileName() + ".bonewire", new Blob([m.serialize(project)], { type: "application/json" }));
}
function replaceProject(next) {
  if (playing) stop();
  history.clear();
  cameraPicked = false; chosen = []; shadow = false; $("nudge").hidden = true;
  lastVersion = Date.now();
  resetView();
  show({ project: next, frame: 0, layerId: next.layers[next.layers.length - 1].id });
}
$("save").addEventListener("click", saveProject);
$("open").addEventListener("click", () => { if (ready()) $("openFile").click(); });
$("openFile").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  openText(await file.text());
});
async function openText(text) {
  try {
    const next = m.deserialize(text);
    await keepCurrent();
    replaceProject({ ...next, id: m.newId() }); // Its own place in the library, next to any earlier copy.
  } catch (err) { m.ask("This file could not be opened", String(err.message), [["OK", 1, true]]); }
}
const files = globalThis.bonewireFiles; // Only in the Windows program: files that were double-clicked.
if (files) files.onOpen((file) => {
  if (!loaded || !ready()) return warn("Finish what you are doing, then open the file again");
  for (const d of document.querySelectorAll("dialog[open]")) d.close();
  openText(file.text);
});
const hasArt = () => Object.keys(project.drawings).length > 0 || project.audio !== null;
// Makes sure the open animation is in the library before another one takes its place.
async function keepCurrent() {
  if (!loaded || !hasArt()) return;
  await autosave();
}
$("newProject").addEventListener("click", () => { if (ready()) { if (playing) stop(); m.newAnimation(); } });

// Autosave keeps every animation in the library, and an older version every few minutes.
let saveTimer = 0, loaded = false, leaving = false, lastVersion = Date.now();
function autosave() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  const now = project;
  try { localStorage.setItem("bonewire-last", now.id); } catch { /* The start screen still lists it. */ }
  const done = m.library.saveProject(now).then(() => { $("saved").textContent = "Autosaved"; });
  done.catch(() => warn("Autosave failed. Use Save to keep your work.", 8000));
  if (hasArt() && Date.now() - lastVersion > 5 * 60000) { lastVersion = Date.now(); m.library.takeSnapshot(now, "Autosaved version", true).catch(() => {}); }
  return done;
}
function scheduleAutosave() {
  if (!loaded || leaving) return;
  if (!settings.autosave) { $("saved").textContent = "Autosave is off"; return; }
  $("saved").textContent = "Saving…";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(autosave, 500);
}
document.addEventListener("visibilitychange", () => { if (document.hidden && saveTimer) autosave(); });
window.addEventListener("beforeunload", (e) => { if (saveTimer && !leaving) { autosave(); e.preventDefault(); } });

// ---------- export ----------
const fileName = () => (project.name || "animation").replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "animation";
for (const button of document.querySelectorAll("[data-export]")) button.addEventListener("click", async () => {
  const kind = button.dataset.export;
  if (!kind || !ready()) return;
  if (playing) stop();
  busy = true;
  const progress = (f, total) => { $("status").textContent = `Exporting frame ${f + 1} of ${total}`; };
  try {
    const clear = $("exportClear").checked;
    if (kind === "png") download(`${fileName()} ${String(frame + 1).padStart(4, "0")}.png`, await m.framePng(project, frame, clear));
    else if (kind === "sequence") download(fileName() + " frames.zip", await m.sequenceZip(project, progress, clear));
    else if (kind === "gif") download(fileName() + ".gif", await m.gifFile(project, 640, progress));
    else {
      const voice = project.audio ? sound.buffer || (await m.decode(project.audio.data)) : null;
      download(fileName() + "." + kind, await m.videoFile(project, kind, voice, progress));
    }
  m.playEffect("done");
  } catch (err) { alert("Export failed. " + err.message); }
  busy = false;
  refresh();
});

// Menus close once something in them has been chosen.
for (const menu of document.querySelectorAll("#app .menu")) {
  menu.addEventListener("click", (e) => { if (e.target.closest("button")) menu.hidePopover(); });
}

// ---------- frame pictures ----------
// A row of small pictures, one per frame, above the timeline. Pictures are kept
// until the project changes, so moving around costs nothing.
const STRIP_MAX = 120;
const strip = { project: null, width: 0, pictures: [], old: new Set(), timer: 0 };
const stripScratch = document.createElement("canvas"), stripCtx = stripScratch.getContext("2d");
function drawStrip() {
  const easy = settings.workspace === "beginner", shows = settings.showStrip || easy; // Beginners work with the pictures.
  $("stripWrap").hidden = !shows;
  if (!shows) return;
  const w = easy ? Math.max(130, settings.stripWidth) : settings.stripWidth, h = Math.max(1, Math.round((w * project.height) / project.width)), count = Math.min(project.frameCount, STRIP_MAX);
  if (strip.pictures.length !== count) {
    strip.pictures = Array.from({ length: count }, (_, f) => strip.pictures[f] || Object.assign(document.createElement("canvas"), { title: `Frame ${f + 1}` }));
    strip.pictures.forEach((c, f) => { c.dataset.frame = f; });
    $("strip").replaceChildren(...strip.pictures);
  }
  if (strip.project !== project || strip.width !== w) {
    strip.project = project; strip.width = w;
    strip.old = new Set([frame, ...strip.pictures.keys()].filter((f) => f < count)); // The current frame first.
  }
  strip.pictures.forEach((c, f) => {
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    if (c.classList.contains("current") !== (f === frame)) {
      c.classList.toggle("current", f === frame);
      if (f === frame) $("strip").scrollLeft = c.offsetLeft - $("strip").offsetLeft - ($("strip").clientWidth - w) / 2;
    }
  });
  if (strip.old.size && !strip.timer) strip.timer = setTimeout(fillStrip, 60);
}
// Draws for a few milliseconds, then lets the app breathe, so drawing never waits for this.
function fillStrip() {
  strip.timer = 0;
  const from = performance.now();
  if (ready() && !playing) {
    if (stripScratch.width !== project.width || stripScratch.height !== project.height) { stripScratch.width = project.width; stripScratch.height = project.height; }
    for (const f of strip.old) {
      strip.old.delete(f);
      const c = strip.pictures[f];
      if (!c) continue;
      m.renderFrame(stripCtx, project, f, "#ffffff");
      c.getContext("2d").drawImage(stripScratch, 0, 0, c.width, c.height);
      if (performance.now() - from > 8) break;
    }
  }
  if (strip.old.size) strip.timer = setTimeout(fillStrip, 30);
}
$("strip").addEventListener("click", (e) => {
  const c = e.target.closest("canvas[data-frame]");
  if (c && ready()) goTo(Number(c.dataset.frame));
});

// ---------- settings window ----------
function showSettings() {
  for (const el of document.querySelectorAll("#settings [data-key]")) {
    const v = settings[el.dataset.key];
    if (el.type === "checkbox") el.checked = !!v; else el.value = v;
  }
}
// Some settings act at once; the rest are read when Bonewire opens or saves.
function applySetting(key) {
  if (key === "showStrip" || key === "stripWidth") drawStrip();
  if (key === "brushSize" || key === "gap" || key === "smooth") {
    const id = key === "brushSize" ? "size" : key;
    $(id).value = settings[key];
    $(id).dispatchEvent(new Event("input"));
  }
  if (key === "undoSteps") history.limit = settings.undoSteps;
  if (key.startsWith("onion") && key !== "onionDefault") { drawStage(); m.showOnion(); }
  if (key === "theme" || key === "themeOnion" || key === "safe" || key === "accent" || key === "surround" || key === "textSize" || key === "corners" || key.startsWith("shadow") || key === "workspace") { m.applyLook(); timeline.draw(); }
  if (key === "sounds") m.playEffect("add");
  if (key === "showPath") drawOverlay();
}
function changeSetting(key, value) {
  const lim = SETTING_LIMITS[key];
  settings[key] = lim ? Math.min(lim[1], Math.max(lim[0], Math.round(value))) : value;
  try { localStorage.setItem("bonewire-settings", JSON.stringify(settings)); } catch { /* Settings last until this session ends. */ }
  applySetting(key);
  showSettings();
}
for (const el of document.querySelectorAll("#settings [data-key]")) {
  el.addEventListener("change", () => {
    const v = el.type === "checkbox" ? el.checked : el.dataset.text !== undefined ? el.value : Number(el.value);
    if (typeof v === "number" && !Number.isFinite(v)) return showSettings();
    changeSetting(el.dataset.key, v);
  });
}
$("settingsTabs").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  for (const btn of $("settingsTabs").children) btn.classList.toggle("active", btn === b);
  for (const sec of document.querySelectorAll("#settings [data-spanel]")) sec.hidden = sec.dataset.spanel !== b.dataset.stab;
});
$("openSettings").addEventListener("click", () => m.openSettings("general"));
$("settingsClose").addEventListener("click", () => $("settings").close());
$("introAgain").addEventListener("click", () => { $("settings").close(); if (playing) stop(); m.playIntro({ again: true }); });
$("settingsReset").addEventListener("click", () => {
  for (const k of Object.keys(SETTING_DEFAULTS)) settings[k] = SETTING_DEFAULTS[k];
  m.applyLook();
  try { localStorage.removeItem("bonewire-settings"); } catch { /* Nothing saved to remove. */ }
  for (const k of Object.keys(SETTING_DEFAULTS)) applySetting(k);
  showSettings();
});
function applyStartSettings() {
  for (const k of ["brushSize", "gap", "smooth"]) applySetting(k);
  $("onion").checked = settings.onionDefault;
  $("animate").checked = settings.animateDefault;
}
applyStartSettings();

// ---------- drawing on an iPad ----------
// What the iPad needs to show: the current frame and the choices around it.
const ipadCanvas = document.createElement("canvas");
function ipadView() {
  const k = Math.min(1, 2048 / Math.max(project.width, project.height)), c = ipadCanvas.getContext("2d");
  ipadCanvas.width = Math.round(project.width * k); ipadCanvas.height = Math.round(project.height * k);
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, ipadCanvas.width, ipadCanvas.height);
  c.drawImage(stage, 0, 0, ipadCanvas.width, ipadCanvas.height);
  const l = layer();
  return {
    canvas: ipadCanvas,
    details: {
      width: project.width, height: project.height, frame, frameCount: project.frameCount, layerId, drawingId: drawingId(),
      locked: l.locked, hidden: !l.visible, scale: m.scaleOf(layerMatrix()), palette: project.palette, swatchId,
      size: Number($("size").value), smooth: Number($("smooth").value), brush: brush === "pencil" ? "pencil" : "ink", onion: $("onion").checked,
    },
  };
}
const IPAD_COMMANDS = {
  undo, redo, prev: () => goTo(frame - 1), next: () => goTo(frame + 1), newDrawing: () => actions.newDrawing(),
  onion: () => { $("onion").checked = !$("onion").checked; refresh(); },
};
// Adds one thing from the iPad. Everything it sends is checked, because it comes from outside.
function ipadApply(item) {
  if (!ready()) return null;
  const no = (reason) => ({ ok: false, reason }), num = Number.isFinite;
  if (playing) stop();
  if (item.type === "command") {
    if (!Object.hasOwn(IPAD_COMMANDS, item.name)) return no("Unknown button");
    if (item.name === "newDrawing" && layer().locked) return no("This layer is locked");
    IPAD_COMMANDS[item.name]();
    return { ok: true };
  }
  const good = ["stroke", "erase", "fill"].includes(item.type) && Array.isArray(item.points) && item.points.length > 0 && item.points.length <= 20001
    && item.points.every((p) => p && num(p.x) && num(p.y) && num(p.pressure) && Math.abs(p.x) < 1e5 && Math.abs(p.y) < 1e5);
  if (!good) return no("That line could not be read");
  const l = m.getLayer(project, item.layerId);
  if (!l) return no("That layer was deleted on the computer");
  if (l.locked) return no("This layer is locked");
  if (!l.visible) return no("This layer is hidden");
  // The line belongs to the drawing it was made on, even if frames moved or changed since.
  let at = Number.isInteger(item.frame) && item.frame >= 0 && item.frame < project.frameCount ? item.frame : -1;
  if (item.drawingId && (at === -1 || m.drawingAt(l, at) !== item.drawingId)) at = (l.exposures.find((e) => e.drawingId === item.drawingId) || { start: -1 }).start;
  if (at === -1) return no("That drawing was deleted on the computer");

  const was = { frame, layerId }, away = at !== frame || l.id !== layerId;
  frame = at; layerId = l.id;
  const back = m.invert(layerMatrix());
  const points = item.points.map((p) => ({ ...m.apply(back, p), pressure: Math.min(1, Math.max(0, p.pressure)) }));
  const color = project.palette.some((s) => s.id === item.swatchId) ? item.swatchId : swatchId;
  const size = Math.min(80, Math.max(1, num(item.size) ? item.size : 6));
  if (item.type === "stroke") {
    const stroke = { type: "stroke", swatchId: color, size, points, ...(item.brush === "pencil" && { brush: "pencil", seed: num(item.seed) ? Math.floor(item.seed) : 1 }) };
    round(stroke);
    commit(m.addItem(project, layerId, frame, stroke));
  } else if (item.type === "erase") {
    const g = startErase(points[0], size);
    g.move(points.slice(1));
    g.end(false);
  } else fillAt(points[0], color);
  if (away) { ({ frame, layerId } = was); fixSelection(); refresh(); } // Stay where the user was looking.
  return { ok: true };
}
const ipad = m.createIpad({
  getView: ipadView, apply: ipadApply,
  askAtStart: () => settings.askIpad, setAskAtStart: (yes) => changeSetting("askIpad", yes),
});

// ---------- tokens ----------
const tokens = m.createTokenScreens({
  back: () => m.openSettings("tokens"),
});
m.openSettings = (tab) => { showSettings(); tokens.refresh(); $("settingsTabs").querySelector(`[data-stab="${tab}"]`).click(); if (!$("settings").open) $("settings").showModal(); };

// ---------- start ----------
// What the other files may use. They never reach into the project any other way.
m.app = {
  get project() { return project; }, get frame() { return frame; }, get layerId() { return layerId; }, get swatchId() { return swatchId; }, get tool() { return tool; },
  get playing() { return playing; }, get brush() { return { kind: brush, tip, size: Number($("size").value) }; }, get sound() { return sound; }, get cameraPicked() { return cameraPicked; }, get loop() { return loop; },
  settings, layer, drawingId, ready, edit, commit, refresh, warn, goTo, pick, setTool, play, stop, actions, history, replaceProject, keepCurrent, autosave, download, fileName, hasArt, changeSetting, sampleLine,
  useBrush, showPresets, brushParts, drawStage, placeStage, select, readFile, chooseFile, timeline,
  onRefresh: (fn) => hooks.push(fn), pickPreset(name) { const p = presets.find((x) => x[0] === name); if (p) useBrush(p[1], p[2], p[3]); }, brushName: () => brush, view,
  openText, leave() { leaving = true; clearTimeout(saveTimer); saveTimer = 0; }, // Nothing is saved after this.
  setWatching(on, rate = 1) {
    if (on) beforeWatch = { ...view }; else if (beforeWatch) Object.assign(view, beforeWatch);
    if (on) Object.assign(view, { zoom: 1, x: 0, y: 0, flip: false, turn: 0 });
    watching = on; speed = rate; step = 1; placeStage(); drawStage();
  },
  setSpeed(rate) { speed = rate; }, setStep(n) { step = n; },
  get mirror() { return mirror; }, set mirror(kind) { mirror = kind; drawOverlay(); },
  get movingGuides() { return movingGuides; }, set movingGuides(on) { movingGuides = on; drawOverlay(); },
  get chosen() { return chosenHere(); }, get selected() { return selected; }, itemsHere, drawOverlay, preview, setSwatch(id) { swatchId = id; refresh(); },
  hold(on) { busy = on; },
  showTab(name) { if (["effects", "onionskin", "notes"].includes(name)) drawer = name; else sideTab = name; showTabs(); },
  closeDrawer() { drawer = null; showTabs(); },
};
async function start() {
  busy = true; // No drawing until the saved animations have been checked.
  await m.playIntro({ off: !settings.film });
  await m.showSupport();
  if (globalThis.bonewireFiles && !m.recall("bonewire-site", false)) { m.store("bonewire-site", true); globalThis.bonewireFiles.site(); } // Once, the first time.
  await m.unlock();
  m.applyLook(); showPresets(); m.showOnion();
  refresh();
  let first = false;
  try {
    const moved = await m.library.adoptOld().catch(() => null), old = moved ? null : localStorage.getItem("bonewire-autosave"); // From earlier versions.
    let last = moved;
    if (!last && old) { last = m.deserialize(old); await m.library.saveProject(last); localStorage.removeItem("bonewire-autosave"); }
    if (!last) { const id = localStorage.getItem("bonewire-last"); last = id ? await m.library.loadProject(id).catch(() => null) : null; }
    if (!last) { const all = await m.library.cards(); last = all.length ? await m.library.loadProject(all[0].id).catch(() => null) : null; }
    if (last) project = last; else first = true;
    layerId = project.layers[project.layers.length - 1].id;
    fixSelection();
  } catch { warn("Your last animation could not be opened. Look in My animations.", 8000); }
  setTool("brush");
  loaded = true;
  busy = false;
  refresh();
  const given = files && (await files.given());
  if (given) await openText(given.text); else await m.welcome(first);
  ipad.start();
}
start();
// For tests and for looking around in the browser console.
m.debug = () => ({ project, frame, layerId, selected, chosen, view, playing, busy, tool, saving: saveTimer !== 0 });
})();
