# Meeting Translator Bridge

Meeting Translator Bridge is a local Chrome extension and Node.js bridge service for Chinese-English meeting translation, Web3 terminology translation, and paragraph-by-paragraph web page translation.

项目目标是帮助中文母语的 Web3 开发者参加英文线上会议：你可以用中文表达，插件将内容翻译并合成为英文语音；对方的英文发言会被翻译成中文；普通网页内容也可以逐段翻译成中文。

## Features

- **Chinese to English meeting speech**: captures local microphone audio, transcribes Mandarin Chinese, translates it into English, and generates English speech for the meeting page.
- **English to Chinese meeting subtitles**: captures the active meeting tab audio, translates English speech into Mandarin Chinese, and shows subtitles in an on-page overlay.
- **Optional Chinese playback**: plays the translated Chinese audio locally for incoming English speech.
- **Web page paragraph translation**: translates visible text blocks on the current web page into Chinese, paragraph by paragraph.
- **Restore original page text**: restores text changed by the current page translation session.
- **Web3 glossary support**: includes common Web3 terms and supports custom glossary entries.
- **Local API key handling**: keeps the OpenAI API key inside the local Node.js service, not inside the Chrome extension.

## Architecture

```text
Chrome extension
  popup.html / popup.js       User controls
  background.js               Extension message routing
  content.js                  Page overlay and web page translation
  page-bridge.js              Meeting page microphone/audio bridge
  offscreen.js                Microphone capture for outgoing speech

Local Node.js bridge
  server.js                   OpenAI API calls for STT, translation, TTS, page translation
```

The Chrome extension communicates only with the local bridge service at `http://127.0.0.1:8787` by default. The bridge service calls OpenAI APIs for transcription, translation, and speech synthesis.

## Requirements

- Google Chrome or Chromium
- Node.js 20 or later
- OpenAI API key
- Microphone permission in Chrome
- A browser-based meeting page for meeting translation, such as Google Meet, Zoom Web, or Teams Web

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/StellaWang5209/meeting-translator.git
cd meeting-translator
```

### 2. Configure the OpenAI API key

Option A: export the key in your shell:

```bash
export OPENAI_API_KEY="your_openai_api_key_here"
```

Option B: use a local `.env` file:

```bash
cp .env.example .env
```

Then edit `.env`:

```text
OPENAI_API_KEY=your_openai_api_key_here
```

Do not commit `.env` or any real API key to GitHub.

### 3. Start the local bridge

```bash
npm start
```

Expected output:

```text
Meeting translator bridge listening on http://127.0.0.1:8787
```

### 4. Load the Chrome extension

1. Open `chrome://extensions/`.
2. Enable `Developer mode`.
3. Click `Load unpacked`.
4. Select the `meeting-translator` repository folder.

## Usage

### Meeting translation

1. Start the local bridge with `npm start`.
2. Open your meeting page in Chrome.
3. Click the `Meeting Translator` extension icon.
4. Confirm that `Local bridge` is `http://127.0.0.1:8787`.
5. Add custom Web3 terms in `Custom glossary` if needed.
6. Click `Start`.
7. If you already joined the meeting before starting the extension, refresh or re-enter the meeting so the page can request the translated microphone stream.

### Web page translation

1. Open any normal web page.
2. Click the `Meeting Translator` extension icon.
3. Click `Translate page`.
4. The extension translates visible page text blocks into Chinese.
5. Click `Restore` to restore the original text changed by this translation session.

Chrome internal pages, the Chrome Web Store, and pages with strict extension restrictions may block content script injection.

## Glossary

Custom glossary entries use one entry per line:

```text
source term = preferred translation
sequencer = sequencer
account abstraction = account abstraction
intent = intent
restaking = restaking
parachain = parachain
```

Built-in Web3 terms include:

```text
Web3, blockchain, smart contract, wallet, custody, non-custodial,
on-chain, off-chain, Layer 1, Layer 2, rollup, zero-knowledge,
EVM, RPC, node, validator, staking, restaking, bridge, cross-chain,
MEV, gas, nonce, signer, seed phrase, account abstraction,
ERC-20, ERC-721, ERC-1155, DEX, AMM, LP, liquidity, slippage,
finality, settlement, governance, DAO, tokenomics, airdrop,
vesting, cliff, treasury, subgraph, indexer, signature, proof,
privacy, composability
```

## Configuration

The local bridge supports these environment variables:

| Variable | Default | Description |
| --- | --- | --- |
| `OPENAI_API_KEY` | Required | OpenAI API key used by the local bridge |
| `MT_PORT` | `8787` | Local bridge port |
| `MT_STT_MODEL` | `whisper-1` | Speech-to-text model |
| `MT_TRANSLATE_MODEL` | `gpt-4o-mini` | Text translation model |
| `MT_TTS_MODEL` | `tts-1` | Text-to-speech model |
| `MT_TTS_VOICE` | `alloy` | TTS voice |

Example:

```bash
MT_PORT=8787 \
MT_STT_MODEL=whisper-1 \
MT_TRANSLATE_MODEL=gpt-4o-mini \
MT_TTS_MODEL=tts-1 \
MT_TTS_VOICE=alloy \
npm start
```

## Limitations

- This is a browser extension, not a system-level virtual audio driver.
- Browser meeting pages differ in how and when they request microphone streams. Start the extension before joining a meeting for the best result.
- Desktop meeting apps such as desktop Zoom, Discord, Telegram, or native Teams are outside the extension's direct control. Use a system virtual audio device if you need desktop-app support.
- Live translation latency depends on audio chunk duration, network quality, and API response time.
- Web page translation changes visible text nodes in the current page. Complex pages may update or replace content dynamically after translation.

## Security and Privacy

- The OpenAI API key is read by the local Node.js bridge only.
- The Chrome extension does not store the API key.
- The local bridge listens on `127.0.0.1` by default.
- Meeting audio and page text sent for translation are processed by OpenAI APIs.
- `.env` is ignored by Git. Use `.env.example` as a template only.

## Troubleshooting

| Problem | Suggested fix |
| --- | --- |
| `OPENAI_API_KEY is required.` | Set `OPENAI_API_KEY` with `export` or create `.env` from `.env.example`. |
| Extension cannot connect | Confirm `npm start` is running and the popup uses `http://127.0.0.1:8787`. |
| Other participants cannot hear English audio | Start the extension before joining, or refresh and rejoin the meeting page. |
| No incoming Chinese subtitles | Make sure the active tab is the meeting tab and Chrome allows tab audio capture. |
| Page translation does not run | Some restricted pages block content scripts; test on a normal web page. |
| Translation quality is poor for domain terms | Add terms to `Custom glossary` in `source = translation` format. |

## Development Checks

Run syntax checks:

```bash
node --check server.js
node --check background.js
node --check content.js
node --check page-bridge.js
node --check offscreen.js
node --check popup.js
```

Check repository status:

```bash
git status --short --branch
```

## Repository

```text
https://github.com/StellaWang5209/meeting-translator
```
