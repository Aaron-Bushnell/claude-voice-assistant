const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // === Window controls ===
  toggleWindow: () => ipcRenderer.invoke('window:toggle'),
  collapseWindow: () => ipcRenderer.invoke('window:collapse'),
  expandWindow: () => ipcRenderer.invoke('window:expand'),
  moveWindow: (deltaX, deltaY) => ipcRenderer.invoke('window:move', deltaX, deltaY),
  hideWindow: () => ipcRenderer.invoke('window:hide'),

  // === Hotkey events (main → renderer) ===
  onRecordingStarted: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('hotkey:recording-started', handler);
    return () => ipcRenderer.removeListener('hotkey:recording-started', handler);
  },
  onRecordingStopped: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('hotkey:recording-stopped', handler);
    return () => ipcRenderer.removeListener('hotkey:recording-stopped', handler);
  },
  onRecordingCancelled: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('hotkey:recording-cancelled', handler);
    return () => ipcRenderer.removeListener('hotkey:recording-cancelled', handler);
  },
  onTranscribing: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('hotkey:transcribing', handler);
    return () => ipcRenderer.removeListener('hotkey:transcribing', handler);
  },
  onTranscriptionResult: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('hotkey:transcription-result', handler);
    return () => ipcRenderer.removeListener('hotkey:transcription-result', handler);
  },
  onVscodeResult: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('hotkey:vscode-result', handler);
    return () => ipcRenderer.removeListener('hotkey:vscode-result', handler);
  },
  onHotkeyError: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('hotkey:error', handler);
    return () => ipcRenderer.removeListener('hotkey:error', handler);
  },
  onAudioLevel: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('hotkey:audio-level', handler);
    return () => ipcRenderer.removeListener('hotkey:audio-level', handler);
  },
  getHotkeyStatus: () => ipcRenderer.invoke('hotkey:status'),
  setHotkeyCombo: (combo) => ipcRenderer.invoke('hotkey:set-combo', combo),

  // === Window state (main → renderer) ===
  onWindowStateChanged: (callback) => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('window:state-changed', handler);
    return () => ipcRenderer.removeListener('window:state-changed', handler);
  },

  // === Navigation (main → renderer) ===
  onNavigate: (callback) => {
    const handler = (_event, view) => callback(view);
    ipcRenderer.on('navigate', handler);
    return () => ipcRenderer.removeListener('navigate', handler);
  },

  // === VSCode connection status (main → renderer) ===
  onVscodeStatusChanged: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('vscode:status-changed', handler);
    return () => ipcRenderer.removeListener('vscode:status-changed', handler);
  },

  // === Recorder (manual control) ===
  startRecording: () => ipcRenderer.invoke('recorder:start'),
  stopRecording: () => ipcRenderer.invoke('recorder:stop'),
  cancelRecording: () => ipcRenderer.invoke('recorder:cancel'),
  getAudioDevices: () => ipcRenderer.invoke('recorder:devices'),

  // === STT ===
  transcribe: (wavPath) => ipcRenderer.invoke('stt:transcribe', wavPath),
  getModelStatus: () => ipcRenderer.invoke('stt:model-status'),
  downloadModel: () => ipcRenderer.invoke('stt:download-model'),

  // === VSCode Bridge ===
  getVscodeStatus: () => ipcRenderer.invoke('vscode:status'),
  sendToVscode: (text) => ipcRenderer.invoke('vscode:send', text),

  // === Claude Response (main → renderer) ===
  onClaudeResponse: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('claude:response', handler);
    return () => ipcRenderer.removeListener('claude:response', handler);
  },

  // === Auto-launch ===
  getAutoLaunchStatus: () => ipcRenderer.invoke('autolaunch:status'),
  setAutoLaunch: (enable) => ipcRenderer.invoke('autolaunch:set', enable),

  // === Settings (persistent) ===
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (key, value) => ipcRenderer.invoke('settings:set', key, value),

  // === Chat History (persistent) ===
  getChatHistory: () => ipcRenderer.invoke('chat:get-history'),
  addChatMessage: (message) => ipcRenderer.invoke('chat:add-message', message),
  clearChatHistory: () => ipcRenderer.invoke('chat:clear-history'),

  // === Markdown rendering (main process, for security) ===
  renderMarkdown: (text) => ipcRenderer.invoke('util:render-markdown', text),
});
