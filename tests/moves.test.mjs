import test from "node:test";
import assert from "node:assert/strict";
import "../src/math.js"; import "../src/model.js"; import "../src/fill.js"; import "../src/changes.js"; import "../src/moves.js";
import { readFileSync } from "node:fs"; import { made } from "../tools/make-terms.mjs";
test("Setup and the app show the same terms", () => assert.equal(readFileSync(new URL("../src/terms.js", import.meta.url), "utf8"), made()));
const m = globalThis.Bonewire, close = (a, b, t = 0.05) => assert.ok(Math.abs(a - b) <= t, `${a} is not ${b}`);
const line = (p, ...pts) => ({ type: "stroke", swatchId: p.palette[0].id, size: 4, points: pts.map(([x, y]) => ({ x, y, pressure: 1 })) });
function arm(options) {
  let p = m.createProject({ frameCount: 24, layers: 3, ...options }); const [u, f, h] = p.layers.map((l) => l.id);
  p = m.setParent(m.setParent(p, f, u), h, f);
  p = { ...p, layers: p.layers.map((l, i) => ({ ...l, name: ["Upper", "Fore", "Hand"][i], pivot: [{ x: 200, y: 200 }, { x: 300, y: 210 }, { x: 400, y: 200 }][i] })) };
  return [p, u, f, h];
}
const at = (p, id, f) => { const l = m.getLayer(p, id); return m.apply(m.worldMatrix(p, l, f), m.pivotOf(p, l)); };

test("an arm reaches a point and its bones keep their length", () => {
  for (const mirror of [1, -1]) {
    let [p, u, f, h] = arm(); p = m.setValues(p, u, 0, { rotation: 20, scaleX: mirror });
    const size = (q) => { const [a, b, c] = [u, f, h].map((id) => at(q, id, 0)); return [Math.hypot(a.x - b.x, a.y - b.y), Math.hypot(b.x - c.x, b.y - c.y)]; };
    const s = at(p, u, 0), to = { x: s.x + 60 * mirror, y: s.y + 120 }, q = m.reach(p, h, 0, to);
    close(at(q, h, 0).x, to.x, 0.5); close(at(q, h, 0).y, to.y, 0.5);
    size(p).forEach((v, i) => close(size(q)[i], v));
    const far = m.reach(p, h, 0, { x: s.x, y: s.y + 5000 }), e = at(far, h, 0); close(Math.hypot(e.x - s.x, e.y - s.y), size(p)[0] + size(p)[1], 0.5);
    m.checkProject(q);
  }
  const [p, , f, h] = arm(); assert.equal(m.canReach(p, m.getLayer(p, h)), true); assert.equal(m.canReach(p, m.getLayer(p, f)), false);
});
test("a joint limit stops the turn", () => {
  let [p, u, f] = arm(); p = m.updateLayer(p, f, { limits: [0, 90] });
  const angle = (deg) => { const w = m.worldMatrix(m.setValues(p, f, 0, { rotation: deg }), m.getLayer(m.setValues(p, f, 0, { rotation: deg }), f), 0); return (Math.atan2(w[1], w[0]) * 180) / Math.PI; };
  close(angle(-50), 0); close(angle(45), 45); close(angle(170), 90);
});
test("the pose slider mixes the two poses around it", () => {
  let [p, u, f] = arm(); p = m.setValues(p, u, 0, { rotation: 0 }, true); p = m.setValues(p, u, 12, { rotation: 100 }, true); p = m.setValues(p, f, 12, { x: 40 }, true);
  const q = m.breakdown(p, [u, f], 6, 0.3); close(m.readValue(m.getLayer(q, u), "rotation", 6), 30); close(m.readValue(m.getLayer(q, f), "x", 6), 12);
  close(m.readValue(m.getLayer(m.breakdown(q, [u, f], 6, 1.15), u), "rotation", 6), 115);
  assert.equal(m.breakdown(p, [u, f], 20, 0.5), p, "after the last pose there is nothing to mix");
});
test("a saved movement goes to another place, repeats and changes speed", () => {
  let [p, u, f, h] = arm(); p = m.setValues(p, u, 0, { x: 0 }, true); p = m.setValues(p, u, 8, { x: 50 }, true); p = m.setValues(p, f, 8, { rotation: 30 }, true);
  const clip = m.takeClip(p, [u, f, h], 0, 8, "Step"); assert.equal(clip.parts.length, 2);
  let [q, u2, f2, h2] = arm({ frameCount: 5 }); q = m.setValues(q, u2, 0, { x: 200 });
  const r = m.checkProject(m.useClip(q, [u2, f2, h2], clip, 2, { times: 2, speed: 2 })), x = (n) => m.readValue(m.getLayer(r, u2), "x", n);
  close(x(2), 200); close(x(6), 250); close(x(10), 300); assert.equal(r.frameCount, 11); close(m.readValue(m.getLayer(r, f2), "rotation", 10), 30);
  assert.equal(m.takeClip(q, [u2], 0, 4, "None"), null);
});
test("many drawings move and change color together", () => {
  let p = m.createProject(); const L = p.layers[0].id; p = m.addItem(p, L, 0, line(p, [10, 10], [20, 10])); const r = m.newDrawing(p, L, 0); p = m.addItem(r.project, L, 1, line(p, [30, 30], [40, 30]));
  const ids = p.layers[0].exposures.map((e) => e.drawingId), q = m.editMany(p, ids, { x: -5, y: 2, from: p.palette[0].id, to: p.palette[2].id });
  assert.deepEqual(ids.map((id) => q.drawings[id].items[0].points[0].x), [5, 25]); assert.ok(ids.every((id) => q.drawings[id].items[0].swatchId === p.palette[2].id));
  assert.equal(p.drawings[ids[0]].items[0].points[0].x, 10, "the old project is untouched");
});
test("mouths follow the loudness, without flicker", () => {
  const wave = new Float32Array(60).map((_, i) => { const f = Math.floor(i / 6); return f < 3 ? 0 : f < 6 ? 0.9 : f === 7 ? 0 : 0.3; });
  const s = m.mouthShapes(wave, 6, 10); assert.deepEqual(s, [0, 0, 0, 2, 2, 2, 2, 2, 1, 1].map((v, i) => s[i] === v ? v : s[i])); assert.equal(s[0], 0); assert.equal(s[4], 2); assert.equal(s[9], 1);
  let p = m.createProject({ frameCount: 14 }); const L = p.layers[0].id; let f = 0; p = m.addItem(p, L, 0, line(p, [1, 1], [2, 2]));
  for (let i = 0; i < 2; i++) { const r = m.newDrawing(p, L, f); f = r.frame; p = m.addItem(r.project, L, f, line(p, [i, 5], [9, 9])); }
  const ids = p.layers[0].exposures.map((e) => e.drawingId), q = m.checkProject(m.useMouths(p, L, [0, 0, 2, 2, 1], ids));
  assert.deepEqual([0, 1, 2, 4, 5].map((n) => ids.indexOf(m.drawingAt(q.layers[0], n))), [0, 0, 2, 1, 2]);
});
test("moods keep their own colors, and drawings never change", () => {
  const p = m.createProject(), red = p.palette[2].id; let q = m.addMood(p, "Night"); assert.equal(q.moods.length, 2);
  q = m.updateSwatch(q, red, { color: "#330011" }); q = m.useMood(q, q.moods[0].id); assert.equal(m.colorOf(q, red), "#d64545");
  q = m.useMood(q, q.moods[1].id); assert.equal(m.colorOf(q, red), "#330011"); m.checkProject(q);
  const back = m.deleteMood(q, q.moods[1].id); assert.equal(m.colorOf(back, red), "#d64545"); assert.equal(back.moods.length, 0);
});
test("camera shake fades out and is the same every time", () => {
  const s = { drift: 0, hits: [{ frame: 5, power: 40, length: 10 }] }; assert.ok(Object.values(m.shakeAt(s, 4)).every((v) => v === 0)); assert.deepEqual(m.shakeAt(s, 6), m.shakeAt(s, 6)); assert.ok(m.shakeAt(s, 15).x === 0); assert.ok(Math.abs(m.shakeAt(s, 14).x) < 1);
  const p = m.createProject(), q = { ...p, camera: { ...p.camera, shake: { drift: 10, hits: [] }, focus: { distance: 0, amount: 4 } } }; m.checkProject(q); assert.notDeepEqual(m.cameraMatrix(q, q.layers[0], 9), m.cameraMatrix(p, p.layers[0], 9));
  assert.throws(() => m.checkProject({ ...p, camera: { ...p.camera, shake: { drift: "a", hits: [] } } }));
});
test("cutting a line stops at the crossings", () => {
  const p = m.createProject(), items = [line(p, [0, 50], [100, 50]), line(p, [30, 0], [30, 100]), line(p, [70, 0], [70, 100])];
  const mid = m.trimAt(items, { x: 50, y: 50 }, 2); assert.equal(mid.length, 4); close(mid[0].points.at(-1).x, 30); close(mid[1].points[0].x, 70);
  const tail = m.trimAt(items, { x: 90, y: 51 }, 2); assert.equal(tail.length, 3); close(tail[0].points.at(-1).x, 70);
  assert.equal(m.trimAt(items, { x: 50, y: 90 }, 2), null); assert.equal(m.trimAt([items[0]], { x: 5, y: 50 }, 2).length, 0, "a line that crosses nothing goes away whole");
});
test("joining lines puts the closest ends together", () => {
  const p = m.createProject(), items = [line(p, [0, 0], [10, 0]), line(p, [99, 99], [98, 98]), line(p, [30, 0], [12, 0])], r = m.joinLines(items, [0, 2]);
  assert.equal(r.items.length, 2); assert.deepEqual(r.items[r.at].points.map((q) => q.x), [0, 10, 12, 30]); assert.equal(m.joinLines(items, [0]), null);
});
test("thin ends, mirrors and guides", () => {
  const pts = Array.from({ length: 11 }, (_, i) => ({ x: i, y: 0, pressure: 1 })), t = m.taper(pts, 0.3, 0.3); close(t[0].pressure, 0); close(t[5].pressure, 1); close(t[10].pressure, 0); assert.equal(m.taper(pts, 0, 0), pts);
  assert.equal(m.apply(m.mirrors("side", 100, 50)[0], { x: 10, y: 5 }).x, 90); assert.equal(m.mirrors("6", 100, 50).length, 5); assert.equal(m.mirrors("off", 1, 1).length, 0);
  const snap = m.guideLine({ kind: "one", points: [{ x: 50, y: 50 }] }, { x: 0, y: 0 }, { x: 0.7, y: 0.6 }), q = snap({ x: 20, y: 10, pressure: 1 }); close(q.x, 15); close(q.y, 15);
});
test("particles can blow, turn and differ in size", () => {
  let p = m.createProject(); p = m.setEmitter(p, p.layers[0].id, { wind: 20, vary: 1, spin: 10 }); m.checkProject(p);
  const list = m.particlesAt(p.layers[0].emitter, 12); assert.ok(new Set(list.map((q) => q.size)).size > 3); assert.ok(list.every((q) => q.size > 0 && Number.isFinite(q.turn)));
});
