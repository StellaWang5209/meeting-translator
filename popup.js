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

function buildConfig() {
  const customGlossary = parseCustomGlossary(glossaryInput.value);
  return {
    serverUrl: serverUrlInput.value.trim() || "http://127.0.0.1:8787",
    glossary: [...DEFAULT_GLOSSARY, ...customGlossary],
    playIncomingAudio: playIncomingAudioInput.checked
  };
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
  const resp = await chrome.runtime.sendMessage({
    type: "translator:start",
    config: buildConfig()
  });
  setStatus(resp?.ok ? "Live" : (resp?.error || "Start failed"), Boolean(resp?.ok));
});

document.getElementById("stopBtn").addEventListener("click", async () => {
  const resp = await chrome.runtime.sendMessage({ type: "translator:stop" });
  setStatus(resp?.ok ? "Stopped" : (resp?.error || "Stop failed"), false);
});

document.getElementById("translatePageBtn").addEventListener("click", async () => {
  await saveSettings();
  setStatus("Translating page...", true);
  const resp = await chrome.runtime.sendMessage({
    type: "page:translate",
    config: buildConfig()
  });
  if (!resp?.ok) {
    setStatus(resp?.error || "Page translation failed", false);
  }
});

document.getElementById("restorePageBtn").addEventListener("click", async () => {
  const resp = await chrome.runtime.sendMessage({ type: "page:restore" });
  setStatus(resp?.ok ? "Restore requested." : (resp?.error || "Restore failed"), false);
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "page:translate-result") {
    if (message.ok) {
      setStatus(`Translated ${message.count || 0} blocks.`, false);
    } else {
      setStatus(`${message.error || "Page translation failed"} (${message.count || 0} blocks done)`, false);
    }
  }

  if (message?.type === "page:restore-result") {
    setStatus(`Restored ${message.count || 0} blocks.`, false);
  }
});

serverUrlInput.addEventListener("change", saveSettings);
glossaryInput.addEventListener("change", saveSettings);
playIncomingAudioInput.addEventListener("change", saveSettings);

setStatus("Ready.");
