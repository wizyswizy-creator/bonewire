// The few things the app's page may ask the Windows program to do.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("bonewireIpad", {
  start: () => ipcRenderer.invoke("ipad-start"),
  stop: () => ipcRenderer.invoke("ipad-stop"),
  decide: (id, yes) => ipcRenderer.invoke("ipad-decide", String(id), yes === true),
  send: (data) => ipcRenderer.send("ipad-send", data),
  onEvent: (fn) => ipcRenderer.on("ipad-event", (_e, event) => fn(event)),
});
contextBridge.exposeInMainWorld("bonewireTokens", {
  status: () => ipcRenderer.invoke("tokens-status"),
  redeem: (code) => ipcRenderer.invoke("tokens-redeem", String(code).slice(0, 100)),
});
contextBridge.exposeInMainWorld("bonewireFiles", {
  examples: () => ipcRenderer.invoke("examples-list"),
  example: (name) => ipcRenderer.invoke("examples-open", String(name)),
  site: () => ipcRenderer.invoke("open-site"),
  discord: () => ipcRenderer.invoke("open-discord"),
  given: () => ipcRenderer.invoke("file-given"),
  onOpen: (fn) => ipcRenderer.on("file-open", (_e, file) => fn(file)),
  deleteAll: () => ipcRenderer.invoke("data-delete"),
});
