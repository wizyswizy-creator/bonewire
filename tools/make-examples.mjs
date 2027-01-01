// Makes the example animations that Setup installs. Run it after changing the project format.
import { writeFileSync } from "node:fs";
import "../src/math.js"; import "../src/model.js"; import "../src/fill.js"; import "../src/changes.js"; import "../src/moves.js";
const m = globalThis.Bonewire, save = (p) => writeFileSync(new URL(`../examples/${p.name}.bonewire`, import.meta.url), m.serialize(m.checkProject(p)));
let p, L;
const start = (o, names) => { p = m.createProject({ ...o, layers: names.length }); L = p.layers.map((l) => l.id); p = { ...p, layers: p.layers.map((l, i) => ({ ...l, name: names[i] })) }; };
const color = (name, hex) => { const r = m.addSwatch(p, name, hex); p = r.project; return r.swatchId; };
const line = (swatchId, size, pts) => ({ type: "stroke", size, swatchId, points: pts.map(([x, y]) => ({ x, y, pressure: 1 })) });
const put = (i, f, items) => { for (const s of items) p = m.addItem(p, L[i], f, s); };
const next = (i, f) => { const r = m.newDrawing(p, L[i], f); p = r.project; return r.frame; };
const oval = (x, y, rx, ry) => Array.from({ length: 41 }, (_, i) => [x + Math.cos((i / 40) * 2 * Math.PI) * rx, y + Math.sin((i / 40) * 2 * Math.PI) * ry]);

// 1. Drawings that change shape: the first thing every animator makes.
start({ name: "Bouncing ball", width: 1280, height: 720, fps: 24, exposure: 2, description: "Squash, stretch and timing. Every drawing is held for two frames." }, ["Ground", "Ball"]);
{ const red = p.palette[2].id, ink = p.palette[0].id; put(0, 0, [line(ink, 10, [[80, 620], [1200, 620]])]);
  const way = [[150, 1, 1], [170, 1, 1], [235, 1, 1.05], [345, 0.95, 1.15], [480, 0.9, 1.25], [585, 1.3, 0.65], [480, 0.9, 1.25], [345, 0.95, 1.15], [235, 1, 1.05], [170, 1, 1]];
  let f = 0; way.forEach(([y, sx, sy], i) => { if (i) f = next(1, f); put(1, f, [line(red, 74, [[640, y - 1], [641, y]]), line(red, 30, oval(640, y, 42 * sx, 42 * sy)), line(ink, 7, oval(640, y, 58 * sx, 58 * sy))]); }); }
p = m.addMark({ ...p, frameCount: 20 }, "notes", 10, "The squash is only held for two frames"); save(p);

// 2. One arm, three parts and keyframes: try Bend the whole arm on the Hand layer.
start({ name: "Waving arm", width: 1280, height: 720, fps: 24, description: "Attached layers and keyframes. Pick the Hand, turn on Bend the whole arm, and drag it." }, ["Body", "Upper arm", "Lower arm", "Hand"]);
{ const blue = p.palette[6].id, skin = p.palette[1].id, ink = p.palette[0].id;
  put(0, 0, [line(blue, 200, [[520, 470], [520, 640]]), line(skin, 190, [[520, 240], [521, 240]]), line(ink, 16, [[490, 220], [490, 240]]), line(ink, 16, [[555, 220], [555, 240]]), line(ink, 9, [[485, 290], [520, 306], [560, 290]])]);
  put(1, 0, [line(blue, 62, [[620, 420], [760, 470]])]); put(2, 0, [line(blue, 54, [[760, 470], [900, 400]])]); put(3, 0, [line(skin, 76, [[918, 385], [930, 370]]), ...[[960, 300], [990, 340], [915, 295]].map(([x, y]) => line(skin, 24, [[930, 365], [x, y]]))]);
  p = { ...p, frameCount: 48, layers: p.layers.map((l, i) => ({ ...l, parent: i > 1 ? L[i - 1] : i ? L[0] : null, pivot: [{ x: 520, y: 620 }, { x: 620, y: 420 }, { x: 760, y: 470 }, { x: 905, y: 395 }][i] })) };
  for (const [f, a, b, c] of [[0, 0, 0, 0], [10, -35, -40, 10], [18, -35, 5, -18], [26, -35, -40, 14], [34, -35, 5, -18], [47, 0, 0, 0]]) { p = m.setValues(p, L[1], f, { rotation: a }, true); p = m.setValues(p, L[2], f, { rotation: b }, true); p = m.setValues(p, L[3], f, { rotation: c }, true); } }
save(p);

// 3. Layers at different distances, with the camera following a walk.
start({ name: "Night walk", width: 1280, height: 720, fps: 24, exposure: 4, background: { type: "color", color: "#1b2340" }, description: "A walk made of drawings, moved by keyframes, with far and near layers." }, ["Sky", "Far hills", "Hill", "Legs", "Body", "Head"]);
{ const moon = color("Moon", "#f5e9c0"), far = color("Far hills", "#2b3765"), hill = color("Hill", "#131a30"), white = color("White suit", "#f4f4f4"), ink = color("Ink", "#0c0c10"), star = color("Stars", "#cfd8ff");
  put(0, 0, [line(moon, 150, [[1010, 170], [1011, 170]]), ...Array.from({ length: 26 }, (_, i) => line(star, 3 + (i % 3) * 2, [[60 + ((i * 173) % 1180), 30 + ((i * 97) % 300)], [61 + ((i * 173) % 1180), 30 + ((i * 97) % 300)]]))]);
  put(1, 0, [line(far, 300, Array.from({ length: 60 }, (_, i) => [i * 34 - 300, 640 + Math.sin(i / 5) * 60]))]); put(2, 0, [line(hill, 260, Array.from({ length: 60 }, (_, i) => [i * 34 - 300, 730 + Math.sin(i / 7 + 1) * 26]))]);
  let fl = 0, fb = 0;
  for (let k = 0; k < 18; k++) { const a = Math.sin((k * Math.PI) / 3) * 46, up = Math.abs(Math.sin((k * Math.PI) / 3)) * 10;
    if (k) { fl = next(3, fl); fb = next(4, fb); }
    put(3, fl, [line(ink, 26, [[600, 500], [600 + a * 0.6, 545], [600 + a, 590]]), line(ink, 26, [[600, 500], [600 - a * 0.6, 545], [600 - a, 590]]), line(white, 26, [[600 + a, 596], [626 + a, 598]]), line(white, 26, [[600 - a, 596], [626 - a, 598]])]);
    put(4, fb, [line(ink, 70, [[600, 440 - up], [600, 490 - up]]), line(white, 16, [[606, 425 - up], [606, 470 - up]]), line(ink, 24, [[590, 430 - up], [575 - a * 0.5, 470 - up], [590 - a, 505 - up]]), line(white, 28, [[590 - a, 508 - up], [592 - a, 509 - up]])]); }
  put(5, 0, [line(ink, 104, [[610, 330], [622, 330]]), line(white, 84, [[625, 342], [640, 344]]), line(ink, 15, [[628, 328], [628, 354]]), line(ink, 15, [[656, 328], [656, 354]]), line(ink, 20, [[560, 300], [690, 288]])]);
  p = { ...p, frameCount: 72, layers: p.layers.map((l, i) => ({ ...l, z: [3000, 800, 0, 0, 0, 0][i] })) };
  p = m.keepSize(m.keepSize(p, L[0]), L[1]); p = m.setParent(m.setParent(p, L[3], L[4]), L[5], L[4]);
  p = m.setValues(m.setValues(p, L[4], 0, { x: -260 }, true), L[4], 71, { x: 300 }, true); p = m.setEase(p, L[4], 0, "steady"); p = m.setValues(m.setValues(p, "camera", 0, { x: -80 }, true), "camera", 71, { x: 120 }, true); }
save(p);
