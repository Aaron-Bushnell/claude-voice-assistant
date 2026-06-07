/**
 * Main app controller — manages view state and coordinates between modules.
 */

const App = {
  currentView: 'ball',
  isRecording: false,
  isExpanded: false,
  autoSendDelay: 3,

  init() {
    this.loadSettings();
    this.bindEvents();
    this.initFloatBall();
    this.initChatDialog();
    this.initSettings();
    this.loadChatHistory();
    this.checkModelStatus();
    this.checkVscodeStatus();
    this.startStatusPolling();
  },

  bindEvents() {
    // === Hotkey pipeline events ===
    window.electronAPI.onRecordingStarted(() => {
      this.isRecording = true;
      FloatBall.setRecording(true);
      // Auto-expand to show chat during recording
      if (!this.isExpanded) {
        this.expandToChat();
      }
    });

    window.electronAPI.onRecordingStopped(() => {
      this.isRecording = false;
      FloatBall.setRecording(false);
    });

    window.electronAPI.onRecordingCancelled(() => {
      this.isRecording = false;
      FloatBall.setRecording(false);
      ChatDialog.showStatus('');
      ChatDialog.hideReviewBar();
    });

    window.electronAPI.onTranscribing((data) => {
      ChatDialog.showStatus('Transcribing...');
    });

    window.electronAPI.onTranscriptionResult((data) => {
      ChatDialog.showStatus('');
      if (data.text) {
        // Show transcription in review bar (Phase 2.1)
        ChatDialog.showReview(data.text);
      } else if (data.needsFallback) {
        ChatDialog.showError('Whisper failed: ' + (data.error || 'Unknown error'));
        this.tryWebSpeechFallback();
      } else if (data.error) {
        ChatDialog.showError('Transcription failed: ' + data.error);
      }
    });

    window.electronAPI.onVscodeResult((data) => {
      if (data.sent) {
        ChatDialog.showStatus('Message sent to Claude Code ✓');
        setTimeout(() => ChatDialog.showStatus(''), 3000);
      } else if (data.queued) {
        ChatDialog.showStatus('VSCode not running — message queued');
        setTimeout(() => ChatDialog.showStatus(''), 5000);
      } else {
        ChatDialog.showStatus('');
      }
    });

    window.electronAPI.onHotkeyError((data) => {
      ChatDialog.showError('Error: ' + data.message);
    });

    // === Audio level ===
    window.electronAPI.onAudioLevel((data) => {
      FloatBall.setAudioLevel(data.level || 0);
    });

    // === VSCode connection status ===
    window.electronAPI.onVscodeStatusChanged((data) => {
      FloatBall.setConnectionStatus(data.status);
      if (data.status === 'failed') {
        ChatDialog.showStatus('VSCode connection failed. Start VSCode and check the companion extension.');
      } else if (data.status === 'connected') {
        ChatDialog.showStatus('VSCode connected ✓');
        setTimeout(() => ChatDialog.showStatus(''), 2000);
      }
    });

    // === Window state ===
    window.electronAPI.onWindowStateChanged((state) => {
      this.isExpanded = state.expanded;
      this.showView(state.expanded ? 'chat' : 'ball');
    });

    // === Claude responses from VSCode ===
    window.electronAPI.onClaudeResponse((data) => {
      if (data.text) {
        ChatDialog.appendAssistantMessage(data.text);
      }
      if (data.error) {
        ChatDialog.showError(data.error);
      }
    });

    // === Navigation from tray menu ===
    window.electronAPI.onNavigate((view) => {
      if (view === 'settings') {
        this.showView('settings');
        if (!this.isExpanded) {
          window.electronAPI.expandWindow();
        }
      }
    });

    // === UI button handlers ===
    document.getElementById('btn-collapse').addEventListener('click', () => {
      this.collapseToBall();
    });

    document.getElementById('btn-settings').addEventListener('click', () => {
      this.showView('settings');
    });

    document.getElementById('btn-settings-back').addEventListener('click', () => {
      this.showView('chat');
    });

    document.getElementById('btn-hide').addEventListener('click', () => {
      window.electronAPI.hideWindow();
    });

    // === Drag window by chat/settings header ===
    this.initHeaderDrag('chat-header');
    this.initHeaderDrag('settings-header');
  },

  showView(view) {
    this.currentView = view;
    document.querySelectorAll('.view').forEach(el => el.classList.remove('active'));
    const target = document.getElementById(
      view === 'ball' ? 'float-ball' :
      view === 'chat' ? 'chat-dialog' : 'settings-panel'
    );
    if (target) target.classList.add('active');
  },

  expandToChat() {
    if (this.isExpanded) return;
    window.electronAPI.expandWindow();
  },

  collapseToBall() {
    if (!this.isExpanded) return;
    window.electronAPI.collapseWindow();
  },

  initHeaderDrag(headerId) {
    const header = document.getElementById(headerId);
    if (!header) return;

    let isDragging = false;
    let startX = 0, startY = 0;

    header.addEventListener('mousedown', (e) => {
      isDragging = true;
      startX = e.screenX;
      startY = e.screenY;
    });

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      const deltaX = e.screenX - startX;
      const deltaY = e.screenY - startY;
      startX = e.screenX;
      startY = e.screenY;
      window.electronAPI.moveWindow(deltaX, deltaY);
    });

    document.addEventListener('mouseup', () => {
      isDragging = false;
    });
  },

  async sendToVscode(text) {
    ChatDialog.showStatus('Sending to Claude...');
    const result = await window.electronAPI.sendToVscode(text);

    if (result.success && result.sent) {
      ChatDialog.showStatus('Message sent to Claude Code ✓');
      setTimeout(() => ChatDialog.showStatus(''), 2000);
    } else if (result.queued) {
      ChatDialog.showStatus('VSCode not running — message queued');
      setTimeout(() => ChatDialog.showStatus(''), 3000);
    } else {
      ChatDialog.showStatus('');
      ChatDialog.showError('Failed to send: ' + (result.error || 'Unknown error'));
    }
  },

  async tryWebSpeechFallback() {
    ChatDialog.showStatus('Trying Web Speech API...');
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      ChatDialog.showStatus('');
      ChatDialog.showError('No STT engine available. Check microphone permissions or install whisper model.');
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'en-US';

      recognition.onresult = (event) => {
        const text = event.results[0][0].transcript;
        ChatDialog.showStatus('');
        if (text) {
          ChatDialog.showReview(text);
        }
      };

      recognition.onerror = (event) => {
        ChatDialog.showStatus('');
        ChatDialog.showError('Web Speech error: ' + event.error);
      };

      recognition.onend = () => {
        ChatDialog.showStatus('');
      };

      recognition.start();
    } catch (e) {
      ChatDialog.showStatus('');
      ChatDialog.showError('Web Speech failed: ' + e.message);
    }
  },

  async loadSettings() {
    try {
      const settings = await window.electronAPI.getSettings();

      this.autoSendDelay = settings.autoSendDelay || 3;

      document.getElementById('setting-mic').value = settings.microphoneDevice || 'default';
      document.getElementById('setting-lang').value = settings.language || 'auto';
      document.getElementById('setting-stt-engine').value = settings.sttEngine || 'whisper';
      document.getElementById('setting-port').value = settings.port || 51237;
      document.getElementById('setting-autosend-delay').value = settings.autoSendDelay || 3;
      document.getElementById('setting-recording-mode').value = settings.recordingMode || 'hold';

      const autoStatus = await window.electronAPI.getAutoLaunchStatus();
      document.getElementById('setting-autolaunch').checked = autoStatus.enabled;

      const devicesResult = await window.electronAPI.getAudioDevices();
      if (devicesResult.success && devicesResult.devices.length > 0) {
        const select = document.getElementById('setting-mic');
        select.innerHTML = '';
        devicesResult.devices.forEach(d => {
          const option = document.createElement('option');
          option.value = d.id;
          option.textContent = d.name;
          select.appendChild(option);
        });
      }

      // Set hotkey dropdown
      const hotkeyEl = document.getElementById('setting-hotkey');
      if (hotkeyEl) {
        hotkeyEl.value = settings.hotkey || 'Ctrl+Shift+M';
      }
    } catch (e) {
      console.error('Failed to load settings:', e);
    }
  },

  async loadChatHistory() {
    await ChatDialog.loadHistory();
  },

  async checkModelStatus() {
    const status = await window.electronAPI.getModelStatus();
    const statusEl = document.getElementById('model-status');
    const downloadBtn = document.getElementById('btn-download-model');

    if (status.success) {
      if (status.modelInstalled) {
        statusEl.textContent = 'Whisper model: Installed ✓';
        statusEl.style.color = '#4caf50';
      } else {
        statusEl.textContent = 'Whisper model: Not installed';
        statusEl.style.color = '#ff9800';
        downloadBtn.style.display = 'block';
      }
    } else {
      statusEl.textContent = 'Status check failed';
      statusEl.style.color = '#f44336';
    }

    downloadBtn.addEventListener('click', async () => {
      downloadBtn.textContent = 'Downloading...';
      downloadBtn.disabled = true;
      try {
        const result = await window.electronAPI.downloadModel();
        if (result.success) {
          statusEl.textContent = 'Whisper model: Installed ✓';
          statusEl.style.color = '#4caf50';
          downloadBtn.style.display = 'none';
        } else {
          statusEl.textContent = 'Download failed: ' + result.error;
          downloadBtn.textContent = 'Retry download';
          downloadBtn.disabled = false;
        }
      } catch (e) {
        statusEl.textContent = 'Download error: ' + e.message;
        downloadBtn.textContent = 'Retry download';
        downloadBtn.disabled = false;
      }
    });
  },

  async checkVscodeStatus() {
    const status = await window.electronAPI.getVscodeStatus();
    FloatBall.setConnectionStatus(status.status);
    if (status.status !== 'connected') {
      ChatDialog.showStatus('VSCode not connected — start VSCode first');
      setTimeout(() => {
        const el = document.getElementById('chat-status');
        if (el && el.textContent === 'VSCode not connected — start VSCode first') {
          ChatDialog.showStatus('');
        }
      }, 5000);
    }
  },

  /**
   * Poll VSCode connection status every 10 seconds.
   */
  startStatusPolling() {
    setInterval(async () => {
      try {
        const status = await window.electronAPI.getVscodeStatus();
        FloatBall.setConnectionStatus(status.status);
      } catch (e) {
        // Ignore polling errors
      }
    }, 10000);
  },
};

document.addEventListener('DOMContentLoaded', () => {
  App.init();
});
