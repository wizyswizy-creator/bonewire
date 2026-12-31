// Brushes with their own character: glitter, crayon, spray, marker and the ones people make.
// Everything random comes from the line's saved seed, so a line looks the same every time
// it is drawn, and drawing it piece by piece gives the same picture as drawing it at once.
(function () {
const m = globalThis.Bonewire;
const rand = m.random;
const wideAt = (stroke, p, feel = 0.8) => stroke.size * (1 - feel + feel * p.pressure);
const between = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const piece = (stroke, i) => { const a = stroke.points[Math.max(0, i - 1)], b = stroke.points[i]; return { a, b, length: Math.hypot(b.x - a.x, b.y - a.y) }; };
// A color moved toward white (up) or black (down).
function shade(hex, amount) {
  const to = amount > 0 ? 255 : 0, k = Math.abs(amount);
  return "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + to * k).toString(16).padStart(2, "0")).join("");
}

// Waxy: small marks that miss the low spots of the paper. The paper itself never moves.
function crayon(c, stroke, i, color) {
  const { a, b, length } = piece(stroke, i), wide = wideAt(stroke, b), grain = Math.max(1, Math.min(2.4, wide / 9));
  const count = Math.min(1600, Math.ceil(((length + wide * 0.15) * wide * 1.7) / (grain * grain)));
  c.fillStyle = color;
  for (let n = 0; n < count; n++) {
    const s = stroke.seed + i * 7919 + n * 3, p = between(a, b, rand(s)), angle = rand(s + 1) * Math.PI * 2, away = Math.sqrt(rand(s + 2)) * wide * 0.5;
    const x = p.x + Math.cos(angle) * away, y = p.y + Math.sin(angle) * away;
    if (rand((Math.floor(x / (grain * 1.6)) * 73856093) ^ (Math.floor(y / (grain * 1.6)) * 19349663)) < 0.3 + (away / wide) * 0.5) continue;
    c.fillRect(x - grain / 2, y - grain / 2, grain, grain);
  }
}
// A soft cloud of dots, thicker in the middle. Staying in one place adds more of them.
function spray(c, stroke, i, color) {
  const { a, b, length } = piece(stroke, i), wide = wideAt(stroke, b) * 1.6, count = Math.min(900, Math.ceil((length + 3) * (1.2 + wide * 0.11)));
  c.fillStyle = color;
  for (let n = 0; n < count; n++) {
    const s = stroke.seed + i * 7919 + n * 5, p = between(a, b, rand(s)), angle = rand(s + 1) * Math.PI * 2, away = (rand(s + 2) + rand(s + 3)) * 0.5 * rand(s + 4) * wide;
    const dot = 0.6 + rand(s + 3) * Math.min(1.5, wide / 22);
    c.beginPath(); c.arc(p.x + Math.cos(angle) * away, p.y + Math.sin(angle) * away, dot, 0, 7); c.fill();
  }
}
// A thin line with sparkles in lighter and darker shades of the color.
function glitter(c, stroke, i, color) {
  const { a, b, length } = piece(stroke, i), wide = wideAt(stroke, b);
  c.strokeStyle = c.fillStyle = color; c.lineCap = "round"; c.lineWidth = wide * 0.55;
  c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
  const every = Math.max(2.2, stroke.size * 0.17), count = Math.min(200, Math.floor(length / every + rand(stroke.seed + i * 31)));
  for (let n = 0; n < count; n++) {
    const s = stroke.seed + i * 7919 + n * 7, p = between(a, b, rand(s)), angle = rand(s + 1) * Math.PI * 2, away = rand(s + 2) * wide * 0.62;
    const r = Math.max(0.8, stroke.size * (0.05 + rand(s + 3) ** 3 * 0.24)), x = p.x + Math.cos(angle) * away, y = p.y + Math.sin(angle) * away, turn = rand(s + 5) * 1.6;
    c.fillStyle = shade(color, rand(s + 4) < 0.7 ? 0.45 + rand(s + 6) * 0.5 : -0.35);
    c.beginPath();
    for (let k = 0; k < 8; k++) { const q = k % 2 ? r * 0.32 : r, w = turn + (k * Math.PI) / 4; c.lineTo(x + Math.cos(w) * q, y + Math.sin(w) * q); }
    c.fill();
  }
}
// Even and square-ended. drawItems and the live line make it see-through as a whole.
function marker(c, stroke, i, color) {
  const { a, b } = piece(stroke, i);
  c.strokeStyle = color; c.lineCap = "round"; c.lineWidth = wideAt(stroke, b, 0.3);
  c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
}

// ---------- brushes people make ----------
// tip: { shape, softness, texture, spacing, scatter, pressure, mask }. mask is a drawn tip,
// 16 by 16, one hex digit for how solid each spot is.
const TIP = { shape: "round", softness: 0.2, texture: 0, spacing: 0.15, scatter: 0, pressure: 0.8 };
const TIP_SIZE = 64, stamps = new Map();
function stampFor(tip, color) {
  const key = JSON.stringify([tip.shape, tip.softness, tip.texture, tip.mask, color]);
  if (stamps.has(key)) return stamps.get(key);
  const k = m.makeCanvas(TIP_SIZE, TIP_SIZE), c = k.getContext("2d"), r = TIP_SIZE / 2;
  if (tip.mask) {
    const small = m.makeCanvas(16, 16), s = small.getContext("2d"), data = s.createImageData(16, 16);
    for (let i = 0; i < 256; i++) data.data[i * 4 + 3] = parseInt(tip.mask[i], 16) * 17;
    s.putImageData(data, 0, 0); c.imageSmoothingQuality = "high"; c.drawImage(small, 0, 0, TIP_SIZE, TIP_SIZE);
  } else {
    const hard = 1 - Math.min(0.98, tip.softness);
    c.fillStyle = "#000"; c.beginPath();
    if (tip.shape === "square") c.rect(6, 6, TIP_SIZE - 12, TIP_SIZE - 12);
    else if (tip.shape === "star") for (let i = 0; i < 10; i++) { const q = i % 2 ? r * 0.42 : r * 0.96, w = (i * Math.PI) / 5 - Math.PI / 2; c.lineTo(r + Math.cos(w) * q, r + Math.sin(w) * q); }
    else if (tip.shape === "flat") c.ellipse(r, r, r * 0.96, r * 0.24, -0.6, 0, 7);
    else c.arc(r, r, r * 0.96, 0, 7);
    c.fill();
    if (tip.softness > 0) {
      const g = c.createRadialGradient(r, r, r * hard * 0.96, r, r, r * 0.98);
      g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)");
      c.globalCompositeOperation = "destination-in"; c.fillStyle = g; c.fillRect(0, 0, TIP_SIZE, TIP_SIZE);
    }
  }
  if (tip.texture > 0) {
    c.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 900 * tip.texture; i++) { c.globalAlpha = 0.4 + rand(i + 9) * 0.6; c.fillRect(rand(i * 3) * TIP_SIZE, rand(i * 3 + 1) * TIP_SIZE, 1 + rand(i * 3 + 2) * 4, 1 + rand(i * 5) * 4); }
    c.globalAlpha = 1;
  }
  c.globalCompositeOperation = "source-in"; c.fillStyle = color; c.fillRect(0, 0, TIP_SIZE, TIP_SIZE);
  if (stamps.size > 60) stamps.delete(stamps.keys().next().value);
  stamps.set(key, k);
  return k;
}
const shortTo = (stroke, i) => { let sum = 0; for (let n = 1; n < i; n++) sum += piece(stroke, n).length; return sum; };
function custom(c, stroke, i, color, before) {
  const tip = stroke.tip, { a, b, length } = piece(stroke, i), image = stampFor(tip, color), gap = Math.max(0.7, stroke.size * Math.max(0.03, tip.spacing));
  // Stamps sit at even distances along the whole line, whatever the points are.
  for (let n = i === 0 ? 0 : Math.floor(before / gap) + 1; n * gap <= before + length; n++) {
    const t = length ? (n * gap - before) / length : 0, p = between(a, b, t), s = stroke.seed + n * 13;
    const w = Math.max(0.5, wideAt(stroke, { pressure: a.pressure + (b.pressure - a.pressure) * t }, tip.pressure)), off = tip.scatter * stroke.size;
    const x = p.x + (rand(s) - 0.5) * 2 * off, y = p.y + (rand(s + 1) - 0.5) * 2 * off;
    if (tip.scatter > 0 || tip.texture > 0) { c.save(); c.translate(x, y); c.rotate(rand(s + 2) * 6.28); c.drawImage(image, -w / 2, -w / 2, w, w); c.restore(); }
    else c.drawImage(image, x - w / 2, y - w / 2, w, w);
  }
}

const KINDS = { crayon, spray, glitter, marker, custom };
// Draws the pieces of a line from the point number `from`. False when the kind is not one of these.
function brushPieces(c, stroke, color, from) {
  const draw = Object.hasOwn(KINDS, stroke.brush || "") && KINDS[stroke.brush];
  if (!draw) return false;
  let before = stroke.brush === "custom" ? shortTo(stroke, Math.max(0, from)) : 0;
  for (let i = from; i < stroke.points.length; i++) { draw(c, stroke, i, color, before); if (i) before += piece(stroke, i).length; }
  return true;
}
// How far paint can land from the middle of the line.
const strokeReach = (it) => (it.brush === "spray" ? it.size * 1.7 : it.brush === "glitter" ? it.size * 1.1 : it.brush === "custom" ? it.size * (0.75 + (it.tip ? it.tip.scatter : 0)) : it.size / 2) + 1;
const seeThrough = (kind) => (kind === "marker" ? 0.55 : 1);
Object.assign(m, { brushPieces, strokeReach, seeThrough, shade, TIP });
})();
