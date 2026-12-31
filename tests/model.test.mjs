import test from "node:test";
import assert from "node:assert/strict";
import "../src/math.js";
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
      () => m.moveLayer(p, L, 1), () => m.setParent(p, L, p.layers[rnd(p.layers.length)].id), () => m.toggleKey(p, L, "x", f),
      () => m.setValues(p, L, f, { x: rnd(100), rotation: rnd(360) }, rnd(2) === 1), () => m.moveKeys(p, L, f, rnd(p.frameCount)),
      () => m.setValues(p, "camera", f, { zoom: 1 + rnd(3) }, true),
      () => { const e = m.getLayer(p, L).exposures.filter((x) => x.drawingId); return e.length ? m.substitute(p, L, f, e[rnd(e.length)].drawingId) : p; }][rnd(16)]();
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
  const { values, keys, parent, pivot, z, blend, masked, ...v2 } = p.layers[0], { camera, audio, ...rest } = p;
  const two = m.deserialize(JSON.stringify({ ...rest, version: 2, layers: [{ ...v2, opacity: 0.5 }] }));
  assert.equal(two.layers[0].values.opacity, 0.5); assert.deepEqual(two.drawings, p.drawings);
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

const near = (a, b) => assert(Math.abs(a - b) < 1e-6, a + " is not " + b);
test("keyframes", () => {
  let p = m.setFrameCount(m.createProject(), 21); const L = p.layers[0].id, x = (f) => m.readValue(m.getLayer(p, L), "x", f);
  p = m.setValues(p, L, 5, { x: 7 }); near(x(0), 7); near(x(20), 7);
  p = m.setValues(p, L, 10, { x: 107 }, true); near(x(0), 7); near(x(5), 57); near(x(20), 107);
  p = m.setEase(p, L, 0, "steady"); near(x(1), 17); p = m.setEase(p, L, 0, "hold"); near(x(9), 7);
  p = m.setValues(p, L, 20, { x: 0 }); assert.deepEqual(m.keyFrames(m.getLayer(p, L)), [0, 10, 20]);
  p = m.moveKeys(p, L, 10, 20); assert.deepEqual(m.keyFrames(m.getLayer(p, L)), [0, 20]); near(x(20), 107);
  p = m.toggleKey(m.toggleKey(p, L, "x", 0), L, "x", 20); near(x(3), 107); assert.deepEqual(m.getLayer(p, L).keys, {}); m.checkProject(p);
});
test("rig: children follow parents, loops are refused", () => {
  let p = m.createProject({ width: 200, height: 200 }); const A = p.layers[0].id; const r = m.addLayer(p, A), B = r.layerId;
  p = m.setParent(r.project, B, A); assert.equal(m.setParent(p, A, B), p); assert.equal(m.setParent(p, A, A), p);
  p = m.setValues(p, A, 0, { rotation: 90, x: 10 });
  const q = m.apply(m.viewMatrix(p, m.getLayer(p, B), 0), { x: 150, y: 100 }); near(q.x, 110); near(q.y, 150);
  assert.equal(m.deleteLayer(p, A).layers[0].parent, null);
  assert.throws(() => m.checkProject({ ...p, layers: p.layers.map((l) => ({ ...l, parent: l.id === A ? B : A })) }));
});
test("camera: far layers move less", () => {
  let p = m.createProject({ width: 200, height: 200 }); const L = p.layers[0].id;
  const at = () => m.apply(m.viewMatrix(p, m.getLayer(p, L), 0), { x: 100, y: 100 });
  p = m.setValues(p, "camera", 0, { x: 50 }); near(at().x, 50); p = m.updateLayer(p, L, { z: 1000 }); near(at().x, 75);
  p = m.setValues(p, "camera", 0, { zoom: 2 }); near(at().x, 50);
});
test("moving items", () => {
  const f = { type: "fill", swatchId: "s", runs: [] }; for (let y = 0; y < 20; y++) f.runs.push(y, 0, 9);
  const area = (it) => it.runs.reduce((t, v, i) => t + (i % 3 === 2 ? v - it.runs[i - 1] + 1 : 0), 0);
  assert.deepEqual(m.itemBounds([m.transformItem(f, [1, 0, 0, 1, 5, -3])]), { x: 5, y: -3, w: 10, h: 20 });
  assert.equal(area(m.transformItem(f, m.around(5, 10, 90, 1, 1))), 200); assert.equal(area(m.transformItem(f, [2, 0, 0, 2, 0, 0])), 800);
  assert(Math.abs(area(m.transformItem(f, m.around(5, 10, 30, 1, 1))) - 200) < 12);
  const t = m.around(3, 4, 40, 2, 0.5, 9, 9), q = m.apply(m.invert(t), m.apply(t, { x: 7, y: 8 })); near(q.x, 7); near(q.y, 8);
  const s = m.transformItem({ type: "stroke", size: 4, points: [{ x: 1, y: 1, pressure: 0.5 }] }, [2, 0, 0, 2, 0, 0]); assert.deepEqual(s, { type: "stroke", size: 8, points: [{ x: 2, y: 2, pressure: 0.5 }] });
  assert.equal(m.itemAt([f, s], { x: 2, y: 2 }, 0), 1); assert.equal(m.itemAt([f, s], { x: 9, y: 15 }, 0), 0); assert.equal(m.itemAt([f], { x: 50, y: 5 }, 0), -1);
});
test("moving the pivot leaves the picture where it is", () => {
  let p = m.createProject(); const L = p.layers[0].id; p = m.setValues(p, L, 0, { rotation: 40, scaleX: 2, x: 5 });
  const at = () => m.apply(m.viewMatrix(p, p.layers[0], 0), { x: 33, y: 44 }), a = at();
  p = m.movePivot(p, L, 0, { x: 10, y: 20 }); near(at().x, a.x); near(at().y, a.y); m.checkProject(p);
});

test("speed curves: custom handles are saved and read back", () => {
  let p = m.createProject(), L = p.layers[0].id;
  p = m.addItem(p, L, 0, stroke(1));
  p = m.setValues(p, L, 0, { x: 0 }, true); p = m.setValues(p, L, 8, { x: 100 }, true);
  p = m.setEaseCurve(p, L, 0, [0.1, 0.2, 0.9, 0.8]);
  const key = m.keyAt(p.layers[0], "x", 0);
  assert.deepEqual(key.ease, [0.1, 0.2, 0.9, 0.8]); assert.equal(key.hold, false);
  const mid = m.readValue(p.layers[0], "x", 4);
  assert.ok(mid > 0 && mid < 100, "value moves between the keys");
  p = m.setEase(p, L, 0, "steady");
  assert.deepEqual(m.keyAt(p.layers[0], "x", 0).ease, [0, 0, 1, 1]);
  m.checkProject(p);
});

test("particles: same frame gives the same result, and they die after their life", () => {
  let p = m.createProject({ frameCount: 40 }), L = p.layers[0].id;
  p = m.addItem(p, L, 0, stroke(1));
  p = m.setEmitter(p, L, { perFrame: 3, life: 10, speed: 30, seed: 7 });
  const e = m.getLayer(p, L).emitter;
  assert.equal(e.perFrame, 3); assert.equal(e.life, 10);
  const a = m.particlesAt(e, 12), b = m.particlesAt(e, 12);
  assert.deepEqual(a, b, "a frame never depends on how it was reached");
  assert.equal(m.particlesAt(e, 0).length, 1, "the first frame has its first particle");
  assert.equal(a.length, 30, "perFrame × life particles are alive in a steady stream");
  assert.equal(m.particlesAt(e, 100).length, 30, "the stream stays the same length later on");
  for (const q of a) assert.ok(q.opacity > 0 && q.opacity <= 1);
  p = m.setEmitter(p, L, null);
  assert.equal(m.getLayer(p, L).emitter, null);
  m.checkProject(p);
});

test("particles: bad numbers are clamped, and old files without particles still open", () => {
  let p = m.createProject(), L = p.layers[0].id;
  p = m.setEmitter(p, L, { perFrame: 99, life: -4, speed: NaN, gravity: 50 });
  const e = m.getLayer(p, L).emitter;
  assert.equal(e.perFrame, 6); assert.equal(e.life, 1); assert.equal(e.gravity, 5);
  assert.equal(e.speed, m.EMITTER.speed, "NaN keeps the old value");
  const old = JSON.parse(m.serialize(m.createProject()));
  delete old.layers[0].emitter;
  m.checkProject(m.deserialize(JSON.stringify(old)));
});

test("keep size: scales the layer by the camera's shrink, keyframes too", () => {
  let p = m.createProject(), L = p.layers[0].id;
  p = m.setValues(p, L, 0, { scaleX: 1, scaleY: 1 }, true);
  p = m.setValues(p, L, 4, { scaleX: 2 }, true);
  p = m.updateLayer(p, L, { z: 1000 }); // Twice as far: the camera halves it.
  const q = m.keepSize(p, L), layer = m.getLayer(q, L);
  assert.equal(layer.values.scaleX, 2, "the static size doubles");
  assert.equal(layer.keys.scaleX.find((k) => k.frame === 4).value, 4, "keyed sizes double too");
  const zero = m.updateLayer(p, L, { z: 0 });
  assert.equal(m.keepSize(zero, L), zero, "nothing changes at distance 0");
});
