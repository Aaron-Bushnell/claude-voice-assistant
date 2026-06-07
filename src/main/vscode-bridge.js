/**
 * WebSocket client that connects to the companion VSCode extension.
 * Sends transcribed text to VSCode and receives responses back.
 */

const WebSocket = require('ws');

const DEFAULT_PORT = 51237;
const RECONNECT_BASE_DELAY = 500;    // ms
const RECONNECT_MAX_DELAY = 30000;   // ms
const MAX_RECONNECT_ATTEMPTS = 10;   // after this, stop trying

let ws = null;
let reconnectAttempts = 0;
let reconnectTimer = null;
let messageQueue = [];
let connectionStatus = 'disconnected'; // 'disconnected' | 'connecting' | 'connected' | 'error' | 'failed'

function connect(port = DEFAULT_PORT) {
  if (ws && ws.readyState === WebSocket.OPEN) return;

  if (reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
    console.warn('Max reconnect attempts reached. Giving up.');
    connectionStatus = 'failed';
    broadcastStatus();
    return;
  }

  connectionStatus = 'connecting';
  broadcastStatus();

  try {
    ws = new WebSocket(`ws://127.0.0.1:${port}`);

    ws.on('open', () => {
      console.log('Connected to VSCode extension');
      connectionStatus = 'connected';
      reconnectAttempts = 0;
      broadcastStatus();

      // Flush queued messages
      while (messageQueue.length > 0) {
        const msg = messageQueue.shift();
        ws.send(JSON.stringify(msg));
      }
    });

    ws.on('message', (data) => {
      try {
        const message = JSON.parse(data.toString());
        handleMessage(message);
      } catch (e) {
        console.error('Failed to parse VSCode message:', e.message);
      }
    });

    ws.on('close', () => {
      console.log('Disconnected from VSCode extension');
      connectionStatus = 'disconnected';
      broadcastStatus();
      scheduleReconnect(port);
    });

    ws.on('error', (err) => {
      console.error('WebSocket error:', err.message);
      connectionStatus = 'error';
      broadcastStatus();
      // ws.on('close') will fire next, triggering reconnect
    });
  } catch (err) {
    console.error('Failed to create WebSocket:', err.message);
    connectionStatus = 'error';
    broadcastStatus();
    scheduleReconnect(port);
  }
}

function scheduleReconnect(port) {
  if (reconnectTimer) clearTimeout(reconnectTimer);

  if (reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
    console.warn('Max reconnect attempts reached. Giving up.');
    connectionStatus = 'failed';
    broadcastStatus();
    return;
  }

  const delay = Math.min(
    RECONNECT_BASE_DELAY * Math.pow(2, reconnectAttempts),
    RECONNECT_MAX_DELAY
  );
  reconnectAttempts++;

  console.log(`Reconnecting in ${delay}ms (attempt ${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})`);

  reconnectTimer = setTimeout(() => {
    connect(port);
  }, delay);
}

function broadcastStatus() {
  try {
    const { BrowserWindow } = require('electron');
    const windows = BrowserWindow.getAllWindows();
    if (windows.length > 0) {
      windows[0].webContents.send('vscode:status-changed', {
        status: connectionStatus,
        reconnectAttempts,
        maxAttempts: MAX_RECONNECT_ATTEMPTS,
      });
    }
  } catch (e) {
    // Window may not exist yet
  }
}

function handleMessage(message) {
  // Validate message shape
  if (!message || typeof message !== 'object') return;

  const { type, text, error } = message;

  if (type === 'response') {
    // Forward Claude's response to renderer
    const { BrowserWindow } = require('electron');
    const windows = BrowserWindow.getAllWindows();
    if (windows.length > 0) {
      windows[0].webContents.send('claude:response', { text, error });
    }
  } else if (type === 'status') {
    console.log('VSCode status:', text);
  } else if (type === 'error') {
    console.error('VSCode error:', error);
  }
}

async function sendMessage(text) {
  // Validate input
  if (!text || typeof text !== 'string' || text.trim().length === 0) {
    return { sent: false, error: 'Empty message' };
  }

  const payload = {
    type: 'user-message',
    text: text.trim(),
    timestamp: Date.now(),
  };

  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
    return { sent: true };
  } else {
    // Queue message for when connection is established
    messageQueue.push(payload);
    // Try to connect if not already
    if (!ws || ws.readyState !== WebSocket.CONNECTING) {
      connect();
    }
    return { sent: false, queued: true, reason: 'VSCode not connected' };
  }
}

function getStatus() {
  return {
    status: connectionStatus,
    queuedMessages: messageQueue.length,
    reconnectAttempts,
    maxAttempts: MAX_RECONNECT_ATTEMPTS,
  };
}

function disconnect() {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  if (ws) {
    ws.close();
    ws = null;
  }
  reconnectAttempts = 0;
  connectionStatus = 'disconnected';
}

module.exports = {
  connect,
  disconnect,
  sendMessage,
  getStatus,
};
