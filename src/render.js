// Turns project data into pictures. The editor, playback and export all use this.
(function () {
const m = globalThis.Bonewire;

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

function drawStroke(c, stroke, color, from = 0) {
  const pts = stroke.points;
  const width = (p) => stroke.size * (0.2 + 0.8 * p.pressure);
  c.strokeStyle = c.fillStyle = color;
  c.lineCap = "round";
  if (pts.length === 1) {
    c.beginPath();
    c.arc(pts[0].x, pts[0].y, width(pts[0]) / 2, 0, Math.PI * 2);
    c.fill();
  }
  for (let i = Math.max(1, from); i < pts.length; i++) {
    c.lineWidth = (width(pts[i - 1]) + width(pts[i])) / 2;
    c.beginPath();
    c.moveTo(pts[i - 1].x, pts[i - 1].y);
    c.lineTo(pts[i].x, pts[i].y);
    c.stroke();
  }
}

// Fills are painted first, so color always stays behind the lines.
function drawItems(c, project, items) {
  for (const it of items) {
    if (it.type !== "fill") continue;
    c.fillStyle = m.colorOf(project, it.swatchId);
    for (let i = 0; i < it.runs.length; i += 3) c.fillRect(it.runs[i + 1], it.runs[i], it.runs[i + 2] - it.runs[i + 1] + 1, 1);
  }
  for (const it of items) if (it.type === "stroke") drawStroke(c, it, m.colorOf(project, it.swatchId));
}

// Finished pictures of drawings, reused until the drawing or the palette changes.
const LIMIT = 120;
let cache = new Map(), cachedPalette = null;
function drawingImage(project, id) {
  if (cachedPalette !== project.palette) { cache = new Map(); cachedPalette = project.palette; }
  const drawing = project.drawings[id];
  let entry = cache.get(id);
  if (entry && entry.drawing === drawing && entry.canvas.width === project.width && entry.canvas.height === project.height) {
    cache.delete(id); // Put back at the end, so the oldest unused picture is first.
  } else {
    const canvas = makeCanvas(project.width, project.height);
    drawItems(canvas.getContext("2d", { willReadFrequently: false }), project, drawing.items);
    entry = { drawing, canvas };
  }
  cache.set(id, entry);
  if (cache.size > LIMIT) cache.delete(cache.keys().next().value);
  return entry.canvas;
}

function drawLayers(c, project, layers, frame) {
  for (const layer of layers) {
    const id = layer.visible && m.drawingAt(layer, frame);
    if (!id) continue;
    c.globalAlpha = layer.opacity;
    c.drawImage(drawingImage(project, id), 0, 0);
  }
  c.globalAlpha = 1;
}

function renderFrame(c, project, frame, background) {
  c.clearRect(0, 0, project.width, project.height);
  if (background) { c.fillStyle = background; c.fillRect(0, 0, project.width, project.height); }
  drawLayers(c, project, project.layers, frame);
}

// Earlier drawings in red, later ones in blue, fainter the further away they are.
let tint = null;
function drawOnion(c, project, layer, frame, before, after) {
  if (!layer.visible) return;
  if (!tint || tint.width !== project.width || tint.height !== project.height) tint = makeCanvas(project.width, project.height);
  const t = tint.getContext("2d");
  const { previous, next } = m.onionDrawings(layer, frame, before, after);
  for (const [ids, color] of [[previous, "#e0413a"], [next, "#2f74e0"]]) {
    for (let i = ids.length - 1; i >= 0; i--) {
      t.globalCompositeOperation = "source-over";
      t.clearRect(0, 0, tint.width, tint.height);
      t.drawImage(drawingImage(project, ids[i]), 0, 0);
      t.globalCompositeOperation = "source-atop";
      t.fillStyle = color;
      t.fillRect(0, 0, tint.width, tint.height);
      c.globalAlpha = 0.35 / (i + 1);
      c.drawImage(tint, 0, 0);
    }
  }
  c.globalAlpha = 1;
}

Object.assign(m, { makeCanvas, drawStroke, drawingImage, drawLayers, renderFrame, drawOnion });
})();
