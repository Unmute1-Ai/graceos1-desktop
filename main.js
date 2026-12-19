const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");

const ELEVEN_BASE = "https://api.elevenlabs.io/v1";
const SPEECH_URL = "http://127.0.0.1:8765";
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const MAX_SPEECH_CHARS = 5000;
const MAX_REQUEST_CHARS = 30 * 1024 * 1024;

let win;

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

app.whenReady().then(() => { startSpeechService(); createWindow(); });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

ipcMain.handle("grace:chat", async (_event, payload) => {
  const { endpoint, model, key, messages } = payload || {};
  if (!endpoint || !model || !key) throw new Error("Set an API endpoint, model, and API key in Settings first.");
  if (!Array.isArray(messages) || messages.length < 1) throw new Error("No messages to send.");
  // Images make the request much bigger; stop it before the provider rejects it.
  const body = JSON.stringify(messages);
  if (body.length > MAX_REQUEST_CHARS) throw new Error("This conversation is too large to send. Remove some images or start a new chat.");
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

// ElevenLabs errors: show the provider's message, never the key.
async function elevenError(res, what) {
  let detail = "";
  try {
    const j = await res.json();
    detail = j?.detail?.message ?? j?.detail ?? j?.message ?? "";
  } catch { /* no JSON body */ }
  return `${what} failed (HTTP ${res.status})${detail ? `: ${String(detail).slice(0, 200)}` : "."}`;
}

// Text to speech. The key stays in this process; the renderer gets audio bytes only.
ipcMain.handle("grace:speak", async (_event, payload) => {
  const { key, voiceId, text } = payload || {};
  if (!key || !voiceId) throw new Error("Add an ElevenLabs key and voice ID in Settings to hear replies.");
  if (!/^[A-Za-z0-9]{10,40}$/.test(String(voiceId))) throw new Error("The voice ID in Settings doesn't look right.");
  if (typeof text !== "string" || !text.trim()) throw new Error("Nothing to speak.");
  const res = await fetch(`${ELEVEN_BASE}/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": key, "content-type": "application/json", "accept": "audio/mpeg" },
    body: JSON.stringify({ text: text.slice(0, MAX_SPEECH_CHARS), model_id: "eleven_flash_v2_5" })
  });
  if (!res.ok) throw new Error(await elevenError(res, "Speech"));
  return new Uint8Array(await res.arrayBuffer());
});

// Speech to text runs on this PC (Qwen3-ASR, local service on 127.0.0.1).
// The audio never leaves the machine. The founder reviews the text before anything is sent.
ipcMain.handle("grace:transcribe", async (_event, payload) => {
  const { audio } = payload || {};
  if (!ArrayBuffer.isView(audio) || audio.byteLength === 0) throw new Error("No audio was recorded.");
  if (audio.byteLength > MAX_AUDIO_BYTES) throw new Error("That recording is too long. Try a shorter one.");
  let res;
  try {
    res = await fetch(`${SPEECH_URL}/transcribe`, {
      method: "POST",
      headers: { "content-type": "audio/wav" },
      body: audio
    });
  } catch {
    throw new Error("The local listening service isn't running. Start it and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.detail || `Listening failed (HTTP ${res.status}).`);
  return typeof data.text === "string" ? data.text : "";
});

// Start the local listening service with the project's Python environment.
// It binds to 127.0.0.1 only and stops when the app quits.
let speechProc = null;
function startSpeechService() {
  const dir = path.resolve(__dirname, "..", "speech-sidecar");
  const py = path.join(dir, ".venv", "Scripts", "python.exe");
  if (!fs.existsSync(py)) return;
  const { spawn } = require("child_process");
  speechProc = spawn(py, ["-m", "uvicorn", "server:app", "--host", "127.0.0.1", "--port", "8765"], { cwd: dir, windowsHide: true });
  speechProc.on("error", () => { speechProc = null; });
}
app.on("will-quit", () => { if (speechProc) speechProc.kill(); });
