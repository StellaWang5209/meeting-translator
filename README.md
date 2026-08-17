# Meeting Translator Bridge

一个可本地运行的 Chrome 插件，用于线上视频会议里的中英双向翻译，重点优化 Web3 开发者会议术语。

- 你说中文：插件录制你的麦克风，转写成中文，再翻译成英文，并用英文 TTS 音频作为会议麦克风输入。
- 对方说英文：插件捕获当前会议标签页音频，转写成英文，再翻译成普通话中文，在页面右下角显示中文字幕。
- 可选：把对方英文翻译成中文后在本机播放普通话语音。
- 网页翻译：把当前网页可见正文逐段翻译成中文，并可一键恢复原文。
- API key 只在本机 Node 服务里使用，不写入 Chrome 插件。

## 当前可用范围

这个项目是本地可运行版本，适合 Google Meet、Zoom Web、Teams Web 等浏览器会议页测试。不同会议网站对麦克风权限和设备流获取时机处理不一样，因此建议先启动插件，再进入会议页面。

浏览器扩展无法像系统级虚拟声卡那样保证覆盖所有桌面会议软件。如果你要在桌面版 Zoom/Telegram/Discord 里使用，需要再配系统虚拟声卡方案。

## 环境要求

- Google Chrome 或 Chromium
- Node.js 20+
- OpenAI API key
- 麦克风权限

## 安装步骤

1. 克隆仓库：

   ```bash
   git clone https://github.com/StellaWang5209/meeting-translator.git
   cd meeting-translator
   ```

2. 设置 OpenAI API key：

   ```bash
   export OPENAI_API_KEY="你的 OpenAI API key"
   ```

   也可以写进你自己的 shell 配置文件里，例如 `~/.bashrc`。不要把 key 提交到 GitHub。

   如果你习惯用 `.env` 文件，可以复制模板：

   ```bash
   cp .env.example .env
   ```

   然后编辑 `.env`，把 `OPENAI_API_KEY` 换成你自己的 key。本地服务启动时会自动读取 `.env`。

3. 启动本地翻译桥接服务：

   ```bash
   npm start
   ```

   看到下面这行说明服务已启动：

   ```text
   Meeting translator bridge listening on http://127.0.0.1:8787
   ```

4. 安装 Chrome 插件：

   - 打开 `chrome://extensions/`
   - 打开右上角 `Developer mode`
   - 点击 `Load unpacked`
   - 选择本仓库目录，也就是 `meeting-translator`

5. 使用：

   - 打开你的线上会议网页
   - 点击 Chrome 工具栏里的 `Meeting Translator`
   - 确认 `Local bridge` 是 `http://127.0.0.1:8787`
   - 按需在 `Custom glossary` 里添加专业术语
   - 点击 `Start`
   - 如果会议页已经加入会议，建议刷新页面后重新进入，让会议网站重新读取插件提供的麦克风流

6. 翻译网页内容：

   - 打开任意网页
   - 点击 Chrome 工具栏里的 `Meeting Translator`
   - 点击 `Translate page`
   - 插件会把当前页面里的可见正文按文本块逐段翻译成中文
   - 点击 `Restore` 可以恢复本次翻译前的原文

## 自定义 Web3 术语

在插件弹窗里按一行一个词写：

```text
sequencer = sequencer
account abstraction = account abstraction
intent = intent
restaking = restaking
parachain = parachain
```

插件已经内置了一批常见 Web3 术语，包括：

```text
smart contract, wallet, non-custodial, on-chain, Layer 1, Layer 2,
rollup, zero-knowledge, EVM, RPC, validator, staking, restaking,
bridge, cross-chain, MEV, gas, nonce, account abstraction, ERC-20,
ERC-721, DEX, AMM, liquidity, slippage, finality, governance, DAO,
tokenomics, airdrop, vesting, treasury, subgraph, indexer
```

## 配置项

可以通过环境变量改默认模型：

```bash
MT_PORT=8787 \
MT_STT_MODEL=whisper-1 \
MT_TRANSLATE_MODEL=gpt-4o-mini \
MT_TTS_MODEL=tts-1 \
MT_TTS_VOICE=alloy \
npm start
```

## 故障排查

- `OPENAI_API_KEY is required.`：没有设置 API key。
- 插件启动失败：确认本地服务已启动，并且弹窗里的地址是 `http://127.0.0.1:8787`。
- 对方听不到英文：先点插件 `Start`，再进入或刷新会议页面，让网页重新请求麦克风。
- 没有中文字幕：确认当前激活标签页就是会议页，并允许 Chrome 捕获标签页音频。
- 网页没有被翻译：确认本地服务正在运行；Chrome 内置页面、扩展商店页面和部分安全限制很高的网站可能禁止内容脚本注入。
- 延迟较高：当前按约 2.5 秒音频片段处理，真实延迟还取决于网络和 OpenAI API 响应速度。

## 安全说明

- 不要提交 `.env` 或任何包含 API key 的文件。
- 本地服务只监听 `127.0.0.1`。
- 会议音频会发送到 OpenAI API 做转写、翻译和语音合成。

## 开发检查

```bash
node --check server.js
node --check background.js
node --check content.js
node --check page-bridge.js
node --check offscreen.js
node --check popup.js
```
