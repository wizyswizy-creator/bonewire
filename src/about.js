// Terms and privacy with a search box, and the button that deletes everything.
(function () {
const m = globalThis.Bonewire, { el, button, ask } = m, app = m.app, $ = (id) => document.getElementById(id);
const box = m.dialog("terms", "Terms and privacy"), parts = m.TERMS.trim().split(/\n\n+/);
function show(find = "") {
  const want = find.trim().toLowerCase(), hits = parts.filter((p) => !want || p.toLowerCase().includes(want));
  $("termsText").replaceChildren(...hits.map((p) => { const [title, ...rest] = p.split("\n"), own = title === title.toUpperCase(); return el("section", {}, own && el("h3", { text: title }), (own ? rest : [title, ...rest]).map((t) => el("p", { text: t }))); }), hits.length ? "" : el("p", { class: "hint", text: "Nothing found. Try another word, such as refund." }));
}
$("openTerms").addEventListener("click", () => {
  $("settings").close();
  box.replaceChildren(el("div", { class: "window-head" }, el("h2", { text: "Terms and privacy" }), button("Done", () => box.close(), { id: "termsDone", class: "pill main" })),
    el("div", { class: "row" }, el("input", { id: "termsFind", type: "text", placeholder: "Find a word, such as refund or cookies", ariaLabel: "Find in the terms", oninput: (e) => show(e.target.value) }), button("Save a copy", () => app.download("Bonewire terms and privacy.txt", new Blob([m.TERMS], { type: "text/plain" })), { class: "pill" })), el("div", { id: "termsText" }));
  show(); box.showModal();
});

$("deleteAll").addEventListener("click", async () => {
  if (!app.ready()) return;
  const count = (await m.library.cards().catch(() => [])).length;
  const sure = await ask("Delete all your Bonewire data?", [`This deletes ${count} animation${count === 1 ? "" : "s"}, all versions, poses, movements, reference pictures, brushes, tokens and settings from this computer. It can't be undone.`, "Files you saved or exported yourself stay. To keep an animation, cancel and use Save first."], [["Keep everything", false, true], ["Go on", true]]);
  if (!sure || !(await ask("Are you really sure?", "After this, Bonewire starts as if it was just installed.", [["Keep everything", false, true], ["Delete it all", true]]))) return;
  app.leave();
  if (globalThis.bonewireFiles) return globalThis.bonewireFiles.deleteAll();
  try { localStorage.clear(); } catch { /* Nothing was kept there. */ }
  const r = indexedDB.deleteDatabase("bonewire");
  r.onsuccess = r.onerror = r.onblocked = () => location.reload();
});
})();
