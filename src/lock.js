// The code screen shown each time Bonewire opens. app.js starts after it is unlocked.
// This keeps casual users out. It is not strong security: the code is short, and
// someone who can edit these files could remove the check. It does not encrypt projects.
(function () {
const HASH = "e06720cd1a352ad643b950bfc3e1722066c632caa29e716b44d776492ca005ce"; // The code itself is not written here.
const TRIES = 5, WAIT_SECONDS = 30;
const $ = (id) => document.getElementById(id);
const steps = ["lockWelcome", "lockCode", "lockReady"];

async function isCorrect(code) {
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", bytes.encode(code), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: bytes.encode("bonewire-lock-v1"), iterations: 200000 }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join("") === HASH;
}

const seen = () => { try { return localStorage.getItem("bonewire-setup") === "done"; } catch { return false; } };

// Resolves once the right code has been entered.
globalThis.Bonewire.unlock = () => new Promise((resolve) => {
  const first = !seen();
  let wrong = 0;
  const go = (id) => {
    for (const s of steps) $(s).hidden = s !== id;
    $("lockStep").textContent = first ? `Step ${steps.indexOf(id) + 1} of 3` : "";
    const focus = $(id).querySelector("input, button");
    if (focus) focus.focus();
  };
  const finish = () => {
    try { localStorage.setItem("bonewire-setup", "done"); } catch { /* Shows the welcome again next time. */ }
    $("lock").remove();
    for (const el of document.querySelectorAll("[inert]")) el.inert = false;
    resolve();
  };
  $("lockNext").addEventListener("click", () => go("lockCode"));
  $("lockStart").addEventListener("click", finish);
  $("lockInput").addEventListener("input", () => { $("lockError").textContent = ""; });
  $("lockCode").addEventListener("submit", async (e) => {
    e.preventDefault();
    if ($("lockSubmit").disabled) return;
    $("lockSubmit").disabled = true;
    const ok = await isCorrect($("lockInput").value.trim());
    $("lockInput").value = "";
    if (ok) return first ? go("lockReady") : finish();
    wrong++;
    if (wrong % TRIES === 0) {
      for (let s = WAIT_SECONDS; s > 0; s--) {
        $("lockError").textContent = `Too many wrong codes. Try again in ${s} seconds.`;
        await new Promise((r) => setTimeout(r, 1000));
      }
      $("lockError").textContent = "";
    } else {
      $("lockError").textContent = "That code isn't right. Try again.";
    }
    $("lockSubmit").disabled = false;
    $("lockInput").focus();
  });
  go(first ? "lockWelcome" : "lockCode");
});
})();
