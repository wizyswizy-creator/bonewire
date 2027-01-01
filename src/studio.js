// Panels for the animation tools in moves.js: poses, movements, camera, trails, shadows,
// moods, mirrors, looks, many drawings at once and mouths from sound.
(function () {
const m = globalThis.Bonewire, { el, button, ask } = m, app = m.app, $ = (id) => document.getElementById(id);
const change = (id, fn) => $(id).addEventListener("change", (e) => { if (app.ready()) fn(e.target); else app.refresh(); });
const number = (box, lo, hi, normal) => { const v = Number(box.value); return box.value !== "" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : normal; };
const family = () => m.familyOf(app.project, app.layerId).map((l) => l.id);
const layerSet = (changes) => app.commit(m.updateLayer(app.project, app.layerId, changes));

// ---------- choices that are kept like settings ----------
for (const box of document.querySelectorAll("[data-choice]")) box.addEventListener("change", () => app.changeSetting(box.dataset.choice, box.type === "checkbox" ? box.checked : box.tagName === "SELECT" ? box.value : number(box, 0, 100, 0)));

// ---------- the pose slider ----------
let sliding = null;
$("between").addEventListener("input", (e) => {
  const t = Number(e.target.value) / 100;
  if (!sliding) { if (!app.ready() || app.layer().locked) return; if (app.playing) app.stop(); sliding = app.preview(); app.hold(true); }
  $("betweenOut").value = e.target.value + "%";
  sliding.show(m.breakdown(sliding.original, family(), app.frame, t));
});
$("between").addEventListener("change", () => { if (!sliding) return; const s = sliding; sliding = null; app.hold(false); s.finish(false); });

// ---------- saved movements ----------
async function showClips() {
  const list = await m.library.clips().catch(() => []);
  $("clips").replaceChildren(...list.map((c) => el("div", { class: "line" }, el("span", { class: "say", text: c.name, title: `${c.length + 1} frames, ${c.parts.length} part${c.parts.length === 1 ? "" : "s"}` }),
    button("Use here", () => app.edit(() => app.commit(m.useClip(app.project, family(), c, app.frame, { times: Math.round(number($("clipTimes"), 1, 50, 1)), speed: number($("clipSpeed"), 0.25, 4, 1) }))), { class: "pill", title: "Puts the movement on this character, starting at this frame" }),
    button("", async () => { if (await ask(`Delete the movement "${c.name}"?`, "Animations that already use it stay the same.", [["Keep it", false, true], ["Delete", true]])) { await m.library.deleteClip(c.id); showClips(); } }, { class: "round", icon: "trash", title: "Delete", ariaLabel: "Delete " + c.name }))));
}
$("saveClip").addEventListener("click", async () => {
  const last = app.project.frameCount, from = Math.round(number($("clipFrom"), 1, last, 1)), to = Math.round(number($("clipTo"), 1, last, last));
  const clip = to > from && m.takeClip(app.project, family(), from - 1, to - 1, $("clipName").value.trim() || "Movement");
  if (!clip) return app.warn(to > from ? "There are no keyframes in those frames. Turn on Animate changes and move something first" : "To has to be after From");
  await m.library.saveClip({ ...clip, at: Date.now() });
  $("clipName").value = ""; showClips(); app.warn("Saved. You can use this movement in any animation");
});
showClips();

// ---------- camera ----------
const cam = (changes) => app.commit({ ...app.project, camera: { ...app.project.camera, ...changes } }), shake = () => app.project.camera.shake || { drift: 0, hits: [] };
const setShake = (s) => cam({ shake: s.drift || s.hits.length ? s : null });
change("drift", (b) => setShake({ ...shake(), drift: Number(b.value) }));
$("drift").addEventListener("input", (e) => { $("driftOut").value = e.target.value; });
$("addHit").addEventListener("click", () => { if (!app.ready()) return; const s = shake(); setShake({ ...s, hits: [...s.hits.filter((h) => h.frame !== app.frame), { frame: app.frame, power: Math.round(app.project.width / 40), length: Math.max(3, Math.round(app.project.fps * 0.7)) }].sort((a, b) => a.frame - b.frame) }); app.warn("Play it to see the camera shake"); });
const hitHere = () => shake().hits.findLast((h) => h.frame <= app.frame && app.frame < h.frame + h.length);
$("removeHit").addEventListener("click", () => { const h = hitHere(); if (app.ready() && h) setShake({ ...shake(), hits: shake().hits.filter((x) => x !== h) }); });
change("focusOn", (b) => cam({ focus: b.checked ? { distance: 0, amount: 3 } : null }));
for (const [id, k, lo, hi] of [["focusDistance", "distance", -900, 9000], ["focusAmount", "amount", 0, 20]]) change(id, (b) => cam({ focus: { ...app.project.camera.focus, [k]: number(b, lo, hi, 0) } }));

// ---------- trails, clipping, ground shadow, limits, particles ----------
change("maskInvert", (b) => layerSet({ maskInvert: b.checked }));
change("maskSoft", (b) => layerSet({ maskSoft: number(b, 0, 60, 0) }));
change("trailKind", (b) => layerSet({ trail: b.value ? { ...(b.value === "smear" ? { count: 4, gap: 2, strength: 0.6 } : { count: 4, gap: 1, strength: 0.6 }), kind: b.value } : null }));
for (const [id, k, lo, hi, per] of [["trailCount", "count", 1, 12, 1], ["trailGap", "gap", 1, 12, 1], ["trailStrength", "strength", 5, 95, 100]]) change(id, (b) => layerSet({ trail: { ...app.layer().trail, [k]: Math.round(number(b, lo, hi, lo)) / per } }));
// The shadow belongs to the top layer of the character, so every part shares one shadow.
const root = () => m.rootOf(app.project, app.layer()), setRoot = (changes) => app.commit(m.updateLayer(app.project, root().id, changes));
change("groundOn", (b) => {
  if (!b.checked) return setRoot({ ground: null });
  // The ground starts under the lowest painted place of the character.
  let low = -Infinity; const p = app.project, f = app.frame;
  for (const l of m.familyOf(p, app.layerId)) { const id = m.drawingAt(l, f), box = id && m.itemBounds(p.drawings[id].items); if (box) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) low = Math.max(low, m.apply(m.worldMatrix(p, l, f), { x: box.x + box.w * x, y: box.y + box.h * y }).y); }
  setRoot({ ground: { y: Math.round(low === -Infinity ? p.height * 0.85 : low), length: 0.35, lean: 0.6, dark: 0.35, soft: 6 } });
});
for (const [id, k, lo, hi, per] of [["groundY", "y", -8000, 16000, 1], ["groundLength", "length", -2, 2, 1], ["groundLean", "lean", -3, 3, 1], ["groundDark", "dark", 5, 90, 100], ["groundSoft", "soft", 0, 40, 1]]) change(id, (b) => setRoot({ ground: { ...root().ground, [k]: number(b, lo, hi, 0) / per } }));
change("limitOn", (b) => layerSet({ limits: b.checked ? [-90, 90] : null }));
for (const [id, i] of [["limitLow", 0], ["limitHigh", 1]]) change(id, (b) => { const l = app.layer().limits.slice(); l[i] = number(b, -360, 360, 0); layerSet({ limits: l.sort((x, y) => x - y) }); });
for (const [id, k, per] of [["pWind", "wind", 1], ["pVary", "vary", 100], ["pSpin", "spin", 1]]) change(id, (b) => app.commit(m.setEmitter(app.project, app.layerId, { [k]: number(b, 0, 100, 0) / per })));

// ---------- moods ----------
change("mood", (b) => app.commit(m.useMood(app.project, b.value)));
$("addMood").addEventListener("click", async () => {
  if (!app.ready()) return;
  const name = el("input", { id: "moodName", type: "text", maxLength: 24, value: "Night" }), box = m.dialog("moodAsk", "Add a mood", "small");
  box.append(el("h2", { text: "Add a mood" }), el("p", { text: "A mood is another set of colors for the same drawings. Change a color in it, and every drawing follows. Your current colors stay in their own mood." }), el("label", {}, "Name", name),
    el("div", { class: "choices" }, button("Cancel", () => box.close(), { class: "pill" }), button("Add", () => { const t = name.value.trim(); box.close(); if (t) app.commit(m.addMood(app.project, t)); }, { id: "moodAdd", class: "pill main" })));
  box.addEventListener("close", () => box.remove()); box.showModal(); name.select();
});
$("deleteMood").addEventListener("click", async () => { const p = app.project, d = (p.moods || []).find((x) => x.id === p.mood); if (app.ready() && d && await ask(`Delete the mood "${d.name}"?`, "The other moods and all drawings stay. You can undo it.", [["Keep it", false, true], ["Delete", true]])) app.commit(m.deleteMood(app.project, d.id)); });

// ---------- mirrors and guides ----------
$("mirrorKind").addEventListener("change", (e) => { app.mirror = e.target.value; });
change("guideKind", (b) => { const p = app.project; app.movingGuides = false; $("guideMove").checked = false; app.commit({ ...p, guides: b.value === "off" ? null : { kind: b.value, points: m.guidePoints(b.value, p.width, p.height), snap: !!(p.guides && p.guides.snap) } }); });
change("guideSnap", (b) => { if (app.project.guides) app.commit({ ...app.project, guides: { ...app.project.guides, snap: b.checked } }); });
$("guideMove").addEventListener("change", (e) => { app.movingGuides = e.target.checked; });

// ---------- joining lines ----------
$("joinLines").addEventListener("click", () => app.edit(() => {
  const r = m.joinLines(app.itemsHere(), app.selected);
  if (!r) return app.warn("Select two or more lines first");
  app.commit(m.setItems(app.project, app.drawingId(), r.items)); app.select([r.at]);
}));

// ---------- looks: several effects with one click ----------
const LOOKS = [["Neon sign", { glow: 18, brightness: 1.2, saturation: 1.6 }], ["Ghost", { opacity: 0.5, blur: 2, glow: 10 }], ["Under water", { blur: 1, saturation: 0.8 }, "#1c7f9c", 0.35], ["Night", { brightness: 0.8, saturation: 0.7 }, "#1b2a5c", 0.4], ["Sunset", { saturation: 1.2 }, "#ff8a3c", 0.25], ["Old photo", { saturation: 0.15, brightness: 1.05 }, "#b58a52", 0.25], ["Far away", { saturation: 0.6, blur: 1.5 }, "#c9d6e6", 0.4]];
const useLook = ([, values, color, amount]) => app.edit(() => {
  let p = app.project;
  for (const n of ["blur", "glow", "shadow", "brightness", "saturation", "hue", "opacity"]) p = m.resetValue(p, app.layerId, n);
  app.commit(m.updateLayer(m.setValues(p, app.layerId, app.frame, values), app.layerId, { wash: color ? { color, amount } : null }));
});
// The average color behind this layer, so a character sits in its scene.
function matchBehind() {
  const p = app.project, at = p.layers.findIndex((l) => l.id === m.familyOf(p, app.layerId)[0].id), full = m.makeCanvas(p.width, p.height), one = m.makeCanvas(24, 24), c = one.getContext("2d");
  m.renderFrame(full.getContext("2d"), { ...p, layers: p.layers.slice(0, at) }, app.frame, "#ffffff");
  c.drawImage(full, 0, 0, 24, 24);
  const d = c.getImageData(0, 0, 24, 24).data, sum = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += d[i + k];
  return "#" + sum.map((v) => Math.round(v / 576).toString(16).padStart(2, "0")).join("");
}
const setWash = (w) => app.edit(() => layerSet({ wash: w }));
function lookCards() {
  const w = app.layer().wash;
  return [
    el("div", { class: "card wide" }, el("div", { class: "card-top" }, el("b", { text: "Light on it" })), el("div", { class: "row" }, el("input", { id: "washColor", type: "color", value: w ? w.color : "#ffb35c", ariaLabel: "Light color", onchange: (e) => setWash({ color: e.target.value, amount: w ? w.amount : 0.25 }) }), button("Match behind", () => setWash({ color: matchBehind(), amount: w ? w.amount : 0.2 }), { id: "washMatch", class: "pill", title: "Takes the color of what is behind, so it looks like part of the scene" })),
      el("label", {}, "Amount ", el("input", { id: "washAmount", type: "range", min: 0, max: 100, value: Math.round((w ? w.amount : 0) * 100), onchange: (e) => setWash(Number(e.target.value) ? { color: w ? w.color : $("washColor").value, amount: Number(e.target.value) / 100 } : null) }))),
    el("div", { class: "card wide", id: "looks" }, el("div", { class: "card-top" }, el("b", { text: "Looks" })), el("div", { class: "picks" }, LOOKS.map((l) => button(l[0], () => useLook(l))), button("None", () => useLook(["", {}])))),
  ];
}

// ---------- many drawings at once ----------
const starts = () => app.chosen, idsOf = (list) => list.map((s) => m.drawingAt(app.layer(), s));
$("editMany").addEventListener("click", () => app.edit(() => {
  const list = starts(), ids = idsOf(list), p = app.project, box = m.dialog("manyBox", "Change several drawings", "small"), field = (id, text, value, step = 1) => el("label", {}, text, el("input", { id, type: "number", value, step }));
  const used = p.palette.filter((s) => ids.some((id) => p.drawings[id].items.some((it) => it.swatchId === s.id))), colors = (id, swatches, none) => el("select", { id }, el("option", { value: "", text: none }), swatches.map((s) => el("option", { value: s.id, text: s.name })));
  box.append(el("h2", { text: `Change ${list.length} drawings together` }), el("div", { class: "row" }, field("manyX", "Move right", 0), field("manyY", "Move down", 0), field("manySize", "Size %", 100)), el("div", { class: "row" }, el("label", {}, "Change this color", colors("manyFrom", used, "None")), el("label", {}, "to", colors("manyTo", p.palette, "Pick one"))),
    el("p", { class: "hint", text: "If a drawing is used in more than one place, it changes everywhere." }),
    el("div", { class: "choices" }, button("Cancel", () => box.close(), { class: "pill" }), button("Change them", () => { const o = { x: number($("manyX"), -9999, 9999, 0), y: number($("manyY"), -9999, 9999, 0), size: number($("manySize"), 1, 1000, 100) / 100, from: $("manyFrom").value, to: $("manyTo").value }; box.close(); app.commit(m.editMany(app.project, ids, o)); }, { id: "manyGo", class: "pill main" })));
  box.addEventListener("close", () => box.remove()); box.showModal();
}));

// ---------- mouths from sound ----------
$("openMouths").addEventListener("click", () => app.edit(() => {
  const l = app.layer(), numbers = [...m.drawingNumbers(l)], wave = app.sound.wave, p = app.project;
  if (!wave) return app.warn("Add a voice first: menu, Add sound");
  if (numbers.length < 2) return app.warn("Draw at least two mouths on this layer first: a closed one and an open one");
  const box = m.dialog("mouthBox", "Mouths from the sound", "small"), picked = [numbers[0][0], (numbers[2] ? numbers[1] : numbers[0])[0], numbers[numbers.length > 2 ? 2 : 1][0]];
  const show = () => box.replaceChildren(el("h2", { text: "Mouths from the sound" }), el("p", { text: "Pick a drawing for each mouth. Loud places open it, and quiet places close it. It follows loudness only, not letters, so check it and fix what looks wrong." }),
    ...["Closed", "A little open", "Wide open"].map((t, i) => el("div", { class: "mouth" }, el("b", { text: t }), el("div", { class: "row" }, numbers.slice(0, 8).map(([id, n]) => { const c = el("canvas", { width: 72, height: Math.round((72 * p.height) / p.width) }), img = p.drawings[id].items.length ? m.drawingImage(p, id) : null, k = 72 / p.width; if (img) m.place(c.getContext("2d"), img, [k, 0, 0, k, 0, 0]); return el("button", { type: "button", class: "mouthpick" + (picked[i] === id ? " active" : ""), title: "Drawing " + n, ariaLabel: `${t}: drawing ${n}`, onclick: () => { picked[i] = id; show(); } }, c); })))),
    el("p", { class: "hint", text: "This replaces the timing of this layer for as long as the sound lasts. The drawings stay, and you can undo it." }),
    el("div", { class: "choices" }, button("Cancel", () => box.close(), { class: "pill" }), button("Make the mouths", () => { box.close(); const n = Math.min(p.frameCount, Math.ceil(wave.length / m.WAVE_PER_FRAME)), drawings = app.project.drawings; const next = m.useMouths(app.project, app.layerId, m.mouthShapes(wave, m.WAVE_PER_FRAME, n), picked); app.commit({ ...next, drawings }); }, { id: "mouthGo", class: "pill main" })));
  show(); box.addEventListener("close", () => box.remove()); box.showModal();
}));

// ---------- showing it all ----------
app.onRefresh(() => {
  const p = app.project, l = app.layer(), s = app.settings, camera = app.cameraPicked, c = p.camera, set = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v; };
  for (const box of document.querySelectorAll("[data-choice]")) if (box.type === "checkbox") box.checked = !!s[box.dataset.choice]; else if (document.activeElement !== box) box.value = s[box.dataset.choice];
  for (const e of document.querySelectorAll(".notcamera")) e.hidden = camera;
  $("cameraMore").hidden = !camera; $("armRow").hidden = camera || !m.canReach(p, l); $("betweenRow").hidden = camera;
  const around = camera ? null : m.keysAround(p, family(), app.frame);
  $("between").disabled = !around; $("betweenHint").textContent = around ? `Mixes frame ${around.before + 1} and frame ${around.after + 1}.` : "Go to a frame between two keyframes to use this.";
  if (!sliding) { $("between").value = 50; $("betweenOut").value = ""; }
  set("clipTo", p.frameCount); $("clipTo").max = p.frameCount;
  const k = c.shake || { drift: 0, hits: [] }; $("drift").value = k.drift; $("driftOut").value = k.drift || "off"; $("removeHit").disabled = !hitHere();
  $("focusOn").checked = !!c.focus; $("focusFields").hidden = !c.focus; if (c.focus) { set("focusDistance", c.focus.distance); set("focusAmount", c.focus.amount); }
  $("maskMore").hidden = !l.masked; $("maskInvert").checked = !!l.maskInvert; set("maskSoft", l.maskSoft || 0);
  $("trailKind").value = l.trail ? l.trail.kind : ""; $("trailFields").hidden = !l.trail; if (l.trail) { set("trailCount", l.trail.count); $("trailCount").disabled = l.trail.kind === "smear"; set("trailGap", l.trail.gap); set("trailStrength", Math.round(l.trail.strength * 100)); }
  const g = root().ground; $("groundOn").checked = !!g; $("groundFields").hidden = !g; if (g) { set("groundY", g.y); set("groundLength", g.length); set("groundLean", g.lean); set("groundDark", Math.round(g.dark * 100)); set("groundSoft", g.soft); }
  $("limitOn").checked = !!l.limits; $("limitFields").hidden = !l.limits; if (l.limits) { set("limitLow", l.limits[0]); set("limitHigh", l.limits[1]); }
  if (l.emitter) { set("pWind", l.emitter.wind || 0); set("pVary", Math.round((l.emitter.vary || 0) * 100)); set("pSpin", l.emitter.spin || 0); }
  const moods = p.moods || []; $("mood").replaceChildren(...(moods.length ? moods : [{ id: "", name: "Normal colors" }]).map((d) => el("option", { value: d.id, text: d.name }))); $("mood").value = p.mood || ""; $("mood").disabled = $("deleteMood").disabled = moods.length < 2;
  $("mirrorKind").value = app.mirror; $("guideKind").value = p.guides ? p.guides.kind : "off"; $("guideSnap").checked = !!(p.guides && p.guides.snap); $("guideSnap").disabled = !p.guides; $("guideMove").disabled = !p.guides || !p.guides.points.length;
  $("guidesButton").classList.toggle("on", app.mirror !== "off" || !!p.guides);
  const many = starts().length; $("editMany").hidden = many < 2; $("editMany").textContent = `Change ${many} drawings…`;
  if (!camera) $("effects").append(...lookCards());
});
app.refresh();
})();
