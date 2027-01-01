// How Bonewire looks and sounds: themes, the two workspaces, sound effects and Preview Mode.
(function () {
const m = globalThis.Bonewire, { el, button } = m, app = m.app, $ = (id) => document.getElementById(id);

// ---------- themes ----------
// The colors themselves are in style.css. These are for the timeline, which is a canvas.
// The area around your picture stays gray in every theme, so your colors look right.
const TIMELINES = {
  original: { back: "#17191c", row: "#1d2125", rowOn: "#292e33", line: "#0000004d", mark: "#ffffff14", head: "#fff", headText: "#0a0a0a", text: "#9ba1a7", dim: "#4d5359", pick: "#ffffff" },
  neon: { back: "#0a0716", row: "#130e26", rowOn: "#25194a", line: "#b98cff1c", mark: "#ff5fd21f", head: "#ff5fd2", headText: "#0a0716", text: "#b3a6dd", dim: "#51437c", pick: "#fff36b" },
  comic: { back: "#141a33", row: "#1c2447", rowOn: "#2c3870", line: "#ffffff1f", mark: "#ffd23f26", head: "#ffd23f", headText: "#141a33", text: "#c3cbee", dim: "#5a669f", pick: "#ffd23f" },
  sketch: { back: "#e7e4dc", row: "#f6f4ee", rowOn: "#dcd8cc", line: "#00000014", mark: "#0000000f", head: "#2b2b2b", headText: "#fff", text: "#5c5a54", dim: "#aaa69b", pick: "#c2571a" },
};
const ONIONS = { neon: ["#ff3fb4", "#1fb5ff"], comic: ["#e8452c", "#1d5fd6"], sketch: ["#b5482a", "#2d6a8f"] };
m.onionColors = () => { const s = app.settings; return (s.themeOnion && ONIONS[s.theme]) || [s.onionPast, s.onionNext]; };
m.applyLook = () => {
  const s = app.settings, theme = Object.hasOwn(TIMELINES, s.theme) ? s.theme : "original", easy = s.workspace === "beginner";
  document.documentElement.dataset.theme = theme;
  Object.assign(m.timelineLook, TIMELINES[theme]);
  const root = document.documentElement, [r, g, b] = [1, 3, 5].map((i) => parseInt(String(s.accent).slice(i, i + 2), 16));
  for (const name of ["--accent", "--pill", "--onAccent", "--pillText"]) root.style.removeProperty(name);
  if (/^#[0-9a-f]{6}$/i.test(s.accent)) { // Dark letters on light colors, light letters on dark ones.
    const ink = 0.299 * r + 0.587 * g + 0.114 * b > 110 ? "#0a0a0a" : "#ffffff";
    for (const [name, v] of [["--accent", s.accent], ["--pill", s.accent], ["--onAccent", ink], ["--pillText", ink]]) root.style.setProperty(name, v);
  }
  root.dataset.surround = s.surround; root.dataset.text = s.textSize; root.dataset.corners = s.corners;
  document.body.classList.toggle("beginner", easy);
  $("workspace").textContent = easy ? "Beginner" : "Professional";
  for (const [id, plain, simple] of [["newDrawing", "New drawing", "Add frame"], ["duplicate", "Duplicate", "Copy frame"], ["deleteDrawing", "Delete", "Delete frame"], ["holdLess", "Hold −", "Hold shorter"], ["holdMore", "Hold +", "Hold longer"]]) $(id).textContent = easy ? simple : plain;
  if (easy) { m.closeSheet(); app.pick(app.layerId); app.showTab("colors"); app.closeDrawer(); }
  app.placeStage();
  app.refresh();
};
$("workspace").addEventListener("click", () => { if (app.ready()) app.changeSetting("workspace", app.settings.workspace === "beginner" ? "professional" : "beginner"); });

// ---------- make it yours ----------
// Shown once when Bonewire starts, and again from Settings. Everything changes while you choose.
const CHOICES = {
  theme: ["Theme", [["original", "Black star"], ["neon", "Neon Night"], ["comic", "Comic Bold"], ["sketch", "Clean Sketch"]]],
  accent: ["Your color", [["", "Theme's own"], ["#e5484d", "Red"], ["#f2a33a", "Orange"], ["#3ecf8e", "Green"], ["#4aa8ff", "Blue"], ["#b18cff", "Purple"], ["#ff7ac6", "Pink"]]],
  surround: ["Around the picture", [["dark", "Dark"], ["gray", "Gray"], ["light", "Light"]]],
  textSize: ["Letters", [["normal", "Normal"], ["large", "Large"]]],
  corners: ["Corners", [["sharp", "Sharp"], ["round", "Round"]]],
  clicks: ["Do you want click sounds?", [[true, "Yes"], [false, "No"]]],
  sounds: ["Do you want sound effects?", [["off", "No"], ["soft", "Soft"], ["arcade", "Arcade"], ["comic", "Comic"], ["paper", "Paper"]]],
  film: ["Play the Bonewire film each time it opens?", [[true, "Yes"], [false, "No"]]],
  showStrip: ["Frame pictures above the timeline?", [[true, "Yes"], [false, "No"]]],
  showHome: ["Start with My animations?", [[true, "Yes"], [false, "No"]]],
};
const PAGES = [["MAKE IT YOURS", "How should it look?", ["theme", "accent", "surround", "textSize", "corners"]], ["MAKE IT YOURS", "Do you want sounds?", ["clicks", "sounds"]], ["MAKE IT YOURS", "How should it start?", ["film", "showHome", "showStrip"]]];
const prefsBox = m.dialog("prefs", "Make it yours", "startpage");
m.openPrefs = () => new Promise((resolve) => {
  let page = 0;
  const draw = (focus) => {
    const [lead, title, keys] = PAGES[page], last = page === PAGES.length - 1;
    prefsBox.replaceChildren(el("div", { class: "sample", ariaHidden: "true" }, el("i", { class: "sample-top" }, el("b", {}), "File  Edit  View"), el("i", { class: "sample-tools" }, ...[0, 1, 2, 3].map((i) => el("b", { class: i === 1 ? "on" : "" }))), el("i", { class: "sample-stage" }, el("b", {})), el("i", { class: "sample-rows" }, ...[0, 1, 2].map(() => el("b", {})))),
      el("div", { class: focus ? "still" : "" }, el("p", { class: "lead", text: `${lead}, ${page + 1} OF ${PAGES.length}` }), el("h2", { text: title }),
        keys.map((k) => el("div", { class: "pref" }, el("span", { text: CHOICES[k][0] }), el("div", { class: "picks", role: "group", ariaLabel: CHOICES[k][0] }, CHOICES[k][1].map(([v, t]) => button(t, () => { app.changeSetting(k, v); draw(`${k}:${v}`); }, { data: { pref: `${k}:${v}` }, class: (app.settings[k] === v ? "active" : "") + (k === "accent" && v ? " dye" : ""), ariaPressed: String(app.settings[k] === v), ...(k === "accent" && v && { style: `--dye:${v}` }) }))))),
        el("p", { class: "hint", text: "You can change all of this later in Settings, under Look." }),
        el("div", { class: "choices" }, page === 0 && button("Skip", () => prefsBox.close(), { id: "prefsSkip", class: "pill" }), page > 0 && button("Back", () => { page--; draw(); }, { id: "prefsBack", class: "pill" }), button(last ? "Done" : "Next", () => { if (last) prefsBox.close(); else { page++; draw(); } }, { id: "prefsNext", class: "pill main" }))));
    const at = focus && [...prefsBox.querySelectorAll("[data-pref]")].find((b) => b.dataset.pref === focus);
    (at || document.getElementById("prefsNext")).focus();
  };
  prefsBox.addEventListener("close", () => { m.store("bonewire-prefs", true); resolve(); }, { once: true });
  prefsBox.showModal(); draw();
});
$("prefsAgain").addEventListener("click", () => { $("settings").close(); m.openPrefs(); });

// ---------- sound effects ----------
// Made with simple tones, so there are no sound files. Off unless the user chooses a set.
// type, notes in Hz for each event, how long each note is
const SETS = { soft: ["sine", { add: [520], remove: [330], done: [523, 659, 784] }, 0.09], arcade: ["square", { add: [440, 880], remove: [440, 220], done: [523, 659, 784, 1047] }, 0.06], comic: ["triangle", { add: [300, 620], remove: [500, 180], done: [392, 523, 659, 1047] }, 0.08], paper: ["noise", { add: [2600], remove: [1200], done: [2600, 3400, 4200] }, 0.07] };
let speaker = null;
m.playEffect = (name) => {
  const set = SETS[app.settings.sounds];
  if (!set || app.playing) return;
  try {
    speaker ||= new AudioContext();
    if (speaker.state === "suspended") speaker.resume();
    const [type, notes, long] = set;
    notes[name].forEach((hz, i) => {
      const at = speaker.currentTime + 0.01 + i * long, gain = speaker.createGain();
      let from;
      if (type === "noise") {
        const b = speaker.createBuffer(1, Math.ceil(speaker.sampleRate * long), speaker.sampleRate), d = b.getChannelData(0), f = speaker.createBiquadFilter();
        for (let k = 0; k < d.length; k++) d[k] = m.random(k + i * 99) * 2 - 1;
        from = speaker.createBufferSource(); from.buffer = b; f.type = "bandpass"; f.frequency.value = hz; from.connect(f).connect(gain);
      } else { from = speaker.createOscillator(); from.type = type; from.frequency.value = hz; from.connect(gain); }
      gain.gain.setValueAtTime(0.0001, at); gain.gain.exponentialRampToValueAtTime(type === "square" ? 0.03 : 0.07, at + 0.008); gain.gain.exponentialRampToValueAtTime(0.0001, at + long * 1.6);
      gain.connect(speaker.destination); from.start(at); from.stop(at + long * 1.7);
    });
  } catch { /* No sound output. Nothing depends on it. */ }
};

// ---------- click sounds ----------
// A short tick when something is pressed and a lighter one when it is let go. Drawing on the
// picture stays quiet, because that is hundreds of clicks an hour.
const CLICKABLE = "button, input, select, summary, a, label, .layer, #grid, #strip canvas, .knob, #curve, .split, .cell, #boardPicture, .board-head";
let click = null;
function tick(out) {
  if (!app.settings.clicks) return;
  try {
    speaker ||= new AudioContext();
    if (speaker.state === "suspended") speaker.resume();
    if (!click) { // Made once: a tiny knock that fades in 18 thousandths of a second.
      const n = Math.ceil(speaker.sampleRate * 0.018), d = (click = speaker.createBuffer(1, n, speaker.sampleRate)).getChannelData(0);
      for (let i = 0; i < n; i++) { const t = i / speaker.sampleRate; d[i] = (Math.sin(2 * Math.PI * 1900 * t) * 0.6 + (m.random(i) * 2 - 1) * 0.4) * Math.exp(-t * 320); }
    }
    const from = speaker.createBufferSource(), gain = speaker.createGain();
    from.buffer = click; from.playbackRate.value = out ? 1.45 : 1; gain.gain.value = out ? 0.1 : 0.2;
    from.connect(gain).connect(speaker.destination); from.start();
    m.clickCount = (m.clickCount || 0) + 1;
  } catch { /* No sound output. Nothing depends on it. */ }
}
let pressed = false;
document.addEventListener("pointerdown", (e) => { const on = e.target.closest?.(CLICKABLE); pressed = !!on && !on.disabled; if (pressed) tick(false); }, true);
document.addEventListener("pointerup", () => { if (pressed) tick(true); pressed = false; }, true);
document.addEventListener("click", (e) => { if (e.detail === 0 && e.isTrusted && e.target.closest?.(CLICKABLE)) { tick(false); setTimeout(tick, 70, true); } }, true); // Pressed with the keyboard.
let heard = null;
app.onRefresh(() => {
  const p = app.project, now = { id: p.id, count: p.layers.reduce((n, l) => n + l.exposures.length, 0) };
  if (heard && heard.id === now.id && heard.count !== now.count) m.playEffect(now.count > heard.count ? "add" : "remove");
  heard = now;
});

// ---------- Preview Mode ----------
// Only the animation, as big as the window, with nothing to draw on by accident.
let speed = 1, showing = false;
const play = button("", () => (app.playing ? app.stop() : app.play()), { id: "watchPlay", class: "plain big", icon: "play", ariaLabel: "Play or pause" }), count = el("output", { id: "watchFrame" });
const SPEEDS = [[1, "Normal speed"], [0.5, "Half speed"], [0.25, "Quarter speed"]], pace = button(SPEEDS[0][1], () => {
  const again = app.playing;
  speed = SPEEDS[(SPEEDS.findIndex(([v]) => v === speed) + 1) % SPEEDS.length][0];
  pace.textContent = SPEEDS.find(([v]) => v === speed)[1] + (speed < 1 && app.project.audio ? ", no sound" : "");
  if (again) app.stop();
  app.setSpeed(speed);
  if (again) app.play();
}, { id: "watchSpeed", class: "pill" });
const STEPS = ["Every frame", "On twos", "On threes"], twos = button(STEPS[0], () => { const n = (STEPS.indexOf(twos.textContent) + 1) % 3; twos.textContent = STEPS[n]; app.setStep(n + 1); }, { id: "watchStep", class: "pill", title: "See how it looks with every second or third frame only. Nothing is changed" });
const cover = el("div", { id: "watch", hidden: true }, el("div", { class: "watch-bar" }, button("", () => app.goTo(app.frame - 1), { class: "plain", icon: "prev", ariaLabel: "Previous frame" }), play, button("", () => app.goTo(app.frame + 1), { class: "plain", icon: "next", ariaLabel: "Next frame" }), count, pace, twos, button("Close preview", () => m.watch(), { id: "watchClose", class: "pill" })));
$("app").append(cover);
cover.addEventListener("click", (e) => { if (e.target === cover) play.click(); });
m.watch = () => {
  if (!app.ready()) return;
  const on = !showing;
  if (app.playing) app.stop();
  showing = on;
  if (on) { speed = 1; pace.textContent = SPEEDS[0][1]; twos.textContent = STEPS[0]; }
  cover.hidden = !on;
  document.body.classList.toggle("watching", on);
  app.setWatching(on, 1);
  app.refresh();
  if (on) app.play();
};
m.watchKey = (key, e) => {
  const keys = { escape: m.watch, f: m.watch, " ": () => play.click(), arrowleft: () => app.goTo(app.frame - 1), ",": () => app.goTo(app.frame - 1), arrowright: () => app.goTo(app.frame + 1), ".": () => app.goTo(app.frame + 1) };
  if (Object.hasOwn(keys, key)) { e.preventDefault(); keys[key](); }
};
$("previewButton").addEventListener("click", () => m.watch());
m.showWatch = () => { if (!showing) return; m.setIcon(play, app.playing ? "pause" : "play"); count.value = `${app.frame + 1} / ${app.project.frameCount}`; };
app.onRefresh(m.showWatch);
})();
