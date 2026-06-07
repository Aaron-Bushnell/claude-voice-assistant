// Logger must be loaded FIRST so console hooks work for all subsequent modules
require('./logger');

const { app, BrowserWindow } = require('electron');
const path = require('path');
const { Store } = require('./store');

console.log('Claude Voice Assistant starting...');

const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  let floatingWindow = null;
  let tray = null;
  let hotkeyStarted = false;

  // Initialize persistent stores
  const settingsStore = new Store('settings');
  const chatStore = new Store('chat-history');

  app.on('second-instance', () => {
    if (floatingWindow) {
      if (floatingWindow.isMinimized()) floatingWindow.restore();
      floatingWindow.show();
      floatingWindow.focus();
    }
  });

  app.whenReady().then(() => {
    console.log('App ready');

    // 1. Create floating window
    try {
      const { createFloatingWindow } = require('./window');
      floatingWindow = createFloatingWindow();
      console.log('Floating window created');
    } catch (e) {
      console.error('Failed to create window:', e.message);
    }

    // 2. Create system tray
    try {
      const { createTray } = require('./tray');
      tray = createTray(floatingWindow);
      console.log('System tray created');
    } catch (e) {
      console.error('Failed to create tray:', e.message);
    }

    // 3. Initialize auto-launch
    try {
      const { initAutoLaunch } = require('./autolaunch');
      initAutoLaunch();
      console.log('Auto-launch initialized');
    } catch (e) {
      console.error('Failed to init auto-launch:', e.message);
    }

    // 4. Start global hotkey listener (push-to-talk)
    try {
      const { startHotkey, isAvailable } = require('./hotkey');
      if (isAvailable()) {
        startHotkey(settingsStore);
        hotkeyStarted = true;
        console.log('Global hotkey registered');
      } else {
        console.warn('uiohook-napi not available — hotkey disabled');
      }
    } catch (e) {
      console.error('Failed to register hotkey:', e.message);
    }

    // 5. Register IPC handlers
    try {
      const { registerIpcHandlers } = require('./ipc-handlers');
      registerIpcHandlers(floatingWindow, settingsStore, chatStore);
      console.log('IPC handlers registered');
    } catch (e) {
      console.error('Failed to register IPC:', e.message);
    }

    // 6. Connect to VSCode extension bridge
    try {
      const { connect } = require('./vscode-bridge');
      connect();
      console.log('VSCode WebSocket bridge connecting...');
    } catch (e) {
      console.error('Failed to init VSCode bridge:', e.message);
    }

    // 7. Clean up old temp recordings
    try {
      const { cleanOldRecordings } = require('../services/recorder');
      cleanOldRecordings();
    } catch (e) {
      // Non-critical
    }
  });

  app.on('window-all-closed', () => {
    // Windows: don't quit, app lives in tray
  });

  app.on('activate', () => {
    if (floatingWindow) {
      floatingWindow.show();
    }
  });

  app.on('before-quit', () => {
    console.log('Shutting down...');

    if (hotkeyStarted) {
      try {
        const { stopHotkey } = require('./hotkey');
        stopHotkey();
      } catch (e) { /* ignore */ }
    }

    if (tray) {
      tray.destroy();
      tray = null;
    }

    try {
      const { disconnect } = require('./vscode-bridge');
      disconnect();
    } catch (e) { /* ignore */ }
  });
}
