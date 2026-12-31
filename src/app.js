// Connects the screen to the project: tools, buttons, playback, saving and export.
(function () {
const m = globalThis.Bonewire;
const $ = (id) => document.getElementById(id);
const stage = $("stage"), ctx = stage.getContext("2d");

let project = m.createProject();
let frame = 0, layerId = project.layers[0].id, swatchId = project.palette[0].id;
let tool = "brush", playing = false, busy = false;
let gesture = null; // The line or erase in progress.
const history = new m.History();
const layer = () => m.getLayer(project, layerId);

const timeline = m.createTimeline({
  scroll: $("gridScroll"), space: $("gridSpace"), canvas: $("grid"), layerList: $("layerList"),
  get: () => ({ project, frame, layerId }),
  onSelect(f, id) {
    if (busy || gesture) return;
    if (playing) stop();
    frame = f;
    if (id) layerId = id;
    refresh();
  },
  onMove(id, from, to) {
    const next = m.moveExposure(project, id, from, to);
    if (next !== project) commit(next, { frame: next.layers.find((l) => l.id === id).exposures.reduce((a, e) => (e.start <= to ? e.start : a), 0) });
  },
});

// ---------- changing the project ----------
// Every change goes through commit(), so everything can be undone and is autosaved.
function commit(next, view = {}) {
  if (next === project) return;
  const before = { project, frame, layerId };
  const after = { project: next, frame, layerId, ...view };
  history.run({ do: () => show(after), undo: () => show(before) });
}
function show(state) {
  ({ project, frame, layerId } = state);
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

// ---------- showing the project ----------
function onionOn() { return $("onion").checked && !playing; }
// Paints the layers behind the current one, then the onion skin on top of them.
function drawBehind(c) {
  m.drawLayers(c, project, project.layers.slice(0, project.layers.indexOf(layer())), frame);
  if (onionOn()) m.drawOnion(c, project, layer(), frame, Number($("onionBefore").value), Number($("onionAfter").value));
}
function drawStage() {
  ctx.clearRect(0, 0, project.width, project.height);
  drawBehind(ctx);
  m.drawLayers(ctx, project, project.layers.slice(project.layers.indexOf(layer())), frame);
}

let warnTimer = 0;
function warn(text) {
  $("status").textContent = text;
  $("status").className = "warn";
  clearTimeout(warnTimer);
  warnTimer = setTimeout(showStatus, 2500);
}
function showStatus() {
  clearTimeout(warnTimer);
  $("status").className = "";
  $("status").textContent = `Frame ${frame + 1} of ${project.frameCount} · ${(project.frameCount / project.fps).toFixed(1)} seconds`;
}

function refresh() {
  if (stage.width !== project.width || stage.height !== project.height) {
    stage.width = project.width; stage.height = project.height;
    fitStage();
  }
  drawStage();
  showLayers();
  showPalette();
  const l = layer(), shown = m.exposureIndexAt(l, frame) !== -1;
  $("undo").disabled = !history.done.length;
  $("redo").disabled = !history.undone.length;
  $("deleteLayer").disabled = project.layers.length <= 1;
  $("deleteSwatch").disabled = project.palette.length <= 1;
  for (const id of ["holdLess", "holdMore", "deleteDrawing"]) $(id).disabled = !shown;
  $("blank").disabled = $("duplicate").disabled = !m.drawingAt(l, frame);
  $("fps").value = project.fps;
  $("frameCount").value = project.frameCount;
  $("layerName").value = l.name;
  $("opacity").value = Math.round(l.opacity * 100);
  $("opacityOut").value = $("opacity").value + "%";
  $("play").textContent = playing ? "Pause" : "Play";
  showStatus();
  timeline.reveal();
  timeline.draw();
}

function showLayers() {
  $("layerList").replaceChildren(...project.layers.slice().reverse().map((l) => {
    const row = document.createElement("div");
    row.className = "layer" + (l.id === layerId ? " active" : "");
    const name = document.createElement("span");
    name.textContent = l.name;
    const toggle = (text, title, off, changes) => {
      const b = document.createElement("button");
      b.textContent = text; b.title = title; b.className = off ? "off" : "";
      b.addEventListener("click", (e) => { e.stopPropagation(); if (ready()) commit(m.updateLayer(project, l.id, changes)); });
      return b;
    };
    row.append(name,
      toggle(l.visible ? "Hide" : "Show", l.visible ? "Hide this layer" : "Show this layer", !l.visible, { visible: !l.visible }),
      toggle(l.locked ? "Unlock" : "Lock", l.locked ? "Allow changes" : "Prevent changes", l.locked, { locked: !l.locked }));
    row.addEventListener("click", () => { if (ready()) { layerId = l.id; refresh(); } });
    return row;
  }));
}

function showPalette() {
  $("palette").replaceChildren(...project.palette.map((s) => {
    const b = document.createElement("button");
    b.style.background = s.color; b.title = s.name; b.setAttribute("aria-label", s.name);
    b.className = s.id === swatchId ? "active" : "";
    b.addEventListener("click", () => { swatchId = s.id; showPalette(); });
    return b;
  }));
  const s = project.palette.find((x) => x.id === swatchId);
  $("swatchColor").value = s.color;
  $("swatchName").value = s.name;
}

function fitStage() {
  const box = $("stageWrap").getBoundingClientRect();
  const scale = Math.max(0.05, Math.min((box.width - 24) / project.width, (box.height - 24) / project.height));
  stage.style.width = project.width * scale + "px";
  stage.style.height = project.height * scale + "px";
}
new ResizeObserver(fitStage).observe($("stageWrap"));

// ---------- drawing with the mouse or pen ----------
function toCanvas(e) {
  const r = stage.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) * project.width) / r.width,
    y: ((e.clientY - r.top) * project.height) / r.height,
    pressure: e.pointerType === "pen" ? e.pressure : 1,
  };
}

stage.addEventListener("pointerdown", (e) => {
  if (e.button > 0 || !ready()) return;
  if (playing) stop();
  if (layer().locked) return warn("This layer is locked");
  if (!layer().visible) return warn("This layer is hidden");
  if (tool === "fill") return fillAt(toCanvas(e));
  stage.setPointerCapture(e.pointerId);
  gesture = tool === "eraser" ? startErase(toCanvas(e)) : startStroke(toCanvas(e));
  gesture.pointerId = e.pointerId;
});
stage.addEventListener("pointermove", (e) => {
  if (!gesture || e.pointerId !== gesture.pointerId) return; // Ignores a resting palm.
  const all = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
  gesture.move((all.length ? all : [e]).map(toCanvas));
});
for (const type of ["pointerup", "pointercancel"]) {
  stage.addEventListener(type, (e) => {
    if (!gesture || e.pointerId !== gesture.pointerId) return;
    const g = gesture;
    gesture = null;
    g.end(type === "pointercancel");
  });
}

function startStroke(first) {
  const stroke = { type: "stroke", swatchId, size: Number($("size").value), points: [first] };
  const color = m.colorOf(project, swatchId), follow = 1 - Number($("smooth").value) / 100;
  const { width: w, height: h } = project, at = project.layers.indexOf(layer()), id = m.drawingAt(layer(), frame);
  // Prepare what is behind and in front once, so drawing stays quick with many layers.
  const [behind, live, front] = [0, 0, 0].map(() => m.makeCanvas(w, h));
  const b = behind.getContext("2d"), l = live.getContext("2d");
  drawBehind(b);
  m.drawLayers(front.getContext("2d"), project, project.layers.slice(at + 1), frame);
  if (id) l.drawImage(m.drawingImage(project, id), 0, 0);
  const compose = () => {
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(behind, 0, 0);
    ctx.globalAlpha = layer().opacity;
    ctx.drawImage(live, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(front, 0, 0);
  };
  m.drawStroke(l, stroke, color);
  compose();
  let target = first;
  const add = (p) => {
    const last = stroke.points[stroke.points.length - 1];
    if (Math.hypot(p.x - last.x, p.y - last.y) < 0.4) return;
    stroke.points.push(p);
    m.drawStroke(l, stroke, color, stroke.points.length - 1);
  };
  return {
    move(points) {
      for (const p of points) {
        const last = stroke.points[stroke.points.length - 1];
        add({ x: last.x + (p.x - last.x) * follow, y: last.y + (p.y - last.y) * follow, pressure: p.pressure });
        target = p;
      }
      compose();
    },
    end(cancelled) {
      if (cancelled) return refresh();
      const last = stroke.points[stroke.points.length - 1];
      add({ ...target, pressure: target.pressure || last.pressure }); // Finish where the pen lifted.
      for (const p of stroke.points) for (const k of ["x", "y", "pressure"]) p[k] = Math.round(p[k] * 100) / 100;
      commit(m.addItem(project, layerId, frame, stroke));
    },
  };
}

// Distance from a point to a line, used to see what the eraser or bucket touches.
function touches(stroke, p, reach) {
  const pts = stroke.points, limit = reach + stroke.size / 2;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t) <= limit) return true;
  }
  return false;
}

function startErase(first) {
  const original = project, id = m.drawingAt(layer(), frame), reach = Number($("size").value) / 2;
  let last = first, moved = false;
  const setItems = (items) => { project = m.setItems(project, id, items); drawStage(); };
  const erase = (p) => {
    if (!id) return;
    const items = project.drawings[id].items;
    const keep = items.filter((it) => it.type !== "stroke" || !touches(it, p, reach));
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
      // A click that hits no line removes the filled area under it.
      if (!cancelled && id && project === original && !moved) {
        const items = project.drawings[id].items;
        const i = items.findLastIndex((it) => it.type === "fill" && m.runsContain(it.runs, first.x, first.y));
        if (i !== -1) setItems(items.filter((_, n) => n !== i));
      }
      const next = project;
      project = original;
      if (cancelled || next === original) return refresh();
      commit(next);
    },
  };
}

function fillAt(p) {
  const id = m.drawingAt(layer(), frame);
  const items = id ? project.drawings[id].items : [];
  const line = items.findLastIndex((it) => it.type === "stroke" && touches(it, p, 0));
  if (line !== -1) {
    if (items[line].swatchId === swatchId) return;
    return commit(m.setItems(project, id, items.map((it, n) => (n === line ? { ...it, swatchId } : it))));
  }
  const { width: w, height: h } = project;
  const pixels = id ? m.drawingImage(project, id).getContext("2d").getImageData(0, 0, w, h).data : new Uint8ClampedArray(w * h * 4);
  const runs = m.fillRuns(pixels, w, h, p.x, p.y, Number($("gap").value));
  if (runs && runs.length) commit(m.addItem(project, layerId, frame, { type: "fill", swatchId, runs }));
}

// ---------- tools and settings ----------
function setTool(name) {
  tool = name;
  for (const b of document.querySelectorAll("[data-tool]")) b.classList.toggle("active", b.dataset.tool === name);
}
for (const b of document.querySelectorAll("[data-tool]")) b.addEventListener("click", () => setTool(b.dataset.tool));
for (const id of ["size", "smooth", "gap"]) {
  const update = () => { $(id + "Out").value = $(id).value; };
  $(id).addEventListener("input", update);
  update();
}
for (const id of ["onion", "onionBefore", "onionAfter"]) $(id).addEventListener("input", () => { if (ready()) drawStage(); });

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
  commit(r.project, { layerId: r.layerId });
});
$("deleteLayer").addEventListener("click", () => edit(() => commit(m.deleteLayer(project, layerId))));
$("layerUp").addEventListener("click", () => { if (ready()) commit(m.moveLayer(project, layerId, 1)); });
$("layerDown").addEventListener("click", () => { if (ready()) commit(m.moveLayer(project, layerId, -1)); });
$("layerName").addEventListener("change", (e) => { if (ready()) commit(m.updateLayer(project, layerId, { name: e.target.value.trim() || "Layer" })); });
$("opacity").addEventListener("input", (e) => { $("opacityOut").value = e.target.value + "%"; });
$("opacity").addEventListener("change", (e) => { if (ready()) commit(m.updateLayer(project, layerId, { opacity: Number(e.target.value) / 100 })); });

// ---------- drawings and frames ----------
const actions = {
  newDrawing: () => edit(() => { const r = m.newDrawing(project, layerId, frame); commit(r.project, { frame: r.frame }); }),
  duplicate: () => edit(() => {
    if (!m.drawingAt(layer(), frame)) return;
    // Copy goes after the whole hold, so the original keeps its timing.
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
  prev: () => goTo(frame - 1),
  next: () => goTo(frame + 1),
  play: () => (playing ? stop() : play()),
};
function copyAfterHold(l, i) {
  const end = m.exposureEnd(project, l, i);
  const longer = m.changeHold(project, layerId, frame, 1); // Makes room for the copy.
  const r = m.newDrawing(longer, layerId, end, { copy: true });
  commit(r.project, { frame: r.frame });
}
for (const [id, fn] of Object.entries(actions)) $(id).addEventListener("click", fn);

function goTo(f) {
  if (!ready()) return;
  if (playing) stop();
  frame = (f + project.frameCount) % project.frameCount;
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
function play() {
  if (!ready() || playing) return;
  playing = true;
  const begin = performance.now() - (frame / project.fps) * 1000;
  let shown = -1;
  refresh();
  const tick = (now) => {
    if (!playing) return;
    // Worked out from the clock, so speed is the same on every screen.
    frame = m.frameAtTime(Math.max(0, now - begin) / 1000, project.fps, project.frameCount);
    if (frame !== shown) { shown = frame; drawStage(); showStatus(); timeline.reveal(); timeline.draw(); }
    playTimer = requestAnimationFrame(tick);
  };
  playTimer = requestAnimationFrame(tick);
}
function stop() {
  playing = false;
  cancelAnimationFrame(playTimer);
  refresh();
}

// ---------- keyboard ----------
window.addEventListener("keydown", (e) => {
  if (!loaded) return; // Still locked.
  const key = e.key.toLowerCase(), typing = e.target.matches('input[type="text"], input[type="number"], select');
  if (e.ctrlKey || e.metaKey) {
    if (key === "s") { e.preventDefault(); saveProject(); }
    else if (typing) return;
    else if (key === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (key === "y") { e.preventDefault(); redo(); }
    return;
  }
  if (typing || e.altKey) return;
  const keys = {
    b: () => setTool("brush"), e: () => setTool("eraser"), g: () => setTool("fill"),
    " ": actions.play, ",": actions.prev, ".": actions.next, n: actions.newDrawing, d: actions.duplicate,
    "+": actions.holdMore, "=": actions.holdMore, "-": actions.holdLess,
    o: () => { $("onion").checked = !$("onion").checked; if (ready()) drawStage(); },
  };
  if (Object.hasOwn(keys, key)) { e.preventDefault(); keys[key](); }
});
// Buttons give the keyboard back after a mouse click, so Space always plays.
document.addEventListener("click", (e) => { if (e.detail && e.target.closest("button")) document.activeElement.blur(); });

// ---------- saving ----------
function download(name, blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function saveProject() {
  if (ready()) download("animation.bonewire", new Blob([m.serialize(project)], { type: "application/json" }));
}
function replaceProject(next) {
  if (playing) stop();
  history.clear();
  show({ project: next, frame: 0, layerId: next.layers[next.layers.length - 1].id });
}
$("save").addEventListener("click", saveProject);
$("open").addEventListener("click", () => { if (ready()) $("openFile").click(); });
$("openFile").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const next = m.deserialize(await file.text());
    if (hasArt() && !confirm("Open this file? Anything you haven't saved in the current project will be lost.")) return;
    replaceProject(next);
  } catch (err) { alert("Could not open this file. " + err.message); }
});
const hasArt = () => Object.keys(project.drawings).length > 0;
$("newProject").addEventListener("click", () => {
  if (ready() && (!hasArt() || confirm("Start a new project? Anything you haven't saved will be lost."))) replaceProject(m.createProject());
});

// Autosave lives in IndexedDB, the browser's own database.
function database() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("bonewire", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("autosave");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function store(mode, use) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const t = db.transaction("autosave", mode), r = use(t.objectStore("autosave"));
      t.oncomplete = () => resolve(r.result);
      t.onerror = t.onabort = () => reject(t.error);
    });
  } finally { db.close(); }
}
let saveTimer = 0, loaded = false;
function autosave() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  store("readwrite", (s) => s.put(project, "current")).catch(() => warn("Autosave failed. Use Save to keep your work."));
}
function scheduleAutosave() {
  if (!loaded) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(autosave, 500);
}
document.addEventListener("visibilitychange", () => { if (document.hidden && saveTimer) autosave(); });
window.addEventListener("beforeunload", (e) => { if (saveTimer) { autosave(); e.preventDefault(); } });

// ---------- export ----------
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const toPng = (canvas) => new Promise((resolve, reject) =>
  canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The picture could not be made."))), "image/png"));

async function exportSequence() {
  const canvas = m.makeCanvas(project.width, project.height), files = [];
  for (let f = 0; f < project.frameCount; f++) {
    $("status").textContent = `Exporting frame ${f + 1} of ${project.frameCount}`;
    m.renderFrame(canvas.getContext("2d"), project, f);
    const bytes = new Uint8Array(await (await toPng(canvas)).arrayBuffer());
    files.push({ name: `frame_${String(f + 1).padStart(4, "0")}.png`, bytes });
  }
  download("frames.zip", new Blob(m.makeZip(files), { type: "application/zip" }));
}

async function exportVideo() {
  if (!window.MediaRecorder) throw new Error("This browser can't record video. Try Chrome or Edge.");
  const canvas = m.makeCanvas(project.width, project.height), c = canvas.getContext("2d");
  const stream = canvas.captureStream();
  const type = ["video/webm;codecs=vp9", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t));
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8e6 });
  const chunks = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const started = new Promise((r) => { recorder.onstart = r; }), stopped = new Promise((r) => { recorder.onstop = r; });
  m.renderFrame(c, project, 0, "#ffffff");
  recorder.start();
  await started;
  const length = 1000 / project.fps, begin = performance.now();
  // Very short animations repeat until the video is at least one second long.
  const total = project.frameCount * Math.max(1, Math.ceil(project.fps / project.frameCount));
  for (let i = 0; i < total; i++) {
    $("status").textContent = `Recording ${i + 1} of ${total}. Keep this tab open.`;
    m.renderFrame(c, project, i % project.frameCount, "#ffffff");
    await wait(Math.max(0, begin + (i + 1) * length - performance.now()));
  }
  m.renderFrame(c, project, (total - 1) % project.frameCount, "#ffffff");
  await wait(100);
  recorder.stop();
  await stopped;
  stream.getTracks().forEach((t) => t.stop());
  if (!chunks.length) throw new Error("Nothing was recorded. Please try again.");
  download("animation.webm", new Blob(chunks, { type: "video/webm" }));
}

$("export").addEventListener("change", async (e) => {
  const kind = e.target.value;
  e.target.value = "";
  e.target.blur();
  if (!kind || !ready()) return;
  if (playing) stop();
  busy = true;
  try {
    if (kind === "video") await exportVideo();
    if (kind === "sequence") await exportSequence();
    if (kind === "png") {
      const canvas = m.makeCanvas(project.width, project.height);
      m.renderFrame(canvas.getContext("2d"), project, frame);
      download(`frame_${String(frame + 1).padStart(4, "0")}.png`, await toPng(canvas));
    }
  } catch (err) { alert("Export failed. " + err.message); }
  busy = false;
  refresh();
});

// ---------- start ----------
async function start() {
  busy = true; // No drawing until the autosave has been checked.
  await m.unlock();
  refresh();
  try {
    const saved = await store("readonly", (s) => s.get("current"));
    const old = saved ? null : localStorage.getItem("bonewire-autosave"); // From the first version.
    if (saved) project = m.checkProject(saved);
    else if (old) project = m.deserialize(old);
    layerId = project.layers[project.layers.length - 1].id;
    fixSelection();
  } catch { warn("The last autosave could not be opened"); }
  setTool("brush");
  loaded = true;
  busy = false;
  refresh();
}
start();
// For tests and for looking around in the browser console.
m.debug = () => ({ project, frame, layerId, playing, busy, saving: saveTimer !== 0 });
})();
