(function () {
  if (window.__meetingTranslatorContentLoaded) return;
  window.__meetingTranslatorContentLoaded = true;

  const state = {
    active: false,
    config: null,
    status: "Idle"
  };

  const style = document.createElement("style");
  style.textContent = `
    #mt-root {
      position: fixed;
      right: 16px;
      bottom: 16px;
      z-index: 2147483647;
      width: min(360px, calc(100vw - 32px));
      color: #e5eef6;
      font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      pointer-events: none;
    }
    #mt-panel {
      background: rgba(13, 19, 26, 0.88);
      border: 1px solid rgba(148, 163, 184, 0.24);
      border-radius: 8px;
      padding: 12px;
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.28);
      backdrop-filter: blur(12px);
    }
    #mt-head {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      align-items: center;
      font-size: 12px;
      letter-spacing: 0;
      color: #a8c0d4;
      margin-bottom: 8px;
    }
    #mt-badge {
      padding: 4px 8px;
      border-radius: 999px;
      background: rgba(34, 197, 94, 0.18);
      color: #a7f3d0;
      font-weight: 600;
    }
    .mt-block {
      margin-top: 10px;
    }
    .mt-label {
      font-size: 11px;
      color: #87a2b6;
      margin-bottom: 4px;
      text-transform: uppercase;
    }
    .mt-text {
      font-size: 14px;
      line-height: 1.45;
      white-space: pre-wrap;
      word-break: break-word;
      color: #f3f7fa;
    }
    .mt-muted {
      color: #9fb2c3;
    }
  `;
  document.documentElement.appendChild(style);

  const root = document.createElement("div");
  root.id = "mt-root";
  root.innerHTML = `
    <div id="mt-panel">
      <div id="mt-head">
        <div>Meeting Translator</div>
        <div id="mt-badge">Idle</div>
      </div>
      <div class="mt-block">
        <div class="mt-label">Incoming English to Chinese</div>
        <div id="mt-incoming" class="mt-text mt-muted">Waiting for audio</div>
      </div>
      <div class="mt-block">
        <div class="mt-label">Outgoing Chinese to English</div>
        <div id="mt-outgoing" class="mt-text mt-muted">Waiting for audio</div>
      </div>
    </div>
  `;
  document.documentElement.appendChild(root);

  const incomingEl = root.querySelector("#mt-incoming");
  const outgoingEl = root.querySelector("#mt-outgoing");
  const badgeEl = root.querySelector("#mt-badge");

  function setStatus(text, active = false) {
    state.status = text;
    state.active = active;
    badgeEl.textContent = text;
    badgeEl.style.background = active ? "rgba(34, 197, 94, 0.18)" : "rgba(148, 163, 184, 0.18)";
    badgeEl.style.color = active ? "#a7f3d0" : "#cbd5e1";
  }

  function injectPageBridge() {
    if (document.getElementById("mt-page-bridge")) return;
    const script = document.createElement("script");
    script.id = "mt-page-bridge";
    script.src = chrome.runtime.getURL("page-bridge.js");
    script.onload = () => script.remove();
    (document.head || document.documentElement).appendChild(script);
  }

  injectPageBridge();

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "translator:init") {
      state.config = message.config;
      setStatus("Live", true);
      window.postMessage({
        source: "meeting-translator-content",
        type: "translator:init",
        config: message.config,
        streamId: message.streamId
      }, "*");
    }

    if (message?.type === "translator:stop") {
      setStatus("Stopped", false);
      incomingEl.textContent = "Stopped";
      outgoingEl.textContent = "Stopped";
      window.postMessage({
        source: "meeting-translator-content",
        type: "translator:stop"
      }, "*");
    }

    if (message?.type === "translator:incoming-update") {
      incomingEl.textContent = message.translation || message.transcript || "No translation";
      incomingEl.classList.remove("mt-muted");
    }

    if (message?.type === "translator:incoming-audio" && message.audioBase64) {
      window.postMessage({
        source: "meeting-translator-content",
        type: "translator:play-local",
        audioBase64: message.audioBase64,
        mimeType: message.mimeType
      }, "*");
    }

    if (message?.type === "translator:outgoing-update") {
      outgoingEl.textContent = message.translation || message.transcript || "No translation";
      outgoingEl.classList.remove("mt-muted");
    }

    if (message?.type === "translator:outgoing-tts" && message.audioBase64) {
      window.postMessage({
        source: "meeting-translator-content",
        type: "translator:play-tts",
        audioBase64: message.audioBase64,
        mimeType: message.mimeType
      }, "*");
    }
  });

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.data?.source !== "meeting-translator-page") return;
    if (event.data.type === "page-ready") {
      chrome.runtime.sendMessage({ type: "translator:content-ready" }).catch(() => {});
      if (state.config) {
        window.postMessage({
          source: "meeting-translator-content",
          type: "translator:init",
          config: state.config
        }, "*");
      }
    }

    if (event.data.type === "incoming-update") {
      chrome.runtime.sendMessage({
        type: "translator:incoming-update",
        transcript: event.data.transcript,
        translation: event.data.translation
      }).catch(() => {});
    }

    if (event.data.type === "incoming-audio") {
      chrome.runtime.sendMessage({
        type: "translator:incoming-audio",
        audioBase64: event.data.audioBase64,
        mimeType: event.data.mimeType
      }).catch(() => {});
    }

    if (event.data.type === "error") {
      chrome.runtime.sendMessage({
        type: "translator:error",
        error: event.data.error
      }).catch(() => {});
    }
  });

  chrome.runtime.sendMessage({ type: "translator:content-ready" }).catch(() => {});
})();
