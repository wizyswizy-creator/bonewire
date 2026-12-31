// The token screens: redeeming a code, membership and information. The Windows program keeps
// the balance; this only shows it. Drawing never uses tokens and is never timed.
(function () {
const m = globalThis.Bonewire, desktop = globalThis.bonewireTokens, $ = (id) => document.getElementById(id);
const VIEWS = ["Redeem", "Done", "Membership", "Info"];
const whole = (n) => Math.floor(n + 1e-6).toLocaleString("en-US");

// back() opens the settings again when a token screen is closed.
function createTokens({ back }) {
  const box = $("tokens");
  function open(view) {
    for (const v of VIEWS) $("tokens" + v).hidden = v !== view;
    if (view === "Redeem") { $("tokenError").textContent = ""; $("tokenCode").value = ""; }
    if (!box.open) box.showModal();
    if (view === "Redeem") $("tokenCode").focus();
  }
  function show(state) {
    for (const el of document.querySelectorAll("[data-token=balance]")) el.textContent = whole(state.balance);
    const row = (a, b) => { const li = document.createElement("li"), x = document.createElement("span"), y = document.createElement("b"); x.textContent = a; y.textContent = b; li.append(x, y); return li; };
    const when = (t) => new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    $("tokenHistory").replaceChildren(...(state.redeemed.length ? state.redeemed.map((r) => row(`${when(r.at)}, ${r.name}`, "+" + whole(r.reward))) : [row("Nothing yet", "")]));
  }
  for (const b of document.querySelectorAll("[data-token-view]")) b.addEventListener("click", () => { $("settings").close(); open(b.dataset.tokenView); });
  for (const b of document.querySelectorAll("[data-token-back]")) b.addEventListener("click", () => { box.close(); back(); });
  $("tokenForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("tokenSubmit").disabled = true;
    try {
      const r = await desktop.redeem($("tokenCode").value);
      if (!r.ok) $("tokenError").textContent = r.reason;
      else { $("tokenReward").textContent = whole(r.reward); show(r.status); open("Done"); }
    } catch { $("tokenError").textContent = "The code could not be checked. Try again."; }
    $("tokenSubmit").disabled = false;
  });
  $("tokenOnlyWindows").hidden = !!desktop; $("tokenPanel").hidden = !desktop;
  return { async refresh() { if (desktop) show(await desktop.status()); } };
}
m.createTokenScreens = createTokens;
})();
