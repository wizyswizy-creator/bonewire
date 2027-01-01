// The Bonewire film: twelve drawings that play again and again each time the program opens.
(function () {
const m = globalThis.Bonewire, $ = (id) => document.getElementById(id);
const W = 380, H = 331, FRAMES = 12, EACH = 0.1, SECONDS = 6;
// Short sounds made as it plays: steps, a jump, a crash and a low hum. Nothing is loaded.
function sounds(audio, to, at) {
  const tone = (t, hz, slide, long, loud, type) => { const o = audio.createOscillator(), g = audio.createGain(); o.type = type; o.frequency.setValueAtTime(hz, at + t); o.frequency.exponentialRampToValueAtTime(slide, at + t + long); g.gain.setValueAtTime(loud, at + t); g.gain.exponentialRampToValueAtTime(0.0001, at + t + long); o.connect(g).connect(to); o.start(at + t); o.stop(at + t + long); };
  const noise = (t, long, loud, hz) => { const b = audio.createBuffer(1, Math.ceil(audio.sampleRate * long), audio.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (m.random(i) * 2 - 1) * (1 - i / d.length) ** 2; const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain(); s.buffer = b; f.type = "lowpass"; f.frequency.value = hz; g.gain.value = loud; s.connect(f).connect(g).connect(to); s.start(at + t); };
  tone(0, 55, 50, SECONDS, 0.05, "sawtooth");
  for (let n = 0; n * FRAMES * EACH < SECONDS - 0.5; n++) { const t = n * FRAMES * EACH, soft = n ? 0.5 : 1; noise(t, 0.12, 0.05 * soft, 5000); tone(t + 0.2, 120, 60, 0.08, 0.2 * soft, "sine"); tone(t + 0.45, 180, 620, 0.16, 0.08 * soft, "triangle"); noise(t + 0.6, 0.4, 0.22 * soft, 1400); tone(t + 0.6, 90, 35, 0.4, 0.3 * soft, "sine"); }
}
// Plays each time Bonewire opens, for six seconds, unless it was turned off in Settings.
async function playIntro({ again = false, off = false } = {}) {
  if (off && !again) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches, box = $("intro"), canvas = $("introPicture"), c = canvas.getContext("2d"), film = new Image();
  film.src = "assets/film.webp";
  await film.decode().catch(() => {});
  if (!film.naturalWidth) return;
  let audio = null, volume = null, muted = false;
  try { audio = new AudioContext(); volume = audio.createGain(); volume.connect(audio.destination); audio.resume().then(() => { if (audio && audio.state === "running") sounds(audio, volume, audio.currentTime + 0.02); }).catch(() => {}); } catch { audio = null; }
  const mute = () => { muted = !muted; if (volume) volume.gain.value = muted ? 0 : 1; $("introMute").textContent = muted ? "Sound on" : "Mute"; };
  $("introMute").textContent = "Mute";
  canvas.width = W; canvas.height = H;
  box.showModal(); $("introSkip").focus();
  await new Promise((done) => {
    const from = performance.now(); let over = false, shown = -1;
    const skip = () => { over = true; }, cancel = (e) => { e.preventDefault(); skip(); };
    $("introSkip").addEventListener("click", skip); $("introMute").addEventListener("click", mute); box.addEventListener("cancel", cancel);
    const draw = () => {
      const t = (performance.now() - from) / 1000, i = still || t > SECONDS - 0.2 ? FRAMES - 2 : Math.floor(t / EACH) % FRAMES;
      if (i !== shown) { shown = i; c.drawImage(film, (i % 4) * W, Math.floor(i / 4) * H, W, H, 0, 0, W, H); }
      if (!over && t < SECONDS) return setTimeout(draw, 25); // A timer, so it also ends when the window is hidden.
      $("introSkip").removeEventListener("click", skip); $("introMute").removeEventListener("click", mute); box.removeEventListener("cancel", cancel);
      box.close(); if (audio) audio.close(); audio = null; done();
    };
    draw();
  });
}
// Five seconds about who makes Bonewire. Continue ends it early, and it never comes back during work.
const DISCORD = "https://discord.gg/u6pTvrWpt";
async function showSupport(seconds = 5) {
  const box = $("support"), film = new Image(), c = $("supportPicture").getContext("2d");
  film.src = "assets/film.webp"; await film.decode().then(() => c.drawImage(film, 2 * W, 0, W, H, 0, 0, W, H)).catch(() => {});
  box.showModal(); $("supportGo").focus();
  await new Promise((done) => {
    let left = seconds;
    const go = $("supportGo"), join = $("supportJoin"), tell = () => { go.textContent = left > 0 ? `Continue (${left})` : "Continue"; };
    const end = () => { clearInterval(timer); go.removeEventListener("click", end); join.removeEventListener("click", open); box.removeEventListener("close", end); if (box.open) box.close(); done(); };
    const open = () => { clearInterval(timer); left = 0; tell(); if (globalThis.bonewireFiles) globalThis.bonewireFiles.discord(); else window.open(DISCORD, "_blank", "noopener"); }; // Stays open, so nobody is rushed.
    const timer = setInterval(() => { left--; tell(); if (left <= 0) end(); }, 1000);
    tell(); go.addEventListener("click", end); join.addEventListener("click", open); box.addEventListener("close", end);
  });
}
Object.assign(m, { playIntro, showSupport });
})();
