// Starting an animation: the first-time questions, the New Animation window and Project Settings.
(function () {
const m = globalThis.Bonewire, { el, button, ask } = m, app = m.app;
// name, width, height, fps, seconds, and anything else that differs
const TEMPLATES = [
  ["Cartoon Animation", 1920, 1080, 24, 30, { exposure: 2 }], ["Character Animation", 1920, 1080, 24, 10, { exposure: 2, layers: 2 }], ["YouTube Animation", 1920, 1080, 30, 60, { exposure: 3 }],
  ["Short Film", 1920, 1080, 24, 60, { exposure: 2, layers: 2 }], ["Music Video Animation", 1920, 1080, 24, 30, { exposure: 2, song: true }], ["Storyboard", 1920, 1080, 12, 60, { exposure: 24 }],
  ["GIF Animation", 640, 640, 12, 5, {}], ["Social Media Animation", 1080, 1920, 30, 10, { exposure: 3 }], ["Custom Project", 1280, 720, 12, 5, { last: true }],
];
const SIZES = [[1920, 1080, "Full HD"], [1280, 720, "HD"], [3840, 2160, "4K"], [1080, 1080, "Square"], [1080, 1920, "Vertical"], [960, 540, "Small"]];
const clamp = (v, lo, hi, normal) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : normal);
const LOOKS = [["White", { type: "color", color: "#ffffff" }], ["Black", { type: "color", color: "#000000" }], ["See-through", { type: "none" }]];
const blank = () => ({ template: "Custom Project", name: "", description: "", width: 1280, height: 720, fps: 12, seconds: 5, background: LOOKS[0][1], exposure: 1, layers: 1, start: "frames", song: null });
const secondsText = (s) => (s >= 60 ? `${Math.floor(s / 60)} min ${s % 60 ? Math.round((s % 60) * 10) / 10 + " s" : ""}`.trim() : `${Math.round(s * 10) / 10} seconds`);
const backgroundText = (b) => (b.type === "none" ? "See-through" : b.type === "image" ? "A picture" : (LOOKS.find(([, x]) => x.color === b.color) || [b.color])[0]);

function field(label, input, hint) { return el("label", {}, label, input, hint && el("span", { class: "hint", text: hint })); }
const numberBox = (id, value, min, max, step, change) => el("input", { id, type: "number", min, max, step, value, onchange: (e) => { const v = clamp(e.target.value === "" ? NaN : Number(e.target.value), min, max, value); change(v); } });
// A row of buttons where one is chosen.
const pickRow = (id, options, now, pick) => el("div", { id, class: "picks" }, options.map(([text, value, note]) => button(text, () => pick(value), { class: JSON.stringify(value) === JSON.stringify(now) ? "active" : "", title: note })));

function drawLook(canvas, s, picture) {
  const c = canvas.getContext("2d"), k = Math.min(canvas.width / s.width, canvas.height / s.height), w = s.width * k, h = s.height * k, x = (canvas.width - w) / 2, y = (canvas.height - h) / 2;
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  if (s.background.type === "none") for (let i = 0; i < w / 10; i++) for (let j = 0; j < h / 10; j++) { c.fillStyle = (i + j) % 2 ? "#c9cdd1" : "#fff"; c.fillRect(x + i * 10, y + j * 10, 10, 10); }
  else { c.fillStyle = s.background.color || "#fff"; c.fillRect(x, y, w, h); }
  if (s.background.type === "image" && picture) { const q = Math.max(w / picture.naturalWidth, h / picture.naturalHeight), pw = picture.naturalWidth * q, ph = picture.naturalHeight * q; c.drawImage(picture, x + (w - pw) / 2, y + (h - ph) / 2, pw, ph); }
  c.restore();
}
async function askForPicture() {
  const file = await pickFile("image/png,image/jpeg,image/webp");
  if (!file) return null;
  if (file.size > 20e6) { await ask("That picture is too big", "The limit is 20 MB.", [["OK", 1, true]]); return null; }
  const data = await app.readFile(file), img = new Image(); img.src = data;
  try { await img.decode(); return { data, img }; } catch { await ask("That picture could not be opened", "Try a PNG or JPEG.", [["OK", 1, true]]); return null; }
}
const pickFile = (accept) => new Promise((resolve) => { const i = el("input", { type: "file", accept, onchange: () => resolve(i.files[0] || null), oncancel: () => resolve(null) }); i.id = "setupFile"; document.getElementById("setupFile")?.remove(); i.hidden = true; document.body.append(i); i.click(); });

// ---------- New Animation ----------
const box = m.dialog("setup", "New animation", "wide");
const PAGES = ["Project", "Picture", "Time", "Check"];
let s = null, page = 0, picture = null, finish = null;
function useTemplate(name) {
  const own = m.recall("bonewire-templates", []).find((t) => t.name === name), t = TEMPLATES.find((x) => x[0] === name);
  const keep = { name: s.name, description: s.description };
  if (own) s = { ...blank(), ...own.setup, ...keep, template: name };
  else {
    const [, width, height, fps, seconds, more] = t, last = more.last && m.recall("bonewire-last-setup", null);
    s = { ...blank(), width, height, fps, seconds, exposure: more.exposure || 1, layers: more.layers || 1, ...(last || {}), ...keep, template: name };
  }
}
const frames = () => m.framesFor(s.fps, s.seconds);
const setupOnly = ({ width, height, fps, seconds, background, exposure, layers, start }) => ({ width, height, fps, seconds, exposure, layers, start, background: background.type === "image" ? LOOKS[0][1] : background });

const parts = {
  Project() {
    const own = m.recall("bonewire-templates", []);
    return [
      el("p", { text: "What do you want to make? This fills in the next pages, and you can change all of it." }),
      el("div", { id: "templates", class: "picks grid" }, [...own.map((t) => t.name), ...TEMPLATES.map((t) => t[0])].map((name) => button(name, () => { useTemplate(name); show(); }, { class: name === s.template ? "active" : "" }))),
      own.some((t) => t.name === s.template) && button("Delete this preset", () => { m.store("bonewire-templates", own.filter((t) => t.name !== s.template)); useTemplate("Custom Project"); show(); }, { class: "link" }),
      field("Name", el("input", { id: "setupName", type: "text", maxLength: 60, value: s.name, placeholder: "Untitled animation", oninput: (e) => { s.name = e.target.value; } })),
      field("Description (you can leave this empty)", el("input", { id: "setupDescription", type: "text", maxLength: 300, value: s.description, oninput: (e) => { s.description = e.target.value; } })),
      s.template === "Music Video Animation" && el("div", { class: "row" }, button(s.song ? "Song: " + s.song.name : "Choose the song…", chooseSong, { id: "setupSong", class: "pill" }), el("span", { class: "hint", text: "The animation gets the same length." })),
    ];
  },
  Picture() {
    const now = [s.width, s.height];
    return [
      el("h3", { text: "Size" }), pickRow("setupSizes", SIZES.map(([w, h, n]) => [`${n} ${w} × ${h}`, [w, h]]), now, ([w, h]) => { s.width = w; s.height = h; show(); }),
      el("div", { class: "row" }, field("Width", numberBox("setupWidth", s.width, 16, 8192, 1, (v) => { s.width = Math.round(v); show(); })), field("Height", numberBox("setupHeight", s.height, 16, 8192, 1, (v) => { s.height = Math.round(v); show(); }))),
      s.width * s.height > 9e6 && el("p", { class: "notice", text: "This is a very big picture. Drawing and playback can be slow on some computers." }),
      el("h3", { text: "Background" }), backgroundPicker(s.background, (b, img) => { s.background = b; picture = img || null; show(); }, "setup"),
    ];
  },
  Time() {
    const n = frames();
    return [
      el("h3", { text: "Pictures each second (FPS)" }), pickRow("setupFpsPicks", [12, 15, 24, 25, 30, 60].map((f) => [f + " FPS", f]), s.fps, (f) => { s.fps = f; show(); }),
      el("div", { class: "row" }, field("Your own FPS", numberBox("setupFps", s.fps, 1, 60, 1, (v) => { s.fps = Math.round(v); show(); }))),
      el("p", { class: "hint", text: "FPS is how many pictures are shown each second. More pictures look smoother, but there is more to draw. Most cartoons play at 24 FPS and hold each drawing for two frames, so they need about 12 drawings a second." }),
      el("h3", { text: "Length" }), pickRow("setupLengths", [[5, "5 s"], [10, "10 s"], [30, "30 s"], [60, "1 min"]].map(([v, t]) => [t, v]), s.seconds, (v) => { s.seconds = v; show(); }),
      el("div", { class: "row" }, field("Seconds", numberBox("setupSeconds", Math.round(s.seconds * 100) / 100, 0.1, 5000, 0.1, (v) => { s.seconds = v; show(); }))),
      el("p", { id: "setupFrames", class: n > m.MAX_FRAMES ? "notice" : "sum", text: `${s.fps} FPS × ${secondsText(s.seconds)} = ${n.toLocaleString("en-US")} frames` + (n > m.MAX_FRAMES ? `. One animation can have up to 5,000 frames, which is ${secondsText(5000 / s.fps)} at this speed. Make it in parts instead.` : "") }),
      el("h3", { text: "How do you want to animate?" }), pickRow("setupStart", [["Draw frame by frame", "frames"], ["Move things with keyframes", "keys"]], s.start, (v) => { s.start = v; show(); }),
      el("details", { id: "setupMore", open: !!s.more, ontoggle: (e) => { s.more = e.target.open; } }, el("summary", { text: "More choices" }), el("div", { class: "row" },
        field("Frames each new drawing holds", numberBox("setupHold", s.exposure, 1, 240, 1, (v) => { s.exposure = Math.round(v); show(); })), field("Layers to start with", numberBox("setupLayers", s.layers, 1, 20, 1, (v) => { s.layers = Math.round(v); show(); })))),
    ];
  },
  Check() {
    const row = (a, b) => [el("dt", { text: a }), el("dd", { text: b })];
    return [
      el("h3", { text: "YOUR ANIMATION SETTINGS" }),
      el("dl", { class: "facts", id: "setupCheck" }, row("Name", s.name.trim() || "Untitled animation"), row("Canvas", `${s.width} × ${s.height}`), row("FPS", String(s.fps)), row("Length", secondsText(s.seconds)), row("Total frames", frames().toLocaleString("en-US")),
        row("Background", backgroundText(s.background)), row("Starts with", s.start === "keys" ? "Keyframes" : "Frame by frame"), row("Each drawing holds", s.exposure + (s.exposure === 1 ? " frame" : " frames")), s.song && row("Song", s.song.name)),
      el("p", { class: "hint", text: "Your open animation is kept in My animations. You can change these settings later in the menu, under Project settings." }),
      button("Save as my own preset", async () => {
        const name = (s.name.trim() || "My preset").slice(0, 30), list = m.recall("bonewire-templates", []).filter((t) => t.name !== name);
        if (TEMPLATES.some((t) => t[0] === name)) return;
        m.store("bonewire-templates", [{ name, setup: setupOnly(s) }, ...list].slice(0, 12)); s.template = name;
        document.getElementById("setupPreset").textContent = `Saved as "${name}"`;
      }, { id: "setupPreset", class: "link" }),
    ];
  },
};
// Used by New Animation and Project Settings. change(background, image).
function backgroundPicker(now, change, id) {
  return el("div", { class: "row wrap" }, pickRow(id + "Backgrounds", LOOKS, now, (b) => change(b)),
    el("label", { class: "colorpick" }, "Color ", el("input", { id: id + "Color", type: "color", value: now.color || "#ffffff", onchange: (e) => change({ type: "color", color: e.target.value }) })),
    button(now.type === "image" ? "Change picture…" : "Picture…", async () => { const p = await askForPicture(); if (p) change({ type: "image", data: p.data }, p.img); }, { id: id + "Picture", class: now.type === "image" ? "active pill" : "pill" }));
}
async function chooseSong() {
  const file = await pickFile("audio/*");
  if (!file) return;
  try {
    if (file.size > 30e6) throw new Error();
    const data = await app.readFile(file), sound = await m.decode(data);
    s.song = { name: file.name, data }; s.seconds = Math.ceil(sound.duration * 10) / 10;
  } catch { await ask("That song could not be opened", "Use an MP3 or WAV file up to 30 MB.", [["OK", 1, true]]); }
  show();
}
function show() {
  const n = frames(), last = page === PAGES.length - 1, look = el("canvas", { id: "setupLook", width: 220, height: 220 });
  box.replaceChildren(
    el("div", { class: "window-head" }, el("h2", { text: "New animation" }), el("ol", { class: "steps" }, PAGES.map((p, i) => el("li", { class: i === page ? "active" : "" }, button(p, () => { page = i; show(); }))))),
    el("div", { class: "columns" }, el("div", { class: "page" }, parts[PAGES[page]]().flat()), el("div", { class: "aside" }, look, el("p", { class: "hint", text: `${s.width} × ${s.height}, ${s.fps} FPS, ${n.toLocaleString("en-US")} frames` }))),
    el("div", { class: "choices" }, button("Cancel", () => box.close(), { id: "setupCancel", class: "pill" }), page > 0 && button("Go back", () => { page--; show(); }, { id: "setupBack", class: "pill" }),
      button(last ? "Create animation" : "Next", last ? create : () => { page++; show(); }, { id: "setupNext", class: "pill main", disabled: last && n > m.MAX_FRAMES })));
  drawLook(look, s, picture);
}
async function create() {
  const made = s;
  document.getElementById("setupNext").disabled = true;
  await app.keepCurrent();
  const p = { ...m.createProject({ ...made, name: made.name.trim() || undefined, frameCount: frames() }), ...(made.song && { audio: made.song }) };
  app.replaceProject(m.checkProject(p));
  m.store("bonewire-last-setup", setupOnly(made));
  startWith(made.start);
  finish = true;
  box.close();
}
function startWith(how) {
  document.getElementById("animate").checked = how === "keys";
  app.setTool(how === "keys" ? "move" : "brush");
  if (how !== "keys") app.showTab("colors");
}
// Resolves with true when an animation was made, or false when it was cancelled.
function newAnimation(template) {
  s = blank(); page = 0; picture = null; finish = false;
  useTemplate(template || (m.recall("bonewire-last-setup", null) ? "Custom Project" : "Cartoon Animation"));
  show();
  box.showModal();
  return new Promise((r) => box.addEventListener("close", () => r(finish), { once: true }));
}

// ---------- Project Settings ----------
const settingsBox = m.dialog("projectSettings", "Project settings");
let img = null;
async function showProject() {
  const p = app.project, change = (next) => { app.commit(next); showProject(); };
  if (p.background.type === "image" && (!img || img.src !== p.background.data)) { img = new Image(); img.src = p.background.data; await img.decode().catch(() => {}); }
  const size = { w: p.width, h: p.height }, resize = async () => {
    const w = size.w, h = size.h;
    if (w === p.width && h === p.height) return;
    const how = !app.hasArt() ? "keep" : await ask("Change the canvas size?", [`From ${p.width} × ${p.height} to ${w} × ${h}. Nothing is deleted. Parts outside the new canvas are only hidden.`, "What should happen to your artwork?"], [["Cancel", null], ["Leave it where it is", "keep"], ["Center it", "center"], ["Scale to fit", "scale", true]]);
    if (how) { app.commit(m.resizeCanvas(p, w, h, how)); app.placeStage(); }
    showProject();
  };
  const fps = async (v) => {
    v = Math.round(v);
    if (v === p.fps) return;
    if (p.frameCount === 1) return change({ ...p, fps: v });
    const kept = m.changeFps(p, v, true), length = (n, f) => `${(n / f).toFixed(1)} s`;
    const how = await ask(`Change from ${p.fps} to ${v} FPS?`, [`Keep the timing: everything takes as long as now, and the animation gets ${kept.project.frameCount} frames.${kept.pushed ? ` ${kept.pushed} drawing${kept.pushed === 1 ? "" : "s"} or keyframes would land on the same frame, so they move one frame over.` : ""}`, `Keep the frames: nothing moves, and the length changes from ${length(p.frameCount, p.fps)} to ${length(p.frameCount, v)}.`, ...(kept.tooLong ? ["Keeping the timing would need more than 5,000 frames, so it can't be used here."] : [])],
      [["Cancel", null], ["Keep the frames", "frames"], ...(kept.tooLong ? [] : [["Keep the timing", "time", true]])]);
    if (how) app.commit(how === "time" ? kept.project : { ...p, fps: v });
    showProject();
  };
  const length = async (n) => {
    n = Math.round(n);
    const cut = m.cutBy(p, n), list = [[cut.drawings, "drawing"], [cut.keys, "keyframe"], [cut.marks, "note or bookmark"]].filter(([c]) => c).map(([c, t]) => `${c} ${c === 1 ? t : t === "note or bookmark" ? "notes or bookmarks" : t + "s"}`);
    if (n < p.frameCount && list.length && !(await ask("Make the animation shorter?", [`This removes ${list.join(", ")} after frame ${n}. You can undo it.`], [["Cancel", false], ["Remove and shorten", true]]))) return showProject();
    change(n < p.frameCount ? m.shortenTo(p, n) : { ...p, frameCount: n });
  };
  settingsBox.replaceChildren(
    el("div", { class: "window-head" }, el("h2", { text: "Project settings" }), button("Done", () => settingsBox.close(), { id: "projectDone", class: "pill main" })),
    el("div", { class: "page" },
      field("Name", el("input", { id: "projectNameBox", type: "text", maxLength: 60, value: p.name || "", placeholder: "Untitled animation", onchange: (e) => change({ ...p, name: e.target.value.trim() || "Untitled animation" }) })),
      field("Description", el("input", { id: "projectDescription", type: "text", maxLength: 300, value: p.description, onchange: (e) => change({ ...p, description: e.target.value.trim() }) })),
      el("h3", { text: "Canvas size" }), el("div", { class: "row" }, field("Width", numberBox("projectWidth", p.width, 16, 8192, 1, (v) => { size.w = Math.round(v); })), field("Height", numberBox("projectHeight", p.height, 16, 8192, 1, (v) => { size.h = Math.round(v); })), button("Change size", resize, { id: "projectResize", class: "pill" })),
      el("h3", { text: "Time" }), el("div", { class: "row" }, field("FPS", numberBox("projectFps", p.fps, 1, 60, 1, fps)), field("Frames", numberBox("projectFrames", p.frameCount, 1, m.MAX_FRAMES, 1, length)), field("New drawings hold", numberBox("projectHold", p.exposure, 1, 240, 1, (v) => change({ ...p, exposure: Math.round(v) })))),
      el("h3", { text: "Background" }), backgroundPicker(p.background, (b) => change({ ...app.project, background: b }), "project"),
      el("p", { class: "hint", text: "Every change here can be undone with Ctrl+Z." })));
}
document.getElementById("openProjectSettings").addEventListener("click", () => { if (app.ready()) { if (app.playing) app.stop(); showProject(); settingsBox.showModal(); } });

// ---------- the first time ----------
const welcomeBox = m.dialog("welcome", "Welcome to Bonewire", "small");
const answers = { level: "new", make: "Cartoon Animation", workspace: null, pen: false, tutorial: true };
function firstTime() {
  const asks = [
    ["Have you animated before?", "level", [["I'm a beginner", "new"], ["I have experience", "pro"]]],
    ["What do you want to make?", "make", TEMPLATES.map((t) => [t[0], t[0]])],
    ["Which workspace do you want?", "workspace", [["Beginner: fewer buttons", "beginner"], ["Professional: everything", "professional"]]],
    ["Do you draw with a pen tablet?", "pen", [["Yes, let me test my pen", true], ["No, I use a mouse", false]]],
    ["Do you want a quick lesson first?", "tutorial", [["Yes, show me", true], ["No, let me draw", false]]],
  ];
  let i = 0;
  return new Promise((resolve) => {
    const draw = () => {
      if (answers.workspace === null && asks[i][1] === "workspace") answers.workspace = answers.level === "new" ? "beginner" : "professional";
      const [title, key, options] = asks[i], last = i === asks.length - 1;
      welcomeBox.classList.add("startpage");
      welcomeBox.replaceChildren(el("i", { class: "startart", ariaHidden: "true" }), el("div", {}, el("p", { class: "lead", text: "WELCOME TO BONEWIRE" }), i === 0 && el("p", { text: "Let's get your animation studio ready. Bonewire doesn't collect your data, and we never sell it." }) || "", el("h2", { text: title }), pickRow("welcomePicks", options, answers[key], (v) => { answers[key] = v; draw(); }),
        key === "workspace" ? el("p", { class: "hint", text: "You can switch at any time with the button at the top. Your animation stays the same." }) : "",
        el("div", { class: "choices" }, button("Skip", () => { welcomeBox.dataset.done = "skip"; welcomeBox.close(); }, { id: "welcomeSkip", class: "pill" }), i > 0 && button("Back", () => { i--; draw(); }, { id: "welcomeBack", class: "pill" }), button(last ? "Start" : "Next", () => { if (last) { welcomeBox.dataset.done = "yes"; welcomeBox.close(); } else { i++; draw(); } }, { id: "welcomeNext", class: "pill main" }))));
    };
    delete welcomeBox.dataset.done;
    welcomeBox.addEventListener("close", async () => {
      m.store("bonewire-welcomed", true);
      if (welcomeBox.dataset.done === "yes") {
        app.changeSetting("workspace", answers.workspace || "professional");
        if (answers.pen) await m.openPenTest();
        if (answers.tutorial) await m.startLesson(0); else await newAnimation(answers.make);
      }
      resolve();
    }, { once: true });
    draw();
    welcomeBox.showModal();
  });
}
// Shown each time Bonewire opens. first is true when nothing was ever made here.
m.welcome = async (first) => {
  if (!m.recall("bonewire-prefs", false)) await m.openPrefs();
  if (first && !m.recall("bonewire-welcomed", false)) return firstTime();
  if (app.settings.showHome) await m.openHome();
};
document.getElementById("welcomeAgain").addEventListener("click", () => { document.getElementById("settings").close(); firstTime(); });
Object.assign(m, { newAnimation, TEMPLATES });
})();
