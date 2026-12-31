import test from "node:test";
import assert from "node:assert/strict";
import "../src/math.js"; import "../src/model.js"; import "../src/fill.js"; import "../src/changes.js"; import "../src/brushes.js";
const m = globalThis.Bonewire;
const stroke = (p, x = 10) => ({ type: "stroke", swatchId: p.palette[0].id, size: 4, points: [{ x, y: 20, pressure: 1 }, { x: x + 30, y: 40, pressure: 1 }] });
const starts = (p, i = 0) => p.layers[i].exposures.map((e) => e.start + (e.drawingId ? "" : "x"));
function make(count = 3, options) {
  let p = m.createProject(options); const L = p.layers[0].id; let f = 0;
  p = m.addItem(p, L, 0, stroke(p));
  for (let i = 1; i < count; i++) { const r = m.newDrawing(p, L, f); f = r.frame; p = m.addItem(r.project, L, f, stroke(p, i * 10)); }
  return [m.checkProject(p), L];
}
test("frames come from FPS and seconds", () => { assert.equal(m.framesFor(24, 10), 240); assert.equal(m.framesFor(12, 0.01), 1); });
test("set hold: exact, moves later drawings, loses none", () => {
  let [p, L] = make(4);
  p = m.checkProject(m.setHold(p, L, [0, 2], 8)); assert.deepEqual(starts(p), ["0", "8", "9", "17"]); assert.equal(p.frameCount, 18);
  p = m.checkProject(m.setHold(p, L, [17], 12)); assert.equal(p.frameCount, 29);
  p = m.checkProject(m.setHold(p, L, [0, 8, 9, 17], 2)); assert.deepEqual(starts(p), ["0", "2", "4", "6", "8x"]); assert.equal(p.frameCount, 29, "the scene is not cut");
  p = m.checkProject(m.setHold(p, L, [6], 23)); assert.equal(m.drawingAt(p.layers[0], 28), p.layers[0].exposures[3].drawingId);
  assert.equal(m.setHold(p, L, [0], 9000), p, "too long is refused"); assert.equal(Object.keys(p.drawings).length, 4);
});
test("default hold: new drawings take two frames each", () => {
  const [p] = make(3, { exposure: 2 }); assert.deepEqual(starts(p), ["0", "2", "4"]); assert.equal(p.frameCount, 6);
  const L = p.layers[0].id, r = m.newDrawing(p, L, 0); assert.deepEqual(starts(r.project), ["0", "2", "4", "6"]); assert.equal(r.project.frameCount, 8);
});
test("FPS: keep frames or keep timing, never losing a drawing", () => {
  let [p, L] = make(6, { fps: 24 });
  p = m.setValues(p, L, 0, { x: 0 }, true); p = m.setValues(p, L, 5, { x: 50 }, true); p = m.addMark(p, "notes", 5, "hi");
  assert.deepEqual(starts(m.changeFps(p, 12, false).project), starts(p));
  const slow = m.changeFps(p, 12, true); m.checkProject(slow.project); assert.equal(slow.project.layers[0].exposures.length, 6); assert.ok(slow.pushed > 0);
  const fast = m.changeFps(p, 48, true).project; m.checkProject(fast); assert.deepEqual(starts(fast), ["0", "2", "4", "6", "8", "10"]); assert.equal(fast.frameCount, 12);
  assert.deepEqual(fast.layers[0].keys.x.map((k) => k.frame), [0, 10]); assert.equal(fast.notes[0].frame, 10);
});
test("canvas size: keep, center and scale", () => {
  let [p, L] = make(1); p = m.setValues(p, L, 0, { x: 10 }); const first = (q) => Object.values(q.drawings)[0].items[0].points[0];
  assert.deepEqual([first(m.resizeCanvas(p, 1920, 1080, "keep")).x, first(m.resizeCanvas(p, 1160, 640, "center")).x], [10, 110]);
  const big = m.checkProject(m.resizeCanvas(p, 1920, 1080, "scale")); assert.equal(first(big).x, 20); assert.equal(big.layers[0].values.x, 20); assert.equal(Object.values(big.drawings)[0].items[0].size, 8);
});
test("shorter scenes say what is cut", () => {
  let [p, L] = make(5); p = m.addMark(p, "bookmarks", 4, "End"); p = m.setValues(p, L, 0, { x: 1 }, true); p = m.setValues(p, L, 4, { x: 2 }, true);
  assert.deepEqual(m.cutBy(p, 3), { drawings: 2, keys: 1, marks: 1 }); assert.deepEqual(m.cutBy(p, 5), { drawings: 0, keys: 0, marks: 0 });
  const q = m.checkProject(m.shortenTo(p, 3)); assert.equal(Object.keys(q.drawings).length, 3); assert.equal(q.frameCount, 3);
});
test("old projects get a white background and still open", () => {
  const [p] = make(2), old = JSON.parse(m.serialize(p)); old.version = 3;
  for (const k of ["background", "notes", "bookmarks", "exposure", "description", "id"]) delete old[k];
  const q = m.deserialize(JSON.stringify(old)); assert.deepEqual(q.background, { type: "color", color: "#ffffff" });
  assert.throws(() => m.checkProject({ ...p, background: { type: "color", color: "red;}" } })); assert.throws(() => m.checkProject({ ...p, exposure: 0 }));
});
test("character colors: nudges to the closest one", () => {
  let [p, L] = make(1); const by = (n) => p.palette.find((s) => s.name === n).id;
  assert.equal(m.offModel(p, p.layers[0], by("Red")), null);
  p = m.checkProject(m.updateLayer(p, L, { colors: [by("Orange"), by("Blue")] }));
  assert.equal(m.offModel(p, p.layers[0], by("Red")).name, "Orange"); assert.equal(m.offModel(p, p.layers[0], by("Blue")), null);
});
test("poses move between projects with their colors", () => {
  const [a] = make(1), items = Object.values(a.drawings)[0].items; let b = m.createProject(); b = { ...b, palette: [{ id: "z", name: "Only", color: "#123456" }] };
  const r = m.bringItems(b, items, m.colorsOf(a, items)); assert.equal(r.project.palette.length, 2); assert.equal(m.colorOf(r.project, r.items[0].swatchId), "#1b1b1b");
});
test("finish line, numbers and key poses", () => {
  let [p, L] = make(2); p = m.addMark(p, "notes", 1, "fix the hand"); const id = p.layers[0].exposures[1].drawingId;
  p = m.setItems(m.markKey(p, id, true), id, []); assert.equal(p.drawings[id].key, true, "editing keeps the mark"); m.checkProject(p);
  const list = m.leftToDo(p).map((x) => x.text).join("|"); assert.match(list, /1 note still open/); assert.match(list, /1 empty drawing/); assert.match(list, /no sound/);
  assert.equal(m.drawingNumbers(p.layers[0]).get(id), 2); p = m.setValues(p, L, 0, { x: 0 }, true); p = m.setValues(p, L, 1, { x: 30 }, true); assert.equal(Math.round(m.travelAt(p, p.layers[0], 1)), 30);
});

test("a shorter scene keeps its notes, on the last frame", () => {
  let [p] = make(4); p = m.addMark(p, "notes", 3, "late"); p = m.addMark(p, "bookmarks", 3, "end");
  const short = m.keepMarks({ ...p, frameCount: 2 });
  assert.equal(short.notes[0].frame, 1); assert.equal(short.bookmarks[0].frame, 1);
  assert.equal(m.keepMarks(p), p, "nothing changes when all marks fit");
});
test("holding an early drawing longer never squeezes the last one", () => {
  const [p, L] = make(3, { exposure: 2 });
  assert.equal(p.frameCount, 6);
  const next = m.changeHold(p, L, 0, 1);
  assert.deepEqual(starts(next), ["0", "3", "5"]); assert.equal(next.frameCount, 7);
  const set = m.setHold(p, L, [0], 8); assert.deepEqual(starts(set), ["0", "8", "10"]); assert.equal(set.frameCount, 12);
  const roomy = { ...p, frameCount: 100 }; assert.equal(m.changeHold(roomy, L, 0, 1).frameCount, 100, "a planned length stays");
});
test("paint from a wide brush stays inside the area kept for it", () => {
  const tip = { ...m.TIP, scatter: 1.5 };
  for (const [brush, size, more] of [["spray", 30], ["glitter", 20], ["crayon", 16], ["custom", 20, { tip }]]) {
    const line = { type: "stroke", brush, seed: 5, size, points: [{ x: 100, y: 100, pressure: 1 }, { x: 160, y: 100, pressure: 1 }], ...more }, reach = m.strokeReach(line);
    let far = 0; const see = (x, y, r = 0) => { far = Math.max(far, Math.abs(y - 100) + r, 100 - x + r, x - 160 + r); };
    let px = 0, py = 0; const c = new Proxy({}, { set: () => true, get: (_, k) => ({ arc: (x, y, r) => see(x, y, r), fillRect: (x, y, w, h) => { see(x, y); see(x + w, y + h); }, lineTo: see, moveTo: see, translate: (x, y) => { px = x; py = y; }, drawImage: (i, x, y, w) => see(px, py, w * 0.75) }[k] || (() => {})) });
    if (brush === "custom") continue; // Uses a canvas, so the screen test covers it.
    m.brushPieces(c, line, "#cc3355", 0);
    assert.ok(far > 0 && far <= reach, `${brush} reached ${far}, kept ${reach}`);
  }
});
