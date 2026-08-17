import { DEFAULT_GLOSSARY, parseCustomGlossary } from "./glossary.js";

const statePill = document.getElementById("state-pill");
const serverUrlInput = document.getElementById("serverUrl");
const glossaryInput = document.getElementById("glossary");
const playIncomingAudioInput = document.getElementById("playIncomingAudio");
const statusEl = document.getElementById("status");

const saved = await chrome.storage.local.get([
  "serverUrl",
  "customGlossary",
  "playIncomingAudio"
]);

serverUrlInput.value = saved.serverUrl || "http://127.0.0.1:8787";
glossaryInput.value = saved.customGlossary || "";
playIncomingAudioInput.checked = Boolean(saved.playIncomingAudio);

function setStatus(text, active = false) {
  statusEl.textContent = text;
  statePill.textContent = active ? "Live" : "Idle";
  statePill.style.color = active ? "#a7f3d0" : "#cbd5e1";
}

async function saveSettings() {
  await chrome.storage.local.set({
    serverUrl: serverUrlInput.value.trim(),
    customGlossary: glossaryInput.value,
    playIncomingAudio: playIncomingAudioInput.checked
  });
}

document.getElementById("startBtn").addEventListener("click", async () => {
  await saveSettings();
  const customGlossary = parseCustomGlossary(glossaryInput.value);
  const stored = await chrome.storage.local.get("serverUrl");
  const resp = await chrome.runtime.sendMessage({
    type: "translator:start",
    config: {
      serverUrl: stored.serverUrl || serverUrlInput.value.trim(),
      glossary: [...DEFAULT_GLOSSARY, ...customGlossary],
      playIncomingAudio: playIncomingAudioInput.checked
    }
  });
  setStatus(resp?.ok ? "Live" : (resp?.error || "Start failed"), Boolean(resp?.ok));
});

document.getElementById("stopBtn").addEventListener("click", async () => {
  const resp = await chrome.runtime.sendMessage({ type: "translator:stop" });
  setStatus(resp?.ok ? "Stopped" : (resp?.error || "Stop failed"), false);
});

serverUrlInput.addEventListener("change", saveSettings);
glossaryInput.addEventListener("change", saveSettings);
playIncomingAudioInput.addEventListener("change", saveSettings);

setStatus("Ready.");
