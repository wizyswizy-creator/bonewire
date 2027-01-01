// Turns project data into pictures. The editor, playback and export all use this.
(function () {
const m = globalThis.Bonewire;

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}

// ---------- drawing items ----------
const widthAt = (stroke, p) => stroke.size * (0.2 + 0.8 * p.pressure);
// Pencil: many small dots along the line, placed the same way every time.
function pencilPiece(c, stroke, i) {
  const a = stroke.points[Math.max(0, i - 1)], b = stroke.points[i], length = Math.hypot(b.x - a.x, b.y - a.y);
  const wide = widthAt(stroke, b), count = Math.min(900, Math.ceil((length + 1) * wide * 0.7));
  const dot = Math.max(0.7, Math.min(1.6, wide / 8));
  for (let n = 0; n < count; n++) {
    const seed = stroke.seed + i * 7919 + n * 3, t = m.random(seed), angle = m.random(seed + 1) * Math.PI * 2;
    const away = m.random(seed + 2) * wide * 0.5;
    c.fillRect(a.x + (b.x - a.x) * t + Math.cos(angle) * away - dot / 2, a.y + (b.y - a.y) * t + Math.sin(angle) * away - dot / 2, dot, dot);
  }
}
function drawStroke(c, stroke, color, from = 0) {
  const pts = stroke.points;
  c.strokeStyle = c.fillStyle = color;
  if (stroke.brush === "pencil") {
    for (let i = from; i < pts.length; i++) pencilPiece(c, stroke, i);
    return;
  }
  if (m.brushPieces && m.brushPieces(c, stroke, color, from)) return;
  c.lineCap = "round";
  if (pts.length === 1) {
    c.beginPath();
    c.arc(pts[0].x, pts[0].y, widthAt(stroke, pts[0]) / 2, 0, Math.PI * 2);
    c.fill();
  }
  for (let i = Math.max(1, from); i < pts.length; i++) {
    c.lineWidth = (widthAt(stroke, pts[i - 1]) + widthAt(stroke, pts[i])) / 2;
    c.beginPath();
    c.moveTo(pts[i - 1].x, pts[i - 1].y);
    c.lineTo(pts[i].x, pts[i].y);
    c.stroke();
  }
}

// Imported pictures load once. onPicture runs when one becomes ready.
const pictures = new Map();
let onPicture = () => {};
function picture(data) {
  if (!pictures.has(data)) {
    const img = new Image();
    const entry = { img, ready: false };
    entry.done = new Promise((resolve) => {
      img.onload = () => { entry.ready = true; cache.clear(); onPicture(); resolve(); };
      img.onerror = resolve;
    });
    img.src = data;
    pictures.set(data, entry);
  }
  return pictures.get(data);
}
function loadPictures(project) {
  const all = Object.values(project.drawings).flatMap((d) => d.items.filter((it) => it.type === "image"));
  if (project.background.type === "image") all.push(project.background);
  return Promise.all(all.map((it) => picture(it.data).done));
}

// Pictures go at the back, then fills, then lines, so color always stays behind the lines.
function drawItems(c, project, items) {
  for (const it of items) {
    if (it.type !== "image") continue;
    const p = picture(it.data);
    if (!p.ready) continue;
    c.save(); c.transform(...it.matrix); c.drawImage(p.img, 0, 0, it.w, it.h); c.restore();
  }
  for (const it of items) {
    if (it.type !== "fill") continue;
    c.fillStyle = m.colorOf(project, it.swatchId);
    for (let i = 0; i < it.runs.length; i += 3) c.fillRect(it.runs[i + 1], it.runs[i], it.runs[i + 2] - it.runs[i + 1] + 1, 1);
  }
  for (const it of items) if (it.type === "stroke") drawWhole(c, it, m.colorOf(project, it.swatchId));
}
// A see-through brush is drawn solid first, so a line doesn't get darker where it crosses itself.
function drawWhole(c, it, color) {
  const alpha = it.brush && m.seeThrough ? m.seeThrough(it.brush) : 1;
  if (alpha === 1) return drawStroke(c, it, color);
  const own = makeCanvas(c.canvas.width, c.canvas.height), o = own.getContext("2d");
  o.setTransform(c.getTransform());
  drawStroke(o, it, color);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha *= alpha; c.drawImage(own, 0, 0); c.restore();
}

// A picture just big enough for the items: { canvas, x, y, detail }.
function itemsImage(project, items, detail = 1) {
  const b = m.itemBounds(items);
  if (!b) return null;
  const x = Math.max(-8000, Math.floor(b.x)), y = Math.max(-8000, Math.floor(b.y));
  const w = Math.min(16000, Math.ceil(b.x + b.w) - x), h = Math.min(16000, Math.ceil(b.y + b.h) - y);
  while (detail > 1 && w * h * detail * detail > 24e6) detail /= 2;
  const canvas = makeCanvas(w * detail, h * detail), c = canvas.getContext("2d");
  c.setTransform(detail, 0, 0, detail, -x * detail, -y * detail);
  drawItems(c, project, items);
  return { canvas, x, y, detail };
}

// Finished pictures of drawings, reused until the drawing or the palette changes.
const LIMIT_PIXELS = 160e6;
const cache = new Map();
let cachedPalette = null, cachedPixels = 0;
function drawingImage(project, id, detail = 1) {
  if (cachedPalette !== project.palette) { cache.clear(); cachedPalette = project.palette; }
  if (!cache.size) cachedPixels = 0;
  const key = id + "@" + detail, drawing = project.drawings[id];
  const size = (e) => (e.image ? e.image.canvas.width * e.image.canvas.height : 0);
  let entry = cache.get(key);
  if (entry) { cache.delete(key); cachedPixels -= size(entry); }
  if (!entry || entry.drawing !== drawing) entry = { drawing, image: itemsImage(project, drawing.items, detail) };
  cache.set(key, entry); // Added at the end, so the picture unused for longest is first.
  cachedPixels += size(entry);
  while (cachedPixels > LIMIT_PIXELS && cache.size > 1) {
    const [old, e] = cache.entries().next().value;
    cache.delete(old); cachedPixels -= size(e);
  }
  return entry.image;
}

// ---------- layers ----------
const scratch = [];
function scratchCanvas(n, w, h) {
  if (!scratch[n] || scratch[n].canvas.width !== w || scratch[n].canvas.height !== h) scratch[n] = makeCanvas(w, h).getContext("2d");
  const c = scratch[n];
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; c.filter = "none";
  c.clearRect(0, 0, w, h);
  return c;
}
// When the camera is close, drawings are redrawn with more detail so they stay sharp.
const detailFor = (matrix) => (m.scaleOf(matrix) > 2 ? 4 : m.scaleOf(matrix) > 1.05 ? 2 : 1);

function place(c, image, matrix) {
  c.setTransform(...matrix);
  c.drawImage(image.canvas, image.x, image.y, image.canvas.width / image.detail, image.canvas.height / image.detail);
}
// Layers get softer the further they are from the distance the camera looks at.
const outOfFocus = (project, layer) => (project.camera.focus ? Math.min(40, (Math.abs(layer.z - project.camera.focus.distance) / 100) * project.camera.focus.amount) : 0);
function paint(c, project, layer, frame, image, matrix, blend) {
  const v = (n) => m.readValue(layer, n, frame), k = m.scaleOf(m.cameraMatrix(project, layer, frame));
  const opacity = Math.min(1, Math.max(0, v("opacity"))), blur = (Math.max(0, v("blur")) + outOfFocus(project, layer)) * k, glow = Math.max(0, v("glow")) * k, shadow = Math.max(0, v("shadow")) * k;
  const filter = [];
  if (v("brightness") !== 1) filter.push(`brightness(${Math.max(0, v("brightness"))})`);
  if (v("saturation") !== 1) filter.push(`saturate(${Math.max(0, v("saturation"))})`);
  if (v("hue") !== 0) filter.push(`hue-rotate(${v("hue")}deg)`);
  if (blur > 0) filter.push(`blur(${blur}px)`);
  c.save();
  c.globalAlpha = opacity;
  c.globalCompositeOperation = blend;
  c.filter = filter.join(" ") || "none";
  if (shadow > 0) { c.shadowColor = "rgba(0,0,0,0.5)"; c.shadowBlur = shadow; c.shadowOffsetX = c.shadowOffsetY = shadow * 0.7; }
  place(c, image, matrix);
  if (glow > 0) {
    c.shadowColor = "transparent";
    c.globalCompositeOperation = "lighter";
    c.filter = [...filter, `blur(${glow}px)`].join(" ");
    place(c, image, matrix);
  }
  c.restore();
}

// image can replace the layer's picture while the user is changing it.
// A particle layer shows many copies of its drawing, each placed by its own particle.
function drawParticles(c, project, layer, frame) {
  const id = m.drawingAt(layer, frame), particles = m.particlesAt(layer.emitter, frame);
  if (!id || particles.length === 0) return;
  const base = m.viewMatrix(project, layer, frame), image = drawingImage(project, id, detailFor(base));
  if (!image) return;
  c.save();
  c.globalCompositeOperation = layer.blend;
  for (const p of particles) {
    c.globalAlpha = p.opacity;
    const b = m.multiply(base, [1, 0, 0, 1, p.x, p.y]);
    if (p.size === undefined && p.turn === undefined) { place(c, image, b); continue; }
    const mid = { x: image.x + image.canvas.width / image.detail / 2, y: image.y + image.canvas.height / image.detail / 2 }, s = p.size ?? 1;
    place(c, image, m.multiply(b, m.around(mid.x, mid.y, p.turn || 0, s, s)));
  }
  c.restore();
}

// The layer, with its trail behind it and the light of the scene on it.
function drawLayer(c, project, layer, frame, image) {
  if (!layer.visible) return;
  const { width: w, height: h } = project, { trail, wash } = layer;
  if (trail && !layer.emitter && image === undefined && frame > 0) {
    // Smear uses the places between two frames, so a fast move becomes one long shape.
    const smear = trail.kind === "smear", steps = smear ? 28 : trail.count, camera = m.cameraMatrix(project, layer, frame);
    for (let i = steps; i > 0; i--) {
      const f = smear ? frame - (i / steps) * trail.gap : frame - i * trail.gap;
      if (f < 0) continue;
      const id = m.drawingAt(layer, smear ? frame : f), matrix = m.multiply(camera, m.worldMatrix(project, layer, f)), old = id && drawingImage(project, id, detailFor(matrix));
      if (!old) continue;
      c.save(); c.globalAlpha = Math.max(0, m.readValue(layer, "opacity", frame)) * (smear ? trail.strength * 0.45 * (1 - i / (steps + 2)) : trail.strength ** i); place(c, old, matrix); c.restore();
    }
  }
  if (!wash || !wash.amount) return drawOne(c, project, layer, frame, image);
  const own = scratchCanvas(3, w, h);
  drawOne(own, project, { ...layer, blend: "source-over" }, frame, image, layer);
  own.setTransform(1, 0, 0, 1, 0, 0); own.globalAlpha = Math.min(1, wash.amount); own.globalCompositeOperation = "source-atop"; own.fillStyle = wash.color; own.fillRect(0, 0, w, h);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = layer.blend; c.drawImage(own.canvas, 0, 0); c.restore();
}
// real is the layer as it is in the project, when layer is a changed copy of it.
function drawOne(c, project, layer, frame, image, real = layer) {
  if (layer.emitter && image === undefined) return drawParticles(c, project, layer, frame);
  const matrix = m.viewMatrix(project, layer, frame), id = m.drawingAt(layer, frame);
  if (image === undefined) image = id ? drawingImage(project, id, detailFor(matrix)) : null;
  if (!image) return;
  const { width: w, height: h } = project;
  const below = layer.masked && project.layers.slice(0, project.layers.indexOf(real)).findLast((l) => !l.masked);
  if (!below) return paint(c, project, layer, frame, image, matrix, layer.blend);
  // Masked: keep only what is on top of the layer below.
  const shape = scratchCanvas(0, w, h), own = scratchCanvas(1, w, h), under = m.drawingAt(below, frame);
  if (!under) return layer.maskInvert ? paint(c, project, layer, frame, image, matrix, layer.blend) : undefined;
  const mask = m.viewMatrix(project, below, frame), underImage = drawingImage(project, under, detailFor(mask));
  if (!underImage) return;
  if (layer.maskSoft) shape.filter = `blur(${layer.maskSoft}px)`;
  place(shape, underImage, mask);
  paint(own, project, layer, frame, image, matrix, "source-over");
  own.globalCompositeOperation = layer.maskInvert ? "destination-out" : "destination-in";
  own.drawImage(shape.canvas, 0, 0);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = layer.blend; c.drawImage(own.canvas, 0, 0); c.restore();
}
function drawLayers(c, project, layers, frame) {
  for (const layer of layers) {
    const root = m.rootOf(project, layer);
    if (root.ground && root.visible && m.familyOf(project, layer.id)[0].id === layer.id) drawGround(c, project, layer, root.ground, frame);
    drawLayer(c, project, layer, frame);
  }
}
// The whole character as one soft shape lying on the ground. y is where the ground is.
function drawGround(c, project, layer, g, frame) {
  const t = scratchCanvas(2, project.width, project.height), lay = [1, 0, -g.lean, -g.length, g.lean * g.y, g.y + g.length * g.y];
  for (const l of m.familyOf(project, layer.id)) {
    if (!l.visible || l.emitter || l.masked) continue;
    const camera = m.cameraMatrix(project, l, frame), matrix = m.multiply(camera, m.multiply(lay, m.worldMatrix(project, l, frame))), id = m.drawingAt(l, frame), image = id && drawingImage(project, id);
    if (image) place(t, image, matrix);
  }
  t.setTransform(1, 0, 0, 1, 0, 0); t.globalCompositeOperation = "source-in"; t.fillStyle = "#000"; t.fillRect(0, 0, project.width, project.height);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = Math.min(1, g.dark); c.filter = g.soft > 0 ? `blur(${g.soft}px)` : "none"; c.drawImage(t.canvas, 0, 0); c.restore();
}
// Paints what is behind every layer. solid is the color to use under a see-through one, if any.
function paintBackground(c, project, solid) {
  const { background: b, width: w, height: h } = project;
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
  if (solid || b.type === "color") { c.fillStyle = b.type === "color" ? b.color : solid; c.fillRect(0, 0, w, h); }
  if (b.type === "image") {
    const p = picture(b.data);
    if (p.ready) { const k = Math.max(w / p.img.naturalWidth, h / p.img.naturalHeight), pw = p.img.naturalWidth * k, ph = p.img.naturalHeight * k; c.drawImage(p.img, (w - pw) / 2, (h - ph) / 2, pw, ph); }
  }
  c.restore();
}
// Without solid the frame has no background at all, and empty places stay see-through.
function renderFrame(c, project, frame, solid) {
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, project.width, project.height);
  if (solid) paintBackground(c, project, solid);
  drawLayers(c, project, project.layers, frame);
}

// Solid shapes of these layers in one color, to check that a pose reads clearly.
function drawShadow(c, project, layers, frame, color) {
  const t = makeCanvas(project.width, project.height), s = t.getContext("2d");
  drawLayers(s, project, layers, frame);
  s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = "source-in"; s.fillStyle = color; s.fillRect(0, 0, project.width, project.height);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < 3; i++) c.drawImage(t, 0, 0); // So soft edges and faint paint count as solid too.
  c.restore();
}

// Earlier drawings in one color, later ones in another, fainter the further away they are.
function drawOnion(c, project, layer, frame, before, after, { past = "#e0413a", next: ahead = "#2f74e0", opacity = 0.35 } = {}) {
  if (!layer.visible) return;
  const { previous, next } = m.onionDrawings(layer, frame, before, after), matrix = m.viewMatrix(project, layer, frame);
  for (const [ids, color] of [[previous, past], [next, ahead]]) {
    for (let i = ids.length - 1; i >= 0; i--) {
      const image = drawingImage(project, ids[i], detailFor(matrix));
      if (!image) continue;
      const t = scratchCanvas(0, project.width, project.height);
      place(t, image, matrix);
      t.setTransform(1, 0, 0, 1, 0, 0);
      t.globalCompositeOperation = "source-atop";
      t.fillStyle = color;
      t.fillRect(0, 0, project.width, project.height);
      c.globalAlpha = Math.min(1, opacity / (1 + i * 0.75));
      c.drawImage(t.canvas, 0, 0);
    }
  }
  c.globalAlpha = 1;
}

Object.assign(m, { paintBackground, drawShadow, makeCanvas, drawStroke, itemsImage, drawingImage, drawItems, place, drawLayer, drawLayers, renderFrame, drawOnion, loadPictures,
  whenPictureLoads(fn) { onPicture = fn; } });
})();
