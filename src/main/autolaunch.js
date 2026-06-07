const AutoLaunch = require('auto-launch');

let autoLauncher = null;

function initAutoLaunch() {
  try {
    autoLauncher = new AutoLaunch({
      name: 'Claude Voice Assistant',
      path: process.execPath,
    });

    autoLauncher.isEnabled().then((enabled) => {
      if (!enabled) {
        autoLauncher.enable().catch((err) => {
          console.error('Failed to enable auto-launch:', err.message);
        });
      }
    }).catch((err) => {
      console.error('Failed to check auto-launch status:', err.message);
    });
  } catch (err) {
    console.error('Failed to initialize auto-launch:', err.message);
  }
}

function isAutoLaunchEnabled() {
  if (!autoLauncher) return Promise.resolve(false);
  return autoLauncher.isEnabled().catch(() => false);
}

function setAutoLaunch(enable) {
  if (!autoLauncher) return Promise.resolve(false);
  if (enable) {
    return autoLauncher.enable().then(() => true).catch(() => false);
  } else {
    return autoLauncher.disable().then(() => true).catch(() => false);
  }
}

module.exports = { initAutoLaunch, isAutoLaunchEnabled, setAutoLaunch };
