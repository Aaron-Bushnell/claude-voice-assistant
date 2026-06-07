# Contributing to Claude Voice Assistant

Thanks for your interest in contributing!

## Development Setup

```bash
# Clone the repo
git clone https://github.com/YOUR_USER/claude-voice-assistant.git
cd claude-voice-assistant

# Install dependencies
npm install

# (Optional) Download whisper model for offline STT
node scripts/download-whisper-model.js

# Start in dev mode
npm start
```

## Prerequisites

- **Node.js** >= 18.x
- **Python 3.x** and **Visual Studio Build Tools** (for native module compilation on Windows)
  - `npm install -g windows-build-tools` (as Administrator)
- **VSCode** with the companion extension installed (see README)

## Project Structure

```
src/
├── main/          # Electron main process
│   ├── index.js   # App entry + lifecycle
│   ├── window.js  # Floating window manager
│   ├── tray.js    # System tray icon
│   └── ...
├── renderer/      # Vanilla JS UI
│   ├── app.js     # State machine
│   ├── float-ball.js
│   ├── chat-dialog.js
│   ├── settings.js
│   └── styles.css
├── services/      # Audio & STT
│   ├── recorder.js
│   └── stt.js
└── preload.js     # contextBridge API
```

## Code Style

- Use 2-space indentation
- Use `console.log` / `console.error` for logging (electron-log hooks capture these)
- Keep IPC handlers in `ipc-handlers.js`
- Renderer scripts are vanilla JS — no build step required
- Match existing patterns when adding features

## Pull Request Process

1. Fork the repo and create a feature branch
2. Make your changes and test locally with `npm start`
3. Ensure the app launches, records, transcribes, and sends messages
4. Submit a PR with a clear description of changes

## Questions?

Open an issue on GitHub.
