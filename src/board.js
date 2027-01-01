// The reference board (pictures to look at while drawing), and the pen and speed check.
(function () {
const m = globalThis.Bonewire, { el, button, ask } = m, app = m.app, $ = (id) => document.getElementById(id);

// ---------- the reference board ----------
// Kept on this computer, apart from the animation, so it never ends up in a video.
const board = el("div", { id: "board", hidden: true }), view = el("canvas", { id: "boardPicture", title: "Drag to look around, use the wheel to zoom, and click to take a color" });
let list = [], at = 0, image = null, look = { zoom: 1, x: 0, y: 0, flip: false };
const loaded = m.library.board().then((old) => { list = old || []; }).catch(() => {});
const save = () => m.library.saveBoard(list).catch(() => app.warn("The reference pictures could not be saved"));
function draw() {
  const r = view.getBoundingClientRect(), c = view.getContext("2d");
  view.width = Math.max(1, r.width); view.height = Math.max(1, r.height);
  $("boardCount").textContent = list.length ? `${at + 1} / ${list.length}` : "";
  if (!image) { c.fillStyle = "#8a9096"; c.font = "13px system-ui"; c.textAlign = "center"; c.fillText("Add a model sheet or a photo", view.width / 2, view.height / 2); return; }
  const k = Math.min(view.width / image.naturalWidth, view.height / image.naturalHeight) * look.zoom;
  c.translate(view.width / 2 + look.x, view.height / 2 + look.y); c.scale(look.flip ? -k : k, k); c.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
}
async function open(i) {
  at = Math.max(0, Math.min(list.length - 1, i)); image = null; look = { zoom: 1, x: 0, y: 0, flip: false };
  if (list[at]) { const img = new Image(); img.src = list[at]; await img.decode().catch(() => {}); if (img.naturalWidth) image = img; }
  draw();
}
const file = el("input", { type: "file", id: "boardFile", accept: "image/png,image/jpeg,image/webp,image/gif", hidden: true, onchange: async () => {
  const f = file.files[0]; file.value = "";
  if (!f) return;
  if (f.size > 20e6) return app.warn("That picture is too big. The limit is 20 MB");
  if (list.length >= 30) return app.warn("The board holds 30 pictures. Remove one first");
  await loaded;
  list.push(await app.readFile(f)); save(); open(list.length - 1);
} });
const head = el("div", { class: "board-head" }, el("b", { text: "Reference" }), el("span", { id: "boardCount", class: "hint" }), el("span", { class: "grow" }),
  button("", () => open((at + list.length - 1) % Math.max(1, list.length)), { class: "plain", icon: "prev", title: "Previous", ariaLabel: "Previous picture" }), button("", () => open((at + 1) % Math.max(1, list.length)), { class: "plain", icon: "next", title: "Next", ariaLabel: "Next picture" }),
  button("", () => { look.flip = !look.flip; draw(); }, { id: "boardFlip", class: "plain", icon: "flip", title: "Flip", ariaLabel: "Flip" }), button("", () => file.click(), { class: "plain", icon: "plus", title: "Add a picture", ariaLabel: "Add a picture" }),
  button("", async () => { if (list.length && await ask("Remove this reference picture?", "It only leaves the board. The file on your computer stays.", [["Keep it", false, true], ["Remove", true]])) { list.splice(at, 1); save(); open(at); } }, { class: "plain", icon: "trash", title: "Remove", ariaLabel: "Remove picture" }), button("", () => toggle(), { id: "boardClose", class: "plain", icon: "close", title: "Close", ariaLabel: "Close" }));
board.append(head, view, file);
$("stageWrap").append(board);
new ResizeObserver(() => { if (!board.hidden) draw(); }).observe(board);
head.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button")) return;
  const x = e.clientX - board.offsetLeft, y = e.clientY - board.offsetTop, w = $("stageWrap");
  head.setPointerCapture(e.pointerId);
  const move = (q) => { board.style.left = Math.max(0, Math.min(w.clientWidth - 60, q.clientX - x)) + "px"; board.style.top = Math.max(0, Math.min(w.clientHeight - 34, q.clientY - y)) + "px"; };
  head.addEventListener("pointermove", move); head.addEventListener("pointerup", () => head.removeEventListener("pointermove", move), { once: true });
});
view.addEventListener("wheel", (e) => { e.preventDefault(); e.stopPropagation(); look.zoom = Math.min(20, Math.max(0.2, look.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); draw(); });
view.addEventListener("pointerdown", (e) => {
  if (e.button) return;
  view.setPointerCapture(e.pointerId);
  const x = e.clientX - look.x, y = e.clientY - look.y, from = [e.clientX, e.clientY]; let moved = false;
  const move = (q) => { if (Math.hypot(q.clientX - from[0], q.clientY - from[1]) > 3) moved = true; if (moved) { look.x = q.clientX - x; look.y = q.clientY - y; draw(); } };
  view.addEventListener("pointermove", move);
  view.addEventListener("pointerup", (q) => {
    view.removeEventListener("pointermove", move);
    if (moved || !image || !app.ready()) return;
    const r = view.getBoundingClientRect(), d = view.getContext("2d").getImageData(Math.floor(q.clientX - r.left), Math.floor(q.clientY - r.top), 1, 1).data;
    if (!d[3]) return;
    const hex = "#" + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, "0")).join(""), near = app.project.palette.find((s) => m.colorDistance(s.color, hex) < 6);
    if (near) app.setSwatch(near.id); else { const a = m.addSwatch(app.project, "Reference color", hex); app.commit(a.project); app.setSwatch(a.swatchId); }
    app.warn("Took a color from the reference");
  }, { once: true });
});
async function toggle() {
  board.hidden = !board.hidden;
  await loaded;
  if (!board.hidden) open(at);
}
$("openBoard").addEventListener("click", toggle);

// ---------- the pen and speed check ----------
const box = m.dialog("penBox", "Pen and speed check");
// Saves and reads 8 MB in the app's own storage, then removes it.
async function storageSpeed() {
  const data = new Uint8Array(8e6).map((_, i) => i * 31), t = performance.now();
  await m.library.saveClip({ id: "speed-check", name: "", at: 0, parts: [], length: 0, data });
  const saved = performance.now(); await m.library.clips(); const read = performance.now(); await m.library.deleteClip("speed-check");
  return { save: 8 / ((saved - t) / 1000), load: 8 / ((read - saved) / 1000) };
}
// How long one Full HD frame with 6 painted layers and a blur takes.
function drawSpeed() {
  let p = m.createProject({ width: 1920, height: 1080, layers: 6 });
  for (const [i, l] of p.layers.entries()) p = m.addItem(p, l.id, 0, { type: "stroke", swatchId: p.palette[i].id, size: 120, points: Array.from({ length: 60 }, (_, k) => ({ x: k * 32, y: 200 + i * 130 + Math.sin(k / 6) * 90, pressure: 1 })) });
  p = m.setValues(p, p.layers[2].id, 0, { blur: 6 });
  const c = m.makeCanvas(1920, 1080).getContext("2d"), draw = () => { m.renderFrame(c, p, 0, "#fff"); c.getImageData(0, 0, 1, 1); };
  draw();
  const t = performance.now(); let n = 0;
  while (performance.now() - t < 500) { draw(); n++; }
  return (performance.now() - t) / n;
}
m.openPenTest = () => new Promise((resolve) => {
  const pad = el("canvas", { id: "penPad", width: 560, height: 190 }), c = pad.getContext("2d"), say = el("p", { id: "penSay", text: "Draw here with your pen, pressing softly and then hard." }), result = el("div", { id: "speedResult", class: "facts" });
  let low = 1, high = 0, last = null, seen = "";
  c.fillStyle = "#fff"; c.fillRect(0, 0, 560, 190);
  const draw = (e) => {
    const r = pad.getBoundingClientRect(), p = { x: ((e.clientX - r.left) * 560) / r.width, y: ((e.clientY - r.top) * 190) / r.height };
    if (e.buttons) {
      if (last) { c.strokeStyle = "#1b1b1b"; c.lineCap = "round"; c.lineWidth = 1 + (e.pointerType === "pen" ? e.pressure : 0.4) * 22; c.beginPath(); c.moveTo(last.x, last.y); c.lineTo(p.x, p.y); c.stroke(); }
      last = p; if (e.pointerType === "pen" && e.pressure > 0) { low = Math.min(low, e.pressure); high = Math.max(high, e.pressure); }
    }
    seen = e.pointerType;
    say.textContent = seen !== "pen" ? "This is a mouse or a finger. If you used a pen, turn on Windows Ink in your tablet's own settings, then try again."
      : high - low > 0.25 ? `Your pen works. Pressure ${Math.round(low * 100)}% to ${Math.round(high * 100)}%${e.tiltX || e.tiltY ? `, tilt ${e.tiltX}° and ${e.tiltY}°` : ""}${e.buttons & 2 ? ", side button pressed" : ""}.` : "Pen found. Press softly and then hard to check the pressure.";
  };
  pad.addEventListener("pointerdown", (e) => { pad.setPointerCapture(e.pointerId); last = null; draw(e); }); pad.addEventListener("pointermove", draw); pad.addEventListener("contextmenu", (e) => e.preventDefault());
  const go = button("Check the speed", async () => {
    go.disabled = true; result.textContent = "Checking…"; await new Promise((r) => setTimeout(r, 60));
    try {
      const ms = drawSpeed(), s = await storageSpeed(), room = await navigator.storage?.estimate?.().catch(() => null), cores = navigator.hardwareConcurrency;
      const rows = [["Drawing a Full HD frame", `${ms.toFixed(1)} ms`], ["Saving", `${Math.round(s.save)} MB a second`], ["Opening", `${Math.round(s.load)} MB a second`], ["Processor threads", String(cores)], ...(room ? [["Room for your animations", `about ${Math.round((room.quota - room.usage) / 1e9)} GB`]] : [])];
      result.replaceChildren(...rows.flatMap(([a, b]) => [el("dt", { text: a }), el("dd", { text: b })]));
      advice.textContent = ms < 16 ? "This computer is fast enough for Full HD at 60 FPS." : ms < 41 ? "Full HD at 24 FPS should play smoothly. Use fewer blurred layers for 60 FPS." : "Full HD may play slowly here. HD (1280 × 720) will feel better, and the exported video is always at full speed.";
    } catch { result.textContent = "The check could not finish."; }
    go.disabled = false;
  }, { id: "speedGo", class: "pill" }), advice = el("p", { id: "speedAdvice" });
  box.replaceChildren(el("div", { class: "window-head" }, el("h2", { text: "Pen and speed check" }), button("Done", () => box.close(), { id: "penDone", class: "pill main" })), pad, say, go, result, advice);
  box.addEventListener("close", resolve, { once: true });
  box.showModal();
});
$("openPenTest").addEventListener("click", () => { if (app.ready()) m.openPenTest(); });

// ---------- which layers are slow ----------
// Average time for each layer over up to 12 frames, slowest first.
m.layerTimes = (p) => {
  const c = m.makeCanvas(p.width, p.height).getContext("2d"), frames = Array.from({ length: Math.min(12, p.frameCount) }, (_, i) => Math.floor((i * p.frameCount) / Math.min(12, p.frameCount)));
  return p.layers.filter((l) => l.visible).map((l) => {
    const go = () => { for (const f of frames) { c.setTransform(1, 0, 0, 1, 0, 0); m.drawLayer(c, p, l, f); } c.getImageData(0, 0, 1, 1); };
    go(); const t = performance.now(); go();
    return { id: l.id, name: l.name, ms: (performance.now() - t) / frames.length };
  }).sort((a, b) => b.ms - a.ms);
};
})();
