// Bonewire Academy: short lessons inside the real app. Each step points at one thing and
// goes on when the user has done it. A lesson is only a list, so new ones need no new code.
(function () {
const m = globalThis.Bonewire, { el, button } = m, app = m.app, $ = (id) => document.getElementById(id);
const items = (p) => Object.values(p.drawings).reduce((n, d) => n + d.items.length, 0), drawings = (p) => Object.keys(p.drawings).length;
const keys = (p) => p.layers.reduce((n, l) => n + Object.values(l.keys).flat().length, 0), fills = (p) => Object.values(p.drawings).flatMap((d) => d.items).filter((i) => i.type === "fill").length;
// done(app, start) is asked after every change. start is how things were when the step began.
// A step without done has a Next button. use says which workspace the lesson needs.
const LESSONS = [
  { name: "Draw your first line", steps: [
    { say: "This is the brush. Click it.", point: "[data-tool=brush]", begin: () => app.setTool("select"), done: () => app.tool === "brush" },
    { say: "Draw a line on the white picture. Hold the mouse button and move.", point: "#stageWrap", done: (a, s) => items(a.project) > s.items },
    { say: "Pick a different color.", point: "#palette", done: (a, s) => a.swatchId !== s.swatchId },
    { say: "Draw another line with it.", point: "#stageWrap", done: (a, s) => items(a.project) > s.items },
    { say: "Undo takes back the last thing you did. Click it, or press Ctrl+Z.", point: "#undo", done: (a, s) => items(a.project) < s.items },
    { say: "Nothing you do is final, so try things. That was lesson one!" } ] },
  { name: "Add a second drawing", steps: [
    { say: "Draw anything small on the left side.", point: "#stageWrap", done: (a, s) => items(a.project) > s.items },
    { say: "Now add an empty drawing after it. Click this button, or press N.", point: "#newDrawing", done: (a, s) => drawings(a.project) > s.drawings },
    { say: "See the faint red picture? That is onion skin. It shows the drawing before, so you know where to draw." },
    { say: "Draw the same thing again, a little to the right.", point: "#stageWrap", done: (a, s) => items(a.project) > s.items },
    { say: "Press play and see it move. Press it again to stop.", point: "#play", done: (a) => a.playing },
    { say: "Two drawings already make an animation. Keep adding more in the same way." } ] },
  { name: "Make a bouncing ball", steps: [
    { say: "Pick the circle tool.", point: "[data-tool=ellipse]", done: () => app.tool === "ellipse" },
    { say: "Draw a ball high in the picture. Hold Shift for a perfect circle.", point: "#stageWrap", done: (a, s) => items(a.project) > s.items },
    { say: "Add a new drawing.", point: "#newDrawing", done: (a, s) => drawings(a.project) > s.drawings },
    { say: "Draw the ball in the middle, on its way down.", point: "#stageWrap", done: (a, s) => items(a.project) > s.items },
    { say: "Add another drawing.", point: "#newDrawing", done: (a, s) => drawings(a.project) > s.drawings },
    { say: "Draw the ball on the ground, a bit wider and flatter. This is called squash.", point: "#stageWrap", done: (a, s) => items(a.project) > s.items },
    { say: "Now go back to the first drawing.", point: "#toStart", done: (a) => a.frame === 0 },
    { say: "A ball is slowest at the top. Hold this drawing longer by clicking here twice.", point: "#holdMore", done: (a, s) => a.project.frameCount >= s.frames + 2 },
    { say: "Play it. The ball waits at the top and falls fast. That is timing!", point: "#play", done: (a) => a.playing },
    { say: "Add the middle and top drawings again after the ground, and the ball bounces forever." } ] },
  { name: "Color it with the paint bucket", steps: [
    { say: "Draw a closed shape, such as a circle. Go all the way around.", point: "#stageWrap", begin: () => app.setTool("ellipse"), done: (a, s) => items(a.project) > s.items },
    { say: "Pick the paint bucket.", point: "[data-tool=fill]", done: () => app.tool === "fill" },
    { say: "Pick a color.", point: "#palette", done: (a, s) => a.swatchId !== s.swatchId },
    { say: "Click inside your shape.", point: "#stageWrap", done: (a, s) => fills(a.project) > s.fills },
    { say: "Paint goes under your lines. If it ever leaks out, close the opening or raise Close gaps on the right." } ] },
  { name: "Move something with keyframes", use: "professional", steps: [
    { say: "Draw something small on the left. Keyframes will move it, so you only draw it once.", point: "#stageWrap", begin: () => app.setTool("brush"), done: (a, s) => items(a.project) > s.items },
    { say: "Turn on Animate changes. From now on, moving the layer is remembered at this frame.", point: "#animate", begin: () => app.showTab("motion"), check: () => $("animate").checked, done: () => $("animate").checked },
    { say: "Pick the rig tool.", point: "[data-tool=move]", done: () => app.tool === "move" },
    { say: "Drag your drawing a little. That makes the first keyframe.", point: "#stageWrap", done: (a, s) => keys(a.project) > s.keys },
    { say: "Go to a later frame. Click far to the right on the numbers of the timeline.", point: "#timeline", done: (a) => a.frame >= 6 },
    { say: "Drag the drawing to the right side. Bonewire fills in every frame between.", point: "#stageWrap", done: (a, s) => keys(a.project) > s.keys },
    { say: "Play it.", point: "#play", done: (a) => a.playing },
    { say: "Try Speed after this key in the Motion panel. Slow end makes things stop softly." } ] },
  { name: "Add a sound and export", steps: [
    { say: "Draw something, so there is a picture to export.", point: "#stageWrap", begin: () => app.setTool("brush"), done: (a, s) => items(a.project) > s.items },
    { say: "Open Audio in the menu bar and choose Import a sound to use a song or a voice from your computer. You can skip this with Next.", point: "#openMenuAudio", skip: true, done: (a) => !!a.project.audio },
    { say: "Open Export. Video (MP4) works nearly everywhere. GIF is good for short loops without sound.", point: "#exportButton" },
    { say: "The finished file goes to your Downloads folder. That is the whole way from a line to a cartoon!" } ] },
];
const box = m.dialog("lessons", "Lessons"), card = el("div", { id: "coach", hidden: true, role: "status" });
$("app").before(card); // Its own bar at the top, so it never covers what the lesson points at.
let lesson = null, step = 0, start = null, home = null, practice = null, before = null;
const finished = () => m.recall("bonewire-lessons", []);
const now = () => ({ items: items(app.project), drawings: drawings(app.project), keys: keys(app.project), fills: fills(app.project), swatchId: app.swatchId, frames: app.project.frameCount });

m.openLessons = () => {
  const did = finished();
  box.replaceChildren(el("div", { class: "window-head" }, el("h2", { text: "Lessons" }), button("Close", () => box.close(), { id: "lessonsClose", class: "pill" })),
    el("p", { class: "hint", text: "Each one takes a minute or two and uses its own practice animation. Your work is never touched." }),
    el("div", { class: "list" }, LESSONS.map((l, i) => el("div", { class: "line" }, el("span", { class: "say", text: `${i + 1}. ${l.name}` }), did.includes(i) && el("span", { class: "hint", text: "Done" }), button(did.includes(i) ? "Again" : "Start", () => { box.close(); m.startLesson(i); }, { class: "pill" + (did.includes(i) ? "" : " main") })))));
  box.showModal();
};
$("openLessons").addEventListener("click", () => { if (app.ready()) m.openLessons(); });

m.startLesson = async (i) => {
  if (app.playing) app.stop();
  if (lesson) await leave(false);
  await app.keepCurrent();
  home = app.hasArt() || app.project.name ? app.project : null; before = app.settings.workspace;
  if (LESSONS[i].use && before !== LESSONS[i].use) app.changeSetting("workspace", LESSONS[i].use);
  app.replaceProject(m.createProject({ name: "Practice", fps: 12, frameCount: LESSONS[i].use ? 24 : 1, exposure: LESSONS[i].name.includes("ball") ? 2 : 1 }));
  practice = app.project.id; $("animate").checked = false; $("onion").checked = true;
  lesson = LESSONS[i]; go(0);
};
function go(n) {
  step = n; start = now();
  const s = lesson.steps[n], last = n === lesson.steps.length - 1;
  if (s.begin) s.begin();
  card.replaceChildren(el("span", { class: "hint", text: `${lesson.name}, step ${n + 1} of ${lesson.steps.length}` }), el("p", { text: s.say }),
    el("div", { class: "choices" }, button("Leave", () => leave(false), { id: "coachLeave", class: "pill" }), last ? button("Finish", () => leave(true), { id: "coachNext", class: "pill main" }) : button(s.done && !s.skip ? "Skip step" : "Next", () => go(n + 1), { id: "coachNext", class: "pill" + (s.done && !s.skip ? "" : " main") })));
  card.hidden = false;
  light();
}
function light() {
  for (const e of document.querySelectorAll(".lit")) e.classList.remove("lit");
  const at = lesson && lesson.steps[step].point;
  if (at) { const e = document.querySelector(at); (e.matches("input") ? e.closest("label") : e).classList.add("lit"); }
}
async function leave(done) {
  const i = LESSONS.indexOf(lesson), old = practice, back = home, next = LESSONS[i + 1];
  lesson = null; card.hidden = true; light();
  if (app.playing) app.stop();
  if (done) m.store("bonewire-lessons", [...new Set([...finished(), i])]);
  if (before !== app.settings.workspace) app.changeSetting("workspace", before);
  app.replaceProject(back || m.createProject());
  await app.autosave();
  await m.library.deleteProject(old).catch(() => {});
  if (!done) return;
  const more = await m.ask("Lesson done!", next ? `Next is "${next.name}".` : "That was the last lesson. You know everything you need for your first cartoon.", next ? [["Start my own animation", "own"], ["Next lesson", "next", true]] : [["Start my own animation", "own", true]]);
  if (more === "next") return m.startLesson(i + 1);
  if (more === "own" && !back) m.newAnimation();
}
// Looked at a few times a second, because tools and colors change without a new project.
setInterval(() => {
  if (!lesson || app.project.id !== practice) { if (lesson) { lesson = null; card.hidden = true; light(); } return; }
  const s = lesson.steps[step];
  if (s.done && app.ready() && s.done(app, start)) go(step + 1);
}, 250);
Object.assign(m, { LESSONS });
})();
