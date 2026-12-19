const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("grace", {
  chat: (payload) => ipcRenderer.invoke("grace:chat", payload),
  speak: (payload) => ipcRenderer.invoke("grace:speak", payload),
  transcribe: (payload) => ipcRenderer.invoke("grace:transcribe", payload)
});
