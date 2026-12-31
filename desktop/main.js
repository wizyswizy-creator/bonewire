// The Windows program: one window that shows index.html.
import { app, BrowserWindow, Menu, session } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";

const page = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "index.html");
let win = null;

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
    session.defaultSession.setPermissionRequestHandler((_page, _name, answer) => answer(false));
    win = new BrowserWindow({
      width: 1400, height: 900, minWidth: 820, minHeight: 560, backgroundColor: "#26282c",
      webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
    });
    // The window only ever shows the app itself.
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    // An autosave was still being written when the window was closed. Let it finish, then close.
    win.webContents.on("will-prevent-unload", () => setTimeout(() => win && win.close(), 500));
    win.on("closed", () => { win = null; });
    win.loadFile(page);
  });
  app.on("window-all-closed", () => app.quit());
}
