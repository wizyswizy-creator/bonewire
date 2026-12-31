import test from "node:test";
import assert from "node:assert/strict";
import "../src/model.js";
import "../src/fill.js";
import "../src/zip.js";
const m = globalThis.Bonewire;
const stroke = (x = 1) => ({ type: "stroke", swatchId: "s", size: 4, points: [{ x, y: 1, pressure: 1 }] });
const starts = (p, i = 0) => p.layers[i].exposures.map((e) => e.start);
function three() {
  let p = m.createProject(); const L = p.layers[0].id;
  p = m.addItem(p, L, 0, stroke(1));
  let r = m.newDrawing(p, L, 0); r.project = m.addItem(r.project, L, 1, stroke(2));
  r = m.newDrawing(r.project, L, 1); return [m.addItem(r.project, L, 2, stroke(3)), L];
}

test("drawings, frames and holds", () => {
  let [p, L] = three();
  assert.deepEqual(starts(p), [0, 1, 2]); assert.equal(p.frameCount, 3);
  p = m.changeHold(p, L, 0, 1);
  assert.deepEqual(starts(p), [0, 2, 3]); assert.equal(p.frameCount, 4);
  assert.equal(m.drawingAt(p.layers[0], 1), m.drawingAt(p.layers[0], 0));
  p = m.changeHold(p, L, 0, -1); assert.deepEqual(starts(p), [0, 1, 2]); assert.equal(p.frameCount, 3);
  assert.equal(m.changeHold(p, L, 0, -1), p, "a hold can't be shorter than one frame");
  p = m.changeHold(p, L, 2, 1); assert.equal(p.frameCount, 4);
  m.checkProject(p);
});

test("inserting in the middle moves later drawings", () => {
  let [p, L] = three();
  const r = m.newDrawing(p, L, 0, { copy: true });
  assert.equal(r.frame, 1); assert.deepEqual(starts(r.project), [0, 1, 2, 3]);
  assert.deepEqual(r.project.drawings[m.drawingAt(r.project.layers[0], 1)].items, [stroke(1)]);
  const q = m.addItem(r.project, L, 1, stroke(9));
  assert.equal(q.drawings[m.drawingAt(q.layers[0], 0)].items.length, 1, "editing a copy leaves the original alone");
  m.checkProject(q);
});

test("delete closes the gap and removes unused drawings", () => {
  let [p, L] = three();
  p = m.deleteDrawing(p, L, 1);
  assert.deepEqual(starts(p), [0, 1]); assert.equal(p.frameCount, 2); assert.equal(Object.keys(p.drawings).length, 2);
  p = m.deleteDrawing(m.deleteDrawing(p, L, 0), L, 0);
  assert.equal(p.frameCount, 1); assert.deepEqual(p.drawings, {}); m.checkProject(p);
});

test("another layer keeps the scene long enough", () => {
  let [p, L] = three();
  const a = m.addLayer(p, L); p = m.addItem(a.project, a.layerId, 2, stroke());
  p = m.deleteDrawing(p, L, 0); assert.equal(p.frameCount, 3); m.checkProject(p);
});

test("blank, move and frame count", () => {
  let [p, L] = three();
  p = m.setBlank(p, L, 1); assert.equal(m.drawingAt(p.layers[0], 1), null); assert.equal(Object.keys(p.drawings).length, 2);
  p = m.newDrawing(p, L, 1).project; assert.deepEqual(starts(p), [0, 1, 2]);
  p = m.setFrameCount(p, 10); assert.equal(m.setFrameCount(p, 1).frameCount, 3);
  p = m.moveExposure(p, L, 2, 7); assert.deepEqual(starts(p), [0, 1, 7]);
  p = m.moveExposure(p, L, 1, 99); assert.deepEqual(starts(p), [0, 6, 7]); m.checkProject(p);
});

test("onion skin steps by drawing", () => {
  let [p, L] = three(); p = m.changeHold(p, L, 0, 1); p = m.changeHold(p, L, 0, 1);
  const l = p.layers[0], id = (f) => m.drawingAt(l, f);
  assert.deepEqual(m.onionDrawings(l, 3, 2, 2), { previous: [id(0)], next: [id(4)] });
  assert.deepEqual(m.onionDrawings(l, 2, 2, 1), { previous: [], next: [id(3)] });
});

test("layers", () => {
  let p = m.createProject(); const L = p.layers[0].id;
  const a = m.addLayer(p, L); p = a.project;
  assert.deepEqual(p.layers.map((l) => l.id), [L, a.layerId]);
  assert.equal(m.moveLayer(p, a.layerId, -1).layers[0].id, a.layerId); assert.equal(m.moveLayer(p, L, -1), p);
  p = m.deleteLayer(p, L); assert.equal(p.layers.length, 1); assert.equal(m.deleteLayer(p, a.layerId), p);
});

test("random edits always leave a valid project, and undo returns every step", () => {
  let seed = 5; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  let p = m.createProject(); const states = [p], h = new m.History(1000);
  for (let i = 0; i < 600; i++) {
    const L = p.layers[rnd(p.layers.length)].id, f = rnd(p.frameCount), before = p;
    const next = [() => m.addItem(p, L, f, stroke()), () => m.newDrawing(p, L, f).project, () => m.newDrawing(p, L, f, { copy: true }).project,
      () => m.setBlank(p, L, f), () => m.changeHold(p, L, f, 1), () => m.changeHold(p, L, f, -1), () => m.deleteDrawing(p, L, f),
      () => m.moveExposure(p, L, f, rnd(p.frameCount)), () => p.layers.length < 5 ? m.addLayer(p, L).project : m.deleteLayer(p, L),
      () => m.moveLayer(p, L, 1)][rnd(10)]();
    h.run({ do() { p = next; }, undo() { p = before; } });
    m.checkProject(p); states.push(p);
  }
  const text = states.map(m.serialize);
  for (let i = 599; i >= 0; i--) { h.undo(); assert.equal(m.serialize(p), text[i]); }
  for (let i = 1; i <= 600; i++) h.redo();
  assert.equal(m.serialize(p), text[600]);
});

test("files: round trip, old format, broken files", () => {
  const [p] = three(); assert.deepEqual(m.deserialize(m.serialize(p)), p);
  const old = { version: 1, width: 960, height: 540, fps: 8, frames: [{ strokes: [{ color: "#ABCDEF", size: 3, points: [{ x: 1, y: 2, pressure: 1 }] }] }, { strokes: [] }] };
  const u = m.deserialize(JSON.stringify(old)); assert.equal(u.frameCount, 2); assert.equal(u.fps, 8);
  const item = u.drawings[m.drawingAt(u.layers[0], 0)].items[0]; assert.equal(m.colorOf(u, item.swatchId), "#abcdef");
  for (const bad of ["{}", "null", "nope", JSON.stringify({ ...p, fps: 0 }), JSON.stringify({ ...p, drawings: {} })]) assert.throws(() => m.deserialize(bad));
});

test("paint bucket stays inside lines and closes gaps", () => {
  const w = 60, h = 60, px = new Uint8ClampedArray(w * h * 4);
  const ink = (x, y) => { px[(y * w + x) * 4 + 3] = 255; };
  for (let i = 15; i <= 45; i++) for (let t = 0; t < 3; t++) { ink(i, 15 + t); ink(i, 43 + t); ink(15 + t, i); ink(43 + t, i); }
  const has = (g, x, y) => m.runsContain(m.fillRuns(px, w, h, 30, 30, g), x, y);
  assert(has(0, 30, 30)); assert(!has(0, 5, 5));
  for (let y = 29; y <= 32; y++) for (let x = 43; x < 46; x++) px[(y * w + x) * 4 + 3] = 0;
  assert(has(0, 5, 5), "leaks through an open gap"); assert(!has(8, 5, 5), "gap closing stops the leak");
  assert(has(8, 19, 19), "corners are still filled");
  assert.equal(m.fillRuns(px, w, h, -1, 5), null);
});
