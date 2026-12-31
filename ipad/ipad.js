// The drawing page the iPad opens. Lines show here at once and are kept until the
// computer says it has them, so a dropped connection never loses one.
(function () {
const m = globalThis.Bonewire;
const $ = (id) => document.getElementById(id);
const pictureCanvas = $("picture"), inkCanvas = $("ink"), pic = pictureCanvas.getContext("2d"), ink = inkCanvas.getContext("2d");
const PALE = "#b9c4cc"; // Shows where the eraser went until the new picture arrives.

let ws = null, state = null, image = null, retry = 0, over = false;
let tool = "ink", size = 0, swatchId = null, finger = false;
let pen = null;                 // The line being drawn.
const unsent = [];              // Sent or waiting to be sent, and not confirmed yet.
let showing = [];               // Confirmed or not, but missing from the picture so far.
let place = { x: 0, y: 0, k: 1 };
let code = location.hash.slice(1).toUpperCase(), token = null;
try { token = sessionStorage.getItem("bonewire-token"); } catch { /* Private browsing: scan again after a reload. */ }
if (code) { token = null; history.replaceState(null, "", location.pathname); } // Keeps the code out of the address bar.
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

// ---------- connection ----------
function light(kind, text) { $("light").className = kind; $("note").textContent = text; }
function ask(text, form = true) {
  $("work").hidden = true; $("join").hidden = false;
  $("joinText").textContent = text; $("joinForm").hidden = !form;
}
const ENDINGS = {
  4001: "This drawing screen was opened somewhere else.", 4002: "The connection was turned off on the computer.",
  4003: "That code isn't right. Type the code shown on your computer.", 4004: "Type the new code shown on your computer, or scan it again.",
  4005: "Another device is waiting for an answer on the computer. Try again in a moment.", 4006: "The computer refused this connection.",
};
function connect() {
  clearTimeout(retry);
  if (ws) { ws.onclose = null; ws.close(); }
  over = false;
  const s = ws = new WebSocket(`ws://${location.host}/live`);
  s.binaryType = "arraybuffer";
  s.onopen = () => s.send(JSON.stringify(token ? { type: "hello", token } : { type: "hello", code }));
  s.onmessage = (e) => (typeof e.data === "string" ? hear(JSON.parse(e.data)) : newPicture(e.data));
  s.onclose = (e) => {
    if (ENDINGS[e.code]) {
      over = true; token = null; code = "";
      try { sessionStorage.removeItem("bonewire-token"); } catch { /* Nothing was kept. */ }
      const kept = unsent.length ? ` ${unsent.length} line${unsent.length > 1 ? "s are" : " is"} still waiting here and will be sent when you connect.` : "";
      return ask(ENDINGS[e.code] + kept);
    }
    if (state) light("wait", unsent.length ? "Reconnecting. Your lines are kept." : "Reconnecting…");
    else ask("Can't reach the computer. Check that both are on the same Wi-Fi. Trying again…", false);
    retry = setTimeout(connect, 1500);
  };
}
function hear(msg) {
  if (msg.type === "waiting") ask("Now click Allow on your computer.", false);
  if (msg.type === "welcome") {
    token = msg.token;
    try { sessionStorage.setItem("bonewire-token", token); } catch { /* Scan again after a reload. */ }
    $("join").hidden = true; $("work").hidden = false;
    light("on", "Connected");
    fit();
    for (const item of unsent) ws.send(JSON.stringify(item));
  }
  if (msg.type === "done") {
    const i = unsent.findIndex((x) => x.id === msg.id);
    if (i !== -1) unsent.splice(i, 1);
    if (!msg.ok) { showing = showing.filter((x) => x.id !== msg.id); redraw(); }
    light("on", msg.ok ? "Connected" : msg.reason);
  }
}
function send(item) {
  item.id = newId();
  unsent.push(item);
  if (ws && ws.readyState === 1 && !$("work").hidden) ws.send(JSON.stringify(item));
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && !over && (token || code) && (!ws || ws.readyState > 1)) connect(); });
$("joinForm").addEventListener("submit", (e) => {
  e.preventDefault();
  code = $("code").value.trim().toUpperCase();
  $("code").value = ""; $("code").blur();
  if (code) connect();
});

// ---------- the picture from the computer ----------
// Four bytes for the length of the details, the details, then the picture.
let order = 0, shown = 0;
async function newPicture(buffer) {
  const n = ++order, length = new DataView(buffer).getUint32(0);
  const next = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  const loaded = await createImageBitmap(new Blob([new Uint8Array(buffer, 4 + length)], { type: "image/png" }));
  if (n < shown) return; // A newer one was ready first.
  shown = n;
  const resized = !state || state.width !== next.width || state.height !== next.height;
  image = loaded; state = next;
  const inside = new Set(next.applied);
  showing = showing.filter((x) => !inside.has(x.id));
  if (!size) { size = next.size; tool = next.brush; $("size").value = size; $("sizeOut").value = size; }
  if (!next.palette.some((s) => s.id === swatchId)) swatchId = next.swatchId;
  showControls();
  if (resized) fit(); else redraw();
}
function fit() {
  if (!state) return;
  const box = $("page").getBoundingClientRect(), ratio = Math.min(3, window.devicePixelRatio || 1);
  if (!box.width) return;
  const k = Math.min((box.width - 16) / state.width, (box.height - 16) / state.height), w = state.width * k, h = state.height * k;
  place = { k };
  for (const c of [pictureCanvas, inkCanvas]) {
    c.width = Math.round(w * ratio); c.height = Math.round(h * ratio);
    c.style.width = w + "px"; c.style.height = h + "px";
    c.style.left = (box.width - w) / 2 + "px"; c.style.top = (box.height - h) / 2 + "px";
  }
  redraw();
}
const colorOf = (item) => (item.type === "erase" ? PALE : (state.palette.find((s) => s.id === item.swatchId) || { color: "#ff00ff" }).color);
// Sizes belong to the layer, so a layer that is shown smaller has thinner lines here too.
const asSeen = (item) => ({ ...item, size: item.size * state.scale });
function redraw() {
  if (!state || !image) return;
  pic.imageSmoothingQuality = "high";
  pic.drawImage(image, 0, 0, pictureCanvas.width, pictureCanvas.height);
  ink.setTransform(1, 0, 0, 1, 0, 0);
  ink.clearRect(0, 0, inkCanvas.width, inkCanvas.height);
  ink.setTransform(inkCanvas.width / state.width, 0, 0, inkCanvas.height / state.height, 0, 0);
  const here = (x) => x.type !== "fill" && x.frame === state.frame && x.layerId === state.layerId;
  for (const x of [...showing, ...(pen ? [pen.item] : [])]) if (here(x)) m.drawStroke(ink, asSeen(x), colorOf(x));
}
window.addEventListener("resize", fit);

// ---------- drawing ----------
const spot = (e) => {
  const r = inkCanvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / place.k, y: (e.clientY - r.top) / place.k, pressure: e.pointerType === "pen" ? Math.max(0.02, e.pressure) : 1 };
};
const neat = (p) => ({ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100, pressure: Math.round(p.pressure * 100) / 100 });
const page = $("page");
page.addEventListener("pointerdown", (e) => {
  if (!state || e.button) return;
  if (e.pointerType === "touch" && !finger) return; // A resting palm never draws.
  if (pen) {
    if (!(e.pointerType === "pen" && pen.kind === "touch")) return;
    pen = null; redraw(); // The Pencil wins over a finger that landed first.
  }
  if (state.locked) return light("on", "This layer is locked on the computer");
  if (state.hidden) return light("on", "This layer is hidden on the computer");
  e.preventDefault();
  const first = neat(spot(e)), where = { frame: state.frame, layerId: state.layerId, drawingId: state.drawingId };
  if (tool === "fill") return send({ type: "fill", ...where, swatchId, points: [first] });
  const item = { type: tool === "eraser" ? "erase" : "stroke", ...where, swatchId, size, points: [first] };
  if (tool === "pencil") { item.brush = "pencil"; item.seed = Math.floor(Math.random() * 1e6); }
  pen = { id: e.pointerId, kind: e.pointerType, item, last: first, follow: tool === "eraser" ? 1 : 1 - state.smooth / 100 };
  try { page.setPointerCapture(e.pointerId); } catch { /* The pen already lifted. */ }
  m.drawStroke(ink, asSeen(item), colorOf(item));
});
function add(p) {
  const pts = pen.item.points, end = pts[pts.length - 1];
  if (pts.length >= 20000 || Math.hypot(p.x - end.x, p.y - end.y) < 0.4) return;
  pts.push(neat(p));
  m.drawStroke(ink, asSeen(pen.item), colorOf(pen.item), pts.length - 1);
}
page.addEventListener("pointermove", (e) => {
  if (!pen || e.pointerId !== pen.id) return;
  const all = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
  for (const one of all.length ? all : [e]) {
    const p = spot(one), pts = pen.item.points, end = pts[pts.length - 1];
    add({ x: end.x + (p.x - end.x) * pen.follow, y: end.y + (p.y - end.y) * pen.follow, pressure: p.pressure });
    pen.last = p;
  }
});
page.addEventListener("pointerup", (e) => {
  if (!pen || e.pointerId !== pen.id) return;
  add(pen.last); // Finish where the pen lifted.
  const { item } = pen;
  pen = null;
  send(item);
  showing.push(item);
});
page.addEventListener("pointercancel", (e) => { if (pen && e.pointerId === pen.id) { pen = null; redraw(); } });
// Stops Safari from scrolling, zooming or treating short lines as handwriting.
for (const type of ["touchstart", "touchmove"]) page.addEventListener(type, (e) => e.preventDefault(), { passive: false });
for (const type of ["gesturestart", "dblclick", "contextmenu"]) document.addEventListener(type, (e) => e.preventDefault());

// ---------- buttons ----------
function showControls() {
  for (const b of document.querySelectorAll("[data-tool]")) b.classList.toggle("active", b.dataset.tool === tool);
  if (!state) return;
  $("colors").replaceChildren(...state.palette.map((s) => {
    const b = document.createElement("button");
    b.style.background = s.color; b.ariaLabel = s.name; b.className = s.id === swatchId ? "active" : "";
    b.addEventListener("click", () => { swatchId = s.id; showControls(); });
    return b;
  }));
  $("frame").textContent = `${state.frame + 1} / ${state.frameCount}`;
  $("onion").classList.toggle("active", state.onion);
}
for (const b of document.querySelectorAll("[data-tool]")) b.addEventListener("click", () => { tool = b.dataset.tool; showControls(); });
for (const b of document.querySelectorAll("[data-command]")) b.addEventListener("click", () => send({ type: "command", name: b.dataset.command }));
$("size").addEventListener("input", (e) => { size = Number(e.target.value); $("sizeOut").value = size; });
$("finger").addEventListener("click", (e) => { finger = !finger; e.target.classList.toggle("active", finger); e.target.ariaPressed = String(finger); });
const setSide = (left) => { $("work").classList.toggle("left", left); fit(); };
$("side").addEventListener("click", () => {
  const left = !$("work").classList.contains("left");
  try { localStorage.setItem("bonewire-side", left ? "left" : "right"); } catch { /* Lasts until the page closes. */ }
  setSide(left);
});
try { setSide(localStorage.getItem("bonewire-side") === "left"); } catch { /* Tools stay on the left edge. */ }
if (token || code) { ask("Connecting…", false); connect(); }
globalThis.bonewireTest = () => ({ unsent: unsent.length, showing: showing.length, state, connected: !!ws && ws.readyState === 1 });
})();
