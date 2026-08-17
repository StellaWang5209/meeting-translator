import http from "node:http";
import fs from "node:fs";
import path from "node:path";

function loadEnvFile() {
  const envPath = path.join(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const rawValue = trimmed.slice(eq + 1).trim();
    const value = rawValue.replace(/^["']|["']$/g, "");
    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadEnvFile();

const PORT = Number(process.env.MT_PORT || 8787);
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const STT_MODEL = process.env.MT_STT_MODEL || "whisper-1";
const TRANSLATE_MODEL = process.env.MT_TRANSLATE_MODEL || "gpt-4o-mini";
const TTS_MODEL = process.env.MT_TTS_MODEL || "tts-1";
const TTS_VOICE = process.env.MT_TTS_VOICE || "alloy";

if (!OPENAI_API_KEY) {
  console.error("OPENAI_API_KEY is required.");
  process.exit(1);
}

function json(res, status, payload) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*"
  });
  res.end(JSON.stringify(payload));
}

function cors(res) {
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-headers", "content-type");
  res.setHeader("access-control-allow-methods", "POST, OPTIONS");
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}

function glossaryBlock(entries) {
  if (!entries?.length) return "No extra glossary.";
  return entries.map(([from, to]) => `${from} = ${to}`).join("\n");
}

function buildPrompt(direction, glossary, transcript) {
  const shared = [
    "You are a precise simultaneous interpreter for a Web3 meeting.",
    "Preserve tickers, addresses, hashes, protocol names, repo names, and code symbols.",
    "Prefer natural spoken language over literal wording.",
    "Use the glossary exactly when it applies."
  ].join(" ");

  const zhToEn = [
    shared,
    "Translate Mandarin Chinese into concise, fluent business English.",
    "Keep Web3 terminology natural for a technical meeting.",
    `Glossary:\n${glossaryBlock(glossary)}`,
    "Output only the translation text."
  ].join("\n");

  const enToZh = [
    shared,
    "Translate English into standard Mandarin Chinese.",
    "Keep Web3 terminology natural for a technical meeting.",
    `Glossary:\n${glossaryBlock(glossary)}`,
    "Output only the translation text."
  ].join("\n");

  return direction === "zh-en"
    ? { system: zhToEn, user: transcript }
    : { system: enToZh, user: transcript };
}

async function transcribe(buffer, mimeType = "audio/webm") {
  const form = new FormData();
  form.append("model", STT_MODEL);
  form.append("file", new Blob([buffer], { type: mimeType }), "chunk.webm");
  form.append("language", "zh");
  const resp = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
    body: form
  });
  if (!resp.ok) {
    throw new Error(`Transcription failed: ${resp.status} ${await resp.text()}`);
  }
  const data = await resp.json();
  return data.text || "";
}

async function translateText(direction, transcript, glossary) {
  const prompt = buildPrompt(direction, glossary, transcript);
  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENAI_API_KEY}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      model: TRANSLATE_MODEL,
      temperature: 0.1,
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user }
      ]
    })
  });
  if (!resp.ok) {
    throw new Error(`Translation failed: ${resp.status} ${await resp.text()}`);
  }
  const data = await resp.json();
  return data?.choices?.[0]?.message?.content?.trim() || "";
}

async function translateParagraphsToChinese(paragraphs, glossary) {
  const items = paragraphs
    .filter((item) => item && Number.isInteger(item.id) && typeof item.text === "string")
    .map((item) => ({
      id: item.id,
      text: item.text.slice(0, 4000)
    }));
  if (!items.length) return [];

  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENAI_API_KEY}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      model: TRANSLATE_MODEL,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: [
            "You translate visible web page content into standard Mandarin Chinese.",
            "Translate each item independently and preserve the original meaning, numbers, URLs, tickers, code symbols, contract addresses, hashes, product names, and Web3 terms.",
            "Do not add explanations.",
            "Return JSON only in this shape: {\"items\":[{\"id\":1,\"translation\":\"...\"}]}",
            `Glossary:\n${glossaryBlock(glossary)}`
          ].join("\n")
        },
        {
          role: "user",
          content: JSON.stringify({ items })
        }
      ]
    })
  });
  if (!resp.ok) {
    throw new Error(`Page translation failed: ${resp.status} ${await resp.text()}`);
  }
  const data = await resp.json();
  const content = data?.choices?.[0]?.message?.content || "{}";
  const parsed = JSON.parse(content);
  return Array.isArray(parsed.items) ? parsed.items : [];
}

async function synthesize(text) {
  const resp = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENAI_API_KEY}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      model: TTS_MODEL,
      voice: TTS_VOICE,
      input: text
    })
  });
  if (!resp.ok) {
    throw new Error(`Speech synthesis failed: ${resp.status} ${await resp.text()}`);
  }
  const arrayBuffer = await resp.arrayBuffer();
  return {
    mimeType: resp.headers.get("content-type") || "audio/mpeg",
    audioBase64: Buffer.from(arrayBuffer).toString("base64")
  };
}

async function handleTranslate(req, res) {
  try {
    const body = await readJson(req);
    const direction = body.direction === "en-zh" ? "en-zh" : "zh-en";
    const audioBase64 = body.audioBase64 || "";
    const mimeType = body.mimeType || "audio/webm";
    const glossary = Array.isArray(body.glossary) ? body.glossary : [];
    const speak = Boolean(body.speak);
    const audioBuffer = Buffer.from(audioBase64, "base64");
    const transcript = await transcribe(audioBuffer, mimeType);
    const translation = await translateText(direction, transcript, glossary);
    const payload = {
      transcript,
      translation
    };
    if (speak && translation) {
      Object.assign(payload, await synthesize(translation));
    }
    json(res, 200, payload);
  } catch (error) {
    json(res, 500, { error: error.message || String(error) });
  }
}

async function handleTranslatePage(req, res) {
  try {
    const body = await readJson(req);
    const glossary = Array.isArray(body.glossary) ? body.glossary : [];
    const paragraphs = Array.isArray(body.paragraphs) ? body.paragraphs : [];
    const items = await translateParagraphsToChinese(paragraphs, glossary);
    json(res, 200, { items });
  } catch (error) {
    json(res, 500, { error: error.message || String(error) });
  }
}

const server = http.createServer(async (req, res) => {
  cors(res);
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }
  if (req.method === "POST" && req.url === "/api/translate") {
    await handleTranslate(req, res);
    return;
  }
  if (req.method === "POST" && req.url === "/api/translate-page") {
    await handleTranslatePage(req, res);
    return;
  }
  if (req.method === "GET" && req.url === "/health") {
    json(res, 200, { ok: true });
    return;
  }
  res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
  res.end("Not found");
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Meeting translator bridge listening on http://127.0.0.1:${PORT}`);
});
