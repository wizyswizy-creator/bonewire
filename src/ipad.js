// The iPad window on the computer: asks at startup, explains the steps, shows the QR
// code, and passes finished lines from the iPad to app.js one at a time.
(function () {
const m = globalThis.Bonewire, desktop = globalThis.bonewireIpad, $ = (id) => document.getElementById(id);
const STEPS = ["Ask", "How", "Code", "Allow", "On", "Browser", "Problem"];

// getView() returns { details, canvas }. apply(item) returns { ok, reason }, or null to try again soon.
function createIpad({ getView, apply, askAtStart, setAskAtStart }) {
  const box = $("ipad"), queue = [], done = new Map(); // done: id -> answer, so a line sent twice is added once.
  let info = null, asking = null, connected = false, timer = 0, working = 0;
  const go = (step) => { for (const s of STEPS) $("ipad" + s).hidden = s !== step; };
  const open = (step, start = false) => { box.classList.toggle("startpage", start); go(step); if (!box.open) box.showModal(); };
  const close = () => box.close();
  const light = () => { $("ipadLight").hidden = !info; $("ipadLight").classList.toggle("on", connected); $("ipadLight").textContent = connected ? "iPad connected" : "iPad waiting"; };

  function showCode() {
    const list = info.addresses, pick = $("ipadAddress");
    if (!list.length) return problem("This computer isn't on a network. Connect it to the same Wi-Fi as your iPad, then try again.");
    const old = pick.value;
    pick.replaceChildren(...list.map((a) => new Option(`${a.address} (${a.name})`, a.address)));
    if (list.some((a) => a.address === old)) pick.value = old;
    $("ipadWhich").hidden = list.length < 2;
    const base = `http://${pick.value}:${info.port}/`;
    $("ipadUrl").textContent = base;
    $("ipadCodeText").textContent = info.code;
    const qr = globalThis.qrcode(0, "M");
    qr.addData(base + "#" + info.code); qr.make();
    const n = qr.getModuleCount(), px = 6, c = $("ipadQr"), g = c.getContext("2d");
    c.width = c.height = (n + 8) * px; // Four empty squares on each side, which cameras need.
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.fillStyle = "#000";
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x + 4) * px, (y + 4) * px, px, px);
    open("Code");
  }
  function problem(text) { $("ipadProblemText").textContent = text; open("Problem"); }
  async function begin() {
    $("ipadShow").disabled = true;
    try { info = await desktop.start(); light(); showCode(); }
    catch { info = null; problem("The connection could not be started."); }
    $("ipadShow").disabled = false;
  }
  async function off() {
    await desktop.stop();
    info = null; connected = false; asking = null; queue.length = 0;
    light();
  }

  function work() {
    while (queue.length) {
      const item = queue[0];
      let answer;
      try { answer = apply(item); } catch (e) { console.warn(e); answer = { ok: false, reason: "That line could not be added" }; }
      if (!answer) break; // The user is in the middle of something on the computer.
      queue.shift();
      done.set(item.id, answer);
      if (done.size > 500) done.delete(done.keys().next().value);
      desktop.send(JSON.stringify({ type: "done", id: item.id, ...answer }));
      changed(); // Also when nothing changed, so the iPad gets a fresh picture.
    }
    clearTimeout(working);
    if (queue.length) working = setTimeout(work, 60);
  }
  function take(item) {
    if (typeof item.id !== "string" || item.id.length > 40) return;
    if (done.has(item.id)) { desktop.send(JSON.stringify({ type: "done", id: item.id, ...done.get(item.id) })); return changed(); }
    if (queue.some((q) => q.id === item.id) || queue.length > 1000) return;
    queue.push(item);
    work();
  }

  // Sends the current frame to the iPad, at most about 12 times a second.
  // toDataURL is used because toBlob waits until the page is idle, which can take over a second.
  function changed() { if (connected && !timer) timer = setTimeout(push, 80); }
  function push() {
    timer = 0;
    if (!connected) return;
    const { details, canvas } = getView();
    details.applied = [...done.keys()].slice(-300);
    const text = atob(canvas.toDataURL("image/png").split(",")[1]), head = new TextEncoder().encode(JSON.stringify(details));
    const all = new Uint8Array(4 + head.length + text.length);
    new DataView(all.buffer).setUint32(0, head.length);
    all.set(head, 4);
    for (let i = 0, at = 4 + head.length; i < text.length; i++) all[at + i] = text.charCodeAt(i);
    desktop.send(all);
  }

  if (desktop) desktop.onEvent((e) => {
    if (e.type === "ask") { asking = e.id; $("ipadFrom").textContent = e.address; open("Allow"); }
    if (e.type === "gone" && asking === e.id) { asking = null; if (box.open) showCode(); }
    if (e.type === "connected") { connected = true; light(); changed(); if (!$("ipadCode").hidden || !$("ipadAllow").hidden) open("On"); }
    if (e.type === "lost") { connected = false; light(); }
    if (e.type === "stopped") { info = null; connected = false; light(); problem(e.reason); }
    if (e.type === "message" && e.msg) take(e.msg);
  });

  async function answer(yes) {
    const id = asking;
    asking = null;
    if (!id) return;
    const found = await desktop.decide(id, yes);
    if (yes && found) { info = await desktop.start(); return; } // start() again only returns the new code.
    showCode();
  }
  $("ipadYes").addEventListener("click", () => go("How"));
  $("ipadShow").addEventListener("click", begin);
  $("ipadAddress").addEventListener("change", showCode);
  $("ipadAccept").addEventListener("click", () => answer(true));
  $("ipadRefuse").addEventListener("click", () => answer(false));
  $("ipadAgain").addEventListener("click", () => go("How"));
  $("ipadOff").addEventListener("click", async () => { await off(); close(); });
  $("ipadCancel").addEventListener("click", async () => { await off(); close(); });
  for (const b of document.querySelectorAll("[data-ipad-close]")) b.addEventListener("click", close);
  $("ipadNever").addEventListener("change", (e) => setAskAtStart(!e.target.checked));
  // Escape never leaves a device waiting without an answer.
  box.addEventListener("cancel", (e) => { if (asking) e.preventDefault(); });

  const menu = () => open(!desktop ? "Browser" : connected ? "On" : info ? "Code" : "How");
  $("openIpad").addEventListener("click", menu);
  $("ipadLight").addEventListener("click", () => (connected ? open("On") : showCode()));
  light();
  return {
    changed,
    isOpen: () => box.open,
    // Asks once each time Bonewire opens. In a web browser there is nothing to connect to.
    start() { if (desktop && askAtStart()) { $("ipadNever").checked = false; open("Ask", true); } },
  };
}
m.createIpad = createIpad;
})();
