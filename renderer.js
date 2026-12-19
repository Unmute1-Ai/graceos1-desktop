const $ = (id) => document.getElementById(id);
const feed = $("feed");
let messages = [];
let config = {
  endpoint: "https://api.openai.com/v1/chat/completions",
  model: "gpt-4o-mini",
  key: "",
  elKey: "",
  voiceId: "",
  speakReplies: true
};

// Electron wraps handler errors as "Error invoking remote method 'x': Error: real message".
// The founder should see the real message only.
function plainError(err) {
  const raw = String(err?.message || err);
  const m = raw.match(/Error invoking remote method '[^']*':\s*(?:Error:\s*)?([\s\S]*)/);
  return (m ? m[1] : raw).trim() || "Something went wrong.";
}

function setStatus(text, isError = false) {
  $("status").textContent = text;
  $("status").style.color = isError ? "#e6a0ad" : "";
}

function addMessage(role, content, images = []) {
  $("welcome")?.remove();
  const el = document.createElement("div");
  el.className = `msg ${role}`;
  el.textContent = content;
  for (const src of images) {
    const img = document.createElement("img");
    img.src = src;
    img.alt = "Image you shared with Grace";
    el.appendChild(img);
  }
  feed.appendChild(el);
  feed.scrollTop = feed.scrollHeight;
  return el;
}

// ---- Images. They are sent to the model provider with your question.
const MAX_IMAGES = 4;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const OK_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
let pendingImages = [];

function drawTray() {
  const tray = $("tray");
  tray.textContent = "";
  pendingImages.forEach((src, i) => {
    const chip = document.createElement("div");
    chip.className = "chip";
    const img = document.createElement("img");
    img.src = src;
    img.alt = `Image ${i + 1} of ${pendingImages.length}, ready to send`;
    const x = document.createElement("button");
    x.textContent = "✕";
    x.setAttribute("aria-label", `Remove image ${i + 1}`);
    x.addEventListener("click", () => { pendingImages.splice(i, 1); drawTray(); setStatus(pendingImages.length ? `${pendingImages.length} image(s) ready to send.` : "Image removed."); });
    chip.append(img, x);
    tray.appendChild(chip);
  });
}

async function addImages(files) {
  let problem = "";
  for (const file of files) {
    if (!OK_TYPES.includes(file.type)) { problem = `${file.name || "That file"} isn't a PNG, JPEG, WebP or GIF.`; continue; }
    if (file.size > MAX_IMAGE_BYTES) { problem = `${file.name || "That image"} is larger than 5 MB.`; continue; }
    if (pendingImages.length >= MAX_IMAGES) { problem = `You can send up to ${MAX_IMAGES} images at a time.`; break; }
    const dataUrl = await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = () => rej(new Error("could not be read"));
      r.readAsDataURL(file);
    }).catch(() => null);
    if (!dataUrl) { problem = `${file.name || "That image"} could not be read.`; continue; }
    pendingImages.push(dataUrl);
  }
  drawTray();
  // A problem is what the founder needs to know, so it wins over the count.
  const count = pendingImages.length ? `${pendingImages.length} image${pendingImages.length === 1 ? "" : "s"} ready to send. They go to your model provider with your question.` : "";
  if (problem) setStatus(count ? `${problem} ${count}` : problem, true);
  else if (count) setStatus(count);
}

$("attach").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", async (e) => { await addImages([...e.target.files]); e.target.value = ""; });
$("input").addEventListener("paste", (e) => {
  const files = [...(e.clipboardData?.files || [])];
  if (files.length) { e.preventDefault(); addImages(files); }
});
document.addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("dragging"); });
document.addEventListener("dragleave", (e) => { if (e.relatedTarget === null) document.body.classList.remove("dragging"); });
document.addEventListener("drop", (e) => {
  e.preventDefault();
  document.body.classList.remove("dragging");
  const files = [...(e.dataTransfer?.files || [])];
  if (files.length) addImages(files);
});

// ---- Voice output (ElevenLabs). Replies are always shown as text too.
let currentAudio = null;
function stopSpeaking() {
  if (currentAudio) {
    currentAudio.pause();
    URL.revokeObjectURL(currentAudio.src);
    currentAudio = null;
  }
}
async function speakText(text) {
  if (!config.speakReplies || !config.elKey || !config.voiceId) return;
  try {
    const bytes = await window.grace.speak({ key: config.elKey, voiceId: config.voiceId, text });
    stopSpeaking();
    const url = URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
    currentAudio = new Audio(url);
    currentAudio.onended = stopSpeaking;
    await currentAudio.play();
  } catch (err) {
    setStatus(`Voice reply failed: ${plainError(err)}`, true);
  }
}

// ---- Voice input (microphone -> local transcription on this computer)
let recorder = null;
let chunks = [];

// Convert the recorded clip to 16-bit mono WAV, which the local service reads.
async function blobToWav(blob) {
  const ctx = new AudioContext();
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  await ctx.close();
  const samples = decoded.getChannelData(0);
  const rate = decoded.sampleRate;
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true); writeStr(8, "WAVE");
  writeStr(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  writeStr(36, "data"); view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Uint8Array(buffer);
}
function setMic(on) {
  const b = $("mic");
  b.setAttribute("aria-pressed", String(on));
  b.textContent = on ? "Stop" : "Speak";
  b.setAttribute("aria-label", on ? "Stop recording" : "Start voice input");
}
$("mic").addEventListener("click", async () => {
  if (recorder && recorder.state === "recording") { recorder.stop(); return; }
  stopSpeaking(); // the founder speaking interrupts Grace
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    chunks = [];
    recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      setMic(false);
      const blob = new Blob(chunks, { type: "audio/webm" });
      if (!blob.size) { setStatus("Nothing was recorded.", true); return; }
      setStatus("Turning your speech into text on this computer…");
      try {
        const wav = await blobToWav(blob);
        const text = (await window.grace.transcribe({ audio: wav })).trim();
        if (text) {
          // Put it in the box for review. The founder presses Send.
          $("input").value = text;
          $("input").focus();
          setStatus("Heard you. Check the text, then press Send.");
        } else {
          setStatus("I didn't catch that. Try again.", true);
        }
      } catch (err) {
        setStatus(plainError(err), true);
      }
    };
    recorder.start();
    setMic(true);
    setStatus("Listening. Press Stop when you're done.");
  } catch (err) {
    setStatus(`Microphone unavailable: ${plainError(err)}`, true);
  }
});

// ---- Settings
function openSettings() {
  $("endpoint").value = config.endpoint;
  $("model").value = config.model;
  $("key").value = config.key;
  $("elKey").value = config.elKey;
  $("voiceId").value = config.voiceId;
  $("speakReplies").checked = config.speakReplies;
  $("settingsDialog").showModal();
}
$("settings").addEventListener("click", openSettings);
$("cancel").addEventListener("click", () => $("settingsDialog").close());
$("save").addEventListener("click", () => {
  config.endpoint = $("endpoint").value.trim();
  config.model = $("model").value.trim();
  config.key = $("key").value.trim();
  config.elKey = $("elKey").value.trim();
  config.voiceId = $("voiceId").value.trim();
  config.speakReplies = $("speakReplies").checked;
  $("settingsDialog").close();
  const voice = config.elKey && config.voiceId ? "voice on" : "voice off";
  setStatus(config.key ? `Configured · ${config.model} · ${voice} · keys held in memory only` : `Not connected · ${voice} · keys held in memory only`);
});

// ---- Chat
async function send() {
  const text = $("input").value.trim();
  const images = pendingImages;
  if (!text && !images.length) return;
  stopSpeaking(); // a new question interrupts any reply still playing
  $("input").value = "";
  pendingImages = [];
  drawTray();
  // Images use the OpenAI-compatible content-array shape. Text-only stays a plain string.
  messages.push(images.length
    ? { role: "user", content: [
        { type: "text", text: text || "What do you see in this image?" },
        ...images.map((url) => ({ type: "image_url", image_url: { url } }))
      ] }
    : { role: "user", content: text });
  addMessage("user", text || "(image only)", images);
  const pending = addMessage("assistant", "Thinking…");
  $("send").disabled = true;
  try {
    const answer = await window.grace.chat({ endpoint: config.endpoint, model: config.model, key: config.key, messages });
    pending.textContent = answer;
    messages.push({ role: "assistant", content: answer });
    speakText(answer);
  } catch (err) {
    pending.textContent = plainError(err);
    pending.style.borderColor = "#8b5360";
  } finally {
    $("send").disabled = false;
    $("input").focus();
  }
}
$("send").addEventListener("click", send);
$("input").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
