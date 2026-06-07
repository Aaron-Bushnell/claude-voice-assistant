/**
 * Global hotkey handler using uiohook-napi.
 * Implements push-to-talk: configurable combo, hold or toggle mode.
 * Orchestrates: hotkey → recorder → STT → transcription review → VSCode bridge.
 */

let uiohookModule = null;
let hook = null;            // uIOhook event emitter instance
let isListening = false;
let isRecording = false;
let ctrlPressed = false;
let shiftPressed = false;
let altPressed = false;
let mainKeyPressed = false;

// Current hotkey configuration
let hotkeyModifiers = ['ctrl', 'shift'];
let hotkeyMainKey = 'm';
let recordingMode = 'hold';  // 'hold' | 'toggle'
let toggleActive = false;    // when in toggle mode, whether we're currently recording

// Lazy-loaded modules
let recorderModule = null;
let sttModule = null;

// Settings store reference
let settingsStore = null;

function isAvailable() {
  try {
    if (!uiohookModule) {
      uiohookModule = require('uiohook-napi');
      hook = uiohookModule.uIOhook;
    }
    return true;
  } catch (e) {
    console.warn('uiohook-napi not available:', e.message);
    return false;
  }
}

function startHotkey(store) {
  if (!isAvailable()) return false;
  if (isListening) return true;

  // Load hotkey config from store
  if (store) {
    settingsStore = store;
    const hotkeyStr = store.get('hotkey', 'Ctrl+Shift+M');
    parseHotkeyString(hotkeyStr);
    recordingMode = store.get('recordingMode', 'hold');
  }

  try {
    hook.on('keydown', onKeyDown);
    hook.on('keyup', onKeyUp);
    hook.start();
    isListening = true;
    console.log(`Global hotkey (${formatCombo()}) active — mode: ${recordingMode}`);
    return true;
  } catch (e) {
    console.error('Failed to start hotkey listener:', e.message);
    return false;
  }
}

function stopHotkey() {
  if (!isListening || !hook) return;

  try {
    hook.removeListener('keydown', onKeyDown);
    hook.removeListener('keyup', onKeyUp);
    hook.stop();
    isListening = false;
    isRecording = false;
    toggleActive = false;
    resetState();
  } catch (e) {
    console.error('Failed to stop hotkey:', e.message);
  }
}

function resetState() {
  ctrlPressed = false;
  shiftPressed = false;
  altPressed = false;
  mainKeyPressed = false;
}

/**
 * Parse a hotkey string like "Ctrl+Shift+M" into modifiers and main key.
 */
function parseHotkeyString(str) {
  const parts = str.split('+').map(p => p.trim().toLowerCase());
  hotkeyModifiers = [];
  hotkeyMainKey = 'm';

  parts.forEach(part => {
    if (part === 'ctrl') hotkeyModifiers.push('ctrl');
    else if (part === 'shift') hotkeyModifiers.push('shift');
    else if (part === 'alt') hotkeyModifiers.push('alt');
    else hotkeyMainKey = part;
  });
}

function formatCombo() {
  const mods = [...hotkeyModifiers].map(m => m.charAt(0).toUpperCase() + m.slice(1));
  mods.push(hotkeyMainKey.toUpperCase());
  return mods.join('+');
}

/**
 * Update hotkey combo at runtime. Returns true on success.
 */
function updateHotkey(comboStr, store) {
  try {
    parseHotkeyString(comboStr);
    if (store) {
      store.set('hotkey', comboStr);
      recordingMode = store.get('recordingMode', 'hold');
    }
    console.log(`Hotkey updated to: ${formatCombo()}`);
    return true;
  } catch (e) {
    console.error('Failed to update hotkey:', e.message);
    return false;
  }
}

function onKeyDown(event) {
  const keyInfo = mapKeyCode(event.keycode);

  // === Track modifier state ===
  if (keyInfo.type === 'ctrl') ctrlPressed = true;
  if (keyInfo.type === 'shift') shiftPressed = true;
  if (keyInfo.type === 'alt') altPressed = true;
  if (keyInfo.name === hotkeyMainKey) mainKeyPressed = true;

  // === Escape: cancel recording ===
  if (keyInfo.name === 'escape' && isRecording) {
    cancelRecording();
    return;
  }

  // === Check if all hotkey components are pressed ===
  if (areAllModifiersPressed() && mainKeyPressed) {
    if (recordingMode === 'toggle') {
      // Toggle mode: each press starts/stops
      if (!toggleActive) {
        beginRecording();
        toggleActive = true;
      } else {
        endRecording();
        toggleActive = false;
      }
    } else {
      // Hold mode: start on press
      if (!isRecording) {
        beginRecording();
      }
    }
  }
}

function onKeyUp(event) {
  const keyInfo = mapKeyCode(event.keycode);

  // Track released keys
  if (keyInfo.type === 'ctrl') ctrlPressed = false;
  if (keyInfo.type === 'shift') shiftPressed = false;
  if (keyInfo.type === 'alt') altPressed = false;
  if (keyInfo.name === hotkeyMainKey) mainKeyPressed = false;

  // In hold mode, stop recording when any hotkey key is released
  if (recordingMode === 'hold' && isRecording && !toggleActive) {
    const isHotkeyComponent =
      keyInfo.type === 'ctrl' || keyInfo.type === 'shift' || keyInfo.type === 'alt' ||
      keyInfo.name === hotkeyMainKey;

    if (isHotkeyComponent) {
      endRecording();
    }
  }
}

function areAllModifiersPressed() {
  const ctrlOk = hotkeyModifiers.includes('ctrl') ? ctrlPressed : true;
  const shiftOk = hotkeyModifiers.includes('shift') ? shiftPressed : true;
  const altOk = hotkeyModifiers.includes('alt') ? altPressed : true;
  return ctrlOk && shiftOk && altOk;
}

// === Recording pipeline ===

function beginRecording() {
  if (isRecording) return;

  // Lazy-load recorder
  if (!recorderModule) {
    try {
      recorderModule = require('../services/recorder');
    } catch (e) {
      console.error('Recorder module not available:', e.message);
      return;
    }
  }

  isRecording = true;
  console.log('Recording started');

  // Notify renderer
  notifyRenderer('hotkey:recording-started');

  // Get audio level callback
  const onLevel = (level) => {
    notifyRenderer('hotkey:audio-level', { level });
  };

  // Start audio capture
  recorderModule.startRecording(null, onLevel).catch((err) => {
    console.error('Failed to start recording:', err.message);
    isRecording = false;
    toggleActive = false;
    notifyRenderer('hotkey:recording-stopped');
    notifyRenderer('hotkey:error', { message: 'Microphone error: ' + err.message });
  });
}

async function endRecording() {
  if (!isRecording || !recorderModule) {
    isRecording = false;
    return;
  }

  isRecording = false;
  console.log('Recording stopped');

  // Notify renderer
  notifyRenderer('hotkey:recording-stopped');

  try {
    // 1. Stop recording and get WAV file
    const wavPath = await recorderModule.stopRecording();
    console.log('Audio saved:', wavPath);

    notifyRenderer('hotkey:transcribing', { status: 'transcribing' });

    // 2. Transcribe with whisper.cpp
    if (!sttModule) {
      sttModule = require('../services/stt');
    }

    let text = '';
    try {
      text = await sttModule.transcribe(wavPath);
    } catch (sttErr) {
      console.error('Whisper transcription failed:', sttErr.message);
      notifyRenderer('hotkey:transcription-result', {
        text: '',
        error: sttErr.message,
        needsFallback: true,
      });
      return;
    }

    if (!text || text.trim().length === 0) {
      notifyRenderer('hotkey:transcription-result', {
        text: '',
        error: 'No speech detected',
        needsFallback: true,
      });
      return;
    }

    console.log('Transcription:', text);

    // 3. Show transcription to user for review (Phase 2.1)
    // Renderer is responsible for showing review UI and sending to VSCode
    notifyRenderer('hotkey:transcription-result', { text });

  } catch (err) {
    console.error('Pipeline error:', err.message);
    notifyRenderer('hotkey:error', { message: err.message });
  }
}

function cancelRecording() {
  if (!isRecording) return;

  isRecording = false;
  toggleActive = false;
  console.log('Recording cancelled');

  if (recorderModule) {
    try {
      recorderModule.cancelRecording();
    } catch (e) { /* ignore */ }
  }

  notifyRenderer('hotkey:recording-cancelled');
}

// === Renderer communication ===

function notifyRenderer(channel, data = {}) {
  try {
    const { BrowserWindow } = require('electron');
    const windows = BrowserWindow.getAllWindows();
    if (windows.length > 0) {
      windows[0].webContents.send(channel, data);
    }
  } catch (e) {
    // Window may not exist yet
  }
}

function isRecordingStatus() {
  return isRecording;
}

/**
 * Map uiohook key codes to {type, name} objects.
 */
function mapKeyCode(keycode) {
  // If the module is loaded, use its key constants
  if (uiohookModule && uiohookModule.UiohookKey) {
    const K = uiohookModule.UiohookKey;

    // Modifier keys
    if (keycode === K.LeftCtrl || keycode === K.RightCtrl) return { type: 'ctrl', name: 'ctrl' };
    if (keycode === K.LeftShift || keycode === K.RightShift) return { type: 'shift', name: 'shift' };
    if (keycode === K.LeftAlt || keycode === K.RightAlt) return { type: 'alt', name: 'alt' };
    if (keycode === K.LeftMeta || keycode === K.RightMeta) return { type: 'meta', name: 'meta' };
    if (keycode === K.Escape) return { type: 'key', name: 'escape' };
    if (keycode === K.Space) return { type: 'key', name: 'space' };

    // Letter keys
    for (let charCode = 65; charCode <= 90; charCode++) {
      if (keycode === K[String.fromCharCode(charCode)]) {
        return { type: 'key', name: String.fromCharCode(charCode).toLowerCase() };
      }
    }

    // F-keys
    for (let i = 1; i <= 12; i++) {
      if (keycode === K[`F${i}`]) return { type: 'key', name: `f${i}` };
    }
  }

  // Fallback: use numeric key codes
  const keyMap = {
    29: { type: 'ctrl', name: 'ctrl' },
    3613: { type: 'ctrl', name: 'ctrl' },
    42: { type: 'shift', name: 'shift' },
    54: { type: 'shift', name: 'shift' },
    56: { type: 'alt', name: 'alt' },
    3640: { type: 'alt', name: 'alt' },
    1: { type: 'key', name: 'escape' },
    57: { type: 'key', name: 'space' },
  };

  if (keyMap[keycode]) return keyMap[keycode];

  // ASCII range → character
  if (keycode >= 0 && keycode <= 255) {
    return { type: 'key', name: String.fromCharCode(keycode).toLowerCase() };
  }

  return { type: 'key', name: 'unknown:' + keycode };
}

module.exports = {
  startHotkey,
  stopHotkey,
  isAvailable,
  isRecording: isRecordingStatus,
  updateHotkey,
};
