(function () {
  if (window.__meetingTranslatorPageLoaded) return;
  window.__meetingTranslatorPageLoaded = true;

  const state = {
    serverUrl: "http://127.0.0.1:8787",
    glossary: [],
    playIncomingAudio: false,
    streamId: null,
    active: false
  };

  const originalGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  let virtualMicContext = null;
  let virtualMicDestination = null;
  let virtualMicQueue = Promise.resolve();
  let localPlaybackQueue = Promise.resolve();

  function emit(type, payload = {}) {
    window.postMessage({
      source: "meeting-translator-page",
      type,
      ...payload
    }, "*");
  }

  function ensureVirtualMic() {
    if (!virtualMicContext) {
      virtualMicContext = new AudioContext({ latencyHint: "interactive" });
      virtualMicDestination = virtualMicContext.createMediaStreamDestination();
    }
    return virtualMicDestination.stream;
  }

  async function decodeAndPlay(base64, mimeType = "audio/mpeg") {
    const stream = ensureVirtualMic();
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const audioBuffer = await virtualMicContext.decodeAudioData(bytes.buffer.slice(0));
    const source = virtualMicContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(virtualMicDestination);
    source.start();
    return stream;
  }

  async function queuePlayback(base64, mimeType) {
    virtualMicQueue = virtualMicQueue.then(() => decodeAndPlay(base64, mimeType)).catch((error) => {
      emit("error", { error: error.message || String(error) });
    });
    return virtualMicQueue;
  }

  async function playLocalAudio(base64, mimeType = "audio/mpeg") {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.volume = 1;
    try {
      await audio.play();
    } finally {
      audio.onended = () => URL.revokeObjectURL(url);
      setTimeout(() => URL.revokeObjectURL(url), 15000);
    }
  }

  navigator.mediaDevices.getUserMedia = async function (constraints) {
    const wantsAudio = Boolean(constraints && constraints.audio);
    const wantsVideo = Boolean(constraints && constraints.video);
    if (!state.active || !wantsAudio) {
      return originalGetUserMedia(constraints);
    }
    const virtualStream = ensureVirtualMic();
    if (!wantsVideo) {
      return virtualStream;
    }
    const realVideo = await originalGetUserMedia({ video: constraints.video, audio: false });
    const mixed = new MediaStream();
    for (const track of realVideo.getVideoTracks()) mixed.addTrack(track);
    for (const track of virtualStream.getAudioTracks()) mixed.addTrack(track);
    return mixed;
  };

  async function translateChunk(direction, blob) {
    const arrayBuffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    const audioBase64 = btoa(binary);
    const resp = await fetch(`${state.serverUrl}/api/translate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        direction,
        audioBase64,
        mimeType: blob.type || "audio/webm",
        glossary: state.glossary,
        speak: direction === "en-zh" ? state.playIncomingAudio : true
      })
    });
    if (!resp.ok) {
      throw new Error(`Translation request failed: ${resp.status}`);
    }
    return resp.json();
  }

  async function startIncomingCapture() {
    if (!state.streamId) return;
    const stream = await originalGetUserMedia({
      audio: {
        mandatory: {
          chromeMediaSource: "tab",
          chromeMediaSourceId: state.streamId
        }
      },
      video: false
    });
    const audioContext = new AudioContext({ latencyHint: "interactive" });
    const source = audioContext.createMediaStreamSource(stream);
    source.connect(audioContext.destination);
    const recorder = new MediaRecorder(stream, { mimeType: "audio/webm;codecs=opus" });
    recorder.ondataavailable = async (event) => {
      if (!event.data || !event.data.size) return;
      try {
        const result = await translateChunk("en-zh", event.data);
        emit("incoming-update", result);
        if (result.audioBase64) {
          emit("incoming-audio", {
            audioBase64: result.audioBase64,
            mimeType: result.mimeType
          });
        }
      } catch (error) {
        emit("error", { error: error.message || String(error) });
      }
    };
    recorder.start(2500);
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.data?.source !== "meeting-translator-content") return;
    if (event.data.type === "translator:init") {
      state.serverUrl = event.data.config?.serverUrl || state.serverUrl;
      state.glossary = event.data.config?.glossary || [];
      state.playIncomingAudio = Boolean(event.data.config?.playIncomingAudio);
      state.streamId = event.data.streamId || state.streamId;
      state.active = true;
      emit("page-ready");
      startIncomingCapture().catch((error) => emit("error", { error: error.message || String(error) }));
    }
    if (event.data.type === "translator:stop") {
      state.active = false;
    }
    if (event.data.type === "translator:play-tts" && event.data.audioBase64) {
      queuePlayback(event.data.audioBase64, event.data.mimeType);
    }
    if (event.data.type === "translator:play-local" && event.data.audioBase64) {
      if (state.playIncomingAudio) {
        localPlaybackQueue = localPlaybackQueue.then(() =>
          playLocalAudio(event.data.audioBase64, event.data.mimeType)
        ).catch((error) => emit("error", { error: error.message || String(error) }));
      }
    }
  });

  emit("page-ready");
})();
