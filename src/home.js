// My animations: every animation as a picture, and older versions of the open one.
(function () {
const m = globalThis.Bonewire, { el, button, ask, library } = m, app = m.app;
const box = m.dialog("home", "My animations", "wide"), versions = m.dialog("versions", "Versions");
const when = (t) => new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

async function openOne(id) {
  if (id !== app.project.id) {
    await app.keepCurrent();
    const next = await library.loadProject(id).catch((e) => { ask("This animation could not be opened", String(e.message), [["OK", 1, true]]); return null; });
    if (!next) return;
    app.replaceProject(next);
  }
  box.close();
}
async function show() {
  const cards = await library.cards().catch(() => []);
  box.replaceChildren(
    el("div", { class: "window-head" }, el("h2", { text: "My animations" }), button("Close", () => box.close(), { id: "homeClose", class: "pill" })),
    el("div", { class: "row wrap" }, button("New animation", async () => { box.close(); await m.newAnimation(); }, { id: "homeNew", class: "pill main" }), button("Open a file…", () => { box.close(); document.getElementById("openFile").click(); }, { class: "pill" }), button("Lessons", () => { box.close(); m.openLessons(); }, { id: "homeLessons", class: "pill" })),
    el("div", { class: "cards-grid", id: "homeCards" }, cards.map((c) => el("article", { class: "work" + (c.id === app.project.id ? " active" : "") },
      button("", () => openOne(c.id), { class: "thumb", ariaLabel: "Open " + c.name, style: `background-image:url(${c.thumb})` }),
      el("b", { text: c.name }), el("span", { class: "hint", text: `${when(c.updated)}, ${(c.frames / c.fps).toFixed(1)} s` }),
      el("div", { class: "row" }, button("Open", () => openOne(c.id), { class: "pill" }), button("Copy", async () => { if (c.id === app.project.id) await app.autosave(); await library.copyProject(c.id); show(); }, { class: "pill" }),
        button("", async () => {
          if (c.id === app.project.id) return ask("This animation is open", "Open or make another one first. Then you can delete this one.", [["OK", 1, true]]);
          if (await ask(`Delete "${c.name}"?`, ["This deletes the animation and all its versions from this computer. It can't be undone.", "Files you saved yourself are not touched."], [["Keep it", false, true], ["Delete forever", true]])) { await library.deleteProject(c.id); show(); }
        }, { class: "round", icon: "trash", ariaLabel: "Delete " + c.name, title: "Delete" }))))),
    cards.length ? "" : el("p", { class: "hint", text: "Nothing here yet. Your animations show up here as soon as you draw." }),
    el("label", { class: "check" }, el("input", { type: "checkbox", class: "switch", checked: app.settings.showHome, onchange: (e) => app.changeSetting("showHome", e.target.checked) }), "Show this window when Bonewire opens"));
}
m.openHome = async () => { if (app.playing) app.stop(); await app.keepCurrent(); await show(); if (!box.open) box.showModal(); return new Promise((r) => box.addEventListener("close", r, { once: true })); };

async function showVersions() {
  const list = await library.snapshots(app.project.id), name = el("input", { id: "versionName", type: "text", maxLength: 60, placeholder: "Such as: before the big jump" });
  versions.replaceChildren(
    el("div", { class: "window-head" }, el("h2", { text: "Versions" }), button("Done", () => versions.close(), { id: "versionsDone", class: "pill" })),
    el("p", { class: "hint", text: "Keep a version before you try something. Bonewire also keeps one about every five minutes while you work, and the last ten of those stay." }),
    el("div", { class: "row" }, name, button("Keep a version", async () => { await library.takeSnapshot(app.project, name.value.trim() || "My version"); showVersions(); }, { id: "versionKeep", class: "pill main" })),
    el("div", { id: "versionList", class: "list" }, list.map((v) => el("div", { class: "line" }, el("img", { src: v.thumb, alt: "" }), el("div", {}, el("b", { text: v.name }), el("span", { class: "hint", text: when(v.at) })),
      button("Go back to this", async () => {
        await library.takeSnapshot(app.project, "Before going back", true);
        app.commit({ ...m.checkProject(m.upgrade(v.project)), id: app.project.id }, { frame: 0 });
        versions.close(); app.warn("This is the older version. Undo brings the newer one back.", 6000);
      }, { class: "pill" }),
      button("", async () => { if (await ask(`Delete the version "${v.name}"?`, "It can't be undone. Your animation stays the same.", [["Keep it", false, true], ["Delete", true]])) { await library.deleteSnapshot(v.id); showVersions(); } }, { class: "round", icon: "trash", ariaLabel: "Delete version", title: "Delete" })))),
    list.length ? "" : el("p", { class: "hint", text: "No versions yet." }));
}
document.getElementById("openHome").addEventListener("click", () => { if (app.ready()) m.openHome(); });
document.getElementById("openVersions").addEventListener("click", async () => { if (app.ready()) { if (app.playing) app.stop(); await showVersions(); versions.showModal(); } });
})();
// The examples that Setup installs. They open as a copy, so the originals never change.
(function () {
const m = globalThis.Bonewire, { el, button } = m, app = m.app, files = globalThis.bonewireFiles, box = m.dialog("examples", "Example animations", "small");
const ABOUT = { "Bouncing ball": "Drawings that squash and stretch", "Waving arm": "Attached parts and keyframes", "Night walk": "A walk with a camera and far layers" };
document.getElementById("openExamples").addEventListener("click", async () => {
  if (!app.ready()) return;
  const names = files ? await files.examples() : [];
  box.replaceChildren(el("div", { class: "window-head" }, el("h2", { text: "Example animations" }), button("Close", () => box.close(), { id: "examplesClose", class: "pill" })),
    el("p", { class: "hint", text: names.length ? "Open one, press Space, and take it apart to see how it works. It opens as your own copy." : "The examples come with the Windows program. Run Bonewire-Setup.exe again if they are missing." }),
    el("div", { class: "list" }, names.map((n) => el("div", { class: "line" }, el("div", {}, el("b", { text: n }), el("span", { class: "hint", text: ABOUT[n] || "" })), button("Open", async () => { const text = await files.example(n); box.close(); if (text) app.openText(text); }, { class: "pill main" })))));
  box.showModal();
});
})();
