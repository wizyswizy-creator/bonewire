// The timeline grid. Only the cells on screen are drawn, so long scenes stay fast.
(function () {
const m = globalThis.Bonewire;
const CELL = 18, ROW = 30, RULER = 26;

// Rows from the top: the camera, the layers (front first), then the sound if there is one.
// get() returns { project, frame, layerId, camera, wave }. The other functions report what the user did.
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
    const { project, frame, layerId, camera, wave } = get();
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
    c.fillStyle = "#1e2023"; c.fillRect(0, 0, w, h);
    const first = Math.floor(left / CELL), last = Math.min(project.frameCount - 1, Math.ceil((left + w) / CELL));
    const X = (f) => f * CELL - left;

    const backing = (y, active) => {
      c.fillStyle = active ? "#2c3340" : "#26282c";
      c.fillRect(X(0), y, project.frameCount * CELL, ROW - 1);
      c.strokeStyle = "#363940"; c.lineWidth = 1; c.beginPath();
      for (let f = first; f <= last + 1; f++) { c.moveTo(X(f) - 0.5, y); c.lineTo(X(f) - 0.5, y + ROW - 1); }
      c.stroke();
    };
    backing(RULER - top, camera);
    diamonds(project.camera, "camera", RULER - top + ROW / 2, X);
    if (project.audio) {
      const y = RULER + (rowCount(project) - 1) * ROW - top, per = m.WAVE_PER_FRAME;
      backing(y, false);
      c.fillStyle = "#6fbf8f";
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
        c.fillStyle = layer.id === layerId ? "#4a7fd4" : "#56657e";
        c.fillRect(X(e.start) + 1, y + 3, (end - e.start) * CELL - 3, 16);
        c.fillStyle = "#fff"; c.strokeStyle = "#fff";
        c.beginPath(); c.arc(X(e.start) + CELL / 2, y + 11, 3.5, 0, 7);
        if (empty) c.stroke(); else c.fill();
        if (end - e.start > 1) c.fillRect(X(e.start) + CELL, y + 10.5, (end - e.start - 1) * CELL - 7, 1);
        c.globalAlpha = 1;
      });
      if (drag && !drag.keys && drag.moved && drag.layerId === layer.id) {
        c.strokeStyle = "#ffd479"; c.lineWidth = 2; c.strokeRect(X(drag.to) + 1, y + 3, CELL - 3, 16);
      }
      diamonds(layer, layer.id, y + 24, X);
    });

    c.fillStyle = "#1e2023"; c.fillRect(0, 0, w, RULER);
    c.fillStyle = "#ff7a59"; c.globalAlpha = 0.22; c.fillRect(X(frame), RULER, CELL - 1, h); c.globalAlpha = 1;
    c.fillRect(X(frame), 3, CELL - 1, RULER - 6);
    c.font = "11px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    for (let f = first; f <= last; f++) {
      const label = f === 0 || (f + 1) % 5 === 0;
      if (!label && f !== frame) { c.fillStyle = "#555a63"; c.fillRect(X(f) + CELL / 2, RULER - 7, 1, 4); continue; }
      if (f !== frame && Math.abs(f - frame) === 1 && f > 98) continue;
      c.fillStyle = f === frame ? "#1b1b1b" : "#a3a7ae";
      c.fillText(String(f + 1), X(f) + CELL / 2, RULER / 2);
    }
  }

  function hit(e) {
    const { project } = get(), r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left + scroll.scrollLeft, y = e.clientY - r.top;
    const frame = Math.min(project.frameCount - 1, Math.max(0, Math.floor(x / CELL)));
    const row = y < RULER ? -1 : Math.floor((y - RULER + scroll.scrollTop) / ROW);
    const layer = row > 0 ? project.layers[project.layers.length - row] : undefined;
    const target = row === 0 ? "camera" : layer ? layer.id : null;
    return { frame, row, layer, target, low: row === 0 || (y - RULER + scroll.scrollTop) % ROW > 19 };
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    const { project } = get(), { frame, row, layer, target, low } = hit(e);
    canvas.setPointerCapture(e.pointerId);
    onSelect(frame, target);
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
  return { draw, reveal };
}
m.createTimeline = createTimeline;
})();
