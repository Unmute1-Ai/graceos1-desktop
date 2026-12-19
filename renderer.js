const $ = (id) => document.getElementById(id);
const feed = $("feed");
let messages = [];
let config = { endpoint: "https://api.openai.com/v1/chat/completions", model: "gpt-4o-mini", key: "" };
function addMessage(role, content) {
  $("welcome")?.remove();
  const el = document.createElement("div");
  el.className = `msg ${role}`;
  el.textContent = content;
  feed.appendChild(el);
  feed.scrollTop = feed.scrollHeight;
  return el;
}
function openSettings() {
  $("endpoint").value = config.endpoint;
  $("model").value = config.model;
  $("key").value = config.key;
  $("settingsDialog").showModal();
}
$("settings").addEventListener("click", openSettings);
$("cancel").addEventListener("click", () => $("settingsDialog").close());
$("save").addEventListener("click", () => {
  config.endpoint = $("endpoint").value.trim();
  config.model = $("model").value.trim();
  config.key = $("key").value.trim();
  $("settingsDialog").close();
  $("status").textContent = config.key ? `Configured · ${config.model} · key held in memory only` : "Not connected · API key is held in memory for this session only.";
});
async function send() {
  const text = $("input").value.trim();
  if (!text) return;
  $("input").value = "";
  messages.push({ role: "user", content: text });
  addMessage("user", text);
  const pending = addMessage("assistant", "Thinking…");
  $("send").disabled = true;
  try {
    const answer = await window.grace.chat({ ...config, messages });
    pending.textContent = answer;
    messages.push({ role: "assistant", content: answer });
  } catch (err) {
    pending.textContent = `Could not reach Grace's model endpoint: ${err.message}`;
    pending.style.borderColor = "#8b5360";
  } finally {
    $("send").disabled = false;
    $("input").focus();
  }
}
$("send").addEventListener("click", send);
$("input").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
