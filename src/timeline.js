// The timeline grid. Only the cells on screen are drawn, so long scenes stay fast.
(function () {
const m = globalThis.Bonewire;
const ROW = 34, RULER = 28;
let CELL = 18; // Width of one frame. The zoom buttons change it.
const TINTS = ["#19b8c9", "#f2a71b", "#2fb574", "#e8553f", "#9b7bf0", "#e26aa5", "#5b93f0", "#9dbb3a"];
const tintOf = (project, layer) => TINTS[(layer.tint ?? project.layers.indexOf(layer)) % TINTS.length];

// Rows from the top: the camera, the layers (front first), then the sound if there is one.
// get() returns { project, frame, layerId, camera, wave }. The other functions report what the user did.
// Colors that a theme can change.
const LOOK = { back: "#17191c", row: "#1d2125", rowOn: "#292e33", line: "#0000004d", mark: "#ffffff14", head: "#fff", headText: "#0d0f11", text: "#9aa0a6", dim: "#4a4f55", pick: "#ffc445" };
function createTimeline({ scroll, space, canvas, layerList, get, onSelect, onMove, onMoveKeys }) {
  const c = canvas.getContext("2d");
  let drag = null;

  const rowCount = (project) => 1 + project.layers.length + (project.audio ? 1 : 0);
  function diamonds(thing, target, y, X) {
    const moving = drag && drag.keys && drag.moved && drag.target === target;
    for (const f of m.keyFrames(thing)) {
      const x = X(moving && f === drag.from ? drag.to : f) + CELL / 2 - 0.5;
      c.fillStyle = "#ffd479";
      c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x + 4, y); c.lineTo(x, y + 4); c.lineTo(x - 4, y); c.fill();
    }
  }

  function draw() {
    const { project, frame, layerId, camera, wave, chosen, marks } = get();
    const w = scroll.clientWidth, h = scroll.clientHeight, ratio = window.devicePixelRatio || 1;
    space.style.width = Math.max(w, project.frameCount * CELL + 60) + "px";
    space.style.height = Math.max(h, RULER + rowCount(project) * ROW) + "px";
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
      canvas.style.width = w + "px"; canvas.style.height = h + "px";
    }
    const left = scroll.scrollLeft, top = scroll.scrollTop;
    layerList.style.transform = `translateY(${-top}px)`;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.fillStyle = LOOK.back; c.fillRect(0, 0, w, h);
    const first = Math.floor(left / CELL), last = Math.min(project.frameCount - 1, Math.ceil((left + w) / CELL));
    const X = (f) => f * CELL - left;

    const backing = (y, active) => {
      c.fillStyle = active ? LOOK.rowOn : LOOK.row;
      c.fillRect(X(0), y, project.frameCount * CELL, ROW - 1);
      c.strokeStyle = LOOK.line; c.lineWidth = 1; c.beginPath();
      for (let f = first; f <= last + 1; f++) {
        if (CELL < 9 && f % 5) continue;
        c.moveTo(X(f) - 0.5, y); c.lineTo(X(f) - 0.5, y + ROW - 1); }
      c.stroke();
    };
    backing(RULER - top, camera);
    diamonds(project.camera, "camera", RULER - top + ROW / 2, X);
    if (project.audio) {
      const y = RULER + (rowCount(project) - 1) * ROW - top, per = m.WAVE_PER_FRAME;
      backing(y, false);
      c.fillStyle = "#2fd18a";
      if (wave) for (let i = first * per; i < Math.min(wave.length, (last + 1) * per); i++) {
        const tall = Math.max(1, wave[i] * (ROW - 8));
        c.fillRect(X(0) + (i * CELL) / per, y + (ROW - tall) / 2, CELL / per - 0.6, tall);
      }
    }

    const rows = project.layers.slice().reverse();
    rows.forEach((layer, i) => {
      const r = i + 1, y = RULER + r * ROW - top;
      if (y > h || y < RULER - ROW) return;
      backing(y, !camera && layer.id === layerId);
      layer.exposures.forEach((e, i) => {
        const end = m.exposureEnd(project, layer, i);
        if (!e.drawingId || end < first || e.start > last) return;
        const moving = drag && !drag.keys && drag.moved && drag.layerId === layer.id && drag.from === e.start;
        const empty = project.drawings[e.drawingId].items.length === 0;
        c.globalAlpha = (layer.visible ? 1 : 0.4) * (moving ? 0.35 : 1);
        const x = X(e.start) + 0.5, wide = (end - e.start) * CELL - 2, tint = tintOf(project, layer), base = c.globalAlpha;
        c.fillStyle = tint; c.globalAlpha = base * (!camera && layer.id === layerId ? 0.95 : 0.72);
        c.beginPath(); c.roundRect(x, y + 3, wide, 20, 1); c.fill();
        c.globalAlpha = base;
        c.beginPath(); c.roundRect(x, y + 3, Math.min(4, wide), 20, 2); c.fill();
        // A small picture of the drawing, when there is room for one.
        const image = !empty && wide >= 34 && m.drawingImage(project, e.drawingId);
        if (image) {
          const k = 16 / project.height;
          c.save();
          c.beginPath(); c.roundRect(x + 7, y + 5, Math.min(wide - 10, project.width * k), 16, 2); c.clip();
          c.fillStyle = "#fff"; c.fillRect(x + 7, y + 5, project.width * k, 16);
          c.drawImage(image.canvas, x + 7 + image.x * k, y + 5 + image.y * k, image.canvas.width * k, image.canvas.height * k);
          c.restore();
        } else if (wide >= 12) {
          c.fillStyle = c.strokeStyle = "#fff"; c.lineWidth = 1.5;
          c.beginPath(); c.arc(x + wide / 2 + 1, y + 13, 3, 0, 7);
          if (empty) c.stroke(); else c.fill();
        }
        c.globalAlpha = 1;
        if (layer.id === layerId && !camera && chosen.includes(e.start)) { c.strokeStyle = LOOK.pick; c.lineWidth = 2; c.beginPath(); c.roundRect(x + 1, y + 3, Math.max(2, wide - 2), 20, 4); c.stroke(); }
      });
      if (drag && !drag.keys && drag.moved && drag.layerId === layer.id) {
        c.strokeStyle = "#ffd479"; c.lineWidth = 2; c.strokeRect(X(drag.to) + 1, y + 3, CELL - 3, 20);
      }
      diamonds(layer, layer.id, y + 28, X);
    });

    c.fillStyle = LOOK.back; c.fillRect(0, 0, w, RULER);
    c.fillStyle = LOOK.mark; c.fillRect(X(frame), RULER, CELL - 1, h);
    c.fillStyle = LOOK.head; c.fillRect(X(frame) + CELL / 2 - 0.75, RULER - 3, 1.5, h);
    const tag = Math.max(CELL - 1, 22);
    c.beginPath(); c.roundRect(X(frame) + CELL / 2 - tag / 2, 5, tag, RULER - 9, 6); c.fill();
    c.font = "11px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    for (let f = first; f <= last; f++) {
      const every = CELL < 9 ? 20 : CELL < 14 ? 10 : 5, label = f === 0 || (f + 1) % every === 0;
      if (label && f !== frame && Math.abs(f - frame) * CELL < 24) continue; // Room for the current number.
      if (!label && f !== frame && CELL < 9) continue;
      if (!label && f !== frame) { c.fillStyle = LOOK.dim; c.fillRect(X(f) + CELL / 2, RULER - 8, 1, 4); continue; }
      c.fillStyle = f === frame ? LOOK.headText : LOOK.text;
      c.fillText(String(f + 1), X(f) + CELL / 2, RULER / 2);
    }
    // Bookmarks are flags and notes are dots, along the bottom of the ruler.
    for (const n of marks[0]) { const x = X(n.frame) + CELL / 2; c.fillStyle = "#22c3cf"; c.beginPath(); c.moveTo(x - 4, RULER - 9); c.lineTo(x + 4, RULER - 9); c.lineTo(x, RULER - 1); c.fill(); }
    for (const n of marks[1]) { c.fillStyle = n.done ? "#45d483" : "#ffc445"; c.beginPath(); c.arc(X(n.frame) + CELL / 2 + (marks[0].some((b) => b.frame === n.frame) ? 7 : 0), RULER - 5, 3, 0, 7); c.fill(); }
  }

  function hit(e) {
    const { project } = get(), r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left + scroll.scrollLeft, y = e.clientY - r.top;
    const frame = Math.min(project.frameCount - 1, Math.max(0, Math.floor(x / CELL)));
    const row = y < RULER ? -1 : Math.floor((y - RULER + scroll.scrollTop) / ROW);
    const layer = row > 0 ? project.layers[project.layers.length - row] : undefined;
    const target = row === 0 ? "camera" : layer ? layer.id : null;
    return { frame, row, layer, target, low: row === 0 || (y - RULER + scroll.scrollTop) % ROW > 23 };
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    const { project } = get(), { frame, row, layer, target, low } = hit(e);
    canvas.setPointerCapture(e.pointerId);
    onSelect(frame, target, e);
    if (e.shiftKey || e.ctrlKey) return; // Picking several drawings, not dragging one.
    if (row < 0) drag = { scrub: true };
    else if (target && low && !(layer && layer.locked) && m.keyFrames(m.track(project, target)).includes(frame)) {
      drag = { keys: true, target, from: frame, to: frame, moved: false };
    }
    else if (layer && !layer.locked && layer.exposures.some((x) => x.start === frame && x.drawingId)) {
      drag = { layerId: layer.id, from: frame, to: frame, moved: false };
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const { frame } = hit(e);
    if (drag.scrub) return onSelect(frame, null);
    if (frame !== drag.to) { drag.to = frame; drag.moved = true; draw(); }
  });
  const finish = (e) => {
    const d = drag;
    drag = null;
    if (d && d.moved && e.type === "pointerup") d.keys ? onMoveKeys(d.target, d.from, d.to) : onMove(d.layerId, d.from, d.to);
    draw();
  };
  canvas.addEventListener("pointerup", finish);
  canvas.addEventListener("pointercancel", finish);
  scroll.addEventListener("scroll", draw);
  new ResizeObserver(draw).observe(scroll);

  // Scrolls just enough to keep the current frame in view.
  function reveal() {
    const x = get().frame * CELL, w = scroll.clientWidth;
    if (x < scroll.scrollLeft) scroll.scrollLeft = Math.max(0, x - CELL * 2);
    else if (x + CELL * 2 > scroll.scrollLeft + w) scroll.scrollLeft = x + CELL * 4 - w;
  }
  function zoom(factor) {
    CELL = Math.min(60, Math.max(5, Math.round(CELL * factor)));
    draw(); // Sets the new width first, so there is room to scroll.
    reveal(); draw();
  }
  return { draw, reveal, zoom };
}
Object.assign(m, { createTimeline, tintOf, timelineLook: LOOK });
})();
