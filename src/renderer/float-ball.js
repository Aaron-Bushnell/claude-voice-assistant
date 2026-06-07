/**
 * Float Ball component — the minimized 64x64 circular floating button.
 * Handles: drag to move, click to expand, recording indicator, audio level ring, connection status.
 */

const FloatBall = {
  ball: null,
  recordingDot: null,
  recordingRing: null,
  audioLevelRing: null,
  connectionDot: null,

  initFloatBall() {
    this.ball = document.getElementById('ball');
    this.recordingDot = document.getElementById('recording-dot');
    this.recordingRing = document.getElementById('recording-ring');
    this.audioLevelRing = document.getElementById('audio-level-ring');
    this.connectionDot = document.getElementById('connection-dot');

    // Make the ball draggable (distinguish click from drag)
    this.initDrag();

    // Click to expand (handled after drag detection)
    this.ball.addEventListener('click', (e) => {
      if (!App.isRecording) {
        App.expandToChat();
      }
    });
  },

  setRecording(isRecording) {
    if (isRecording) {
      this.recordingDot.classList.add('active');
      this.recordingRing.classList.add('active');
      this.ball.classList.add('recording');
    } else {
      this.recordingDot.classList.remove('active');
      this.recordingRing.classList.remove('active');
      this.ball.classList.remove('recording');
      this.setAudioLevel(0);
    }
  },

  setAudioLevel(level) {
    if (!this.audioLevelRing) return;
    // Scale the ring between 28 (idle) and 31 (max) based on audio level
    const r = 28 + level * 3;
    this.audioLevelRing.setAttribute('r', r);
    this.audioLevelRing.style.opacity = level > 0.05 ? 0.3 + level * 0.7 : 0;
  },

  setConnectionStatus(status) {
    if (!this.connectionDot) return;
    this.connectionDot.classList.remove('connected', 'disconnected', 'error', 'failed');
    switch (status) {
      case 'connected':
        this.connectionDot.classList.add('connected');
        break;
      case 'disconnected':
      case 'connecting':
        this.connectionDot.classList.add('disconnected');
        break;
      case 'error':
      case 'failed':
        this.connectionDot.classList.add('error');
        break;
      default:
        this.connectionDot.classList.add('disconnected');
    }
  },

  initDrag() {
    let isDragging = false;
    let hasMoved = false;
    let startX = 0;
    let startY = 0;
    let totalMoved = 0;

    this.ball.addEventListener('mousedown', (e) => {
      isDragging = true;
      hasMoved = false;
      totalMoved = 0;
      startX = e.screenX;
      startY = e.screenY;
    });

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      const deltaX = e.screenX - startX;
      const deltaY = e.screenY - startY;
      totalMoved += Math.abs(deltaX) + Math.abs(deltaY);

      if (totalMoved > 3) {
        hasMoved = true;
        startX = e.screenX;
        startY = e.screenY;
        window.electronAPI.moveWindow(deltaX, deltaY);
      }
    });

    document.addEventListener('mouseup', () => {
      isDragging = false;
      // If drag happened, the 'click' event on ball will fire but we've already
      // handled the expand in the click handler. The click only fires if the
      // browser considers it a click (minimal movement), so we're good.
    });
  },
};
