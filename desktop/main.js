// The Windows program: one window that shows index.html.
import { app, BrowserWindow, Menu, session, ipcMain, safeStorage, shell, net } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync, readdirSync, rmSync, statSync } from "node:fs";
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
let tokens = null;
function openTokens() {
  let safe = false; // Only used after it has locked and unlocked something correctly.
  try { safe = safeStorage.isEncryptionAvailable() && safeStorage.decryptString(safeStorage.encryptString("check")) === "check"; } catch { /* Kept as plain text. */ }
  const about = JSON.parse(readFileSync(path.join(root, "package.json")));
  const store = createStore(path.join(app.getPath("userData"), "tokens.dat"), {
    lock: (text) => (safe ? safeStorage.encryptString(text) : Buffer.from(text)), unlock: (bytes) => (safe ? safeStorage.decryptString(bytes) : bytes.toString()),
  });
  tokens = createTokens({ store, codes: JSON.parse(readFileSync(path.join(here, "codes.json"))), testing: about.testVersion === true });
}
// An animation that was double-clicked in Windows. Only .bonewire files are read, and only on that click.
function givenFile(args) {
  const file = args.slice(1).filter((a) => /\.bonewire$/i.test(a)).pop();
  try { return file && statSync(file).size < 400e6 ? { name: path.basename(file), text: readFileSync(file, "utf8") } : null; } catch { return null; }
}
// The example animations that Setup installs next to the program.
const examples = path.join(app.isPackaged ? path.dirname(process.execPath) : root, "examples");
ipcMain.handle("examples-list", (e) => { try { return ours(e) ? readdirSync(examples).filter((f) => f.endsWith(".bonewire")).map((f) => f.slice(0, -9)).sort() : []; } catch { return []; } });
ipcMain.handle("examples-open", (e, name) => (ours(e) && typeof name === "string" && /^[\w ]{1,60}$/.test(name) ? readFileSync(path.join(examples, name + ".bonewire"), "utf8") : null));
let given = givenFile(process.argv);
// Opens only when the button is clicked.
ipcMain.handle("open-discord", (e) => (ours(e) ? shell.openExternal("https://discord.gg/u6pTvrWpt") : null));
// The very first time, the Bonewire website opens once. If it can't be reached, the GitHub page does.
const SITE = "https://wizyswizy-creator.github.io/bonewire/", PROJECT = "https://github.com/wizyswizy-creator/bonewire";
ipcMain.handle("open-site", async (e) => {
  if (!ours(e) || !app.isPackaged) return;
  const there = await net.fetch(SITE, { method: "HEAD", signal: AbortSignal.timeout(6000) }).then((r) => r.ok).catch(() => false);
  await shell.openExternal(there ? SITE : PROJECT).catch(() => {});
});
ipcMain.handle("file-given", (e) => { if (!ours(e)) return null; const g = given; given = null; return g; });
// Deletes everything Bonewire keeps on this computer, also the copy Setup made, and starts again.
ipcMain.handle("data-delete", async (e) => {
  if (!ours(e)) return false;
  await session.defaultSession.clearStorageData();
  const kept = app.getPath("userData");
  for (const name of ["tokens.dat", "tokens.dat.old", "tokens.dat.new"]) rmSync(path.join(kept, name), { force: true });
  if (app.isPackaged) rmSync(path.join(app.getPath("appData"), "Bonewire backup"), { recursive: true, force: true });
  openTokens();
  win.webContents.reload();
  return true;
});
const ours = (e) => win && e.sender === win.webContents;
ipcMain.handle("ipad-start", (e) => (ours(e) ? ipad.start() : null));
for (const [name, run] of Object.entries({ status: () => tokens.status(), redeem: (code) => tokens.redeem(code) })) {
  ipcMain.handle("tokens-" + name, (e, value) => (ours(e) ? run(value) : null));
}
ipcMain.handle("ipad-stop", (e) => { if (ours(e)) ipad.stop(); });
ipcMain.handle("ipad-decide", (e, id, yes) => ours(e) && ipad.decide(id, yes));
ipcMain.on("ipad-send", (e, data) => { if (ours(e)) ipad.send(data); });

if (!app.requestSingleInstanceLock()) {
  app.quit(); // Already open: the first window comes forward instead.
} else {
  app.on("second-instance", (_e, args) => {
    if (!win) return;
    const next = givenFile(args);
    if (next) win.webContents.send("file-open", next);
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    openTokens();
    session.defaultSession.setPermissionRequestHandler((_page, _name, answer) => answer(false));
    win = new BrowserWindow({
      width: 1400, height: 900, minWidth: 820, minHeight: 560, backgroundColor: "#050505", icon: path.join(root, "assets", "icon.png"),
      webPreferences: { preload: path.join(here, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
    });
    // The window only ever shows the app itself.
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    // An autosave was still being written when the window was closed. Let it finish, then close.
    win.webContents.on("will-prevent-unload", () => setTimeout(() => win && win.close(), 500));
    win.on("closed", () => { ipad.stop(); win = null; });
    win.loadFile(page);
  });
  app.on("window-all-closed", () => app.quit());
}
