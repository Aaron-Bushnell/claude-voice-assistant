const { Tray, Menu, nativeImage } = require('electron');
const path = require('path');

let tray = null;

function createTray(mainWindow) {
  // Create a 16x16 tray icon (simple colored circle as PNG base64 fallback)
  const iconPath = path.join(__dirname, '..', '..', 'assets', 'tray-icon.png');
  let trayIcon;

  try {
    trayIcon = nativeImage.createFromPath(iconPath);
    if (trayIcon.isEmpty()) {
      trayIcon = createDefaultIcon();
    }
  } catch (e) {
    trayIcon = createDefaultIcon();
  }

  tray = new Tray(trayIcon);
  tray.setToolTip('Claude Voice Assistant');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show Float Ball',
      click: () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.show();
        }
      },
    },
    {
      label: 'Hide Float Ball',
      click: () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.hide();
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Settings',
      click: () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.show();
          mainWindow.webContents.send('navigate', 'settings');
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        const { app } = require('electron');
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);

  // Left-click toggles window visibility
  tray.on('click', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isVisible()) {
        mainWindow.hide();
      } else {
        mainWindow.show();
      }
    }
  });

  return tray;
}

function createDefaultIcon() {
  // Create a minimal 16x16 icon programmatically
  const { nativeImage } = require('electron');
  // 16x16 RGBA image data (simple orange circle)
  const size = 16;
  const buffer = Buffer.alloc(size * size * 4);

  const cx = size / 2, cy = size / 2, r = size / 2 - 1;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dx = x - cx, dy = y - cy;
      if (Math.sqrt(dx * dx + dy * dy) <= r) {
        // Orange/amber color for Claude branding
        buffer[idx] = 217;     // R
        buffer[idx + 1] = 119; // G
        buffer[idx + 2] = 49;  // B
        buffer[idx + 3] = 255; // A
      } else {
        buffer[idx + 3] = 0; // transparent
      }
    }
  }

  return nativeImage.createFromBuffer(buffer, { width: size, height: size });
}

module.exports = { createTray };
