/**
 * Claude Voice Bridge — VSCode Companion Extension
 *
 * Runs a WebSocket server inside VSCode that the Electron desktop app
 * connects to. Receives transcribed voice text and forwards it to
 * Claude Code inside VSCode.
 */

const vscode = require('vscode');
const WebSocket = require('ws');

const DEFAULT_PORT = 51237;
let wss = null;
let statusBarItem = null;

/**
 * Activate: called when VSCode starts.
 */
function activate(context) {
  console.log('Claude Voice Bridge: Activating...');

  // Create status bar item to show bridge state
  statusBarItem = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    100
  );
  statusBarItem.text = '$(mic) Voice Bridge';
  statusBarItem.tooltip = 'Claude Voice Bridge — disconnected';
  statusBarItem.command = 'claude-voice-bridge.toggle';
  context.subscriptions.push(statusBarItem);
  statusBarItem.show();

  // Start WebSocket server
  startServer();

  // Register commands
  context.subscriptions.push(
    vscode.commands.registerCommand('claude-voice-bridge.start', () => startServer())
  );
  context.subscriptions.push(
    vscode.commands.registerCommand('claude-voice-bridge.stop', () => stopServer())
  );
  context.subscriptions.push(
    vscode.commands.registerCommand('claude-voice-bridge.toggle', () => {
      if (wss) { stopServer(); } else { startServer(); }
    })
  );
}

function startServer() {
  if (wss) {
    console.log('Claude Voice Bridge: Server already running');
    return;
  }

  try {
    wss = new WebSocket.Server({ host: '127.0.0.1', port: DEFAULT_PORT });

    wss.on('listening', () => {
      console.log(`Claude Voice Bridge: Listening on ws://127.0.0.1:${DEFAULT_PORT}`);
      updateStatus('connected');
    });

    wss.on('connection', (ws) => {
      console.log('Claude Voice Bridge: Client connected');
      updateStatus('connected');

      ws.on('message', async (data) => {
        try {
          const message = JSON.parse(data.toString());
          await handleMessage(ws, message);
        } catch (err) {
          console.error('Claude Voice Bridge: Message error:', err.message);
          sendError(ws, 'Failed to process message: ' + err.message);
        }
      });

      ws.on('close', () => {
        console.log('Claude Voice Bridge: Client disconnected');
        updateStatus('listening');
      });

      ws.on('error', (err) => {
        console.error('Claude Voice Bridge: WebSocket error:', err.message);
      });

      // Send welcome status
      ws.send(JSON.stringify({
        type: 'status',
        text: 'Connected to VSCode Claude Voice Bridge',
        vscodeActive: true,
      }));
    });

    wss.on('error', (err) => {
      console.error('Claude Voice Bridge: Server error:', err.message);
      if (err.code === 'EADDRINUSE') {
        vscode.window.showWarningMessage(
          `Voice Bridge port ${DEFAULT_PORT} is already in use.`
        );
      }
      wss = null;
      updateStatus('error');
    });

    wss.on('close', () => {
      console.log('Claude Voice Bridge: Server closed');
      wss = null;
      updateStatus('stopped');
    });
  } catch (err) {
    console.error('Claude Voice Bridge: Failed to start server:', err.message);
    updateStatus('error');
  }
}

function stopServer() {
  if (!wss) return;

  // Close all connected clients
  wss.clients.forEach((client) => {
    client.close();
  });

  wss.close();
  wss = null;
  updateStatus('stopped');
}

function updateStatus(state) {
  if (!statusBarItem) return;

  switch (state) {
    case 'connected':
      statusBarItem.text = '$(mic) Voice Bridge: Connected';
      statusBarItem.tooltip = 'Claude Voice Bridge — client connected';
      statusBarItem.backgroundColor = undefined;
      break;
    case 'listening':
      statusBarItem.text = '$(radio-tower) Voice Bridge: Listening';
      statusBarItem.tooltip = 'Claude Voice Bridge — waiting for desktop app';
      statusBarItem.backgroundColor = undefined;
      break;
    case 'error':
      statusBarItem.text = '$(error) Voice Bridge: Error';
      statusBarItem.tooltip = 'Claude Voice Bridge — connection error';
      statusBarItem.backgroundColor = new vscode.ThemeColor(
        'statusBarItem.errorBackground'
      );
      break;
    case 'stopped':
      statusBarItem.text = '$(circle-slash) Voice Bridge: Stopped';
      statusBarItem.tooltip = 'Claude Voice Bridge — stopped';
      statusBarItem.backgroundColor = undefined;
      break;
  }
}

function sendError(ws, text) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'error', error: text }));
  }
}

/**
 * Handle incoming messages from the Electron desktop app.
 */
async function handleMessage(ws, message) {
  // Validate message shape
  if (!message || typeof message !== 'object') {
    sendError(ws, 'Invalid message format');
    return;
  }

  const { type, text } = message;

  // Validate message type
  const VALID_TYPES = ['user-message', 'ping'];
  if (!VALID_TYPES.includes(type)) {
    sendError(ws, `Unknown message type: ${type}`);
    return;
  }

  // Validate text length
  if (type === 'user-message') {
    if (!text || typeof text !== 'string') {
      sendError(ws, 'Message text is required');
      return;
    }
    if (text.length > 10000) {
      sendError(ws, 'Message too long (max 10000 characters)');
      return;
    }
  }

  if (type === 'user-message' && text) {
    console.log('Claude Voice Bridge: Received message:', text.substring(0, 100));

    try {
      // Method 1: Try to send text to Claude Code extension via its command API
      // Claude Code extension may expose commands like:
      //   - 'claude-code.sendMessage'
      //   - 'claude-code.newChat'
      //   - 'claude-code.chat.sendMessage'
      //
      // Since the exact command IDs depend on the Claude Code extension version,
      // we try several known patterns.

      const claudeCommands = await vscode.commands.getCommands(true);

      // Try to find Claude Code related commands
      const sendMessageCommands = claudeCommands.filter(
        (cmd) =>
          cmd.includes('claude') &&
          (cmd.includes('send') || cmd.includes('chat') || cmd.includes('message') || cmd.includes('ask'))
      );

      console.log('Found Claude commands:', sendMessageCommands);

      if (sendMessageCommands.length > 0) {
        // Use the first matching command
        const cmd = sendMessageCommands[0];
        await vscode.commands.executeCommand(cmd, text);
        console.log(`Executed command: ${cmd}`);

        ws.send(JSON.stringify({
          type: 'response',
          text: `Sent to Claude Code via command: ${cmd}`,
        }));
      } else {
        // Fallback: Open Claude Code chat and paste
        await fallbackSend(text);

        ws.send(JSON.stringify({
          type: 'response',
          text: 'Text sent to Claude Code via clipboard fallback',
        }));
      }
    } catch (err) {
      console.error('Failed to send to Claude Code:', err.message);
      sendError(ws, 'Failed to send to Claude Code: ' + err.message);

      // Try fallback anyway
      try {
        await fallbackSend(text);
      } catch (e2) {
        sendError(ws, 'All methods failed: ' + e2.message);
      }
    }
  }
}

/**
 * Fallback: Open Claude Code panel and paste text via clipboard.
 */
async function fallbackSend(text) {
  // Try to focus the Claude Code panel
  try {
    // The Claude Code view ID might be 'claude-code.chatView' or similar
    await vscode.commands.executeCommand('workbench.view.extension.claude-code');
  } catch (e) {
    // Ignore — might not exist
  }

  // Write text to clipboard
  await vscode.env.clipboard.writeText(text);

  // Try to execute paste command in the active editor/terminal
  try {
    await vscode.commands.executeCommand('editor.action.clipboardPasteAction');
  } catch (e) {
    // If paste fails, the text is at least in the clipboard for manual paste
    vscode.window.showInformationMessage(
      `Voice text copied to clipboard: "${text.substring(0, 80)}${text.length > 80 ? '...' : ''}" — paste into Claude Code manually.`
    );
  }
}

/**
 * Deactivate: clean up when VSCode closes or extension is disabled.
 */
function deactivate() {
  stopServer();
  if (statusBarItem) {
    statusBarItem.dispose();
  }
}

module.exports = { activate, deactivate };
