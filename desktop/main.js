// The Windows program: one window that shows index.html.
import { app, BrowserWindow, Menu, session, ipcMain, safeStorage } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { createIpadServer } from "./ipad-server.js";
import { createTokens, createStore } from "./tokens.js";

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, "..");
const page = path.join(root, "index.html");
let win = null;

// The iPad connection. It stays off until the user turns it on in the window.
const ipad = createIpadServer({
  root, local: !app.isPackaged,
  tell: (event) => { if (win && !win.isDestroyed()) win.webContents.send("ipad-event", event); },
});
// Tokens. The file is locked with Windows' own protection for this account.
let tokens = null, beat = 0;
function openTokens() {
  let safe = false; // Only used after it has locked and unlocked something correctly.
  try { safe = safeStorage.isEncryptionAvailable() && safeStorage.decryptString(safeStorage.encryptString("check")) === "check"; } catch { /* Kept as plain text. */ }
  const about = JSON.parse(readFileSync(path.join(root, "package.json")));
  const store = createStore(path.join(app.getPath("userData"), "tokens.dat"), {
    lock: (text) => (safe ? safeStorage.encryptString(text) : Buffer.from(text)), unlock: (bytes) => (safe ? safeStorage.decryptString(bytes) : bytes.toString()),
  });
  tokens = createTokens({ store, codes: JSON.parse(readFileSync(path.join(here, "codes.json"))), testing: about.testVersion === true });
  let last = performance.now(), saved = last;
  clearInterval(beat);
  beat = setInterval(() => {
    const now = performance.now(), how = tokens.tick(now - last);
    last = now;
    if (how === "off") return;
    if (now - saved > 15000) { saved = now; tokens.save(); }
    if (win && !win.isDestroyed()) win.webContents.send("tokens-tick", how, tokens.status());
  }, 1000);
}
const ours = (e) => win && e.sender === win.webContents;
ipcMain.handle("ipad-start", (e) => (ours(e) ? ipad.start() : null));
for (const [name, run] of Object.entries({ status: () => tokens.status(), start: () => tokens.startSession(), end: () => tokens.endSession(), redeem: (code) => tokens.redeem(code) })) {
  ipcMain.handle("tokens-" + name, (e, value) => (ours(e) ? run(value) : null));
}
ipcMain.handle("ipad-stop", (e) => { if (ours(e)) ipad.stop(); });
ipcMain.handle("ipad-decide", (e, id, yes) => ours(e) && ipad.decide(id, yes));
ipcMain.on("ipad-send", (e, data) => { if (ours(e)) ipad.send(data); });

if (!app.requestSingleInstanceLock()) {
  app.quit(); // Already open: the first window comes forward instead.
} else {
  app.on("second-instance", () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    openTokens();
    session.defaultSession.setPermissionRequestHandler((_page, _name, answer) => answer(false));
    win = new BrowserWindow({
      width: 1400, height: 900, minWidth: 820, minHeight: 560, backgroundColor: "#26282c",
      webPreferences: { preload: path.join(here, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
    });
    // The window only ever shows the app itself.
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    // An autosave was still being written when the window was closed. Let it finish, then close.
    win.webContents.on("will-prevent-unload", () => setTimeout(() => win && win.close(), 500));
    win.on("closed", () => { ipad.stop(); tokens.endSession(); win = null; });
    win.loadFile(page);
  });
  app.on("window-all-closed", () => app.quit());
}
