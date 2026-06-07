/**
 * Settings panel — handles configuration persistence and UI binding.
 */

const Settings = {
  initSettings() {
    this.bindControls();
  },

  bindControls() {
    // Auto-launch toggle
    document.getElementById('setting-autolaunch').addEventListener('change', async (e) => {
      const result = await window.electronAPI.setAutoLaunch(e.target.checked);
      if (!result.success) {
        e.target.checked = !e.target.checked;
        console.error('Failed to update auto-launch setting');
      }
    });

    // Hotkey combo dropdown
    const hotkeyEl = document.getElementById('setting-hotkey');
    if (hotkeyEl) {
      hotkeyEl.addEventListener('change', async () => {
        const combo = hotkeyEl.value;
        window.electronAPI.setSettings('hotkey', combo);
        // Try to update the live hotkey
        try {
          const result = await window.electronAPI.setHotkeyCombo(combo);
          if (!result.success) {
            console.error('Failed to update hotkey combo');
          }
        } catch (e) {
          console.error('Failed to update hotkey:', e);
        }
      });
    }

    // Recording mode
    const modeEl = document.getElementById('setting-recording-mode');
    if (modeEl) {
      modeEl.addEventListener('change', () => {
        window.electronAPI.setSettings('recordingMode', modeEl.value);
      });
    }

    // Generic settings save on change
    const settingMap = {
      'setting-mic': 'microphoneDevice',
      'setting-lang': 'language',
      'setting-stt-engine': 'sttEngine',
      'setting-port': 'port',
      'setting-autosend-delay': 'autoSendDelay',
    };

    Object.entries(settingMap).forEach(([elementId, key]) => {
      const el = document.getElementById(elementId);
      if (!el) return;

      el.addEventListener('change', () => {
        const value = el.type === 'number' ? parseInt(el.value, 10) : el.value;
        window.electronAPI.setSettings(key, value);
        // Update App.autoSendDelay in realtime
        if (key === 'autoSendDelay') {
          App.autoSendDelay = value;
        }
      });
    });

    // Clear chat history button
    const clearBtn = document.getElementById('btn-clear-history');
    if (clearBtn) {
      clearBtn.addEventListener('click', async () => {
        await window.electronAPI.clearChatHistory();
        const messagesContainer = document.getElementById('chat-messages');
        if (messagesContainer) {
          messagesContainer.innerHTML = `<div class="welcome-message">
            <p>Welcome to <strong>Claude Voice Assistant</strong></p>
            <p>Hold <kbd id="hotkey-display">Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd> to speak, or type below.</p>
          </div>`;
        }
        clearBtn.textContent = 'Cleared ✓';
        setTimeout(() => { clearBtn.textContent = 'Clear Chat History'; }, 2000);
      });
    }
  },
};
