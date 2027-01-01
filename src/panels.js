// The studio around the picture: menus, workspaces, panels that change size, and folding groups.
(function () {
const m = globalThis.Bonewire, { el, button, ask } = m, app = m.app, $ = (id) => document.getElementById(id);

// ---------- menus ----------
const press = (key) => document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
const DO = {
  key: press, click: (id) => $(id).click(), layout: (name) => useLayout(name), turn: (by) => m.turnView(Number(by)),
  tab: (name) => { if (app.settings.workspace === "beginner" && name !== "swap" && name !== "notes") app.changeSetting("workspace", "professional"); if (app.cameraPicked && name !== "motion") app.pick(app.layerId); app.showTab(name); app.refresh(); },
  camera: () => { app.pick("camera"); app.refresh(); }, guides: () => $("guidesMenu").showPopover(), shortcuts: () => $("shortcuts").showPopover(), about: () => $("openTerms").click(), film: () => $("introAgain").click(),
};
for (const b of document.querySelectorAll("[data-do]")) b.addEventListener("click", () => {
  const [name, value] = b.dataset.do.split(/:(.*)/s);
  if (m.edits[name]) return m.edits[name]();
  DO[name](value);
});
const tops = [...document.querySelectorAll(".menutop")], menuOf = (b) => $(b.getAttribute("popovertarget")), opened = () => tops.find((b) => menuOf(b).matches(":popover-open"));
for (const b of tops) {
  const menu = menuOf(b);
  menu.addEventListener("beforetoggle", (e) => { b.classList.toggle("active", e.newState === "open"); if (e.newState === "open") { const r = b.getBoundingClientRect(); menu.style.left = r.left + "px"; menu.style.top = r.bottom + "px"; } });
  b.addEventListener("pointerenter", () => { const now = opened(); if (now && now !== b) { menuOf(now).hidePopover(); menu.showPopover(); } });
}
// Arrow keys walk through an open menu and its neighbours.
document.addEventListener("keydown", (e) => {
  const b = opened();
  if (!b || !e.key.startsWith("Arrow")) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1;
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") { const next = tops[(tops.indexOf(b) + step + tops.length) % tops.length]; menuOf(b).hidePopover(); menuOf(next).showPopover(); next.focus(); return; }
  const items = [...menuOf(b).querySelectorAll("button:not(:disabled)")], at = items.indexOf(document.activeElement);
  items[(at + step + items.length) % items.length].focus();
}, true);

// ---------- workspaces ----------
// side: the tab on the right. drawer: the panel under the timeline. foot and width: panel sizes.
const LAYOUTS = {
  drawing: { name: "Drawing", side: "colors", drawer: null, foot: 150, width: 300, strip: false, tool: "brush" },
  animation: { name: "Animation", side: "motion", drawer: null, foot: 300, width: 280, strip: true, sheet: false },
  sheet: { name: "Exposure sheet", side: "colors", drawer: null, foot: 330, width: 260, strip: false, sheet: true },
  camera: { name: "Camera", side: "motion", drawer: null, foot: 190, width: 300, strip: false, camera: true },
  audio: { name: "Audio", side: "swap", drawer: "notes", foot: 240, width: 260, strip: false, audio: true },
  effects: { name: "Effects", side: "layer", drawer: "effects", foot: 150, width: 300, strip: false },
};
const own = () => m.recall("bonewire-layouts", []);
const all = () => [...Object.entries(LAYOUTS), ...own().map((l) => ["own:" + l.name, l])];
function size() {
  document.documentElement.style.setProperty("--side", app.settings.sideWidth + "px");
  document.documentElement.style.setProperty("--foot", app.settings.footHeight + "px");
}
function showLayouts() {
  $("layout").replaceChildren(...all().map(([id, l]) => el("option", { value: id, text: l.name })));
  $("layout").value = app.settings.layout;
  $("layoutList").replaceChildren(...all().map(([id, l]) => button((id === app.settings.layout ? "● " : "") + l.name, () => useLayout(id))));
}
function useLayout(id) {
  const l = (all().find(([k]) => k === id) || [])[1];
  if (!l || !app.ready()) return showLayouts();
  if (app.settings.workspace === "beginner") app.changeSetting("workspace", "professional");
  for (const [k, v] of [["layout", id], ["sideWidth", l.width], ["footHeight", l.foot], ["showStrip", !!l.strip]]) app.changeSetting(k, v);
  if (!!l.sheet !== !$("sheet").hidden) m.toggleSheet();
  if (l.camera) app.pick("camera"); else if (app.cameraPicked) app.pick(app.layerId);
  if (l.tool) app.setTool(l.tool);
  app.closeDrawer(); if (l.drawer) app.showTab(l.drawer);
  app.showTab(l.side);
  size(); showLayouts(); app.placeStage(); app.refresh();
  if (l.audio) { const g = $("gridScroll"); g.scrollTop = g.scrollHeight; }
}
$("layout").addEventListener("change", (e) => { useLayout(e.target.value); e.target.blur(); });
$("saveLayout").addEventListener("click", () => {
  const name = el("input", { id: "layoutName", type: "text", maxLength: 24, value: "My workspace" }), box = m.dialog("layoutAsk", "Save this layout", "small");
  box.append(el("h2", { text: "Save this layout" }), el("p", { text: "Keeps the panel sizes and open tabs under a name of your own." }), el("label", {}, "Name", name), el("div", { class: "choices" }, button("Cancel", () => box.close(), { class: "pill" }), button("Save", () => {
    const n = name.value.trim(); box.close();
    if (!n) return;
    const tab = (bar) => { const b = $(bar).querySelector(".active"); return b ? b.dataset.tab : null; };
    m.store("bonewire-layouts", [...own().filter((x) => x.name !== n), { name: n, side: tab("sideTabs") || "colors", drawer: tab("drawerTabs"), foot: app.settings.footHeight, width: app.settings.sideWidth, strip: app.settings.showStrip, sheet: !$("sheet").hidden, camera: app.cameraPicked }].slice(-12));
    app.changeSetting("layout", "own:" + n); showLayouts();
  }, { id: "layoutSave", class: "pill main" })));
  box.addEventListener("close", () => box.remove()); box.showModal(); name.select();
});
$("resetLayout").addEventListener("click", async () => {
  const id = app.settings.layout;
  if (id.startsWith("own:") && await ask(`Delete the layout "${id.slice(4)}"?`, "You can also keep it and only put the panels back.", [["Only put them back", false, true], ["Delete it", true]])) { m.store("bonewire-layouts", own().filter((l) => "own:" + l.name !== id)); return useLayout("drawing"); }
  useLayout(id);
});

// ---------- dragging the edges of the panels ----------
for (const [id, key, axis, way] of [["splitSide", "sideWidth", "clientX", -1], ["splitFoot", "footHeight", "clientY", -1]]) {
  const bar = $(id);
  bar.addEventListener("pointerdown", (e) => {
    e.preventDefault(); bar.setPointerCapture(e.pointerId);
    const from = e[axis], was = app.settings[key], most = key === "footHeight" ? innerHeight * 0.6 : innerWidth * 0.45;
    const move = (q) => { app.settings[key] = Math.round(Math.min(most, Math.max(key === "footHeight" ? 110 : 240, was + (q[axis] - from) * way))); size(); };
    bar.addEventListener("pointermove", move);
    bar.addEventListener("pointerup", () => { bar.removeEventListener("pointermove", move); app.changeSetting(key, app.settings[key]); app.timeline.draw(); }, { once: true });
  });
  bar.addEventListener("keydown", (e) => { const by = { ArrowUp: 16, ArrowLeft: 16, ArrowDown: -16, ArrowRight: -16 }[e.key]; if (by) { e.preventDefault(); e.stopPropagation(); app.changeSetting(key, app.settings[key] + by); size(); app.timeline.draw(); } });
}

// ---------- groups that fold ----------
const row = (id) => { let e = $(id); while (e.parentElement && !e.parentElement.matches(".panel, #toolPanel")) e = e.parentElement; return e; };
function group(title, ids, open = true) {
  const parts = [...new Set(ids.map(row))], key = "bonewire-fold-" + title, box = el("details", { class: "fold", open: m.recall(key, open) }, el("summary", { text: title }));
  parts[0].before(box); box.append(...parts);
  box.addEventListener("toggle", () => m.store(key, box.open));
}
group("Layer", ["layerName", "parent", "distance", "blend", "keepSize"]);
group("Clipping", ["masked", "maskMore"]);
group("Trail and shadow", ["trailKind", "trailFields", "groundOn", "groundFields"], false);
group("Joint", ["limitOn", "limitFields"], false);
group("Character colors", ["ruleOn", "ruleColors"], false);
group("Particles", ["pOn", "particleFields"], false);
group("Position and size", ["animate", "motion", "showPathRow", "armRow", "betweenRow", "cameraMore"]);
group("Keyframes", ["prevKey", "ease", "curve"]);
group("Saved movements", ["clipBox"], false);

// ---------- tools that are other tools in disguise ----------
$("pencilTool").addEventListener("click", () => { app.setTool("brush"); app.pickPreset("Pencil"); mark(); });
$("cameraTool").addEventListener("click", () => { app.pick("camera"); app.refresh(); });
function mark() {
  const pencil = app.tool === "brush" && app.brushName() === "pencil";
  $("pencilTool").classList.toggle("active", pencil); $("cameraTool").classList.toggle("active", app.cameraPicked && app.tool === "move");
  document.querySelector("[data-tool=brush]").classList.toggle("active", app.tool === "brush" && !pencil);
  document.querySelector("#tools [data-tool=move]").classList.toggle("active", app.tool === "move" && !app.cameraPicked);
}
for (const id of ["tools", "presets"]) $(id).addEventListener("click", () => setTimeout(mark));
window.addEventListener("keydown", () => setTimeout(mark));

// ---------- shadow puppet choices and safe areas ----------
$("safeAreas").addEventListener("click", () => app.changeSetting("safe", !app.settings.safe));
$("shadowOptions").addEventListener("click", () => {
  const s = app.settings, box = m.dialog("shadowBox", "Shadow Puppet Mode", "small"), pick = (id, key, list) => el("select", { id, onchange: (e) => app.changeSetting(key, key === "shadowAll" ? e.target.value === "all" : e.target.value) }, list.map(([v, t]) => el("option", { value: v, text: t, selected: String(s[key] === true ? "all" : s[key] === false ? "one" : s[key]) === v })));
  box.append(el("h2", { text: "Shadow Puppet Mode" }), el("p", { text: "Shows characters as solid shapes, so you can judge poses and movement. Your colors are not changed. In Preview Mode the whole animation plays this way." }),
    el("label", {}, "Which layers", pick("shadowWhich", "shadowAll", [["one", "This character"], ["all", "The whole scene"]])), el("label", {}, "Behind them", pick("shadowBehind", "shadowBack", [["paper", "Plain paper"], ["scene", "The scene's background"]])),
    el("label", { class: "colorpick" }, "Shape color ", el("input", { id: "shadowTint", type: "color", value: s.shadowColor, oninput: (e) => app.changeSetting("shadowColor", e.target.value) })),
    el("div", { class: "choices" }, button("Turn it on or off", () => press2("k"), { id: "shadowToggle", class: "pill" }), button("Done", () => box.close(), { id: "shadowDone", class: "pill main" })));
  const press2 = () => { box.close(); $("shadowView").click(); };
  box.addEventListener("close", () => box.remove()); box.showModal();
});

app.onRefresh(() => {
  const p = app.project;
  $("sceneInfo").textContent = `${p.width} × ${p.height}   ${p.fps} FPS   ${(p.frameCount / p.fps).toFixed(1)} s`;
  mark();
});
size(); showLayouts(); mark();
if (app.settings.layout === "sheet") app.settings.layout = "drawing"; // The sheet starts closed.
})();
