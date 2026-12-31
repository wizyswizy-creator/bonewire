// The brush maker with its test pad, the pose library, and colors that belong to a character.
(function () {
const m = globalThis.Bonewire, { el, button, ask } = m, app = m.app, $ = (id) => document.getElementById(id);

// ---------- brushes people make ----------
const isTip = (t) => t && ["softness", "texture", "spacing", "scatter", "pressure"].every((k) => Number.isFinite(t[k])) && (!t.mask || /^[0-9a-f]{256}$/.test(t.mask));
m.ownBrushes = () => m.recall("bonewire-brushes", []).filter((b) => b && typeof b.name === "string" && b.size >= 1 && isTip(b.tip));
const box = m.dialog("brushLab", "Brushes", "wide"), pad = el("canvas", { id: "testPad", width: 900, height: 420, ariaLabel: "Test pad. Draw here to try the brush." });
let now = null, drawn = null;
const SLIDERS = [["softness", "Soft edge", 0, 100], ["texture", "Rough texture", 0, 100], ["spacing", "Space between marks", 3, 200], ["scatter", "Scatter", 0, 200], ["pressure", "Pen pressure changes size", 0, 100]];
function clearPad() { const c = pad.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, pad.width, pad.height); }
// A real line with the real brush, but only on the pad. The animation is never touched.
pad.addEventListener("pointerdown", (e) => {
  if (e.button) return;
  pad.setPointerCapture(e.pointerId);
  const c = pad.getContext("2d"), at = (ev) => { const r = pad.getBoundingClientRect(); return { x: ((ev.clientX - r.left) * pad.width) / r.width, y: ((ev.clientY - r.top) * pad.height) / r.height, pressure: ev.pointerType === "pen" ? ev.pressure : 1 }; };
  const under = m.makeCanvas(pad.width, pad.height), ink = m.makeCanvas(pad.width, pad.height), i = ink.getContext("2d"), color = m.colorOf(app.project, app.swatchId), kind = now.kind;
  under.getContext("2d").drawImage(pad, 0, 0);
  const line = { size: now.size, points: [at(e)], ...app.brushParts(kind, now.tip) };
  const draw = (from) => { m.drawStroke(i, line, color, from); c.drawImage(under, 0, 0); c.globalAlpha = m.seeThrough(kind); c.drawImage(ink, 0, 0); c.globalAlpha = 1; };
  draw(0);
  const move = (ev) => { const from = line.points.length; for (const q of ev.getCoalescedEvents?.() || [ev]) line.points.push(at(q)); if (line.points.length > from) draw(from); };
  pad.addEventListener("pointermove", move);
  for (const end of ["pointerup", "pointercancel"]) pad.addEventListener(end, () => pad.removeEventListener("pointermove", move), { once: true });
});
// A 16 by 16 grid for drawing your own brush tip.
function tipGrid() {
  const grid = el("canvas", { id: "tipGrid", width: 160, height: 160, title: "Draw the shape of the tip. Right-click erases." }), c = grid.getContext("2d");
  const paint = () => { for (let k = 0; k < 256; k++) { c.fillStyle = `rgb(${[0, 1, 2].map(() => 255 - parseInt(now.tip.mask[k], 16) * 17)})`; c.fillRect((k % 16) * 10, (k >> 4) * 10, 10, 10); } };
  const put = (e) => { const r = grid.getBoundingClientRect(), x = Math.floor(((e.clientX - r.left) / r.width) * 16), y = Math.floor(((e.clientY - r.top) / r.height) * 16), k = y * 16 + x; if (x < 0 || y < 0 || x > 15 || y > 15) return; now.tip = { ...now.tip, mask: now.tip.mask.slice(0, k) + (e.buttons & 2 ? "0" : "f") + now.tip.mask.slice(k + 1) }; paint(); };
  grid.addEventListener("pointerdown", (e) => { grid.setPointerCapture(e.pointerId); put(e); });
  grid.addEventListener("pointermove", (e) => { if (e.buttons) put(e); });
  grid.addEventListener("pointerup", () => sample());
  grid.addEventListener("contextmenu", (e) => e.preventDefault());
  paint();
  return grid;
}
let view = null;
const sample = () => { if (view) app.sampleLine(view, now.kind, now.size * 1.6, m.colorOf(app.project, app.swatchId), now.tip); };
function showLab() {
  const mine = now.kind === "custom", saved = m.ownBrushes();
  const set = (k, v) => { now.tip = { ...now.tip, [k]: v }; sample(); };
  view = el("canvas", { id: "labPreview", width: 520, height: 104 });
  box.replaceChildren(
    el("div", { class: "window-head" }, el("h2", { text: mine ? "Make a brush" : "Test pad" }), button("Done", () => box.close(), { id: "labDone", class: "pill" })),
    el("div", { class: "columns" }, el("div", { class: "page" }, view,
      el("label", {}, "Size ", el("input", { id: "labSize", type: "range", min: 1, max: 80, value: now.size, oninput: (e) => { now.size = Number(e.target.value); sample(); } })),
      mine && [
        el("div", { class: "picks", id: "labShapes" }, [["round", "Round"], ["flat", "Flat"], ["square", "Square"], ["star", "Star"], ["own", "Draw my own"]].map(([k, t]) => button(t, () => { const { mask, ...rest } = now.tip; drawn = mask || drawn; now.tip = k === "own" ? { ...rest, mask: drawn || "0".repeat(256) } : { ...rest, shape: k }; showLab(); }, { class: (k === "own" ? !!now.tip.mask : !now.tip.mask && now.tip.shape === k) ? "active" : "" }))),
        now.tip.mask && tipGrid(),
        ...SLIDERS.map(([k, t, lo, hi]) => el("label", {}, t + " ", el("input", { data: { tip: k }, type: "range", min: lo, max: hi, value: Math.round(now.tip[k] * 100), oninput: (e) => set(k, Number(e.target.value) / 100) }))),
        el("div", { class: "row" }, el("input", { id: "labName", type: "text", maxLength: 18, placeholder: "Brush name", value: now.name || "" }), button("Save brush", () => {
          const name = $("labName").value.trim() || "My brush", list = [{ name, size: now.size, tip: now.tip }, ...saved.filter((b) => b.name !== name)].slice(0, 20);
          if (now.tip.mask && !/[1-9a-f]/.test(now.tip.mask)) return ask("The tip is empty", "Draw something in the small square first.", [["OK", 1, true]]);
          m.store("bonewire-brushes", list); app.useBrush("custom", now.size, now.tip); app.setTool("brush"); app.showPresets(); app.useBrush("custom", now.size, m.ownBrushes()[0].tip); box.close(); app.warn(`"${name}" is ready to draw with`);
        }, { id: "labSave", class: "pill main" })),
      ],
      saved.length > 0 && el("div", { class: "list" }, el("h3", { text: "My brushes" }), saved.map((b) => el("div", { class: "line" }, el("span", { class: "say", text: b.name }), button("Change", () => { now = { kind: "custom", ...structuredClone(b) }; showLab(); }, { class: "pill" }), button("", async () => {
        if (await ask(`Delete the brush "${b.name}"?`, "Lines you already drew with it stay the same.", [["Keep it", false, true], ["Delete", true]])) { m.store("bonewire-brushes", m.ownBrushes().filter((x) => x.name !== b.name)); if (app.brush.kind === "custom") app.useBrush("ink", 6); app.showPresets(); showLab(); app.refresh(); }
      }, { class: "round", icon: "trash", title: "Delete", ariaLabel: "Delete " + b.name }))))),
    el("div", { class: "aside big" }, pad, el("div", { class: "row" }, el("span", { class: "hint", text: "Draw here to try it. Nothing on this pad goes into your animation." }), button("Clear", clearPad, { id: "padClear", class: "pill" })))));
  sample();
}
function openLab(make) { if (!app.ready()) return; const b = app.brush; now = make ? { kind: "custom", size: 24, tip: { ...m.TIP } } : { ...b }; drawn = null; clearPad(); showLab(); box.showModal(); }
$("makeBrush").addEventListener("click", () => openLab(true));
$("testBrush").addEventListener("click", () => openLab(false));

// ---------- the pose library ----------
async function showPoses() {
  const list = await m.library.poses().catch(() => []);
  $("poses").replaceChildren(...list.map((p) => el("div", { class: "pose" }, button("", () => usePose(p), { title: `Use "${p.name}" here`, ariaLabel: `Use ${p.name}`, style: `background-image:url(${p.thumb})` }), el("span", { text: p.name, title: p.name }),
    button("", async () => { if (await ask(`Delete the pose "${p.name}"?`, "Drawings where you already used it stay the same.", [["Keep it", false, true], ["Delete", true]])) { await m.library.deletePose(p.id); showPoses(); } }, { class: "round", icon: "close", title: "Delete", ariaLabel: "Delete " + p.name }))));
}
$("savePose").addEventListener("click", async () => {
  const id = app.drawingId(), p = app.project, items = id ? p.drawings[id].items : [];
  if (!items.length) return app.warn("Go to a drawing with something in it first");
  const c = m.makeCanvas(120, (120 * p.height) / p.width), k = 120 / p.width, x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  await m.loadPictures(p);
  m.place(x, m.drawingImage(p, id), [k, 0, 0, k, 0, 0]);
  await m.library.savePose({ id: m.newId(), name: $("poseName").value.trim() || "Pose", at: Date.now(), items, colors: m.colorsOf(p, items), width: p.width, height: p.height, thumb: c.toDataURL() });
  $("poseName").value = "";
  await showPoses();
  app.warn("Saved. You can use this pose in any animation");
});
function usePose(pose) {
  app.edit(() => {
    const p = app.project, s = Math.min(p.width / pose.width, p.height / pose.height), t = [s, 0, 0, s, (p.width - pose.width * s) / 2, (p.height - pose.height * s) / 2];
    const r = m.bringItems(p, s === 1 && !t[4] && !t[5] ? pose.items : pose.items.map((it) => m.transformItem(it, t)), pose.colors), id = app.drawingId();
    // An empty drawing is filled. Otherwise the pose becomes a new drawing, so nothing is covered.
    const made = id && !r.project.drawings[id].items.length ? { project: r.project, frame: app.frame } : m.newDrawing(r.project, app.layerId, app.frame);
    app.commit(m.setItems(made.project, m.drawingAt(m.getLayer(made.project, app.layerId), made.frame), r.items), { frame: made.frame });
  });
}
showPoses();

// ---------- colors that belong to a character ----------
$("ruleOn").addEventListener("change", (e) => {
  if (!app.ready()) return app.refresh();
  const l = app.layer(), used = new Set(l.exposures.filter((x) => x.drawingId).flatMap((x) => app.project.drawings[x.drawingId].items.map((it) => it.swatchId)));
  app.commit(m.updateLayer(app.project, l.id, { colors: e.target.checked ? app.project.palette.filter((s) => used.has(s.id)).map((s) => s.id) : null }));
});
app.onRefresh(() => {
  const l = app.layer(), rule = l.colors;
  $("ruleOn").checked = !!rule; $("ruleColors").hidden = !rule;
  if (rule) $("ruleColors").replaceChildren(...app.project.palette.map((s) => button("", () => { if (app.ready()) app.commit(m.updateLayer(app.project, l.id, { colors: rule.includes(s.id) ? rule.filter((c) => c !== s.id) : [...rule, s.id] })); }, { class: rule.includes(s.id) ? "chip on" : "chip", title: s.name, ariaLabel: s.name, ariaPressed: String(rule.includes(s.id)), style: `--c:${s.color}` })));
});
})();
