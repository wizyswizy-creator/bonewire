// The token screens: the one before the workspace, redeeming, membership, and the live
// timer. The Windows program keeps the balance and the time; this only shows them.
(function () {
const m = globalThis.Bonewire, desktop = globalThis.bonewireTokens, $ = (id) => document.getElementById(id);
const VIEWS = ["Home", "Redeem", "Done", "Membership", "Info", "Out"];
const LOW = [[10000, "You have 10,000 tokens remaining."], [1000, "Your token balance is getting low."], [50, "Your token balance is getting low. You have about one hour left."]];
const whole = (n) => Math.floor(n + 1e-6).toLocaleString("en-US");
const exact = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: n > 0 && n < 100 && n % 1 ? 2 : 0 });
const clock = (ms) => { const s = Math.floor(ms / 1000), two = (n) => String(n).padStart(2, "0"); return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`; };
const hours = (h) => (h >= 48 ? `about ${Math.round(h).toLocaleString("en-US")} hours` : h >= 1 ? `about ${Math.floor(h)} h ${Math.floor((h % 1) * 60)} min` : `about ${Math.ceil(h * 60)} min`);

// idle() is false while a line is being drawn, so nothing interrupts it.
function createTokens({ warn, notify, idle, saveCopy }) {
  const box = $("tokens");
  let state = null, inside = false, back = "Home", waitOut = 0, letIn = null;
  const open = (view) => {
    for (const v of VIEWS) $("tokens" + v).hidden = v !== view;
    if (view === "Redeem") { $("tokenError").textContent = ""; $("tokenCode").value = ""; }
    for (const el of box.querySelectorAll("[data-token-close]")) el.hidden = !inside;
    if (!box.open) box.showModal();
    if (view === "Redeem") $("tokenCode").focus();
  };
  const home = () => (state && state.balance > 0 ? "Home" : inside || back === "Out" ? "Out" : "Home");
  function show(next) {
    if (next) state = next;
    if (!state) return;
    for (const el of document.querySelectorAll("[data-token]")) {
      el.textContent = {
        balance: whole(state.balance), session: clock(state.sessionMs), used: exact(state.sessionTokens), rate: `${state.rate} tokens per hour`,
        left: state.balance > 0 ? hours(state.hoursLeft) : "none",
      }[el.dataset.token];
    }
    const none = state.balance <= 0;
    $("tokenEnter").hidden = none; $("tokenNone").hidden = !none; $("tokenSaveHome").hidden = !none;
    $("tokenPill").hidden = !state.active;
    $("tokenPill").classList.toggle("low", state.balance <= 1000);
    $("tokenPill").textContent = `${whole(state.balance)} tokens · ${clock(state.sessionMs)}`;
  }
  function showHistory() {
    const row = (a, b) => { const li = document.createElement("li"), x = document.createElement("span"), y = document.createElement("b"); x.textContent = a; y.textContent = b; li.append(x, y); return li; };
    const when = (t) => new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    const all = [...state.history.map((h) => [h.start, `${when(h.start)}, ${clock(h.ms)}`, `−${exact(h.tokens)}`]), ...state.redeemed.map((r) => [r.at, `${when(r.at)}, ${r.name}`, `+${whole(r.reward)}`])].sort((a, b) => b[0] - a[0]);
    $("tokenHistory").replaceChildren(...(all.length ? all.map(([, a, b]) => row(a, b)) : [row("Nothing yet", "")]));
  }

  async function enter() {
    show(await desktop.start());
    if (!state.active) return open(home());
    inside = true; back = "Home";
    box.close();
    if (letIn) { letIn(); letIn = null; }
  }
  // The balance reached zero. The project stays open and can be saved; only drawing waits.
  function ranOut() {
    clearTimeout(waitOut);
    if (!idle()) { waitOut = setTimeout(ranOut, 200); return; }
    back = "Out"; inside = false;
    for (const d of document.querySelectorAll("dialog[open]")) if (d !== box) d.close();
    open("Out");
  }
  async function leave() {
    show(await desktop.end());
    inside = false; back = "Home";
    $("settings").close();
    open("Home");
  }
  if (desktop) desktop.onTick((how, next) => {
    const before = state ? state.balance : 0;
    show(next);
    if (how === "out") return ranOut();
    if (notify()) for (const [at, text] of LOW) if (before > at && next.balance <= at) warn(text);
  });

  for (const b of document.querySelectorAll("[data-token-view]")) b.addEventListener("click", () => { if ($("settings").open) $("settings").close(); open(b.dataset.tokenView); });
  for (const b of document.querySelectorAll("[data-token-back]")) b.addEventListener("click", () => (inside ? box.close() : open(home())));
  for (const b of box.querySelectorAll("[data-token-save]")) b.addEventListener("click", saveCopy);
  $("tokenEnter").addEventListener("click", enter);
  $("tokenGo").addEventListener("click", () => (inside ? box.close() : enter()));
  $("tokenPill").addEventListener("click", () => { m.openSettings("tokens"); });
  $("tokenEnd").addEventListener("click", leave);
  $("tokenForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("tokenSubmit").disabled = true;
    try {
      const r = await desktop.redeem($("tokenCode").value);
      if (!r.ok) $("tokenError").textContent = r.reason;
      else { $("tokenReward").textContent = whole(r.reward); show(r.status); open("Done"); $("tokenGo").textContent = inside ? "Back to drawing" : "Continue to Bone Wire"; }
    } catch { $("tokenError").textContent = "The code could not be checked. Try again."; }
    $("tokenSubmit").disabled = false;
  });
  box.addEventListener("cancel", (e) => { if (!inside) e.preventDefault(); });
  box.addEventListener("close", () => { if (!inside && desktop) box.showModal(); }); // Pressing Escape twice can't skip this.
  $("tokenOnlyWindows").hidden = !!desktop; $("tokenPanel").hidden = !desktop;

  return {
    // Waits until a session has started. The web page version has no tokens.
    async gate() {
      if (!desktop) return;
      show(await desktop.status());
      if (state.active) await desktop.end(); // The page was reloaded in the middle of a session.
      const done = new Promise((r) => { letIn = r; });
      open("Home");
      await done;
    },
    async refresh() { if (desktop) { show(await desktop.status()); showHistory(); } },
    waiting: () => !!desktop && !inside,
  };
}
m.createTokenScreens = createTokens;
})();
