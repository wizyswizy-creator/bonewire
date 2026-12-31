// Makes video files and picture sequences. Every frame is encoded in order, so none are skipped.
(function () {
const m = globalThis.Bonewire;
const RATE = 48000;

const toPng = (canvas) => new Promise((resolve, reject) =>
  canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The picture could not be made."))), "image/png"));

// seeThrough leaves out the background. A project without one is always see-through.
const behind = (project, seeThrough) => (seeThrough || project.background.type === "none" ? undefined : "#ffffff");
async function framePng(project, frame, seeThrough) {
  await m.loadPictures(project);
  const canvas = m.makeCanvas(project.width, project.height);
  m.renderFrame(canvas.getContext("2d"), project, frame, behind(project, seeThrough));
  return toPng(canvas);
}
async function sequenceZip(project, progress, seeThrough) {
  await m.loadPictures(project);
  const canvas = m.makeCanvas(project.width, project.height), files = [];
  for (let f = 0; f < project.frameCount; f++) {
    progress(f, project.frameCount);
    m.renderFrame(canvas.getContext("2d"), project, f, behind(project, seeThrough));
    files.push({ name: `frame_${String(f + 1).padStart(4, "0")}.png`, bytes: new Uint8Array(await (await toPng(canvas)).arrayBuffer()) });
  }
  return new Blob(m.makeZip(files), { type: "application/zip" });
}

async function firstSupported(Encoder, configs) {
  for (const c of configs) {
    try { if ((await Encoder.isConfigSupported(c)).supported) return c; } catch { /* Try the next one. */ }
  }
  return null;
}

// kind is "mp4" or "webm". sound is a decoded soundtrack, or null.
async function videoFile(project, kind, sound, progress) {
  if (!globalThis.VideoEncoder) throw new Error("This browser can't make videos. Use Chrome, Edge or the Windows app.");
  await m.loadPictures(project);
  const mp4 = kind === "mp4", width = project.width - (project.width % 2), height = project.height - (project.height % 2); // Video needs even sizes.
  const base = { width, height, framerate: project.fps, bitrate: Math.min(40e6, Math.max(4e6, width * height * project.fps * 0.25)) };
  const codecs = mp4 ? ["avc1.640028", "avc1.4d0028", "avc1.42001f", "avc1.640033"] : ["vp09.00.40.08", "vp09.00.51.08", "vp8"];
  const video = await firstSupported(VideoEncoder, codecs.map((codec) => ({ ...base, codec })));
  if (!video) throw new Error(mp4 ? "MP4 isn't available on this computer. Export WebM instead." : "Video isn't available on this computer.");
  let voice = null;
  if (sound) {
    const common = { sampleRate: RATE, numberOfChannels: 2, bitrate: 160000 };
    voice = await firstSupported(AudioEncoder, [...(mp4 ? ["mp4a.40.2"] : []), "opus"].map((codec) => ({ ...common, codec })));
    if (!voice) throw new Error("Sound can't be exported on this computer.");
  }
  const lib = mp4 ? globalThis.Mp4Muxer : globalThis.WebMMuxer, target = new lib.ArrayBufferTarget();
  const aac = voice && voice.codec !== "opus";
  const muxer = new lib.Muxer({
    target,
    video: { codec: mp4 ? "avc" : video.codec === "vp8" ? "V_VP8" : "V_VP9", width, height, frameRate: project.fps },
    ...(voice && { audio: { codec: mp4 ? (aac ? "aac" : "opus") : "A_OPUS", numberOfChannels: 2, sampleRate: RATE } }),
    ...(mp4 && { fastStart: "in-memory" }), firstTimestampBehavior: "offset",
  });
  let failure = null;
  const error = (e) => { failure = failure || e; };
  const encoder = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error });
  encoder.configure(video);
  const canvas = m.makeCanvas(width, height), full = m.makeCanvas(project.width, project.height), c = canvas.getContext("2d");
  for (let f = 0; f < project.frameCount && !failure; f++) {
    progress(f, project.frameCount);
    m.renderFrame(full.getContext("2d"), project, f, "#ffffff");
    c.drawImage(full, 0, 0);
    const at = (n) => Math.round((n * 1e6) / project.fps);
    const picture = new VideoFrame(canvas, { timestamp: at(f), duration: at(f + 1) - at(f) });
    encoder.encode(picture, { keyFrame: f % (project.fps * 2) === 0 });
    picture.close();
    do { await new Promise((r) => setTimeout(r)); } while (encoder.encodeQueueSize > 6 && !failure);
  }
  if (!failure) await encoder.flush();
  if (voice && !failure) {
    const length = Math.ceil((project.frameCount / project.fps) * RATE), offline = new OfflineAudioContext(2, length, RATE);
    const source = offline.createBufferSource();
    source.buffer = sound; source.connect(offline.destination); source.start();
    const mixed = await offline.startRendering(), left = mixed.getChannelData(0), right = mixed.getChannelData(1), step = 960;
    const speaker = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error });
    speaker.configure(voice);
    for (let i = 0; i < length && !failure; i += step) {
      const count = Math.min(step, length - i), data = new Float32Array(count * 2);
      data.set(left.subarray(i, i + count)); data.set(right.subarray(i, i + count), count);
      const piece = new AudioData({ format: "f32-planar", sampleRate: RATE, numberOfFrames: count, numberOfChannels: 2, timestamp: Math.round((i * 1e6) / RATE), data });
      speaker.encode(piece);
      piece.close();
    }
    if (!failure) await speaker.flush();
  }
  if (failure) throw failure;
  muxer.finalize();
  return new Blob([target.buffer], { type: mp4 ? "video/mp4" : "video/webm" });
}
Object.assign(m, { framePng, sequenceZip, videoFile });
})();
