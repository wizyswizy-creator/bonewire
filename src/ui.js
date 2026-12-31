// Small helpers for building windows: elements, dialogs and questions.
(function () {
const m = globalThis.Bonewire;
// el("button", { text: "OK", onclick: fn }, child, child). Text is always plain text, never HTML.
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null) continue;
    if (k === "text") e.textContent = v;
    else if (k === "class") e.className = v;
    else if (k === "data") Object.assign(e.dataset, v);
    else if (k === "icon") m.setIcon(e, v);
    else if (k in e) e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
const button = (text, onclick, props = {}) => el("button", { type: "button", text, onclick, ...props });
// A window in Bone Wire's own style. fill(body) draws what is in it.
function dialog(id, label, cls = "") {
  const box = el("dialog", { id, class: "window " + cls, ariaLabel: label });
  document.body.append(box);
  return box;
}
// Asks one question. choices: [[text, value, isMain]]. Closing the window answers null.
function ask(title, lines, choices) {
  return new Promise((resolve) => {
    const box = dialog("ask", title, "small");
    let answer = null;
    box.append(el("h2", { text: title }), ...[lines].flat().map((t) => el("p", { text: t })),
      el("div", { class: "choices" }, choices.map(([text, value, main]) => button(text, () => { answer = value; box.close(); }, { class: "pill" + (main ? " main" : "") }))));
    box.addEventListener("close", () => { box.remove(); resolve(answer); });
    box.showModal();
  });
}
const store = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
const recall = (key, normal) => { try { return JSON.parse(localStorage.getItem(key)) ?? normal; } catch { return normal; } };
Object.assign(m, { el, button, dialog, ask, store, recall });
})();
