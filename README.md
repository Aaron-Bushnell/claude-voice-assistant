# Claude Voice Assistant

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Electron](https://img.shields.io/badge/Electron-28-blue.svg)](https://www.electronjs.org/)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Linux%20%7C%20macOS-lightgrey)]()

Global floating voice interface for Claude Code in VSCode. Hold **Ctrl+Shift+M** to speak, release to transcribe and send to Claude Code.

<p align="center">
  <em>Screenshot coming soon</em>
</p>

## Features

- 🎙️ **Push-to-Talk Voice Input** — Hold hotkey, speak, release — transcription appears for review
- 🟠 **Always-on-Top Floating Ball** — Draggable, stays on top of all windows
- 🔍 **Transcription Review** — Review, edit, or cancel before sending to Claude
- 🔌 **VSCode Integration** — Sends transcribed text directly to Claude Code in VSCode
- 🚀 **Auto-Start on Boot** — Optionally starts with Windows
- 📴 **Offline STT** — Uses whisper.cpp for local speech-to-text (no internet required)
- 🌐 **Online Fallback** — Falls back to Web Speech API when whisper model is unavailable
- 🟢 **Connection Status** — Visual indicator for VSCode connection
- 📊 **Audio Level Meter** — Real-time visual feedback during recording
- 💾 **Persistent Chat** — Chat history saved between sessions

## Prerequisites

- **Node.js** >= 18.x ([Download](https://nodejs.org/))
- **VSCode** with **Claude Code extension** installed
- **Python 3.x** and **Visual Studio Build Tools** (for native module compilation)
  - Install: `npm install -g windows-build-tools` (as Administrator)
  - Or: [Visual Studio Build Tools](https://visualstudio.microsoft.com/downloads/#build-tools-for-visual-studio-2022) with "Desktop development with C++" workload

## Quick Start

```bash
# 1. Clone and install
git clone https://github.com/YOUR_USER/claude-voice-assistant.git
cd claude-voice-assistant
npm install

# 2. (Optional) Download whisper model for offline STT
node scripts/download-whisper-model.js

# 3. Start the app
npm start
# Or use the batch file (Windows):
start.bat
```

## Setup VSCode Companion Extension

1. Copy the `vscode-extension/` folder to your VSCode extensions directory:
   ```
   %USERPROFILE%\.vscode\extensions\claude-voice-bridge\
   ```
   Or symlink it for development:
   ```bash
   # Windows (Admin)
   mklink /D %USERPROFILE%\.vscode\extensions\claude-voice-bridge vscode-extension
   # macOS / Linux
   ln -s $(pwd)/vscode-extension ~/.vscode/extensions/claude-voice-bridge
   ```

2. Restart VSCode — the extension auto-starts a WebSocket server on port 51237

3. Verify: You should see "Voice Bridge: Listening" in the VSCode status bar

## Usage

1. **Start the app**: `npm start` → Orange floating ball appears (top-right)
2. **Voice Input**:
   - Hold **Ctrl+Shift+M** → Ball pulses red (recording)
   - Speak your message — watch the audio level ring
   - Release → Transcription appears for review
   - Click **Send** ➤ or wait for auto-send countdown
   - Press **Escape** to cancel recording
3. **Text Input**: Click the ball → Chat dialog → type → Enter or Send button
4. **Drag**: Drag the ball or chat header to reposition
5. **Minimize**: Click — button in chat header or use system tray
6. **Settings**: Click ⚙️ in chat header — configure hotkey, recording mode, STT engine, etc.

### Recording Modes

- **Hold** (default): Hold hotkey to record, release to stop
- **Toggle**: Press hotkey to start, press again to stop — ideal for long dictation

### Customizable Hotkey

Settings → Hotkey Combo → choose from:
- `Ctrl+Shift+M` (default)
- `Ctrl+Shift+Space`
- `Alt+Shift+M`
- `Alt+Shift+Space`
- `Ctrl+Alt+M`
- `Ctrl+Shift+V`

## Project Structure

```
claude-voice-assistant/
├── package.json                  # Electron app config
├── start.bat                     # Windows startup script
├── README.md
├── CONTRIBUTING.md
├── CHANGELOG.md
├── LICENSE
├── src/
│   ├── main/                     # Electron main process
│   │   ├── index.js              # App entry + lifecycle
│   │   ├── window.js             # Floating window manager
│   │   ├── tray.js               # System tray icon
│   │   ├── autolaunch.js         # Boot startup registry
│   │   ├── hotkey.js             # Global hotkey handler
│   │   ├── vscode-bridge.js      # WebSocket client
│   │   ├── ipc-handlers.js       # IPC message routing
│   │   ├── store.js              # Persistent JSON store
│   │   └── logger.js             # electron-log config
│   ├── renderer/                 # UI (vanilla JS)
│   │   ├── index.html
│   │   ├── app.js                # State machine
│   │   ├── float-ball.js         # Floating ball component
│   │   ├── chat-dialog.js        # Chat panel component
│   │   ├── settings.js           # Settings panel
│   │   └── styles.css            # All styles + theming
│   ├── services/
│   │   ├── recorder.js           # Audio capture (naudiodon)
│   │   └── stt.js                # Speech-to-text (whisper.cpp)
│   └── preload.js                # contextBridge API
├── vscode-extension/             # Companion VSCode extension
│   ├── package.json
│   ├── extension.js              # WebSocket server + Claude bridge
│   └── .vscodeignore
├── scripts/
│   └── download-whisper-model.js # Model downloader
└── assets/                       # Icons
```

## Architecture

```
[Microphone] → uiohook-napi → Hotkey detected
     ↓
naudiodon → 16kHz mono PCM → WAV file
     ↓
whisper.cpp → transcribed text (or Web Speech API fallback)
     ↓
Transcription Review (UI) → User confirms/edits/cancels
     ↓
WebSocket → VSCode companion extension → Claude Code API
     ↓
Claude response → displayed in VSCode + Electron chat
```

## Cross-Platform Notes

| Feature | Windows | macOS | Linux |
|---------|---------|-------|-------|
| Global hotkey | ✅ uiohook-napi | ⚠️ Needs accessibility permission | ⚠️ May need xdotool |
| Audio capture | ✅ naudiodon | ⚠️ PortAudio required | ⚠️ PortAudio required |
| System tray | ✅ | ✅ | ✅ |
| Auto-launch | ✅ registry | ⚠️ LaunchAgent | ⚠️ autostart |
| whisper.cpp | ✅ .exe | ✅ binary | ✅ binary |

The app is primarily developed and tested on Windows. macOS and Linux support is experimental — contributions welcome!

## Troubleshooting

### "uiohook-napi not available"
- Run `npm install -g windows-build-tools` as Administrator
- Or install Visual Studio Build Tools with C++ workload
- Hotkey will be disabled; use mouse click + text input instead

### "Microphone not detected"
- Check Windows Settings > Privacy > Microphone
- Allow desktop apps to access the microphone
- Restart the app

### "VSCode not connected"
- Ensure VSCode is running with the companion extension installed
- Check the companion extension shows "Voice Bridge: Listening" in the status bar
- Verify port 51237 is not blocked by firewall
- Restart VSCode

### "Whisper model not found"
- Run: `node scripts/download-whisper-model.js`
- Or download manually from: https://huggingface.co/ggerganov/whisper.cpp
- Place `ggml-small.bin` in `bin/models/`
- The app will fall back to Web Speech API until the model is installed

## Build Installer

```bash
npm run build
```

Output: `release/Claude Voice Assistant Setup x.x.x.exe`

## Tech Stack

| Component | Technology |
|-----------|-----------|
| Desktop Shell | Electron 28 |
| Voice Hotkey | uiohook-napi |
| Audio Capture | @ecubus-pro/naudiodon (PortAudio) |
| Speech-to-Text | whisper.cpp + Web Speech API |
| VSCode Bridge | WebSocket (ws) |
| Markdown | marked + DOMPurify |
| Settings Store | JSON file (userData) |
| Auto-Start | auto-launch |
| Logging | electron-log |
| Packaging | electron-builder (NSIS) |

## License

MIT — see [LICENSE](LICENSE) for details.
