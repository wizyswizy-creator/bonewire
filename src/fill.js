// Paint bucket. Works on plain pixel data, so it can be tested without a screen.
(function () {
// Grows marked pixels outward by r in every direction (a square brush).
function grow(mask, w, h, r) {
  if (r <= 0) return mask;
  const pass = (src, count, length, step, stride) => {
    const out = new Uint8Array(src.length);
    for (let line = 0; line < count; line++) {
      const base = line * stride;
      let near = -Infinity;
      for (let i = 0; i < length; i++) {
        if (src[base + i * step]) near = i;
        if (i - near <= r) out[base + i * step] = 1;
      }
      near = Infinity;
      for (let i = length - 1; i >= 0; i--) {
        if (src[base + i * step]) near = i;
        if (near - i <= r) out[base + i * step] = 1;
      }
    }
    return out;
  };
  return pass(pass(mask, h, w, 1, w), w, h, w, 1);
}

function flood(wall, w, h, x, y) {
  const out = new Uint8Array(w * h);
  const stack = [y * w + x];
  while (stack.length) {
    const start = stack.pop();
    if (out[start] || wall[start]) continue;
    const row = start - (start % w);
    let a = start, b = start;
    while (a > row && !wall[a - 1] && !out[a - 1]) a--;
    while (b < row + w - 1 && !wall[b + 1] && !out[b + 1]) b++;
    for (let i = a; i <= b; i++) out[i] = 1;
    for (const next of [-w, w]) {
      if (a + next < 0 || a + next >= w * h) continue;
      for (let i = a + next; i <= b + next; i++) {
        if (!wall[i] && !out[i] && (i === a + next || wall[i - 1] || out[i - 1])) stack.push(i);
      }
    }
  }
  return out;
}

// Finds the area around (x, y). gap closes openings up to about that many pixels wide.
// Returns the area as rows: [y, first x, last x, y, first x, last x, ...]
function fillRuns(pixels, w, h, x, y, gap = 0) {
  x = Math.floor(x); y = Math.floor(y);
  if (x < 0 || y < 0 || x >= w || y >= h) return null;
  const at = (y * w + x) * 4;
  const [r, g, b, a] = pixels.subarray(at, at + 4);
  const wall = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const d = Math.abs(pixels[p + 3] - a) +
      (a ? Math.abs(pixels[p] - r) + Math.abs(pixels[p + 1] - g) + Math.abs(pixels[p + 2] - b) : 0);
    if (d > 48) wall[i] = 1;
  }
  let reach = Math.ceil(gap / 2);
  let thick = grow(wall, w, h, reach);
  if (thick[y * w + x]) { reach = 0; thick = wall; } // Clicked in a tight corner.
  // Grow back what gap closing took, plus 2 pixels so color tucks under the lines.
  const area = grow(flood(thick, w, h, x, y), w, h, reach + 2);
  const runs = [];
  for (let row = 0; row < h; row++) {
    let start = -1;
    for (let col = 0; col <= w; col++) {
      const on = col < w && area[row * w + col];
      if (on && start < 0) start = col;
      if (!on && start >= 0) { runs.push(row, start, col - 1); start = -1; }
    }
  }
  return runs;
}

function runsContain(runs, x, y) {
  x = Math.floor(x); y = Math.floor(y);
  for (let i = 0; i < runs.length; i += 3) if (runs[i] === y && x >= runs[i + 1] && x <= runs[i + 2]) return true;
  return false;
}

// ---------- shapes of items: size, hit testing, moving ----------
const m = globalThis.Bonewire;

function itemBounds(items) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const see = (x, y, r = 0) => { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); };
  for (const it of items) {
    if (it.type === "stroke") for (const p of it.points) see(p.x, p.y, it.brush && m.strokeReach ? m.strokeReach(it) : it.size / 2 + 1);
    if (it.type === "fill") for (let i = 0; i < it.runs.length; i += 3) { see(it.runs[i + 1], it.runs[i]); see(it.runs[i + 2] + 1, it.runs[i] + 1); }
    if (it.type === "image") for (const [x, y] of [[0, 0], [it.w, 0], [0, it.h], [it.w, it.h]]) { const p = m.apply(it.matrix, { x, y }); see(p.x, p.y); }
  }
  return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

// True if a point is on a line, or within reach of it.
function touches(stroke, p, reach) {
  const pts = stroke.points, limit = reach + stroke.size / 2;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t) <= limit) return true;
  }
  return false;
}
function hits(it, p, reach) {
  if (it.type === "stroke") return touches(it, p, reach);
  if (it.type === "fill") return runsContain(it.runs, p.x, p.y);
  const q = m.apply(m.invert(it.matrix), p);
  return q.x >= 0 && q.y >= 0 && q.x <= it.w && q.y <= it.h;
}
// Topmost item at a point, or -1. Lines are in front of fills, and fills in front of pictures.
function itemAt(items, p, reach) {
  for (const type of ["stroke", "fill", "image"]) {
    const i = items.findLastIndex((it) => it.type === type && hits(it, p, reach));
    if (i !== -1) return i;
  }
  return -1;
}
function inBox(it, box) {
  const inside = (x, y) => x >= box.x && y >= box.y && x <= box.x + box.w && y <= box.y + box.h;
  if (it.type === "stroke") return it.points.some((p) => inside(p.x, p.y));
  const b = itemBounds([it]);
  return inside(b.x, b.y) && inside(b.x + b.w, b.y + b.h);
}

function transformRuns(runs, t) {
  if (t[0] === 1 && t[1] === 0 && t[2] === 0 && t[3] === 1) {
    const dx = Math.round(t[4]), dy = Math.round(t[5]);
    return runs.map((v, i) => v + (i % 3 === 0 ? dy : dx));
  }
  const b = itemBounds([{ type: "fill", runs }]), mask = new Uint8Array(b.w * b.h);
  for (let i = 0; i < runs.length; i += 3) mask.fill(1, (runs[i] - b.y) * b.w + runs[i + 1] - b.x, (runs[i] - b.y) * b.w + runs[i + 2] - b.x + 1);
  const corners = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].map(([x, y]) => m.apply(t, { x, y }));
  const range = (k) => [Math.max(-8000, Math.floor(Math.min(...corners.map((c) => c[k])))), Math.min(8000, Math.ceil(Math.max(...corners.map((c) => c[k]))))];
  const [x0, x1] = range("x"), [y0, y1] = range("y"), back = m.invert(t), out = [];
  for (let y = y0; y < y1; y++) {
    let start = null;
    for (let x = x0; x <= x1; x++) {
      const u = Math.floor(back[0] * (x + 0.5) + back[2] * (y + 0.5) + back[4]) - b.x;
      const v = Math.floor(back[1] * (x + 0.5) + back[3] * (y + 0.5) + back[5]) - b.y;
      const on = x < x1 && u >= 0 && v >= 0 && u < b.w && v < b.h && mask[v * b.w + u];
      if (on && start === null) start = x;
      if (!on && start !== null) { out.push(y, start, x - 1); start = null; }
    }
  }
  return out;
}
function transformItem(it, t) {
  if (it.type === "stroke") return { ...it, size: it.size * m.scaleOf(t), points: it.points.map((p) => m.apply(t, p)) };
  if (it.type === "image") return { ...it, matrix: m.multiply(t, it.matrix) };
  return { ...it, runs: transformRuns(it.runs, t) };
}

Object.assign(m, { fillRuns, runsContain, itemBounds, touches, itemAt, inBox, transformItem });
})();
