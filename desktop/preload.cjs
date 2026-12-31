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
  start: () => ipcRenderer.invoke("tokens-start"),
  end: () => ipcRenderer.invoke("tokens-end"),
  redeem: (code) => ipcRenderer.invoke("tokens-redeem", String(code).slice(0, 100)),
  onTick: (fn) => ipcRenderer.on("tokens-tick", (_e, state, status) => fn(state, status)),
});
