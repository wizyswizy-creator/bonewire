// Onion skin choices, notes and bookmarks, the exposure sheet and the Finish Line.
(function () {
const m = globalThis.Bonewire, { el, button } = m, app = m.app, $ = (id) => document.getElementById(id);

// ---------- onion skin ----------
const PAIRS = [["Red and blue", "#e0413a", "#2f74e0"], ["Orange and blue (easier if you are color blind)", "#e07b00", "#0a6fb8"], ["Pink and green", "#d6317f", "#2c9a57"], ["Purple and yellow", "#7b3fd1", "#c99700"]];
$("onionPairs").append(...PAIRS.map(([name, past, next]) => button("", () => { app.changeSetting("onionPast", past); app.changeSetting("onionNext", next); }, { title: name, ariaLabel: name, style: `background:linear-gradient(90deg,${past} 50%,${next} 50%)` })));
for (const id of ["onionBefore", "onionAfter", "onionOpacity"]) $(id).addEventListener("input", (e) => app.changeSetting(id, Number(e.target.value)));
for (const id of ["onionPast", "onionNext"]) $(id).addEventListener("input", (e) => app.changeSetting(id, e.target.value));
$("onionReset").addEventListener("click", () => { for (const [k, v] of [["onionBefore", 1], ["onionAfter", 1], ["onionOpacity", 35], ["onionPast", PAIRS[0][1]], ["onionNext", PAIRS[0][2]]]) app.changeSetting(k, v); });
m.showOnion = () => {
  const s = app.settings;
  for (const id of ["onionBefore", "onionAfter", "onionOpacity", "onionPast", "onionNext"]) $(id).value = s[id];
  $("onionBeforeOut").value = s.onionBefore; $("onionAfterOut").value = s.onionAfter; $("onionOpacityOut").value = s.onionOpacity + "%";
  $("onionSame").hidden = m.colorDistance(s.onionPast, s.onionNext) > 150;
};

// ---------- notes and bookmarks ----------
const time = (f) => `Frame ${f + 1}`;
function markLine(list, n) {
  const text = el("input", { type: "text", maxLength: 300, value: n.text, ariaLabel: "Text", onchange: (e) => { const t = e.target.value.trim(); if (app.ready()) app.commit(t ? m.changeMark(app.project, list, n.id, { text: t }) : m.deleteMark(app.project, list, n.id)); } });
  return el("div", { class: "line" + (n.done ? " done" : "") },
    list === "notes" && el("input", { type: "checkbox", checked: n.done, title: "Done", ariaLabel: "Done", onchange: (e) => { if (app.ready()) app.commit(m.changeMark(app.project, list, n.id, { done: e.target.checked })); } }),
    button(time(n.frame), () => app.goTo(n.frame), { class: "pill" + (n.frame === app.frame ? " main" : ""), title: "Go to this frame" }), text,
    button("", () => { if (app.ready()) app.commit(m.deleteMark(app.project, list, n.id)); }, { class: "round", icon: "close", title: "Delete", ariaLabel: "Delete" }));
}
let shownMarks = null;
function showMarks() {
  const p = app.project, key = [p.notes, p.bookmarks, app.frame];
  if ($("notesPanel").hidden || (shownMarks && key.every((v, i) => v === shownMarks[i]))) return;
  shownMarks = key;
  for (const list of ["notes", "bookmarks"]) $(list + "List").replaceChildren(...(p[list].length ? p[list].map((n) => markLine(list, n)) : [el("p", { class: "hint", text: list === "notes" ? "Write what to fix or remember on this frame. Notes never show in your video." : "Name the important places, such as Jump or Punch, and get back to them with [ and ]." })]));
}
for (const list of ["notes", "bookmarks"]) $(list + "Form").addEventListener("submit", (e) => {
  e.preventDefault();
  const box = $(list + "Text");
  if (!app.ready() || !box.value.trim()) return;
  app.commit(m.addMark(app.project, list, app.frame, box.value));
  box.value = "";
});
m.jumpMark = (way) => {
  const all = app.project.bookmarks.map((b) => b.frame), to = way > 0 ? all.find((f) => f > app.frame) : all.filter((f) => f < app.frame).pop();
  if (to === undefined) return app.warn(all.length ? "No more bookmarks this way" : "There are no bookmarks yet. Add one under Notes");
  app.goTo(to);
};

// ---------- the exposure sheet ----------
// Frames go down and layers go across, like the paper sheets in animation studios.
const ROW = 22, sheet = $("sheet"), body = $("sheetBody");
let open = false, shown = "";
function showSheet() {
  if (!open) return;
  const p = app.project, layers = p.layers.slice().reverse(), first = Math.max(0, Math.floor(body.scrollTop / ROW) - 4), last = Math.min(p.frameCount, first + Math.ceil(body.clientHeight / ROW) + 9);
  const numbers = layers.map((l) => m.drawingNumbers(l)), current = app.layer(), columns = `52px repeat(${layers.length}, 74px) 70px minmax(120px, 1fr)`;
  $("sheetHead").style.gridTemplateColumns = columns;
  $("sheetHead").replaceChildren(el("span", { text: "Frame" }), ...layers.map((l) => el("span", { text: l.name, title: l.name, class: l.id === app.layerId ? "active" : "" })), el("span", { text: "Spacing", title: "How far the layer moves before this frame" }), el("span", { text: "Notes" }));
  const travel = [];
  for (let f = first; f < last; f++) travel.push(m.travelAt(p, current, f));
  const most = Math.max(1, ...travel), rows = [];
  for (let f = first; f < last; f++) {
    const row = el("div", { class: "sheet-row" + (f === app.frame ? " active" : "") + (f % p.fps === 0 ? " second" : ""), style: `top:${f * ROW}px;grid-template-columns:${columns}` }, el("span", { text: String(f + 1) }));
    layers.forEach((l, i) => {
      const x = l.exposures[m.exposureIndexAt(l, f)], starts = x && x.start === f, d = x && x.drawingId && p.drawings[x.drawingId];
      row.append(el("button", { type: "button", class: "cell" + (l.id === app.layerId ? " mine" : "") + (starts && d ? " starts" : ""), text: !x ? "" : starts ? (d ? numbers[i].get(x.drawingId) + (d.key ? " ◆" : "") : "×") : d ? "│" : "", data: { frame: f, layer: l.id }, ariaLabel: `${l.name}, frame ${f + 1}` }));
    });
    const note = [...p.bookmarks, ...p.notes].filter((n) => n.frame === f).map((n) => n.text).join(", ");
    row.append(el("span", {}, el("i", { class: "travel", style: `width:${(travel[f - first] / most) * 100}%` })), el("span", { class: "note", text: note, title: note }));
    rows.push(row);
  }
  $("sheetSpace").style.height = p.frameCount * ROW + "px";
  $("sheetSpace").replaceChildren(...rows);
  const id = app.drawingId(), key = `${app.frame} ${app.layerId} ${id}`;
  $("sheetNumber").value = id ? m.drawingNumbers(current).get(id) : ""; $("sheetNumber").disabled = !m.drawingNumbers(current).size;
  $("sheetKey").disabled = !id; $("sheetKey").classList.toggle("active", !!id && !!p.drawings[id].key);
  if (key !== shown) { // Follow the current frame.
    shown = key;
    const y = app.frame * ROW;
    if (y < body.scrollTop || y > body.scrollTop + body.clientHeight - ROW) body.scrollTop = y - body.clientHeight / 2;
  }
}
body.addEventListener("scroll", () => requestAnimationFrame(showSheet));
$("sheetSpace").addEventListener("click", (e) => { const c = e.target.closest("[data-frame]"); if (c && app.ready()) { app.pick(c.dataset.layer); app.goTo(Number(c.dataset.frame)); } });
$("sheetNumber").addEventListener("change", (e) => app.edit(() => {
  const hit = [...m.drawingNumbers(app.layer())].find(([, n]) => n === Number(e.target.value));
  if (hit) app.commit(m.substitute(app.project, app.layerId, app.frame, hit[0])); else { app.warn("This layer has no drawing with that number"); app.refresh(); }
}));
$("sheetKey").addEventListener("click", () => app.edit(() => { const id = app.drawingId(); if (id) app.commit(m.markKey(app.project, id, !app.project.drawings[id].key)); }));
m.toggleSheet = () => {
  if (app.settings.workspace === "beginner") return app.warn("The exposure sheet is in the Professional workspace. Switch at the top of the window");
  open = !open;
  sheet.hidden = !open; $("timeline").hidden = open; $("sheetButton").classList.toggle("active", open); $("sheetButton").ariaPressed = open;
  shown = "";
  if (open) showSheet(); else app.timeline.draw();
};
m.closeSheet = () => { if (open) m.toggleSheet(); };
$("sheetButton").addEventListener("click", m.toggleSheet);

// ---------- set hold ----------
for (const b of document.querySelectorAll("[data-hold]")) b.addEventListener("click", () => { $("holdCount").value = b.dataset.hold; app.actions.setHold(); });
$("holdCount").addEventListener("keydown", (e) => { if (e.key === "Enter") app.actions.setHold(); });

app.onRefresh(() => { showMarks(); showSheet(); });
$("drawerTabs").addEventListener("click", () => { shownMarks = null; showMarks(); });

// ---------- the Finish Line ----------
const finishBox = m.dialog("finish", "Finish Line");
// Looks for big changes in brightness that come more than three times in one second.
async function flashes(project) {
  await m.loadPictures(project);
  const k = 32 / project.width, full = m.makeCanvas(project.width, project.height), small = m.makeCanvas(32, Math.max(1, Math.round(project.height * k))), f2 = full.getContext("2d"), c = small.getContext("2d", { willReadFrequently: true });
  const changes = []; let before = null, way = 0;
  for (let f = 0; f < project.frameCount; f++) {
    m.renderFrame(f2, project, f, "#ffffff");
    c.drawImage(full, 0, 0, small.width, small.height);
    const d = c.getImageData(0, 0, small.width, small.height).data, now = new Float32Array(d.length / 4);
    for (let i = 0; i < now.length; i++) now[i] = (0.2126 * (d[i * 4] / 255) ** 2.2 + 0.7152 * (d[i * 4 + 1] / 255) ** 2.2 + 0.0722 * (d[i * 4 + 2] / 255) ** 2.2);
    if (before) {
      let up = 0, down = 0;
      for (let i = 0; i < now.length; i++) { const q = now[i] - before[i]; if (Math.abs(q) >= 0.1 && Math.min(now[i], before[i]) < 0.8) { if (q > 0) up++; else down++; } }
      const next = up > now.length / 4 ? 1 : down > now.length / 4 ? -1 : 0;
      if (next && next !== way) { changes.push(f); way = next; }
    }
    before = now;
    if (f % 20 === 19) await new Promise((r) => setTimeout(r));
  }
  // One flash is a change there and back, so seven changes are more than three flashes.
  const i = changes.findIndex((f, n) => n + 6 < changes.length && changes[n + 6] - f < project.fps);
  return i === -1 ? null : changes[i];
}
m.flashes = flashes;
$("openFinish").addEventListener("click", async () => {
  if (!app.ready()) return;
  if (app.playing) app.stop();
  const list = m.leftToDo(app.project), go = (t) => () => { if (t.layerId) app.pick(t.layerId); app.goTo(t.frame); finishBox.close(); };
  const flash = el("p", { id: "finishFlash", class: "hint", text: "Checking for fast flashes…" });
  finishBox.replaceChildren(el("div", { class: "window-head" }, el("h2", { text: "Finish Line" }), button("Done", () => finishBox.close(), { id: "finishDone", class: "pill main" })),
    el("p", { text: list.length ? "These may still need work. Skip anything you did on purpose." : "Nothing left to do. This animation is ready to export." }),
    el("div", { class: "list", id: "finishList" }, list.map((t) => el("div", { class: "line" }, el("span", { class: "say", text: t.text }), t.frame !== null && button("Show me", go(t), { class: "pill" })))), flash);
  const speed = el("div", { id: "finishSpeed" }), check = button("Which layers are slow?", () => {
    const list = m.layerTimes(app.project), room = 1000 / app.project.fps, all = list.reduce((n, l) => n + l.ms, 0);
    speed.replaceChildren(el("p", { text: all < room * 0.6 ? "Playback has plenty of time." : all < room ? "Playback is close to its limit on this computer." : "Playback is too slow on this computer. The exported video still has the right speed." }),
      ...list.slice(0, 6).map((l) => el("div", { class: "line heat" }, el("i", { style: `background:${l.ms < room * 0.15 ? "#45d483" : l.ms < room * 0.5 ? "#ffc445" : "#ff6a4d"}` }), el("span", { class: "say", text: l.name }), el("span", { class: "hint", text: l.ms.toFixed(1) + " ms" }))));
  }, { id: "finishSlow", class: "pill" });
  finishBox.append(check, speed);
  finishBox.showModal();
  const p = app.project, at = p.frameCount <= 2000 ? await flashes(p) : undefined;
  flash.className = at === null || at === undefined ? "hint" : "notice";
  flash.textContent = at === undefined ? "This animation is too long for the flash check." : at === null ? "No fast flashes found. This is a simple check, not a medical one."
    : `Fast flashes start near frame ${at + 1}. More than three flashes a second can cause seizures in some people. Slow them down, or put a warning on your video.`;
});
})();
