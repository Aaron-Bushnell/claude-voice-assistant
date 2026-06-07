const { BrowserWindow, screen } = require('electron');
const path = require('path');

const collapsedSize = { width: 64, height: 64 };
const expandedSize = { width: 420, height: 600 };
const ANIMATION_DURATION = 200; // ms
const ANIMATION_STEPS = 10;     // frames

function createFloatingWindow() {
  const { width: screenWidth } = screen.getPrimaryDisplay().workAreaSize;

  const win = new BrowserWindow({
    width: collapsedSize.width,
    height: collapsedSize.height,
    x: screenWidth - collapsedSize.width - 40,
    y: 120,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    type: 'toolbar',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Load renderer
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  // Prevent title from showing on hover
  win.setTitle('Claude Voice Assistant');

  // Keep window from being captured by screen sharing / alt-tab
  win.setVisibleOnAllWorkspaces(true);

  // Store reference to current state
  win._isExpanded = false;
  win._collapsedSize = collapsedSize;
  win._expandedSize = expandedSize;
  win._animating = false;

  return win;
}

function toggleWindow(win) {
  if (!win || win.isDestroyed()) return;

  if (win._isExpanded) {
    collapseWindow(win);
  } else {
    expandWindow(win);
  }
}

function expandWindow(win) {
  if (!win || win.isDestroyed() || win._isExpanded || win._animating) return;

  const [x, y] = win.getPosition();
  win._collapsedPosition = { x, y };

  // Calculate new position so ball appears to expand from its center
  const newX = Math.max(0, x - (expandedSize.width - collapsedSize.width) / 2);
  const newY = Math.max(0, y - (expandedSize.height - collapsedSize.height) / 2);

  // Animate smoothly
  animateBounds(win,
    { x, y, width: collapsedSize.width, height: collapsedSize.height },
    { x: Math.round(newX), y: Math.round(newY), width: expandedSize.width, height: expandedSize.height },
    () => {
      win._isExpanded = true;
      win.webContents.send('window:state-changed', { expanded: true });
    }
  );
}

function collapseWindow(win) {
  if (!win || win.isDestroyed() || !win._isExpanded || win._animating) return;

  const [x, y] = win.getPosition();
  const target = win._collapsedPosition || {
    x: x + (expandedSize.width - collapsedSize.width) / 2,
    y: y + (expandedSize.height - collapsedSize.height) / 2,
  };

  // Animate smoothly
  animateBounds(win,
    { x, y, width: expandedSize.width, height: expandedSize.height },
    { x: target.x, y: target.y, width: collapsedSize.width, height: collapsedSize.height },
    () => {
      win._isExpanded = false;
      win.webContents.send('window:state-changed', { expanded: false });
    }
  );
}

/**
 * Smoothly animate window bounds from `from` to `to`.
 */
function animateBounds(win, from, to, onComplete) {
  win._animating = true;
  let step = 0;

  const interval = setInterval(() => {
    step++;
    const t = step / ANIMATION_STEPS;
    // Ease in-out cubic
    const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    const current = {
      x: Math.round(from.x + (to.x - from.x) * eased),
      y: Math.round(from.y + (to.y - from.y) * eased),
      width: Math.round(from.width + (to.width - from.width) * eased),
      height: Math.round(from.height + (to.height - from.height) * eased),
    };

    win.setBounds(current);

    if (step >= ANIMATION_STEPS) {
      clearInterval(interval);
      win.setBounds(to); // Ensure final position is exact
      win._animating = false;
      if (onComplete) onComplete();
    }
  }, ANIMATION_DURATION / ANIMATION_STEPS);
}

module.exports = {
  createFloatingWindow,
  toggleWindow,
  expandWindow,
  collapseWindow,
};
