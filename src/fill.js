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

Object.assign(globalThis.Bonewire, { fillRuns, runsContain });
})();
