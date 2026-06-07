/**
 * Chat Dialog component — displays messages, transcription review, and text input.
 */

const ChatDialog = {
  messagesContainer: null,
  inputEl: null,
  statusEl: null,
  sendBtn: null,
  reviewBar: null,

  initChatDialog() {
    this.messagesContainer = document.getElementById('chat-messages');
    this.inputEl = document.getElementById('chat-input');
    this.statusEl = document.getElementById('chat-status');
    this.sendBtn = document.getElementById('btn-send');
    this.reviewBar = document.getElementById('review-bar');
    this.reviewText = document.getElementById('review-text');
    this.reviewCountdown = document.getElementById('review-countdown');

    // Send button
    this.sendBtn.addEventListener('click', () => {
      this.sendMessage();
    });

    // Enter key to send (Shift+Enter for newline)
    this.inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      }
    });

    // Review bar buttons
    document.getElementById('btn-review-send').addEventListener('click', () => {
      this.confirmReview();
    });

    document.getElementById('btn-review-cancel').addEventListener('click', () => {
      this.cancelReview();
    });

    document.getElementById('btn-review-edit').addEventListener('click', () => {
      this.editReview();
    });
  },

  sendMessage() {
    const text = this.inputEl.value.trim();
    if (!text) return;

    this.appendUserMessage(text);
    this.inputEl.value = '';
    this.inputEl.focus();

    // Send to VSCode via App module
    App.sendToVscode(text);
  },

  /**
   * Show transcription for review before sending.
   */
  showReview(text) {
    if (!this.reviewBar || !this.reviewText) return;
    this.reviewText.textContent = text;
    this.reviewBar.classList.add('active');
    this._reviewText = text;
    this._reviewCountdownId = null;

    // Auto-send countdown
    const delay = App.autoSendDelay || 3;
    if (delay > 0) {
      let remaining = delay;
      this.reviewCountdown.textContent = `Auto-send in ${remaining}s`;
      this._reviewCountdownId = setInterval(() => {
        remaining--;
        if (remaining <= 0) {
          this.confirmReview();
        } else {
          this.reviewCountdown.textContent = `Auto-send in ${remaining}s`;
        }
      }, 1000);
    } else {
      this.reviewCountdown.textContent = '';
    }
  },

  confirmReview() {
    if (this._reviewCountdownId) {
      clearInterval(this._reviewCountdownId);
      this._reviewCountdownId = null;
    }
    const text = this._reviewText;
    this.hideReviewBar();
    if (text) {
      this.appendUserMessage(text);
      App.sendToVscode(text);
    }
  },

  cancelReview() {
    if (this._reviewCountdownId) {
      clearInterval(this._reviewCountdownId);
      this._reviewCountdownId = null;
    }
    this.hideReviewBar();
    this._reviewText = null;
    this.showStatus('Recording cancelled');
    setTimeout(() => this.showStatus(''), 2000);
  },

  editReview() {
    if (this._reviewCountdownId) {
      clearInterval(this._reviewCountdownId);
      this._reviewCountdownId = null;
    }
    const text = this._reviewText;
    this.hideReviewBar();
    if (text) {
      this.inputEl.value = text;
      this.inputEl.focus();
    }
  },

  hideReviewBar() {
    if (this.reviewBar) {
      this.reviewBar.classList.remove('active');
    }
  },

  appendUserMessage(text) {
    this.removeWelcomeMessage();
    const msgEl = document.createElement('div');
    msgEl.className = 'message user-message';
    msgEl.innerHTML = `<div class="message-bubble user-bubble">${this.escapeHtml(text)}</div>`;
    this.messagesContainer.appendChild(msgEl);
    this.scrollToBottom();

    // Persist to store
    window.electronAPI.addChatMessage({ role: 'user', text, time: Date.now() });
  },

  async appendAssistantMessage(text) {
    this.removeWelcomeMessage();
    const msgEl = document.createElement('div');
    msgEl.className = 'message assistant-message';

    // Use async marked + DOMPurify for proper markdown rendering
    const formatted = await this.formatMessageAsync(text);
    msgEl.innerHTML = `<div class="message-bubble assistant-bubble">${formatted}</div>`;
    this.messagesContainer.appendChild(msgEl);
    this.scrollToBottom();

    // Persist to store
    window.electronAPI.addChatMessage({ role: 'assistant', text, time: Date.now() });
  },

  showStatus(text) {
    if (this.statusEl) {
      this.statusEl.textContent = text;
      this.statusEl.style.display = text ? 'block' : 'none';
    }
  },

  showError(text) {
    const errorEl = document.createElement('div');
    errorEl.className = 'message error-message';
    errorEl.innerHTML = `<div class="message-bubble error-bubble">⚠ ${this.escapeHtml(text)}</div>`;
    this.messagesContainer.appendChild(errorEl);
    this.scrollToBottom();
  },

  /**
   * Render markdown asynchronously via IPC (main process does marked + DOMPurify).
   * For history loading, use sync fallback formatter.
   */
  async formatMessageAsync(text) {
    try {
      const result = await window.electronAPI.renderMarkdown(text);
      if (result.success) return result.html;
    } catch (e) {
      // Fall through to basic formatting
    }
    return this.formatMessageBasic(text);
  },

  formatMessage(text) {
    return this.formatMessageBasic(text);
  },

  formatMessageBasic(text) {
    // Escape HTML first
    let html = this.escapeHtml(text);

    // Code blocks: ```code```
    html = html.replace(/```(\w*)\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>');

    // Inline code: `code`
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

    // Bold: **text**
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

    // Italic: *text*
    html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');

    // Newlines to <br>
    html = html.replace(/\n/g, '<br>');

    return html;
  },

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  },

  removeWelcomeMessage() {
    const welcome = this.messagesContainer.querySelector('.welcome-message');
    if (welcome) {
      welcome.remove();
    }
  },

  scrollToBottom() {
    this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
  },

  /**
   * Load persisted chat history from store.
   */
  async loadHistory() {
    try {
      const messages = await window.electronAPI.getChatHistory();
      if (messages && messages.length > 0) {
        this.removeWelcomeMessage();
        messages.forEach(msg => {
          if (msg.role === 'user') {
            this.appendMessageToDOM('user', msg.text);
          } else if (msg.role === 'assistant') {
            this.appendMessageToDOM('assistant', msg.text, true);
          }
        });
        this.scrollToBottom();
      }
    } catch (e) {
      // History not available
    }
  },

  appendMessageToDOM(role, text, isMarkdown = false) {
    const msgEl = document.createElement('div');
    msgEl.className = `message ${role}-message`;
    const bubbleClass = role === 'user' ? 'user-bubble' : 'assistant-bubble';
    const content = role === 'assistant' ? this.formatMessage(text) : this.escapeHtml(text);
    msgEl.innerHTML = `<div class="message-bubble ${bubbleClass}">${content}</div>`;
    this.messagesContainer.appendChild(msgEl);
  },
};
