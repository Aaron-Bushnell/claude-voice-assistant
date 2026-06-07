const { ipcMain } = require('electron');
const { toggleWindow, collapseWindow, expandWindow } = require('./window');
const { setAutoLaunch, isAutoLaunchEnabled } = require('./autolaunch');

let hotkeyModule = null;
let recorderModule = null;
let sttModule = null;
let vscodeBridgeModule = null;

let settingsStore = null;
let chatStore = null;

const DEFAULT_SETTINGS = {
  microphoneDevice: 'default',
  language: 'auto',
  sttEngine: 'whisper',
  hotkey: 'Ctrl+Shift+M',
  recordingMode: 'hold',          // 'hold' | 'toggle'
  port: 51237,
  autoSendDelay: 3,               // seconds before auto-sending (0 = manual only)
};
const MAX_CHAT_MESSAGES = 50;

function registerIpcHandlers(mainWindow, _settingsStore, _chatStore) {
  settingsStore = _settingsStore;
  chatStore = _chatStore;

  // Seed defaults if store is empty
  Object.entries(DEFAULT_SETTINGS).forEach(([key, value]) => {
    if (settingsStore.get(key) === undefined) {
      settingsStore.set(key, value);
    }
  });

  // === Window controls ===
  ipcMain.handle('window:toggle', () => {
    toggleWindow(mainWindow);
    return mainWindow._isExpanded;
  });

  ipcMain.handle('window:collapse', () => {
    collapseWindow(mainWindow);
  });

  ipcMain.handle('window:expand', () => {
    expandWindow(mainWindow);
  });

  ipcMain.handle('window:move', (_event, deltaX, deltaY) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const [x, y] = mainWindow.getPosition();
    mainWindow.setPosition(x + deltaX, y + deltaY);
  });

  ipcMain.handle('window:hide', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.hide();
    }
  });

  // === Hotkey ===
  ipcMain.handle('hotkey:status', () => {
    if (!hotkeyModule) {
      try {
        hotkeyModule = require('./hotkey');
      } catch (e) {
        return { available: false, recording: false, error: e.message };
      }
    }
    return {
      available: hotkeyModule.isAvailable(),
      recording: hotkeyModule.isRecording(),
    };
  });

  ipcMain.handle('hotkey:set-combo', async (_event, combo) => {
    try {
      const { updateHotkey } = require('./hotkey');
      const result = updateHotkey(combo, settingsStore);
      if (result) {
        settingsStore.set('hotkey', combo);
      }
      return { success: result };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // === Recording ===
  ipcMain.handle('recorder:start', async () => {
    if (!recorderModule) {
      recorderModule = require('../services/recorder');
    }
    try {
      // Pass callback for audio level data
      const onLevel = (level) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('hotkey:audio-level', { level });
        }
      };
      await recorderModule.startRecording(null, onLevel);
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('recorder:stop', async () => {
    if (!recorderModule) return { success: false, error: 'Recorder not initialized' };
    try {
      const wavPath = await recorderModule.stopRecording();
      return { success: true, filePath: wavPath };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('recorder:cancel', () => {
    if (!recorderModule) return { success: false, error: 'Recorder not initialized' };
    try {
      recorderModule.cancelRecording();
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('recorder:devices', async () => {
    if (!recorderModule) {
      recorderModule = require('../services/recorder');
    }
    try {
      const devices = recorderModule.getDevices();
      return { success: true, devices };
    } catch (e) {
      return { success: false, error: e.message, devices: [] };
    }
  });

  // === STT ===
  ipcMain.handle('stt:transcribe', async (_event, wavPath) => {
    if (!sttModule) {
      sttModule = require('../services/stt');
    }
    try {
      const text = await sttModule.transcribe(wavPath);
      return { success: true, text };
    } catch (e) {
      return { success: false, error: e.message, text: '' };
    }
  });

  ipcMain.handle('stt:model-status', async () => {
    if (!sttModule) {
      sttModule = require('../services/stt');
    }
    try {
      const status = await sttModule.getModelStatus();
      return { success: true, ...status };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('stt:download-model', async () => {
    if (!sttModule) {
      sttModule = require('../services/stt');
    }
    try {
      await sttModule.downloadModel();
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // === VSCode Bridge ===
  ipcMain.handle('vscode:status', () => {
    if (!vscodeBridgeModule) {
      vscodeBridgeModule = require('./vscode-bridge');
    }
    return vscodeBridgeModule.getStatus();
  });

  ipcMain.handle('vscode:send', async (_event, text) => {
    if (!vscodeBridgeModule) {
      vscodeBridgeModule = require('./vscode-bridge');
    }
    try {
      const result = await vscodeBridgeModule.sendMessage(text);
      return { success: true, ...result };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // === Auto-launch ===
  ipcMain.handle('autolaunch:status', async () => {
    const enabled = await isAutoLaunchEnabled();
    return { enabled };
  });

  ipcMain.handle('autolaunch:set', async (_event, enable) => {
    const result = await setAutoLaunch(enable);
    return { success: result };
  });

  // === Settings (persistent via Store) ===
  ipcMain.handle('settings:get', () => {
    return settingsStore.getAll();
  });

  ipcMain.handle('settings:set', (_event, key, value) => {
    settingsStore.set(key, value);
    return { success: true };
  });

  // === Chat History (persistent) ===
  ipcMain.handle('chat:get-history', () => {
    return chatStore.get('messages', []);
  });

  ipcMain.handle('chat:add-message', (_event, message) => {
    const messages = chatStore.get('messages', []);
    messages.push(message);
    // Keep only the last MAX_CHAT_MESSAGES
    if (messages.length > MAX_CHAT_MESSAGES) {
      messages.splice(0, messages.length - MAX_CHAT_MESSAGES);
    }
    chatStore.set('messages', messages);
    return { success: true };
  });

  ipcMain.handle('chat:clear-history', () => {
    chatStore.set('messages', []);
    return { success: true };
  });

  // === Markdown Rendering ===
  ipcMain.handle('util:render-markdown', async (_event, text) => {
    try {
      const { marked } = require('marked');
      const DOMPurify = require('dompurify');
      const raw = marked.parse(String(text));
      const clean = DOMPurify.sanitize(raw, {
        ALLOWED_TAGS: ['br', 'p', 'strong', 'em', 'code', 'pre', 'ul', 'ol', 'li', 'a', 'h1', 'h2', 'h3', 'h4', 'blockquote', 'hr', 'span'],
        ALLOWED_ATTR: ['href', 'target', 'rel'],
      });
      return { success: true, html: clean };
    } catch (e) {
      // Fall back to simple formatting
      return { success: false, error: e.message };
    }
  });

  // === Audio Level Forwarding (from recorder) ===
  ipcMain.on('recorder:audio-level', (_event, data) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('hotkey:audio-level', data);
    }
  });
}

module.exports = { registerIpcHandlers };
