// The opening film: a cartoon, the software making it, the animator, the room, then the
// logo. One camera pulls back through all of it without a cut. Everything is drawn from
// the time alone, so any moment looks the same however it was reached.
(function () {
const m = globalThis.Bonewire, $ = (id) => document.getElementById(id);
const LENGTH = 30, INK = "#241b2f";
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const part = (t, a, b) => clamp((t - a) / (b - a));
const soft = (u) => u * u * u * (u * (u * 6 - 15) + 10);
const out = (u) => 1 - (1 - u) ** 3;
const pop = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2);
const mix = (a, b, u) => a + (b - a) * u;

// ---------- the cartoon, 960 by 540 ----------
const GROUND = 446, SPEED = 187, STRIDE = 84;
// How far the walk has carried the character. Steps follow this, so feet never slide.
function walked(t) {
  const go = clamp(t - 0.8, 0, 2.9), stop = clamp(t - 3.7, 0, 0.4), again = clamp(t - 6.75, 0, 0.4), on = Math.max(0, t - 7.15);
  return SPEED * (go + stop - (stop * stop) / 0.8 + (again * again) / 0.8 + on);
}
function pose(t) {
  const moving = clamp(1 - part(t, 3.7, 4.1) + part(t, 6.75, 7.15)), d = walked(t);
  const crouch = soft(part(t, 4.25, 4.85)) * (1 - out(part(t, 5.0, 5.12)));
  const air = part(t, 5.05, 6.15), up = t > 5.05 && t < 6.15, high = up ? 4 * 158 * air * (1 - air) : 0;
  const land = t > 6.15 ? Math.exp(-(t - 6.15) * 7) * Math.cos((t - 6.15) * 13) : 0;
  const x = -110 + d + 120 * air;
  return {
    t, x, high, up, air, moving, crouch: crouch + Math.max(0, land) * 0.9, step: d / (STRIDE * 2),
    tall: 1 - 0.13 * crouch - 0.16 * land + (up ? 0.16 * Math.abs(1 - 2 * air) ** 1.5 : 0),
    scroll: Math.max(0, x - 520), speed: moving,
  };
}
function limb(c, a, b, l1, l2, bend, wide, color) {
  const dx = b.x - a.x, dy = b.y - a.y, far = clamp(Math.hypot(dx, dy), 1, l1 + l2 - 0.5);
  const base = Math.atan2(dy, dx), turn = Math.acos(clamp((l1 * l1 + far * far - l2 * l2) / (2 * l1 * far), -1, 1)) * bend;
  const j = { x: a.x + Math.cos(base + turn) * l1, y: a.y + Math.sin(base + turn) * l1 };
  const end = { x: a.x + Math.cos(base) * far, y: a.y + Math.sin(base) * far };
  c.lineCap = c.lineJoin = "round";
  for (const [w, s] of [[wide + 8, INK], [wide, color]]) {
    c.lineWidth = w; c.strokeStyle = s;
    c.beginPath(); c.moveTo(a.x, a.y); c.quadraticCurveTo(j.x + (j.x - (a.x + end.x) / 2) * 0.6, j.y + (j.y - (a.y + end.y) / 2) * 0.6, end.x, end.y); c.stroke();
  }
  return end;
}
const shape = (c, fill, draw, line = 4.5) => { c.beginPath(); draw(c); c.fillStyle = fill; c.fill(); if (line) { c.lineWidth = line; c.strokeStyle = INK; c.lineJoin = "round"; c.stroke(); } };

function hero(c, p) {
  const { t, step, moving, crouch, high, up, air } = p;
  const foot = (off) => {
    const u = (((step + off) % 1) + 1) % 1, back = u < 0.5;
    const wx = back ? mix(STRIDE / 2, -STRIDE / 2, u * 2) : mix(-STRIDE / 2, STRIDE / 2, soft((u - 0.5) * 2)), lift = back ? 0 : Math.sin((u - 0.5) * 2 * Math.PI) * 24;
    const still = off ? -17 : 17, tuck = up ? Math.sin(air * Math.PI) : 0;
    return { x: mix(still, wx, moving) + tuck * (off ? -22 : 14), y: -lift * moving + tuck * (off ? 8 : -26), tilt: (back ? 0 : mix(0.7, -0.35, (u - 0.5) * 2)) * moving + tuck * (off ? 0.8 : 0.1) };
  };
  const bob = Math.cos(step * Math.PI * 4) * 4 * moving, hipY = -72 + bob + crouch * 34;
  c.save();
  // Shadow
  c.globalAlpha = 0.22 - high / 1400; c.fillStyle = INK; c.beginPath(); c.ellipse(p.x, GROUND + 4, 56 - high / 9, 9 - high / 40, 0, 0, 7); c.fill(); c.globalAlpha = 1;
  c.translate(p.x, GROUND - high);
  const swing = Math.sin(step * Math.PI * 2) * moving, reach = up ? Math.sin(clamp(air * 1.3) * Math.PI) : 0;
  const lean = 0.07 * moving + crouch * 0.24 - (up ? 0.12 * (1 - air * 2) : 0);
  const shoulder = { x: Math.sin(lean) * 62, y: hipY - 56 * p.tall };
  const arm = (side) => {
    const s = side * swing;
    let hx = 14 + s * 46, hy = 54 - Math.abs(s) * 10;
    hx = mix(hx, -52, crouch); hy = mix(hy, 14, crouch);
    hx = mix(hx, side * 62, reach); hy = mix(hy, side > 0 ? -14 : -30, reach);
    return { x: shoulder.x + hx, y: shoulder.y + hy };
  };
  const leg = (off, color) => {
    const f = foot(off), end = limb(c, { x: off ? -9 : 9, y: hipY }, { x: f.x, y: f.y - 13 }, 36, 36, -1, 17, color);
    c.save(); c.translate(end.x, end.y); c.rotate(f.tilt);
    shape(c, "#e8543f", (g) => { g.moveTo(-14, -8); g.lineTo(10, -8); g.quadraticCurveTo(29, -4, 28, 13); g.lineTo(-14, 13); g.closePath(); });
    c.fillStyle = "#fff4e2"; c.fillRect(-12, 8.5, 38, 3.5); c.restore();
  };
  const hand = (side, sleeve) => { const h = limb(c, shoulder, arm(side), 32, 32, 1, 15, sleeve); shape(c, "#ffd9a8", (g) => g.arc(h.x, h.y, 10, 0, 7)); };

  hand(-1, "#168a96"); leg(0.5, "#2c3b66");
  // Scarf: each piece follows a little later than the one before.
  c.save(); c.translate(shoulder.x - 8, shoulder.y - 2); c.beginPath(); c.moveTo(4, -8);
  const flow = [], wind = 0.35 + moving * 0.65;
  for (let i = 0; i <= 6; i++) flow.push([-i * 13 * (0.45 + 0.55 * wind), i * 8 * (1 - wind * 0.75) + Math.sin(t * 8 - i * 0.9) * i * 1.5 + (up ? (air - 0.35) * -i * 15 : 0) - crouch * i * 2]);
  flow.forEach(([x, y]) => c.lineTo(x, y - 7)); [...flow].reverse().forEach(([x, y], i) => c.lineTo(x, y + 9 - i * 0.2)); c.closePath();
  c.fillStyle = "#ffc445"; c.fill(); c.lineWidth = 4.5; c.strokeStyle = INK; c.lineJoin = "round"; c.stroke(); c.restore();
  // Body
  c.save(); c.translate(0, hipY + 12); c.rotate(lean); c.scale(2 - p.tall, p.tall);
  shape(c, "#22b3c0", (g) => { g.moveTo(-30, 2); g.bezierCurveTo(-38, -34, -30, -74, 0, -76); g.bezierCurveTo(30, -74, 37, -34, 30, 2); g.quadraticCurveTo(0, 12, -30, 2); });
  c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.moveTo(-5, -22); c.quadraticCurveTo(10, -16, 24, -23); c.stroke(); c.restore();
  leg(0, "#3b4f86");
  // Head
  const nod = Math.sin(step * Math.PI * 4 - 0.9) * 0.05 * moving, look = up ? -0.2 * (1 - air * 2.2) : crouch * 0.12;
  c.save(); c.translate(shoulder.x + 5, shoulder.y - 42 * p.tall + crouch * 5); c.rotate(nod + look + lean * 0.3); c.scale(1 + (1 - p.tall) * 0.5, 1 - (1 - p.tall) * 0.5);
  // A springy wire on top, with a joint at the end like the logo.
  const spring = Math.sin(t * 9) * 0.12 * (0.4 + moving) + (up ? (air - 0.5) * 0.9 : 0) - crouch * 0.3;
  c.save(); c.translate(0, -44); c.rotate(spring); c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 2); c.bezierCurveTo(-3, -14, 14, -14, 9, -29); c.stroke();
  shape(c, "#e8543f", (g) => g.arc(9, -33, 7.5, 0, 7), 4); c.restore();
  shape(c, "#f0a24f", (g) => { g.ellipse(-34, -26, 13, 17, -0.5, 0, 7); });
  shape(c, "#f0a24f", (g) => { g.ellipse(0, 0, 50, 46, 0, 0, 7); });
  c.fillStyle = "#ffe2b8"; c.beginPath(); c.ellipse(20, 13, 27, 24, 0, 0, 7); c.fill();
  shape(c, "#f0a24f", (g) => { g.ellipse(20, -40, 12, 15, 0.35, 0, 7); });
  const blink = Math.abs(((t + 0.6) % 2.6) - 0.08) < 0.08 && !up ? 0.12 : 1, big = up ? 1.18 : 1 - crouch * 0.35;
  for (const x of [8, 34]) {
    shape(c, "#fff", (g) => g.ellipse(x, -8, 11, 14 * blink * big, 0, 0, 7), 3.5);
    if (blink === 1) { c.fillStyle = INK; c.beginPath(); c.arc(x + 4, -8 + (up ? mix(-5, 5, air) : 0), 5.4, 0, 7); c.fill(); c.fillStyle = "#fff"; c.beginPath(); c.arc(x + 6, -11, 1.9, 0, 7); c.fill(); }
  }
  shape(c, INK, (g) => g.ellipse(25, 7, 6, 4.4, 0, 0, 7), 0);
  if (up || moving < 0.4) shape(c, "#8d2f3b", (g) => { g.moveTo(11, 17); g.quadraticCurveTo(25, 21, 38, 15); g.quadraticCurveTo(34, up ? 39 : 27, 23, up ? 38 : 27); g.quadraticCurveTo(13, 32, 11, 17); }, 3.5);
  else { c.strokeStyle = INK; c.lineWidth = 3.5; c.lineCap = "round"; c.beginPath(); c.moveTo(12, 18); c.quadraticCurveTo(25, 29, 38, 16); c.stroke(); }
  c.fillStyle = "#ef7d5a88"; c.beginPath(); c.ellipse(-4, 12, 8, 5, 0, 0, 7); c.fill(); c.restore();
  hand(1, "#22b3c0");
  c.restore();
  // Dust when leaving and meeting the ground
  for (const [at, x] of [[5.05, 470], [6.15, 590]]) {
    const u = part(t, at, at + 0.55);
    if (u > 0 && u < 1) for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1, far = (20 + i * 9) * out(u) * side;
      c.globalAlpha = (1 - u) * 0.85; c.fillStyle = "#fff3dc"; c.beginPath(); c.arc(x + side * 16 + far, GROUND - 4 - (i % 3) * 9 * out(u), (7 + (i % 3) * 4) * (0.6 + u), 0, 7); c.fill();
    }
    c.globalAlpha = 1;
  }
}

function hills(c, scroll, speed, y, tall, color, seed) {
  c.fillStyle = color; c.beginPath(); c.moveTo(-10, 560);
  for (let x = -10; x <= 980; x += 14) { const u = (x + scroll * speed) / 170 + seed; c.lineTo(x, y - (Math.sin(u) * 0.6 + Math.sin(u * 0.47 + 2) * 0.8) * tall); }
  c.lineTo(980, 560); c.fill();
}
function every(gap, scroll, speed, margin, draw) {
  const s = scroll * speed, first = Math.floor((s - margin) / gap);
  for (let i = first; i * gap - s < 960 + margin; i++) draw(i * gap - s, m.random(i * 31 + gap), i);
}
function cartoon(c, t) {
  const p = pose(t), s = p.scroll;
  c.save(); c.beginPath(); c.rect(0, 0, 960, 540); c.clip();
  const sky = c.createLinearGradient(0, 0, 0, 440); sky.addColorStop(0, "#7fd3dc"); sky.addColorStop(0.65, "#ffe6bd"); sky.addColorStop(1, "#ffd0a0");
  c.fillStyle = sky; c.fillRect(0, 0, 960, 540);
  c.fillStyle = "#fff6dd"; c.beginPath(); c.arc(730, 130, 50, 0, 7); c.fill(); c.globalAlpha = 0.25; c.beginPath(); c.arc(730, 130, 72, 0, 7); c.fill(); c.globalAlpha = 1;
  every(330, s + t * 9, 0.12, 120, (x, r) => { c.fillStyle = "#ffffffcc"; for (const [dx, dy, q] of [[-38, 5, 20], [-10, -7, 28], [24, 0, 24], [48, 7, 16]]) { c.beginPath(); c.arc(x + dx, 74 + r * 74 + dy, q, 0, 7); c.fill(); } });
  hills(c, s, 0.18, 330, 44, "#8cc6b4", 0); hills(c, s, 0.38, 388, 32, "#5fae8f", 3);
  every(290, s, 0.62, 80, (x, r) => {
    const h = 84 + r * 46; c.fillStyle = "#6b4a3d"; c.fillRect(x - 6, 424 - h * 0.5, 12, h * 0.55);
    c.fillStyle = "#3f9273"; for (const [dx, dy, q] of [[-24, 0, 30], [22, -5, 32], [0, -32, 34]]) { c.beginPath(); c.arc(x + dx, 424 - h * 0.62 + dy, q, 0, 7); c.fill(); }
  });
  c.fillStyle = "#f3bd74"; c.fillRect(0, 418, 960, 122); c.fillStyle = "#e2a35d"; c.fillRect(0, 418, 960, 6);
  every(132, s, 1, 40, (x, r) => { c.fillStyle = "#e2a35d"; c.beginPath(); c.ellipse(x, 476 + r * 42, 16 + r * 16, 4, 0, 0, 7); c.fill(); });
  every(240, s, 1, 40, (x, r) => { c.strokeStyle = "#3f9273"; c.lineWidth = 4; c.lineCap = "round"; for (const k of [-9, -2, 6]) { c.beginPath(); c.moveTo(x + k, 424); c.quadraticCurveTo(x + k * 1.4, 412, x + k * 2.2 + Math.sin(t * 2 + r * 9) * 2, 403 - r * 5); c.stroke(); } });
  c.save(); c.translate(-s, 0); hero(c, p); c.restore();
  c.restore();
}

// ---------- the software on the monitor ----------
// A photograph of the real Bone Wire window, 1600 by 900. The moving parts are drawn on top.
const STAGE = { x: 291.9, y: 108, w: 782.2, h: 440 }, GRID = { x: 210, y: 670, cell: 5, bottom: 852 }, STRIP = { x: 12, y: 611, w: 1290, step: 98 };
const photo = new Image();
let small = new Map();
function picture(f) {
  if (!small.has(f)) {
    const k = m.makeCanvas(188, 106), g = k.getContext("2d");
    g.scale(188 / 960, 106 / 540); cartoon(g, f / 12); small.set(f, k);
  }
  return small.get(f);
}
// The animator drags the playhead back and forth once, then lets it run on.
function cartoonTime(t) {
  const back = soft(part(t, 14.6, 15.4)) * 2.1 - soft(part(t, 15.5, 16.4)) * 2.1;
  return (t < 14.6 ? t : 14.6 + Math.max(0, t - 16.4)) - back;
}
function software(c, t) {
  const ct = cartoonTime(t), f = clamp(Math.floor(ct * 12), 0, 191), font = '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';
  c.fillStyle = "#08090a"; c.fillRect(0, 0, 1600, 900);
  if (photo.complete && photo.naturalWidth) c.drawImage(photo, 0, 0, 1600, 900);
  c.save(); c.beginPath(); c.rect(STRIP.x, STRIP.y - 2, STRIP.w, 58); c.clip();
  const slide = clamp(f - 6, 0, 179) * STRIP.step;
  for (let i = Math.max(0, f - 8); i < Math.min(192, f + 9); i++) {
    const x = STRIP.x + i * STRIP.step - slide;
    if (x < STRIP.x - 100 || x > STRIP.x + STRIP.w) continue;
    c.drawImage(picture(i), x, STRIP.y, 90, 51);
    if (i === f) { c.strokeStyle = "#ffc445"; c.lineWidth = 2.5; c.strokeRect(x, STRIP.y, 90, 51); }
  }
  c.restore();
  const x = GRID.x + (f + 0.5) * GRID.cell;
  c.fillStyle = "#fff"; c.fillRect(x - 0.75, GRID.y + 25, 1.5, GRID.bottom - GRID.y - 25);
  c.beginPath(); c.roundRect(x - 13, GRID.y + 5, 26, 19, 6); c.fill();
  c.fillStyle = "#0d0f11"; c.font = "11px " + font; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(f + 1, x, GRID.y + 15);
  c.fillStyle = "#f1f2f3"; c.font = "13px " + font; c.fillText(`00:${String(Math.floor(f / 12)).padStart(2, "0")}.${Math.floor(((f / 12) % 1) * 10)}  /  16.0s`, 990, 71);
  c.fillStyle = "#969ca2"; c.fillText(`Frame ${f + 1} of 192`, 706, 877);
  c.save(); c.translate(STAGE.x, STAGE.y); c.scale(STAGE.w / 960, STAGE.h / 540); cartoon(c, ct); c.restore();
  if (t > 13.4 && t < 17.2) { // The pointer, taking hold of the playhead.
    const u = soft(part(t, 13.4, 14.5)), px = t < 16.4 ? mix(900, x, u) : GRID.x + (Math.floor(14.6 * 12) + 0.5) * GRID.cell, py = mix(600, GRID.y + 16, u);
    c.save(); c.translate(px, py); c.beginPath(); for (const [a, b] of [[0, 0], [0, 26], [6, 20], [11, 31], [16, 29], [11, 18], [19, 18]]) c.lineTo(a, b); c.closePath(); c.fillStyle = "#fff"; c.fill(); c.strokeStyle = "#000"; c.lineWidth = 2; c.stroke(); c.restore();
  }
}

// ---------- the room ----------
const ROOM = { x: -2700, y: -1750, w: 7000, h: 3940 };
const box = (c, color, x, y, w, h, r = 0) => { c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
function glow(c, x, y, r, color) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, color.slice(0, 7) + "00"); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
function room(c, t) {
  c.save(); c.beginPath(); c.roundRect(ROOM.x, ROOM.y, ROOM.w, ROOM.h, 90); c.clip();
  box(c, "#28324f", ROOM.x, ROOM.y, ROOM.w, ROOM.h); box(c, "#1d2540", ROOM.x, 1500, ROOM.w, 70); box(c, "#4a3140", ROOM.x, 1570, ROOM.w, 700);
  for (let i = 0; i < 4; i++) box(c, "#3f2937", ROOM.x, 1690 + i * 130, ROOM.w, 8);
  // Window with a night town
  box(c, "#e9d7bd", -2250, -1150, 1350, 1650, 20); c.save(); c.beginPath(); c.rect(-2190, -1090, 1230, 1530); c.clip();
  const n = c.createLinearGradient(0, -1090, 0, 440); n.addColorStop(0, "#0c1433"); n.addColorStop(1, "#3c4a86"); c.fillStyle = n; c.fillRect(-2190, -1090, 1230, 1530);
  for (let i = 0; i < 46; i++) { c.globalAlpha = 0.45 + 0.4 * Math.sin(t * 2 + i * 1.7); c.fillStyle = "#fff"; c.fillRect(-2190 + m.random(i) * 1230, -1090 + m.random(i + 99) * 900, 9, 9); } c.globalAlpha = 1;
  c.fillStyle = "#fff3cf"; c.beginPath(); c.arc(-1330, -770, 115, 0, 7); c.fill(); c.fillStyle = "#141d42"; c.beginPath(); c.arc(-1284, -806, 100, 0, 7); c.fill();
  for (let i = 0; i < 9; i++) { const h = 270 + m.random(i + 7) * 480, x = -2200 + i * 142; box(c, i % 2 ? "#121a3a" : "#18224a", x, 440 - h, 146, h); for (let k = 0; k < 10; k++) if (m.random(i * 20 + k) > 0.45) box(c, "#ffcf70", x + 26 + (k % 2) * 58, 480 - h + Math.floor(k / 2) * 74, 30, 38); }
  c.restore(); box(c, "#e9d7bd", -1600, -1090, 44, 1530); box(c, "#e9d7bd", -2190, -350, 1230, 44); box(c, "#fff0d8", -2310, 480, 1470, 66, 12);
  // Pinned storyboard of this very cartoon
  [22, 46, 58, 66, 88].forEach((f, i) => { c.save(); c.translate(-260 + i * 520, -880 + (i % 2) * 36); c.rotate((i % 2 ? 1 : -1) * 0.03); box(c, "#fffaf0", -210, -140, 420, 300, 8); c.drawImage(picture(f), -188, -118, 376, 212); c.fillStyle = "#e8543f"; c.beginPath(); c.arc(0, -138, 17, 0, 7); c.fill(); c.restore(); });
  // Shelves
  for (let s = 0; s < 3; s++) {
    const y = -560 + s * 520; box(c, "#8a5a44", 2680, y, 1250, 46, 6);
    let x = 2740; for (let i = 0; i < 11; i++) { const w = 48 + m.random(s * 40 + i) * 44, h = 210 + m.random(s * 40 + i + 5) * 130; if (i === 6 + s) { x += 190; continue; } box(c, ["#e8543f", "#ffc445", "#22b3c0", "#f3e3c3", "#6a7fd1"][(i + s * 2) % 5], x, y - h, w, h, 6); x += w + 8; if (x > 3820) break; }
  }
  // String lights
  c.strokeStyle = "#141b30"; c.lineWidth = 12; c.beginPath(); for (let x = -2700; x < 4300; x += 700) { c.moveTo(x, -1560); c.quadraticCurveTo(x + 350, -1310, x + 700, -1560); } c.stroke();
  for (let i = 0; i < 40; i++) { const x = -2700 + i * 175 + 60, u = ((x + 2700) % 700) / 700, y = -1560 + 500 * u * (1 - u); glow(c, x, y + 26, 120, "#ffd98a55"); c.fillStyle = ["#ffd98a", "#ff9d7a", "#8fe3ea"][i % 3]; c.beginPath(); c.arc(x, y + 26, 22, 0, 7); c.fill(); }
  // Lamp, plant, rug
  c.fillStyle = "#6b3b56"; c.beginPath(); c.ellipse(1150, 2020, 1750, 190, 0, 0, 7); c.fill(); c.fillStyle = "#8a4d68"; c.beginPath(); c.ellipse(1150, 2015, 1480, 140, 0, 0, 7); c.fill();
  glow(c, -2150, 780, 1100, "#ffcf7a66"); box(c, "#141b30", -2166, 860, 32, 1010); box(c, "#141b30", -2330, 1850, 360, 36, 18); c.fillStyle = "#ffe2a4"; c.beginPath(); c.moveTo(-2270, 560); c.lineTo(-2030, 560); c.lineTo(-1900, 880); c.lineTo(-2400, 880); c.fill();
  c.strokeStyle = "#3f9273"; c.lineCap = "round"; for (let i = -4; i <= 4; i++) { c.lineWidth = 58; c.beginPath(); c.moveTo(3350, 1520); c.quadraticCurveTo(3350 + i * 70, 1130, 3350 + i * 140 + Math.sin(t + i) * 10, 1080 + Math.abs(i) * 90); c.stroke(); }
  c.fillStyle = "#e8876a"; c.beginPath(); c.moveTo(3110, 1500); c.lineTo(3590, 1500); c.lineTo(3520, 1890); c.lineTo(3180, 1890); c.fill();
  glow(c, 800, 450, 2300, "#7fd3dc40");
  // Desk and monitor
  box(c, "#5b3a30", -560, 1230, 90, 800); box(c, "#5b3a30", 2560, 1230, 90, 800);
  box(c, "#b98059", -700, 1130, 3500, 110, 16); box(c, "#8a5a44", -700, 1220, 3500, 74, 12);
  box(c, "#10141d", 700, 940, 200, 220); box(c, "#171c28", 470, 1140, 660, 44, 22);
  box(c, "#10141d", -44, -44, 1688, 1034, 34); box(c, "#22c3cf", 788, 936, 24, 24, 12);
  software(c, t);
  const shine = c.createLinearGradient(0, 0, 900, 900); shine.addColorStop(0, "#ffffff12"); shine.addColorStop(0.5, "#ffffff00"); c.fillStyle = shine; c.fillRect(0, 0, 1600, 900);
  // On the desk
  box(c, "#e8543f", -330, 990, 150, 160, 18); c.strokeStyle = "#e8543f"; c.lineWidth = 26; c.beginPath(); c.arc(-335, 1068, 44, 1.4, 4.9); c.stroke();
  [["#ffc445", -0.16], ["#22b3c0", 0.02], ["#f3e3c3", 0.17]].forEach(([k, a], i) => { c.save(); c.translate(2330 + i * 32, 1080); c.rotate(a); box(c, k, -11, -250, 22, 270, 6); c.restore(); }); box(c, "#3d4c7d", 2280, 1000, 160, 150, 14);
  animator(c, t);
  c.restore();
}
function animator(c, t) {
  const X = 1350 + 1750 * (1 - soft(part(t, 11.5, 13.3))), breathe = Math.sin(t * 1.9) * 5, drag = (cartoonTime(t) - 14.6) * 34 * part(t, 14.4, 14.6) * (1 - part(t, 16.4, 16.7)), busy = Math.sin(t * 5) * 9, turn = -0.05 + Math.sin(t * 0.8) * 0.025;
  box(c, "#2a3146", X + 210, 1168, 470, 40, 14); box(c, "#566187", X + 235, 1160, 420, 24, 10); // Drawing tablet
  box(c, "#d9dde6", X - 640, 1160, 430, 38, 12);
  const sleeve = (a, e, h, k) => { c.lineCap = c.lineJoin = "round"; c.strokeStyle = k; c.lineWidth = 150; c.beginPath(); c.moveTo(...a); c.quadraticCurveTo(e[0], e[1], h[0], h[1]); c.stroke(); c.fillStyle = "#c98e67"; c.beginPath(); c.arc(h[0], h[1] - 12, 62, 0, 7); c.fill(); };
  const hx = X + 450 + drag + busy, hy = 1112;
  c.strokeStyle = "#f5f6f8"; c.lineWidth = 18; c.lineCap = "round"; c.beginPath(); c.moveTo(hx - 48, hy + 52); c.lineTo(hx + 72, hy - 130); c.stroke();
  sleeve([X + 230, 1080 + breathe], [X + 520, 1330], [hx, hy], "#d99a2b"); sleeve([X - 230, 1080 + breathe], [X - 520, 1330], [X - 420, 1120], "#c88a20");
  // Chair, back and head
  box(c, "#141827", X - 36, 1700, 72, 260); c.strokeStyle = "#141827"; c.lineWidth = 46; for (const k of [-260, 260]) { c.beginPath(); c.moveTo(X, 1930); c.lineTo(X + k, 2010); c.stroke(); } for (const k of [-262, 0, 262]) { c.fillStyle = "#0d101b"; c.beginPath(); c.arc(X + k, 2030, 38, 0, 7); c.fill(); }
  c.fillStyle = "#eaa834"; c.beginPath(); c.moveTo(X - 300, 1740); c.bezierCurveTo(X - 350, 1300, X - 380, 1000 + breathe, X - 120, 950 + breathe); c.lineTo(X + 120, 950 + breathe); c.bezierCurveTo(X + 380, 1000 + breathe, X + 350, 1300, X + 300, 1740); c.fill();
  box(c, "#b3754f", X - 62, 850 + breathe, 124, 140, 40);
  box(c, "#c98a22", X - 130, 930 + breathe, 260, 58, 29);
  c.save(); c.translate(X, 760 + breathe); c.rotate(turn);
  c.fillStyle = "#c98e67"; for (const k of [-168, 168]) { c.beginPath(); c.ellipse(k, 30, 34, 50, 0, 0, 7); c.fill(); }
  c.fillStyle = "#3a2230"; c.beginPath(); c.ellipse(0, -10, 176, 190, 0, 0, 7); c.fill(); c.beginPath(); c.arc(26, -226, 88, 0, 7); c.fill(); c.fillStyle = "#4d2f40"; c.beginPath(); c.ellipse(-50, -70, 60, 90, 0.5, 0, 7); c.fill();
  c.strokeStyle = "#f3f4f6"; c.lineWidth = 32; c.beginPath(); c.arc(0, -8, 190, Math.PI + 0.1, -0.1); c.stroke(); for (const k of [-222, 156]) box(c, "#22b3c0", k, -42, 66, 130, 28);
  c.restore();
  box(c, "#232a40", X - 290, 1290, 580, 440, 90); box(c, "#2f3855", X - 250, 1330, 500, 350, 70);
}

// ---------- the camera ----------
const VIEWS = [
  [0, STAGE, "fill"], [7.6, STAGE, "fill"], [10.4, { x: -20, y: -20, w: 1640, h: 940 }], [11.6, { x: -20, y: -20, w: 1640, h: 940 }],
  [14.4, { x: -760, y: -420, w: 3600, h: 2100 }], [16.7, { x: -860, y: -480, w: 3800, h: 2220 }], [19.4, { x: -2790, y: -1800, w: 7180, h: 4040 }], [19.9, { x: -2850, y: -1834, w: 7300, h: 4108 }], [22.2, { x: -2700 - 7e6, y: -1750 - 3.94e6, w: 1.4e7, h: 7.88e6 }],
];
function camera(t, w, h) {
  const fit = ([, r, how]) => { const k = how ? Math.max(w / r.w, h / r.h) : Math.min(w / r.w, h / r.h); return { k, x: r.x + r.w / 2, y: r.y + r.h / 2 }; };
  let i = 0; while (i < VIEWS.length - 2 && t > VIEWS[i + 1][0]) i++;
  const a = fit(VIEWS[i]), b = fit(VIEWS[i + 1]), last = i === VIEWS.length - 2, p = part(t, VIEWS[i][0], VIEWS[i + 1][0]), u = last ? p * p : soft(p);
  const k = Math.exp(mix(Math.log(a.k), Math.log(b.k), u)), same = Math.abs(1 / b.k - 1 / a.k) < 1e-9, q = same ? u : (1 / k - 1 / a.k) / (1 / b.k - 1 / a.k); // Keeps one point still while zooming, like a real pull back.
  return { k, x: mix(a.x, b.x, q), y: mix(a.y, b.y, q) };
}

// ---------- the logo ----------
function logo(c, w, h, t) {
  const T = t - 22.7, size = Math.min(w / 1000, h / 620), iris = soft(part(T, 0, 0.9)) * Math.hypot(w, h) * 0.55;
  if (T < 0) return;
  c.fillStyle = "#f4efe4"; c.beginPath(); c.arc(w / 2, h / 2, iris, 0, 7); c.fill();
  c.save(); c.translate(w / 2, h / 2); c.scale(size, size);
  const lift = soft(part(T, 3.0, 3.7)), k = mix(1, 0.8, lift); c.translate(0, -58 * lift); c.scale(k, k);
  // The mark: a wire runs from joint to joint, and each joint pops in as it arrives.
  const pts = [[-92, 0], [-6, -112], [86, -160]], u = soft(part(T, 0.55, 1.35)) * 2; c.fillStyle = c.strokeStyle = "#000"; c.lineWidth = 26; c.lineCap = "round";
  c.beginPath(); c.moveTo(...pts[0]); if (u > 0) for (let i = 0; i < 2; i++) { const q = clamp(u - i); if (q > 0) c.lineTo(mix(pts[i][0], pts[i + 1][0], q), mix(pts[i][1], pts[i + 1][1], q)); } if (T > 0.55) c.stroke();
  pts.forEach(([x, y], i) => { const q = pop(part(T, 0.4 + i * 0.4, 0.8 + i * 0.4)); c.beginPath(); c.arc(x, y, [46, 38, 46][i] * q, 0, 7); c.fill(); });
  // Name, letter by letter from below a line
  c.font = '900 122px "Arial Black", "Segoe UI Black", "Segoe UI", Arial, sans-serif'; c.textAlign = "left"; c.textBaseline = "alphabetic";
  const word = "BONE WIRE", full = c.measureText(word).width; c.save(); c.beginPath(); c.rect(-600, 30, 1200, 132); c.clip();
  [...word].forEach((ch, i) => { const q = pop(part(T, 1.15 + i * 0.06, 1.7 + i * 0.06)); c.fillText(ch, -full / 2 + c.measureText(word.slice(0, i)).width, 158 + (1 - q) * 190); }); c.restore();
  const wide = (text, y, px, weight, at, space) => { const q = out(part(T, at, at + 0.7)); if (q <= 0) return; c.save(); c.globalAlpha *= q; c.font = `${weight} ${px}px "Segoe UI", system-ui, sans-serif`; c.letterSpacing = space * mix(1.8, 1, q) + "px"; c.textAlign = "center"; c.fillText(text, space / 2, y); c.restore(); };
  wide("ANIMATION SYSTEM", 212, 32, 600, 1.9, 17);
  c.restore();
  c.save(); c.translate(w / 2, h / 2); c.scale(size, size); c.fillStyle = "#000"; const line = out(part(T, 3.4, 3.9)); c.fillRect(-150 * line, 150, 300 * line, 5);
  wide("ANIMATION MADE EASY", 205, 36, 700, 3.6, 7); wide("MADE BY BONEWIRE ANIMATIONS, INC.", 246, 17, 500, 4.1, 3.5); c.restore();
}

function frame(c, w, h, t) {
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = "#000"; c.fillRect(0, 0, w, h);
  if (t < 22.6) {
    const v = camera(t, w, h); c.setTransform(v.k, 0, 0, v.k, w / 2 - v.x * v.k, h / 2 - v.y * v.k);
    if (t <= 7.6) { c.translate(STAGE.x, STAGE.y); c.scale(STAGE.w / 960, STAGE.h / 540); cartoon(c, t); }
    else if (ROOM.w * v.k > 24) room(c, t);
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (ROOM.w * v.k <= 400) { c.globalAlpha = (1 - part(t, 22.0, 22.5)) * part(400 - ROOM.w * v.k, 0, 300); c.fillStyle = "#ffe2a4"; const cx = w / 2 + (ROOM.x + ROOM.w / 2 - v.x) * v.k, cy = h / 2 + (ROOM.y + ROOM.h / 2 - v.y) * v.k; c.beginPath(); c.arc(cx, cy, 3, 0, 7); c.fill(); c.globalAlpha = 1; }
    const dark = 1 - part(t, 0.6, 1.7); if (dark) { c.globalAlpha = dark; c.fillStyle = "#000"; c.fillRect(0, 0, w, h); c.globalAlpha = 1; }
  }
  logo(c, w, h, t);
  c.setTransform(1, 0, 0, 1, 0, 0);
  const end = part(t, LENGTH - 0.8, LENGTH); if (end) { c.globalAlpha = end; c.fillStyle = "#08090a"; c.fillRect(0, 0, w, h); c.globalAlpha = 1; }
}

// ---------- sound, made by the computer as it plays ----------
function soundtrack(audio, to) {
  const note = (at, hz, long, loud, type = "triangle", slide = hz) => {
    const o = audio.createOscillator(), g = audio.createGain(); o.type = type; o.frequency.setValueAtTime(hz, at); o.frequency.exponentialRampToValueAtTime(slide, at + long);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + long); o.connect(g).connect(to); o.start(at); o.stop(at + long + 0.05);
  };
  const list = [], add = (t, fn) => list.push([t, fn]);
  for (let t = 0.8 + STRIDE / SPEED; t < 17.4; t += STRIDE / SPEED) if ((t < 3.9 || t > 7) && !(t > 14.4 && t < 16.5)) add(t, (at) => note(at, 150, 0.07, t < 9 ? 0.16 : 0.05, "sine", 70));
  add(5.05, (at) => note(at, 260, 0.6, 0.14, "sine", 1050)); add(5.75, (at) => note(at, 900, 0.38, 0.07, "sine", 330)); add(6.15, (at) => note(at, 130, 0.28, 0.5, "sine", 42));
  for (const [t, a, b] of [[14.7, 700, 420], [15.6, 420, 760]]) add(t, (at) => note(at, a, 0.6, 0.03, "sawtooth", b));
  const chords = [[0, 4, 7, 12], [-3, 0, 4, 9], [5, 9, 12, 17], [7, 11, 14, 19]], hz = (n) => 261.6 * 2 ** (n / 12);
  for (let i = 0; i < 80; i++) { const t = 1.2 + i * 0.25; if (t < 4.2 || (t > 6.7 && t < 20.6)) { const k = chords[Math.floor(i / 8) % 4]; add(t, (at) => { note(at, hz(k[[0, 2, 1, 3, 2, 1, 3, 2][i % 8]]), 0.45, 0.055); if (i % 8 === 0) note(at, hz(k[0] - 12), 1.8, 0.09, "sine"); }); } }
  add(20.2, (at) => note(at, 420, 2.1, 0.05, "sine", 55));
  [23.15, 23.55, 23.95].forEach((t, i) => add(t, (at) => note(at, hz([0, 7, 12][i]), 0.5, 0.13)));
  add(24.4, (at) => [-12, 0, 4, 7, 12].forEach((n) => note(at, hz(n), 2.6, 0.085))); add(26.4, (at) => [-7, 0, 5, 9].forEach((n) => note(at, hz(n), 1.1, 0.06))); add(27.2, (at) => [-12, 0, 7, 12, 16].forEach((n) => note(at, hz(n), 2.8, 0.075)));
  return list.sort((a, b) => a[0] - b[0]);
}

const remember = () => { try { localStorage.setItem("bonewire-intro", "done"); } catch { /* It may play again next time. */ } };
const played = () => { try { return localStorage.getItem("bonewire-intro") === "done"; } catch { return true; } };
// Plays once after installing. With again it always plays. Resolves when it ends or is skipped.
async function playIntro({ again = false } = {}) {
  if (!again && (played() || matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
  remember();
  const box = $("intro"), canvas = $("introPicture"), c = canvas.getContext("2d");
  photo.src = "assets/intro-app.webp"; await photo.decode().catch(() => {});
  let audio = null, volume = null, list = [], next = 0, muted = false, over = false;
  try { audio = new AudioContext(); volume = audio.createGain(); volume.connect(audio.destination); list = soundtrack(audio, volume); audio.resume().catch(() => {}); } catch { audio = null; }
  const mute = () => { muted = !muted; if (volume) volume.gain.value = muted ? 0 : 1; $("introMute").textContent = muted ? "Sound on" : "Mute"; };
  $("introMute").textContent = "Mute";
  const size = () => { const k = Math.min(window.devicePixelRatio || 1, 2560 / Math.max(1, innerWidth)); canvas.width = Math.round(innerWidth * k); canvas.height = Math.round(innerHeight * k); };
  size(); box.showModal(); $("introSkip").focus();
  await new Promise((done) => {
    let t = 0, last = performance.now();
    const skip = () => { over = true; };
    const cancel = (e) => { e.preventDefault(); skip(); };
    const draw = (now) => {
      t += Math.min(0.1, (now - last) / 1000); last = now; // After a pause it carries on instead of jumping ahead.
      if (over || t >= LENGTH) {
        removeEventListener("resize", size); $("introSkip").removeEventListener("click", skip); $("introMute").removeEventListener("click", mute); box.removeEventListener("cancel", cancel);
        box.close(); if (audio) audio.close(); small = new Map(); return done();
      }
      frame(c, canvas.width, canvas.height, t);
      while (next < list.length && list[next][0] <= t) { if (audio.state === "running" && t - list[next][0] < 0.2) list[next][1](audio.currentTime + 0.01); next++; }
      requestAnimationFrame(draw);
    };
    addEventListener("resize", size); $("introSkip").addEventListener("click", skip); $("introMute").addEventListener("click", mute); box.addEventListener("cancel", cancel);
    requestAnimationFrame((now) => { last = now; draw(now); });
  });
}
Object.assign(m, { playIntro, introFrame: frame, introPhoto: photo });
})();
