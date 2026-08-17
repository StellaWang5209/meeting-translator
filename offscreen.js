const state = {
  active: false,
  serverUrl: "http://127.0.0.1:8787",
  glossary: [],
  recorder: null,
  stream: null,
  queue: Promise.resolve()
};

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function emit(message) {
  chrome.runtime.sendMessage(message).catch(() => {});
}

async function sendChunk(blob) {
  const buffer = await blob.arrayBuffer();
  const audioBase64 = toBase64(buffer);
  const response = await fetch(`${state.serverUrl}/api/translate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      direction: "zh-en",
      audioBase64,
      mimeType: blob.type || "audio/webm",
      glossary: state.glossary,
      speak: true
    })
  });
  if (!response.ok) {
    throw new Error(`Translation request failed: ${response.status}`);
  }
  const data = await response.json();
  emit({
    type: "translator:outgoing-update",
    transcript: data.transcript,
    translation: data.translation
  });
  if (data.audioBase64) {
    emit({
      type: "translator:outgoing-tts",
      audioBase64: data.audioBase64,
      mimeType: data.mimeType || "audio/mpeg"
    });
  }
}

async function startMicCapture() {
  if (state.stream) return;
  state.stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true
    },
    video: false
  });
  state.recorder = new MediaRecorder(state.stream, { mimeType: "audio/webm;codecs=opus" });
  state.recorder.ondataavailable = (event) => {
    if (!event.data || !event.data.size) return;
    state.queue = state.queue.then(() => sendChunk(event.data)).catch((error) => {
      emit({ type: "translator:error", error: error.message || String(error) });
    });
  };
  state.recorder.start(2500);
}

function stopMicCapture() {
  if (state.recorder && state.recorder.state !== "inactive") {
    state.recorder.stop();
  }
  if (state.stream) {
    for (const track of state.stream.getTracks()) track.stop();
  }
  state.stream = null;
  state.recorder = null;
}

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "translator:offscreen-init") {
    state.serverUrl = message.config?.serverUrl || state.serverUrl;
    state.glossary = message.config?.glossary || [];
    state.active = true;
    startMicCapture().catch((error) => emit({ type: "translator:error", error: error.message || String(error) }));
  }
  if (message?.type === "translator:offscreen-stop") {
    state.active = false;
    stopMicCapture();
  }
  if (message?.type === "translator:offscreen-config") {
    state.serverUrl = message.config?.serverUrl || state.serverUrl;
    state.glossary = message.config?.glossary || [];
  }
});

emit({ type: "translator:offscreen-ready" });
