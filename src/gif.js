// Makes animated GIF files. One set of up to 255 colors is chosen for the whole animation.
(function () {
const m = globalThis.Bonewire;

// Picks colors by cutting the box with the widest spread in half, again and again.
function chooseColors(samples, count) {
  let boxes = [samples];
  const spread = (box) => {
    let best = [0, 0];
    for (let ch = 0; ch < 3; ch++) { let lo = 255, hi = 0; for (const p of box) { const v = (p >> (16 - ch * 8)) & 255; if (v < lo) lo = v; if (v > hi) hi = v; } if (hi - lo > best[0]) best = [hi - lo, ch]; }
    return best;
  };
  const info = new Map([[samples, spread(samples)]]);
  while (boxes.length < count) {
    let pick = null, top = 0;
    for (const b of boxes) { const s = info.get(b)[0] * Math.log2(b.length + 1); if (b.length > 1 && info.get(b)[0] > 0 && s > top) { top = s; pick = b; } }
    if (!pick) break;
    const shift = 16 - info.get(pick)[1] * 8;
    pick.sort((a, b) => ((a >> shift) & 255) - ((b >> shift) & 255));
    let cut = pick.length >> 1; // Never between two of the same.
    const at = (i) => (pick[i] >> shift) & 255;
    while (cut < pick.length - 1 && at(cut) === at(cut - 1)) cut++;
    if (at(cut) === at(cut - 1)) { cut = pick.length >> 1; while (cut > 1 && at(cut) === at(cut - 1)) cut--; }
    const halves = [pick.slice(0, cut), pick.slice(cut)];
    boxes = boxes.filter((b) => b !== pick).concat(halves);
    for (const h of halves) info.set(h, spread(h));
  }
  return boxes.map((box) => { let r = 0, g = 0, b = 0; for (const p of box) { r += p >> 16; g += (p >> 8) & 255; b += p & 255; } return [Math.round(r / box.length), Math.round(g / box.length), Math.round(b / box.length)]; });
}

function lzw(pixels, bits, out) {
  const clear = 1 << bits, end = clear + 1;
  let size = bits + 1, next = end + 1, table = new Map(), hold = 0, held = 0, block = [];
  const byte = (b) => { block.push(b); if (block.length === 255) { out.push(255, ...block); block = []; } };
  const put = (code) => { hold |= code << held; held += size; while (held >= 8) { byte(hold & 255); hold >>>= 8; held -= 8; } };
  out.push(bits);
  put(clear);
  let run = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const p = pixels[i], key = run * 256 + p, known = table.get(key);
    if (known !== undefined) { run = known; continue; }
    put(run);
    if (next < 4096) { if (next === 1 << size) size++; table.set(key, next++); }
    else { put(clear); size = bits + 1; next = end + 1; table = new Map(); }
    run = p;
  }
  put(run); put(end);
  if (held) byte(hold & 255);
  if (block.length) out.push(block.length, ...block);
  out.push(0);
}

// width is the finished width in pixels. The height follows the shape of the picture.
async function gifFile(project, width, progress) {
  await m.loadPictures(project);
  const k = Math.min(1, width / project.width), w = Math.max(1, Math.round(project.width * k)), h = Math.max(1, Math.round(project.height * k)), clear = project.background.type === "none";
  const full = m.makeCanvas(project.width, project.height), small = m.makeCanvas(w, h), f2 = full.getContext("2d"), c = small.getContext("2d", { willReadFrequently: true });
  const frameData = (f) => {
    m.renderFrame(f2, project, f, clear ? undefined : "#ffffff");
    c.clearRect(0, 0, w, h); c.imageSmoothingQuality = "high"; c.drawImage(full, 0, 0, w, h);
    return c.getImageData(0, 0, w, h).data;
  };
  // Look at up to 24 frames spread over the animation to choose the colors.
  const samples = [], looks = Math.min(24, project.frameCount), step = Math.max(1, Math.floor((w * h * looks) / 60000));
  for (let i = 0; i < looks; i++) { const d = frameData(Math.floor((i * project.frameCount) / looks)); for (let p = (i * 7) % step; p < w * h; p += step) if (d[p * 4 + 3] > 127) samples.push((d[p * 4] << 16) | (d[p * 4 + 1] << 8) | d[p * 4 + 2]); }
  // Palette colors first, so flat areas match the drawing exactly.
  const own = project.palette.map((s) => parseInt(s.color.slice(1), 16)), fixed = [...new Set([...own, ...(project.background.type === "color" ? [parseInt(project.background.color.slice(1), 16)] : [])])].slice(0, 96).map((v) => [v >> 16, (v >> 8) & 255, v & 255]);
  const colors = [...fixed, ...(samples.length ? chooseColors(samples, 255 - fixed.length) : [])], none = 255, near = new Int16Array(32768).fill(-1);
  const closest = (r, g, b) => { let best = 0, d = Infinity; for (let i = 0; i < colors.length; i++) { const q = colors[i], e = 2 * (q[0] - r) ** 2 + 4 * (q[1] - g) ** 2 + 3 * (q[2] - b) ** 2; if (e < d) { d = e; best = i; } } return best; };
  const exact = new Map(fixed.map((q, i) => [(q[0] << 16) | (q[1] << 8) | q[2], i]));
  const out = [], word = (n) => out.push(n & 255, (n >> 8) & 255), chunks = [];
  out.push(...[..."GIF89a"].map((x) => x.charCodeAt(0))); word(w); word(h); out.push(0xf7, 0, 0);
  for (let i = 0; i < 256; i++) out.push(...(colors[i] || [0, 0, 0]));
  out.push(0x21, 0xff, 11, ...[..."NETSCAPE2.0"].map((x) => x.charCodeAt(0)), 3, 1, 0, 0, 0); // Repeat forever.
  let last = null, waiting = 0, waitAt = -1;
  for (let f = 0; f < project.frameCount; f++) {
    progress(f, project.frameCount);
    const d = frameData(f), px = new Uint8Array(w * h);
    for (let p = 0; p < px.length; p++) {
      const i = p * 4;
      if (d[i + 3] < 128) { px[p] = none; continue; }
      const hit = exact.get((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
      if (hit !== undefined) { px[p] = hit; continue; }
      const q = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3);
      if (near[q] < 0) near[q] = closest(d[i], d[i + 1], d[i + 2]);
      px[p] = near[q];
    }
    // GIF counts time in hundredths of a second. Rounding the clock, not each frame, keeps the speed right.
    const delay = Math.round(((f + 1) * 100) / project.fps) - Math.round((f * 100) / project.fps);
    if (last && last.every((v, i) => v === px[i])) { waiting += delay; out[waitAt] = waiting & 255; out[waitAt + 1] = waiting >> 8; continue; } // A held drawing: show the last one longer.
    if (out.length > 1e6) { chunks.push(new Uint8Array(out)); out.length = 0; }
    out.push(0x21, 0xf9, 4, clear ? 9 : 4); waitAt = out.length; waiting = delay; word(delay); out.push(none, 0);
    out.push(0x2c); word(0); word(0); word(w); word(h); out.push(0);
    lzw(px, 8, out);
    last = px;
    await new Promise((r) => setTimeout(r));
  }
  out.push(0x3b);
  chunks.push(new Uint8Array(out));
  return new Blob(chunks, { type: "image/gif" });
}
Object.assign(m, { gifFile });
})();
