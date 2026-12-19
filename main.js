const { app, BrowserWindow, ipcMain, safeStorage } = require("electron");
const path = require("path");
const fs = require("fs");

let win;
let apiKey = "";

function createWindow() {
  win = new BrowserWindow({
    width: 1080, height: 760, minWidth: 760, minHeight: 560,
    title: "GraceOS1",
    backgroundColor: "#090d18",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.loadFile("index.html");
}

app.whenReady().then(createWindow);
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

ipcMain.handle("grace:chat", async (_event, payload) => {
  const { endpoint, model, key, messages } = payload || {};
  if (!endpoint || !model || !key) throw new Error("Set an API endpoint, model, and API key in Settings first.");
  if (!Array.isArray(messages) || messages.length < 1) throw new Error("No messages to send.");
  const prompt = fs.readFileSync(path.join(__dirname, "src", "grace-system-prompt.txt"), "utf8");
  let url;
  try { url = new URL(endpoint); } catch { throw new Error("Endpoint must be a valid URL."); }
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Endpoint must use HTTP or HTTPS.");
  const response = await fetch(url.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${key}` },
    body: JSON.stringify({ model, messages: [{ role: "system", content: prompt }, ...messages], stream: false })
  });
  const raw = await response.text();
  let data;
  try { data = JSON.parse(raw); } catch { throw new Error(`Provider returned non-JSON (HTTP ${response.status}).`); }
  if (!response.ok) throw new Error(data?.error?.message || `Provider request failed (HTTP ${response.status}).`);
  const text = data?.choices?.[0]?.message?.content;
  if (typeof text !== "string") throw new Error("Provider response did not contain choices[0].message.content.");
  return text;
});
