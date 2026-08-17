const DEFAULT_SERVER_URL = "http://127.0.0.1:8787";

let pendingStart = null;
let currentTabId = null;
let offscreenReady = false;
let offscreenInitPending = null;

async function ensureOffscreen() {
  const existing = await chrome.runtime.getContexts({
    contextTypes: ["OFFSCREEN_DOCUMENT"],
    documentUrls: [chrome.runtime.getURL("offscreen.html")]
  });
  if (existing.length) return;
  await chrome.offscreen.createDocument({
    url: "offscreen.html",
    reasons: ["USER_MEDIA"],
    justification: "Capture microphone audio for live Chinese-English translation."
  });
}

async function injectContent(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["content.js"]
  });
}

async function startSession(tabId, config) {
  currentTabId = tabId;
  pendingStart = { tabId, config };
  await ensureOffscreen();
  await injectContent(tabId);
  const streamId = await chrome.tabCapture.getMediaStreamId({ consumerTabId: tabId });
  pendingStart.streamId = streamId;
  offscreenInitPending = config;
  chrome.tabs.sendMessage(tabId, {
    type: "translator:init",
    config: {
      serverUrl: config.serverUrl || DEFAULT_SERVER_URL,
      glossary: config.glossary || [],
      playIncomingAudio: Boolean(config.playIncomingAudio)
    },
    streamId
  }).catch(() => {});
  if (offscreenReady) {
    chrome.runtime.sendMessage({ type: "translator:offscreen-init", config }).catch(() => {});
  }
}

async function stopSession() {
  if (currentTabId) {
    chrome.tabs.sendMessage(currentTabId, { type: "translator:stop" }).catch(() => {});
  }
  pendingStart = null;
  currentTabId = null;
  offscreenReady = false;
  chrome.runtime.sendMessage({ type: "translator:offscreen-stop" }).catch(() => {});
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "translator:start") {
    chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      if (!tab?.id) {
        sendResponse({ ok: false, error: "No active tab found." });
        return;
      }
      startSession(tab.id, message.config || {}).then(() => {
        sendResponse({ ok: true });
      }).catch((error) => {
        sendResponse({ ok: false, error: error.message || String(error) });
      });
    });
    return true;
  }

  if (message?.type === "page:translate") {
    chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      if (!tab?.id) {
        sendResponse({ ok: false, error: "No active tab found." });
        return;
      }
      injectContent(tab.id).then(() => {
        chrome.tabs.sendMessage(tab.id, {
          type: "page:translate",
          config: {
            serverUrl: message.config?.serverUrl || DEFAULT_SERVER_URL,
            glossary: message.config?.glossary || []
          }
        }).then(() => sendResponse({ ok: true })).catch((error) => {
          sendResponse({ ok: false, error: error.message || String(error) });
        });
      }).catch((error) => {
        sendResponse({ ok: false, error: error.message || String(error) });
      });
    });
    return true;
  }

  if (message?.type === "page:restore") {
    chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      if (!tab?.id) {
        sendResponse({ ok: false, error: "No active tab found." });
        return;
      }
      chrome.tabs.sendMessage(tab.id, { type: "page:restore" }).then(() => {
        sendResponse({ ok: true });
      }).catch((error) => {
        sendResponse({ ok: false, error: error.message || String(error) });
      });
    });
    return true;
  }

  if (message?.type === "translator:stop") {
    stopSession().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message?.type === "translator:content-ready" && pendingStart?.tabId === sender.tab?.id) {
    chrome.tabs.sendMessage(pendingStart.tabId, {
      type: "translator:init",
      config: {
        serverUrl: pendingStart.config.serverUrl || DEFAULT_SERVER_URL,
        glossary: pendingStart.config.glossary || [],
        playIncomingAudio: Boolean(pendingStart.config.playIncomingAudio)
      },
      streamId: pendingStart.streamId
    }).catch(() => {});
  }

  if (message?.type === "translator:offscreen-ready") {
    offscreenReady = true;
    if (pendingStart?.config) {
      if (offscreenInitPending) {
        chrome.runtime.sendMessage({
          type: "translator:offscreen-init",
          config: offscreenInitPending
        }).catch(() => {});
        offscreenInitPending = null;
      }
      chrome.runtime.sendMessage({
        type: "translator:offscreen-config",
        config: pendingStart.config
      }).catch(() => {});
    }
  }

  if (message?.type === "translator:incoming-update" && currentTabId) {
    chrome.tabs.sendMessage(currentTabId, message).catch(() => {});
  }

  if (message?.type === "translator:incoming-audio" && currentTabId) {
    chrome.tabs.sendMessage(currentTabId, message).catch(() => {});
  }

  if (message?.type === "translator:outgoing-update" && currentTabId) {
    chrome.tabs.sendMessage(currentTabId, message).catch(() => {});
  }

  if (message?.type === "translator:outgoing-tts" && currentTabId) {
    chrome.tabs.sendMessage(currentTabId, message).catch(() => {});
  }

  if (message?.type === "translator:error" && currentTabId) {
    chrome.tabs.sendMessage(currentTabId, message).catch(() => {});
  }

  sendResponse({ ok: true });
});
