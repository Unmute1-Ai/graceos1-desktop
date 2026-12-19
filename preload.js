const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("grace", {
  chat: (payload) => ipcRenderer.invoke("grace:chat", payload)
});
