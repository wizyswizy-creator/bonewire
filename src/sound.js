// Loads, plays and measures the soundtrack.
(function () {
const m = globalThis.Bonewire;
let context = null, playing = null, volume = null, level = 1;
function audio() {
  if (!context) {
    context = new AudioContext();
    volume = context.createGain();
    volume.gain.value = level;
    volume.connect(context.destination);
  }
  return context;
}
function setVolume(value) { level = value; if (volume) volume.gain.value = value; }

async function decode(data) {
  const text = atob(data.slice(data.indexOf(",") + 1)), bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return audio().decodeAudioData(bytes.buffer);
}
function stopSound() {
  if (playing) { try { playing.stop(); } catch { /* Already finished. */ } }
  playing = null;
}
function playSound(buffer, from, seconds) {
  stopSound();
  audio().resume();
  if (!buffer || from >= buffer.duration) return;
  playing = audio().createBufferSource();
  playing.buffer = buffer;
  playing.connect(volume);
  playing.start(0, from, seconds);
}
// Loudness of small slices, for drawing the waveform: PER values for every frame.
const PER = 6;
function measure(buffer, fps) {
  const data = buffer.getChannelData(0), step = buffer.sampleRate / fps / PER;
  const out = new Float32Array(Math.ceil(data.length / step));
  let top = 0.01;
  for (let i = 0; i < out.length; i++) {
    for (let s = Math.floor(i * step), end = Math.min(data.length, (i + 1) * step); s < end; s++) out[i] = Math.max(out[i], Math.abs(data[s]));
    top = Math.max(top, out[i]);
  }
  return out.map((v) => v / top);
}
Object.assign(m, { setVolume, decode, playSound, stopSound, measure, WAVE_PER_FRAME: PER, soundClock: () => audio().currentTime, startAudio: () => audio().resume() });
})();
